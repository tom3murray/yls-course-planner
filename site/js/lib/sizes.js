// Actual enrollment and seat caps of past classes, from data/enrollment.json. The maintainer refreshes that file with
// scripts/update-enrollment.mjs. It holds {terms: {term: {crn: [enrolled, seats or 0]}}} and never the coming term.
import { D as coreD, loadJSON } from './data.js';
import { surnames, termLabel } from './format.js';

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
export const smallGroup = (o, D = coreD) => { const n = count(o, D); return first(o) && n > 0 && n <= 22 && D.group.get(o.g).off.some((x) => first(x) && count(x, D) >= 40); };
const audience = (x, o, D) => first(x) !== first(o) || smallGroup(x, D) !== smallGroup(o, D);
// What a past class was, when it was not the same kind of class as o. '' when the two can be compared.
function otherKind({ x, n, cap }, o, D) {
  if (audience(x, o, D)) return smallGroup(x, D) ? 'a first-year small group' : first(x) ? 'a required first-year class' : 'an upper-level class';
  return o.cap && (n > o.cap * 1.5 || (cap && n >= cap * 0.9 && o.cap >= cap * 2)) ? (cap ? `a class with ${cap} seats` : 'a larger class') : '';
}
/** THE RULE: "last time" is the newest term in which this class's own professor taught it, or the newest term anyone did if they never have; a required
 *  first-year class and an upper-level one stand in for each other only when there is nothing else.
 *  A different number of seats is no reason to go further back: `was` says so instead. A past team counts as the professor's own when half of it teaches again,
 *  and in a clinic, where the teams change every term, when anyone of it does. A new half of a divided class starts from the whole one.
 *  -> {n, cap, term, prof, sameProf, was, newer}|null. sameProf: exactly the same people taught it. was: what it was, if it was another kind of class.
 *  newer: the same facts about the newest term, when someone else has taught it since. */
export function lastSize(o, D = coreD) {
  if (!terms || !o || !D) return null;
  const own = ({ prof: p }) => { const k = p.filter((n) => o.prof.includes(n)).length; return k > 0 && (o.en === 'clinic' || k * 2 >= p.length); }, same = ({ prof: p }) => p.length === o.prof.length && p.every((n) => o.prof.includes(n));
  const g = D.group.get(o.g), ran = (off) => (off ?? []).filter((x) => x.t < o.t).map((x) => ({ x, own: own(x), ...sizeOf(x, D) })).filter((y) => y.n > 0), mine = ran(g?.off), whole = !mine.length && ran(D.group.get(g?.was)?.off);
  const past = (whole || mine).map((y) => ({ ...y, other: audience(y.x, o, D) }))
    .sort((a, b) => a.other - b.other || b.x.t.localeCompare(a.x.t) || same(b.x) - same(a.x) || (b.x.sec === o.sec) - (a.x.sec === o.sec) || b.n - a.n);
  const top = past.find((y) => y.own && !y.other) ?? past[0], say = (y) => ({ n: y.n, cap: y.cap, term: y.x.t, prof: y.x.prof, sameProf: same(y.x), was: whole ? 'the class before it was split' : otherKind(y, o, D) }); if (!top) return null;
  const since = past.find((y) => !y.other && y.x.t > top.x.t); return { ...say(top), newer: since ? say(since) : null };
}
/** How many were in a class of next semester the last time, the one text for it on the schedule, in My plan and in a shared plan: "34 enrolled in Spring 2026", or its seats when it is new.
 *  The professor is named only when none of today's had taught it then. */
export function lastWords(o, D) {
  const s = lastSize(o, D); if (!s) return o.cap ? `${o.cap} seat${o.cap === 1 ? '' : 's'}` : '';
  return sizeWords({ ...s, was: '', newer: null, sameProf: s.prof.some((n) => o.prof.includes(n)) });
}
/** Where a full class is the worry: how many came last time beside the seats there are now, "34 enrolled in Spring 2026, now 150 seats". */
export const roomWords = (o, D) => { const t = lastWords(o, D); return / in /.test(t) && o.cap && o.cap !== 150 && /* the number that Yale gives most open classes says nothing */ !t.includes(`, ${o.cap} seats`) ? `${t}, now ${o.cap} seats` : t; };
/** "73 enrolled in Fall 2025 with Romano", from lastSize(). The professor is named when it was someone else, or when someone else has taught it since. word: '' where a heading already says "Enrolled". */
export function sizeWords(s, word = ' enrolled') {
  const over = s.cap && s.n > s.cap, names = s.sameProf && !s.newer ? '' : surnames(s.prof);
  return `${s.n}${over ? ` enrolled, ${s.cap} seats` : word} in ${termLabel(s.term)}${names && ` with ${names}`}${s.was && !(over && /seats/.test(s.was)) ? `, in ${s.was}` : ''}`;
}
/** Are this term's seats worth a word: can they keep someone out? 150 stands beside most open classes, which never had so many. last: lastSize(o). */
export const fewSeats = (o, last) => !!o.cap && o.cap <= (last?.n ?? 60);
