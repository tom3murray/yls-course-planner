import { termLabel } from './format.js';
import { aboutHonors, ruleNews, lastDay } from './dates.js';
import { lastSize, sizeWords } from './sizes.js';
// The 40% Honors limit ("curve"). Rule: Office of the Registrar, Fall 2025 onward.
// What the catalog says for each class: hl 1 "Honors Limit Will Apply", 2 "If enrollment ≤ 15, Exempt From Honors Limit", 3 "Not Applicable", 0 nothing.
/** What we say once Yale's page no longer states the limit the way we know it (scraper/rules.mjs). */
export const LIMIT_NEWS = 'Yale has changed what it says about the limit on Honors, so check YLS:Courses';
/** Is that so for a class of this term? One that was over by then kept the old limit. Without a term: today. */
export const limitMoved = (t) => ruleNews.changed.some((x) => aboutHonors(x) && (!t || !x.since || lastDay(t) >= x.since));
/** The one wording for the limit, used on every page under the label "Honors limit". size: sizeOf(o) from lib/sizes.js, once final enrollment is known. */
export function honorsWords(o, size) {
  if (o.gm === 3) return 'Credit/fail';
  if (o.t < '202503') return 'None then';
  if (o.hl === 3) return 'None';
  if (limitMoved(o.t)) return 'Limit may have changed';
  const n = size?.n, cap = size?.cap ?? o.cap;
  if (o.hl === 1 || n > 15) return '40%';
  if (n == null && cap > 15) return '40% if over 15 enroll';
  return o.hl === 2 ? 'Usually none' : 'Not stated';
}
/** Do these words of curve() say that nothing limits Honors here? The filter and the summary of a course ask it. */
export const noLimit = (short) => /^(No|Usually no) limit|^Credit/.test(short);
/** The answer to "how many are on the curve", as far as the catalog and past enrollment can say. size: sizeOf(o), last: lastSize(o), none: what to say where there is no number (noSize in lib/sizes.js), or nothing.
 *  Enrollment counts everyone in the class, graded or not, so neither text gives a number of students on the curve.
 *  -> {short: a few everyday words for a row, '' when the catalog does not say, text: one plain line}. */
export function curve(o, { size, last, none } = {}) {
  const cap = size?.cap ?? o.cap, n = size?.n, w = honorsWords(o, size), like = last && !last.was && !last.old && last.prof.some((x) => o.prof.includes(x)) ? last.n : null; // a past class of another professor, of another kind or of long ago says nothing about the size of this one
  const [short, rule] = w === 'Credit/fail' ? ['Credit/fail', 'Credit/fail: you pass or fail, without a grade'] : w === 'None then' ? ['', 'The limit on Honors began in Fall 2025'] : w === 'None' ? ['No limit on Honors', 'No limit on Honors']
    : w === 'Limit may have changed' ? ['', LIMIT_NEWS] : w === '40%' ? ['At most 40% get Honors', `At most 40% get Honors${(n ?? like ?? cap) <= 15 ? ', in this class even with 15 or fewer' : ''}`] : w === 'Not stated' ? ['', 'The catalog does not say whether Honors are limited']
    : n != null ? ['Usually no limit on Honors', 'Usually no limit on Honors, because 15 or fewer enrolled'] /* the professor may still have kept it */ : cap <= 15 && !(like > 15) ? ['Usually no limit on Honors', 'Usually no limit on Honors, confirm on YLS:Courses'] : [like > 15 && !(cap <= 15) ? 'Probably at most 40% get Honors' : 'At most 40% get Honors if over 15 enroll', `At most 40% get Honors if more than 15 enroll${like > 15 ? ' again' : ''}`];
  const names = surnames(last?.prof ?? []); // whose class the number is from, always: a term can hold several
  const count = n != null ? `${n} enrolled in ${termLabel(o.t)}` : !last ? none
    : `${last.n} enrolled in ${termLabel(last.term)}${names && ` with ${names}`}` + (last.was ? `, in ${last.was}` : '');
  return { short, text: `${count ? `${count}. ` : ''}${rule}.` };
}
/** The cap for a line of facts. '' when the catalog does not say. */
export const limitOf = (o, D) => curve(o, { last: lastSize(o, D) }).short;
