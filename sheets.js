// The panels that slide up for adding and editing. Each one checks its input, saves, then closes.
import { $, esc, plain, fmt, num, uid, today, shift, mName, mLong, dName, isDate, isMonth, plural } from './util.js';
import { store, commit, replaceAll } from './store.js';
import { guessCategory, FREQ } from './model.js';
import * as F from './finance.js';
import { ui, money } from './screens.js';
import { summary } from './backup.js';

const dlg = $('dlg'); let onSubmit = null, busy = false; export let sheet = {};
export const isOpen = () => dlg.open;
export const close = () => dlg.close();
export function open(title, body, submit) {
  dlg.innerHTML = `<form novalidate><div class="split" style="align-items:center"><h2 tabindex="-1" autofocus dir="auto">${title}</h2><button type="button" class="icon" data-act="close" aria-label="Close"><svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" aria-hidden="true"><path d="M5 5l14 14M19 5L5 19"/></svg></button></div>${body}</form>`;
  onSubmit = submit; busy = false; if (!dlg.open) dlg.showModal(); dlg.scrollTop = 0;
}
export function fail(m, id) {
  let e = dlg.querySelector('.err');
  if (!e) { e = document.createElement('p'); e.className = 'err'; e.setAttribute('role', 'alert'); dlg.querySelector('.acts').before(e); }
  e.textContent = m; e.scrollIntoView({ block: 'nearest' }); if (id && $(id)) $(id).focus();
}
/* A second tap while saving is ignored. If saving fails the sheet stays open with everything typed. */
export async function submit() { if (busy || !onSubmit) return; busy = true; try { await onSubmit(); } catch (e) { if (dlg.open) fail(e.shown ? e.message : 'That did not work. Nothing was changed.'); else toast(e.message); } finally { busy = false; } }
export const ask = (title, text, yes, fn) => open(title, `<p>${text}</p><div class="acts"><button class="pri">${yes}</button><button type="button" class="sec" data-act="close">Cancel</button></div>`, async () => { await fn(); close(); });
let timer;
export function toast(m, undo) {
  const t = $('toast'); t.innerHTML = `<span>${esc(m)}</span>`;
  if (undo) { const b = document.createElement('button'); b.textContent = 'Undo'; b.onclick = async () => { t.hidden = true; try { await undo(); } catch (e) { toast(e.message); } }; t.append(b); }
  t.hidden = false; clearTimeout(timer); timer = setTimeout(() => t.hidden = true, undo ? 7000 : 4000);
}
/* Save a change, close the sheet and offer Undo */
export async function saveAs(change, message, undoable = true) { const inverse = await commit(change); if (dlg.open) close(); toast(message, undoable ? () => commit(inverse) : null); }

const S = () => store.S;
const actions = (yes, del, id) => `<div class="acts"><button class="pri">${yes}</button>${del ? `<button type="button" class="sec danger" data-act="${del}" data-v="${id}">Delete</button>` : ''}</div>`;
const seg = (act, items, on) => `<div class="seg">${items.map(([k, l]) => `<button type="button" data-act="${act}" data-v="${k}" aria-pressed="${k === on}">${l}</button>`).join('')}</div>`;
const options = (items, on) => items.map(([v, l]) => `<option value="${esc(v)}" ${v === on ? 'selected' : ''}>${esc(l)}</option>`).join('');
const catOptions = on => options(S().cats.map(c => [c.id, c.name]), on);
const textInput = (id, v, max = 120) => `<input id="${id}" dir="auto" maxlength="${Math.max(max, v.length)}" autocomplete="off" enterkeyhint="done" value="${esc(v)}">`;
const need = (id, what) => { const v = num($(id).value); if (!v) { fail(what || 'Enter an amount above zero.', id); return 0; } return v; };
const needName = (id, what) => { const v = $(id).value.trim(); if (!v) fail(what, id); return v; };

