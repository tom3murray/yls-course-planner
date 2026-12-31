// Actual enrollment and seat caps of past classes, from data/enrollment.json. The maintainer refreshes that file with
// scripts/update-enrollment.mjs. It holds {terms: {term: {crn: [enrolled, seats or 0]}}} and never the coming term.
import { D as coreD, loadJSON } from './data.js';
import { lastName, termLabel } from './format.js';

let terms = null, loading = null;
export const useSizes = (t) => { terms = t; }; // tests
/** Loads the file once and fires `sizes-changed`. Without it the site works, and enrollment reads as not known. A failed try may be repeated. */
export const loadSizes = () => (loading ??= loadJSON('enrollment.json').then((j) => {
  if (!j?.terms || typeof j.terms !== 'object') throw new Error('enrollment.json has no terms');
  terms = j.terms; dispatchEvent(new CustomEvent('sizes-changed')); return true;
}).catch((e) => { console.warn(e); loading = null; return false; }));
export const sizesLoaded = () => !!terms;

/** {n, cap} of one offering; either may be null. null when neither is known. Enrollment in the coming term is never final, so it is not given. */
export function sizeOf(o, D = coreD) {
  if (!o) return null;
  const row = terms?.[o.t]?.[o.crn], n = row && !(D && o.t >= D.next) ? row[0] : null, cap = o.cap ?? (row?.[1] || null);
  return n == null && cap == null ? null : { n, cap };
}
const count = (o, D) => { const s = sizeOf(o, D); return s?.n ?? s?.cap ?? 0; }, first = (o) => !!o.req?.includes('first');
// A first-year small group, in a course that also has large first-year classes.
const smallGroup = (o, D) => { const n = count(o, D); return first(o) && n > 0 && n <= 22 && D.group.get(o.g).off.some((x) => first(x) && count(x, D) >= 40); };
/** The offerings that tell how big a course usually is: never small groups together with lectures, or required first-year classes together with later ones. */
export const usualOff = (g, D = coreD) => { const later = g.off.filter((o) => !first(o)); return later.length ? later : g.off.filter((o) => !smallGroup(o, D)); };
// What a past class was, when it was not the same kind of class as o. '' when the two can be compared.
function otherKind({ x, n, cap }, o, D) {
  if (first(x) !== first(o) || smallGroup(x, D) !== smallGroup(o, D)) return smallGroup(x, D) ? 'a first-year small group' : first(x) ? 'a required first-year class' : 'an upper-level class';
  return o.cap && (n > o.cap * 1.5 || (cap && n >= cap * 0.9 && o.cap >= cap * 2)) ? (cap ? `a class with ${cap} seats` : 'a larger class') : '';
}
/** The most recent past enrollment of this course: {n, cap, term, prof, sameProf, was}|null. The same professors come first, then any of
 *  them, then the same kind of class. sameProf: exactly the same people taught it. was: what it was, if it was another kind of class. */
export function lastSize(o, D = coreD) {
  if (!terms || !o || !D) return null;
  const rank = ({ prof: p }) => (p.length === o.prof.length && p.every((n) => o.prof.includes(n)) ? 2 : p.some((n) => o.prof.includes(n)) ? 1 : 0);
  const [top] = (D.group.get(o.g)?.off ?? []).filter((x) => x.t < o.t).map((x) => ({ x, r: rank(x), ...sizeOf(x, D) })).filter((y) => y.n > 0).map((y) => ({ ...y, was: otherKind(y, o, D) }))
    .sort((a, b) => b.r - a.r || !b.was - !a.was || b.x.t.localeCompare(a.x.t) || (b.x.sec === o.sec) - (a.x.sec === o.sec) || b.n - a.n);
  return top ? { n: top.n, cap: top.cap, term: top.x.t, prof: top.x.prof, sameProf: top.r === 2, was: top.was } : null;
}
/** "73 enrolled in Fall 2025 with Romano", from lastSize(). word: '' where a heading already says "Enrolled". */
export function sizeWords(s, word = ' enrolled') {
  const who = s.sameProf ? [] : s.prof.map(lastName), over = s.cap && s.n > s.cap, names = who.length > 3 ? `${who[0]}, ${who[1]} and ${who.length - 2} others` : who.join(', ').replace(/, ([^,]*)$/, ' and $1');
  return `${s.n}${over ? ` enrolled, ${s.cap} seats` : word} in ${termLabel(s.term)}${names && ` with ${names}`}${s.was && !(over && /seats/.test(s.was)) ? `, in ${s.was}` : ''}`;
}
