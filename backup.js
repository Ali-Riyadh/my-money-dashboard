// Backup files: making them, reading them, checking them.
import { upgrade, verify } from './model.js';
import { today, sum } from './util.js';
import { balance, catName } from './finance.js';
import { native } from './native.js';
import { tr } from './i18n.js';

export const backupText = S => JSON.stringify({ app: 'purselight', exportedAt: new Date().toISOString(), ...S }, null, 1);

/* Reads a backup from any version. Throws a plain-language error instead of accepting something doubtful. */
export function readBackup(text) {
  let d;
  try { d = JSON.parse(text); } catch (e) { throw new Error('That file is not a money backup, or it is damaged.'); }
  if (!d || typeof d !== 'object' || !Array.isArray(d.tx)) throw new Error('That file is not a money backup.');
  const next = upgrade(d), problems = verify(d, next);
  if (problems.length) throw new Error('This backup did not pass its checks. ' + problems[0]);
  return next;
}
export function summary(S) {
  const dates = S.tx.map(t => t.date).sort();
  return { base: S.base, entries: S.tx.length, first: dates[0] || '', last: dates[dates.length - 1] || '', balance: balance(S), income: sum(S.tx.filter(t => t.type === 'inc')), spending: sum(S.tx.filter(t => t.type === 'exp')), salary: S.salary, budget: S.budget, bills: S.bills.length, goals: S.goals.length, rules: S.rules.length, debts: S.debts.length, cats: S.cats.length, unread: S.unread.length };
}
const cell = s => { s = String(s).replace(/\r?\n/g, ' '); if (/^[=+\-@\t]/.test(s)) s = "'" + s; return `"${s.replace(/"/g, '""')}"`; };
export const csvText = S => '\ufeff' + [...['Date', 'Type', 'Category', 'Description', 'Details'].map(tr), `${tr('Amount')} ${tr(S.base)}`, tr('Paid amount'), tr('Paid currency')].join(',') + '\r\n' + [...S.tx, ...S.debts.filter(d => !d.off).map(d => ({ ...d, type: d.dir === 'in' ? 'inc' : 'exp', debt: (S.people.find(p => p.id === d.who) || { name: '' }).name }))].sort((a, b) => a.date.localeCompare(b.date) || a.id - b.id)
  .map(t => [t.date, cell(tr('debt' in t ? t.type === 'inc' ? 'Debt, money in' : 'Debt, money out' : t.type === 'inc' ? 'Income' : 'Spending')), 'debt' in t ? cell(t.debt) : t.type === 'inc' ? '' : cell(catName(S, t.cat)), cell(t.note), cell(t.desc || ''), t.type === 'inc' ? t.amount : -t.amount, t.orig ? t.orig.amount : t.amount, tr(t.orig ? t.orig.cur : S.base)].join(',')).join('\r\n');

/* On a phone the share sheet opens when the browser allows that file type, otherwise it is a download. */
export async function giveFile(name, type, text) {
  if (native) return native.saveFile(name, type, text);
  const f = new File([text], name, { type });
  if (matchMedia('(pointer:coarse)').matches && navigator.canShare && navigator.canShare({ files: [f] })) {
    try { await navigator.share({ files: [f] }); return true; } catch (e) { if (e.name === 'AbortError') return false; }
  }
  const a = document.createElement('a'); a.href = URL.createObjectURL(f); a.download = name; document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 6e4); return true;
}
export const backupName = () => `purselight-backup-${today()}.json`;
