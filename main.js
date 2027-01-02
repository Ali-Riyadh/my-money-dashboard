// Connects taps and typing to the rest of the app, and draws the current screen.
import { $, esc, num, plain, val, roundU, typing, unitName, setUnit, latin, setHidden, fmt, today, shift, uid, plural, mLong } from './util.js';
import { store, onChange, init, commit, replaceAll, snapshot, listSnaps, getSnap, startDemo, stopDemo, askPersist, reload, autoBackup } from './store.js';
import { blank } from './model.js';
import * as F from './finance.js';
import { ui, screens, txList, storageState } from './screens.js';
import * as Sh from './sheets.js';
import * as Mo from './more.js';
import * as D from './debts.js';
import { backupText, backupName, readBackup, csvText, giveFile } from './backup.js';
import * as lock from './lock.js';
import { pwa, start as startPwa, install, applyUpdate } from './pwa.js';
import { probe, pickSegment } from './charts.js';
import { V, save, otherOf, named } from './currency.js';
import { sample } from './sample.js';
import { setLang, tr } from './i18n.js';
import { native, trip } from './native.js';

const S = V, raw = () => store.S, by = (k, v) => S()[k].find(x => String(x.id) === String(v)), main = $('main'); let locked = false, lastDay = today(), lastCur = '';

/* ---------- drawing ---------- */
let told = '';
function look() {
  setLang(raw().lang); if (native && raw().lang !== told) native.lang(told = raw().lang);
  const dark = S().theme === 'dark' || S().theme === 'auto' && matchMedia('(prefers-color-scheme:dark)').matches;
  document.documentElement.dataset.theme = dark ? 'dark' : 'light'; document.querySelector('meta[name=theme-color]').content = dark ? '#0f1517' : '#eef2f3';
  if (native) native.bars(dark);
}
function render() {
  if (locked) return;
  if (store.blocked) return blockedScreen();
  look(); setHidden(!ui.show); setUnit(S().view); lastCur = F.cur(S());
  main.innerHTML = screens[ui.tab](S());
  document.querySelectorAll('nav [data-v],#gear').forEach(b => b.dataset.v === ui.tab ? b.setAttribute('aria-current', 'page') : b.removeAttribute('aria-current'));
  $('eye').setAttribute('aria-label', !ui.show ? 'Show amounts' : 'Hide amounts');
  $('eye').innerHTML = `<svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="M2 12s4-7 10-7 10 7 10 7-4 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/>${!ui.show ? '<path d="M4 20L20 4"/>' : ''}</svg>`;
  $('cur').textContent = S().view === 'USD' ? '$' : 'IQD'; $('cur').setAttribute('aria-label', `Amounts in ${S().view}. Switch currency`);
  chrome();
}
function chrome() {
  const st = storageState(); $('status').className = 'status ' + st.cls; $('status').innerHTML = `<i></i>${st.short}`;
  $('banner').innerHTML = (pwa.update ? '<div class="banner">A new version is ready. Your data stays as it is.<button class="txt" data-act="update">Update</button></div>' : '')
    + (store.demo ? '<div class="banner">Sample data, nothing is saved.<button class="txt" data-act="undemo">Exit</button></div>' : store.kind === 'memory' ? `<div class="banner bad" role="alert">${esc(st.long)}</div>` : '')
    + (store.demo ? '' : store.notices.map((n, i) => `<div class="banner">${esc(n)}<button class="txt" data-act="notice" data-v="${i}">OK</button></div>`).join(''));
}
function blockedScreen() {
  look(); document.querySelector('nav').hidden = true; $('gear').hidden = $('eye').hidden = $('status').hidden = $('cur').hidden = true;
  main.innerHTML = `<div class="hero" style="padding-top:20px"><div class="v" style="font-size:28px">Your data is safe, but this version cannot open it</div><p>${esc(store.blockedWhy || 'It was saved by a newer version of the dashboard. Update the app, then open it again.')}</p><p>Nothing has been changed. Save a copy of the original data now, and keep using the earlier file until this is fixed.</p><div class="acts"><button class="pri" data-act="saveraw">Save original data</button></div></div>`;
}
function go(tab, push = true) {
  if (tab !== ui.tab && push) try { history.pushState({ tab }, ''); } catch (e) {}
  if (tab === 'home') ui.view = F.cur(S());
  if (tab !== 'activity') { ui.filter = { ...F.NO_FILTER }; ui.shown = 100; }
  if (tab === 'settings') bank(); ui.tab = tab; render(); scrollTo(0, 0); if (tab === 'settings') details();
}
async function details() {
  ui.snaps = await listSnaps().catch(() => []); try { ui.usage = (await navigator.storage.estimate()).usage; } catch (e) { ui.usage = null; }
  const el = document.activeElement; if (ui.tab === 'settings' && !(el && el.tagName === 'INPUT')) { const y = scrollY; render(); scrollTo(0, y); }
}
/* Alerts from the chosen bank apps, collected while the app was closed */
function bank() { if (native && native.alertInfo) { ui.bank = native.alertInfo(); ui.alerts = ui.bank && ui.bank.allowed && ui.bank.apps.length ? native.alerts() : []; } }
ui.redraw = () => { bank(); render(); };
window.alertsChanged = () => { const n = ui.alerts.length; bank(); if (!locked && !Sh.isOpen() && !document.body.classList.contains('typing') && ui.alerts.length !== n) render(); };
/* Only how amounts are shown changes. The first time, the rate is asked for. */
async function setView(v) { if (v === S().view) return; const set = () => commit({ main: { view: v } }); if (v !== raw().base && !raw().rate) return Sh.rateSheet(set); await set(); }
const showOnly = f => { ui.filter = { ...F.NO_FILTER, ...f }; ui.shown = 100; if (ui.tab !== 'activity') try { history.pushState({ tab: 'activity' }, ''); } catch (e) {} ui.tab = 'activity'; render(); scrollTo(0, 0); };
const press = b => b.parentElement.querySelectorAll('button').forEach(x => x.setAttribute('aria-pressed', x === b));
const { saveAs, toast } = Sh;
const swapped = m => prev => { go('home'); toast(m, () => replaceAll(prev, 'Before undo')); };

