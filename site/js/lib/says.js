// Small facts that only a description states, each in our own words: how many short papers, whether anything is said of a due date, how many students it takes, and whether it meets away from the Law School.
// Pure, loaded after the first screen. What a description does not say gives '' or 0, never a guess. A street or a room is never repeated. tests/unit/says.test.mjs reads the whole catalog.
import { denies, sure } from './denies.js';
const NUMBERS = ['', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten', 'eleven', 'twelve'], N = `(\\d{1,3}|${NUMBERS.slice(1).join('|')})`, word = (x) => NUMBERS[+x] ?? String(x).toLowerCase(), number = (x) => +x || Math.max(0, NUMBERS.indexOf(String(x).toLowerCase()));
const plain = (html) => String(html ?? '').replace(/<[^>]+>/g, ' ').replace(/&nbsp;|&#160;/g, ' ').replace(/&amp;/g, '&').replace(/\s+/g, ' '); const split = (html) => plain(html).split(/(?<=[a-z)”"]{2}[.;!?]) /);

const COUNT = new RegExp(`(?<!\\b(?:or|to) )\\b${N} (weekly )?(?:(?:short|brief|five-page|reaction|reflection|response|application|written|writing) ){1,3}(?:papers|essays|assignments)\\b`, 'i');
/** "two, during the term", "ten, one each week". '' where it gives no number, or only for an extra unit. */
export function shortPapers(html) {
  const s = split(html).find((x) => COUNT.test(x) && !denies(x) && !/\b(?:one|additional|extra) (?:unit|credit)|\bsubstitute\b/i.test(x)); if (!s) return '';
  const [, n, weekly] = COUNT.exec(s), more = /\band (an? (?:longer )?final (?:assignment|paper|project))\b/i.exec(s)?.[1];
  return [word(n), weekly ? ', one each week' : /\bduring the (?:term|semester)\b/i.test(s) ? ', during the term' : '', more ? `, and ${more.toLowerCase()}` : ''].join('');
}
/** Does it say anything of when a paper is due? */
export const saysDue = (html) => split(html).some((s) => !denies(s) && /\b(?:papers?|essays?|responses?|reflections?|drafts?|writing|assignments?)\b/i.test(s) && /\b(?:due|deadline|no later than)\b(?! process)|\bby the end of (?:the )?(?:[\w-]+ ){0,2}(?:term|semester|period)\b|\bweekly (?:[\w-]+ ){0,3}(?:papers|responses|essays)\b|\beach week, students\b/i.test(s));
/** Does it grade weekly response papers, and no longer one? YLS:Courses calls some of these classes just "Paper Required". */
export const weeklyPapers = (html) => split(html).some((s) => !denies(s) && /\bweekly (?:response|reaction|reflection|short|discussion) (?:papers|essays)\b/i.test(s) && !/\b(?:final|longer|research|substantial|term) (?:paper|essay|project)\b/i.test(s));
/** What the seats of most open classes are worth, in the class window and on the course page. Of 42 open classes of Spring 2027, 34 have this number. */
export const SEATS_150 = 'Yale lists 150 seats for most open classes, so this is no promise of a place';
/** The catalog's own sentence on a matter, between its marks, so that nobody has to trust our reading of it: “… students should submit a CV and a brief statement …”. Cut at a word, and a long way before the matter is left out. '' without one.
 *  Beside it stands the way to the whole text. */
export function quoteOf(html, re, max = 170) {
  const s = plain(html).split(/(?<=[a-z\d)”"]{2}[.!?]["”)]?) (?=["“(]?[A-Z])/).map((x) => x.trim()).find((x) => re.test(x)); if (!s) return '';
  const from = s.length > max ? s.lastIndexOf(', ', s.search(re)) + 1 : 0, rest = s.slice(from).trim(), cut = rest.length > max ? `${rest.slice(0, max).replace(/[\s,;:(]+\S*$/, '')} …` : rest;
  return `“${from ? '… ' : ''}${cut.replace(/[“”]/g, '"')}”`;
}
/** What applicants are to send. */
export const SEND = /\b(?:submit|upload|send|provide|e-?mail|complete|should include an?)\b.{0,240}\b(?:statements?|paragraphs?|r[eé]sum[eé]s?|CV|C\.\s?V\.|writing sample|transcripts?|application|bidding form|application materials)(?!\w)/i;
export const PLACES = new RegExp(`\\b(?:accept up to|(?:enrollment (?:is |will be )?)?(?:limited|capped) (?:to|at)) ${N} (?:law )?(?:students|participants)\\b`, 'i');
/** How many students it says it takes, or 0. */
export const placesIn = (html) => number(PLACES.exec(sure(plain(html)))?.[1] ?? '');
/** "meets a 10 to 15 minute walk from the Law School", "usually meets away from the Law School", or ''. */
export function awayOf(html) {
  const text = sure(plain(html)), walk = /\b(\d+)(?:-| to |–)(\d+)[- ]minute walk from the Law School/i.exec(text);
  return walk && /\bclasses\b[^.]{0,90}\bheld at\b/i.test(text) ? `meets a ${walk[1]} to ${walk[2]} minute walk from the Law School` : /\bclass will meet (?:in person )?(?:in the courtroom )?at (?!the (?:law school|same|posted)|SLB|\d+(?::|\s?[ap]\.?m))/i.test(text) ? 'usually meets away from the Law School' : '';
}
const CLOSE = 20; // minutes
/** Two classes with little time between them, one of them away from the Law School: what class o has to say, or ''. text: (class) -> its description. */
export function walkTo(o, list, text) {
  const mine = awayOf(text(o));
  for (const x of list) {
    const theirs = awayOf(text(x)); if (!mine === !theirs) continue; // both there, or both at the school
    for (const [d, a, b] of o.m) for (const [e, c, f] of x.m) if (d && d === e) {
      const gap = a >= f ? a - f : c >= b ? c - b : CLOSE + 1; if (gap > CLOSE) continue;
      return `${a >= f ? `Starts ${gap} minutes after ${x.title} ends` : `Ends ${gap} minutes before ${x.title} starts`}${mine ? `, and ${mine}` : `, which ${theirs}`}`;
    }
  }
  return '';
}
