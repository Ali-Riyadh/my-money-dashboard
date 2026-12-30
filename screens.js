// The five screens. Each function returns HTML built from the data; none of them changes anything.
import { esc, plain, fmt, short, latin, sum, today, curM, shift, mName, mShort, mLong, dName, when, ord, plural, daysBetween } from './util.js';
import { FREQ } from './model.js';
import * as F from './finance.js';
import * as An from './analytics.js';
import { columns, legend, shareRows, table, asTable } from './charts.js';
import { store } from './store.js';
import { pwa, standalone } from './pwa.js';
import * as lock from './lock.js';
import { native } from './native.js';

export const ui = { tab: 'home', view: curM(), filter: { ...F.NO_FILTER }, shown: 100, range: 'month', year: +today().slice(0, 4), snaps: null, usage: null };
const iqd = '<small>IQD</small>', signed = n => (n > 0 ? '+' : n < 0 ? '−' : '') + fmt(Math.abs(n));
const chev = d => `<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" aria-hidden="true"><path d="${d < 0 ? 'M15 5l-7 7 7 7' : 'M9 5l7 7-7 7'}"/></svg>`;
const stepper = (label, act, what) => `<div class="month"><button class="icon" data-act="${act}" data-v="-1" aria-label="Previous ${what}">${chev(-1)}</button><b aria-live="polite">${label}</b><button class="icon" data-act="${act}" data-v="1" aria-label="Next ${what}">${chev(1)}</button></div>`;
const monthNav = S => stepper(mName(ui.view), 'month', 'month') + (F.moved(S, ui.view) ? `<div class="small muted" style="text-align:center;margin:-8px 0 6px">${dayNum(F.startOf(S, ui.view))} to ${dayNum(F.endOf(S, ui.view))}</div>` : '');
const dayNum = d => `${+d.slice(8)} ${mShort(d.slice(0, 7))}`;
const panel = (title, body, act = '') => `<section class="panel"><div class="split"><h2>${title}</h2>${act}</div>${body}</section>`;
const link = (act, text, v = '') => `<button class="txt" data-act="${act}" data-v="${v}">${text}</button>`;
const warnIcon = '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" aria-hidden="true"><path d="M12 4L2.5 20h19zM12 10v4.5M12 17v.5"/></svg>';
const tipIcon = '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" style="color:var(--accent)" aria-hidden="true"><path d="M9 18h6M10 21h4M8 14a6 6 0 118 0v1H8z"/></svg>';

