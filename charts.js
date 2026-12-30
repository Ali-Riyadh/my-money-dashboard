// Reusable chart pieces. Tap or slide over a chart to read a value.
import { esc, fmt, short } from './util.js';
let n = 0;
/* groups: [{label, text, bars: [{v, cls}]}]. Negative values hang below the zero line. */
export function columns({ groups, height = 120, ref = 0, note = '', labels = true, act, width = 1 }) {
  const all = groups.flatMap(g => g.bars.map(b => b.v)), max = Math.max(0, ref, ...all), min = Math.min(0, ...all), span = max - min || 1, zero = -min / span * 100, id = 'c' + ++n;
  const bars = g => g.bars.map((b, i) => {
    if (!b.v) return '';
    const w = width * 100 / g.bars.length, h = Math.max(1.5, Math.abs(b.v) / span * 100), pad = (100 - width * 100) / 2;
    return `<i class="${b.cls || ''} ${b.v < 0 ? 'neg' : ''}" style="left:${pad + w * i}%;width:calc(${w}% - ${g.bars.length > 1 ? 1 : 0}px);height:${h}%;${b.v < 0 ? `top:${100 - zero}%` : `bottom:${zero}%`}"></i>`;
  }).join('');
  return `<div class="read" id="${id}r" aria-live="polite">${note}</div>
  <div class="chart" style="--h:${height}px" data-read="${id}r" ${act ? `data-pick="${act}"` : ''}>${groups.map(g => `<div class="g" data-t="${esc(g.text)}" ${g.v ? `data-v="${g.v}"` : ''}>${bars(g)}</div>`).join('')}<div class="zero" style="bottom:${zero}%"></div>${ref ? `<div class="ref" style="bottom:${zero + ref / span * 100}%"></div>` : ''}</div>
  ${labels ? `<div class="lab-row" aria-hidden="true">${groups.map(g => `<span>${g.label}</span>`).join('')}</div>` : ''}`;
}
export const legend = `<div class="legend"><span><i class="b2"></i>Income</span><span><i></i>Spending</span></div>`;
export const shareRows = (rows, act) => { const mx = Math.max(1, ...rows.map(r => r.v)); return rows.map(r => `<button class="row" data-act="${act}" data-v="${r.id}"><div class="g"><div class="split"><span dir="auto">${esc(r.name)}</span><b class="num">${fmt(r.v)}</b></div><div class="track"><i style="width:${r.v / mx * 100}%"></i></div>${r.sub ? `<div class="small ${r.bad ? 'bad' : 'muted'}">${r.sub}</div>` : ''}</div></button>`).join(''); };
export const table = (head, rows) => `<div class="scroll"><table><tr>${head.map(h => `<th scope="col">${h}</th>`).join('')}</tr>${rows.map(r => `<tr>${r.map((c, i) => i ? `<td>${c}</td>` : `<th scope="row">${c}</th>`).join('')}</tr>`).join('')}</table></div>`;
export const asTable = (head, rows) => `<details><summary>Show as a table</summary>${table(head, rows)}</details>`;
export function probe(e) {
  const c = e.target.closest && e.target.closest('.chart'); if (!c) return null;
  const g = [...c.querySelectorAll('.g')], r = c.getBoundingClientRect(), hit = g[Math.max(0, Math.min(g.length - 1, Math.floor((e.clientX - r.left) / r.width * g.length)))];
  c.classList.add('sel'); g.forEach(x => x.classList.toggle('on', x === hit)); document.getElementById(c.dataset.read).textContent = hit.dataset.t; return { chart: c, hit };
}

/* ---- category look: one fixed colour and icon each, the same on every screen ---- */
const SLOT = { car: 1, eat: 2, food: 3, home: 4, family: 5, shop: 6, net: 7, health: 8 };
const ICON = { food: 'M4 9h16l-1.5 11h-13zM8 9l3-5M16 9l-3-5', eat: 'M7 3v7a2 2 0 004 0V3M9 12v9M16 3c-2 2-2 6 0 9v9', car: 'M4 16v-4l2-5h12l2 5v4zM5 16v3M19 16v3M7.5 13H8M16 13h.500', home: 'M4 11l8-7 8 7v9H4zM10 20v-5h4v5', net: 'M3 9c5-5 13-5 18 0M6 13c3.5-3.5 8.5-3.5 12 0M9.5 16.5c1.5-1.5 3.5-1.5 5 0M12 20h.01', health: 'M9 4h6v5h5v6h-5v5H9v-5H4V9h5z', family: 'M8 11a3 3 0 100-6 3 3 0 000 6zM16 11a2.5 2.5 0 100-5M3 19c0-3 2-5 5-5s5 2 5 5M15.5 14c2.8 0 4.5 2 4.5 5', shop: 'M5 8h14l1 12H4zM9 8V6a3 3 0 016 0v2', other: 'M6 12h.01M12 12h.01M18 12h.01', inc: 'M12 4v14M6 12l6 6 6-6', own: 'M4 4h8l8 8-8 8-8-8zM8.5 8.5h.01' };
export function slotOf(cats, id) {
  if (SLOT[id]) return SLOT[id]; if (id === 'other') return 0;
  const used = new Set(cats.map(c => SLOT[c.id])), free = [1, 2, 3, 4, 5, 6, 7, 8].filter(n => !used.has(n)), i = cats.filter(c => !SLOT[c.id] && c.id !== 'other').findIndex(c => c.id === id);
  return free[i] || 0; // no colour left: neutral grey, always with its name beside it
}
export const badge = (cats, id) => `<span class="badge" style="--b:var(--s${id === 'inc' ? 'inc' : slotOf(cats, id)})"><svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${ICON[id] || ICON.own}"/></svg></span>`;