/* ---------- entries ---------- */
const NOTES = [[250, '#3d6690'], [500, '#41707a'], [1000, '#7d5b3a'], [5000, '#2c5a9c'], [10000, '#2f7446'], [25000, '#a83a37'], [50000, '#8a4a78']];
const chips = on => S().cats.map(c => `<button type="button" data-act="chip" data-v="${c.id}" aria-pressed="${c.id === on}">${esc(c.name)}</button>`).join('');
export function noteTyped(text) { if (sheet.touched) return; sheet.cat = guessCategory(text, S().cats) || ''; $('chips').innerHTML = chips(sheet.cat); }
export function txSheet(t) {
  const fresh = !t; t = t || { type: 'exp', amount: 0, note: '', date: ui.view === F.cur(S()) ? today() : F.startOf(S(), ui.view), cat: '' };
  sheet = { type: t.type, cat: t.cat || '', touched: !!t.cat };
  open(fresh ? 'Add entry' : 'Edit entry', `${seg('type', [['exp', 'Spending'], ['inc', 'Income']], t.type)}
  <label for="tAmt">Amount (IQD)</label>${money('tAmt', t.amount, 'amt')}
  <div class="notes" role="group" aria-label="Tap banknotes to add them up">${NOTES.map(([v, c]) => `<button type="button" style="--n:${c}" data-act="note" data-v="${v}" aria-label="Add ${plain(v)}">${plain(v)}</button>`).join('')}<button type="button" class="clear" data-act="noteclear">Clear</button></div>
  <label for="tNote">Description (optional)</label>${textInput('tNote', t.note)}
  <div id="catbox" ${t.type === 'inc' ? 'hidden' : ''}><div class="lab">Category</div><div class="chips" id="chips">${chips(sheet.cat)}</div></div>
  <div class="${fresh ? 'two' : ''}"><div><label for="tDate">Date</label><input id="tDate" type="date" min="2000-01-01" max="2100-12-31" value="${t.date}"></div>
  ${fresh ? `<div><label for="tRep">Repeat</label><select id="tRep"><option value="">Never</option>${options(Object.entries(FREQ))}</select></div>` : ''}</div>
  <details ${t.desc ? 'open' : ''}><summary>Notes</summary><textarea id="tDesc" dir="auto" aria-label="Notes" maxlength="1000">${esc(t.desc || '')}</textarea></details>
  ${actions(fresh ? 'Add entry' : 'Save entry', fresh ? '' : 'deltx', t.id)}`, async () => {
    const amount = need('tAmt'), date = $('tDate').value; if (!amount) return;
    if (!isDate(date) || date < '2000' || date > '2101') return fail('Choose a date between 2000 and 2100.', 'tDate');
    const { cat, bill, salary, desc, budgetMonth, ...rest } = t, r = { ...rest, id: fresh ? uid() : t.id, date, type: sheet.type, amount, note: $('tNote').value.trim() }, d = $('tDesc').value.trim();
    if (d) r.desc = d; if (budgetMonth && date === t.date) r.budgetMonth = budgetMonth;
    if (r.type === 'exp') { r.cat = sheet.cat || 'other'; if (bill) r.bill = bill; } else if (salary) r.salary = true;
    const change = { put: [r] }, freq = fresh && $('tRep').value; let extra = '';
    if (freq) { const rule = { id: uid(), type: r.type, amount, note: r.note, cat: r.cat || 'other', freq, start: date, n: 1, paused: false }; rule.n = F.nextIndex(rule, today()); r.rule = rule.id; change.main = { rules: [...S().rules, rule] }; extra = `, next ${dName(F.occurrence(rule, rule.n))}`; }
    ui.view = F.periodOf(S(), r); await saveAs(change, fresh ? `Added ${fmt(amount)} IQD${extra}` : 'Entry saved');
  });
}
export function ruleSheet(r) {
  open('Repeating entry', `<p class="muted" style="margin:0">${FREQ[r.freq]} since ${dName(r.start)}. Changes apply to future entries only.</p><label for="rAmt">Amount (IQD)</label>${money('rAmt', r.amount)}<label for="rNote">Description</label>${textInput('rNote', r.note)}${r.type === 'exp' ? `<label for="rCat">Category</label><select id="rCat">${catOptions(r.cat)}</select>` : ''}<label for="rOn">Status</label><select id="rOn">${options([['', 'Active'], ['1', 'Paused']], r.paused ? '1' : '')}</select>${actions('Save changes', 'delrule', r.id)}`, async () => {
    const amount = need('rAmt'); if (!amount) return; const paused = !!$('rOn').value, x = { ...r, amount, note: $('rNote').value.trim(), cat: r.type === 'exp' ? $('rCat').value : r.cat, paused };
    if (r.paused && !paused) x.n = F.nextIndex(x, today()); // do not add what was missed while paused
    await saveAs({ main: { rules: S().rules.map(y => y.id === r.id ? x : y) } }, 'Repeating entry saved');
  });
}
export function filterSheet(apply) {
  const f = ui.filter;
  open('Filter and sort', `${seg('ftype', [['all', 'All'], ['exp', 'Spending'], ['inc', 'Income']], f.type)}<label for="fCat">Category</label><select id="fCat"><option value="">Any category</option>${catOptions(f.cat)}</select>
  <div class="two"><div><label for="fMin">From amount</label>${money('fMin', f.min)}</div><div><label for="fMax">To amount</label>${money('fMax', f.max)}</div><div><label for="fFrom">From date</label><input id="fFrom" type="date" value="${f.from}"></div><div><label for="fTo">To date</label><input id="fTo" type="date" value="${f.to}"></div></div>
  <p class="small muted" style="margin:6px 0 0">Without dates, only the month you are viewing is shown.</p><label for="fSort">Sort by</label><select id="fSort">${options([['new', 'Newest first'], ['old', 'Oldest first'], ['high', 'Highest amount first'], ['low', 'Lowest amount first']], f.sort)}</select>${actions('Show entries')}`, async () => {
    const n = { ...f, type: sheet.ftype, cat: $('fCat').value, min: num($('fMin').value), max: num($('fMax').value), from: $('fFrom').value, to: $('fTo').value, sort: $('fSort').value };
    if (n.max && n.min > n.max) return fail('The first amount is larger than the second.', 'fMin'); if (n.to && n.from > n.to) return fail('The first date is after the second.', 'fFrom');
    if (n.cat && n.type === 'inc') return fail('Income has no category. Choose Any category or Spending.', 'fCat');
    close(); apply(n);
  });
  sheet = { ftype: f.type };
}