/* ---------- what each button does ---------- */
const A = {
  tab: v => go(v), month(v) { ui.view = shift(ui.view, +v); ui.shown = 100; render(); }, year(v) { ui.year += +v; render(); }, range(v) { ui.range = v; render(); },
  hide() { ui.show = !ui.show; render(); }, peek() { ui.show = true; render(); Sh.peek(); }, theme: v => commit({ main: { theme: v } }), lang: v => commit({ main: { lang: v } }),
  quick: () => Mo.quickSheet(), kdrop: v => Mo.dropRow(v), alerts: () => Mo.alertSheet(),
  bankon: () => Mo.accessSheet(), bankapps: () => Mo.appSheet(), appinfo() { trip.at = Date.now(); native.appInfo(); }, bankoff() { native.setAlertApps([]); native.dropAlerts(ui.alerts.map(a => a.id)); bank(); render(); toast('Bank alerts are off'); },
  debt: () => Mo.debtSheet(), ddir(v, b) { Sh.sheet.what = v; press(b); }, dwho(v, b) { $('dWho').value = b.textContent; press(b); }, dall(v) { const x = D.people(raw()).find(p => p.p.id === ui.person); document.querySelector(`[data-act=tcur][data-v=${v}]`).click(); $('tAmt').value = plain(Math.abs(x.left[v]), v); Sh.entryNote(); },
  person(v) { ui.person = +v; go('person'); }, editperson: v => Mo.personSheet(by('people', v)), dlend: v => Mo.debtSheet('lent', +v), dborrow: v => Mo.debtSheet('borrowed', +v), dgot: v => Mo.debtSheet('got', +v), dback: v => Mo.debtSheet('back', +v),
  editdebt(v) { const d = by('debts', v); Mo.debtSheet(d.dir === 'out' ? 'lent' : 'borrowed', d.who, d); }, deldebt: v => saveAs({ main: { debts: S().debts.filter(d => String(d.id) !== v) } }, 'Record deleted'),
  delperson(v) {
    const p = by('people', v), n = S().debts.filter(d => d.who === p.id).length;
    Sh.ask('Delete this person?', n ? `This also deletes ${plural(n, 'record')} and takes back their effect on your balance.` : 'There are no records for this person.', 'Delete', async () => { ui.tab = 'debts'; await saveAs({ main: { people: S().people.filter(x => x.id !== p.id), debts: S().debts.filter(d => d.who !== p.id) } }, 'Person deleted'); });
  },
  add: () => Sh.txSheet(), edit: v => Sh.txSheet(by('tx', v)), close: Sh.close, more() { ui.shown += 100; $('list').innerHTML = txList(S()); },
  cat: v => showOnly({ cat: v }), catall: v => showOnly(ui.range === 'year' ? { cat: v, yr: String(ui.year) } : { cat: v, yr: 'all' }),
  filters: () => Sh.filterSheet(n => { ui.filter = n; ui.shown = 100; render(); }), nofilter() { ui.filter = { ...F.NO_FILTER, q: ui.filter.q }; render(); }, ftype(v, b) { Sh.sheet.ftype = v; press(b); },
  type(v, b) { Sh.sheet.type = v; press(b); $('catbox').hidden = v === 'inc'; }, chip(v, b) { Sh.sheet.cat = v; Sh.sheet.touched = true; press(b); },
  note(v) { const a = $('tAmt'); a.value = plain(Math.min(999999999999, val('tAmt') + +v), a.dataset.u); Sh.entryNote(); }, noteclear() { $('tAmt').value = ''; Sh.entryNote(); }, tcur(v, b) { press(b); Sh.entryCur(v); },
  day: v => showOnly({ from: v, to: v }),
  view: v => setView(v), cur: () => setView(otherOf(S().view)), rate: () => Sh.rateSheet(),
  base: v => commit({ main: { base: v, view: v } }), dir(v, b) { Sh.sheet.dir = +v; press(b); },
  deltx: v => saveAs({ del: [+v] }, 'Entry deleted'),
  rule: v => Sh.ruleSheet(by('rules', v)), delrule: v => saveAs({ main: { rules: S().rules.filter(r => String(r.id) !== v) } }, 'Will not repeat again, past entries kept'),
  budget: v => Sh.budgetSheet(v), target: Sh.targetSheet, budgetreset(v) { const b = { ...S().budgets }; delete b[v]; return saveAs({ main: { budgets: b } }, 'Using the usual budget'); },
  bill: v => Sh.billSheet(v && by('bills', v)), pay: (v, b) => Sh.paySheet(by('bills', v), b.dataset.m), skip: (v, el) => saveAs({ main: { bills: S().bills.map(b => String(b.id) === v ? { ...b, skip: el.dataset.m } : b) } }, `Skipped for ${mLong(el.dataset.m)}`),
  delbill: v => saveAs({ main: { bills: S().bills.filter(b => String(b.id) !== v) } }, 'Bill deleted, past payments kept'),
  goal: v => Sh.goalSheet(v && by('goals', v)), move: v => Sh.moveSheet(by('goals', v)), delgoal: v => saveAs({ main: { goals: S().goals.filter(g => String(g.id) !== v) } }, 'Goal deleted, its money is free again'),
  category: v => Sh.catSheet(v && by('cats', v)),
  async delcat(v) {
    const fix = x => x.cat === v ? { ...x, cat: 'other' } : x; await snapshot('Before deleting a category');
    return saveAs({ main: { cats: S().cats.filter(c => c.id !== v), bills: S().bills.map(fix), rules: S().rules.map(fix) }, put: S().tx.filter(t => t.cat === v).map(fix) }, 'Category deleted, its entries moved to Other');
  },
  salary: () => Sh.salarySheet(() => go('home')),
  cyclereset(v) {
    const cycles = { ...S().cycles }; delete cycles[v]; // the salary stays in the month it was added for
    return saveAs({ main: { cycles }, put: F.month(S(), v).tx.filter(t => t.salary && t.date < v + '-01').map(t => ({ ...t, budgetMonth: v })) }, 'Budget starts on the 1st');
  },
  older: async () => { const put = store.older; await saveAs({ put }, `${plural(put.length, 'entry', 'entries')} added`); store.older = null; render(); }, olderno() { store.older = null; render(); },
  snooze: () => commit({ main: { snooze: today() } }), notice(v) { store.notices.splice(+v, 1); chrome(); },
  async export() { if (await giveFile(backupName(), 'application/json', backupText({ ...raw(), lastBackup: today() }))) { await commit({ main: { lastBackup: today() } }); toast('Backup file created'); } },
  async csv() { if (await giveFile(`purselight-${today()}.csv`, 'text/csv', csvText(named(raw())))) toast('CSV file created'); },
  import() { trip.at = Date.now(); $('file').click(); },
  erase: () => Sh.ask('Erase everything?', `This removes all ${plural(S().tx.length, 'entry', 'entries')}, bills, goals and settings from the app. A restore point stays on this phone, but save a backup file first to be sure.`, 'Erase everything', async () => { const prev = await replaceAll(blank(), 'Before erasing everything'); if (native && native.dropAlerts) native.dropAlerts(ui.alerts.map(a => a.id)); bank(); swapped('Everything erased')(prev); }),
  async snapnow() { await snapshot('Made by you'); await details(); toast('Restore point made'); },
  async snap(v) {
    const raw = await getSnap(v); let next;
    if (!raw) return toast('That restore point is no longer here.');
    ui.raw = raw; const dl = '<button type="button" class="sec" data-act="snapfile">Save as a file</button>';
    try { next = readBackup(raw); } catch (e) { return Sh.open('This copy cannot be restored', `<p>${esc(e.message)} You can still save it as a file.</p><div class="acts">${dl}</div>`, null); }
    Sh.previewSheet(next, 'Go back to this point?', 'Before going back', swapped('Restored'), dl);
  },
  snapfile: () => giveFile(`purselight-restore-point-${today()}.json`, 'application/json', ui.raw), saveraw: () => giveFile(`purselight-original-${today()}.json`, 'application/json', store.blocked),
  async persist() { const ok = await askPersist(); render(); toast(ok ? 'Protected from automatic cleanup' : 'The browser said no for now. Installing the app usually helps.'); },
  demo() { ui.show = true; startDemo(sample(raw().lang)); go('home'); }, async undemo() { ui.show = false; await stopDemo(); $('toast').hidden = true; go('home'); },
  install, update: applyUpdate,
  pinon: () => Sh.open('Set a PIN', `<label for="n1">New PIN, 6 to 10 digits</label><input id="n1" type="password" inputmode="numeric" autocomplete="off" maxlength="10"><label for="n2">Type it again</label><input id="n2" type="password" inputmode="numeric" autocomplete="off" maxlength="10"><div class="acts"><button class="pri">Set PIN</button></div>`, async () => {
    const p = latin($('n1').value); if (!/^\d{6,10}$/.test(p)) return Sh.fail('Use 6 to 10 digits.', 'n1'); if (/^(\d)\1+$/.test(p) || '01234567890'.includes(p) || '09876543210'.includes(p)) return Sh.fail('That PIN is too easy to guess.', 'n1'); if (p !== latin($('n2').value)) return Sh.fail('The two PINs are different.', 'n2');
    const code = await lock.turnOn(p, 0, raw().lang === 'ar'); guard();
    Sh.open('Write down this code', `<p style="margin:0">If you forget the PIN, only this code opens the app. It is shown once. Keep it off this phone.</p><div class="code-show" dir="ltr">${code}</div><div class="acts"><button class="pri">I wrote it down</button></div>`, () => { Sh.close(); render(); toast('PIN lock is on'); });
  }),
  pinoff: () => Sh.open('Turn off the PIN', `<label for="n1">Current PIN</label><input id="n1" type="password" inputmode="numeric" autocomplete="off" maxlength="10"><div class="acts"><button class="pri">Turn off PIN</button></div>`, async () => { if (!await lock.check(latin($('n1').value))) return Sh.fail(wrong(), 'n1'); lock.turnOff(); guard(); Sh.close(); render(); toast('PIN lock is off'); }),
  bioon: () => Sh.open('Fingerprint or face', `<p class="small muted" style="margin:0">Every fingerprint or face saved on this phone will open Purselight. Face unlock can be easier to fool than a fingerprint. Your PIN keeps working.</p><label for="n1">Current PIN</label><input id="n1" type="password" inputmode="numeric" autocomplete="off" maxlength="10"><div class="acts"><button class="pri">Continue</button></div>`, async () => {
    if (!await lock.check(latin($('n1').value))) return Sh.fail(wrong(), 'n1');
    trip.at = Date.now(); const r = await native.askBio(tr('Turn on for Purselight'), tr('Cancel')); if (r === 'ok') lock.setBio(true); if (locked) return r === 'ok' && Sh.close();
    if (r !== 'ok') return Sh.isOpen() && Sh.fail(r === 'wait' ? 'Too many tries. Wait a little and try again.' : 'Not confirmed, so it is still off. Try again.');
    Sh.close(); render(); toast('Fingerprint or face is on');
  }),
  biooff() { lock.setBio(false); render(); toast('Fingerprint or face is off'); },
  biouse: () => scan(), usecode: () => showLock(true, false), usepin: () => showLock(false, false)
};
const wrong = () => lock.waitLeft() ? `Too many tries. Wait ${lock.waitLeft()} seconds.` : 'That is not right. Try again.';

