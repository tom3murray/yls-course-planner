// The numbers of the degree, for the class a student entered with. They come with the course data, from data/degree-rules.json: a new number, a new requirement or a dropped one
// needs no change here. The numbers below are what the site knows before the data is there; a test keeps them equal to the file.
import { termLabel, yaleDay } from './format.js';
import { aboutHonors, came, ruleNews } from './dates.js';
import { RANGE } from './schedule.js';
const BASE = { units: 83, afterFirst: 66, classroom: 64, terms: 6, min: 12, max: 16, first: 17, pr: 2, exp: 6, saw: 3, sp: 2, graded: 51, graded2: 9, student: 5, research: 10, researchTerm: 6, readingTerm: 3, oneProf: 3, intensive: 12, intensiveGraded: 3, groups: 4, outside: 12, oneOutside: 4, language: 6, visit: 24, visitTerms: 2, transfer: 28, transferTerms: 4 };
const NONE = { numbers: {}, dropped: [], added: [] };
/** The rules in force for the student at hand: audit() sets them before it counts anything. */
export const RULES = { ...BASE };
export const useDegree = (f) => { came.degree = f; };
/** The oldest class still in school on its own course. A rule for new classes holds for a student whose first term we do not know only once it holds for this one, and so for everybody here. */
const oldest = () => { const d = yaleDay(); return `${d.slice(0, 4) - (d.slice(5, 7) < '08') - 2}03`; };
/** start: the first term, or null when it is not known. -> {numbers, off: requirements that do not hold, added: new ones that do}. */
export function degreeFor(start) {
  const s = start || oldest(), on = (from) => s >= from, numbers = { ...BASE }, file = came.degree ?? NONE; for (const [k, l] of Object.entries(file.numbers)) numbers[k] = l.filter(([from]) => on(from)).at(-1)?.[1] ?? l[0][1];
  return { numbers, off: new Set(file.dropped.filter(([, from]) => on(from)).map(([id]) => id)), added: file.added.filter((x) => on(x.from)) };
}
/** The Bulletin we count by, "2026-27", for a student who started under a later one. '' for everyone else. Their sums stand, but no page tells them that nothing is missing. */
export const olderRules = (start) => { const y = came.degree?.year; return y && start && +start.slice(0, 4) - !start.endsWith('03') > y ? `${y}-${String(y + 1).slice(2)}` : ''; };
/** THE ONE ANSWER to "may a page say that nothing is missing?", for every verdict on a plan. Not by rules that are older than the student's class, not while Yale says something of the degree that we do not know, and not when a new requirement is one this site cannot check. */
export const noVerdict = (start) => !!olderRules(start) || !!ruleNews.more || ruleNews.changed.some((x) => !aboutHonors(x)) || degreeFor(start).added.some((x) => !x.titles);
/** What to say beside numbers that may not be the student's. '' when they are. */
export const doubtWords = (start) => (olderRules(start) ? `These are the rules of the ${olderRules(start)} Bulletin. Yours may differ. ` : ruleNews.more || ruleNews.changed.some((x) => !aboutHonors(x)) ? 'Yale has changed what it says about the degree, and this site does not know of it yet. ' : '');
/** Puts the rules of a class in force, and returns them. */
export function useClass(start) { const d = degreeFor(start); Object.assign(RULES, d.numbers); RANGE.min = RULES.min; RANGE.max = RULES.max; return d; }
const MEANS = { units: 'units to graduate', afterFirst: 'units after the first term', classroom: 'units in regular classes', terms: 'terms in residence', min: 'units in a term at least', max: 'units in a term at most', graded: 'graded units', graded2: 'graded units in the second term', exp: 'experiential units', research: 'units of research and reading at most', groups: 'units of reading groups at most', outside: 'units outside the Law School at most', student: 'ungraded student-directed units at most', pr: 'units of professional responsibility', saw: 'units of Supervised Analytic Writing', sp: 'units of the Substantial Paper' };
const DROPPED = { crim: 'Criminal Law', pr: 'Professional responsibility', exp: 'Experiential units', ccc: 'Cross-cultural competency', saw: 'Supervised Analytic Writing', sp: 'The Substantial Paper', graded2: 'Graded units in the second term', graded: 'Graded units', classroom: 'Units in regular classes', afterfirst: 'Units after the first term', terms: 'Six terms in residence' };
/** What a plan was last checked with, small enough to keep: {n: numbers, off, add}. */
export const degreeStamp = (start) => { const { numbers, off, added } = degreeFor(start); return { n: numbers, off: [...off].sort(), add: added.map((x) => x.id) }; };
/** What is different for this student since then, one sentence each. [] when nothing is. */
export function degreeNews(was, start) {
  if (!was?.n) return []; const now = degreeFor(start), of = start ? ` for students who started in ${termLabel(start)}` : '', cap = (t) => t[0].toUpperCase() + t.slice(1), out = [];
  for (const [k, v] of Object.entries(now.numbers)) if (MEANS[k] && was.n[k] !== undefined && was.n[k] !== v) out.push(`${cap(MEANS[k])}: now ${v}, before ${was.n[k]}.`);
  for (const id of now.off) if (!was.off?.includes(id)) out.push(`${DROPPED[id]}: no longer required.`); for (const id of was.off ?? []) if (!now.off.has(id)) out.push(`${DROPPED[id] ?? 'A requirement'}: required again.`);
  for (const x of now.added) if (!was.add?.includes(x.id)) out.push(`New requirement: ${x.title}.`); return out.length ? [`The degree rules${of} changed.`, ...out] : [];
}
