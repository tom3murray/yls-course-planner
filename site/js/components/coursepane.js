// One course across the years, opened from the long-term list: when it ran, with whom, at what size. On a computer a panel beside the list, on a phone a sheet.
import { h, dialog, mountIn, toast, clearToast } from '../lib/dom.js';
import { termLabel, units, workWords } from '../lib/format.js';
import { curve } from '../lib/honors.js';
import { loadSizes, sizesLoaded, sizeOf, lastSize } from '../lib/sizes.js';
import { historyGrid } from './history.js';
import { openPlan, planned, planWords } from './addplan.js';
import * as P from '../lib/planops.js';

const NAMES = { ...P.SEASON, either: 'Fall or spring' };
const most = (l) => { const n = new Map(); for (const x of l) n.set(x, (n.get(x) ?? 0) + 1); return [...n].sort((a, b) => b[1] - a[1])[0]?.[0]; }; // of equals the first, so lists go newest first
/** What the course usually is, in one line: "Usually 4 units, exam, probably at most 40% get Honors". */
export function usualLine(g, D) {
  const l = [...g.off].reverse(), o = l[0], work = most(l.map(workWords)), cap = curve(o, { size: o.t < D.next ? sizeOf(o, D) : null, last: lastSize(o, D) }).plain, often = l.length > 1;
  const u = most(l.filter((x) => x.u != null).map(units)), text = [u?.replace('–', ' to '), work === 'None' ? 'no exam or paper' : work, often ? cap.replace(/^Usually /, '') : cap].filter(Boolean).map((x) => x[0].toLowerCase() + x.slice(1)).join(', ');
  return often ? 'Usually ' + text : text[0].toUpperCase() + text.slice(1);
}

// A double click: its second half lands on whatever stands there once the pane has opened, be it a button. It does nothing, and selects no text.
let opened = -1e4; const second = (e) => { if (e.detail > 1 && performance.now() - opened < 600) { e.preventDefault(); e.stopImmediatePropagation(); } };
for (const k of ['mousedown', 'click', 'dblclick']) globalThis.addEventListener?.(k, second, true);

let pane = null; // the one that stands beside the list: {id, show(g)}. On a phone the sheet covers the list, and there is none
/** Is it this course that stands beside the list? */
export const isBeside = (id) => pane?.id === id;
/** The list moved to another course by the keyboard: an open pane goes along. */
export const follow = (g) => { if (pane && pane.id !== g.id) pane.show(g); };
const rowOf = (id) => document.querySelector(`.crow[data-gid="${CSS.escape(id)}"]`);
const markRow = () => { for (const r of document.querySelectorAll('.crow[data-gid]')) markOpen(r, r.dataset.gid); };
export const markOpen = (row, id) => { const on = isBeside(id); row.classList.toggle('is-open', on); on ? row.setAttribute('aria-current', 'true') : row.removeAttribute('aria-current'); };

/** Where the course stands in the plan, and what one press can do about it. */
function footOf(g, ctx, full) {
  const { D, store } = ctx, el = h('div.offer-foot');
  const add = () => { opened = performance.now(); const undo = P.addToWant(g.id), at = planned(g.id, ctx); toast(`Added to ${P.ROOM}, ${NAMES[at.season]}.`, { label: 'Undo', onClick: undo }); el.querySelector(`[data-k="${at.season}"]`)?.focus(); };
  const put = (season) => { clearToast(); P.addToWant(g.id, season); }; // no message: the row of semesters shows it, and one more press takes it back
  const btn = (cls, text, onClick, props) => h('button.btn' + cls, { type: 'button', onClick, ...props }, text);
  el.paint = () => {
    const key = el.contains(document.activeElement) && document.activeElement.dataset.k, s = store.get(), { terms, room, season } = planned(g.id, ctx), was = P.whereInPlan(g.id), ahead = terms.find((t) => t > D.next);
    const prof = (room ? s.prefs.room?.find((e) => e.g === g.id) : s.plan[ahead]?.find((e) => e.g === g.id))?.prof, c = (room || ahead) && P.conflict(g.id, room ? season : ahead, prof, D);
    mountIn(el, room ? h('div.pane-when', h('span', `${P.ROOM} in`), h('div.seg', { role: 'group', 'aria-label': `Semester for ${g.title}` }, P.SEASONS.map((x) => h('button', { type: 'button', 'data-k': x, 'aria-pressed': String(x === season), onClick: () => x !== season && put(x) }, P.SEASON[x]))))
      : h('p.course-planned', terms.length ? `${planWords(g.id, ctx)}.` : was?.taken ? `Taken in ${termLabel(was.term)}.` : ''),
    c && h('p.pane-clash', `${c.short}.`),
    room || terms.length ? btn('', room ? 'Choose a year' : 'Change my plan', () => openPlan(g, ctx), { 'data-k': 'plan', 'aria-haspopup': 'dialog', 'aria-label': `${room ? 'Choose a year' : 'Change my plan'}: ${g.title}` }) : btn('.primary', 'Add to plan', add, { 'data-k': 'plan', 'aria-label': `Add to plan: ${g.title}` }), full);
    if (key) el.querySelector(`[data-k="${key}"]`)?.focus();
  };
  el.paint(); return el;
}

