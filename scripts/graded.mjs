// What a class asks for, where its description says more than the catalog's own field: an exam the field leaves out, a paper in the place of one, papers of a class whose field is empty.
// The words are the catalog's own ("Exam Required", "Exam with Paper Option"), so every page, filter and count reads one answer in `ev`. What the field said stays beside it in `evc`, and the class details name both.
// Precision matters more than recall: an exam that is denied, an exam period, the "examination of" a subject, a paper for an extra unit or one that somebody else wrote is none.
// `node scripts/relations.mjs graded` prints every class that changes, with its sentence, for review by eye.
import { denies } from '../site/js/lib/denies.js';
const DENIED = /(?:\b(?:no|not|nor|neither|never|cannot|without|instead of|in lieu of|in place of|rather than)\b|n['’]t\b)[^.;]{0,60}\b(?:exam|test)|\bexam(?:ination)?s?\b[^.;,]{0,40}(?:\b(?:not|never|no longer|waived|unnecessary)\b|n['’]t\b)|\bbar exam|\b(?:replac|substitut|eliminat|drop|excus|opposed to|unlike|optional|takes? the place|mock)|\b(?:an)?other (?:class|course)|\bformerly\b/i;
const EXAM = /\b(?:final|take-?home|self-scheduled|closed-book|open-book|in-person|written|short) (?:[\w-]+ )?exam(?:ination)?s?\b(?! of\b| period)|\bexam(?:ination)? (?:is )?required\b|\b(?:take|complete|sit for) (?:an?|the) (?:[\w-]+ )*exam(?:ination)?\b(?! of\b| period)|\btake tests\b/i;
const CHOICE = /\bpapers?\b[^.;]{0,40}\bor\b[^.;]{0,40}\bexam|\bexam(?:ination)?\b[^.;]{0,20}\bor\b[^.;]{0,20}\bpaper|\bfor (?:\d|one|two|three) (?:units|credits)\b[^.;]{0,30}\btake an exam/i; // the last: an exam for the fewer units, a paper for more
const EXTRA = /\boptional\b|\b(?:additional|extra|third|second) (?:course )?(?:units?|credits?)\b|\b(?:may|can|could|opportunity|option|wish(?:es|ing)?|seeking|elect|instead)\b/i; // a paper only for who wants it
const ASKED = /\b(?:requir|must\b|will\b[^.;]{0,90}\b(?:write|submit|produce|complete|include)\b|will be (?:a series|asked|expected)|are (?:to|expected to) (?:submit|write)|based on)|^(?:weekly|brief|short|several)\b/i;
const SMALL = /\b(?:short|brief|reaction|reflection|response)\b[^.;]{0,30}\b(?:papers?|essays?)\b|\breading responses\b|\b(?:one|1)[- ](?:to[- ]two[- ]|2[- ])?page\b[^.;]{0,20}\bpapers?\b/i;
const LONG = /\b(?:final|research|term|seminar|scholarly|course) papers?\b|\b\d+[- ]?(?:to |- ?)?\d* ?-?page (?:essay|paper)\b|\bpapers \(~?\d+ pages\)|\bsubmit a paper\b/i;
const OTHER = /\b(?:writing|written|short|research) (?:assignments?|exercises)\b|\bwritten, problem-focused assignments\b|\bproblem sets\b|\bfinal project\b|\b(?:research|legal|five-page) memos?\b|\bthought piece\b|\bassignments will comprise\b|\bfinal (?:in-class )?presentation\b|\bdouble-spaced writing\b|\bdrafts of a\b|\bin place of a final exam\b/i, NO_TASK = /prerequisite|project teams|\blearn how\b|outside of/i; // the work of a clinic, or what a class is about

const rest = (s) => s.replace(/\b(?:no|not an?|without(?: an?)?|instead of(?: an?)?|in place of(?: an?)?) (?:(?:paper|essay)s? (?:or|and|nor) )?(?:[\w-]+ ){0,2}(?:exam(?:ination)?|test)s?\b(?: (?:or|and|nor) (?:an? )?(?:[\w-]+ ){0,2}(?:paper|essay)s?\b)?/gi, ''); // "No final exam, but a paper": what it says of the other work
const split = (html) => (html ?? '').replace(/<br\s*\/?>/gi, '. ').replace(/<[^>]+>/g, ' ').replace(/&nbsp;|&#160;/g, ' ').replace(/&amp;/g, '&').replace(/\s+/g, ' ').replace(/\.(?: ?\.)+/g, '.').trim().split(/(?<=[.;!?])\s+/);
/** html: the description. ev: the catalog's field. -> {ev?, other?, why}: the whole answer when it differs from the field; other: 1 for graded work that is neither exam nor paper, where nothing else is said. */
export function gradedBy(html, ev = '') {
  const sentences = split(html), field = /not applicable/i.test(ev) ? '' : ev, exam = sentences.find((s) => EXAM.test(s) && !DENIED.test(s)), choice = exam && CHOICE.test(exam), must = sentences.map(rest).filter((s) => ASKED.test(s) && !denies(s));
  const long = must.find((s) => LONG.test(s) && !EXTRA.test(s) && !/\bnot an? /i.test(s)), small = must.find((s) => SMALL.test(s) && !/\bno paper\b/i.test(s)), to = (x, why) => (x === field ? {} : { ev: x, why });
  if (/paper option/i.test(field)) { const extra = sentences.find((s) => /\boptional\b/i.test(s) && /\bpaper\b/i.test(s) && /\badditional credit/i.test(s)); return extra && sentences.some((s) => /^exam required/i.test(s)) ? to('Exam Required', extra) : {}; }
  if (/exam/i.test(field)) return choice && !/and paper/i.test(field) ? to('Exam with Paper Option', exam) : !/paper/i.test(field) && !exam && long ? to('Exam and Paper Required', long) : {};
  if (exam) return to(choice ? 'Exam with Paper Option' : /response/i.test(field) || (!field && small) ? 'Exam and Short Papers Required' : field ? 'Exam and Paper Required' : 'Exam Required', exam);
  if (field) return {};
  if (long || small) return to(long ? 'Paper Required' : 'Multiple/Short Response Papers', long ?? small);
  const other = sentences.find((s) => OTHER.test(s) && !NO_TASK.test(s) && !denies(rest(s))); return other ? { other: 1, why: other } : {};
}
