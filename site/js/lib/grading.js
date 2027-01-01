// Is a course graded or credit/fail? THE ONE ANSWER for every page: the totals of My plan, its cards and windows, the pickers, the list of courses, the course page and a shared plan.
import { seasonOf, surnames } from './format.js';
import { comparable, whoIn } from './usual.js';

const cf = (o) => o.gm === 3, cache = new WeakMap();
const say = (v, gm, short = '') => ({ v, gm, short }), low = (t) => t[0].toLowerCase() + t.slice(1);
// What these classes were: 'cf', 'graded', or 'some' when the last two terms of them differ.
const judge = (off) => { const two = [...new Set(off.map((o) => o.t))].sort().slice(-2), l = off.filter((o) => two.includes(o.t)); return l.every(cf) ? 'cf' : l.some(cf) ? 'some' : 'graded'; };
/** -> {v, gm, short}. v: 'graded', 'cf', 'some' when it depends on the professor or the year, '' when nothing is known. gm: as in the catalog (1 graded, 2 graded or credit/fail, 3 credit/fail), and 0 for 'some', so that nothing uncertain counts as graded.
 *  short: "Credit/fail", "Credit/fail with Amar", "Credit/fail in some years", and '' for a graded course, which is the usual kind.
 *  A listed term answers for itself. A later one goes by the last two terms of the professor hoped for, and without one by those of each professor expected in that semester (whoIn). where: {term or season, prof, crn}; without a term or season, the course as a whole. */
export function gradeRecord(gid, D, { term, season, prof, crn } = {}) {
  const g = D.group.get(gid), all = g?.off ?? [], last = all.at(-1); if (!last?.gm) return say('', 0);
  if (all.every(cf)) return say('cf', 3, 'Credit/fail'); if (!all.some(cf)) return say('graded', last.gm);
  const real = term && D.term.has(term) ? all.filter((o) => o.t === term) : [], one = real.filter((o) => o.crn === crn), when = term ? seasonOf(term) : ['fall', 'spring'].includes(season) ? season : '';
  let m = cache.get(D); if (!m || m.n !== D.offering.size) cache.set(D, (m = Object.assign(new Map(), { n: D.offering.size })));
  const key = [g.id, real.length ? term + (one.length ? crn : '') : when, prof ?? ''].join('|'); if (!m.has(key)) m.set(key, work(g, D, one.length ? one : real, when, prof)); return m.get(key);
}
function work(g, D, real, when, prof) {
  const by = new Map(), add = (names, off) => { if (off.length) by.set([...names].sort().join() || '?' + by.size, { names, off }); }, pool = (s) => comparable(g, s, D), every = [...new Set([...pool('fall'), ...pool('spring')])].sort((a, b) => (a.t < b.t ? -1 : 1));
  const of = (names) => every.filter((o) => o.prof.some((n) => names.includes(n)));
  if (real.length) for (const o of real) add(o.prof, real.filter((x) => x.prof.join() === o.prof.join()));
  else if (prof && of([prof]).length) add([prof], of([prof]));
  else for (const s of when && pool(when).length ? [when] : ['fall', 'spring']) for (const later of when ? [true] : [false, true]) { // the course as a whole: next semester's professors, and those expected after them
    const w = pool(s).length && whoIn(g, s, D, later); if (!w) continue; for (const x of w.people) add(x.names, of(x.names));
    if (['unclear', 'many'].includes(w.kind)) { const here = pool(s), t = here.at(-1).t; for (const o of here) if (o.t === t) o.prof.length ? add(o.prof, of(o.prof)) : add([], here); } // nobody stands out: everyone who taught it the last time
  }
  const l = [...by.values()].map((x) => ({ ...x, v: judge(x.off) })), off = l.flatMap((x) => x.off), yes = l.filter((x) => x.v === 'cf');
  if (l.length && yes.length === l.length) return say('cf', 3, 'Credit/fail'); if (!yes.length && l.every((x) => x.v === 'graded')) return say('graded', off.findLast((o) => !cf(o))?.gm ?? 1);
  const named = yes.length > 0 && yes.length < 3 && l.every((x) => x.v !== 'some') && yes.every((x) => x.names.length);
  return say('some', 0, named ? `Credit/fail with ${yes.map((x) => (x.names.length > 2 ? `${surnames(x.names.slice(0, 1))} and others` : surnames(x.names))).join(' or ')}` : 'Credit/fail in some years');
}
/** The same inside a line of facts: "credit/fail with Amar", or ''. */
export const gradeWords = (gid, D, where) => { const { short } = gradeRecord(gid, D, where); return short && low(short); };
/** The same where a student chooses between semesters or classes: "graded" is said too, when other classes of the course are credit/fail. */
export const gradeChoice = (gid, D, where) => gradeWords(gid, D, where) || (gradeRecord(gid, D).v === 'some' ? 'graded' : '');
