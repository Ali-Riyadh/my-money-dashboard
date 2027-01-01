// Panels for debts, for writing several expenses at once, and for bank alerts. Same rules as sheets.js: check, save, then close.
import { $, esc, plain, fmt, withCur, unitName, val, uid, today, isDate, plural } from './util.js';
import { ar, tr } from './i18n.js';
import { store, commit } from './store.js';
import { V, save, convert, otherOf, setRate } from './currency.js';
import { people, open as openIn, nil } from './debts.js';
import { sentence, alertEntry } from './parse.js';
import { native, trip } from './native.js';
import { ui, money } from './screens.js';
import * as Sh from './sheets.js';

const S = V, { fail, close, toast, saveAs } = Sh, raw = () => store.S;
const find = id => people(raw()).find(x => x.p.id === id);

/* ---------- debts ---------- */
const WHAT = { lent: 'I lent money', borrowed: 'I borrowed money' };
/* what: 'lent', 'borrowed', or 'got' (they pay me back) and 'back' (I pay them back). d: the record being edited */
export function debtSheet(what = 'lent', who = 0, d) {
  const x = who && find(who), pay = what === 'got' || what === 'back', dir = what === 'lent' || what === 'back' ? 'out' : 'in';
  const due = pay && !d ? openIn(x).filter(c => what === 'got' ? x.left[c] > 0 : x.left[c] < 0) : [];
  const cu = d ? d.orig ? d.orig.cur : raw().base : due[0] || unitName(), amt = d ? d.orig ? d.orig.amount : raw().debts.find(r => r.id === d.id).amount : 0;
  const title = d ? 'Edit record' : pay ? what === 'got' ? `${esc(x.p.name)} pays you back` : `Pay back ${esc(x.p.name)}` : x ? what === 'lent' ? `Lend to ${esc(x.p.name)}` : `Borrow from ${esc(x.p.name)}` : 'Add debt';
  Sh.open(title, `${!x ? `<div class="seg">${['lent', 'borrowed'].map(k => `<button type="button" data-act="ddir" data-v="${k}" aria-pressed="${k === what}">${WHAT[k]}</button>`).join('')}</div>
  <label for="dWho">Person</label>${Sh.textInput('dWho', '', 60)}${raw().people.length ? `<div class="chips" style="margin-top:8px">${raw().people.map(p => `<button type="button" dir="auto" data-act="dwho" data-v="${p.id}">${esc(p.name)}</button>`).join('')}</div>` : ''}` : ''}
  <div class="split" style="align-items:end;margin-top:12px"><label for="tAmt" style="margin:0">Amount</label><div style="width:150px">${Sh.seg('tcur', [['IQD', 'IQD'], ['USD', '$']], cu)}</div></div><div style="height:4px"></div>${money('tAmt', amt, 'amt', cu)}<div class="small muted" id="tConv" aria-live="polite"></div><div id="tRate"></div>
  ${due.length ? `<div class="chips" style="margin-top:8px">${due.map(c => `<button type="button" data-act="dall" data-v="${c}">All of it: ${withCur(Math.abs(x.left[c]), c)}</button>`).join('')}</div>` : ''}
  <div class="notes" id="tNotes" role="group" aria-label="Tap banknotes to add them up"></div>
  <label for="dNote">Description (optional)</label>${Sh.textInput('dNote', d ? d.note : '')}
  <div class="two"><div><label for="dDate">Date</label><input id="dDate" type="date" min="2000-01-01" max="2100-12-31" value="${d ? d.date : today()}"></div><div><label for="dOff">Your balance</label><select id="dOff">${Sh.options([['', 'Change it'], ['1', 'Leave as it is']], d && d.off ? '1' : '')}</select></div></div>
  <p class="small muted" style="margin:6px 0 0">Choose Leave as it is if this happened before and your balance already includes it.</p>
  ${Sh.actions(pay && !d ? 'Record payment' : d ? 'Save changes' : 'Add debt', d ? 'deldebt' : '', d && d.id)}`, async () => {
    const amount = Sh.need('tAmt'); if (!amount) return; const date = $('dDate').value, u = Sh.sheet.u;
    if (!isDate(date) || date < '2000' || date > '2101') return fail('Choose a date between 2000 and 2100.', 'dDate');
    const rate = u !== raw().base && !raw().rate ? Sh.needRate() : 0; if (u !== raw().base && !raw().rate && !rate) return;
    let id = who, list = S().people;
    if (!id) {
      const name = $('dWho').value.trim(); if (!name) return fail('Write the name of the person.', 'dWho');
      const same = list.find(p => p.name.trim().toLowerCase() === name.toLowerCase()); id = same ? same.id : uid(); if (!same) list = [...list, { id, name }];
    }
    const way = Sh.sheet.what ? Sh.sheet.what === 'lent' ? 'out' : 'in' : d ? d.dir : dir, { owe, off, orig, ...rest } = d || {};
    const r = { ...rest, id: d ? d.id : uid(), who: id, dir: way, date, note: $('dNote').value.trim(), amount, entry: { cur: u, amount } }, now = raw().rate || rate;
    if ($('dOff').value) r.off = true;
    if (d && owe) { if (u !== owe.cur) r.owe = amount === amt && u === cu ? owe : { cur: owe.cur, amount: convert(amount, u, owe.cur, now) }; }
    else if (pay && !d) {
      // Paid in a currency they do not owe: it counts against the other one, at the rate of today
      const target = due.includes(u) ? u : otherOf(u), left = Math.abs(x.left[target]); let counts = target === u ? amount : convert(amount, u, target, now);
      if (target !== u && Math.abs(counts - left) < (target === 'USD' ? .01 : 250)) counts = left;
      if (counts > left && !nil(counts - left, target)) return fail(`Only ${withCur(left, target)} is left to pay back.`, 'tAmt');
      if (target !== u) r.owe = { cur: target, amount: counts };
    }
    ui.person = id; if (ui.tab === 'home' || ui.tab === 'plan') ui.tab = 'debts';
    await saveAs({ main: { people: list, debts: d ? S().debts.map(o => o.id === d.id ? r : o) : [...S().debts, r], ...(rate && setRate(rate)) } }, d ? 'Record saved' : pay ? 'Payment recorded' : 'Debt added');
  });
  Sh.useSheet({ what: x ? '' : what, u: cu }); Sh.entryCur(cu);
}
export function personSheet(p) {
  Sh.open('Edit person', `<label for="dName">Name</label>${Sh.textInput('dName', p.name, 60)}<label for="dInfo">Note (optional)</label>${Sh.textInput('dInfo', p.note || '')}${Sh.actions('Save changes', 'delperson', p.id)}`, async () => {
    const name = Sh.needName('dName', 'Write the name of the person.'); if (!name) return;
    if (S().people.some(o => o.id !== p.id && o.name.trim().toLowerCase() === name.toLowerCase())) return fail('You already have a person with that name.', 'dName');
    await saveAs({ main: { people: S().people.map(o => o.id === p.id ? { ...o, name, note: $('dInfo').value.trim() } : o) } }, 'Changes saved');
  });
}

