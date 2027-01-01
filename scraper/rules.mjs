// Is each degree rule still on Yale's own pages? Every rule the site counts with has the words that state it. While they are there, the rule was checked today.
// When they are gone, Yale has reworded or changed it: the site says so beside the rule, and the owner gets a note with what to read. Nothing changes by itself.
const REG = 'https://law.yale.edu/about-yale-law-school/offices-services/registrar/';
export const PAGES = {
  bulletin: { name: 'the Bulletin', see: 'https://bulletin.yale.edu/bulletins/law/academic-requirements-and-options', urls: ['https://catalog.yale.edu/law/academic-requirements-options/', 'https://bulletin.yale.edu/bulletins/law/academic-requirements-and-options'] },
  grades: { name: 'the registrar’s page on grades', see: REG + 'grades-yale-law-school' },
  registration: { name: 'the registrar’s page on registration', see: REG + 'course-registration' },
};
const U = '(?:units?|credit hours?|credits?)';
/** id: [page, what it says in our words, the words on the page]. */
export const RULES = {
  total: ['bulletin', '83 units to graduate', `\\b83 (?:units|credit hours)`],
  after: ['bulletin', '66 units after the first term', `at least 66 ${U}`],
  sched: ['bulletin', '64 units in scheduled classes', `at least 64 of these`],
  term: ['bulletin', '12 to 16 units a term', `(?:fewer|less) than 12 and no more than 16 units|12 to 16 (?:units|credit hours)`],
  graded: ['bulletin', '51 graded units after the first term', `at least 51 units of graded work`],
  second: ['bulletin', '9 graded units in the second term', `at least 9 graded units must be taken in the second term`],
  first: ['bulletin', 'the five classes of the first term, 17 units', `five required courses in the first term \\(17 credit hours\\)`],
  exp: ['bulletin', '6 experiential units', `experiential courses? totaling at least 6 credit hours`],
  pr: ['bulletin', 'a course in legal ethics or professional responsibility', `legal ethics (?:or|and) professional responsibility`],
  ccc: ['bulletin', 'two experiences in cross-cultural competency', `at least two educational experiences devoted to concerns about bias, cross-cultural competency`],
  paper: ['bulletin', 'one of two writing requirements before the penultimate term', `penultimate term unless they have completed one of the two writing requirements`],
  super: ['bulletin', '10 units of supervised research and reading', `maximum of 10 of the 83 units`],
  groups: ['bulletin', '4 units of reading groups', `no more than 4 of these 10 units`],
  outside: ['bulletin', '12 units from outside the Law School', `at most 12 units of credit for such courses`],
  honors: ['grades', 'at most 40% Honors in classes of more than 15', `more than fifteen students are limited to 40 percent Honors`],
  small: ['grades', 'classes of 15 or fewer may be exempt', `fifteen or fewer students may be exempt`],
  waitlist: ['registration', 'the registrar keeps the waitlists', `waitlists are maintained by the registrar`],
};
const flat = (s) => s.replace(/[’‘]/g, "'").replace(/\s+/g, ' ');
/** texts: {page: [plain text of each address that answered]}. prev: {id: {ok, since}}. -> the same for today. A page that did not answer changes nothing. */
export function checkRules(texts, prev = {}, day) {
  const out = {}; for (const [id, [page, , re]] of Object.entries(RULES)) {
    const all = (texts[page] ?? []).map(flat).filter((t) => t.length > 1500), was = prev[id]; if (!all.length) { if (was) out[id] = was; continue; }
    out[id] = all.every((t) => new RegExp(re, 'i').test(t)) ? { ok: 1 } : { ok: 0, since: was?.since ?? day };
  } return out;
}
