// Small shared helpers: escaping, numbers, dates. No app state except the privacy switch.
import { ar, MONTHS, DAYS, COUNT } from './i18n.js';
export const $ = id => document.getElementById(id);
export const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

let hidden = false, unit = 'IQD';
export const setHidden = v => { hidden = !!v; };
export const setUnit = c => { unit = c; };
export const unitName = () => unit;
export const roundU = (n, u = unit) => u === 'USD' ? Math.round(n * 100) / 100 : Math.round(n);
export const plain = (n, u = unit) => (n = Number(n) || 0, u === 'USD' ? n.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) : Math.round(n).toLocaleString('en-US')).replace(/^-(0|0\.00)$/, '$1');
export const fmt = (n, u = unit) => hidden ? '•••••' : u === 'USD' ? plain(n, u).replace(/^(-?)/, '$1$') : plain(n, u);
export const withCur = (n, u = unit) => fmt(n, u) + (u === 'IQD' ? ar ? ' د.ع' : ' IQD' : '');
export const short = n => {
  if (hidden) return '•••';
  const a = Math.abs(n), s = (n < 0 ? '−' : '') + (unit === 'USD' ? '$' : '');
  if (a >= 999500) return s + +(a / 1e6).toFixed(a >= 1e7 ? 0 : 1) + (ar ? ' م' : 'M');
  return s + (a >= 1e3 ? Math.round(a / 1e3) + (ar ? ' ألف' : 'K') : Math.round(a));
};
// Arabic-Indic and Persian digits to 0-9
export const latin = s => String(s).replace(/[٠-٩]/g, c => c.charCodeAt(0) - 1632).replace(/[۰-۹]/g, c => c.charCodeAt(0) - 1776);
export const MAX_AMOUNT = 999999999999;
const digits = (s, u) => { s = latin(s).replace(/٫/g, '.').replace(u === 'USD' ? /[^\d.]/g : /\D/g, ''); if (u !== 'USD') return s; const [a, ...b] = s.split('.'); return b.length ? a + '.' + b.join('').slice(0, 2) : a; };
export const num = (s, u = 'IQD') => Math.min(MAX_AMOUNT, +digits(s, u) || 0);
/* Adds thousands separators while typing, and keeps a decimal point for dollars */
export const typing = (s, u) => { const d = digits(s, u); if (u !== 'USD') return +d ? plain(num(d), 'IQD') : ''; const [a, b] = d.split('.'); return !d ? '' : (+a || 0).toLocaleString('en-US') + (b === undefined ? '' : '.' + b); };
export const val = id => { const e = $(id); return num(e.value, e.dataset.u); };
export const sum = (a, f = t => t.amount) => a.reduce((x, t) => x + f(t), 0);

export const pad = n => String(n).padStart(2, '0');
export const iso = d => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
export const today = () => iso(new Date());
export const curM = () => today().slice(0, 7);
export const parts = s => s.split('-').map(Number);
export const shift = (ym, d) => { const [y, m] = parts(ym); return iso(new Date(y, m - 1 + d, 1)).slice(0, 7); };
export const dimOf = ym => { const [y, m] = parts(ym); return new Date(y, m, 0).getDate(); };
export const isMonth = s => typeof s === 'string' && /^\d{4}-(0[1-9]|1[0-2])$/.test(s);
export const isDate = s => typeof s === 'string' && /^\d{4}-\d\d-\d\d$/.test(s) && isMonth(s.slice(0, 7)) && +s.slice(8) >= 1 && +s.slice(8) <= dimOf(s.slice(0, 7));
export const daysBetween = (a, b) => Math.round((Date.UTC(...ymd(b)) - Date.UTC(...ymd(a))) / 864e5);
const ymd = s => { const [y, m, d] = parts(s); return [y, m - 1, d]; };
export const mName = (ym, o = { month: 'long', year: 'numeric' }) => { const [y, m] = parts(ym); return ar ? MONTHS[m - 1] + (o.year ? ' ' + y : '') : new Date(y, m - 1, 1).toLocaleString('en-US', o); };
export const mShort = ym => mName(ym, { month: 'short' });
// Under charts there is only room for the month's number in Arabic
export const mTick = (ym, one) => ar ? String(+ym.slice(5)) : one ? mShort(ym)[0] : mShort(ym);
export const mLong = ym => mName(ym, { month: 'long' });
export const dName = d => {
  const t = today();
  if (d === t) return ar ? 'اليوم' : 'Today';
  if (daysBetween(d, t) === 1) return ar ? 'أمس' : 'Yesterday';
  if (ar) return `${DAYS[new Date(...ymd(d)).getDay()]}، ${+d.slice(8)} ${mName(d.slice(0, 7), { year: d.slice(0, 4) !== t.slice(0, 4) })}`;
  return new Date(...ymd(d)).toLocaleString('en-GB', { weekday: 'short', day: 'numeric', month: 'short', ...(d.slice(0, 4) !== t.slice(0, 4) && { year: 'numeric' }) });
};
export const when = ms => ar ? (d => `${d.getDate()} ${MONTHS[d.getMonth()]}، ${pad(d.getHours())}:${pad(d.getMinutes())}`)(new Date(ms)) : new Date(ms).toLocaleString('en-GB', { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' });
export const ord = n => ar ? String(n) : n + (n > 10 && n < 14 ? 'th' : ['th', 'st', 'nd', 'rd'][n % 10] || 'th');
export const plural = (n, one, many = one + 's') => ar && COUNT[one] ? COUNT[one](n) : `${n.toLocaleString('en-US')} ${n === 1 ? one : many}`;

let lastId = 0;
export const uid = () => lastId = Math.max(Date.now(), lastId + 1);
