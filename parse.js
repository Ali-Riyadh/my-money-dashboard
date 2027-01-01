// Reads a sentence, or a bank's alert, and suggests entries. It only suggests: the check screen shows everything before saving.
// Works on the phone alone, in English and Arabic, with digits or number words.
import { latin, today, iso } from './util.js';
import { guessCategory } from './model.js';

const E = '(?![\\p{L}])', B = '(?<![\\p{L}])';
/* ---- number words, for text that was spoken ---- */
const WORDS = {};
const add = (n, s) => s.split(' ').forEach(w => WORDS[w] = n);
'zero one two three four five six seven eight nine ten eleven twelve thirteen fourteen fifteen sixteen seventeen eighteen nineteen'.split(' ').forEach((w, i) => WORDS[w] = i);
'twenty thirty forty fifty sixty seventy eighty ninety'.split(' ').forEach((w, i) => WORDS[w] = (i + 2) * 10);
add(1, 'واحد واحدة'); add(2, 'اثنين اثنان اثنتين ثنين'); add(3, 'ثلاثة ثلاث تلاثة تلاث'); add(4, 'اربعة اربع'); add(5, 'خمسة خمس'); add(6, 'ستة ست'); add(7, 'سبعة سبع'); add(8, 'ثمانية ثمان ثمن'); add(9, 'تسعة تسع'); add(10, 'عشرة عشر');
add(11, 'احدعش احدعشر'); add(12, 'اثنعش اثنعشر طنعش'); add(15, 'خمسطعش خمسعشر'); add(20, 'عشرين عشرون'); add(30, 'ثلاثين ثلاثون'); add(40, 'اربعين اربعون'); add(50, 'خمسين خمسون'); add(60, 'ستين ستون'); add(70, 'سبعين سبعون'); add(80, 'ثمانين ثمانون'); add(90, 'تسعين تسعون');
add(100, 'مية مئة مائة'); add(200, 'ميتين مئتين مائتين مئتان'); [[3, 'ثلاث'], [4, 'اربع'], [5, 'خمس'], [6, 'ست'], [7, 'سبع'], [8, 'ثمان'], [9, 'تسع']].forEach(([n, w]) => ['مية', 'مئة', 'مائة'].forEach(h => WORDS[w + h] = n * 100));
const HUNDRED = /^(hundred|مية|مئة|مائة)$/, THOUSAND = /^(thousand|الف|الاف|تالاف|تلاف)$/, TWO_K = /^(الفين|الفان)$/, MILLION = /^(million|مليون|ملايين)$/, HALF = /^(نص|نصف)$/;
const flat = w => w.toLowerCase().replace(/[أإآ]/g, 'ا').replace(/[\u064b-\u0652]/g, '');
const known = w => WORDS[w] !== undefined || [HUNDRED, THOUSAND, TWO_K, MILLION, HALF].some(r => r.test(w));
function wordsToDigits(s) {
  const parts = s.split(/(\s+|[،,.;؛])/), out = []; let run = [];
  const flush = () => {
    if (!run.length) return;
    let end = run.length; while (end && !run[end - 1].w) end--; // spaces after the last number word stay
    const ws = run.slice(0, end).filter(x => x.w).map(x => x.w);
    const digitsBefore = /\d\s*$/.test(out.join('').slice(-12)) && [HUNDRED, THOUSAND, TWO_K, MILLION, HALF].some(r => r.test(ws[0])); // "25 thousand" is read later, as one amount
    if (!digitsBefore && ws.some(w => THOUSAND.test(w) || TWO_K.test(w) || MILLION.test(w) || HUNDRED.test(w) || WORDS[w] >= 100)) {
      let total = 0, cur = 0, last = 0;
      for (const w of ws) {
        if (w === 'and' || w === 'و') continue;
        if (THOUSAND.test(w)) { total += (cur || 1) * 1000; cur = 0; last = 1000; } else if (TWO_K.test(w)) { total += 2000; last = 1000; }
        else if (MILLION.test(w)) { total = (total + (cur || 1)) * 1e6; cur = 0; last = 1e6; } else if (HALF.test(w)) total += last / 2;
        else if (HUNDRED.test(w) && cur) cur *= 100; else cur += WORDS[w] === undefined ? 100 : WORDS[w];
      }
      out.push(String(total + cur), ...run.slice(end).map(x => x.t));
    } else out.push(...run.map(x => x.t));
    run = [];
  };
  for (const t of parts) {
    if (!t) continue; const f = flat(t), joined = f[0] === 'و' && known(f.slice(1)) && run.length;
    if (/^\s+$/.test(t)) run.length ? run.push({ t }) : out.push(t);
    else if (known(f)) run.push({ t, w: f }); else if (!run.length && f[0] === 'و' && known(f.slice(1))) { out.push('و '); run.push({ t: t.slice(1), w: f.slice(1) }); } else if (joined) run.push({ t, w: f.slice(1) }); else if (run.length && (f === 'and' || f === 'و')) run.push({ t, w: f });
    else { // a connecting word at the end belongs to the text, not to the number
      const tail = []; while (run.length && (!run[run.length - 1].w || /^(and|و)$/.test(run[run.length - 1].w))) tail.unshift(run.pop()); flush(); out.push(...tail.map(x => x.t), t);
    }
  }
  flush(); return out.join('');
}

