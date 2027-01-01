// The one quiet line on the Schedule page: what is due this term, and only then what the degree needs over the years. Pure, no DOM.
import { audit, dueNow } from './requirements.js';
import { classChoices, offeringOf, readNext, sections, titleOf, isAway } from './planops.js';
import { counts } from './filters.js';
import { seasonOf, andList } from './format.js';

const n = (k, one) => `${k} ${one}${k === 1 ? '' : 's'}`, NAME = { crim: 'Criminal Law', torts: 'Torts', pr: 'professional responsibility', ccc: 'cross-cultural competency', saw: 'Supervised Analytic Writing', sp: 'Substantial Paper' };
/** The sentence in parts: [{before, text?, key?, href?}], where a part with a key or an href is a link (key: a list of its own on the Courses tab, #/next/key). [] when there is nothing to say.
 *  It counts with audit(), like My plan, its windows and a shared plan. A student who has not said their year, but has classes, is told what a 1L needs, and where to say it. */
export function openNeeds(state, D) { const a = loose(state, D), b = degree(state, D); return a.length && b.length ? [...a, { ...b[0], before: ` ${b[0].before}` }, ...b.slice(1)] : [...a, ...b]; }
// What My plan holds for this term and the schedule cannot show, so that the two never disagree in silence: a course without a section, and one that is not listed after all.
function loose(state, D) {
  if (isAway(state, D.next)) return []; const l = readNext(state, D).filter((e) => e.g && D.group.has(e.g) && !offeringOf(e, D.next, D)), pick = l.filter((e) => sections(e.g, D.next, D).length), gone = l.filter((e) => !pick.includes(e)), it = (x) => (x.length > 1 ? 'them' : 'it');
  const out = pick.map((e, i) => ({ before: i ? ' and of ' : 'Choose a section of ', text: titleOf(e, D), href: `#/course/${encodeURIComponent(e.g)}` })); if (pick.length) out.push({ before: `. My plan has ${it(pick)} this term.` });
  if (gone.length) out.push({ before: `${pick.length ? ' ' : ''}${andList(gone.map((e) => titleOf(e, D)))} ${gone.length > 1 ? 'are' : 'is'} not offered this term. `, text: `Move ${it(gone)} in My plan`, href: '#/plan' }, { before: '.' });
  return out;
}
function degree(state, D) {
  const known = !!state.profile?.start, has = (k) => D.byTerm.get(D.next).some((o) => !o.hid && !o.req.includes('first') && counts(o, k)), link = (k, text = NAME[k]) => ({ text, ...(has(k) && { key: k }) });
  if (!known) {
    if (seasonOf(D.next) !== 'spring' || !state.sched?.[D.next]?.list[state.sched[D.next].active]?.picks.length) return []; // in the fall a 1L chooses nothing
    const [{ start, grad }] = classChoices(D.next), l = term({ ...state, profile: { ...state.profile, start, grad } }, D, 'A 1L still needs ', link);
    return l && l.length > 1 ? [...l, { before: ' ', text: 'Set your year', href: '#/plan' }] : [];
  }
  const a = audit(state, D); if (a.blank.length) return []; const own = term(state, D, 'You still need ', link, a); if (own) return own;
  const open = new Map(a.items.filter((i) => i.status === 'short').map((i) => [i.id, i])), exp = open.get('exp'), papers = ['saw', 'sp'].filter((k) => open.has(k)), due = dueNow(state, D, a).items.find((i) => i.id === 'writingdeadline' && !i.end && i.pen > D.next);
  const l = [...['crim', 'pr'].filter((k) => open.has(k)).map((k) => link(k)), exp && link('exp', n(exp.need - exp.have - exp.planned, 'experiential unit')), open.has('ccc') && link('ccc')].filter((x) => x?.key).concat(papers.length && !due ? { key: 'writing', text: papers.length > 1 ? 'two papers' : NAME[papers[0]] } : []);
  const rest = l.map((x, i) => ({ before: i ? (i === l.length - 1 ? ' and ' : ', ') : due ? ` by ${due.due}. Your degree also needs ` : 'Your degree still needs ', ...x }));
  return due ? [{ before: 'Finish ', key: 'writing', text: 'one of your two papers' }, ...rest, { before: rest.length ? '.' : ` by ${due.due}.` }] : rest.length ? [...rest, { before: '.' }] : [];
}
// For a student whose second term is next: its own rules and nothing else. null for anyone else.
function term(state, D, lead, link, a = audit(state, D)) {
  const { second, items } = dueNow(state, D, a); if (!second) return null;
  const open = items.filter((i) => i.status === 'short'), now = open.filter((i) => ['graded2', 'ccc'].includes(i.id)), later = open.find((i) => ['crim', 'torts'].includes(i.id)), out = [];
  for (const i of now) out.push({ before: out.length ? ' and ' : lead, ...(i.id === 'ccc' ? link('ccc') : { text: n(i.need - i.have - i.planned, i.have + i.planned ? 'more graded unit' : 'graded unit') }) });
  if (later) out.push({ before: now.length ? ' this term, and ' : lead, ...link(later.id) });
  return out.length ? [...out, { before: later ? ' now or later.' : ' this term.' }] : [];
}
