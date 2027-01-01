// The official YLS calendar of each term. Used by the week (exam period) and the calendar file. The course data brings the newest dates, read from Yale's own calendar
// (scraper/calendar.mjs), so no term has to be typed in here: these four are what the site knows before the data is there.
import { yaleDay } from './format.js';
const BULLETIN = 'https://law.yale.edu/sites/default/files/area/department/academic-affairs/documents/';
// Official YLS calendar. noClass: weekdays with no classes. swaps: [date, weekday whose classes meet]. recess: evening it starts. exams: first and last day of the examination period.
export const TERM_DATES = {
  '202603': { start: '2026-08-25', end: '2026-12-01', exams: ['2026-12-09', '2026-12-22'], noClass: ['2026-09-07', '2026-10-12', '2026-11-03', '2026-11-25', '2026-11-26', '2026-11-27'], swaps: [['2026-09-04', 1], ['2026-12-01', 5]], source: BULLETIN + '26-27calendar.pdf' },
  '202701': { start: '2027-01-19', end: '2027-04-26', exams: ['2027-05-05', '2027-05-19'], noClass: ['2027-03-15', '2027-03-16', '2027-03-17', '2027-03-18', '2027-03-19'], swaps: [], recess: ['2027-03-12', 1080], source: BULLETIN + '26-27calendar.pdf' },
  '202703': { start: '2027-08-25', end: '2027-11-30', exams: ['2027-12-08', '2027-12-22'], noClass: ['2027-09-06', '2027-10-11', '2027-11-24', '2027-11-25', '2027-11-26'], swaps: [['2027-09-03', 1], ['2027-11-30', 5]], source: BULLETIN + '27-28calendar.pdf' },
  '202801': { start: '2028-01-18', end: '2028-04-24', exams: ['2028-05-03', '2028-05-17'], noClass: ['2028-03-13', '2028-03-14', '2028-03-15', '2028-03-16', '2028-03-17'], swaps: [], recess: ['2028-03-10', 1080], source: BULLETIN + '27-28calendar.pdf' },
};
/** "Last day to change grading mode for any course or clinic", from the registrar's important dates. A term that is not here has no date posted that we know. */
export const GRADING_DAYS = { 202603: '2026-10-09', 202701: '2027-03-12' };
/** Degree rules that Yale's pages no longer state the way we know them: [{what, page, see, since}], and when the pages were last read. */
export const ruleNews = { at: null, changed: [] };
/** Takes over what came with the course data. */
/** The degree rules as they came with the course data, for lib/degree.js, which the first page does without. */
export const came = { degree: null };
export function useDates({ dates, grading, rules, degree } = {}) { if (degree) came.degree = degree; Object.assign(TERM_DATES, dates); Object.assign(GRADING_DAYS, grading); if (rules) Object.assign(ruleNews, rules); }
/** The last day of a term, exams included: from the calendar, and without one the end of December, May or August. */
export const lastDay = (t) => TERM_DATES[t]?.exams?.[1] ?? t.slice(0, 4) + ({ '03': '-12-31', '02': '-08-31' }[t.slice(4)] ?? '-05-31');
/** THE ONE CLOCK RULE for "finished": a term is over once its last exam day has passed. That another term is being planned (D.next) says nothing of it: the site moves on months before. */
export const termOver = (t, today = yaleDay()) => today > lastDay(t);
/** Is the school still adding classes to a coming term? Until bidding opens, as a rule on June 25 or October 22 (lib/bids.js). A course that is missing then is "Not listed yet". */
export const stillListing = (t, today = yaleDay()) => today < (t.endsWith('03') ? t.slice(0, 4) + '-06-25' : `${t.slice(0, 4) - 1}-10-22`);
