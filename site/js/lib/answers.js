// A search that asks how things work and not for a course: "when can i add classes", "waitlist", "when do classes start". Which page answers it, and the answer in a line. Pure, no DOM.
import { date, nextTermCode, seasonOf, termLabel } from './format.js';
import { TERM_DATES } from './dates.js';
import { datesFor, situations, stageLine } from './bids.js';
import { GRADES, GRADING_DAYS } from './creditfail.js';
import { MAY_BEGIN } from './clinics.js';
import { regularWords } from './regular.js';

const clean = (q) => String(q ?? '').slice(0, 200).toLowerCase().replace(/['’]/g, '').replace(/[^a-z0-9]+/g, ' ').trim();
const ASK = '^(?:what|whats|when|whens|how|hows|where|wheres|which|who|why|can|could|may|do|does|is|are|am|will|should|must|if|i|im|ive|need|want|explain)\\b.*', FIRST = '(?:1ls?|first years?)', CF = '(?:credit no credit|credit(?: or)? fail|pass(?: or)? fail|pass no pass)', WAIT = '\\bwait ?(?:ing )?list(?:s|ed|ing)?\\b';
// The first that fits answers. A question begins like one (ASK) or names the thing by itself. What asks for a list of classes ("which classes have a paper") is not a question about how things work.
const ASKS = [
  ['bar', `^(?:when|how|what|which|where|can|do|does|is|are)?\\b.*\\bbar (?:exams?|examinations?|admissions?|applications?|prep\\w*|review|requirements?|eligib\\w*|passage|rules?|class|classes|courses?)\\b|^(?:the )?(?:(?:new york|ny|nys|new york state|california|ca|connecticut|ct|massachusetts|ma|texas|tx|florida|illinois|dc|new jersey|nj|state|uniform) )?bar$|\\badmi(?:ssion|tted) to (?:the |practice)|^(?:sit|sitting|study|studying) for the bar$`],
  ['seats', `\\b(?:free|open|available|empty) (?:seats?|spots?|places?)\\b|\\b(?:seats?|spots?)(?: are| is)?(?: still)? (?:available|left|open|free)\\b`],
  ['wait', `${WAIT}|\\b(?:class|classes|course|courses)\\b.*\\bfull$|^full (?:class|classes|course|courses)$|${ASK}\\bget off\\b`],
  ['first', `^${FIRST} clinics?$|^clinics? (?:open |available )?(?:for |as an? |to )?${FIRST}$|${ASK}${FIRST}\\b.*\\bclinics?\\b|${ASK}\\bclinics?\\b.*\\b${FIRST}\\b`],
  ['clinic', `^(?:how|when|can|could|may|do|am|is it|should|i want|i need)\\b(?!.*\\bdrop).*\\bclinics?\\b|^clinics? (?:applications?|deadlines?|bidding|dates?)$|^(?:apply|applying|application|applications|get|getting)\\b.*\\bclinics?$`],
  ['list', `^(?:what|which)(?: (?:class|classes|course|courses))\\b.*(?:\\bpapers?$|\\b(?:no|not|without)\\b.*\\b(?:exams?|finals)$)`],
  ['cflist', `^(?:what|which) (?:class|classes|course|courses)\\b.*\\b${CF}$`],
  ['cf', `${ASK}\\b${CF}\\b(?! (?:class|classes|course|courses)$)|\\b${CF} (?:deadlines?|dates?|units?|credits|limits?|options?|rules?|policy|form|requests?)$|^(?:change|switch|take|taking)\\b.*\\b${CF}$`],
  ['days', `\\b(?:first|last) day of (?:the )?(?:spring |fall )?(?:class|classes|semester|term|school|instruction)$|^when\\b.*\\b(?:class|classes|semester|term|school|spring|fall)\\b.*\\b(?:start|starts|begin|begins|end|ends|over|finish|resume)\\b|^(?:start|end|beginning) of (?:the )?(?:spring |fall )?(?:class|classes|semester|term)$|^(?:when (?:is|does) )?(?:the )?(?:spring|fall|winter|thanksgiving) (?:break|recess)(?: (?:dates?|start|begin|end))?$|^(?:academic|school|yls|semester|term) calendar$|^(?:when is )?(?:the )?reading (?:period|week)$|^(?:important|key|semester|term|class|spring|fall) dates$`],
  ['exam', `\\btake ?home\\b|\\bself scheduled\\b|^(?:final )?(?:exams?|finals) (?:dates?|days?|periods?|schedules?|times?|weeks?)$|^(?:when|how|do i|will i|what|which|where)\\b(?!.*\\b(?:no|not|without)\\b).*\\b(?:exams?|finals|exam period)$|^how do (?:the )?(?:exams|finals) work$`],
  ['paper', `^(?:a |the )?(?:substantial papers?|saw|supervised analytic writing)$|\\b(?:writing|paper) requirements?\\b|^(?:what|whats|when|how|who|do|does|is|can|should|must|need)\\b(?!.*\\b(?:class|classes|course|courses)\\b).*\\b(?:papers?|saw|supervised analytic writing|analytic writing)\\b`],
  ['honors', `^honors(?: (?:grades?|limits?|cap))?$|^(?:the )?(?:grades?|grading(?: (?:system|scale|policy|curve))?|low pass|curve|gpa|class rank)$|^(?:what|whats|how|is|are|do|does|explain)\\b(?!.*\\b(?:class|classes|course|courses)\\b).*\\b(?:honors|grades?|grading|low pass|curve|curved|gpa|ranked)\\b`],
  ['bid', `^(?:the )?(?:last day|deadlines?|too late|late|how|when|dates?)\\b.*\\b(?:add|adding|drop|dropping|bid|bidding|register|registration|enroll|switch|swap)\\b`],
  ['need', `^(?:(?:yls|jd|degree|graduation|[123]ls?|first year|second year|third year|course|credit|unit) )*requirements?$|^requirements? (?:for|to)\\b.*\\b(?:graduat\\w*|degree|jd|[123]ls?)$|^(?:how many|what)\\b(?!.*\\b\\d (?:unit|credit)s?\\b).*\\b(?:graduate|graduation|units|credits|requirements?|required)\\b|^how many (?:classes|courses)(?:$|\\b.*\\b(?:i|take|1ls?|semester|term)\\b)|^(?:max|maximum|min|minimum)(?: number of)? (?:units?|credits?|classes|courses|course ?load)\\b|^(?:do|does|what do|what does|what|which)\\b.*\\b(?:have to|need to|must|should|supposed to)\\b.*\\btake\\b|^(?:can i|when (?:do|can|will) i) graduat\\w*`],
  ['bid', `^drop(?:ping)? (?:a |my |the )?clinics?$|^add(?: and| or)? drop(?: (?:period|dates?|deadline))?$|^(?:course |class )?(?:bids?|bidding|registration|preregistration|enrollment|course selection)(?: (?:dates?|deadline|period|results?))?$|^(?:add|adding|drop|dropping|register|enroll|sign up)(?: for)?(?: (?:a |my |your |the |some |more )?(?:class|classes|course|courses))?$|^(?:add|drop|registration|enrollment|bid|bidding) (?:deadlines?|dates?)$|${ASK}\\b(?:add|adding|drop|dropping|register|registration|enroll|bid|bids|bidding|sign up|get into|get in|swap|switch|change my (?:schedule|classes))\\b`],
].map(([k, re]) => [k, new RegExp(re)]);
const REG = 'https://law.yale.edu/about-yale-law-school/offices-services/registrar/';
/** What the registrar's office says of bar forms, and its questions and answers for New York. Read on January 1, 2027. */
const BAR = REG + 'transcripts-verification-and-bar-forms';
/** What a search asks about: one of the keys above, or ''. */
export const asksAbout = (q) => { const t = clean(q); return (t && ASKS.find(([, re]) => re.test(t))?.[0]) || ''; };
const FAR = { month: 'long', day: 'numeric' }, span = (a, b) => `${date(a, FAR)} to ${a.slice(0, 7) === b.slice(0, 7) ? +b.slice(8) : date(b, FAR)}`;
const exams = (D) => { const [a, b] = TERM_DATES[D.next]?.exams ?? []; return a ? `${termLabel(D.next)} exams are ${span(a, b)}. ` : ''; };
/** When classes run, by the official calendar. A break is named where the days without class are one week in a row. */
function days(t, q) {
  const x = TERM_DATES[t]; if (!x) return 'The YLS calendar has the dates'; const off = x.noClass, one = off.length > 1 && (Date.parse(off.at(-1)) - Date.parse(off[0])) / 864e5 === off.length - 1;
  return `${span(x.start, x.end)}.${one ? ` No classes ${span(off[0], off.at(-1))}.` : /\b(break|recess)\b/.test(q) ? ' The YLS calendar names the breaks.' : ''} Exams ${span(...x.exams)}.`;
}
/** -> {k, title, text, href}: the page and what it says now, or null for a search that is for courses. Only an answer about exams leaves the descriptions to be read (`reads`), since a few of them name a take-home exam. */
export function answerTo(q, D, k = asksAbout(q)) {
  const now = stageLine(D.next), held = situations(D.next).length > 0, last = GRADING_DAYS[D.next], other = { fall: 'spring', spring: 'fall' }[seasonOf(D.next)], on = new RegExp(`\\b${other}\\b${other === 'fall' ? '|thanksgiving' : ''}`).test(clean(q)) ? nextTermCode(D.next) : D.next, add = datesFor(D.next).find((d) => d.id === 'adddrop'); // held: results are out, and Bidding says what to do in each case
  const x = { bid: () => /\bdrop/.test(clean(q)) && /\b(?:clinics?|fieldwork|externships?)\b/.test(clean(q)) ? ['Dropping a clinic', 'Most clinics cannot be dropped once you enroll. The details of each one say so', '#/bid/clinic'] : ['Bidding and add/drop', held && /\b(last day|deadlines?|late|drop|dropping)\b/.test(clean(q)) ? `The last day to add or drop is ${add.approx ? 'about ' : ''}${date(add.end, FAR)}` : now, '#/bid'], seats: () => ['Free seats', 'YLS:Courses shows them after you sign in. This site cannot see them', '#/bid'], wait: () => (held ? ['If a class is full, or you are on its waitlist', /\bclinic/.test(clean(q)) ? 'Clinics keep their own waitlists, so ask there' : 'If you are on it, wait for an email that offers you a place. You normally have 24 hours to answer', '#/bid/wait'] : ['Bidding and add/drop', now, '#/bid']), bar: () => ['Bar exam and admission', 'Each state sets its own rules, and this planner does not check them. Ask the registrar', BAR],
    first: () => [MAY_BEGIN, 'See how to get into one', held ? '#/bid/clinic' : '#/bid'], clinic: () => ['How to get into a clinic', held ? 'Bidding is over, so ask the clinic if a place is free' : now, held ? '#/bid/clinic' : '#/bid'],
    need: () => ['Degree requirements', `${/^(how many|max|min)/.test(clean(q)) ? '83 units to graduate, and 12 to 16 each term. ' : ''}My plan shows what you still need`, '#/plan'], paper: () => ['Two papers for the degree', 'Supervised Analytic Writing and a Substantial Paper. My plan shows what you still need', '#/plan'],
    cf: () => ['Credit/fail', `To change a graded class, ask the registrar${last ? `, by ${date(last, FAR)} for ${termLabel(D.next)}` : ''}. My plan shows how many units you have left`, '#/plan'],
    honors: () => ['Grades', `${GRADES} The registrar explains them`, REG + 'grades-yale-law-school'], days: () => [`${termLabel(on)} classes`, days(on, clean(q)), TERM_DATES[on]?.source ?? REG + 'important-dates'],
    list: () => ['Classes with a paper', `See those of ${termLabel(D.next)}`, '#/next/work=noexam'], cflist: () => ['Credit/fail classes', `See those of ${termLabel(D.next)}`, '#/next/work=cf'],
    exam: () => ['Classes with an exam', `${exams(D)}Each class says if you choose the day. The catalog does not mark take-home exams.`, '#/next/work=exam'] }[k]?.();
  return x ? { k, title: x[0], text: /\. /.test(x[1]) ? `${x[1].replace(/\.$/, '')}.` : x[1].replace(/\.$/, ''), href: x[2], reads: k === 'exam' } : null;
}
/** A course by its whole name that the next term does not have: "property" in a spring, which finds only its neighbors. Like answerTo(). */
export function notNow(q, D) {
  const t = clean(q).replace(/ law$/, ''), g = [...D.group.values()].find((x) => clean(x.title).replace(/ law$/, '') === t); if (!t || !g?.off.length || g.off.some((o) => o.t === D.next)) return null;
  const often = regularWords(g, D); return { k: 'not', title: g.title, text: `Not offered in ${termLabel(D.next)}${often ? `. ${often}` : ''}`, href: `#/course/${encodeURIComponent(g.id)}` };
}