/* ---------- Home ---------- */
function hero(S, f, view) {
  if (!f.budget) return `<div class="hero"><div class="muted">Spent in ${mLong(view)}</div><div class="v">${fmt(f.exp)} ${iqd}</div><p class="muted" style="margin:8px 0">Set a monthly budget to see how much you can spend each day.</p><button class="pri" data-act="budget" data-v="${view}">Set budget</button></div>`;
  let lab, val, line = '', bad = false;
  if (!f.cur) { bad = f.left < 0; lab = bad ? 'Over the budget by' : view < F.cur(S) ? 'Budget left unspent' : 'Free to spend this month'; val = Math.abs(f.left); }
  else if (f.left < 0) { bad = true; lab = 'Over the budget by'; val = -f.left; line = f.reserved ? 'This counts bills still to pay this month.' : 'Every new expense adds to this until the month ends.'; }
  else if (f.todayLeft < 0) { bad = true; lab = "Over today's share by"; val = -f.todayLeft; line = f.dl > 1 ? `Spend nothing more today and tomorrow's share is ${fmt(f.left / (f.dl - 1))} IQD.` : ''; }
  else { lab = 'You can still spend today'; val = f.todayLeft; line = `${fmt(f.left)} IQD left for ${plural(f.dl, 'day')}${f.reserved ? ', after bills' : ''}.`; }
  const rp = Math.max(0, Math.min(100 - f.pct, f.reserved / f.budget * 100));
  return `<div class="hero"><div class="muted">${lab}</div><div class="v ${bad ? 'bad' : ''}">${fmt(val)} ${iqd}</div>${line ? `<div style="margin-top:6px">${line}</div>` : ''}
  <div class="meter" role="img" aria-label="${Math.round(f.pct)}% of the monthly budget used"><i class="${f.pct > 100 ? 'over' : ''}" style="width:${Math.min(100, f.pct)}%"></i>${rp > 0 ? `<i class="res" style="width:${rp}%"></i>` : ''}${f.cur ? `<u style="left:${f.dayN / f.dim * 100}%"></u>` : ''}</div>
  <div class="split small"><span>${fmt(f.exp)} spent (${Math.round(f.pct)}%)</span><button class="txt" style="min-height:0;padding:0" data-act="budget" data-v="${view}">of ${fmt(f.budget)}</button></div>
  ${f.cur ? `<div class="small muted">The line marks today${f.reserved ? `. Striped: ${fmt(f.reserved)} for unpaid bills` : ''}.</div>` : ''}</div>`;
}
function nudges(S, f) {
  let h = '';
  const box = (t, b) => `<div class="nudge"><div>${t}</div>${b}</div>`;
  if (store.older) h += box(`The older dashboard file has ${plural(store.older.length, 'entry', 'entries')} that ${store.older.length === 1 ? 'is' : 'are'} not here.`, `<button class="pri" data-act="older">Add ${store.older.length === 1 ? 'it' : 'them'}</button>${link('olderno', 'Ignore')}`);
  if (f.cur && S.salary && !F.month(S, F.cur(S)).tx.some(t => t.salary) && !S.rules.some(r => r.type === 'inc' && !r.paused && r.amount === S.salary)) h += box(`${mLong(F.cur(S))} salary is not in your balance yet.`, `<button class="pri" data-act="salary">Add ${short(S.salary)}</button>`);
  if (!store.demo && S.tx.length >= 10 && (!S.lastBackup || daysBetween(S.lastBackup, today()) >= (native ? 30 : 14)) && (!S.snooze || daysBetween(S.snooze, today()) >= 3))
    h += box(`${S.lastBackup ? `Last backup was ${daysBetween(S.lastBackup, today())} days ago.` : 'You have no backup file yet.'} ${native ? 'If the phone is lost or reset, its files go with it. Keep a copy somewhere else.' : 'Clearing browser data would erase everything.'}`, `<button class="pri" data-act="export">Back up</button>${link('snooze', 'Later')}`);
  return h;
}
export const alertRows = S => F.alerts(S).map(a => `<${a.cat ? `button data-act="cat" data-v="${a.cat}"` : 'div'} class="alert ${a.bad ? 'is-bad' : ''}">${warnIcon}<span>${esc(a.text)}</span></${a.cat ? 'button' : 'div'}>`).join('');
function daily(S, view, withBills) {
  const f = F.figures(S, view), per = F.perDay(S, view, withBills); if (!per.some(Boolean)) return '';
  const share = f.budget ? Math.max(0, f.budget - (withBills ? 0 : F.billsTotal(S, view))) / f.dim : 0, top = per.indexOf(Math.max(...per)), range = F.days(S, view), mark = new Set([0, 4, 9, 14, 19, 24, f.dim - 1]);
  return panel('Daily spending', columns({ groups: per.map((v, i) => ({ label: mark.has(i) ? +range[i].slice(8) : '', text: `${dayNum(range[i])}: ${fmt(v)}`, bars: [{ v }] })), ref: share, note: `Highest: ${dayNum(range[top])}, ${fmt(per[top])}` })
    + `<div class="small muted">${share ? `Dashed line: even daily share, ${fmt(share)}.` : 'Tap a day to see its total.'}${S.bills.length && !withBills ? ' Bills are left out.' : ''}</div>`);
}
function catRows(S, view) {
  const c = F.month(S, view).cats;
  return S.cats.filter(x => c[x.id] || x.limit).map(x => { const v = c[x.id] || 0; return { id: x.id, name: x.name, v, bad: x.limit && v > x.limit, sub: x.limit ? v > x.limit ? `Over its budget by ${fmt(v - x.limit)}` : `${fmt(x.limit - v)} left of ${fmt(x.limit)}` : '' }; }).sort((a, b) => b.v - a.v);
}
function trend(S, view) {
  const r = An.lastMonths(S, view, 6); if (r.filter(x => x.exp).length < 2) return '';
  return panel('Spending by month', columns({ groups: r.map(x => ({ label: mShort(x.k), text: `${mName(x.k)}: ${fmt(x.exp)}`, v: x.k, bars: [{ v: x.exp }] })), width: .6, note: `Average: ${fmt(sum(r, x => x.exp) / r.filter(x => x.exp).length)}` }), link('tab', 'Analytics', 'analytics'));
}
const billRows = (S, list) => list.map(({ b, ym, due }) => {
  const n = daysBetween(today(), due);
  return `<div class="row"><div class="g"><div dir="auto">${esc(b.name)}</div><div class="small ${n < 0 ? 'bad' : 'muted'}">${ym === F.cur(S) ? '' : `For ${mLong(ym)}. `}${n < 0 ? `Was due on ${dayNum(due)}` : n === 0 ? 'Due today' : n === 1 ? 'Due tomorrow' : `Due in ${n} days`}</div></div><b class="num">${fmt(b.amount)}</b><button class="sec" data-act="pay" data-v="${b.id}" data-m="${ym}" aria-label="Pay ${esc(b.name)} for ${mLong(ym)}">Pay</button></div>`;
}).join('');
const isEmpty = S => !S.tx.length && !S.start && !S.budget && !S.salary && !S.bills.length && !S.goals.length;

