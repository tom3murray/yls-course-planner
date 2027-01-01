// Where Yale shows the evaluations of one class. This site knows only which classes ran, so it can point to the right page and never says what is on it.
// The address is the one that Yale's own list uses for each class. Nothing here opens it: a student presses the link and signs in there.
import { yaleDay } from './format.js';
import { partOfCourse } from './filters.js';
import { fullName } from './planops.js';
import { norm, smallSays } from './search.js';
import { smallGroup, sizeOf } from './sizes.js';

export const EVALS_URL = 'https://oce.law.yale.edu/';
export const evalPage = (o) => `${EVALS_URL}CourseEvaluations_review.aspx?crn=${encodeURIComponent(o.crn)}&termCode=${encodeURIComponent(o.t)}`;

/** Yale posts them some weeks after a term, on a day we do not know. Until then a class of that term is offered only in the search, which says so. */
export const posted = (t, today = yaleDay()) => today >= (t.endsWith('03') ? `${+t.slice(0, 4) + 1}-02-01` : `${t.slice(0, 4)}-07-01`);
/** Finished classes that can have a page there. Clinics, fieldwork, reading groups and supervised work rarely do. */
export const hasPage = (o, D) => o.t < D.next && partOfCourse(o.title, [o]) === 0;
const newest = (a, b) => b.t.localeCompare(a.t) || String(a.sec).localeCompare(String(b.sec));
const ready = (list, D, today) => list.filter((o) => o.prof.length && hasPage(o, D) && posted(o.t, today)).sort(newest);
/** THE RULE for which of several classes of one professor to read: the latest with at least half as many students as the largest, and no first-year small group where another class had as many. More answers say more, and newer ones are nearer to what comes. list: newest first. */
export function telling(list, D) {
  const n = (o) => sizeOf(o, D)?.n ?? 0, most = Math.max(0, ...list.map(n));
  return list.find((o) => n(o) * 2 >= most && !(smallGroup(o, D) && list.some((x) => !smallGroup(x, D) && n(x) >= n(o)))) ?? list[0] ?? null;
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

/** What to read before one decides on a class, for the evaluations page and the class details alike: the page of its own professor first, then that of each other professor of the course.
 *  o: a class, or {g, prof} for a course in the plan. other: someone else taught it. elsewhere: its professor, in another course. */
export function pagesFor(o, D, today) {
  const own = pageFor(o, D, today), g = D.group.get(o.g), theirs = (x) => x.prof.some((n) => o.prof.includes(n));
  return [...(own ? [{ x: own, other: false, elsewhere: own.g !== o.g }] : []), ...(g ? pagesOfCourse(g, D, today) : []).filter((x) => !theirs(x)).map((x) => ({ x, other: o.prof.length > 0, elsewhere: false }))];
}

/** Whether the professors of o have no page for this very course: '' when they do, else the term they taught it that is not posted yet, else 'none'. */
export function gapOf(o, D, today) {
  const l = (D.group.get(o.g)?.off ?? []).filter((x) => hasPage(x, D) && x.prof.some((n) => o.prof.includes(n)));
  return !o.prof.length || l.some((x) => posted(x.t, today)) ? '' : l.sort(newest)[0]?.t ?? 'none';
}

const starts = (text, w) => norm(text).split(' ').some((x) => x.startsWith(w));
/** What a search finds: [{title, list, now}], one for each course: first the class to read for each professor who teaches it next semester (now: their ids), then newest first, those not posted yet last. A professor's name leaves only their classes. */
export function findPages(search, q, D, today) {
  const words = norm(q).split(' ').filter(Boolean), small = !!smallSays(q);
  return (search.groups(q) ?? []).map((g) => {
    const name = words.filter((w) => !starts(g.title, w)), by = (o) => name.every((w) => o.prof.some((n) => starts(n, w))), named = name.length > 0 && g.off.some(by);
    const now = new Set(small ? [] : g.off.filter((o) => o.t === D.next && !o.hid).map((o) => pageFor(o, D, today)).filter((x) => x?.g === g.id).map((x) => x.id));
    return { title: fullName(g, D), now, list: g.off.filter((o) => hasPage(o, D) && (small ? smallGroup(o, D) : !named || by(o))).sort((a, b) => now.has(b.id) - now.has(a.id) || posted(b.t, today) - posted(a.t, today) || newest(a, b)) };
  }).filter((x) => x.list.length);
}
/** Where findPages has nothing: does the search still mean finished classes, all of a kind that rarely has any? A professor of a clinic has taught, so the page must not say that no class matches. */
export const onlyRare = (search, q, D) => [...(search.groups(q) ?? []), ...(search.profs(q) ?? [])].some((x) => (x.off ?? []).some((o) => o.t < D.next));
