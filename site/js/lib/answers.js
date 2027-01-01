// A search that asks how things work and not for a course: "when can i add classes", "waitlist", "take-home". Which page answers it, and the answer in a line. Pure, no DOM.
import { date, termLabel } from './format.js';
import { TERM_DATES } from './dates.js';
import { stageLine } from './bids.js';
import { MAY_BEGIN } from './clinics.js';
import { regularWords } from './regular.js';

const clean = (q) => String(q ?? '').slice(0, 200).toLowerCase().replace(/['’]/g, '').replace(/[^a-z0-9]+/g, ' ').trim();
const HOW = '(?:when|how|where|can|may|do)\\b.*\\b', CLASS = '(?:a |my |your |the |some |more )?(?:class|classes|course|courses)';
const ASKS = [
  ['bar', `^(?:when|how|what|which|where|can|do|does|is|are)?\\b.*\\bbar (?:exams?|examinations?|admissions?|applications?|prep\\w*|review|requirements?|eligib\\w*|passage|rules?|class|classes|courses?)\\b|^(?:the )?(?:(?:new york|ny|nys|new york state|california|ca|connecticut|ct|massachusetts|ma|texas|tx|florida|illinois|dc|new jersey|nj|state|uniform) )?bar$|\\badmi(?:ssion|tted) to (?:the |practice)|^(?:sit|sitting|study|studying) for the bar$`],
  ['clinic', `^(?:1ls?|first years?) clinics?$|^clinics? (?:for |as a )?(?:1ls?|first years?)$|^${HOW}(?:1ls?|first years?)\\b.*\\bclinics?$|^${HOW}clinics?\\b.*\\b(?:1ls?|first years?)$`],
  ['exam', `\\btake ?home\\b|\\bself scheduled\\b|^(?:final )?(?:exams?|finals) (?:dates?|days?|periods?|schedules?|times?|weeks?)$|^(?:when|how)\\b.*\\b(?:exams?|finals)$`],
  ['need', `^(?:(?:yls|jd|degree|graduation|[123]ls?|first year|second year|third year|course|credit|unit) )*requirements?$|^requirements? (?:for|to)\\b.*\\b(?:graduat\\w*|degree|jd|[123]ls?)$|^(?:how many|what)\\b.*\\b(?:graduate|graduation|units|credits|requirements?|required)\\b`],
  ['bid', `^(?:what|when|how)\\b.*\\bwait ?list|^(?:the )?wait ?(?:ing )?list(?:s|ed)?$|^add(?: and| or)? drop(?: (?:period|dates?|deadline))?$|^(?:course |class )?(?:bids?|bidding|registration|preregistration|enrollment|course selection)(?: (?:dates?|deadline|period|results?))?$|^(?:add|adding|drop|dropping|register|enroll|sign up)(?: for)?(?: ${CLASS})?$|^${HOW}(?:add|drop|register|enroll|bid|bidding|sign up|get into|get in|get off|waitlist|waitlisted|wait list|registration)\\b`],
].map(([k, re]) => [k, new RegExp(re)]);
/** What the registrar's office says of bar forms, and its questions and answers for New York. Read on January 1, 2027. */
const BAR = 'https://law.yale.edu/about-yale-law-school/offices-services/registrar/transcripts-verification-and-bar-forms';
/** What a search asks about: 'bar', 'clinic', 'exam', 'need', 'bid', or ''. */
export const asksAbout = (q) => { const t = clean(q); return (t && ASKS.find(([, re]) => re.test(t))?.[0]) || ''; };
const exams = (D) => { const [a, b] = TERM_DATES[D.next]?.exams ?? [], far = { month: 'long', day: 'numeric' }; return a ? `${termLabel(D.next)} exams are ${date(a, far)} to ${a.slice(0, 7) === b.slice(0, 7) ? +b.slice(8) : date(b, far)}. ` : ''; };
/** -> {k, title, text, href}: the page and what it says now, or null for a search that is for courses. An answer about exams leaves the descriptions to be read, since a few of them name a take-home exam. */
export function answerTo(q, D, k = asksAbout(q)) {
  const now = stageLine(D.next), x = { bid: () => ['Bidding and add/drop', /\bwait/i.test(q) && !/^(Bidding (runs|is open)|Add\/drop ended)/.test(now) ? 'What to do if you are on a waitlist' : now, '#/bid'], bar: () => ['Bar exam and admission', 'Each state sets its own rules, and this planner does not check them. Ask the registrar', BAR], clinic: () => [MAY_BEGIN, 'See how to get into one', '#/bid'], need: () => ['Degree requirements', 'My plan shows what you still need', '#/plan'],
    exam: () => ['Classes with an exam', `${exams(D)}Each class says if you choose the day. The catalog does not mark take-home exams.`, '#/next/work=exam'] }[k]?.();
  return x ? { k, title: x[0], text: /\. /.test(x[1]) ? x[1] : x[1].replace(/\.$/, ''), href: x[2] } : null;
}
/** A course by its whole name that the next term does not have: "property" in a spring, which finds only its neighbors. Like answerTo(). */
export function notNow(q, D) {
  const t = clean(q).replace(/ law$/, ''), g = [...D.group.values()].find((x) => clean(x.title).replace(/ law$/, '') === t); if (!t || !g?.off.length || g.off.some((o) => o.t === D.next)) return null;
  const often = regularWords(g, D); return { k: 'not', title: g.title, text: `Not offered in ${termLabel(D.next)}${often ? `. ${often}` : ''}`, href: `#/course/${encodeURIComponent(g.id)}` };
}
