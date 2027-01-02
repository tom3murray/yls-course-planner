// Where Yale shows the evaluations of one class. This site knows only which classes ran, so it can point to the right page and never says what is on it.
// The address is the one that Yale's own list uses for each class. Nothing here opens it: a student presses the link and signs in there.
import { yaleDay } from './format.js';
import { partOfCourse } from './filters.js';
import { smallGroup, sizeOf } from './sizes.js';

export const EVALS_URL = 'https://oce.law.yale.edu/';
export const evalPage = (o) => `${EVALS_URL}CourseEvaluations_review.aspx?crn=${encodeURIComponent(o.crn)}&termCode=${encodeURIComponent(o.t)}`;

/** Yale posts them some weeks after a term, on a day we do not know. Until then none of that term is offered. */
export const posted = (t, today = yaleDay()) => today >= (t.endsWith('03') ? `${+t.slice(0, 4) + 1}-02-01` : `${t.slice(0, 4)}-07-01`);
/** What was said of a class more than five years ago says little about the next one, and nobody knows how long Yale keeps such a page. */
export const aged = (t, today = yaleDay()) => `${+t.slice(0, 4) + 5}-${t.endsWith('03') ? '12' : '05'}-31` < today;
/** Clinics, fieldwork, reading groups and supervised work rarely have evaluations. */
export const rarely = (o) => partOfCourse(o.title, [o]) !== 0;
/** Yale shows none for a class with under five students. One whose size nobody told us may have some. */
export const tooFew = (o, D) => (sizeOf(o, D)?.n ?? 5) < 5;
/** Finished classes that can have a page there. */
export const hasPage = (o, D) => o.t < D.next && !rarely(o) && !tooFew(o, D);
const newest = (a, b) => b.t.localeCompare(a.t) || String(a.sec).localeCompare(String(b.sec));
const ready = (list, D, today) => list.filter((o) => o.prof.length && hasPage(o, D) && posted(o.t, today) && !aged(o.t, today)).sort(newest);
/** THE RULE for which of several classes of one professor to read: the latest with at least half as many students as the largest, and no first-year small group where another class had as many. More answers say more, and newer ones are nearer to what comes. list: newest first. */
export function telling(list, D) {
  const n = (o) => sizeOf(o, D)?.n, most = Math.max(0, ...list.map((o) => n(o) ?? 0)); // a class whose size nobody told us is not a small one
  return list.find((o) => (n(o) == null || n(o) * 2 >= most) && !(smallGroup(o, D) && list.some((x) => !smallGroup(x, D) && n(x) >= n(o)))) ?? list[0] ?? null;
}
const bestOf = (list, key, D) => { const m = new Map(); for (const o of list) m.set(key(o), [...(m.get(key(o)) ?? []), o]); return [...m.values()].map((l) => telling(l, D)).sort(newest); };

const ahead = (list, test) => list.sort((a, b) => test(b) - test(a)); // what runs next semester is what one decides about now
/** The most telling class of each professor who taught the course, who teaches it next semester first. */
export const pagesOfCourse = (g, D, today) => ahead(bestOf(ready(g.off, D, today), (o) => o.prof.join('|'), D), (o) => g.off.some((x) => x.t === D.next && x.prof.some((n) => o.prof.includes(n))));
/** The most telling class in each course of one professor, their courses of next semester first. */
export const pagesOfProf = (p, D, today) => ahead(bestOf(ready(p.off, D, today), (o) => o.g, D), (o) => p.off.some((x) => x.t === D.next && x.g === o.g));
/** The one page that says most about this class: itself, else the same course with one of its professors, else another class of theirs. */
export function pageFor(o, D, today) {
  const mine = ready(D.offerings.filter((x) => x.prof.some((n) => o.prof.includes(n))), D, today);
  return mine.find((x) => x.id === o.id) ?? telling(mine.filter((x) => x.g === o.g), D) ?? telling(mine, D);
}

/** What to read before one decides on a class, the page of its own professor first, then that of each other professor of the course.
 *  o: a class, or {g, prof} for a course in the plan. other: someone else taught it. elsewhere: its professor, in another course. */
export function pagesFor(o, D, today) {
  const own = pageFor(o, D, today), g = D.group.get(o.g), theirs = (x) => x.prof.some((n) => o.prof.includes(n));
  return [...(own ? [{ x: own, other: false, elsewhere: own.g !== o.g }] : []), ...(g ? pagesOfCourse(g, D, today) : []).filter((x) => !theirs(x)).map((x) => ({ x, other: o.prof.length > 0, elsewhere: false }))];
}
