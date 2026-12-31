// J.D. degree audit. Pure functions, no DOM. Rules and their sources: docs/REQUIREMENTS.md. The registrar has the final word.
import { termsOf, picksOf } from './store.js';
import { termLabel, seasonOf } from './format.js';

const BULLETIN = 'https://catalog.yale.edu/law/academic-requirements-options/';
export const SOURCES = {
  bulletin: { label: 'YLS Bulletin, Academic Requirements and Options', url: BULLETIN },
  writing: { label: 'YLS Registrar, Writing Requirements', url: 'https://law.yale.edu/about-yale-law-school/offices-services/registrar/forms-policies/writing-requirements' },
  courses: { label: 'YLS:Courses', url: 'https://courses.law.yale.edu/' },
  degreeAudit: { label: 'Yale Degree Audit', url: 'https://degreeaudit.yale.edu' },
};
export const RULES = { units: 83, afterFirst: 66, classroom: 64, terms: 6, min: 12, max: 16, first: 17, pr: 2, exp: 6, saw: 3, sp: 2, graded: 51, graded2: 9, student: 5, research: 10, researchTerm: 6, readingTerm: 3, groups: 4, outside: 12 };
const R = RULES;
const sum = (list, f = (x) => x.u) => list.reduce((n, x) => n + f(x), 0);
const un = (n) => `${n} ${n === 1 ? 'unit' : 'units'}`;
const names = (list) => [...new Set(list.map((x) => x.title))].join(', ');

// What sort of work an entry is. An entry may say so itself with `kind`; otherwise we read its title.
export function kindOf(entry, o, title = '') {
  if (entry.kind) return entry.kind;
  if (o?.req?.includes('rg') || /reading group|^rdggrp/i.test(title)) return 'group';
  if (o) return /externship/i.test(title) && !/seminar/i.test(title) ? 'field' : 'class';
  if (/supervised reading/i.test(title)) return 'reading';
  if (/supervised research|independent research|supervised analytic|\bSAW\b|substantial paper/i.test(title)) return 'research';
  if (/journal|law review|moot|mock trial|trial competition/i.test(title)) return 'student';
  if (/non-?law|outside (course|the law)|graduate school|school of|\bSOM\b/i.test(title)) return 'outside';
  if (/externship|field placement/i.test(title)) return 'field';
  return 'class';
}
export function resolve(entry, term, D) {
  const g = D.group.get(entry.g);
  const o = (entry.crn && D.offering.get(`${term}-${entry.crn}`)) || g?.off?.at(-1) || null;
  const title = entry.custom || o?.title || g?.title || 'Course';
  const u = Number(entry.u ?? o?.u ?? 0) || 0, kind = kindOf(entry, o, title), req = o?.req ?? [];
  const gm = o?.gm ?? (kind === 'group' || kind === 'student' ? 3 : kind === 'research' ? 2 : 0);
  return { term, title, o, u, hi: entry.u != null ? u : Math.max(u, o?.u2 ?? 0), kind, req, gm, tag: entry.tag,
    crim: req.includes('crim') || /^criminal law and administration/i.test(title), clinic: o?.en === 'clinic' || /clinic|externship/i.test(title), paper: /paper/i.test(o?.ev ?? '') && !/short response/i.test(o?.ev ?? '') };
}
// Give each course to at most one of PR and experiential, meeting as many of the two as possible. A student's `tag` always wins.
export function assign(list, next) {
  const out = new Map(), free = [];
  for (const x of list) {
    if (x.tag) out.set(x, x.tag);
    else if (x.req.includes('pr') && x.req.includes('exp')) free.push(x);
    else if (x.req.includes('pr')) out.set(x, 'pr');
    else if (x.req.includes('exp')) out.set(x, 'exp');
  }
  const base = (id, f = () => true) => [...out].filter(([x, v]) => v === id && f(x)).map(([x]) => x);
  const past = (x) => x.term < next, prA = base('pr'), expA = base('exp');
  const prOK = (l) => l.some((x) => x.u >= R.pr), expU = (l) => Math.min(sum(l), R.exp) / R.exp;
  // PR needs one course of 2 units, so at most one shared course ever has to go there.
  let best = null;
  for (const pick of [null, ...free]) {
    const p = pick ? [...prA, pick] : prA, e = [...expA, ...free.filter((x) => x !== pick)];
    const score = 100 * (prOK(p) + (sum(e) >= R.exp)) + 10 * ((prOK(p) ? 1 : 0) + expU(e)) + (prOK(p.filter(past)) ? 1 : 0) + expU(e.filter(past)) - (pick ? pick.u / 100 : 0);
    if (!best || score > best.score) best = { score, pick };
  }
  for (const x of free) out.set(x, x === best.pick ? 'pr' : 'exp');
  return out;
}

