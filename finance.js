// Every calculation in the app. Plain functions: data in, numbers out, nothing about the screen.
import { sum, today, shift, dimOf, iso, parts, daysBetween, pad, uid, fmt, mLong, mName } from './util.js';

/* Budget months. Each runs from the 1st, unless adding the salary started it on another day (S.cycles).
   Everything in the app asks here which month an entry belongs to, so all totals agree. */
export function periodOf(S, t) {
  if (t.budgetMonth) return t.budgetMonth;
  const m = t.date.slice(0, 7), after = c => t.date > c.d || (t.date === c.d && t.id >= c.t), n = shift(m, 1), a = S.cycles[n], b = S.cycles[m];
  if (a && a.d.slice(0, 7) <= m && after(a)) return n;
  if (b && b.d.slice(0, 7) === m && !after(b)) return shift(m, -1);
  return m;
}
export const cur = S => periodOf(S, { date: today(), id: Infinity });
export const startOf = (S, ym) => S.cycles[ym] ? S.cycles[ym].d : ym + '-01';
export const endOf = (S, ym) => S.cycles[shift(ym, 1)] ? S.cycles[shift(ym, 1)].d : ym + '-' + pad(dimOf(ym));
export function days(S, ym) { const a = [], e = endOf(S, ym), [y, m, d] = parts(startOf(S, ym)); for (let i = 0; i < 100; i++) { const x = iso(new Date(y, m - 1, d + i)); if (x > e) break; a.push(x); } return a.length ? a : [e]; }
export const moved = (S, ym) => !!(S.cycles[ym] || S.cycles[shift(ym, 1)]);

/* Entries grouped by budget month. Built once per change, so long histories stay fast. */
const cache = new WeakMap(), EMPTY = Object.freeze({ tx: [], inc: 0, exp: 0, cats: {} });
export function months(S) {
  const hit = cache.get(S.tx); let m = hit && hit.cycles === S.cycles ? hit.m : null;
  if (!m) {
    m = new Map(); const plainMonths = !Object.keys(S.cycles).length;
    for (const t of S.tx) {
      const k = plainMonths && !t.budgetMonth ? t.date.slice(0, 7) : periodOf(S, t); let x = m.get(k); if (!x) m.set(k, x = { tx: [], inc: 0, exp: 0, cats: {} });
      x.tx.push(t);
      if (t.type === 'inc') x.inc += t.amount; else { x.exp += t.amount; x.cats[t.cat] = (x.cats[t.cat] || 0) + t.amount; }
    }
    cache.set(S.tx, { cycles: S.cycles, m });
  }
  return m;
}
export const month = (S, ym) => months(S).get(ym) || EMPTY;
/* Money lent or borrowed changes the balance but is neither spending nor income */
export const debtMoves = S => S.debts.filter(d => !d.off).map(d => ({ date: d.date, type: d.dir === 'in' ? 'inc' : 'exp', amount: d.amount }));
export const balance = S => { let b = S.start + sum(debtMoves(S), d => d.type === 'inc' ? d.amount : -d.amount); for (const m of months(S).values()) b += m.inc - m.exp; return b; };
export const setAside = S => sum(S.goals, g => g.saved);
export const available = S => balance(S) - setAside(S);
export const budgetFor = (S, ym) => S.budgets[ym] || S.budget;
export const saved = (S, ym) => { const m = month(S, ym); return m.inc - m.exp; };
export const catName = (S, id) => (S.cats.find(c => c.id === id) || { name: 'Other' }).name;

/* bills */
const active = (b, ym) => b.skip !== ym && (!b.from || b.from <= ym);
export const billPayment = (S, b, ym) => month(S, ym).tx.find(t => t.bill === b.id);
export const billsLeft = (S, ym) => S.bills.filter(b => active(b, ym) && !billPayment(S, b, ym)).sort((a, b) => a.day - b.day);
export const dueDate = (b, ym) => ym + '-' + pad(Math.min(b.day, dimOf(ym)));
/* Bills of the previous month still unpaid when the salary came early. They stay on the list and count in that month. */
export const owed = S => { const c = cur(S), p = shift(c, -1); return S.cycles[c] && S.cycles[c].d < c + '-01' ? billsLeft(S, p).map(b => ({ b, ym: p })) : []; };
export const toPay = S => { const c = cur(S); return [...owed(S), ...billsLeft(S, c).map(b => ({ b, ym: c }))].map(x => ({ ...x, due: dueDate(x.b, x.ym) })); };
export const billsTotal = (S, ym) => sum(S.bills.filter(b => active(b, ym)));

