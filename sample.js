// Made-up data for "Look around with sample data". It lives in memory only and is never stored or mixed with real entries.
import { blank } from './model.js';
import { curM, shift, dimOf, pad } from './util.js';
const AR = { Market: 'السوق', Fuel: 'وقود', Shawarma: 'شاورما', Taxi: 'سيارة أجرة', Coffee: 'قهوة', 'Bread and fruit': 'خبز وفواكه', Pharmacy: 'صيدلية', Shirt: 'قميص', 'Dinner with friends': 'عشاء مع الأصدقاء', 'Home internet': 'إنترنت المنزل', Generator: 'المولّد', 'First car': 'أول سيارة', 'Phone credit': 'رصيد الهاتف', Ahmed: 'أحمد', Sara: 'سارة', Laptop: 'حاسوب محمول' };
export function sample(lang) {
  const o = blank(), w = x => lang === 'ar' ? AR[x] : x; if (lang === 'ar') o.lang = 'ar'; o.start = 1450000; o.salary = 1500000; o.budget = 900000; o.saveTarget = 500000; o.rev = 1; o.rate = 150000; o.rateAt = curM() + '-01'; o.cats.find(c => c.id === 'eat').limit = 120000;
  const p = [['Market', 'food', 22000], ['Fuel', 'car', 30000], ['Shawarma', 'eat', 9000], ['Taxi', 'car', 7000], ['Coffee', 'eat', 5000], ['Bread and fruit', 'food', 8000], ['Pharmacy', 'health', 14000], ['Shirt', 'shop', 35000], ['Dinner with friends', 'eat', 28000]];
  let i = 0;
  for (let m = -13; m <= 0; m++) {
    const ym = shift(curM(), m), end = m ? dimOf(ym) : new Date().getDate();
    o.tx.push({ id: ++i, date: ym + '-01', type: 'inc', amount: o.salary, note: 'Salary', salary: true });
    for (let d = 1; d <= end; d++) if ((d * 7 + m * m * 3) % 5) { const x = p[(d * 4 + m * m) % 9]; o.tx.push({ id: ++i, date: ym + '-' + pad(d), type: 'exp', amount: x[2] + ((d * 13 + m * m) % 9) * 1000, note: w(x[0]), cat: x[1] }); }
    if (m) o.tx.push({ id: ++i, date: ym + '-05', type: 'exp', amount: 45000, note: w('Home internet'), cat: 'net', bill: 901 });
  }
  o.bills = [{ id: 901, name: w('Home internet'), amount: 45000, day: 28, cat: 'net', skip: '', from: '' }, { id: 902, name: w('Generator'), amount: 80000, day: 30, cat: 'home', skip: '', from: '' }];
  o.goals = [{ id: 903, name: w('First car'), target: 12000000, saved: 2700000, by: '' }];
  o.rules = [{ id: 904, freq: 'monthly', start: shift(curM(), -1) + '-20', n: 2, type: 'exp', amount: 15000, note: w('Phone credit'), cat: 'net', paused: false }];
  o.rules[0].n = new Date().getDate() >= 20 ? 2 : 1;
  const day = shift(curM(), -1);
  o.people = [{ id: 905, name: w('Ahmed') }, { id: 906, name: w('Sara') }];
  o.debts = [{ id: 907, who: 905, dir: 'out', amount: 250000, date: day + '-04', note: w('Laptop') }, { id: 908, who: 905, dir: 'in', amount: 100000, date: day + '-18', note: '' }, { id: 909, who: 906, dir: 'in', amount: 150000, date: day + '-10', note: '', orig: { cur: 'USD', amount: 100, rate: 150000 } }];
  return o;
}