function home(S) {
  const view = ui.view, f = F.figures(S, view);
  if (isEmpty(S)) return `<div class="hero" style="padding-top:20px"><div class="v" style="font-size:32px">Start with what you have now</div><p>Enter your balance, salary and monthly budget. Everything stays on this phone.</p><p class="muted">Used the dashboard before in another place? Import the backup file from there.${native ? ' Automatic backups are in Documents, My Money.' : ''}</p>
    <div class="acts"><button class="pri" data-act="tab" data-v="settings">Enter numbers</button><button class="sec" data-act="import">Import backup</button><button class="sec" data-act="demo">Look around with sample data</button></div></div>`;
  const aside = F.setAside(S), vs = F.versusLast(S, view), stat = (l, v, sub = '', bad) => `<div><div class="small muted">${l}</div><div class="k ${bad ? 'bad' : ''}">${v}</div>${sub ? `<div class="small muted">${sub}</div>` : ''}</div>`;
  const al = f.cur ? alertRows(S) : '', due = f.cur ? F.toPay(S) : [], cats = catRows(S, view);
  return monthNav(S) + hero(S, f, view) + nudges(S, f) + (al ? panel('Needs attention', al) : '')
    + panel(f.cur ? 'This month' : mLong(view), `<div class="stat">${stat('Available balance', fmt(F.available(S)), aside ? `${fmt(aside)} more in goals` : 'What you have now', F.available(S) < 0)}${stat('Budget left', f.budget ? fmt(f.left) : '–', f.budget ? f.reserved ? 'After unpaid bills' : `${Math.max(0, 100 - Math.round(f.pct))}% unspent` : 'No budget set', f.budget && f.left < 0)}${stat('Income', fmt(f.inc))}${stat('Expenses', fmt(f.exp), f.inc ? `${Math.round(f.exp / f.inc * 100)}% of income` : '')}${stat('Saved', fmt(f.saved), 'Income minus expenses', f.saved < 0)}${stat('Daily limit', f.budget && f.cur ? fmt(Math.max(0, f.left / f.dl)) : '–', f.cur ? `For ${plural(f.dl, 'day')}` : 'Current month only')}</div>
      ${vs ? `<div class="small muted" style="margin-top:12px">${vs.diff === 0 ? 'You spent the same as' : `You spent ${fmt(Math.abs(vs.diff))} (${Math.round(Math.abs(vs.diff) / vs.before * 100)}%) ${vs.diff > 0 ? 'more' : 'less'} than`} ${f.cur ? 'by this point last month' : `in ${mLong(shift(view, -1))}`}.</div>` : ''}`, f.cur ? link('salary', 'Add salary') : '')
    + (due.length ? panel('Bills to pay', billRows(S, due)) : '') + daily(S, view, false) + (cats.length ? panel('Where it went', shareRows(cats, 'cat'), link('tab', 'Set budgets', 'plan')) : '') + trend(S, view);
}