/* ---------- planning ---------- */
export function budgetSheet(ym) {
  const own = S().budgets[ym], v = F.budgetFor(S(), ym), avg = F.usual(S(), ym);
  open(`Budget for ${mName(ym)}`, `<label for="uAmt">Amount to spend (IQD)</label>${money('uAmt', v, 'amt')}${avg ? `<div class="small muted">You usually spend about ${fmt(avg)} a month.</div>` : ''}<label for="uFor">Use it for</label><select id="uFor">${ym >= F.cur(S()) ? '<option value="all">Every month from now on</option>' : ''}<option value="one" ${own || ym !== F.cur(S()) ? 'selected' : ''}>${mName(ym)} only</option></select>${S().cycles[ym] ? `<p class="small muted">This budget started on ${dName(S().cycles[ym].d)}, when you added your salary. <button type="button" class="txt" style="padding:0;min-height:36px" data-act="cyclereset" data-v="${ym}">Start it on the 1st instead</button></p>` : ''}<div class="acts"><button class="pri">Save budget</button>${own ? `<button type="button" class="sec" data-act="budgetreset" data-v="${ym}">Use usual budget</button>` : ''}</div>`, async () => {
    const a = need('uAmt'); if (!a) return;
    if ($('uFor').value === 'one') return saveAs({ main: { budgets: { ...S().budgets, [ym]: a } } }, 'Budget saved');
    const b = keepPastBudgets(a); delete b[ym]; await saveAs({ main: { budget: a, budgets: b } }, 'Budget saved');
  });
}
/* When the usual budget changes, earlier months keep the budget they had */
export function keepPastBudgets(next) { const s = S(), b = { ...s.budgets }; if (s.budget && next !== s.budget) for (const k of F.months(s).keys()) if (k < F.cur(s) && !b[k]) b[k] = s.budget; return b; }
export const targetSheet = () => open('Monthly savings target', `<p class="muted" style="margin:0">Income minus expenses you want to keep each month.</p><label for="vAmt">Target (IQD)</label>${money('vAmt', S().saveTarget, 'amt')}${actions('Save target')}`, () => saveAs({ main: { saveTarget: num($('vAmt').value) } }, num($('vAmt').value) ? 'Target saved' : 'Target removed'));
export function billSheet(b) {
  const fresh = !b; b = b || { name: '', amount: 0, day: 1, cat: 'home' };
  const hist = fresh ? [] : [0, -1, -2, -3, -4, -5].map(i => shift(F.cur(S()), i)).map(k => [k, F.billPayment(S(), b, k)]).filter(([k, p]) => p || (k === F.cur(S()) && (!b.from || b.from <= k)));
  open(fresh ? 'Add monthly bill' : 'Edit bill', `<label for="bName">Name</label>${textInput('bName', b.name, 60)}<label for="bAmt">Amount (IQD)</label>${money('bAmt', b.amount)}
  <label for="bDay">Day of the month it is due</label><select id="bDay">${options(Array.from({ length: 31 }, (_, i) => [String(i + 1), String(i + 1)]), String(b.day))}</select><label for="bCat">Category</label><select id="bCat">${catOptions(b.cat)}</select>
  ${fresh ? `<label for="bFrom">First payment</label><select id="bFrom">${options([F.cur(S()), shift(F.cur(S()), 1)].map(k => [k, mName(k)]))}</select>` : ''}
  ${hist.length ? `<div class="lab">Payments</div>${hist.map(([k, p]) => `<div class="split small" style="padding:4px 0"><span>${mName(k)}</span><span>${p ? `${fmt(p.amount)} on ${dName(p.date)}` : b.skip === k ? 'Skipped' : 'Not paid yet'}</span></div>`).join('')}` : ''}${actions(fresh ? 'Add bill' : 'Save bill', fresh ? '' : 'delbill', b.id)}`, async () => {
    const name = needName('bName', 'Give the bill a name.'); if (!name) return; const amount = need('bAmt'); if (!amount) return;
    const r = { ...b, id: fresh ? uid() : b.id, name, amount, day: +$('bDay').value, cat: $('bCat').value, skip: b.skip || '', from: fresh ? $('bFrom').value : b.from || '' };
    await saveAs({ main: { bills: fresh ? [...S().bills, r] : S().bills.map(x => x.id === b.id ? r : x) } }, fresh ? 'Bill added' : 'Bill saved');
  });
}
export const paySheet = (b, ym) => open(`Pay ${esc(b.name)}`, `<label for="pAmt">Amount paid (IQD)</label>${money('pAmt', b.amount, 'amt')}<div class="acts"><button class="pri">Record payment</button><button type="button" class="sec" data-act="skip" data-v="${b.id}" data-m="${ym}">Skip ${mLong(ym)}</button></div><p class="small muted">Already added it as normal spending? Skip it so it is not counted twice.</p>`, async () => {
  const amount = need('pAmt'); if (amount) await saveAs({ put: [{ id: uid(), date: today(), type: 'exp', amount, note: b.name, cat: b.cat, bill: b.id, ...(ym !== F.cur(S()) && { budgetMonth: ym }) }] }, `${b.name} paid`);
});

