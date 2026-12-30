// Holds the current data and is the only place that changes it.
// Order for every change: write to storage, wait until it is stored, then update the screen.
import { KEY, blank, mainOf, upgrade, verify, same } from './model.js';
import { openIdb, openLocal, openMemory, isFull, checksum } from './db.js';
import { today, plural } from './util.js';
import { native } from './native.js';

export const store = { S: blank(), demo: false, kind: 'memory', saving: false, savedAt: 0, error: '', mirror: true, persisted: null, auto: null, notices: [], older: null };
let engine = null, real = null, notify = () => {}, queue = Promise.resolve();
export const onChange = f => { notify = f; };
const serial = f => { const p = queue.then(f, f); queue = p.catch(() => {}); return p; };
const ls = { get(k) { try { return localStorage.getItem(k); } catch (e) { return null; } }, set(k, v) { try { localStorage.setItem(k, v); return true; } catch (e) { return false; } } };
const channel = (() => { try { return new BroadcastChannel(KEY); } catch (e) { return null; } })();
const friendly = e => e.conflict ? e.message : isFull(e) ? 'Not saved: this browser has run out of storage space. Free some space on the phone and try again.' : 'Not saved: the browser refused to store the change. Try again.';

/* ---------- restore points ---------- */
const KEEP = 12;
async function addSnap(reason, raw, count, keep = false) {
  const all = await engine.listSnaps(), id = Math.max(Date.now(), ...all.map(s => s.id + 1));
  await engine.addSnap({ id, reason, count, size: raw.length, keep, day: today() }, raw);
  const limit = engine.kind === 'local' ? 3 : KEEP, loose = all.filter(s => !s.keep).sort((a, b) => b.id - a.id);
  for (const s of loose.slice(limit - 1)) await engine.delSnap(s.id);
}
export const snapshot = (reason, keep) => addSnap(reason, JSON.stringify(store.S), store.S.tx.length, keep);
const COPIES = [['-before-v3', 'Before the upgrade to version 3'], ['-before-upgrade', 'Before the previous upgrade'], ['-damaged', 'Data that could not be read']];
export async function listSnaps() {
  const a = (await engine.listSnaps()).sort((x, y) => y.id - x.id);
  if (store.demo) return a;
  for (const [k, reason] of COPIES) { const raw = ls.get(KEY + k); if (!raw) continue; let count = 0; try { count = (JSON.parse(raw).tx || []).length; } catch (e) {} a.push({ id: k, reason, count }); }
  return a;
}
export const getSnap = id => String(id).startsWith('-') ? ls.get(KEY + id) : engine.getSnap(+id);

/* ---------- safety copy in localStorage, in the old format and under the old key ---------- */
function writeMirror() {
  if (store.demo || engine.kind !== 'idb' || !store.mirrorAllowed) return;
  const raw = JSON.stringify(store.S);
  if (native) native.keepCopy(raw);
  store.mirror = ls.set(KEY, raw) && ls.set(KEY + '-check', checksum(raw));
}

/* ---------- starting up and upgrading ---------- */
export async function init() {
  store.notices = []; store.older = null; store.mirrorAllowed = true;
  try { engine = await openIdb(); await engine.read(); }
  catch (e) { try { engine = openLocal(); } catch (e2) { engine = openMemory(); } }
  real = engine; store.kind = engine.kind;
  let S = engine.kind === 'idb' ? await engine.read() : null;
  const raw = ls.get(KEY) || (native && native.readCopy()); // the Android app keeps one more private copy
  if (engine.kind === 'idb') S = S ? await reconcile(S, raw) : await migrate(raw);
  else if (raw) S = await migrate(raw);
  store.S = S || store.S;
  if (!S) store.S = blank();
  if (store.S.tx.length || store.S.rev) writeMirror();
  store.savedAt = store.S.savedAt || 0;
  try { store.persisted = await navigator.storage.persisted(); } catch (e) { store.persisted = null; }
}

