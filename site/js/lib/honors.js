// The 40% Honors limit ("curve"). Rule: Office of the Registrar, Fall 2025 onward.
/** The one wording for the limit, used on every page under the label "Honors limit". size: sizeOf(o) from lib/sizes.js, once final enrollment is known. */
export function honorsWords(o, size) {
  if (o.gm === 3) return 'Credit/fail';
  if (o.t < '202503') return 'None then';
  if (o.hl === 1) return '40%';
  const n = size?.n, cap = size?.cap ?? o.cap;
  if (n > 15) return '40%';
  if (n == null && cap > 15) return '40% if over 15 enroll';
  return o.hl === 2 && (n != null || cap) ? 'Usually none' : 'Not stated';
}
const KINDS = {
  'Credit/fail': ['none', 'Credit/fail', 'This class is credit/fail, so the Honors limit does not matter.'],
  'None then': ['unknown', 'No Honors limit then', 'The 40% Honors limit began in Fall 2025.'],
  '40%': ['cap', '40% Honors limit', 'YLS:Courses says the Honors limit applies, even if 15 or fewer students enroll.'],
  '40% if over 15 enroll': ['cap', '40% Honors limit if over 15 enroll', 'If more than 15 students enroll, at most 40% can receive Honors.'],
  'Usually none': ['maybe', 'Usually no Honors limit', 'It seats 15 or fewer. Classes this small usually have no Honors limit, but the professor decides. Confirm on YLS:Courses.'],
  'Not stated': ['unknown', 'Honors limit not stated', 'The catalog does not say whether the 40% Honors limit applies.'],
};
export const honorsStatus = (o) => { const [k, short, long] = KINDS[honorsWords(o)]; return { k, short, long }; }; // k: 'none' | 'cap' | 'maybe' | 'unknown'
