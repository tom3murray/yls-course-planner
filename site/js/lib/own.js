// Work that is not a class in the catalog: a paper or a reading with a professor, an externship, a journal, moot court, a course elsewhere. What to call it, how to find it, and what the rules allow.
// The rules themselves are in requirements.js (RULES, audit). Pure, no DOM.
import { audit, RULES as R, visitRule } from './requirements.js';
import { edit } from './nextterm.js';
import { termLabel } from './format.js';
import { UNDECIDED } from './store.js';

// kind: a key of KINDS in planops.js, or 'away'. words: what a student types. line: what it is. u: units to start with. rule: what counts at most, said before anything is added.
export { UNDECIDED };
const supervised = () => `At most ${R.research} units of supervised work and reading groups count, and ${R.researchTerm} of supervised work in a term. More than ${R.oneProf} with one professor needs the registrar’s permission.`;
const elsewhere = () => `At most ${R.outside} units from outside the Law School count, ordinarily one course a term. They are graded as at the Law School. None can be one of your two papers.`;
export const OWN = {
  research: { title: 'Supervised research', line: 'A paper with a professor of your choice', u: 3, get rule() { return supervised(); }, words: ['supervised research', 'supervised writing', 'supervised paper', 'supervised analytic writing', 'independent research', 'independent study', 'independent writing', 'independent paper', 'research with a professor', 'paper with a professor', 'research paper', 'substantial paper'] },
  reading: { title: 'Supervised reading', line: 'Readings with a professor of your choice', u: 2, get rule() { return `At most ${R.readingTerm} units of supervised reading in a term. At most ${R.research} units of supervised work and reading groups count.`; }, words: ['supervised reading', 'independent reading', 'independent study'] },
  student: { title: '', line: 'Student activity', u: 1, get rule() { return `At most ${R.student} ungraded units of journals, moot court and other student activities count.`; }, words: ['moot court', 'mock trial', 'trial competition', 'journal', 'law journal', 'law review'] },
  field: { title: 'Externship', line: 'One that is not in our list', u: 3, get rule() { return `It does not count toward the ${R.classroom} units in regular classes. Ask the registrar how many units it can have and how it is graded. Until you know, we count it as credit/fail.`; }, words: ['externship', 'field placement', 'fieldwork'] },
  outside: { title: '', line: 'At Yale, in another school or department', u: 3, get rule() { return elsewhere(); }, words: ['outside the law school', 'outside course', 'course outside the law school', 'non law course', 'another school', 'graduate school', 'business school', 'school of management', 'som course', 'yale college', 'cross registration'] },
  language: { title: '', line: 'Outside the Law School', u: 3, get rule() { return `At most ${R.language} units of language study count. ${elsewhere()}`; }, words: ['foreign language', 'language class', 'language course'] },
  visit: { title: 'Semester at another law school', line: '', get u() { return R.min; }, get rule() { return visitRule(); }, words: [] }, // a search leads to `away`, which asks with or without units
  group: { title: '', line: '', u: 1, get rule() { return `At most ${R.groups} units of reading groups count.`; }, words: [] },
  class: { title: '', line: 'Hold the units until you choose classes', u: 3, rule: '', words: ['electives', 'undecided', 'not decided yet', 'not chosen yet', 'any course', 'any class', 'placeholder'] },
  away: { title: 'A term away', line: 'On leave, or for units at another law school', words: ['another law school', 'other law school', 'visiting student', 'away', 'semester away', 'term away', 'year away', 'abroad', 'study abroad', 'semester abroad', 'leave of absence', 'semester off'] }, // no work: components/dates.js asks which term
};
/** One line about it in a list of search results. */
export const KIND_LINE = (kind) => OWN[kind].line;
const TONGUE = /^(arabic|chinese|mandarin|french|german|hebrew|italian|japanese|korean|latin|portuguese|russian|spanish)( language| class| course)?$/; // alone: "Chinese law" is not a language class
const clean = (q) => q.toLowerCase().replace(/[^a-z]+/g, ' ').trim();
/** What a search means besides the catalog: [{kind, title}], best first. Four letters are enough, and more words than ours do no harm ("supervised research with Amy Chua"). */
export function ownMatches(q) {
  const t = clean(q); if (t.length < 4) return [];
  return Object.entries(OWN).flatMap(([kind, x]) => { const w = x.words.find((p) => p === t) ?? x.words.find((p) => p.startsWith(t) || ` ${t} `.includes(` ${p} `) || ` ${t} `.includes(` ${p}s `)) ?? (kind === 'language' ? TONGUE.exec(t)?.[1] : null); return w ? [{ kind, title: x.title || (kind === 'class' ? UNDECIDED : kind === 'outside' ? 'Course outside the Law School' : w[0].toUpperCase() + w.slice(1)) }] : []; });
}
/** What adding `entry` to `term` would run into: sentences, in the words the plan would use after it. It asks audit() before and after, so a warning never comes only once the work is there. '' term: no term yet, so no limit is touched. */
const SECOND = /second term needs/; // short of graded units before and after: adding this is no reason to say so
export function runsInto(entry, term, state, D) {
  if (!/^\d/.test(term)) return []; const next = structuredClone(state); edit(next, term, D, (l) => { l.push({ ...entry }); });
  const [a, b] = [audit(state, D), audit(next, D)], of = (x) => x.terms.find((t) => t.code === term)?.warnings ?? [], was = new Set(of(a));
  const over = b.items.filter((i) => i.status === 'over' && i.text !== a.items.find((x) => x.id === i.id)?.text).map((i) => i.text), all = of(b).filter((w) => !was.has(w) && !/-unit minimum/.test(w) && !(SECOND.test(w) && [...was].some((x) => SECOND.test(x))));
  const d = b.items.find((i) => i.id === 'writingdeadline'), first = ['saw', 'sp'].includes(entry.tag) && d?.status === 'short' && term >= d.pen ? [`One of your two papers is due by ${d.due}. ${termLabel(term)} is too late for the first.`] : [];
  return [...first, ...over, ...all];
}
/** The state with this work in its term. */
export const withOwn = (entry, term, state, D) => { if (!/^\d/.test(term)) return state; const s = structuredClone(state); edit(s, term, D, (l) => { l.push({ ...entry }); }); return s; };