async function migrate(raw) {
  if (!raw) return null;
  let old;
  try { old = JSON.parse(raw); if (!old || typeof old !== 'object' || Array.isArray(old)) throw 0; }
  catch (e) {
    // Unreadable text: keep it, and only reuse the key if the copy really exists
    const kept = ls.get(KEY + '-damaged') === raw || ls.set(KEY + '-damaged', raw);
    try { await addSnap('Data that could not be read', raw, 0, true); } catch (e2) { if (!kept) store.mirrorAllowed = false; }
    store.notices.push('Saved data was found but could not be read. A copy is kept under Settings, Restore points.');
    return null;
  }
  if (old.v === 3 && engine.kind === 'local') return upgrade(old);
  const newer = Number(old.v) > 3;
  if (newer) { store.blocked = raw; return null; }
  try {
    // 1. Backup first. No backup, no upgrade.
    let backed = ls.get(KEY + '-before-v3') === raw;
    if (!ls.get(KEY + '-before-v3')) backed = ls.set(KEY + '-before-v3', raw);
    try { await addSnap(old.v === 3 ? 'Recovered from the safety copy' : 'Before the upgrade to version 3', raw, (old.tx || []).length, true); backed = true; } catch (e) {}
    if (!backed) throw new Error('no room for a backup');
    // 2. Convert and check
    const next = upgrade(old), problems = verify(old, next);
    if (problems.length) throw new Error(problems[0]);
    next.rev++; next.savedAt = Date.now();
    // 3. Store, read back and compare before relying on it
    await engine.replace(next);
    if (!same(await engine.read(), next)) throw new Error('The stored copy does not match.');
    if (old.v !== 3) store.notices.push(`Upgrade finished. ${plural(next.tx.length, 'entry', 'entries')} moved and checked${next.unread.length ? `, ${plural(next.unread.length, 'record')} kept aside because of a missing date or amount` : ''}.`);
    else store.notices.push('Your data was recovered from the safety copy on this phone.');
    return next;
  } catch (e) {
    // Roll back: the new database is emptied and the original text under the old key was never touched
    try { await engine.clear(); } catch (e2) {}
    if (engine.kind === 'local') ls.set(KEY, raw);
    store.mirrorAllowed = false; store.blocked = raw; store.blockedWhy = 'The upgrade was stopped because a check failed. Your original data is unchanged.';
    return null;
  }
}

/* The database is the main copy. Look at the safety copy only to notice changes made elsewhere. */
async function reconcile(S, raw) {
  S = { ...blank(), ...S };
  if (Number(S.v) > 3) { store.blocked = JSON.stringify(S); return null; }
  if (!raw) return S;
  let m; try { m = JSON.parse(raw); if (!m || !Array.isArray(m.tx)) return S; } catch (e) { return S; }
  if (checksum(raw) === ls.get(KEY + '-check')) {
    if (!(m.rev > S.rev)) return S;
    // The app had to save to localStorage last time, so that copy is the latest one
    const next = upgrade(m); await addSnap('Before using a newer safety copy', JSON.stringify(S), S.tx.length); await engine.replace(next); return next;
  }
  // Changed by the older dashboard file. Keep a copy and offer the entries that are missing here.
  try {
    const o = upgrade(m), have = new Set(S.tx.map(t => t.id)), extra = o.tx.filter(t => !have.has(t.id));
    const changed = extra.length || o.tx.length !== S.tx.length || o.start !== S.start || o.budget !== S.budget || o.salary !== S.salary || o.tx.some(t => { const x = S.tx.find(y => y.id === t.id); return x && x.amount !== t.amount; });
    if (changed) { await addSnap('Saved by the older dashboard file', raw, o.tx.length); if (extra.length) store.older = extra; }
  } catch (e) { store.mirrorAllowed = false; }
  return S;
}

