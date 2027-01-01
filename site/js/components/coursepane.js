// One course across the years, opened from the long-term list: when it ran, with whom, at what size. On a computer a panel beside the list, on a phone a sheet.
import { h, dialog, mountIn } from '../lib/dom.js';
import { units, workWords } from '../lib/format.js';
import { curve } from '../lib/honors.js';
import { loadSizes, sizesLoaded, sizeOf, lastSize } from '../lib/sizes.js';
import { historyGrid } from './history.js';
import { planButton, planWords } from './addplan.js';

const most = (l) => { const n = new Map(); for (const x of l) n.set(x, (n.get(x) ?? 0) + 1); return [...n].sort((a, b) => b[1] - a[1])[0]?.[0]; }; // of equals the first, so lists go newest first
/** What the course usually is, in one line: "Usually 4 units, exam, likely 40% Honors cap". */
export function usualLine(g, D) {
  const l = [...g.off].reverse(), o = l[0], work = most(l.map(workWords)), cap = curve(o, { size: o.t < D.next ? sizeOf(o, D) : null, last: lastSize(o, D) }).short, often = l.length > 1;
  const u = most(l.filter((x) => x.u != null).map(units)), text = [u?.replace('–', ' to '), work === 'None' ? 'no exam or paper' : work, often ? cap.replace(/^Usually /, '') : cap].filter(Boolean).map((x) => x[0].toLowerCase() + x.slice(1)).join(', ');
  return often ? 'Usually ' + text : text[0].toUpperCase() + text.slice(1);
}

// A double click: its second half lands on whatever stands there once the pane has opened, be it a button. It does nothing, and selects no text.
let opened = -1e4; const second = (e) => { if (e.detail > 1 && performance.now() - opened < 600) { e.preventDefault(); e.stopImmediatePropagation(); } };
for (const k of ['mousedown', 'click', 'dblclick']) globalThis.addEventListener?.(k, second, true);

export function openCourse(g, ctx) {
  const row = () => document.querySelector(`.crow[data-gid="${CSS.escape(g.id)}"]`), top = () => row()?.getBoundingClientRect().top, y = top();
  const { D, store } = ctx, body = h('div.offer-full.course-pane'); opened = performance.now();
  const grid = h('div'), line = h('p'), says = h('p.course-planned'), btn = planButton(g, ctx, '.offer-main', 'Change my plan');
  const draw = () => { mountIn(grid, historyGrid(g, D)); line.textContent = usualLine(g, D) + '.'; };
  const paint = () => { btn.refresh(); btn.classList.toggle('primary', !planWords(g.id, ctx)); says.textContent = planWords(g.id, ctx); };
  body.append(grid, line, h('div.offer-foot', says, btn, h('a.btn.link', { href: '#/course/' + encodeURIComponent(g.id) }, 'Full record and description')));
  draw(); paint(); const close = dialog(g.title, body, { side: true, key: 'course ' + g.id }), d = body.closest('dialog'); if (!d) return close; // it was open already
  // The list gets narrower and wide again, and its rows change height. Who did not scroll meanwhile finds the row exactly where it was.
  let rest, seen; const look = () => { if (d.open) seen = scrollY; }; setTimeout(() => { if (!d.isConnected) return; rest = seen = scrollY; addEventListener('scroll', look, { passive: true }); }, 100); const back = () => { const now = top(); if (now != null && Math.abs(now - y) < 200) scrollBy(0, now - y); };
  const off = store.subscribe((_, what) => { if (what !== 'note') paint(); }); addEventListener('sizes-changed', draw); if (!sizesLoaded()) loadSizes();
  d.addEventListener('close', () => { off(); removeEventListener('scroll', look); removeEventListener('sizes-changed', draw); if (y != null && seen != null && Math.abs(seen - rest) < 2) requestAnimationFrame(() => { back(); requestAnimationFrame(back); }); }); return close;
}
