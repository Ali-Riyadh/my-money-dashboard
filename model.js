// The data structure: what a saved dashboard looks like, how older versions are upgraded, and how data is checked.
import { uid, isDate, isMonth, sum } from './util.js';

export const KEY = 'iqd-money-dashboard-v1'; // same key since the first version. Never change it.
export const VERSION = 3;

const CATS = [['food', 'Groceries'], ['eat', 'Eating out'], ['car', 'Fuel and transport'], ['home', 'Home and electricity'], ['net', 'Phone and internet'], ['health', 'Health'], ['family', 'Family'], ['shop', 'Shopping'], ['other', 'Other']];
const WORDS = {
  eat: /restaurant|cafe|coffee|lunch|dinner|breakfast|burger|pizza|kebab|shawarma|مطعم|قهوة|كهوة|فطور|غدا|عشا|ريوك|كباب|شاورما/i,
  car: /fuel|petrol|gas\b|benzin|taxi|careem|baly|\bcar\b|parking|بنزين|بانزين|وقود|تكسي|سيارة|كراج/i,
  home: /\brent\b|electric|generator|water|furniture|ايجار|إيجار|كهرباء|مولد|ماي|غاز/i,
  net: /internet|phone|mobile|wifi|sim\b|zain|asiacell|korek|انترنت|إنترنت|موبايل|رصيد|كارت/i,
  health: /doctor|pharmacy|medicine|dentist|hospital|clinic|دكتور|طبيب|صيدلية|دوا|علاج/i,
  family: /family|mother|father|kids|wife|gift|اهل|أهل|عائلة|هدية|gifts?/i,
  shop: /clothes|shoes|shopping|shirt|amazon|ملابس|حذاء|تسوق/i,
  food: /food|grocer|market|bread|meat|vegetable|fruit|carrefour|كارفور|سوق|ماركت|خبز|صمون|لحم|خضر|اكل|أكل/i
};
export function guessCategory(note, cats) {
  for (const k in WORDS) if (WORDS[k].test(note) && cats.some(c => c.id === k)) return k;
  return null;
}

export const blank = () => ({
  v: VERSION, rev: 0, start: 0, salary: 0, budget: 0, budgets: {}, cycles: {}, saveTarget: 0, tx: [],
  cats: CATS.map(([id, name]) => ({ id, name, limit: 0 })), bills: [], goals: [], rules: [], people: [], debts: [], unread: [],
  base: 'IQD', view: 'IQD', rate: 0, rateAt: '', hide: false, theme: 'auto', lang: 'en', lastBackup: '', snooze: ''
});
export const mainOf = ({ tx, ...main }) => main;

const isObj = x => !!x && typeof x === 'object' && !Array.isArray(x);
const pos = x => { x = typeof x === 'string' ? Number(x.replace(/,/g, '')) : Number(x); return isFinite(x) && x > 0 ? x : 0; };
const text = x => typeof x === 'string' ? x : x == null ? '' : String(x);
const list = x => Array.isArray(x) ? x : [];
export const FREQ = { daily: 'Every day', weekly: 'Every week', monthly: 'Every month', yearly: 'Every year' };

/* Turns any older or imported data into the current structure.
   - Fields this version does not know are copied across untouched (the ...spread).
   - Records it cannot use are moved to `unread`, never dropped. */