/* ---------- Activity ---------- */
const txRow = (S, t) => {
  const extra = [t.type === 'exp' && t.note ? esc(F.catName(S, t.cat)) : '', t.desc ? esc(t.desc.length > 60 ? t.desc.slice(0, 60) + '…' : t.desc) : ''].filter(Boolean).join(', ');
  return `<button class="row" data-act="edit" data-v="${t.id}"><div class="g"><div dir="auto">${esc(t.note || (t.type === 'inc' ? 'Income' : F.catName(S, t.cat)))}</div>${extra ? `<div class="small muted" dir="auto">${extra}</div>` : ''}</div><b class="num ${t.type === 'inc' ? 'ok' : ''}">${t.type === 'inc' ? '+' : '−'}${fmt(t.amount)}</b></button>`;
};
export const activeFilters = f => ['cat', 'min', 'max', 'from', 'to', 'yr'].filter(k => f[k]).length + (f.type !== 'all') + (f.sort !== 'new');
export function txList(S) {
  const f = ui.filter, { rows, all } = F.find(S, f, ui.view, latin);
  if (!rows.length) return `<p class="empty">${f.q || activeFilters(f) ? 'Nothing matches.' : 'Nothing recorded this month. Tap + to add your first entry.'}</p>`;
  const out = sum(rows.filter(t => t.type === 'exp')), inn = sum(rows.filter(t => t.type === 'inc')), byDay = f.sort === 'new' || f.sort === 'old';
  let h = `<div class="small muted" style="margin-top:12px">${plural(rows.length, 'entry', 'entries')}${all ? (f.from || f.to ? ' in these dates' : f.yr && f.yr !== 'all' ? ` in ${f.yr}` : ' in all months') : ''}${out ? `, ${fmt(out)} out` : ''}${inn ? `, ${fmt(inn)} in` : ''}</div>`;
  const day = {}; if (byDay) for (const t of rows) if (t.type === 'exp') day[t.date] = (day[t.date] || 0) + t.amount;
  if (byDay) { let d = ''; for (const t of rows.slice(0, ui.shown)) { if (t.date !== d) { if (d) h += '</section>'; d = t.date; h += `<div class="day"><span>${dName(d)}</span><span class="num">${day[d] ? fmt(day[d]) : ''}</span></div><section class="panel" style="padding-block:4px">`; } h += txRow(S, t); } h += '</section>'; }
  else h += `<section class="panel" style="padding-block:4px;margin-top:8px">${rows.slice(0, ui.shown).map(t => txRow(S, { ...t, desc: dName(t.date) + (t.desc ? ', ' + t.desc : '') })).join('')}</section>`;
  return h + (rows.length > ui.shown ? `<button class="sec" style="width:100%" data-act="more">Show ${Math.min(100, rows.length - ui.shown)} more</button>` : '');
}
function activity(S) {
  const f = ui.filter, n = activeFilters(f);
  return monthNav(S) + `<input id="q" type="search" enterkeyhint="search" placeholder="Search all months" aria-label="Search all months" value="${esc(f.q)}" dir="auto">
  <div class="filters"><button class="sec ${n ? 'on-filter' : ''}" data-act="filters">${n ? `Filter and sort (${n})` : 'Filter and sort'}</button>${n ? '<button class="sec" data-act="nofilter">Clear</button>' : ''}</div><div id="list">${txList(S)}</div>`;
}

