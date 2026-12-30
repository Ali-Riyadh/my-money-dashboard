// Reusable chart pieces. Tap or slide over a chart to read a value.
import { esc, fmt } from './util.js';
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
