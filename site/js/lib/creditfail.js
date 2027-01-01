// What credit/fail is, who decides and by when: the one explanation, read from the word wherever it stands (components/term.js) and in the window of My plan. How much is left is creditFail() in lib/rules.js.
// Sources, all public, in docs/REQUIREMENTS.md: the registrar's grades page, forms, important dates and Spring 2027 slides, and the Bulletin for 51 and 9.
import { date, termLabel, yaleDay } from './format.js';

/** "Last day to change grading mode for any course or clinic", on the registrar's page of important dates. A term that is not here has no date posted that we know. */
export const GRADING_DAYS = { 202603: '2026-10-09', 202701: '2027-03-12' };
export const FORMS = 'https://law.yale.edu/about-yale-law-school/offices-services/registrar/forms-policies';
/** The grades of a graded class, best first (registrar's grades page and transcript key, read January 1, 2027). */
export const GRADES = 'Honors is the top grade. Below it are Pass, Low Pass and Failure.';
/** What it is and who decides. today: YYYY-MM-DD. */
export function meaning(today = yaleDay()) {
  const [t, day] = Object.entries(GRADING_DAYS).find(([, d]) => d >= today) ?? [];
  return `You pass or fail, without a grade. All first-term classes and some later ones are always credit/fail. To change a graded class, ask the registrar${day ? `. For ${termLabel(t)} the last day is ${date(day, { month: 'long', day: 'numeric' })}` : ' early in the term, because there is a last day'}. Some classes do not allow it.`;
}
/** The same with the two rules on graded units, for whoever meets the word. */
export const inShort = (today) => `${meaning(today)} After the first term, at least 51 units must be graded, 9 of them in the second term.`;
/** What no public page says. */
export const UNKNOWN = 'We found no public list of the classes that allow it, and we do not know how employers see it.';
