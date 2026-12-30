// Made-up data for "Look around with sample data". It lives in memory only and is never stored or mixed with real entries.
import { blank } from './model.js';
import { curM, shift, dimOf, pad } from './util.js';
export function sample() {
  const o = blank(); o.start = 1450000; o.salary = 1500000; o.budget = 900000; o.saveTarget = 500000; o.rev = 1; o.rate = 150000; o.rateAt = curM() + '-01'; o.cats.find(c => c.id === 'eat').limit = 120000;
  const p = [['Market', 'food', 22000], ['Fuel', 'car', 30000], ['Shawarma', 'eat', 9000], ['Taxi', 'car', 7000], ['Coffee', 'eat', 5000], ['Bread and fruit', 'food', 8000], ['Pharmacy', 'health', 14000], ['Shirt', 'shop', 35000], ['Dinner with friends', 'eat', 28000]];
  let i = 0;
  for (let m = -13; m <= 0; m++) {
    const ym = shift(curM(), m), end = m ? dimOf(ym) : new Date().getDate();
    o.tx.push({ id: ++i, date: ym + '-01', type: 'inc', amount: o.salary, note: 'Salary', salary: true });
    for (let d = 1; d <= end; d++) if ((d * 7 + m * m * 3) % 5) { const x = p[(d * 4 + m * m) % 9]; o.tx.push({ id: ++i, date: ym + '-' + pad(d), type: 'exp', amount: x[2] + ((d * 13 + m * m) % 9) * 1000, note: x[0], cat: x[1] }); }
    if (m) o.tx.push({ id: ++i, date: ym + '-05', type: 'exp', amount: 45000, note: 'Home internet', cat: 'net', bill: 901 });
  }
  o.bills = [{ id: 901, name: 'Home internet', amount: 45000, day: 28, cat: 'net', skip: '', from: '' }, { id: 902, name: 'Generator', amount: 80000, day: 30, cat: 'home', skip: '', from: '' }];
  o.goals = [{ id: 903, name: 'First car', target: 12000000, saved: 2700000, by: '' }];
  o.rules = [{ id: 904, freq: 'monthly', start: shift(curM(), -1) + '-20', n: 2, type: 'exp', amount: 15000, note: 'Phone credit', cat: 'net', paused: false }];
  o.rules[0].n = new Date().getDate() >= 20 ? 2 : 1;
  return o;
}