/* ---------- changing data ---------- */
/* change = {main: {fields to change}, put: [entries to add or replace], del: [ids]}. Returns the opposite change, for Undo. */
export function commit(change) {
  return serial(async () => {
    const s = store.S, put = change.put || [], del = change.del || [], touched = new Set([...del, ...put.map(t => t.id)]);
    const before = s.tx.filter(t => touched.has(t.id)), had = new Set(before.map(t => t.id));
    const inverse = { main: {}, put: before, del: put.map(t => t.id).filter(id => !had.has(id)) };
    for (const k in change.main || {}) inverse.main[k] = s[k];
    const main = { ...mainOf(s), ...change.main, rev: s.rev + 1, savedAt: Date.now() };
    store.saving = true;
    try {
      if (s.tx.length && !store.demo) { try { if (!(await engine.listSnaps()).some(x => x.day === today())) await addSnap('Start of the day', JSON.stringify(s), s.tx.length); } catch (e) {} }
      const write = () => engine.apply({ main, put, del, baseRev: s.rev });
      try { await write(); } catch (e) { if (!isFull(e)) throw e; await dropOldSnaps(); await write(); }
    } catch (e) {
      if (e.conflict) { store.S = { ...blank(), ...await engine.read() }; notify(); }
      store.error = friendly(e); throw Object.assign(new Error(store.error), { shown: true });
    } finally { store.saving = false; }
    store.S = { ...main, tx: touched.size ? s.tx.filter(t => !touched.has(t.id)).concat(put) : s.tx };
    finish(); return inverse;
  });
}
const dropOldSnaps = async () => { const a = (await engine.listSnaps()).filter(s => !s.keep).sort((x, y) => y.id - x.id); for (const s of a.slice(1)) await engine.delSnap(s.id); };
function finish() { store.error = ''; store.savedAt = store.S.savedAt; writeMirror(); if (channel && !store.demo) channel.postMessage(store.S.rev); notify(); }

/* Swaps in a whole new set of data (import, restore, erase). A restore point is always made first; if that fails, nothing is replaced. */
export function replaceAll(next, reason) {
  return serial(async () => {
    const prev = store.S;
    try {
      if (prev.tx.length || prev.rev) await addSnap(reason, JSON.stringify(prev), prev.tx.length);
      next = { ...next, rev: prev.rev + 1, savedAt: Date.now() };
      await engine.replace(next);
      if (!same(await engine.read(), next)) { await engine.replace({ ...prev, rev: prev.rev + 2 }); store.S = { ...prev, rev: prev.rev + 2 }; throw new Error('mismatch'); }
    } catch (e) { store.error = friendly(e); throw Object.assign(new Error(store.error), { shown: true }); }
    store.S = next; finish(); return prev;
  });
}

/* Android only: a dated file in Documents after each change. An empty dashboard never overwrites a good file. */
let autoTimer, autoRev = -1, autoText = null;
export function autoBackup(makeText, now) {
  if (!native || store.demo || store.blocked || !store.S.tx.length || store.S.rev === autoRev) return;
  autoText = makeText; clearTimeout(autoTimer);
  const run = () => { if (store.demo || !store.S.tx.length) return; const S = store.S, err = native.autoBackup(`purselight-auto-${today()}.json`, autoText(S)); store.auto = { ok: !err, at: Date.now() }; if (!err) autoRev = S.rev; };
  if (now) run(); else autoTimer = setTimeout(run, 1200);
}

/* ---------- extras ---------- */
export function startDemo(state) { store.demo = true; engine = openMemory(state); store.S = state; notify(); }
export async function stopDemo() { store.demo = false; engine = real; store.S = { ...blank(), ...(await engine.read() || {}) }; notify(); }
export async function reload() { if (store.demo) return; const s = await engine.read(); if (s && s.rev !== store.S.rev) { store.S = { ...blank(), ...s }; store.savedAt = s.savedAt; notify(); } }
export async function askPersist() { try { store.persisted = await navigator.storage.persist(); } catch (e) { store.persisted = null; } return store.persisted; }
if (channel) channel.onmessage = () => reload();
