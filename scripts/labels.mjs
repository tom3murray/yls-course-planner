// The catalog's own words that this site acts on, in one place. Matched whole, never in part: "Does not count toward Experiential"
// must not read as "counts". A label that is not here is shown in the catalog's words and reported. See docs/RESILIENCE.md.
/** Capitals, punctuation and "&" make no difference; any other word does. */
export const key = (s) => String(s ?? '').toLowerCase().replace(/&amp;|&/g, ' and ').replace(/\btowards\b/g, 'toward').replace(/[^a-z0-9]+/g, ' ').trim();
/** Requirement label -> our tag. The first label of a tag is the one we store. */
export const REQS = [
  ['Counts toward Experiential Unit Requirement', 'exp'], ['Meets YLS Professional Responsibility Requirement', 'pr'], ['No Drop Policy', 'nodrop'], ['Counts toward Cross-Cultural Competency', 'ccc'],
  ['First Term', 'first'], ['Reading Group', 'rg'], ['Meets Criminal Law & Administration Requirement', 'crim'], ['Meets Torts & Regulation Requirement', 'torts'], ['Meets New York Bar Ethics', 'nybar'], ['Taught remotely', 'remote'],
];
const TAG = new Map(REQS.map(([l, t]) => [key(l), t]));
/** Our tag for a requirement label, or undefined. */
export const tagOf = (label) => TAG.get(key(label));
/** The requirements that an unknown label may be about: a class with one is never said not to count. "Does not count toward ..." is a clear no. */
export const hints = (label) => (tagOf(label) || /\b(not|never|non|no longer)\b/i.test(label) ? [] : [['exp', /experiential/i], ['pr', /professional responsibility/i], ['ccc', /cross[- ]?cultural/i]].filter(([, re]) => re.test(label)).map(([t]) => t));
// What the catalog's numbers and types mean. [what we store, the catalog's words for it].
export const STATUS = [[1, 'Recently Canceled', 'Canceled', 'Cancelled'], [2, 'Published'], [3, 'Inactive'], [4, 'New']];
export const GRADES = [[1, 'Graded'], [2, 'Graded Or Credit/Fail'], [3, 'Credit or Fail', 'Credit/Fail', 'Credit/Fail Only']];
export const ENROLLS = ['Open Enrollment', 'Limited Enrollment', 'Faculty Permission', 'Clinic/Practicum'].map((l) => [l, l]);
export const EVALS = ['Exam Required', 'Exam with Paper Option', 'Exam and Paper Required', 'Paper Required', 'Midterm, Final Exam required', 'Midterm, Final and Paper required', 'Multiple/Short Response Papers', 'Not Applicable'].map((l) => [l, l]);