/* the month at a glance, including today's share */
export function figures(S, ym) {
  const m = month(S, ym), isCur = ym === cur(S), range = days(S, ym), dim = range.length, budget = budgetFor(S, ym), dayN = Math.max(1, Math.min(dim, range.indexOf(today()) + 1)), dl = dim - dayN + 1;
  const reserved = isCur ? sum(billsLeft(S, ym)) : 0, left = budget - m.exp - reserved;
  // Bills are covered by the reserve, so paying one does not eat into today's share
  const spentToday = isCur ? sum(m.tx.filter(t => t.type === 'exp' && t.date === today() && !t.bill)) : 0;
  return { cur: isCur, end: range[dim - 1], dim, dayN, dl, budget, inc: m.inc, exp: m.exp, saved: m.inc - m.exp, reserved, left, spentToday, todayLeft: (left + spentToday) / dl - spentToday, pct: budget ? m.exp / budget * 100 : 0 };
}
export function perDay(S, ym, withBills) {
  const range = days(S, ym), at = new Map(range.map((d, i) => [d, i])), a = Array(range.length).fill(0);
  for (const t of month(S, ym).tx) if (t.type === 'exp' && (withBills || !t.bill)) a[at.has(t.date) ? at.get(t.date) : a.length - 1] += t.amount;
  return a;
}
/* spending up to the same day of last month, for a fair comparison mid-month */
export function versusLast(S, ym) {
  const p = shift(ym, -1), n = ym === cur(S) ? figures(S, ym).dayN : 100, upto = k => { const r = days(S, k), lim = r[Math.min(n, r.length) - 1]; return sum(month(S, k).tx.filter(t => t.type === 'exp' && (n === 100 || t.date <= lim))); };
  const before = upto(p); return before ? { before, now: upto(ym), diff: upto(ym) - before } : null;
}

/* average of up to three earlier months that have spending */
export function usual(S, ym, cat) {
  const v = [1, 2, 3].map(i => month(S, shift(ym, -i))).filter(m => m.exp).map(m => cat ? m.cats[cat] || 0 : m.exp);
  return v.length ? sum(v, x => x) / v.length : 0;
}

/* warnings: only things that need attention now */
export function alerts(S) {
  const ym = cur(S), f = figures(S, ym), out = [];
  if (f.budget) {
    if (f.exp > f.budget) out.push({ bad: true, text: `You are ${fmt(f.exp - f.budget)} over this month's budget.` });
    else if (f.pct >= 80) out.push({ text: `${Math.round(f.pct)}% of this month's budget is used.` });
  }
  for (const c of S.cats) if (c.limit) {
    const v = month(S, ym).cats[c.id] || 0;
    if (v > c.limit) out.push({ bad: true, text: `${c.name} is ${fmt(v - c.limit)} over its budget.`, cat: c.id });
    else if (v >= c.limit * .8) out.push({ text: `${c.name} has ${fmt(c.limit - v)} left of its budget.`, cat: c.id });
  }
  for (const x of toPay(S)) if (x.due < today()) out.push({ bad: true, text: `${x.b.name}${x.ym === ym ? '' : ` for ${mLong(x.ym)}`} is overdue.` });
  if (available(S) < 0 && setAside(S)) out.push({ bad: true, text: `Goals hold ${fmt(-available(S))} more than your balance.` });
  return out;
}