export function audit(state, D) {
  const next = D.next, span = termsOf(state), start = state.profile.start, joint = !!state.profile.joint;
  const plan = { ...state.plan };
  if (!plan[next]?.length) { const picks = picksOf(next, undefined, state); if (picks.length) plan[next] = picks.map((crn) => ({ crn, g: D.offering.get(`${next}-${crn}`)?.g })).filter((e) => e.g); }
  const codes = [...new Set([...span, ...Object.keys(plan).filter((c) => plan[c]?.length)])].sort();
  const byTerm = new Map(codes.map((c) => [c, (plan[c] ?? []).map((e) => resolve(e, c, D))]));
  // First-term courses are fixed, so credit them when the student has not listed them.
  const assumed = !!start && !byTerm.get(start)?.length;
  if (assumed) byTerm.set(start, [{ term: start, title: 'First-term required courses', u: R.first, hi: R.first, kind: 'class', req: [], gm: 3, assumed: true }]);
  const all = [...byTerm.values()].flat(), past = (x) => x.term < next, later = start ? all.filter((x) => x.term > start) : all.filter((x) => !x.req.includes('first'));
  const jobs = assign(all, next), job = (id) => all.filter((x) => jobs.get(x) === id);
  const items = [], split = (l) => [sum(l.filter(past)), sum(l.filter((x) => !past(x)))];
  const put = (id, title, need, have, planned, text, source = SOURCES.bulletin, status) => items.push({ id, title, need, have, planned, status: status ?? (have >= need ? 'done' : have + planned >= need ? 'ontrack' : 'short'), text, source });
  const goal = (id, title, need, list, what, extra = '', source) => {
    const [a, b] = split(list), t = a + b;
    put(id, title, need, a, b, `${t} of ${need} ${what} ${a >= need ? 'taken' : a ? `taken or planned (${a} taken)` : 'planned'}. ${t < need ? `Add ${need - t} more.` : ''}${extra ? ' ' + extra : ''}`.replace(/ +/g, ' ').trim(), source);
  };
  const cap = (id, title, max, list, what, extra = '') => {
    const [a, b] = split(list), t = a + b;
    put(id, title, max, a, b, t > max ? `${un(t)} of ${what}, but at most ${max} count toward the degree. ${un(t - max)} will not count.` : `${t} of up to ${max} units of ${what} used.${extra ? ' ' + extra : ''}`, SOURCES.bulletin, t > max ? 'over' : 'info');
  };
  // Units over a cap do not count toward the 83.
  const groups = all.filter((x) => x.kind === 'group'), super_ = all.filter((x) => x.kind === 'research' || x.kind === 'reading'), student = all.filter((x) => x.kind === 'student'), outside = all.filter((x) => x.kind === 'outside');
  const capped = (f) => { const u = (l) => sum(l.filter(f)); return u(all) - (u(groups) + u(super_) - Math.min(R.research, Math.min(R.groups, u(groups)) + u(super_))) - Math.max(0, u(student) - R.student) - Math.max(0, u(outside) - R.outside); };
  const total = capped(() => true), had = capped(past), rest = R.units - total;
  put('units', 'Total units', R.units, had, total - had, `${total} of ${R.units} units taken or planned. ${rest > 0 ? `Add ${rest} more.` : ''}${assumed ? ` This counts the ${R.first} first-term units for you.` : ''}`.replace(/ +/g, ' ').trim());
  goal('classroom', 'Units in scheduled classes', R.classroom, all.filter((x) => x.kind === 'class'), 'units in regularly scheduled classes or direct instruction', 'Clinics and simulations count. Externship fieldwork, supervised research, reading groups, journals, and courses outside the Law School are left out here.');
  if (start) {
    goal('afterfirst', 'Units after the first term', R.afterFirst, later, 'units after the first term');
    const n = span.length, took = span.filter((c) => c < next).length;
    put('terms', 'Six terms in residence', R.terms, took, n - took, n >= R.terms ? `Your plan covers ${n} terms.` : `Your plan covers ${n} of 6 terms.${joint ? ' Joint-degree students should confirm residence with the registrar.' : ' Check your graduation term.'}`);
    const f = byTerm.get(start), fu = sum(f);
    put('first', 'First-term courses', R.first, past(f[0]) ? fu : 0, past(f[0]) ? 0 : fu, `Constitutional Law, Contracts, Procedure, Torts and Regulation, and Introduction to Legal Analysis and Writing, all credit/fail.${assumed ? ' We assume you took all five.' : fu < R.first ? ` Your plan lists ${fu} of ${R.first} units for that term.` : ''}`);
  }
  const crim = all.filter((x) => x.crim), ck = crim.filter(past).length ? 'done' : crim.length ? 'ontrack' : 'short';
  put('crim', 'Criminal Law and Administration', 1, +(ck === 'done'), +(ck === 'ontrack'), crim.length ? `${ck === 'done' ? 'Taken' : 'Planned'}: ${crim[0].title}, ${termLabel(crim[0].term)}.` : 'Not in your plan yet. You take it in any term after the first.', SOURCES.bulletin, ck);
  const pr = job('pr').filter((x) => x.u >= R.pr).sort((a, b) => (a.term < b.term ? -1 : 1))[0], prS = pr ? (past(pr) ? 'done' : 'ontrack') : 'short';
  put('pr', 'Professional responsibility', R.pr, prS === 'done' ? pr.u : 0, prS === 'ontrack' ? pr.u : 0, pr ? `${prS === 'done' ? 'Taken' : 'Planned'}: ${pr.title}, ${termLabel(pr.term)}.${pr.req.includes('exp') ? ' It is also experiential, but one course can meet only one of the two.' : ''}` : 'Add one legal ethics course of at least 2 units. Check separately that it meets your state bar’s rules.', SOURCES.bulletin, prS);
  goal('exp', 'Experiential units', R.exp, job('exp'), 'experiential units', job('exp').length ? `Counted: ${names(job('exp'))}.` : 'Clinics, simulations, and field placements count.');
  if (!start || start >= '202303') {
    const ccc = all.filter((x) => x.req.includes('ccc')).sort((a, b) => (a.term < b.term ? -1 : 1))[0], clinic = all.filter((x) => x.clinic).map((x) => x.term).sort()[0], late = ccc && clinic && ccc.term > clinic;
    const s = !ccc || late ? 'short' : past(ccc) ? 'done' : 'ontrack';
    put('ccc', 'Cross-cultural competency', 2, s === 'done' ? 2 : 1, s === 'ontrack' ? 1 : 0, `Orientation is the first of two experiences. ${ccc ? `Second: ${ccc.title}, ${termLabel(ccc.term)}.${late ? ` If a clinic or placement supplies it, it must come by your first one, in ${termLabel(clinic)}.` : ''}` : 'Add a clinic, placement, or program designated for the second.'}${start ? '' : ' Applies if you started in Fall 2023 or later.'}`, SOURCES.bulletin, s);
  }
  // Writing. Only the student knows which paper is for which requirement, so nothing is assumed.
  const finish = (l, need) => { let n = 0; for (const x of [...l].sort((a, b) => (a.term < b.term ? -1 : 1))) if ((n += x.u) >= need) return x.term; return null; };
  const sawAll = job('saw'), saw = sawAll.filter((x) => x.gm !== 3 && x.kind !== 'outside'), sp = job('sp').filter((x) => x.kind !== 'outside');
  const papers = all.filter((x) => x.paper && !jobs.get(x) && x.gm !== 3), hint = papers.length ? ` You have ${papers.length === 1 ? 'a paper course that' : `${papers.length} paper courses that`} may qualify: ${names(papers.slice(0, 3))}. Ask the instructor, then mark it in your plan.` : ' Mark the course or research project in your plan once a supervisor agrees.';
  const write = (id, title, need, l, note, source) => {
    const [a, b] = split(l), t = a + b;
    put(id, title, need, a, b, t >= need ? `${a >= need ? 'Taken' : 'Planned'}: ${names(l)}. ${note} Confirm that it was certified.` : t ? `${t} of ${need} units marked. Add ${need - t} more. ${note}` : `Nothing marked yet. ${note}${hint}`, source);
  };
  write('saw', 'Supervised Analytic Writing', R.saw, saw, `It takes 3 graded units, and only one is allowed.${sawAll.length > saw.length ? ' A credit/fail or outside course you marked cannot count.' : ''}${new Set(saw.map((x) => x.title)).size > 1 ? ' You marked more than one course, which works only if they are parts of the same paper.' : ''}`, SOURCES.writing);
  write('sp', 'Substantial Paper', R.sp, sp, 'It takes 2 units, graded or credit/fail.', SOURCES.writing);
  const pen = start ? (joint ? span[3] : span.at(-2)) : null;
  if (pen) {
    const y = +pen.slice(0, 4), due = seasonOf(pen) === 'fall' ? `August 1, ${y}` : `the last day of Fall ${y - 1} exams`;
    const ends = [finish(saw, R.saw), finish(sp, R.sp)].filter(Boolean).sort(), end = ends[0], s = end && end < pen ? (end < next ? 'done' : 'ontrack') : 'short';
    put('writingdeadline', 'First writing requirement on time', 1, +(s === 'done'), +(s === 'ontrack'), `One of the two papers must be certified with a final grade by ${due}, before you register for ${termLabel(pen)}.${s === 'short' ? (end ? ` Your plan finishes the first in ${termLabel(end)}, which is too late.` : ' No paper is marked yet.') : ` Your plan finishes one in ${termLabel(end)}.`}`, SOURCES.writing, s);
  }
  const graded = later.filter((x) => x.kind !== 'outside' && (x.gm === 1 || x.gm === 2)), opt = sum(graded.filter((x) => x.gm === 2));
  goal('graded', 'Graded units after the first term', R.graded, graded, 'graded units', opt ? `${un(opt)} may be taken graded or credit/fail. We count them as graded.` : '');
  const second = start ? span[1] : null, g2 = second ? graded.filter((x) => x.term === second) : [];
  if (second) goal('graded2', 'Graded units in the second term', R.graded2, g2, `graded units for ${termLabel(second)}`);
  const rr = [...groups, ...super_];
  cap('research', 'Supervised research and reading', R.research, rr, 'supervised research, supervised reading, and reading groups');
  cap('groups', 'Reading groups', R.groups, groups, 'reading groups');
  cap('student', 'Ungraded student-directed work', R.student, student, 'ungraded student-directed programs, such as journals and moot court');
  cap('outside', 'Courses outside the Law School', R.outside, outside, 'courses outside the Law School', joint ? 'With 12 units of joint-degree credit, no other outside courses count.' : '');

  const terms = codes.map((code) => {
    const l = byTerm.get(code), lo = sum(l), hi = sum(l, (x) => x.hi), w = [], k = (...ks) => sum(l.filter((x) => ks.includes(x.kind)));
    if (!l.length) { if (code < next) w.push(`No courses entered for ${termLabel(code)}, so its units are missing from your totals.`); return { code, lo, hi, warnings: w }; }
    if (code === start) { if (lo !== R.first) w.push(`The first term is normally ${R.first} units. You have ${lo} listed.`); return { code, lo, hi, warnings: w }; }
    if (hi < R.min) w.push(`${un(hi)} is under the 12-unit minimum. Add ${R.min - hi} more.`);
    if (lo > R.max) w.push(`${un(lo)} is over the 16-unit maximum. Drop ${lo - R.max}, or ask the registrar.`);
    if (k('research', 'reading') > R.researchTerm) w.push('At most 6 units of supervised research and reading are allowed in a term.');
    if (k('reading') > R.readingTerm) w.push('At most 3 units of supervised reading are allowed in a term.');
    if (l.filter((x) => x.kind === 'outside').length > 1) w.push('Ordinarily only one course outside the Law School is allowed in a term.');
    if (code === second && sum(g2) < R.graded2) w.push(`The second term needs at least 9 graded units. You have ${sum(g2)}.`);
    if (span.length > 1 && code === span.at(-1) && saw.length && saw.every((x) => x.term === code)) w.push('Many faculty will not supervise a Supervised Analytic Writing paper begun in the last term. Start earlier.');
    return { code, lo, hi, warnings: w };
  });
  return { items, terms };
}