/* ---------- the check screen: suggestions from a sentence or from bank alerts. Nothing is saved before the button. ---------- */
const HINT = { small: 'This is a very small amount. Check the zeros.', cash: 'Taking out cash is not spending. Tick it only if you want it counted.', declined: 'This payment seems to have failed.', again: 'You may have added this one already.' };
let rows = [], fromBank = false;
const readRows = () => rows.forEach((r, i) => { if (!$('kAmt' + i)) return; r.note = $('kNote' + i).value.trim(); r.amount = val('kAmt' + i); r.cat = $('kCat' + i).value; r.date = $('kDate' + i).value; if (fromBank) r.on = $('kOn' + i).checked; });
const rowHtml = (r, i) => {
  const miss = r.on !== false && (!r.amount ? 'Enter the amount' : !r.cat ? 'Choose a category' : '');
  return `<section class="check${r.on === false ? ' off' : ''}" id="k${i}">${fromBank ? `<label class="tick"><input type="checkbox" id="kOn${i}" ${r.on === false ? '' : 'checked'}><span>Add this one</span></label><div class="small muted src" dir="auto">${esc(r.src)}</div>` : ''}
  ${miss ? `<div class="need">${miss}</div>` : ''}${r.hint ? `<div class="small warn">${HINT[r.hint]}</div>` : ''}
  <div class="two"><div><label for="kNote${i}">Description</label>${Sh.textInput('kNote' + i, r.note)}</div><div><label for="kAmt${i}">Amount (${r.cur})</label>${money('kAmt' + i, r.amount, '', r.cur)}</div>
  <div><label for="kCat${i}">Category</label><select id="kCat${i}">${Sh.options([['', 'Choose'], ['inc', 'Income']], r.cat)}${Sh.catOptions(r.cat)}</select></div><div><label for="kDate${i}">Date</label><input id="kDate${i}" type="date" min="2000-01-01" max="2100-12-31" value="${r.date}"></div></div>
  ${fromBank ? '' : `<button type="button" class="txt danger" data-act="kdrop" data-v="${i}">Remove</button>`}</section>`;
};
const needsRate = () => !raw().rate && rows.some(r => r.on !== false && r.cur !== raw().base);
function draw() {
  Sh.open(fromBank ? 'Check your bank alerts' : 'Check your entries', `<p class="small muted" style="margin:0">Nothing is saved until you press the button.</p>${rows.map(rowHtml).join('')}${needsRate() ? Sh.rateBox(0) : ''}<div class="acts"><button class="pri">${fromBank ? 'Save ticked entries' : 'Save entries'}</button><button type="button" class="sec" data-act="close">${fromBank ? 'Later' : 'Cancel'}</button></div>`, saveRows);
}
export function dropRow(i) { readRows(); rows.splice(+i, 1); rows.length ? draw() : close(); }
async function saveRows() {
  readRows(); const on = rows.filter(r => r.on !== false), bad = on.find(r => !r.amount || !r.cat || !isDate(r.date));
  if (bad) { const at = rows.indexOf(bad); draw(); fail('Some entries still need an amount, a category or a date.'); $('k' + at).scrollIntoView({ block: 'start' }); return; }
  const rate = needsRate() ? Sh.needRate() : 0; if (needsRate() && !rate) return;
  const put = on.map(r => ({ id: uid(), date: r.date, type: r.cat === 'inc' ? 'inc' : 'exp', amount: r.amount, entry: { cur: r.cur, amount: r.amount }, note: r.note, ...(r.cat !== 'inc' && { cat: r.cat }) }));
  const inv = put.length ? await save({ put, ...(rate && { main: setRate(rate) }) }) : null;
  const seen = fromBank ? ui.alerts : []; if (fromBank) { native.dropAlerts(seen.map(a => a.id)); ui.alerts = native.alerts(); }
  close(); if (fromBank) ui.redraw();
  toast(put.length ? `${plural(put.length, 'entry', 'entries')} added` : 'Alerts cleared', inv || fromBank ? async () => { if (inv) await commit(inv); if (fromBank) { native.returnAlerts(seen); ui.alerts = native.alerts(); ui.redraw(); } } : null);
}
export function quickSheet(text = '') {
  Sh.open('Several at once', `<p style="margin:0">Write or say what you spent, with the amounts.</p><p class="small muted" style="margin:4px 0 8px">Example: ${ar ? '<bdi>فطور 5,000، سيارة أجرة 6,000، سوق 32,000</bdi>' : 'breakfast 5,000, taxi 6,000, market 32,000'}</p><textarea id="kText" dir="auto" rows="4" maxlength="2000" aria-label="Your expenses">${esc(text)}</textarea>
  <p class="small muted" style="margin:6px 0 0">To speak, use the microphone on your keyboard. Your keyboard may send your voice to its maker.</p><div class="acts"><button class="pri">Check</button></div>`, async () => {
    const list = sentence($('kText').value, S(), unitName()); if (!list.length) return fail('Write at least one expense.', 'kText');
    if (list.length > 40) return fail('That is too much for one time. Use up to 40 entries.', 'kText');
    rows = list; fromBank = false; draw();
  });
  $('kText').focus();
}