/* advice, only when there is enough real history to base it on */
export function suggestions(S) {
  const small = S.view === 'USD' ? 7 : 10000; // changes below this are not worth a tip
  const ym = cur(S), f = figures(S, ym), out = [], m = month(S, ym), nonBill = sum(m.tx.filter(t => t.type === 'exp' && !t.bill && t.date <= today()));
  if (f.budget && f.dayN >= 7 && f.exp <= f.budget && nonBill) {
    const end = nonBill / f.dayN * f.dim + (f.exp - sum(m.tx.filter(t => t.type === 'exp' && !t.bill))) + f.reserved;
    if (end > f.budget * 1.02) out.push({ text: `At this pace ${mLong(ym)} ends near ${fmt(end)}, which is ${fmt(end - f.budget)} over budget. Keeping to ${fmt(Math.max(0, f.left / f.dl))} a day avoids that.` });
  }
  const rows = S.cats.map(c => ({ c, now: m.cats[c.id] || 0, avg: usual(S, ym, c.id) }));
  const up = rows.filter(r => r.avg && r.now > r.avg * 1.2 && r.now - r.avg >= small).sort((a, b) => b.now - b.avg - a.now + a.avg)[0];
  if (up) out.push({ text: `${up.c.name} is ${fmt(up.now - up.avg)} above your usual ${fmt(up.avg)} a month.`, act: 'cat', v: up.c.id, go: 'See entries' });
  const lim = rows.filter(r => !r.c.limit && r.avg >= small * 2 && r.c.id !== 'other').sort((a, b) => b.avg - a.avg)[0];
  if (lim) out.push({ text: `You usually spend about ${fmt(lim.avg)} a month on ${lim.c.name}. A budget would warn you early.`, act: 'category', v: lim.c.id, go: 'Set budget' });
  if (S.saveTarget && m.inc && f.saved < S.saveTarget) out.push({ text: `You have kept ${fmt(f.saved)} of this month's income, ${fmt(S.saveTarget - f.saved)} short of your savings target.` });
  for (const g of S.goals) if (g.by && g.saved < g.target) {
    const [y, mo] = parts(g.by), [cy, cm] = parts(ym), n = (y - cy) * 12 + mo - cm + 1;
    out.push({ text: n > 0 ? `Set aside ${fmt((g.target - g.saved) / n)} a month to reach ${g.name} by ${mName(g.by)}.` : `${g.name} was planned for ${mName(g.by)} and still needs ${fmt(g.target - g.saved)}.`, act: 'move', v: g.id, go: 'Set aside' });
  }
  return out;
}

/* repeating entries */
export function occurrence(r, i) {
  const [y, m, d] = parts(r.start);
  if (r.freq === 'daily') return iso(new Date(y, m - 1, d + i));
  if (r.freq === 'weekly') return iso(new Date(y, m - 1, d + 7 * i));
  const ym = shift(r.start.slice(0, 7), r.freq === 'yearly' ? 12 * i : i);
  return ym + '-' + pad(Math.min(d, dimOf(ym)));
}
export const nextIndex = (r, after) => { let i = 1; while (occurrence(r, i) <= after) i++; return i; };
/* Entries that have come due since the app was last open. Entry and counter are saved together, so none is added twice. */
export function dueRules(S) {
  const put = [], t = today();
  const rules = S.rules.map(r => {
    if (r.paused) return r;
    let n = r.n, d;
    while ((d = occurrence(r, n)) <= t && put.length < 2000) { const e = { id: uid(), date: d, type: r.type, amount: r.amount, note: r.note, rule: r.id }; if (r.type === 'exp') e.cat = r.cat; put.push(e); n++; }
    return n === r.n ? r : { ...r, n };
  });
  return put.length ? { put, main: { rules } } : null;
}

/* entry search, filters and sorting */
export const NO_FILTER = { q: '', type: 'all', cat: '', min: 0, max: 0, from: '', to: '', yr: '', sort: 'new' };
export function find(S, f, ym, latin) {
  const q = latin(f.q.trim().toLowerCase()), digits = q.replace(/,/g, ''), isNum = /^\d+$/.test(digits), names = Object.fromEntries(S.cats.map(c => [c.id, c.name.toLowerCase()]));
  const all = q || f.from || f.to || f.yr, src = all ? S.tx : month(S, ym).tx;
  const r = src.filter(t => (f.type === 'all' || t.type === f.type) && (!f.cat || (t.type === 'exp' && t.cat === f.cat)) && (!f.min || t.amount >= f.min) && (!f.max || t.amount <= f.max) && (!f.from || t.date >= f.from) && (!f.to || t.date <= f.to) && (!f.yr || f.yr === 'all' || periodOf(S, t).startsWith(f.yr))
    && (!q || latin(`${t.note} ${t.desc || ''} ${t.type === 'exp' ? names[t.cat] || '' : 'income'}`.toLowerCase()).includes(q) || (isNum && String(t.amount).includes(digits))));
  const by = { new: (a, b) => b.date.localeCompare(a.date) || b.id - a.id, old: (a, b) => a.date.localeCompare(b.date) || a.id - b.id, high: (a, b) => b.amount - a.amount || b.id - a.id, low: (a, b) => a.amount - b.amount || b.id - a.id };
  return { rows: r.sort(by[f.sort] || by.new), all: !!all };
}