/* ---------- Plan ---------- */
function plan(S) {
  const ym = F.cur(S), f = F.figures(S, ym), left = F.billsLeft(S, ym).map(b => b.id), al = alertRows(S), tips = F.suggestions(S), limits = sum(S.cats, c => c.limit), next = shift(ym, 1);
  const sav = An.lastMonths(S, ym, 6), any = sav.some(r => r.inc || r.exp);
  const budgetRow = k => `<button class="row" data-act="budget" data-v="${k}"><div class="g"><div>${mName(k)}</div><div class="small muted">${S.budgets[k] ? 'Set for this month only' : 'Usual budget'}${S.cycles[k] ? `, started ${dayNum(S.cycles[k].d)}` : ''}</div></div><b class="num">${F.budgetFor(S, k) ? fmt(F.budgetFor(S, k)) : 'Not set'}</b></button>`;
  return (al ? panel('Needs attention', al) : '')
    + (tips.length ? panel('Suggestions', tips.map(t => `<div class="alert tip">${tipIcon}<span>${esc(t.text)}</span>${t.act ? link(t.act, t.go, t.v) : ''}</div>`).join('')) : '')
    + panel('Monthly budget', budgetRow(ym) + budgetRow(next) + (limits ? `<p class="small ${f.budget && limits > f.budget ? 'bad' : 'muted'}" style="margin:8px 0 0">Category budgets add up to ${fmt(limits)}${f.budget ? limits > f.budget ? `, ${fmt(limits - f.budget)} more than the monthly budget` : `, leaving ${fmt(f.budget - limits)} unplanned` : ''}.</p>` : ''))
    + panel('Monthly bills', S.bills.length ? [...S.bills].sort((a, b) => a.day - b.day).map(b => `<button class="row" data-act="bill" data-v="${b.id}"><div class="g"><div dir="auto">${esc(b.name)}</div><div class="small muted">On the ${ord(b.day)}, ${b.from > ym ? `starts ${mLong(b.from)}` : left.includes(b.id) ? 'not paid yet' : b.skip === ym ? 'skipped this month' : 'paid this month'}</div></div><b class="num">${fmt(b.amount)}</b></button>`).join('') + `<div class="row split"><span class="muted">Total each month</span><b class="num">${fmt(sum(S.bills))}</b></div>` : '<p class="empty">Add rent, internet or the generator, and the daily amount will keep that money aside.</p>', link('bill', 'Add bill'))
    + panel('Category budgets', S.cats.map(c => { const v = F.month(S, ym).cats[c.id] || 0; return `<button class="row" data-act="category" data-v="${c.id}"><div class="g"><div class="split"><span dir="auto">${esc(c.name)}</span><span class="num ${c.limit ? '' : 'muted'}">${c.limit ? `${fmt(v)} of ${fmt(c.limit)}` : 'No budget'}</span></div>${c.limit ? `<div class="goal"><i class="${v > c.limit ? 'over' : ''}" style="width:${Math.min(100, v / c.limit * 100)}%"></i></div>` : ''}</div></button>`; }).join(''), link('category', 'Add category'))
    + panel('Savings goals', S.goals.length ? S.goals.map(g => `<div class="row"><button class="g" style="padding:0;text-align:start;border-radius:0" data-act="goal" data-v="${g.id}"><div class="split"><span dir="auto">${esc(g.name)}</span><b>${Math.floor(g.saved / g.target * 100)}%</b></div><div class="goal"><i style="width:${Math.min(100, g.saved / g.target * 100)}%"></i></div><div class="small muted">${g.saved >= g.target ? `Reached: ${fmt(g.saved)}` : `${fmt(g.saved)} of ${fmt(g.target)}${g.by ? `, by ${mName(g.by, { month: 'short', year: 'numeric' })}` : ''}`}</div></button><button class="sec" data-act="move" data-v="${g.id}" aria-label="Move money for ${esc(g.name)}">Move</button></div>`).join('') : '<p class="empty">Set money aside for something. It stays in your balance but is shown as not free to spend.</p>', link('goal', 'Add goal'))
    + panel('Monthly savings', (any ? columns({ groups: sav.map(r => ({ label: mShort(r.k), text: `${mName(r.k)}: ${fmt(r.net)}`, bars: [{ v: r.net }] })), height: 110, width: .6, ref: S.saveTarget, note: `This month: ${fmt(f.saved)}` }) : '<p class="empty">Income minus expenses will show here for each month.</p>') + (S.saveTarget ? `<div class="small muted">Dashed line: your target, ${fmt(S.saveTarget)} a month.</div>` : ''), link('target', S.saveTarget ? 'Change target' : 'Set target'))
    + panel('Repeating entries', S.rules.length ? S.rules.map(r => `<button class="row" data-act="rule" data-v="${r.id}"><div class="g"><div dir="auto">${esc(r.note || (r.type === 'inc' ? 'Income' : F.catName(S, r.cat)))}</div><div class="small muted">${FREQ[r.freq]}${r.paused ? ', paused' : `, next ${dName(F.occurrence(r, r.n))}`}</div></div><b class="num ${r.type === 'inc' ? 'ok' : ''}">${r.type === 'inc' ? '+' : '−'}${fmt(r.amount)}</b></button>`).join('') : '<p class="empty">When you add an entry, choose Repeat to have it added by itself each time. Use a bill instead if you want to confirm each payment.</p>');
}

