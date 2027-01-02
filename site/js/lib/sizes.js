// Actual enrollment and seat caps of past classes, from data/enrollment.json. They came once from Yale's pages behind sign-in, and no program can fetch them again, so the site expects them to grow old:
// sizesOld() is the one rule for that. A person who can sign in may still add terms with scripts/update-enrollment.mjs. The file holds {terms: {term: {crn: [enrolled, seats or 0]}}} and never the coming term.
import { D as coreD, loadJSON, onNewList } from './data.js';
import { surnames, termLabel } from './format.js';

let terms = null, loading = null;
export const useSizes = (t) => { terms = t; }; // tests
/** Loads the file once and fires `sizes-changed`. Without it the site works, and enrollment reads as not known. A failed try may be repeated. */
export const loadSizes = () => (loading ??= loadJSON('enrollment.json').then((j) => {
  if (!j?.terms || typeof j.terms !== 'object') throw new Error('enrollment.json has no terms');
  terms = j.terms; dispatchEvent(new CustomEvent('sizes-changed')); return true;
}).catch((e) => { console.warn(e); loading = null; return false; }));
onNewList(async () => { const j = terms && (await loadJSON('enrollment.json')); return () => { if (j?.terms) terms = j.terms; }; });
export const sizesLoaded = () => !!terms;
/** Do we have the numbers of this term? A term may stand in the file before it has any. */
const counted = new WeakMap(); export const sized = (t) => { const x = terms?.[t]; if (!x) return false; if (!counted.has(x)) counted.set(x, Object.values(x).some((r) => r?.[0] > 0)); return counted.get(x); };
/** The newest finished term whose class sizes we have, or ''. */
export const sizesEnd = (D = coreD) => (terms ? Object.keys(terms).filter(sized).filter((t) => t < D.next).sort().at(-1) : D.sizes) ?? '';
/** THE RULE for old sizes: once the last two finished terms, a whole school year, have none. From then on a size is shown with its term as what it was, and no order, filter, suggestion or word on Honors goes by it. */
export const sizesOld = (D = coreD) => { const done = D ? D.terms.filter((t) => t.code < D.next).slice(-2) : []; return !!(terms || D?.sizes) && done.length > 1 && sizesEnd(D) < done[0].code; };
/** Said once in each view that shows sizes: "Class sizes here stop at Fall 2026." '' while they are current. Once no term on screen has any, that is said. */
export const sizesNote = (D = coreD) => (sizesOld(D) ? (sizesEnd(D) >= D.terms[0].code ? `Class sizes here stop at ${termLabel(sizesEnd(D))}.` : 'This site has no recent class sizes.') : '');

/** In the place of the number of a past class that we do not have. Nothing beside a class still ahead: that we know no earlier number does not say that there was none. Nothing once sizes have stopped: the note above says it once. */
export const noSize = (o, D = coreD) => (sizesOld(D) || o.t >= D.next ? '' : 'Size not recorded');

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
 *  -> {n, cap, term, prof, sameProf, was, newer, old}|null. old: too long ago to go by, for that reason or because it is more than four years back. sameProf: exactly the same people taught it. was: what it was, if it was another kind of class.
 *  newer: the same facts about the newest term, when someone else has taught it since. */
export function lastSize(o, D = coreD) {
  if (!terms || !o || !D) return null;
  const own = ({ prof: p }) => { const k = p.filter((n) => o.prof.includes(n)).length; return k > 0 && (o.en === 'clinic' || k * 2 >= p.length); }, same = ({ prof: p }) => p.length === o.prof.length && p.every((n) => o.prof.includes(n));
  const g = D.group.get(o.g), ran = (off) => (off ?? []).filter((x) => x.t < o.t).map((x) => ({ x, own: own(x), ...sizeOf(x, D) })).filter((y) => y.n > 0), mine = ran(g?.off), whole = !mine.length && ran(D.group.get(g?.was)?.off);
  const past = (whole || mine).map((y) => ({ ...y, other: audience(y.x, o, D) }))
    .sort((a, b) => a.other - b.other || b.x.t.localeCompare(a.x.t) || same(b.x) - same(a.x) || (b.x.sec === o.sec) - (a.x.sec === o.sec) || b.n - a.n);
  const top = past.find((y) => y.own && !y.other) ?? past[0], say = (y) => ({ n: y.n, cap: y.cap, term: y.x.t, prof: y.x.prof, sameProf: same(y.x), was: whole ? 'the class before it was split' : otherKind(y, o, D) }); if (!top) return null;
  const since = past.find((y) => !y.other && y.x.t > top.x.t), far = D.terms.filter((t) => t.code < D.next).at(-8)?.code; return { ...say(top), newer: since ? say(since) : null, ...((sizesOld(D) || top.x.t < far) && { old: true }) };
}
/** The same where something is decided by it: null when it is too old. */
export const recentSize = (o, D = coreD) => { const s = lastSize(o, D); return s?.old ? null : s; };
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
export const fewSeats = (o, last) => !!o.cap && o.cap <= ((last?.old ? null : last?.n) ?? 60);