export function upgrade(old) {
  if (!isObj(old)) throw new Error('This is not dashboard data.');
  if (Number(old.v) > VERSION) throw Object.assign(new Error('This data was saved by a newer version of the dashboard.'), { newer: true });
  const { app, exportedAt, ...src } = old; // labels added to backup files only
  const s = { ...src, ...blank() }; // unknown fields from src stay, known ones are filled in below
  const unread = list(src.unread).slice();
  const park = (kind, value) => unread.push({ kind, value });

  s.start = isFinite(Number(src.start)) ? Number(src.start) : 0;
  s.salary = pos(src.salary); s.budget = pos(src.budget); s.saveTarget = pos(src.saveTarget);
  if (isObj(src.budgets)) for (const k in src.budgets) if (isMonth(k) && pos(src.budgets[k])) s.budgets[k] = pos(src.budgets[k]);

  // cycles: budget months that started when the salary came instead of on the 1st. {d: day, t: moment, compared with entry ids}
  if (isObj(src.cycles)) for (const k in src.cycles) { const c = src.cycles[k]; if (isMonth(k) && isObj(c) && isDate(c.d) && isFinite(Number(c.t))) s.cycles[k] = { ...c, t: Number(c.t) }; else park('budget start', { [k]: c }); }

  if (list(src.cats).length) {
    const seen = new Set(); s.cats = [];
    for (const c of src.cats) {
      if (!isObj(c) || !/^[\w-]+$/.test(String(c.id)) || seen.has(String(c.id))) { if (c != null) park('category', c); continue; }
      seen.add(String(c.id)); s.cats.push({ ...c, id: String(c.id), name: text(c.name) || 'Category', limit: pos(c.limit) });
    }
    if (!seen.has('other')) s.cats.push({ id: 'other', name: 'Other', limit: 0 });
  }
  const known = new Set(s.cats.map(c => c.id));
  const cat = (c, note) => known.has(c) ? c : (note && guessCategory(note, s.cats)) || 'other';
  const used = new Set();
  const id = x => { x = Number(x); if (!isFinite(x) || !x || used.has(x)) do x = uid(); while (used.has(x)); used.add(x); return x; };
  const day = x => Math.min(31, Math.max(1, Math.round(Number(x)) || 1));
  const each = (key, kind, ok, map) => { for (const r of list(src[key])) { if (isObj(r) && ok(r)) s[key].push(map(r)); else if (r != null) park(kind, r); } };

  each('bills', 'bill', b => pos(b.amount), b => ({ ...b, id: id(b.id), name: text(b.name) || 'Bill', amount: pos(b.amount), day: day(b.day), cat: cat(b.cat), skip: isMonth(b.skip) ? b.skip : '', from: isMonth(b.from) ? b.from : '' }));
  each('goals', 'goal', g => pos(g.target), g => ({ ...g, id: id(g.id), name: text(g.name) || 'Goal', target: pos(g.target), saved: pos(g.saved), by: isMonth(g.by) ? g.by : '' }));
  each('rules', 'repeating entry', r => pos(r.amount) && FREQ[r.freq] && isDate(r.start), r => ({ ...r, id: id(r.id), type: r.type === 'inc' ? 'inc' : 'exp', amount: pos(r.amount), note: text(r.note), cat: cat(r.cat), n: Math.max(1, Math.round(Number(r.n)) || 1), paused: !!r.paused }));
  each('tx', 'entry', t => isDate(t.date) && pos(t.amount), t => {
    const r = { ...t, id: id(t.id), date: t.date, type: t.type === 'inc' ? 'inc' : 'exp', amount: pos(t.amount), note: text(t.note) };
    if (r.type === 'exp') r.cat = cat(t.cat, r.note);
    return r;
  });
  // people and what was lent, borrowed and paid back. A record without a known person gets one, so it is never lost.
  each('people', 'person', p => text(p.name).trim(), p => ({ ...p, id: id(p.id), name: text(p.name).trim() }));
  each('debts', 'debt', d => isDate(d.date) && pos(d.amount) && ['in', 'out'].includes(d.dir), d => ({ ...d, id: id(d.id), who: Number(d.who) || 0, amount: pos(d.amount), note: text(d.note) }));
  for (const d of s.debts) if (!s.people.some(p => p.id === d.who)) { if (!d.who) d.who = id(0); s.people.push({ id: d.who, name: '?' }); }
  s.unread = unread;
  s.rev = Math.max(0, Math.round(Number(src.rev)) || 0);
  s.hide = !!src.hide; s.theme = ['light', 'dark'].includes(src.theme) ? src.theme : 'auto'; s.lang = src.lang === 'ar' ? 'ar' : 'en';
  s.lastBackup = isDate(src.lastBackup) ? src.lastBackup : ''; s.snooze = isDate(src.snooze) ? src.snooze : '';
  s.base = src.base === 'USD' ? 'USD' : 'IQD'; s.rate = pos(src.rate); s.rateAt = isDate(src.rateAt) ? src.rateAt : '';
  s.view = s.rate && ['IQD', 'USD'].includes(src.view) ? src.view : s.base;
  s.v = VERSION;
  return s;
}

const net = tx => sum(tx, t => t.type === 'inc' ? t.amount : -t.amount);
/* Compares upgraded data with what it came from. Returns a list of problems, empty when nothing was lost. */
export function verify(old, s) {
  const bad = [], count = k => list(old[k]).filter(x => x != null).length, parked = k => s.unread.filter(u => u.kind === k).length - list(old.unread).filter(u => u && u.kind === k).length;
  if (count('tx') !== s.tx.length + parked('entry')) bad.push('The number of entries does not match.');
  if (count('bills') !== s.bills.length + parked('bill')) bad.push('The number of bills does not match.');
  if (count('goals') !== s.goals.length + parked('goal')) bad.push('The number of goals does not match.');
  if (count('debts') !== s.debts.length + parked('debt')) bad.push('The number of debts does not match.');
  const usable = list(old.tx).filter(t => isObj(t) && isDate(t.date) && pos(t.amount)).map(t => ({ type: t.type, amount: pos(t.amount) }));
  if (Math.abs((Number(old.start) || 0) + net(usable) - s.start - net(s.tx)) > 0.001) bad.push('The balance does not match.');
  if (pos(old.salary) !== s.salary || pos(old.budget) !== s.budget) bad.push('The salary or allocation does not match.');
  for (const k of Object.keys(old)) if (!['app', 'exportedAt'].includes(k) && !(k in s)) bad.push(`The field "${k}" is missing.`);
  if (new Set(s.tx.map(t => t.id)).size !== s.tx.length) bad.push('Two entries share one id.');
  return bad;
}
/* Exact comparison of two states, used after writing to the database and reading it back. */
export function same(a, b) {
  const canon = x => Array.isArray(x) ? x.map(canon) : isObj(x) ? Object.fromEntries(Object.keys(x).filter(k => x[k] !== undefined).sort().map(k => [k, canon(x[k])])) : x;
  const byId = s => ({ ...s, tx: [...s.tx].sort((p, q) => p.id - q.id) });
  return JSON.stringify(canon(byId(a))) === JSON.stringify(canon(byId(b)));
}