/* Ring with the total in the middle. Tap a part, or its row below, to read it. rows: [{id, name, v, share, sub, bad}] */
export function donut(cats, rows, act, label = 'Spent') {
  const total = rows.reduce((a, r) => a + r.v, 0), parts = rows.filter(r => r.v > 0).map(r => ({ ...r, s: slotOf(cats, r.id) })).sort((a, b) => (a.s || 9) - (b.s || 9)); let at = 0;
  const gap = parts.length > 1 ? .9 : 0;
  return `<div class="donut"><svg viewBox="0 0 120 120" role="img" aria-label="Share of spending by category. The list below has every amount.">${parts.map(p => { const w = p.v / total * 100, h = `<circle cx="60" cy="60" r="47" pathLength="100" style="stroke:var(--s${p.s})" stroke-dasharray="${Math.max(.5, w - gap)} 100" stroke-dashoffset="${-at}" data-seg="${p.id}" data-l="${esc(p.name)}" data-n="${fmt(p.v)}" data-p="${pct(p.share)}"/>`; at += w; return h; }).join('')}</svg><div class="mid"><span>${label}</span><b>${fmt(total)}</b><i></i></div></div>
  ${rows.map(r => `<button class="row" data-act="${act}" data-v="${r.id}">${badge(cats, r.id)}<div class="g"><div class="split"><span dir="auto">${esc(r.name)}</span><b class="num">${fmt(r.v)}</b></div><div class="small split"><span class="${r.bad ? 'bad' : 'muted'}">${r.sub || ''}</span><span class="muted">${pct(r.share)}</span></div></div></button>`).join('')}`;
}
export const pct = s => s > 0 && s < 1 ? 'Under 1%' : `${Math.round(s)}%`;
export function pickSegment(e) {
  const c = e.target.closest && e.target.closest('[data-seg]'); if (!c) return;
  const box = c.closest('.donut'), mid = box.querySelector('.mid'); box.querySelectorAll('[data-seg]').forEach(x => x.classList.toggle('off', x !== c));
  mid.innerHTML = `<span>${esc(c.dataset.l)}</span><b>${esc(c.dataset.n)}</b><i>${c.dataset.p}</i>`;
}

/* Line with a soft fill. points: [{v, label, text}] */
export function line({ points, height = 130, note = '' }) {
  const v = points.map(p => p.v), max = Math.max(...v), min = Math.min(...v), pad = (max - min) * .12 || Math.abs(max) * .1 || 1, top = max + pad, low = min - pad, y = x => (top - x) / (top - low) * 100, N = points.length, x = i => (i + .5) / N * 100, id = 'c' + ++n;
  const path = points.map((p, i) => `${i ? 'L' : 'M'}${x(i).toFixed(2)} ${y(p.v).toFixed(2)}`).join('');
  return `<div class="read" id="${id}r" aria-live="polite">${note}</div><div class="chart linec" style="--h:${height}px" data-read="${id}r"><svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true"><path class="fill" d="${path}L${x(N - 1).toFixed(2)} 100L${x(0).toFixed(2)} 100Z"/><path class="ln" d="${path}"/></svg>${points.map(p => `<div class="g" data-t="${esc(p.text)}"><u style="top:${y(p.v)}%"></u></div>`).join('')}<span class="hi" style="top:${y(max)}%">${fmt(max)}</span>${max === min ? '' : `<span class="lo" style="top:${y(min)}%">${fmt(min)}</span>`}</div>
  <div class="lab-row" aria-hidden="true">${points.map(p => `<span>${p.label}</span>`).join('')}</div>`;
}

/* Month as a calendar: darker means more spent. Tap a day to see its entries. days: [{d, v}] */
export function calendar(days, name) {
  const first = new Date(days[0].d + 'T12:00').getDay(), max = Math.max(1, ...days.map(x => x.v));
  return `<div class="cal"><div class="cal-h" aria-hidden="true">${['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].map(d => `<span>${d}</span>`).join('')}</div><div class="cal-b">${'<span></span>'.repeat(first)}${days.map(x => `<button data-act="day" data-v="${x.d}" ${x.v ? `style="--a:${Math.round(12 + 40 * x.v / max)}%"` : ''} class="${x.now ? 'now' : ''}" aria-label="${name(x.d)}, ${fmt(x.v)}"><b>${+x.d.slice(8)}</b><i>${x.v ? short(x.v) : ''}</i></button>`).join('')}</div></div>`;
}
