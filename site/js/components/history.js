// The record of a course at a glance, and the choice that hangs on it: one row for each school year since our records begin, Fall on the left and Spring on the right.
// A semester shows who taught it and how many enrolled, or says that it was not offered. The same view stands on the course page and in the sheet of My plan,
// where the years ahead follow the past ones, so that one reads down a column and presses at its foot.
import { h } from '../lib/dom.js';
import { lastName, seasonOf } from '../lib/format.js';
import { sizeOf, sizesLoaded } from '../lib/sizes.js';
import { recordOf } from '../lib/regular.js';

/** The school year a fall or spring belongs to, by the year it starts in, and as text: 2027 and "2027–28". */
export const schoolYear = (t) => +t.slice(0, 4) - (seasonOf(t) === 'spring' ? 1 : 0);
export const yearText = (y) => `${y}–${String(y + 1).slice(2)}`;
/** [{year: '2023–24', fall: cell, spring: cell}], oldest first. cell: null when our records do not reach it, else {t, next, off: [offering]}; off is empty when it was not offered. */
export function historyOf(g, D) {
  const rows = new Map();
  for (const { code: t } of D.terms) {
    if (t > D.next) continue; const s = seasonOf(t); if (s !== 'fall' && s !== 'spring') continue;
    const y = schoolYear(t), r = rows.get(y) ?? { year: yearText(y), fall: null, spring: null };
    r[s] = { t, next: t === D.next, off: recordOf(g, D).filter((o) => o.t === t) }; rows.set(y, r);
  }
  return [...rows].sort((a, b) => a[0] - b[0]).map(([, r]) => r);
}
const FULL = 150; // the longest bar: the largest class on record has 144. One scale for every course, so a small class looks small everywhere
function people(o, hope) { // one or two in full, a clinic's team by last name
  const l = o.prof, say = (n) => (l.length > 2 ? lastName(n) : n); if (!l.length) return 'Professor not posted';
  return l.flatMap((n, i) => [i > 0 && (i === l.length - 1 ? ' and ' : ', '), hope ? h('button.hg-name', { type: 'button', 'aria-pressed': String(hope.name === n), 'aria-label': n, 'data-k': `hope ${o.id} ${n}`, onClick: () => hope.pick(hope.name === n ? '' : n) }, h('span', say(n))) : say(n)]);
}
function cell(c, g, { on, crn, hope, mark }) {
  if (!c) return h('td');
  const mine = on === c.t && h('span.hg-mine', mark), one = mine && c.off.some((o) => o.crn === crn), cls = mine ? 'is-on' : '';
  if (!c.off.length) return h('td.hg-none', { class: cls }, c.next ? 'Not listed' : 'Not offered', mine);
  const many = c.off.length > 3, titles = !many && new Set(c.off.map((o) => o.title)).size > 1; // many: the sections of a first-year course, a line for each. titles: two classes of a term that are not the same
  return h('td' + (many ? '.hg-many' : ''), { class: cls }, c.off.map((o) => {
    const n = sizeOf(o)?.n;
    return h('div.hg-class', h('span.hg-who', people(o, hope)), o.g !== g.id ? h('span.hg-n', 'Before the split') : titles && o.title !== g.title && h('span.hg-n', o.title), c.next ? h('span.hg-n', o.cap ? `Listed, ${o.cap} seats` : 'Listed')
      : n != null ? [h('span.hg-n', h('b', n), ' enrolled'), !many && h('span.hg-bar', { 'aria-hidden': 'true' }, h('i', { style: `width:${Math.min(100, (n / FULL) * 100)}%` }))] : sizesLoaded() && h('span.hg-n', 'Enrollment not known'), one && o.crn === crn && mine);
  }), !one && mine);
}
/** The table, oldest year first, so that time runs down the page and into the years ahead.
 *  on, crn, mark: a term to point out, the class in it when one is chosen, and the words for it. hope: {name, pick(name)}, to choose a professor by name. after: what follows the past years, a tbody. */
export function historyGrid(g, D, { on, crn, mark, hope, after } = {}) {
  return h('table.hg', h('caption.sr-only', `When ${g.title} was offered, by whom, and how many enrolled`),
    h('thead', h('tr', h('th', { scope: 'col' }, h('span.sr-only', 'School year')), h('th', { scope: 'col' }, 'Fall'), h('th', { scope: 'col' }, 'Spring'))),
    h('tbody', historyOf(g, D).map((r) => h('tr', h('th', { scope: 'row' }, r.year), cell(r.fall, g, { on, crn, hope, mark }), cell(r.spring, g, { on, crn, hope, mark })))), after);
}
