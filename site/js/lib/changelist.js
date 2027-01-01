// How the What changed tab divides and words its list. Apart from lib/changes.js, which the first page loads too.
import { latestAt } from './changes.js';

/** Opens the list: counts everything as seen, and returns the time to compare with. Coming back within half an hour is the same visit, so what was new stays marked.
 *  `again` in the saved state: the page was open on an earlier occasion, hours ago. Until then no sentence says "since your last visit". */
export function visit(store, all, D, now = Date.now()) {
  const p = store.get().prefs.changes ?? {}, same = now - (p.on ?? 0) < 18e5, from = (same ? p.from : p.seen) ?? null, at = latestAt(all, D);
  store.update('changes seen', (s) => { s.prefs.changes = { ...p, seen: p.seen > at ? p.seen : at, from, on: now, again: !!p.again || (!!p.on && now - p.on > 144e5) }; });
  return from;
}
/** The groups of the list, what can upset a plan first. */
export const KINDS = [
  ['removed', 'Canceled'], ['added', 'New classes'], ['meets', 'Moved to another time'], ['prof', 'Professors'], ['work', 'Exams and papers'], ['units', 'Units'], ['enroll', 'How to enroll'], ['other', 'Other details'], ['desc', 'New descriptions'],
];
export const kindOf = (e) => (e.kind !== 'changed' ? e.kind : ['eval', 'exam'].includes(e.field) ? 'work' : ['meets', 'prof', 'units', 'enroll'].includes(e.field) ? e.field : 'other');
/** The word in front of an entry. */
export const tagOf = (e) => (e.field === 'term' ? 'Term' : e.kind === 'added' ? 'New class' : e.kind === 'removed' ? (e.field === 'canceled' ? 'Canceled' : 'Removed') : e.field === 'desc' ? 'Description' : e.field === 'room' ? 'Room' : kindOf(e) === 'other' ? 'Detail' : { work: 'Exam or paper', enroll: 'Enrollment' }[kindOf(e)] ?? KINDS.find(([k]) => k === kindOf(e))[1]);
export const courseHref = (e, D) => (e.g && D.group.has(e.g) ? '#/course/' + encodeURIComponent(e.g) : null);
/** The day of a change at the school, whatever the student's own clock says: "December 21", with the year once that is not plain. */
export const dayOf = (iso) => new Date(iso).toLocaleDateString('en-US', { timeZone: 'America/New_York', month: 'long', day: 'numeric', ...(Date.now() - Date.parse(iso) > 300 * 864e5 && { year: 'numeric' }) });
/** What did not happen: "No class was canceled or added since December 10." '' when all of it did. */
export function quiet(all) {
  const l = [['removed', 'canceled'], ['added', 'added'], ['meets', 'moved to another time']].flatMap(([k, w]) => (all.some((e) => kindOf(e) === k) ? [] : [w]));
  return l.length ? `No class was ${l.length > 1 ? `${l.slice(0, -1).join(', ')} or ` : ''}${l.at(-1)} since ${dayOf(all.at(-1).at)}.` : '';
}