/* ---- amounts ---- */
const DOLLAR = `\\$|usd${E}|dollars?${E}|دولار(?:ات)?${E}`, DINAR = `iqd${E}|dinars?${E}|د\\.?\\s?ع\\.?${E}|دينار(?:ا|اً|ًا)?(?:\\s+عراقي[اً]*)?${E}`;
const K = `[أا]لف${E}|[آا]لاف${E}|تالاف${E}|تلاف${E}|k${E}|thousand${E}`, M = `مليون${E}|ملايين${E}|million${E}`;
const AMOUNT = new RegExp(`(${DOLLAR}|${DINAR})?\\s*(?<![\\d:/.])(\\d{1,3}(?:,\\d{3})+(?:\\.\\d+)?|\\d+(?:\\.\\d+)?)(?![\\d]|[:/]\\d)(?:\\s*(${K}|${M})(?:\\s*و\\s?(نصف?|\\d{3})${E})?)?(?:\\s*(${DOLLAR}|${DINAR}))?`, 'giu');
const isDollar = c => !!c && /\$|usd|dollar|دولار/i.test(c);
export const clean = s => latin(s).replace(/٬/g, ',').replace(/٫/g, '.').replace(/[\u200e\u200f\u2066-\u2069]/g, '');
/* All amounts in a text: [{at, len, amount, cur}]. cur is empty when the text does not say. */
export function amounts(s) {
  const out = [];
  for (const m of s.matchAll(AMOUNT)) {
    const c = m[1] || m[5] || '', usd = isDollar(c); let raw = m[2];
    if (!usd && !m[3] && /^\d{1,3}\.\d{3}$/.test(raw)) raw = raw.replace('.', ''); // 5.000 dinars means five thousand
    if (raw.replace(/\D/g, '').length > 11) continue; // a card or phone number, not money
    const mul = !m[3] ? 1 : new RegExp(`^(?:${M})$`, 'iu').test(m[3]) ? 1e6 : 1000; let v = +raw.replace(/,/g, '') * mul; if (m[4]) v += /^ن/.test(m[4]) ? mul / 2 : +m[4];
    const lead = m[0].length - m[0].trimStart().length; if (v > 0) out.push({ at: m.index + lead, len: m[0].length - lead, amount: usd ? Math.round(v * 100) / 100 : Math.round(v), cur: usd ? 'USD' : c ? 'IQD' : '', big: /,\d{3}/.test(raw) });
  }
  return out;
}