/* ---------- bank alerts ---------- */
export const bankRows = () => {
  const s = raw(), out = [];
  for (const a of ui.alerts) {
    const r = alertEntry(a, S()); if (!r) continue;
    const inBase = v => s.rate || r.cur === s.base ? convert(v, r.cur, s.base, s.rate) : NaN, day = d => Math.abs(new Date(d) - new Date(r.date)) <= 864e5;
    const twin = s.tx.some(t => day(t.date) && (t.type === 'inc') === (r.cat === 'inc') && (t.orig && t.orig.cur === r.cur ? Math.abs(t.orig.amount - r.amount) < .01 : Math.abs(t.amount - inBase(r.amount)) < 1)) || out.some(o => o.cur === r.cur && o.amount === r.amount && Math.abs(o.at - r.at) < 9e5);
    if (twin && !r.hint) r.hint = 'again'; r.on = !r.hint; out.push(r);
  }
  return out;
};
export function alertSheet() { rows = bankRows(); if (!rows.length) { native.dropAlerts(ui.alerts.map(a => a.id)); ui.alerts = []; ui.redraw(); return; } fromBank = true; draw(); }
const BANKY = /bank|pay|cash|wallet|card|\bqi\b|fib|مصرف|بنك|محفظة|بطاقة/i;
export function appSheet() {
  const on = new Set(native.alertInfo().apps.map(a => a.p)), all = native.appList().map(a => ({ ...a, on: on.has(a.p), bank: BANKY.test(a.l + ' ' + a.p) })).sort((a, b) => b.on - a.on || b.bank - a.bank || a.l.localeCompare(b.l));
  Sh.open('Choose your bank apps', `<p class="small muted" style="margin:0">Purselight ignores every other app. If your bank sends text messages, choose your messages app: only messages that mention an amount with a currency are kept.</p><div id="apps">${all.map((a, i) => `<label class="tick row"><input type="checkbox" data-app="${esc(a.p)}" id="ap${i}" ${a.on ? 'checked' : ''}><span dir="auto">${esc(a.l)}</span></label>`).join('')}</div><div class="acts stick"><button class="pri">Save choice</button></div>`, async () => {
    const pick = [...document.querySelectorAll('#apps input:checked')].map(e => all.find(a => a.p === e.dataset.app)).map(({ p, l }) => ({ p, l })); native.setAlertApps(pick); close(); ui.redraw(); toast(pick.length ? 'Bank alerts are on' : 'Bank alerts are off');
  });
}
export const accessSheet = () => Sh.open('Read bank alerts', `<p style="margin:0">When your bank app shows a payment, Purselight suggests the entry and you approve it. It needs no card number or bank password.</p>
  <p>Android will warn you that this permission lets an app read <b>all</b> your notifications. Purselight keeps only alerts that mention an amount, from the apps you choose next. It skips messages with codes or passwords, and it has no internet permission, so it cannot send anything.</p>
  <p class="small muted">If the switch is grey or Android says the setting is restricted: open App info below, tap the three dots at the top, choose Allow restricted settings, then come back here.</p>
  <div class="acts"><button class="pri">Open phone settings</button><button type="button" class="sec" data-act="appinfo">App info</button></div>`, async () => { trip.at = Date.now(); native.askAlerts(); });
