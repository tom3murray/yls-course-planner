// A class that meets on dates of its own: for part of the term, every other week, or by the calendar of another school. Only its description says so, so the site shows that sentence
// beside the time, as it stands, and puts it into the calendar file. No date is ever worked out from it. Better to miss one than to say it of a class that runs all term.
import { denies } from '../site/js/lib/denies.js';
const N = '(?:\\d+|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve|thirteen|fourteen)', DAY = '(?:mon|tues|wednes|thurs|fri)days?', MONTH = '(?:january|february|march|april|may|august|september|october|november|december)';
const PART = [`(?:first|last) ${N}(?:-${N})?[- ]weeks\\b`, `\\bfor (?:only )?${N} weeks\\b`, '\\b(?:first|second|last) half of the (?:\\w+ )?(?:term|semester)\\b', '\\bevery (?:two|three) weeks\\b', '\\b(?:every other|alternating|alternate) (?:week|' + DAY + ')', `\\b${N}(?: (?:or|to) ${N})? times (?:over|during|in|throughout) the\\b`, `\\b${N} times:`, '\\bon the following dates\\b', `\\b${DAY},? (?:- \\w+ )?${MONTH} \\d`].join('|');
const CLASS = '^(?:(?:this|the) (?:[\\w-]+ )?(?:course|class|seminar|workshop|colloquium)|we) ', MEETS = '(?:will )?(?:only )?(?:meets?|be held|is held)\\b';
/** The class itself meets so: "will meet once weekly for the first half of the term". What is read or discussed in those weeks says nothing of when it meets. */
const SOME = new RegExp(`${CLASS}${MEETS}[^.;:]{0,70}?(?:${PART})`, 'i');
const OTHER = new RegExp(`${CLASS}(?:${MEETS}|(?:will )?follows?\\b)[^.;]{0,20}\\b(?:calendar of|the [^.;]{0,90}\\bcalendar\\b)`, 'i'), OURS = /\b(?:law school|YLS|academic) calendar\b|\bcalendar of (?:the )?(?:yale )?law school\b/i;
/** Or it has other meetings beside its weekly hours: some are canceled and made up, or there are more on other days. */
const MORE = new RegExp(`\\b(?:some|several) (?:sessions|classes|meetings) will be cancell?ed\\b|\\bmake-?up (?:sessions|classes) on ${DAY}|\\b(?:expected|required) to attend ${N} (?:other |more |additional )?(?:classes|sessions|meetings) on ${DAY}|\\bmandatory weekly (?:lab |section )?meeting (?:most|on|every) ${DAY}`, 'i');
const plain = (html) => String(html ?? '').replace(/<[^>]+>|&nbsp;|&#160;/g, ' ').replace(/&amp;/g, '&').replace(/\s+/g, ' ').replace(/ (?=[.,;:])/g, '').trim();
/** Its sentence, or ''. */
export const ownDates = (html) => plain(html).split(/(?<=(?:[a-z)”"\d]{2}| \d)(?:[.!?]|(?<!dates|times):)) (?=["“(]?[A-Z])/).find((s) => s.length < 320 && !denies(s) && (SOME.test(s) || MORE.test(s) || (OTHER.test(s) && !OURS.test(s)))) ?? '';