/* ---- a sentence with several expenses ---- */
const INCOME = new RegExp(`${B}(received|salary|income|earned|refund(?:ed)?|استلمت|وصلني|قبضت|راتب|الراتب|دخل)${E}`, 'iu');
const DAY = [[new RegExp(`${B}(yesterday|[أا]مس|البارحة)${E}`, 'giu'), 1], [new RegExp(`${B}(today|اليوم)${E}`, 'giu'), 0]];
const FILL = new RegExp(`^(?:i|spent|paid|bought|for|on|at|and|then|also|صرفت|دفعت|[اأ]نفقت|اشتريت|شريت|على|عن|ثم|و)${E}\\s*`, 'iu'), TAIL = new RegExp(`(?:\\s|^)(?:and|then|for|at|on|was|cost|ثم|بـ?|بسعر|بمبلغ|كلف|و|[-=:])\\s*$`, 'iu');
const W_WORD = /^و(?:قود|جب|رد|رق|لد|لاد|اي|اتس|زار|صل|ظيف|ديع|كال|سط|سائ|جه|يب|رش|شم|لاعة)/;
function tidy(s) {
  s = s.replace(/\s+/g, ' ').trim(); let p;
  do { p = s; s = s.replace(FILL, '').replace(TAIL, '').replace(/^[\s:=\-–.]+|[\s:=\-–.]+$/g, ''); if (/^و\p{L}{3,}/u.test(s) && !W_WORD.test(s)) s = s.slice(1); } while (s !== p);
  return s;
}
const dayBefore = n => { const d = new Date(); d.setDate(d.getDate() - n); return iso(d); };
/* The category this description had last time, otherwise a guess from its words */
export function category(S, note) {
  const k = note.trim().toLowerCase(); if (!k) return '';
  for (let i = S.tx.length - 1; i >= 0; i--) { const t = S.tx[i]; if (t.type === 'exp' && t.note && t.note.trim().toLowerCase() === k) return t.cat; }
  return guessCategory(note, S.cats) || '';
}
export function sentence(input, S, unit) {
  let s = wordsToDigits(clean(input)), date = today(); const found = amounts(s); let t = '', from = 0;
  found.forEach((a, i) => { t += s.slice(from, a.at) + ` \u0001${i}\u0001 `; from = a.at + a.len; }); t += s.slice(from);
  const items = [];
  for (const seg of t.split(/[\n;؛،,]+|\.(?=\s|$)/)) {
    let g = seg; for (const [re, n] of DAY) if (g.search(re) >= 0) { date = dayBefore(n); g = g.replace(re, ' '); }
    const p = g.split(/\u0001(\d+)\u0001/), n = (p.length - 1) / 2;
    if (!n) { const note = tidy(g); if (note) items.push({ note, date }); continue; }
    const first = !tidy(p[0]) && n > 0 && tidy(p[p.length - 1]); // "5,000 for breakfast and 6,000 for taxi"
    for (let i = 0; i < n; i++) items.push({ note: tidy(first ? p[2 * i + 2] : p[2 * i] + (n === 1 ? ' ' + p[2] : i === n - 1 ? ' ' + p[2 * n] : '')), a: found[+p[2 * i + 1]], date, said: g });
  }
  const out = []; // "breakfast, 5,000": a name and its amount split by a comma belong together
  for (const x of items) { const l = out[out.length - 1]; if (x.a && !x.note && l && !l.a) l.a = x.a; else out.push(x); }
  return out.map(x => {
    const inc = INCOME.test(x.note) || (x.said && INCOME.test(x.said) && items.length === 1), cur = x.a ? x.a.cur || unit : unit, amount = x.a ? x.a.amount : 0;
    return { note: x.note, amount, cur, date: x.date, cat: inc ? 'inc' : category(S, x.note), hint: cur === 'IQD' && amount && amount < 250 ? 'small' : '' };
  });
}

/* ---- one alert from a bank ---- */
const REST = /(balance|\bbal\b|available|avail|limit|الرصيد|رصيدك|رصيد|المتبقي|المتاح)[^\d]{0,24}$/i;
const IN = /credited|received|deposit|salary|refund|incoming|إيداع|ايداع|استلام|استلمت|واردة|راتب|استرداد|أضيف|اضيف/i, OUT = /paid|purchase|spent|debited|payment|withdraw|sent|charged|شراء|سحب|دفع|تسديد|خصم|صادرة|إرسال|ارسال|حوالة/i;
const CASH = /\batm\b|cash withdraw|withdrawal|سحب نقدي|صراف/i, NO = /declin|failed|reject|insufficient|مرفوض|فشل|رفض|لم تتم|غير كاف/i;
const PLACE = new RegExp(`(?:${B}(?:at|to|from|لدى|عند|في|[إا]لى|من)\\s+|@\\s*)([^,.;،\\n]{2,60})`, 'giu'), STOP = new RegExp(`\\s+(?:on|at|using|with|via|by|for|ref|card|your|بتاريخ|في|على|بواسطة|من|الرصيد|رصيدك|balance|avail\\w*|was|has|is|declin\\w*|failed|rejected|تم|لم)${E}.*$`, 'iu'), MINE = /^(your|you|my|the card|card|account|a\/c|acc|حساب|بطاق|رصيد|تاريخ|الحساب|البطاقة|\d)/i;
export function alertEntry(a, S) {
  const text = clean(`${a.title}\n${a.text}`), all = amounts(text).filter(x => !REST.test(text.slice(0, x.at))), hit = all.find(x => x.cur) || all.find(x => x.big);
  if (!hit) return null;
  let note = ''; PLACE.lastIndex = 0; for (let m; (m = PLACE.exec(text)); PLACE.lastIndex = m.index + 2) { const p = m[1].replace(STOP, '').trim(); if (p.length > 1 && !MINE.test(p) && !amounts(p).some(x => x.cur)) { note = p; break; } }
  const inc = IN.test(text) && !(OUT.test(text) && !/salary|راتب|واردة|incoming|received|credited|إيداع|ايداع/i.test(text)), hint = NO.test(text) ? 'declined' : CASH.test(text) ? 'cash' : '';
  return { id: a.id, note: note || a.app, amount: hit.amount, cur: hit.cur || 'IQD', date: iso(new Date(a.at)), at: a.at, cat: inc ? 'inc' : category(S, note), hint, src: `${a.app}: ${[a.title !== a.app && a.title, a.text].filter(Boolean).join('. ').replace(/\s+/g, ' ')}`.slice(0, 220) };
}