/* ---------- PIN screen ---------- */
const bioReady = () => !!native && lock.bio() && native.bio() === 'ok';
const guard = () => native && native.hidePreview(lock.isOn());
/* leaving: the lock goes up while the app is on its way out, so nothing is asked until it is back */
function showLock(code = false, ask = true, leaving = false) {
  locked = true; left = 0; ui.show = false; document.body.classList.add('locked'); Sh.hold(); main.innerHTML = ''; $('toast').hidden = true; look();
  document.querySelector('header').inert = document.querySelector('nav').inert = true;
  $('lock').hidden = false;
  $('lock').innerHTML = `<form><h2>Purselight is locked</h2><label for="pin">${code ? 'Recovery code' : 'PIN'}</label><input id="pin" class="${code ? 'code' : ''}" ${code ? 'autocapitalize="characters"' : 'type="password" inputmode="numeric" maxlength="10"'} autocomplete="off" enterkeyhint="go"><p class="err" role="alert" hidden></p><div class="acts"><button class="pri">Open</button></div>${!code && bioReady() ? '<button type="button" class="sec bio" data-act="biouse">Use fingerprint or face</button>' : ''}<button type="button" class="txt" data-act="${code ? 'usepin' : 'usecode'}">${code ? 'Use the PIN' : 'Forgot the PIN?'}</button></form>`;
  if (leaving) return; if (ask && !code && bioReady()) scan(); else $('pin').focus();
}
/* The phone's own fingerprint or face window. If the phone closed it because the app was left, it comes back when the app does. */
let left = 0, away = false, scanning = false, again = false, refused = 0, gone = false;
window.appStopped = () => { gone = true; refused = 0; }; // the Android app was really left, not only covered by the scan window
async function scan() {
  if (scanning || !bioReady()) return; scanning = true; again = gone = false;
  const r = await native.askBio(tr('Open Purselight'), tr('Use PIN')); scanning = false;
  if (!locked) return; if (r === 'ok') return enter();
  if (r === 'gone' || gone) { if (again) scan(); return; }
  refused = Date.now(); if (r === 'wait') { const e = $('lock').querySelector('.err'); e.hidden = false; e.textContent = 'Too many tries. Use the PIN.'; }
}
async function enter() { locked = false; left = 0; document.body.classList.remove('locked'); $('lock').hidden = true; $('lock').innerHTML = ''; document.querySelector('header').inert = document.querySelector('nav').inert = false; await opened(); Sh.release(); }
async function unlock() {
  const byCode = $('pin').classList.contains('code'), e = $('lock').querySelector('.err'), ok = await lock.check(latin($('pin').value), byCode ? 'code' : 'pin');
  if (!ok) { e.hidden = false; e.textContent = wrong(); $('pin').value = ''; return; }
  if (byCode) { lock.turnOff(); guard(); }
  await enter();
  if (byCode) toast('PIN removed. Set a new one in Settings.');
}

