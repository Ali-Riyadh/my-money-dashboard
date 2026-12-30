// Storage engines. All three offer the same functions, so the rest of the app does not care which one is running.
import { KEY, mainOf } from './model.js';

const DB = 'my-money-dashboard', DB_VERSION = 1;
export const isFull = e => !!e && (e.name === 'QuotaExceededError' || /quota/i.test(e.message || ''));
const conflict = () => Object.assign(new Error('Your data changed in another tab. It has been reloaded, so please try again.'), { conflict: true });

/* ---- IndexedDB: the main storage ---- */
const req = r => new Promise((ok, no) => { r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error); });
const done = t => new Promise((ok, no) => { t.oncomplete = () => ok(); t.onabort = () => no(t.reason || t.error || new Error('The save was cancelled.')); });

function openRaw() {
  return new Promise((ok, no) => {
    const timer = setTimeout(() => no(new Error('The database did not open.')), 6000);
    const r = indexedDB.open(DB, DB_VERSION);
    r.onupgradeneeded = () => { // only ever adds stores, never deletes one
      const d = r.result, has = n => d.objectStoreNames.contains(n);
      if (!has('tx')) d.createObjectStore('tx', { keyPath: 'id' }).createIndex('date', 'date');
      if (!has('meta')) d.createObjectStore('meta');
      if (!has('snapInfo')) d.createObjectStore('snapInfo', { keyPath: 'id' });
      if (!has('snapData')) d.createObjectStore('snapData');
    };
    r.onsuccess = () => { clearTimeout(timer); ok(r.result); };
    r.onerror = () => { clearTimeout(timer); no(r.error); };
  });
}
export async function openIdb() {
  let db;
  const connect = async () => { db = await openRaw(); db.onversionchange = () => { db.close(); db = null; }; db.onclose = () => { db = null; }; };
  await connect();
  const tx = async (stores, mode) => {
    if (!db) await connect();
    try { return db.transaction(stores, mode, { durability: 'strict' }); }
    catch (e) { if (e.name !== 'InvalidStateError') throw e; await connect(); return db.transaction(stores, mode, { durability: 'strict' }); }
  };
  return {
    kind: 'idb',
    async read() {
      const t = await tx(['meta', 'tx'], 'readonly');
      const [main, rows] = await Promise.all([req(t.objectStore('meta').get('main')), req(t.objectStore('tx').getAll())]);
      return main ? { ...main, tx: rows } : null;
    },
    // Writes one change in a single transaction: either all of it is stored or none of it.
    async apply({ main, put, del, baseRev }) {
      const t = await tx(['meta', 'tx'], 'readwrite'), end = done(t), meta = t.objectStore('meta'), rows = t.objectStore('tx');
      meta.get('main').onsuccess = e => {
        const cur = e.target.result;
        if (cur && cur.rev !== baseRev) { t.reason = conflict(); t.abort(); return; }
        try { del.forEach(id => rows.delete(id)); put.forEach(r => rows.put(r)); meta.put(main, 'main'); } catch (err) { t.reason = err; t.abort(); }
      };
      await end;
    },
    async replace(state) {
      const t = await tx(['meta', 'tx'], 'readwrite'), end = done(t), rows = t.objectStore('tx');
      try { rows.clear(); state.tx.forEach(r => rows.put(r)); t.objectStore('meta').put(mainOf(state), 'main'); } catch (e) { t.reason = e; t.abort(); }
      await end;
    },
    async clear() { const t = await tx(['meta', 'tx'], 'readwrite'), end = done(t); t.objectStore('tx').clear(); t.objectStore('meta').delete('main'); await end; },
    async addSnap(info, data) { const t = await tx(['snapInfo', 'snapData'], 'readwrite'), end = done(t); t.objectStore('snapInfo').put(info); t.objectStore('snapData').put(data, info.id); await end; },
    async listSnaps() { return req((await tx(['snapInfo'], 'readonly')).objectStore('snapInfo').getAll()); },
    async getSnap(id) { return req((await tx(['snapData'], 'readonly')).objectStore('snapData').get(id)); },
    async delSnap(id) { const t = await tx(['snapInfo', 'snapData'], 'readwrite'), end = done(t); t.objectStore('snapInfo').delete(id); t.objectStore('snapData').delete(id); await end; }
  };
}

/* ---- localStorage: used only when the browser has no working IndexedDB ---- */
export function openLocal() {
  const L = localStorage; L.setItem(KEY + '-test', '1'); L.removeItem(KEY + '-test');
  const P = KEY + '-snap-', keys = () => Object.keys(L).filter(k => k.startsWith(P));
  const write = s => { const raw = JSON.stringify(s); L.setItem(KEY, raw); L.setItem(KEY + '-check', checksum(raw)); };
  const read = () => { const r = L.getItem(KEY); return r ? JSON.parse(r) : null; };
  return {
    kind: 'local',
    async read() { return read(); },
    async apply({ main, put, del, baseRev }) {
      const cur = read(); if (cur && cur.rev !== baseRev) throw conflict();
      const m = new Map((cur ? cur.tx : []).map(t => [t.id, t])); del.forEach(id => m.delete(id)); put.forEach(t => m.set(t.id, t));
      write({ ...main, tx: [...m.values()] });
    },
    async replace(state) { write(state); },
    async clear() {},
    async addSnap(info, data) { L.setItem(P + info.id, JSON.stringify({ info, data })); },
    async listSnaps() { return keys().map(k => JSON.parse(L.getItem(k)).info); },
    async getSnap(id) { const r = L.getItem(P + id); return r && JSON.parse(r).data; },
    async delSnap(id) { L.removeItem(P + id); }
  };
}
/* ---- memory: sample data, or a browser that blocks all storage ---- */
export function openMemory(state = null) {
  const snaps = new Map();
  return {
    kind: 'memory',
    async read() { return state; },
    async apply({ main, put, del }) { const m = new Map((state ? state.tx : []).map(t => [t.id, t])); del.forEach(i => m.delete(i)); put.forEach(t => m.set(t.id, t)); state = { ...main, tx: [...m.values()] }; },
    async replace(s) { state = s; }, async clear() { state = null; },
    async addSnap(info, data) { snaps.set(info.id, { info, data }); }, async listSnaps() { return [...snaps.values()].map(s => s.info); },
    async getSnap(id) { return (snaps.get(id) || {}).data; }, async delSnap(id) { snaps.delete(id); }
  };
}
// Short fingerprint, to notice when something else changed the safety copy
export function checksum(s) { let a = 5381, b = 52711; for (let i = 0; i < s.length; i++) { const c = s.charCodeAt(i); a = a * 33 ^ c; b = b * 31 ^ c; } return s.length + '-' + (a >>> 0).toString(36) + (b >>> 0).toString(36); }
