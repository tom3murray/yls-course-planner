import { seasonOf, yaleDay } from './format.js';
// What came with the course data about dates and rules, all of it read from Yale's own pages (scraper/calendar.mjs, docs/ARCHITECTURE.md). Nothing is typed in here: what is missing is not known.
/** The calendar of each term. noClass: weekdays with no classes. swaps: [date, weekday whose classes meet]. recess: evening it starts. exams: first and last day of the examination period. */
export const TERM_DATES = {};
/** "Last day to change grading mode for any course or clinic", from the registrar. A term that is not here has no date posted that we know. */
export const GRADING_DAYS = {};
/** Degree rules that Yale's pages no longer state the way we know them: [{what, page, see, since}], and when the pages were last read. */
export const ruleNews = { at: null, changed: [] };
/** enroll: {term: {bidding, adddrop}}, first and last day of each. usual: the same by season, as month and day of the newest year we know. degree: the degree rules, for lib/degree.js, which the first page does without. */
export const came = { degree: null, enroll: {}, usual: {}, first: {} };
/** What the school assigned in the first term of a student who started in this fall: {set, either?, later} (scripts/firstterm.mjs), or null when the catalog does not tell. */
export const firstOf = (start) => came.first[start] ?? null;
/** Takes over what came with the course data. */
export function useDates({ dates, grading, rules, degree, enroll, usual, first } = {}) { if (degree) came.degree = degree; if (enroll) came.enroll = enroll; if (usual) came.usual = usual; if (first) came.first = first; Object.assign(TERM_DATES, dates); Object.assign(GRADING_DAYS, grading); if (rules) Object.assign(ruleNews, rules); }
/** The last day of a term, exams included: from the calendar, and without one the end of December, May or August. */
export const lastDay = (t) => TERM_DATES[t]?.exams?.[1] ?? t.slice(0, 4) + ({ '03': '-12-31', '02': '-08-31' }[t.slice(4)] ?? '-05-31');
/** THE ONE CLOCK RULE for "finished": a term is over once its last exam day has passed. That another term is being planned (D.next) says nothing of it: the site moves on months before. */
export const termOver = (t, today = yaleDay()) => today > lastDay(t);
/** Is the school still adding classes to a coming term? Until bidding opens: on the day we know, or the usual one. A course that is missing then is "Not listed yet". */
export const stillListing = (t, today = yaleDay()) => { const fall = t.endsWith('03'), day = came.usual[seasonOf(t)]?.bidding?.[0] ?? (fall ? '06-25' : '10-22'); return today < (came.enroll[t]?.bidding?.[0] ?? `${t.slice(0, 4) - !fall}-${day}`); };
/** THE ONE ANSWER to "what does it mean that a course is not in the list of this term?", by the date alone. 'yet': YLS is still adding classes. 'sofar': the list stands, and a class can still be added until add/drop ends. 'never': it did not run.
 *  The last day of add/drop is the one we know, or the usual one. */
export const missingIn = (t, today = yaleDay()) => { if (t.endsWith('02')) return termOver(t, today) ? 'never' : 'yet'; const end = (came.enroll[t] ?? TERM_DATES[t])?.adddrop?.[1] ?? `${t.slice(0, 4)}-${came.usual[seasonOf(t)]?.adddrop?.[1] ?? (t.endsWith('03') ? '09-05' : '01-31')}`; return stillListing(t, today) ? 'yet' : today <= end ? 'sofar' : 'never'; };
/** The same in words, for a page that names the term itself. */
export const MISSING = { yet: 'Not listed yet', sofar: 'Not in the list so far', never: 'Did not run' };
