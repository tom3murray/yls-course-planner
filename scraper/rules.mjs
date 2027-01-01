// Is each degree rule still on Yale's own pages? Every rule the site counts with has the words that state it. While they are there, the rule was checked today.
// When they are gone, Yale has reworded or changed it: the site says so beside the rule, and the owner gets a note with what to read. Nothing changes by itself.
import { readFileSync } from 'node:fs';
const REG = 'https://law.yale.edu/about-yale-law-school/offices-services/registrar/';
export const PAGES = {
  bulletin: { name: 'the Bulletin', see: 'https://bulletin.yale.edu/bulletins/law/academic-requirements-and-options', urls: ['https://catalog.yale.edu/law/academic-requirements-options/', 'https://bulletin.yale.edu/bulletins/law/academic-requirements-and-options'] },
  grades: { name: 'the registrar’s page on grades', see: REG + 'grades-yale-law-school' },
  registration: { name: 'the registrar’s page on registration', see: REG + 'course-registration' },
};
const U = '(?:units?|credit hours?|credits?)';
// The numbers stand in data/degree-rules.json, and the page is searched for those of the newest class. So a rule is changed in one place.
const at = (f) => JSON.parse(readFileSync(new URL(f, import.meta.url), 'utf8')), published = () => ({ numbers: Object.fromEntries(Object.entries(at('../site/data/core.json').degree.numbers).map(([k, l]) => [k, { is: l.map(([, is]) => ({ is })) }])) });
const FILE = (() => { try { const f = at('../data/degree-rules.json'); if (f.numbers) return f; } catch {} return published(); })(), filled = (s) => s.replace(/\{(\w+)\}(?!\d)/g, (m, k) => FILE.numbers[k]?.is.at(-1).is ?? m);
/** id: [page, what it says in our words, the words on the page]. */
export const RULES = Object.fromEntries(Object.entries({
  total: ['bulletin', '{units} units to graduate', `\\b{units} (?:units|credit hours)`],
  after: ['bulletin', '{afterFirst} units after the first term', `at least {afterFirst} ${U}`],
  sched: ['bulletin', '{classroom} units in scheduled classes', `at least {classroom} of these`],
  term: ['bulletin', '{min} to {max} units a term', `(?:fewer|less) than {min} and no more than {max} units|{min} to {max} (?:units|credit hours)`],
  graded: ['bulletin', '{graded} graded units after the first term', `at least {graded} units of graded work`],
  second: ['bulletin', '{graded2} graded units in the second term', `at least {graded2} graded units must be taken in the second term`],
  first: ['bulletin', 'the five classes of the first term, {first} units', `five required courses in the first term \\({first} credit hours\\)`],
  exp: ['bulletin', '{exp} experiential units', `experiential courses? totaling at least {exp} credit hours`],
  pr: ['bulletin', 'a course in legal ethics or professional responsibility', `legal ethics (?:or|and) professional responsibility`],
  ccc: ['bulletin', 'two experiences in cross-cultural competency', `at least two educational experiences devoted to concerns about bias, cross-cultural competency`],
  paper: ['bulletin', 'one of two writing requirements before the penultimate term', `penultimate term unless they have completed one of the two writing requirements`],
  super: ['bulletin', '{research} units of supervised research and reading', `maximum of {research} of the {units} units`],
  groups: ['bulletin', '{groups} units of reading groups', `no more than {groups} of these {research} units`],
  outside: ['bulletin', '{outside} units from outside the Law School', `at most {outside} units of credit for such courses`],
  honors: ['grades', 'at most 40% Honors in classes of more than 15', `more than fifteen students are limited to 40 percent Honors`],
  small: ['grades', 'classes of 15 or fewer may be exempt', `fifteen or fewer students may be exempt`],
  waitlist: ['registration', 'the registrar keeps the waitlists', `waitlists are maintained by the registrar`],
}).map(([id, [page, what, re]]) => [id, [page, filled(what), filled(re)]]));
/** The Bulletin whose rules are all worded as we know them, by the year its fall is in: when its pages name exactly one school year, no later than this one. null otherwise, and then the last one we know stays. */
export function bulletinYear(texts, rules, day) {
  const named = new Set((texts.bulletin ?? []).flatMap((t) => [...t.matchAll(/\b(20\d\d)\s*[-–—\/]\s*(?:20)?(\d\d)\b/g)].filter((m) => +m[2] === (+m[1] + 1) % 100).map((m) => +m[1]))), [y] = named;
  return named.size === 1 && y <= +day.slice(0, 4) && Object.entries(RULES).every(([id, [page]]) => page !== 'bulletin' || rules[id]?.ok) ? y : null;
}
const flat = (s) => s.replace(/[’‘]/g, "'").replace(/\s+/g, ' ');
/** Is this text the page we mean? A sign-in page, an error page, an empty shell or a page that lost most of its rules at once says nothing about any rule. */
export const isPage = (id, text) => { const t = flat(text), mine = Object.values(RULES).filter((r) => r[0] === id); return t.length > 1500 && { bulletin: /units of|credit hours/i, grades: /honors/i, registration: /waitlist/i }[id].test(t) && (mine.length < 4 || mine.filter((r) => new RegExp(r[2], 'i').test(t)).length >= mine.length / 2); };
/** texts: {page: [plain text of each address that answered]}. prev: {id: {ok, since}}. -> the same for today. A page that did not answer changes nothing. */
export function checkRules(texts, prev = {}, day) {
  const out = {}; for (const [id, [page, , re]] of Object.entries(RULES)) {
    const all = (texts[page] ?? []).map(flat).filter((t) => t.length > 1500), was = prev[id]; if (!all.length) { if (was) out[id] = was; continue; }
    out[id] = all.every((t) => new RegExp(re, 'i').test(t)) ? { ok: 1 } : { ok: 0, since: was?.since ?? day };
  } return out;
}