/* ---------- Analytics ---------- */
const incExp = rows => rows.map(r => ({ label: r.label, text: `${r.name}: in ${fmt(r.inc)}, out ${fmt(r.exp)}`, bars: [{ v: r.inc, cls: 'b2' }, { v: r.exp }] }));
function analytics(S) {
  const seg = `<div class="seg" style="margin:4px 0 8px">${[['month', 'Month'], ['year', 'Year'], ['all', 'All years']].map(([k, l]) => `<button data-act="range" data-v="${k}" aria-pressed="${ui.range === k}">${l}</button>`).join('')}</div>`;
  if (!S.tx.length) return seg + '<p class="empty">Charts appear here once you have entries.</p>';
  const stat = (l, v, sub = '') => `<div><div class="small muted">${l}</div><div class="k">${v}</div>${sub ? `<div class="small muted">${sub}</div>` : ''}</div>`;
  const none = t => `<p class="empty">Nothing recorded in ${t}.</p>`;
  const dist = (keys, title) => { const c = An.categories(S, keys); return c.length ? panel(title, `<div class="small muted">Highest: ${esc(c[0].name)}</div>` + shareRows(c.map(x => ({ ...x, sub: `${x.share < 1 ? 'Under 1' : Math.round(x.share)}% of spending` })), ui.range === 'month' ? 'cat' : 'catall')) : ''; };
  const totals = r => `<section class="panel"><div class="stat">${stat('Income', fmt(r.inc))}${stat('Expenses', fmt(r.exp))}${stat('Saved', fmt(r.inc - r.exp), r.inc ? `${Math.round((r.inc - r.exp) / r.inc * 100)}% of income` : '')}${r.last}</div></section>`;
  if (ui.range === 'month') {
    const v = ui.view, m = F.month(S, v); if (!m.tx.length) return seg + monthNav(S) + none(mName(v));
    const p = shift(v, -1), c = An.compareMonths(S, p, v), six = An.lastMonths(S, v, 6).map(r => ({ ...r, label: mShort(r.k), name: mName(r.k) }));
    return seg + monthNav(S) + totals({ inc: m.inc, exp: m.exp, last: stat('Average per day', fmt(An.dailyAverage(S, v)), 'Bills included') }) + daily(S, v, true) + dist([v], 'Where it went')
      + panel('Income and spending', legend + columns({ groups: incExp(six), width: .8, note: 'Last six months' }) + asTable(['Month', 'Income', 'Spending'], six.map(r => [r.name, fmt(r.inc), fmt(r.exp)])))
      + (F.month(S, p).tx.length ? panel(`${mLong(v)} against ${mLong(p)}`, (v === F.cur(S) ? `<div class="small muted">${mLong(v)} is not finished yet.</div>` : '') + table(['', mShort(p), mShort(v), 'Change'], [...c.totals.map(([l, a, b]) => [l, fmt(a), fmt(b), signed(b - a)]), ...c.cats.map(x => [esc(x.name), fmt(x.a), fmt(x.b), signed(x.b - x.a)])])) : '');
  }
  if (ui.range === 'year') {
    const nav = stepper(ui.year, 'year', 'year'), rows = An.yearRows(S, ui.year).map(r => ({ ...r, label: mShort(r.k)[0], name: mName(r.k) })), used = rows.filter(r => r.inc || r.exp); if (!used.length) return seg + nav + none(ui.year);
    const inc = sum(used, r => r.inc), exp = sum(used, r => r.exp), top = [...used].sort((a, b) => b.exp - a.exp)[0]; let run = 0; const cum = rows.map(r => ({ ...r, c: run += r.net }));
    return seg + nav + totals({ inc, exp, last: stat('Average month', fmt(exp / used.length), 'Spending') })
      + panel('Spending each month', columns({ groups: rows.map(r => ({ label: r.label, text: `${r.name}: ${fmt(r.exp)}`, bars: [{ v: r.exp }] })), width: .7, note: `Highest: ${top.name}, ${fmt(top.exp)}` }))
      + panel('Income and spending', legend + columns({ groups: incExp(rows), width: .85, note: 'Tap a month' }) + asTable(['Month', 'Income', 'Spending', 'Saved'], used.map(r => [mShort(r.k), fmt(r.inc), fmt(r.exp), fmt(r.net)])))
      + panel('Saved each month', columns({ groups: cum.map(r => ({ label: r.label, text: `${mShort(r.k)}: ${fmt(r.net)}. Year so far: ${fmt(r.c)}`, bars: [{ v: r.net }] })), width: .7, note: `Whole year: ${fmt(inc - exp)}` })) + dist(An.yearMonths(ui.year), 'Where it went');
  }
  const y = An.yearTotals(S).map(r => ({ ...r, label: r.k, name: r.k })), T = { inc: sum(y, r => r.inc), exp: sum(y, r => r.exp) };
  return seg + totals({ ...T, last: stat('Entries', S.tx.length.toLocaleString('en-US')) }) + panel('Spending each year', columns({ groups: y.map(r => ({ label: r.label, text: `${r.k}: ${fmt(r.exp)}`, bars: [{ v: r.exp }] })), width: .5, note: 'Tap a year' }))
    + panel('Income, spending and savings', table(['Year', 'Income', 'Spending', 'Saved'], y.map(r => [r.k, fmt(r.inc), fmt(r.exp), fmt(r.net)]))) + dist([...F.months(S).keys()], 'Where it went');
}

