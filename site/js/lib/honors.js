import { surnames, termLabel } from './format.js';
// The 40% Honors limit ("curve"). Rule: Office of the Registrar, Fall 2025 onward.
// What the catalog says for each class: hl 1 "Honors Limit Will Apply", 2 "If enrollment ≤ 15, Exempt From Honors Limit", 3 "Not Applicable", 0 nothing.
/** The one wording for the limit, used on every page under the label "Honors limit". size: sizeOf(o) from lib/sizes.js, once final enrollment is known. */
export function honorsWords(o, size) {
  if (o.gm === 3) return 'Credit/fail';
  if (o.t < '202503') return 'None then';
  if (o.hl === 3) return 'None';
  const n = size?.n, cap = size?.cap ?? o.cap;
  if (o.hl === 1 || n > 15) return '40%';
  if (n == null && cap > 15) return '40% if over 15 enroll';
  return o.hl === 2 ? 'Usually none' : 'Not stated';
}
const KINDS = { // kind, and one sentence for a detail view
  'Credit/fail': ['none', 'This class is credit/fail, so the Honors limit does not matter.'],
  'None then': ['unknown', 'The Honors limit began in Fall 2025.'],
  None: ['none', 'The catalog says the Honors limit does not apply.'],
  '40%': ['cap', 'At most 40% can receive Honors.'],
  '40% if over 15 enroll': ['cap', 'None if 15 or fewer enroll.'],
  'Usually none': ['maybe', 'None if 15 or fewer enroll.'],
  'Not stated': ['unknown', 'The catalog does not say whether the Honors limit applies.'],
};
export const honorsStatus = (o, size) => { const [k, long] = KINDS[honorsWords(o, size)]; return { k, long }; }; // k: 'none' | 'cap' | 'maybe' | 'unknown'

// The same for someone who does not know the rule yet, where there is room for a sentence.
const PLAIN = { '40% Honors cap': 'At most 40% can get Honors', 'Likely 40% Honors cap': 'Probably at most 40% can get Honors', 'Honors cap if over 15': 'If more than 15 enroll, at most 40% can get Honors', 'No Honors cap': 'No limit on Honors', 'Usually no Honors cap': 'Usually no limit on Honors' };
/** The answer to "how many are on the curve", as far as the catalog and past enrollment can say. size: sizeOf(o), last: lastSize(o), seats: this term's.
 *  Enrollment counts everyone in the class, graded or not, so neither text gives a number of students on the curve.
 *  -> {short: two words or so for a row, '' when the catalog does not say, plain: the same in everyday words, text: one plain line}. */
export function curve(o, { size, last } = {}) {
  const cap = size?.cap ?? o.cap, n = size?.n, w = honorsWords(o, size), like = last && !last.was ? last.n : null; // a past class of another kind says nothing about this one
  const [short, rule] = w === 'Credit/fail' ? ['Credit/fail', 'Credit/fail, so there is no curve'] : w === 'None then' ? ['', 'The cap on Honors began in Fall 2025'] : w === 'None' ? ['No Honors cap', 'No Honors cap']
    : w === '40%' ? ['40% Honors cap', 'Honors capped at 40%'] : w === 'Not stated' ? ['', 'The catalog does not say whether Honors are capped']
    : n != null ? ['No Honors cap', 'No Honors cap, because 15 or fewer enrolled'] : cap <= 15 && !(like > 15) ? ['Usually no Honors cap', 'Usually no Honors cap, confirm on YLS:Courses'] : [like > 15 && !(cap <= 15) ? 'Likely 40% Honors cap' : 'Honors cap if over 15', `Honors capped at 40% if more than 15 enroll${like > 15 ? ' again' : ''}`];
  const names = surnames(last?.prof ?? []), at = last && termLabel(last.term);
  const count = n != null ? `${n} enrolled in ${termLabel(o.t)}` : !last ? (o.cap ? `No past enrollment, ${o.cap} seat${o.cap === 1 ? '' : 's'}` : 'No past enrollment')
    : (last.newer ? `${last.n} enrolled when ${names} last taught it (${at})` : `${last.n} enrolled last time (${at}${last.sameProf || !names ? '' : `, with ${names}`})`) + (last.was ? `, in ${last.was}` : '');
  return { short, plain: PLAIN[short] ?? short, text: `${count}. ${rule}.` };
}
