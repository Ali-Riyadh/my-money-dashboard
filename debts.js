// Who owes whom. Each record says money went out to a person or came in from them; what is left follows from that.
// A debt keeps its own currency: 100 dollars lent stay 100 dollars, whatever the exchange rate does later.
import { convert } from './currency.js';

/* What a record counts for in the debt. `owe` is set when a debt was paid in the other currency. */
export const own = (S, d) => d.owe || d.orig || { cur: S.base, amount: d.amount };
const TINY = { IQD: .5, USD: .005 };
export const nil = (v, cur) => Math.abs(v) < TINY[cur];

/* Every person with what is left (plus: they owe you, minus: you owe them) and their records, oldest first.
   S is the stored data, not the view, so amounts stay in the currency they were made in. */
export function people(S, skip) {
  const m = new Map(S.people.map(p => [p.id, { p, left: { IQD: 0, USD: 0 }, rows: [] }]));
  for (const d of [...S.debts].sort((a, b) => a.date.localeCompare(b.date) || a.id - b.id)) {
    const x = m.get(d.who); if (!x || d.id === skip) continue;
    const { cur, amount } = own(S, d), was = x.left[cur], out = d.dir === 'out';
    const kind = out ? was < 0 ? 'back' : 'lent' : was > 0 ? 'got' : 'borrowed';
    let now = was + (out ? amount : -amount); if (nil(now, cur)) now = 0; x.left[cur] = now;
    x.rows.push({ d, cur, amount, kind, now });
  }
  return [...m.values()];
}
export const open = x => ['IQD', 'USD'].filter(c => x.left[c]);
/* Totals in the currency being shown */
export function totals(S, list = people(S)) {
  let they = 0, you = 0;
  for (const x of list) for (const c of open(x)) { const v = convert(x.left[c], c, S.view, S.rate); if (v > 0) they += v; else you -= v; }
  return { they, you };
}
