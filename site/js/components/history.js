// The record of a course at a glance, and the choice that hangs on it: one row for each school year since our records begin, Fall on the left and Spring on the right.
// A semester shows who taught it and how many enrolled, or says that it was not offered. The same view stands on the course page, in the list's pane and in the sheet of My plan.
import { h, icon } from '../lib/dom.js';
import { shortName, seasonOf } from '../lib/format.js';
import { sizeOf, sizesEnd, sizesLoaded, sizesOld, smallGroup } from '../lib/sizes.js';
import { counted, noneSince, notIn, record, recordOf, SIDES, windowOf, word } from '../lib/record.js';
import { MISSING, missingIn } from '../lib/dates.js';
import { halfOf } from '../lib/planops.js';

/** The school year a fall or spring belongs to, by the year it starts in, and as text: 2027 and "2027–28". */
export const schoolYear = (t) => +t.slice(0, 4) - (seasonOf(t) === 'spring' ? 1 : 0);
export const yearText = (y) => `${y}–${String(y + 1).slice(2)}`;
/** [{year: '2023–24', fall: cell, spring: cell}], oldest first. cell: null when our records do not reach it, else {t, next, off: [offering]}; off is empty when it was not offered. */
export function historyOf(g, D) {
  const rows = new Map();
  for (const { code: t } of D.terms) {
    if (t > D.next) continue; const s = seasonOf(t); if (s !== 'fall' && s !== 'spring') continue;
    const y = schoolYear(t), r = rows.get(y) ?? { year: yearText(y), fall: null, spring: null };
    r[s] = { t, next: t === D.next, open: t === D.next && missingIn(t) !== 'never', off: recordOf(g, D).filter((o) => o.t === t) }; rows.set(y, r);
  }
  return [...rows].sort((a, b) => a[0] - b[0]).map(([, r]) => r);
}
const people = (o, hope) => { // one or two in full, a clinic's team by last name
  const l = o.prof; if (!l.length) return 'Professor not posted';
  return l.flatMap((n, i) => [i > 0 && (i === l.length - 1 ? ' and ' : ', '), h(n === hope ? 'mark' : 'span', l.length > 2 ? shortName(n) : n)]);
};
const unsized = (t) => sizesLoaded() && !(sizesOld() && t > sizesEnd()); // after the last term we have sizes for, one note says it for all (sizesNote)
const unfolded = new Set(); // the long lists of sections that are open, since the table is drawn again when enrollment arrives
function cell(c, g, { on, crn, hope, mark, whole }) { // whole: the clinic stands here with both halves, so it was never split
  if (!c) return h('td');
  const mine = on === c.t && h('span.hg-mine', mark), one = mine && c.off.some((o) => o.crn === crn), cls = mine ? 'is-on' : '';
  if (!c.off.length) return h('td.hg-none', { class: cls }, MISSING[missingIn(c.t)], mine);
  const many = c.off.length > 3, titles = !many && new Set(c.off.map((o) => o.title)).size > 1; // many: the sections of a first-year course, which open on demand. titles: two classes of a term that are not the same
  const line = (o, k) => {
    const n = sizeOf(o)?.n;
    return h('div.hg-class', { 'data-id': o.id }, h('span.hg-who', people(o, hope)), o.g !== g.id && !whole ? h('span.hg-n', 'Before it was split') : titles && o.title !== g.title && h('span.hg-n', o.title), c.next ? h('span.hg-n', o.cap ? `${o.cap} seats` : 'Listed')
      : n != null ? h('span.hg-n', h('b', n), ' enrolled', smallGroup(o) && ', small group') : unsized(o.t) && h('span.hg-n', 'Size not recorded'), k !== 'in' && one && o.crn === crn && mine);
  };
  if (!many) return h('td', { class: cls }, c.off.map(line), !one && mine);
  const ns = c.off.map((o) => sizeOf(o)?.n).filter((n) => n != null), lo = Math.min(...ns), hi = Math.max(...ns), key = g.id + c.t;
  return h('td.hg-many', { class: cls }, c.off.filter((o) => (one && o.crn === crn) || (hope && o.prof.includes(hope))).map(line), // the one that matters to the student stays in sight
    h('details', { open: unfolded.has(key), onToggle: (e) => { e.currentTarget.open ? unfolded.add(key) : unfolded.delete(key); } },
      h('summary', { 'data-k': 'names ' + c.t }, h('span.hg-who', `${c.off.length} sections`, icon('down')), h('span.hg-n', c.next ? 'Listed' : ns.length ? [h('b', lo === hi ? lo : `${lo} to ${hi}`), ' enrolled'] : unsized(c.t) && 'Size not recorded')), c.off.map((o) => line(o, 'in'))), !one && mine);
}
/** Its rows, as {rows, at(row, i, season)}, latest year first. A semester in which it never ran says so once for the whole column, below a term whose list is still open. */
function historyRows(g, D, { on, crn, mark, hope } = {}) {
  const rows = historyOf(g, D).reverse(), never = (s) => rows.length > 1 && rows.every((r) => r[s] && !r[s].off.length && r[s].t !== on), side = { fall: never('fall'), spring: never('spring') };
  return { rows, at: (r, i, s) => { const top = +!!rows[0][s]?.open, n = rows.length - top; return !side[s] || n < 2 || i < top ? cell(r[s], g, { on, crn, hope, mark, whole: halfOf(g.id, D) }) : i === top && h('td.hg-none', { rowspan: n }, `Did not run in the last ${n} ${s}s`); } };
}
/** On top of the table, in the same two columns, what it comes to: "Every fall", "Ran 4 of the last 4 falls". Nothing for a course whose parts go on under other names, or, over its table, under a season in which it never ran, whose column says so. alone: without the table under it. */
export function latelyRow(g, D, alone) {
  const x = record(g, D); return !D.groups?.some((y) => y.was === g.id) && h('tr.hg-lately', h('th', { scope: 'row' }, 'Lately'), SIDES.map((s) => { const r = x[s], all = counted(r), w = r.level === 'new' && !r.ran ? (r.of ? notIn(r) : noneSince(x, s, D)) : word(r); return h('td', alone || r.last || r.level === 'new' ? [h('b', w || all), w && all !== w && !(r.level === 'new' && !r.ran) && h('span.hg-n', all)] : ''); }));
}
// The school years that "Ran 2 of the last 4 springs" counts stand there, so that the count can be checked: four, or five while the coming fall has no spring yet. The ones before wait behind one button, which stays pressed for that course.
export const shownYears = (rows, D) => rows.findLastIndex((r) => SIDES.some((s) => r[s]?.t >= (windowOf(s, D)[0] ?? '9'))) + 1 || rows.length;
const rest = (i, g, D, rows) => (i >= shownYears(rows, D) && !unfolded.has('all ' + g.id) ? 'is-rest' : '');
const more = (rows, g, D) => rows.length > shownYears(rows, D) && !unfolded.has('all ' + g.id) && h('tbody.hg-more.no-print', h('tr', h('td', { colspan: 3 }, h('button.btn.link', { type: 'button', 'data-k': 'earlier', onClick: (e) => {
  unfolded.add('all ' + g.id); const t = e.currentTarget.closest('table'), first = t.querySelector('tr.is-rest th'); for (const r of t.querySelectorAll('tr.is-rest')) r.classList.remove('is-rest'); e.currentTarget.closest('tbody').remove(); if (first) { first.tabIndex = -1; first.focus({ preventScroll: true }); }
} }, 'Show earlier years'))));
const head = () => h('thead', h('tr', h('th', { scope: 'col' }, h('span.sr-only', 'School year')), h('th', { scope: 'col' }, 'Fall'), h('th', { scope: 'col' }, 'Spring')));
/** The table, latest year first like every list of past classes, because the newest say most about the next.
 *  on, crn, mark: a term to point out, the class in it when one is chosen, and the words for it. hope: the professor to point out. */
