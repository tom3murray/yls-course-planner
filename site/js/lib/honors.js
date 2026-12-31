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