/** stay: the row was pressed with a pointer, so the focus stays in the list, where the arrow keys go on. ctx.step(±1): goes to the next row of the list. */
export function openCourse(g, ctx, stay) {
  opened = performance.now();
  if (pane) { if (pane.id !== g.id) pane.show(g); if (!stay) pane.focus(); return pane.close; }
  const { D, store } = ctx, body = h('div.offer-full.course-pane'), from = document.activeElement;
  let now = g, y, rest, seen, foot, grid, line; const top = () => rowOf(now.id)?.getBoundingClientRect().top;
  const draw = () => { mountIn(grid, historyGrid(now, D)); line.textContent = usualLine(now, D) + '.'; };
  const fill = () => { grid = h('div'); line = h('p'); foot = footOf(now, ctx, h('a.btn.link', { href: '#/course/' + encodeURIComponent(now.id) }, 'Full record and description')); mountIn(body, grid, line, foot); draw(); };
  y = top(); fill();
  const close = dialog(g.title, body, { side: true, key: 'course ' + g.id }), d = body.closest('dialog'); if (!d) return close; // it was open already
  if (d.matches('.side')) {
    pane = { id: g.id, close, focus: () => d.querySelector('.dialog-head button').focus(), show(x) { now = x; pane.id = x.id; d.querySelector('.dialog-head h2').textContent = x.title; d.setAttribute('aria-label', x.title); fill(); d.scrollTop = 0; markRow(); y = top(); rest = seen = scrollY; } };
    markRow(); if (stay) rowOf(g.id)?.focus({ preventScroll: true });
    d.addEventListener('keydown', (e) => { const by = { ArrowDown: 1, ArrowUp: -1 }[e.key]; if (!by || !ctx.step || e.ctrlKey || e.metaKey || e.altKey || e.shiftKey) return; e.preventDefault(); ctx.step(by, now.id); });
  }
  // The list gets narrower and wide again, and its rows change height. Who did not scroll meanwhile finds the row exactly where it was.
  const look = () => { if (d.open) seen = scrollY; }; setTimeout(() => { if (!d.isConnected) return; rest = seen = scrollY; addEventListener('scroll', look, { passive: true }); }, 100); const back = () => { const t = top(); if (t != null && Math.abs(t - y) < 200) scrollBy(0, t - y); };
  const off = store.subscribe((_, what) => { if (what !== 'note') foot.paint(); }); addEventListener('sizes-changed', draw); if (!sizesLoaded()) loadSizes();
  d.addEventListener('close', () => {
    const beside = !!pane; pane = null; markRow(); off(); removeEventListener('scroll', look); removeEventListener('sizes-changed', draw); if (y != null && seen != null && Math.abs(seen - rest) < 2) requestAnimationFrame(() => { back(); requestAnimationFrame(back); });
    const row = rowOf(now.id), at = document.activeElement; if (beside && row && !row.contains(at) && (at === document.body || at.closest('.crow'))) (row.contains(from) ? from : row).focus({ preventScroll: true }); // back to the row that was open last. The browser itself goes back to the first one
  });
  return close;
}
