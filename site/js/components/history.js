// The record of a course at a glance: one row for each school year since our records begin, Fall on the left and Spring on the right.
// A semester shows who taught it and how many enrolled, or says that it was not offered. The same view stands on the course page and in the sheet of My plan.
import { h } from '../lib/dom.js';
import { termLabel, seasonOf } from '../lib/format.js';
import { sizeOf, sizesLoaded } from '../lib/sizes.js';

/** [{year: '2023–24', fall: cell, spring: cell}], oldest first. cell: null when our records do not reach it, else {t, next, off: [offering]}; off is empty when it was not offered. */
export function historyOf(g, D) {
  const rows = new Map();
  for (const { code: t } of D.terms) {
    if (t > D.next) continue; const s = seasonOf(t); if (s !== 'fall' && s !== 'spring') continue;
    const y = +t.slice(0, 4) - (s === 'spring' ? 1 : 0), r = rows.get(y) ?? { year: `${y}–${String(y + 1).slice(2)}`, fall: null, spring: null };
    r[s] = { t, next: t === D.next, off: g.off.filter((o) => o.t === t) }; rows.set(y, r);
  }
  return [...rows].sort((a, b) => a[0] - b[0]).map(([, r]) => r);
}
function cell(c, D) {
  if (!c) return h('td');
  if (!c.off.length) return h('td.hist-none', c.next ? 'Not listed' : 'Not offered');
  return h('td', { class: c.next ? 'is-next' : '' }, c.off.map((o) => { const n = sizeOf(o, D)?.n; return h('div.hist-class', h('span.hist-who', o.prof.join(', ') || 'Professor not posted'), h('span.hist-n', c.next ? `Listed, ${o.cap ?? '?'} seats` : n ? [h('b', n), ' enrolled'] : sizesLoaded() ? 'Enrollment not known' : '')); }));
}
/** The table. Newest year first, because that is what comes closest to the next one. */
export function historyGrid(g, D) {
  return h('table.hist', h('thead', h('tr', h('th', { scope: 'col' }, h('span.sr-only', 'School year')), h('th', { scope: 'col' }, 'Fall'), h('th', { scope: 'col' }, 'Spring'))),
    h('tbody', historyOf(g, D).reverse().map((r) => h('tr', h('th', { scope: 'row' }, r.year), cell(r.fall, D), cell(r.spring, D)))));
}