export function historyGrid(g, D, opt) {
  const { rows, at } = historyRows(g, D, opt);
  return h('table.hg', h('caption.sr-only', `When ${g.title} was offered, by whom, and how many enrolled`), head(),
    h('tbody', latelyRow(g, D), rows.map((r, i) => h('tr', { class: rest(i, g, D, rows) }, h('th', { scope: 'row' }, r.year), at(r, i, 'fall'), at(r, i, 'spring')))), more(rows, g, D));
}
/** The same record under the choice that hangs on it, in one table, so that Fall and Spring stay in line. Each part has a title and room of its own. parts: [title, ...rows], what is ahead; the record follows. */
export function historyWith(g, D, { parts, hope }) {
  const title = (t) => h('tr', h('th.hg-title', { colspan: 3, scope: 'rowgroup' }, h('h3', t))), sides = () => h('tr.hg-sides', { 'aria-hidden': 'true' }, h('td'), h('td', 'Fall'), h('td', 'Spring'));
  const { rows, at } = historyRows(g, D, { hope });
  return h('table.hg.hg-pick', h('caption.sr-only', `When to take ${g.title}, and when it was offered, by whom, and how many enrolled`), h('colgroup', h('col'), h('col'), h('col')), h('thead.sr-only', head().children[0]),
    parts.filter(Boolean).map(([t, ...l], i) => h('tbody.hg-ahead', title(t), !i && sides(), l)), h('tbody.hg-past', title('Past classes'), sides(), rows.map((r, i) => h('tr', { class: rest(i, g, D, rows) }, h('th', { scope: 'row' }, r.year), at(r, i, 'fall'), at(r, i, 'spring')))), more(rows, g, D));
}