/* ---------- salary: adds the money and, unless told otherwise, starts a fresh budget at that moment ---------- */
const salaries = ym => F.month(S(), ym).tx.filter(t => t.salary).sort((a, b) => a.id - b.id);
const lastDay = ym => `${F.endOf(S(), ym) === F.startOf(S(), ym) ? '' : 'until '}${dName(F.endOf(S(), ym)).replace(/^\w+,? /, '')}`;
const startNote = ym => { const c = F.cur(S()), old = ym === c ? shift(c, -1) : c, m = F.month(S(), c), b = F.budgetFor(S(), ym); return `Spending goes back to 0${b ? ` and ${mLong(ym)}'s ${fmt(b)} starts now, to last ${lastDay(ym)}` : ''}.${m.exp ? ` The ${fmt(m.exp)} already spent stays saved in ${mLong(old)}.` : ''}`; };
async function startCycle(ym, put, message, after) {
  const id = uid(), rows = put(id), skip = new Set(rows.map(t => t.id)), old = F.cur(S());
  // Anything already recorded today stays in the old budget, even if the phone's clock was changed
  const pin = F.month(S(), old).tx.filter(t => t.date === today() && t.id >= id && !skip.has(t.id)).map(t => ({ ...t, budgetMonth: old === ym ? shift(ym, -1) : old }));
  const inv = await commit({ put: [...rows, ...pin], main: { cycles: { ...S().cycles, [ym]: { d: today(), t: id } } } });
  close(); after(); toast(message, async () => { await commit(inv); after(); });
}
export function salarySheet(after, another) {
  const c = F.cur(S()), next = shift(c, 1), have = salaries(c), canNext = next <= shift(today().slice(0, 7), 1), early = canNext ? salaries(next) : [], n = mLong(next);
  // The next salary is already recorded: only the budget has to start, the money must not be added twice
  const second = !early.length && canNext && have.length > 1 ? have[have.length - 1] : null;
  if (!another && (early.length || second)) return open(`Start ${n}'s budget now?`, `<p style="margin:0">${early.length ? `${n}'s salary of ${fmt(early[0].amount)} is already in your balance, so it is not added again.` : `The second salary, added ${dName(second.date)}, will count for ${n}. It is not added again.`}</p><p>${startNote(next)}</p><div class="acts"><button class="pri">Start ${n}</button><button type="button" class="sec" data-act="salarymore">Add another salary</button></div>`,
    () => startCycle(next, () => second ? [{ ...second, budgetMonth: next }] : [], `${n}'s budget started`, after));
  const left = F.figures(S(), c).dl, target = canNext && (have.length ? left <= 15 : left <= 7) ? next : c;
  open('Add salary', `<label for="yAmt">Amount (IQD)</label>${money('yAmt', S().salary, 'amt')}<label for="yFor">Salary for</label><select id="yFor">${options([[c, mName(c) + (have.length ? ' (already added)' : '')], ...(canNext ? [[next, mName(next)]] : [])], target)}</select>
  <label for="yStart">Budget</label><select id="yStart">${options([['now', 'Start again from 0 now'], ['keep', 'Keep it as it is']], target === c && have.length ? 'keep' : 'now')}</select><p id="yNote" aria-live="polite"></p>${actions('Add salary')}`, async () => {
    const amount = need('yAmt'); if (!amount) return; const ym = $('yFor').value, row = (id, date) => ({ id, date, type: 'inc', amount, note: 'Salary', salary: true });
    if ($('yStart').value === 'now') return startCycle(ym, id => [row(id, today())], `Salary added, ${mLong(ym)}'s budget started`, after);
    const inv = await commit({ put: [ym === F.cur(S()) ? { ...row(uid(), today()) } : { ...row(uid(), today()), budgetMonth: ym }] }); close(); after(); toast('Salary added', async () => { await commit(inv); after(); });
  });
  salaryNote();
}
export function salaryNote() { const ym = $('yFor').value; $('yNote').textContent = $('yStart').value === 'now' ? startNote(ym) : ym === F.cur(S()) ? 'Your balance and income go up. The budget and spending stay as they are.' : `It counts as ${mLong(ym)}'s income. That budget starts on the 1st.`; }

export function goalSheet(g) {
  const fresh = !g; g = g || { name: '', target: 0, saved: 0, by: '' };
  open(fresh ? 'Add savings goal' : 'Edit goal', `<label for="gName">What are you saving for?</label>${textInput('gName', g.name, 60)}<label for="gT">Target (IQD)</label>${money('gT', g.target)}${fresh ? `<label for="gS">Already set aside (IQD)</label>${money('gS', 0)}` : ''}<label for="gBy">Reach it by (optional)</label><input id="gBy" type="month" min="2020-01" max="2100-12" value="${g.by || ''}">${actions(fresh ? 'Add goal' : 'Save goal', fresh ? '' : 'delgoal', g.id)}`, async () => {
    const name = needName('gName', 'Give the goal a name.'); if (!name) return; const target = need('gT', 'Enter a target above zero.'); if (!target) return;
    const by = $('gBy').value; if (by && !isMonth(by)) return fail('Write the month like 2027-06.', 'gBy');
    const r = { ...g, id: fresh ? uid() : g.id, name, target, by, saved: fresh ? num($('gS').value) : g.saved };
    await saveAs({ main: { goals: fresh ? [...S().goals, r] : S().goals.map(x => x.id === g.id ? r : x) } }, fresh ? 'Goal added' : 'Goal saved');
  });
}
export function moveSheet(g) {
  open(esc(g.name), `<p class="muted" style="margin:0 0 10px">${fmt(g.saved)} set aside so far.</p>${seg('dir', [['1', 'Set aside'], ['-1', 'Take out']], '1')}<label for="mAmt">Amount (IQD)</label>${money('mAmt', 0, 'amt')}${actions('Move money')}`, async () => {
    const a = need('mAmt'), free = F.available(S()); if (!a) return;
    if (sheet.dir < 0 && a > g.saved) return fail(`Only ${plain(g.saved)} IQD is set aside here.`, 'mAmt');
    if (sheet.dir > 0 && a > free) return fail(`Only ${plain(Math.max(0, free))} IQD of your balance is free.`, 'mAmt');
    await saveAs({ main: { goals: S().goals.map(x => x.id === g.id ? { ...x, saved: x.saved + a * sheet.dir } : x) } }, `${sheet.dir > 0 ? 'Set aside' : 'Took out'} ${fmt(a)} IQD`);
  });
  sheet = { dir: 1 };
}
export function catSheet(c) {
  const fresh = !c; c = c || { name: '', limit: 0 }; const avg = fresh ? 0 : F.usual(S(), F.cur(S()), c.id);
  open(fresh ? 'Add category' : 'Edit category', `<label for="cName">Name</label>${textInput('cName', c.name, 40)}<label for="cLim">Monthly budget (IQD, optional)</label>${money('cLim', c.limit)}${avg ? `<div class="small muted">You usually spend about ${fmt(avg)} a month here.</div>` : ''}${actions(fresh ? 'Add category' : 'Save category', fresh || c.id === 'other' ? '' : 'delcat', c.id)}`, async () => {
    const name = needName('cName', 'Give the category a name.'); if (!name) return; const limit = num($('cLim').value), cats = [...S().cats];
    if (cats.some(x => x.id !== c.id && x.name.toLowerCase() === name.toLowerCase())) return fail('You already have a category with that name.', 'cName');
    if (fresh) { const i = cats.findIndex(x => x.id === 'other'); cats.splice(i < 0 ? cats.length : i, 0, { id: 'c' + uid(), name, limit }); } else cats[cats.findIndex(x => x.id === c.id)] = { ...c, name, limit };
    await saveAs({ main: { cats } }, fresh ? 'Category added' : 'Category saved');
  });
}

/* ---------- replacing data: always shows what is inside first ---------- */
export function previewSheet(next, title, reason, after, download = '') {
  const a = summary(next), b = summary(S()), had = b.entries || S().rev, line = (l, k, f = plain) => `<tr><th scope="row">${l}</th><td>${f(a[k])}</td>${had ? `<td>${f(b[k])}</td>` : ''}</tr>`;
  open(title, `<table style="margin-top:8px"><tr><th></th><th scope="col">In the backup</th>${had ? '<th scope="col">Here now</th>' : ''}</tr>${line('Entries', 'entries')}${line('First', 'first', d => d || '–')}${line('Last', 'last', d => d || '–')}${line('Balance', 'balance')}${line('Income, total', 'income')}${line('Spending, total', 'spending')}${line('Salary', 'salary')}${line('Budget', 'budget')}${line('Categories', 'cats')}${line('Bills', 'bills')}${line('Goals', 'goals')}${line('Repeating', 'rules')}</table>
  ${a.unread ? `<p class="small muted">${plural(a.unread, 'record')} without a usable date or amount will be kept aside and not counted.</p>` : ''}
  <p>${had ? 'Everything here now will be replaced. A restore point is made first, so you can go back.' : 'This will become your data on this phone.'}</p><div class="acts"><button class="pri">${had ? 'Replace my data' : 'Use this backup'}</button>${download || '<button type="button" class="sec" data-act="close">Cancel</button>'}</div>`, async () => {
    const prev = await replaceAll(next, reason); close(); after(prev);
  });
}