/* ---------- events ---------- */
document.addEventListener('click', async e => {
  const yes = e.target.closest('form .pri');
  // Forms are handled on the button click (Enter triggers it too), because file previews can block real form submission
  if (yes && !yes.dataset.act) {
    e.preventDefault(); const f = yes.form;
    if (f.id === 'setup') return saveSetup(); if (f.closest('#lock')) return unlock(); return Sh.submit();
  }
  const b = e.target.closest('[data-act]');
  if (!b) { if (e.target === $('dlg')) Sh.close(); return; }
  try { await A[b.dataset.act](b.dataset.v, b); } catch (err) { chrome(); toast(err.shown ? err.message : 'That did not work. Nothing was changed.'); }
});
document.addEventListener('submit', e => e.preventDefault());
async function saveSetup() {
  const s = S(), bal = val('sBal'), budget = val('sBud'), first = !s.tx.length && !s.start && !s.budget && !s.salary, m = { salary: val('sSal'), budget, budgets: keep(budget) };
  if (bal !== Math.max(0, roundU(F.balance(s)))) m.start = bal - (F.balance(s) - s.start);
  try { const inv = await save({ main: m }); if (first) { ui.show = true; go('home'); askPersist().then(render); } toast('Numbers saved', () => commit(inv)); } catch (e) { chrome(); toast(e.message); }
}
const keep = b => Sh.keepPastBudgets(b);
document.addEventListener('input', e => {
  const t = e.target; Sh.showDate(t);
  if (t.classList.contains('money')) { const u = t.dataset.u, tail = latin(t.value.slice(t.selectionStart)).replace(/[^\d.]/g, '').length; t.value = typing(t.value, u); let p = t.value.length, n = tail; while (n && p > 0) { p--; if (/[\d.]/.test(t.value[p])) n--; } t.setSelectionRange(p, p);
    if (t.id === 'tAmt' || (t.id === 'rRate' && $('tConv'))) Sh.entryNote(); if (t.id === 'yAmt') Sh.salaryNote(); }
  else if (t.id === 'tNote') Sh.noteTyped(t.value);
  else if (t.id === 'q') { ui.filter.q = t.value; ui.shown = 100; $('list').innerHTML = txList(S()); }
  else if (['yFor', 'yStart', 'yHas'].includes(t.id)) Sh.salaryNote();
  else if (t.id === 'after') lock.setDelay(+t.value);
});
$('file').onchange = async e => {
  const f = e.target.files[0]; e.target.value = ''; if (!f) return;
  if (f.size > 1e8) return toast('That file is too large to be a Purselight backup.');
  let next; try { next = readBackup(await f.text()); } catch (err) { return toast(err.message || 'Could not read that file.'); }
  if (store.demo) await stopDemo();
  Sh.previewSheet(next, 'Import this backup?', 'Before importing a backup', swapped('Backup imported'));
};
document.addEventListener('pointermove', e => { if (e.pointerType === 'mouse' || e.buttons) probe(e); });
document.addEventListener('pointerdown', e => { probe(e); pickSegment(e); });
const field = t => t.matches && t.matches('input:not([type=date]):not([type=month]):not([type=file]),textarea');
document.addEventListener('focusin', e => document.body.classList.toggle('typing', field(e.target) && matchMedia('(pointer:coarse)').matches));
document.addEventListener('focusout', () => document.body.classList.remove('typing'));
matchMedia('(prefers-color-scheme:dark)').addEventListener('change', () => look());
addEventListener('popstate', e => { if (Sh.isOpen()) Sh.close(); if (!locked) go((e.state && e.state.tab) || 'home', false); });
// The phone's back button in the Android app: close a sheet, then go to Home, then ask before leaving
window.appBack = () => { if (Sh.isOpen()) { Sh.close(); return true; } if (!locked && !store.blocked && ui.tab !== 'home') { go(ui.tab === 'person' ? 'debts' : 'home', false); return true; } if (locked || store.blocked) return false; askLeave(); return true; };
const askLeave = () => Sh.open('Close Purselight?', `<p style="margin:0">${lock.isOn() ? 'It will lock when it closes.' : 'Everything you saved is kept.'}</p><div class="acts two"><button class="pri">Yes</button><button type="button" class="sec" data-act="close">No</button></div>`, () => { Sh.close(); if (canLock()) showLock(false, false, true); native.leave(); });
const canLock = () => lock.isOn() && !locked && !store.blocked;
/* Amounts are hidden each time the app is opened or left. Only the eye shows them, and that is never saved. Choosing a file or a phone setting does not count as leaving, up to 2 minutes. */
let gap = 0;
function cover() { if (!ui.show || store.demo) return; ui.show = false; if (locked || store.blocked) return; const y = scrollY; render(); scrollTo(0, y); Sh.peek(); }
document.addEventListener('visibilitychange', async () => {
  document.body.classList.toggle('away', document.hidden && lock.isOn()); // nothing readable in the recent-apps view
  if (document.hidden) {
    gap = Date.now(); if (gap - trip.at >= 3000) cover();
    autoBackup(backupText, true); if (!canLock()) return;
    left = gap; away = left - trip.at < 3000; if (!away && !lock.delay()) showLock(false, false, true); return;
  }
  if (gap && Date.now() - gap >= 120000) cover(); gap = 0;
  if (locked) { if (scanning) again = true; else if (Date.now() - refused > 1500 && !$('lock').querySelector('.code') && !$('pin').value) { if (bioReady()) scan(); else $('pin').focus(); } return; }
  if (canLock() && left && Date.now() - left >= Math.max(lock.delay(), away ? 120 : 0) * 1000) return showLock(); left = 0;
  if (!locked && !store.blocked) bankBack();
  if (!locked && !store.blocked && !Sh.isOpen()) { if (native && ui.tab === 'settings' && !document.body.classList.contains('typing')) render(); await reload().catch(() => {}); if (today() !== lastDay) { if (ui.view === lastCur) ui.view = F.cur(S()); lastDay = today(); render(); } await addDue(); }
});

