// Dinar and dollar. Amounts are stored in one main currency; the other one is only a way of showing them, using the
// rate the user typed. Switching the view never rewrites stored records.
import { store, commit } from './store.js';
import { today } from './util.js';
import { ar, CATS_AR } from './i18n.js';
export const CURS = { IQD: 'Iraqi dinar', USD: 'US dollar' };
export const otherOf = c => c === 'IQD' ? 'USD' : 'IQD';
/* rate = dinars for 100 dollars, the way it is quoted in Iraq */
export const convert = (v, from, to, rate) => from === to ? v : from === 'USD' ? v * rate / 100 : v * 100 / rate;
const tidy = (v, cur) => cur === 'IQD' ? Math.round(v) : Math.round(v * 1e6) / 1e6;
const alike = (a, b, cur) => { const p = cur === 'USD' ? 100 : 1; return Math.round(a * p) === Math.round(b * p); };

const LISTS = { tx: ['amount'], bills: ['amount'], rules: ['amount'], debts: ['amount'], goals: ['target', 'saved'], cats: ['limit'] }, SINGLE = ['start', 'salary', 'budget', 'saveTarget'];
const cache = new WeakMap();
/* In Arabic, the names the app itself gave (first categories, the word Salary) are shown in Arabic. The stored names stay as they are. */
export const named = S => !ar ? S : { ...S, cats: S.cats.map(c => CATS_AR[c.id] && CATS_AR[c.id][0] === c.name ? { ...c, name: CATS_AR[c.id][1] } : c), tx: S.tx.map(t => t.salary && t.note === 'Salary' ? { ...t, note: 'الراتب' } : t) };
/* The data as the screens see it: every amount in the currency being shown */
export function shown(S) {
  const same = S.view === S.base || !S.rate; if (same && !ar) return S.view === S.base ? S : { ...S, view: S.base };
  let c = cache.get(S); if (!c) cache.set(S, c = {}); let p = c[ar];
  if (!p) {
    p = { ...S };
    if (same) p.view = S.base;
    else {
      const f = v => convert(v, S.base, S.view, S.rate);
      for (const k in LISTS) p[k] = S[k].map(r => { const x = { ...r }; for (const m of LISTS[k]) x[m] = f(r[m]); return x; });
      for (const k of SINGLE) p[k] = f(S[k]);
      p.budgets = Object.fromEntries(Object.entries(S.budgets).map(([k, v]) => [k, f(v)]));
    }
    c[ar] = p = named(p);
  }
  return p;
}
export const V = () => shown(store.S);

/* Turns a change made on screen back into stored amounts. Anything the user did not change keeps its exact stored value.
   An entry may carry `entry: {cur, amount}`: what was typed, in the currency it was paid in. */
export function toStored(change) {
  const S = store.S, P = V(), cur = P.view, rate = (change.main && change.main.rate) || S.rate, back = v => tidy(convert(v, cur, S.base, rate), S.base);
  const record = (list, r) => {
    const { entry, ...x } = r, raw = S[list].find(o => o.id === r.id), was = P[list].find(o => o.id === r.id);
    for (const m of ['name', 'note']) if (raw && was && x[m] === was[m]) x[m] = raw[m]; // a name shown in Arabic is not stored in Arabic
    if (entry) {
      const o = raw && raw.orig, same = raw && (o ? o.cur === entry.cur && alike(o.amount, entry.amount, entry.cur) : entry.cur === S.base && alike(raw.amount, entry.amount, S.base));
      delete x.orig;
      if (same) { x.amount = raw.amount; if (o) x.orig = o; }
      else { x.amount = tidy(convert(entry.amount, entry.cur, S.base, rate), S.base); if (entry.cur !== S.base) x.orig = { cur: entry.cur, amount: entry.amount, rate }; }
      return x;
    }
    for (const m of LISTS[list]) {
      if (raw && alike(x[m] || 0, was[m] || 0, cur)) x[m] = raw[m];
      else { if (list === 'tx') { delete x.orig; if (cur !== S.base) x.orig = { cur, amount: x[m], rate }; } x[m] = back(x[m] || 0); }
    }
    return x;
  };
  const out = { ...change };
  if (change.put) out.put = change.put.map(r => record('tx', r));
  if (change.main) {
    const m = out.main = { ...change.main };
    for (const k in LISTS) if (k !== 'tx' && m[k]) m[k] = m[k].map(r => record(k, r));
    for (const k of SINGLE) if (k in m) m[k] = alike(m[k], P[k], cur) ? S[k] : back(m[k]);
    if (m.budgets) m.budgets = Object.fromEntries(Object.entries(m.budgets).map(([k, v]) => [k, k in P.budgets && alike(v, P.budgets[k], cur) ? S.budgets[k] : back(v)]));
  }
  return out;
}
export const save = change => commit(toStored(change));
export const setRate = rate => ({ rate, rateAt: today() });