/* ---------- Settings ---------- */
export const money = (id, v, cls = '') => `<input id="${id}" class="money ${cls}" inputmode="numeric" autocomplete="off" enterkeyhint="done" placeholder="0" value="${v ? plain(v) : ''}">`;
export function storageState() {
  if (store.demo) return { cls: 'warn', short: 'Sample data' };
  if (store.error) return { cls: 'bad', short: 'Last change not saved', long: store.error };
  if (store.kind === 'memory') return { cls: 'bad', short: 'Not saving', long: 'This browser is not letting the page save. Entries will be lost when you close it. Open the file in Chrome itself, not in a file preview.' };
  if (store.kind === 'local') return { cls: 'warn', short: 'Saved, basic storage', long: 'The main database is not available here, so the smaller browser storage is used. Saving works, but keep backup files.' };
  return { cls: '', short: 'Saved on this phone', long: native ? 'Saved in the app\'s own storage. Clearing a browser does not touch it.' : 'Saved in this browser\'s database on this phone.' };
}
function settings(S) {
  const b = F.balance(S), st = storageState(), mb = n => n > 1048576 ? (n / 1048576).toFixed(1) + ' MB' : Math.max(1, Math.round(n / 1024)) + ' KB', fact = (k, v) => `<div class="row split" style="min-height:44px"><span class="muted">${k}</span><span style="text-align:end">${v}</span></div>`;
  return panel('Your numbers', `<form id="setup"><label for="sBal">Balance now (IQD)</label>${money('sBal', Math.max(0, b))}<div class="small muted">If this drifts from what you really have, type the real amount.${b < 0 ? ` It is ${fmt(b)} at the moment.` : ''}</div>
  <label for="sSal">Monthly salary (IQD)</label>${money('sSal', S.salary)}<label for="sBud">Usual monthly budget (IQD)</label>${money('sBud', S.budget)}<div class="acts"><button class="pri">Save numbers</button><button type="button" class="sec" data-act="salary">Add salary</button></div></form>`)
    + panel('Look', `<div class="seg" style="margin-top:6px">${['auto', 'light', 'dark'].map(t => `<button data-act="theme" data-v="${t}" aria-pressed="${S.theme === t}">${t === 'auto' ? 'Auto' : t === 'light' ? 'Light' : 'Dark'}</button>`).join('')}</div>`)
    + panel('Storage', `<p class="status ${st.cls}" style="font-size:16px;margin:0"><i></i>${st.short}</p>${st.long ? `<p class="small muted" style="margin:0 0 6px">${esc(st.long)}</p>` : ''}
      ${store.savedAt && !store.demo ? fact('Last saved', when(store.savedAt)) : ''}${fact('Entries', S.tx.length.toLocaleString('en-US'))}${ui.usage != null ? fact('Space used', mb(ui.usage)) : ''}${store.kind === 'idb' && !store.demo ? fact('Safety copy', store.mirror ? 'Up to date' : 'Off, history is too large for it') : ''}${native ? fact('Automatic backup', store.auto ? store.auto.ok ? when(store.auto.at) : '<span class="bad">Did not work</span>' : 'After your next change') : fact('Protected from cleanup', store.persisted ? 'Yes' : store.persisted === null ? 'Not supported here' : link('persist', 'Ask browser'))}
      ${native ? '<p class="small muted">After each change a backup file goes to <b>Documents, My Money</b> on this phone, one per day, for the last 30 days with changes. It stays there if you uninstall the app. Uninstalling the app, clearing its storage or resetting the phone removes the data inside the app. A phone that is lost or reset takes the files with it, so copy one somewhere else now and then.</p>' : `<p class="small muted">Closing the browser or restarting the phone normally keeps your data. These can remove it: clearing browsing data, uninstalling the browser, using another browser or profile, or resetting the phone. Only a backup file kept elsewhere protects you from those.</p>`}`)
    + panel('Backup files', `<p class="small muted" style="margin:0">${S.lastBackup ? `Last backup: ${dName(S.lastBackup)}.` : 'No backup made yet.'} The file is readable by anyone who has it, so keep it somewhere private.</p><div class="acts"><button class="pri" data-act="export">Save backup</button><button class="sec" data-act="import">Import backup</button><button class="sec" data-act="csv">Export CSV</button></div>`)
    + panel('Restore points', `<p class="small muted" style="margin:0">Made automatically on this phone each day you make changes, and before every import, restore, upgrade or erase.</p>${ui.snaps == null ? '' : ui.snaps.length ? ui.snaps.map(s => `<button class="row" data-act="snap" data-v="${s.id}"><div class="g"><div>${esc(s.reason)}</div><div class="small muted">${typeof s.id === 'number' ? when(s.id) + ', ' : ''}${plural(s.count, 'entry', 'entries')}</div></div></button>`).join('') : '<p class="empty">None yet.</p>'}`, link('snapnow', 'Make one'))
    + (S.unread.length ? panel('Kept aside', `<p class="small muted" style="margin:0">${plural(S.unread.length, 'record')} could not be used, usually because of a missing date or amount. ${S.unread.length === 1 ? 'It is' : 'They are'} not counted in any total, but stay in your data and backups.</p><details><summary>Show</summary>${S.unread.map(u => `<div class="small" style="padding:6px 0" dir="auto">${esc(u.kind)}: ${esc(JSON.stringify(u.value))}</div>`).join('')}</details>`) : '')
    + panel('PIN lock', !lock.supported() || store.kind === 'memory' && !store.demo ? '<p class="small muted" style="margin:0">Not available where the app is open now.</p>' : lock.isOn() ? `<p class="small muted" style="margin:0">On. The app asks for the PIN when you open it and after you leave it.</p><label for="after">Lock after leaving for</label><select id="after">${[[0, 'Right away'], [60, '1 minute'], [300, '5 minutes']].map(([v, l]) => `<option value="${v}" ${lock.delay() === v ? 'selected' : ''}>${l}</option>`).join('')}</select><div class="acts"><button class="sec" data-act="pinoff">Turn off PIN</button></div>` : `<p class="small muted" style="margin:0">Stops someone holding your unlocked phone from opening the app. It does not encrypt the stored data, so keep a screen lock on the phone too.</p><div class="acts"><button class="sec" data-act="pinon">Set a PIN</button></div>`)
    + panel('App', `${native ? '<p class="small muted" style="margin:0">Android app. It has no internet permission.</p>' : standalone() ? '<p class="small muted" style="margin:0">Installed on this phone.</p>' : pwa.canInstall ? '<div class="acts" style="margin:0"><button class="pri" data-act="install">Install on this phone</button></div>' : /^https?:$/.test(location.protocol) ? '<p class="small muted" style="margin:0">To install: open the browser menu, then Add to Home screen.</p>' : '<p class="small muted" style="margin:0">You are using the single file. Installing needs the app folder opened from a web address.</p>'}${fact('Works offline', native || pwa.offline ? 'Yes' : /^https?:$/.test(location.protocol) ? 'Getting ready' : 'Yes, it is a file')}${fact('Version', '3.2.0')}<button class="txt danger" style="padding-inline:0" data-act="erase">Erase everything</button>`);
}
export const screens = { home, activity, plan, analytics, settings };