/* Back from the phone's settings: go straight on to choosing the bank apps */
function bankBack() { const was = ui.bank && ui.bank.allowed, n = ui.alerts.length; bank(); if (!was && ui.bank && ui.bank.allowed && !ui.bank.apps.length) { render(); return Mo.appSheet(); } if (ui.alerts.length !== n && !Sh.isOpen() && !document.body.classList.contains('typing')) render(); }

/* ---------- start ---------- */
async function addDue() {
  if (store.demo || store.blocked) return; const c = F.dueRules(raw()); if (!c) return;
  try { const inv = await commit(c); toast(`${plural(c.put.length, 'repeating entry', 'repeating entries')} added`, () => commit({ put: inv.put, del: inv.del })); } catch (e) { chrome(); }
}
async function opened() {
  ui.view = F.cur(S()); bank();
  render(); autoBackup(backupText); await addDue();
  if (new URLSearchParams(location.search).has('add') && !store.blocked) { try { history.replaceState(history.state, '', location.pathname); } catch (e) {} Sh.txSheet(); }
}
addEventListener('unhandledrejection', e => e.preventDefault()); // details of failures stay out of the console
onChange(() => { autoBackup(backupText); if (ui.tab === 'settings') details(); render(); });
startPwa(() => { if (!locked) { chrome(); if (ui.tab === 'settings' && !Sh.isOpen() && !document.body.classList.contains('typing')) render(); } });
(async () => {
  try { await init(); } catch (e) { store.blocked = store.blocked || (() => { try { return localStorage.getItem('iqd-money-dashboard-v1') || '{}'; } catch (x) { return '{}'; } })(); store.blockedWhy = 'The storage on this phone could not be read. Close other tabs of the dashboard and open it again.'; }
  lock.upgrade(); guard(); if (lock.isOn() && !store.blocked) showLock(); else await opened();
})();
