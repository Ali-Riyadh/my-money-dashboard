// Summaries for the Analytics screen, always worked out from the stored entries.
import { months, month, perDay, catName, cur, figures, debtMoves } from './finance.js';
import { shift, pad, sum, today } from './util.js';

export const yearsWithData = S => { const y = [...new Set([...months(S).keys()].map(k => +k.slice(0, 4)))]; const now = +today().slice(0, 4); if (!y.includes(now)) y.push(now); return y.sort((a, b) => a - b); };
export const yearMonths = y => Array.from({ length: 12 }, (_, i) => `${y}-${pad(i + 1)}`);
const row = (S, k) => { const m = month(S, k); return { k, inc: m.inc, exp: m.exp, net: m.inc - m.exp }; };
export const yearRows = (S, y) => yearMonths(y).map(k => row(S, k));
export const lastMonths = (S, ym, n) => Array.from({ length: n }, (_, i) => row(S, shift(ym, i - n + 1)));
export const yearTotals = S => yearsWithData(S).map(y => { const r = yearRows(S, y); return { k: String(y), inc: sum(r, x => x.inc), exp: sum(r, x => x.exp), net: sum(r, x => x.net) }; });
/* categories for one month or several, largest first, with their share */
export function categories(S, keys) {
  const t = {}; for (const k of keys) { const c = month(S, k).cats; for (const id in c) t[id] = (t[id] || 0) + c[id]; }
  const total = sum(Object.values(t), x => x);
  return Object.entries(t).map(([id, v]) => ({ id, name: catName(S, id), v, share: v / total * 100 })).sort((a, b) => b.v - a.v);
}
export function compareMonths(S, a, b) {
  const x = month(S, a), y = month(S, b), ids = [...new Set([...Object.keys(x.cats), ...Object.keys(y.cats)])];
  return { totals: [['Income', x.inc, y.inc], ['Spending', x.exp, y.exp], ['Saved', x.inc - x.exp, y.inc - y.exp]], cats: ids.map(id => ({ id, name: catName(S, id), a: x.cats[id] || 0, b: y.cats[id] || 0 })).sort((p, q) => Math.abs(q.b - q.a) - Math.abs(p.b - p.a)) };
}
/* daily average uses the days that have passed */
export const dailyAverage = (S, ym) => { const d = perDay(S, ym, true), n = ym === cur(S) ? figures(S, ym).dayN : d.length; return sum(d, x => x) / n; };
/* Balance at the end of each day (or month), from the entries' dates. Days that have not come yet are left out. */
export function balanceLine(S, ends) {
  const t = today(), list = ends.filter((e, i) => e <= t || (i && ends[i - 1] < t)), rows = [...S.tx, ...debtMoves(S)].sort((a, b) => a.date < b.date ? -1 : a.date > b.date ? 1 : 0); let b = S.start, i = 0;
  return list.map(e => { const lim = e > t ? t : e; while (i < rows.length && rows[i].date <= lim) { b += rows[i].type === 'inc' ? rows[i].amount : -rows[i].amount; i++; } return { d: lim, v: b }; });
}
