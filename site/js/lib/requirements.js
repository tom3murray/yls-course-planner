// J.D. degree audit. Pure functions, no DOM. Rules and their sources: docs/REQUIREMENTS.md. The registrar has the final word.
import { termsOf } from './store.js';
import { unitsOf, listingOf, effectiveTerm, termCodes, canonical, isTransfer, isAway } from './planops.js';
import { termLabel, seasonOf } from './format.js';

const BULLETIN = 'https://catalog.yale.edu/law/academic-requirements-options/';
export const SOURCES = {
  bulletin: { label: 'YLS Bulletin, Academic Requirements and Options', url: BULLETIN },
  writing: { label: 'YLS Registrar, Writing Requirements', url: 'https://law.yale.edu/about-yale-law-school/offices-services/registrar/forms-policies/writing-requirements' },
  courses: { label: 'YLS:Courses', url: 'https://courses.law.yale.edu/' },
  degreeAudit: { label: 'Yale Degree Audit', url: 'https://degreeaudit.yale.edu' },
};
export const RULES = { units: 83, afterFirst: 66, classroom: 64, terms: 6, min: 12, max: 16, first: 17, pr: 2, exp: 6, saw: 3, sp: 2, graded: 51, graded2: 9, student: 5, research: 10, researchTerm: 6, readingTerm: 3, groups: 4, outside: 12, language: 6, transfer: 28, transferTerms: 4 };
const EXAMS_END = { 2026: 'December 22, 2026', 2027: 'December 22, 2027' }; // last day of fall exams, from the official calendars
const R = RULES;
const sum = (list, f = (x) => x.u) => list.reduce((n, x) => n + f(x), 0);
const un = (n) => `${n} ${n === 1 ? 'unit' : 'units'}`;
const more = (n) => `${n} more ${n === 1 ? 'unit' : 'units'}`;
const and = (l) => (l.length < 3 ? l.join(' and ') : `${l.slice(0, -1).join(', ')}, and ${l.at(-1)}`);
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
  const o = listingOf(entry, term, D), n = unitsOf(entry, term, D);
  const title = entry.custom || o?.title || g?.title || 'Course';
  const u = n.v, kind = kindOf(entry, o, title), req = o?.req ?? [];
  let gm = o?.gm ?? (kind === 'group' || kind === 'student' ? 3 : kind === 'research' ? 2 : kind === 'outside' ? 1 : 0); // courses outside the Law School are graded
  if (gm === 3 && kind === 'class' && entry.tag === 'saw' && !req.includes('first')) gm = 1; // a credit/fail course must be graded for a student who writes the SAW in it
  return { term, g: entry.g ? canonical(entry.g, D) : null, title, o, u, hi: n.max, kind,
    open: !entry.g && kind === 'class' && !gm, // an own entry that names no listed class, so its grading is not known yet
    req, gm, tag: entry.tag,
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

// Courses that change every time, or run over several terms, may be taken again for credit.
const AGAIN = /directed research|reading group|supervised|externship|^advanced .*(clinic|fieldwork|project)|workshop/i;
const markRepeats = (list) => { const seen = new Map(); for (const x of list) { if (!x.g || x.o?.yl || x.kind !== 'class' || AGAIN.test(x.title)) continue; seen.has(x.g) ? (x.again = seen.get(x.g)) : seen.set(x.g, x.term); } };

// items: see docs/ARCHITECTURE.md. `step` is what to do next, in one or two plain sentences. Also `need_key`, the kind of course that would fix an unmet item, and `hi` on the unit total.
// The item writingdeadline also has `due`, the date in words, and `pen`, the next-to-last term.
// headline: {text, tone: 'ok'|'warn'} for a student near the end or with an empty past term, or null. blank: past terms with nothing in them.
export function audit(state, D) {
  const next = D.next, span = termsOf(state), start = state.profile.start, joint = !!state.profile.joint;
  const transfer = isTransfer(state), credit = state.profile.credit ?? {}, res = span.filter((t) => !isAway(state, t)); // res: terms in residence here
  const codes = termCodes(state, D), byTerm = new Map(codes.map((c) => [c, effectiveTerm(state, c, D).entries.map((e) => resolve(e, c, D))]));
  // First-term courses are fixed, so credit them when the student has not listed them. Transfers took theirs at another school.
  const assumed = !!start && !transfer && !isAway(state, start) && !byTerm.get(start)?.length;
  if (assumed) byTerm.set(start, [{ term: start, title: 'First-term required courses', u: R.first, hi: R.first, kind: 'class', req: [], gm: 3, assumed: true }]);
  const every = [...byTerm.values()].flat(); markRepeats(every);
  const all = every.filter((x) => !x.again), past = (x) => x.term < next, later = transfer ? all : start ? all.filter((x) => x.term > start) : all.filter((x) => !x.req.includes('first'));
  // Earlier credit. A transfer's comes from another school, so it adds to everything here. For anyone else it is the total so far
  // (through the term before `asOf`, when that is known), so it only adds what the listed courses do not already show.
  const early = (n, list) => { const c = Math.min(Number(n) || 0, transfer ? R.transfer : Infinity); return transfer ? c : Math.max(0, c - sum(list.filter((x) => x.term < (credit.asOf ?? next)))); };
  const jobs = assign(all, next), job = (id) => all.filter((x) => jobs.get(x) === id);
  const items = [], split = (l) => [sum(l.filter(past)), sum(l.filter((x) => !past(x)))];
  const FIX = { crim: 'crim', pr: 'pr', exp: 'exp', ccc: 'ccc', sp: 'writing' };
  const put = (id, title, need, have, planned, text, source = SOURCES.bulletin, status, fixable = true) => { const st = status ?? (have >= need ? 'done' : have + planned >= need ? 'ontrack' : 'short'); items.push({ id, title, need, have, planned, status: st, text, source, need_key: st === 'short' && fixable ? FIX[id] ?? null : null }); };
  const told = 'You told us that you finished this earlier.';
  // open: units whose grading is not known yet. They can close the gap, so we say how many of them must be graded.
  const goal = (id, title, need, list, what, extra = '', { source, plus = 0, open = 0 } = {}) => {
    const [x, b] = split(list), a = x + plus, t = a + b, gap = need - t;
    if (gap > 0 && open >= gap) return put(id, title, need, a, b, `${t} of ${need} ${what} so far. Keep ${gap} of your ${un(open)} without a chosen class graded.${extra ? ' ' + extra : ''}`, source, 'ontrack');
    put(id, title, need, a, b, `${t} of ${need} ${what} ${a >= need ? 'taken' : a ? `taken or planned (${a} taken)` : 'planned'}. ${t < need ? `Add ${need - t} more.` : ''}${extra ? ' ' + extra : ''}`.replace(/ +/g, ' ').trim(), source);
    items.at(-1).step = `Add ${more(gap)}.${extra ? ' ' + extra : ''}`;
  };
  const cap = (id, title, max, list, what, extra = '') => {
    const [a, b] = split(list), t = a + b;
    put(id, title, max, a, b, t > max ? `${un(t)} of ${what}, but at most ${max} count toward the degree. ${un(t - max)} will not count.` : `${t} of up to ${max} units of ${what} used.${extra ? ' ' + extra : ''}`, SOURCES.bulletin, t > max ? 'over' : 'info');
  };
  // Units over a cap do not count toward the 83.
  const groups = all.filter((x) => x.kind === 'group'), super_ = all.filter((x) => x.kind === 'research' || x.kind === 'reading'), student = all.filter((x) => x.kind === 'student'), outside = all.filter((x) => x.kind === 'outside');
  const capped = (f) => { const u = (l) => sum(l.filter(f)); return u(all) - (u(groups) + u(super_) - Math.min(R.research, Math.min(R.groups, u(groups)) + u(super_))) - Math.max(0, u(student) - R.student) - Math.max(0, u(outside) - R.outside); };
  const before = early(credit.units, all), had = capped(past) + before, total = capped(() => true) + before, hi = total + sum(all, (x) => x.hi - x.u), rest = R.units - total;
  put('units', 'Total units', R.units, had, total - had, `${hi > total ? `${total}–${hi}` : total} of ${R.units} units taken or planned.${rest > 0 ? ` Add ${rest} more.` : ''}${assumed ? ` This counts the ${R.first} first-term units for you.` : ''}${before ? ' This counts your earlier credit.' : transfer && !credit.units ? ` Enter the units Yale accepted from your first school, at most ${R.transfer}, to complete this total.` : ''}${joint ? ' Up to 12 units from your other degree can count. Once they are awarded, include them in your finished units.' : ''}`);
  items[0].hi = hi;
  goal('classroom', 'Units in scheduled classes', R.classroom, all.filter((x) => x.kind === 'class'), 'units in regular classes', 'Clinics count. Externship fieldwork, supervised research, reading groups, journals, and courses outside the Law School do not.' + (before ? ' We count all of your earlier credit here.' : ''), { plus: early(credit.units, all) });
  if (start) {
    if (!transfer) goal('afterfirst', 'Units after the first term', R.afterFirst, later, 'units after the first term', '', { plus: early(Math.max(0, (Number(credit.units) || 0) - R.first), later) });
    const gone = joint ? span.filter((t) => isAway(state, t)) : [], prior = transfer ? 2 : +(gone.length > 0), n = res.length + prior, took = res.filter((c) => c < next).length + (transfer ? 2 : +gone.some((t) => t < next)); // an approved joint degree supplies one of the six terms
    const also = joint ? (prior ? ' One of them is your joint-degree term.' : ' An approved joint degree can supply one of the six.') : '';
    put('terms', 'Six terms in residence', R.terms, took, n - took, transfer ? `We count two terms at your first school and ${res.length} at Yale. You must spend at least ${R.transferTerms} here.` : n >= R.terms ? `Your plan covers ${n} terms.${span.length > res.length ? ' Terms away do not count.' : ''}${also}` : `Your plan covers ${n} of 6 terms.${span.length > res.length ? ' Terms away do not count.' : ''}${also || ' Check your graduation term.'}`);
    const f = byTerm.get(start), fu = sum(f);
    if (!transfer && f.length) put('first', 'First-term courses', R.first, past(f[0]) ? fu : 0, past(f[0]) ? 0 : fu, `Constitutional Law, Contracts, Procedure, Torts and Regulation, and Introduction to Legal Analysis and Writing, all credit/fail.${assumed ? ' We assume you took all five.' : fu < R.first ? ` Your plan lists ${fu} of ${R.first} units for that term.` : ''}`);
  }
  const crim = all.filter((x) => x.crim), ck = credit.crim || crim.filter(past).length ? 'done' : crim.length ? 'ontrack' : 'short';
  put('crim', 'Criminal Law and Administration', 1, +(ck === 'done'), +(ck === 'ontrack'), credit.crim ? told : crim.length ? `${ck === 'done' ? 'Taken' : 'Planned'}: ${crim[0].title}, ${termLabel(crim[0].term)}.` : 'Not in your plan yet. Take it in any term after your first.', SOURCES.bulletin, ck);
  const pr = job('pr').filter((x) => x.u >= R.pr).sort((a, b) => (a.term < b.term ? -1 : 1))[0], prS = credit.pr ? 'done' : pr ? (past(pr) ? 'done' : 'ontrack') : 'short';
  put('pr', 'Professional responsibility', R.pr, prS === 'done' ? pr?.u ?? R.pr : 0, prS === 'ontrack' ? pr.u : 0, credit.pr ? told : pr ? `${prS === 'done' ? 'Taken' : 'Planned'}: ${pr.title}, ${termLabel(pr.term)}.${pr.req.includes('exp') ? ' It is also experiential, but one course can meet only one of the two.' : ''}` : 'Add one legal ethics course of at least 2 units. Check separately that it meets your state bar’s rules.', SOURCES.bulletin, prS);
  const expPlus = early(credit.exp, job('exp'));
  goal('exp', 'Experiential units', R.exp, job('exp'), 'experiential units', job('exp').length ? `Counted: ${names(job('exp'))}${expPlus ? ', and earlier credit' : ''}.` : prS && pr?.req.includes('exp') ? `${pr.title} counts toward professional responsibility instead, because one course can meet only one of the two. To switch, open it on this page and change “Counts for”.` : 'These are courses where you practice legal work: clinics, simulations, and field placements. Clinic fieldwork counts only with its seminar in the same term.', { plus: expPlus });
  if (!start || start >= '202303') {
    const ccc = all.filter((x) => x.req.includes('ccc')).sort((a, b) => (a.term < b.term ? -1 : 1))[0], clinic = all.filter((x) => x.clinic).map((x) => x.term).sort()[0], late = ccc && clinic && ccc.term > clinic;
    const s = !ccc || late ? 'short' : past(ccc) ? 'done' : 'ontrack';
    put('ccc', 'Cross-cultural competency', 2, s === 'done' ? 2 : 1, s === 'ontrack' ? 1 : 0, `${ccc ? 'Orientation is the first of two experiences.' : 'You need two experiences on bias, racism, and working across cultures, and orientation is the first.'} ${ccc ? `Second: ${ccc.title}, ${termLabel(ccc.term)}.${late ? ` Because you take a clinic or placement in ${termLabel(clinic)}, the second must come by then.` : ''}` : `Choose a class or clinic that YLS:Courses marks for it, or attend a program the Law School designates.${clinic ? ` It must come by your first clinic or placement, in ${termLabel(clinic)}.` : ''}`}${start ? '' : ' Applies if you started in Fall 2023 or later.'}`, SOURCES.bulletin, s, !late);
  }
  // Writing. Only the student knows which paper is for which requirement, so nothing is assumed.
  const finish = (l, need) => { let n = 0; for (const x of [...l].sort((a, b) => (a.term < b.term ? -1 : 1))) if ((n += x.u) >= need) return x.term; return null; };
  const inOrder = (l) => [...l].sort((a, b) => (a.term < b.term ? -1 : a.term > b.term ? 1 : 0));
  const sawAll = inOrder(job('saw')), sawOK = sawAll.filter((x) => x.gm !== 3 && x.kind !== 'outside'), sp = job('sp').filter((x) => x.kind !== 'outside');
  // Only one SAW is allowed. A marked course that is big enough on its own is the one; smaller ones may be parts of one paper.
  const one = sawOK.find((x) => x.u >= R.saw), saw = credit.saw ? [] : one ? [one] : sawOK, extraSaw = sawOK.filter((x) => !saw.includes(x));
  const papers = [...new Map(all.filter((x) => x.paper && !jobs.get(x) && x.kind === 'class' && !x.req.includes('first')).map((x) => [x.title, x])).values()], hint = papers.length ? ` You have ${papers.length === 1 ? 'a paper course that' : `${papers.length} paper courses that`} may qualify: ${names(papers.slice(0, 3))}. Ask the instructor, then open it in your plan and set “Counts for”.` : '';
  const mark = ' Once a professor agrees, open the paper in your plan and set “Counts for”.';
  const write = (id, title, need, l, what, note, source) => {
    if (credit[id]) return put(id, title, need, need, 0, `${told}${id === 'saw' && extraSaw.length ? ` Only one is allowed, so ${names(extraSaw)} cannot be another.` : ''}`, source);
    const [x, y] = split(l), a = Math.min(x, need), b = Math.min(y, need - a), t = a + b;
    put(id, title, need, a, b, t >= need ? `${a >= need ? 'Taken' : 'Planned'}: ${names(l)}. ${note} Confirm that it was certified.` : t ? `${t} of ${need} units marked. Add ${need - t} more. ${note}` : `Nothing marked yet. ${what}${note}`, source);
    if (!t) items.at(-1).step = `${what}${note}`;
  };
  write('saw', 'Supervised Analytic Writing', R.saw, saw, `A graded 3-unit research paper that a professor supervises closely. A course with a paper does not meet this by itself: a professor must agree to supervise and approve yours. Confirm with the registrar.${mark}`, `${extraSaw.length ? ` You marked more than one, so ${names(extraSaw)} does not count here.` : ''}${sawAll.length > sawOK.length ? ' Work that is ungraded or outside the Law School cannot count.' : ''}${new Set(saw.map((x) => x.title)).size > 1 ? ' You marked more than one course, which works only if they are parts of the same paper.' : ''}`, SOURCES.writing);
  write('sp', 'Substantial Paper', R.sp, sp, `A significant 2-unit paper, written for a course or as supervised research, that a professor accepts for this requirement.${hint || mark}`, '', SOURCES.writing);
  const pen = start ? (joint ? res[3] : res.at(-2)) : null;
  if (pen) {
    const y = +pen.slice(0, 4), due = seasonOf(pen) === 'fall' ? `August 1, ${y}` : EXAMS_END[y - 1] ?? `the last day of Fall ${y - 1} exams`;
    const ends = [finish(saw, R.saw), finish(sp, R.sp)].filter(Boolean).sort(), end = ends[0], s = credit.saw || credit.sp ? 'done' : end && end < pen ? (end < next ? 'done' : 'ontrack') : 'short';
    put('writingdeadline', 'First writing requirement on time', 1, +(s === 'done'), +(s === 'ontrack'), credit.saw || credit.sp ? told : `Finish one of the two papers, with a final grade, by ${due}.${s === 'short' ? (end ? ` Your plan finishes the first in ${termLabel(end)}, which is too late.` : '') : ` Your plan finishes one in ${termLabel(end)}.`}`, SOURCES.writing, s);
    Object.assign(items.at(-1), { due, pen }); // pen: the term one may not register for until the first paper is done
  }
  const graded = later.filter((x) => x.gm === 1 || x.gm === 2), opt = sum(graded.filter((x) => x.gm === 2));
  const openU = (l) => sum(l.filter((x) => x.open));
  goal('graded', transfer ? 'Graded units' : 'Graded units after the first term', R.graded, graded, 'graded units', transfer && !credit.graded ? 'Ask the registrar how many graded units carry over from your first school.' : opt ? `${un(opt)} may be taken graded or credit/fail. We count them as graded.` : '', { plus: early(credit.graded, graded), open: openU(later) });
  const second = start && !transfer ? res[1] : null, g2 = second ? graded.filter((x) => x.term === second) : [];
  const covered = (c) => !!credit.units && c < next; // that term is inside the student's running total, so its own list may be partial
  if (second && !(covered(second) && !byTerm.get(second)?.length)) goal('graded2', 'Graded units in the second term', R.graded2, g2, `graded units for ${termLabel(second)}`, '', { open: openU(byTerm.get(second) ?? []) }); if (second < next && items.at(-1).id === 'graded2') items.at(-1).step = `You listed ${sum(g2)} graded units for ${termLabel(second)}, and the rule is ${R.graded2}. Add any course that is missing.`;
  const rr = [...groups, ...super_];
  cap('research', 'Supervised research and reading', R.research, rr, 'supervised research, supervised reading, and reading groups');
  cap('groups', 'Reading groups', R.groups, groups, 'reading groups');
  cap('student', 'Ungraded student-directed work', R.student, student, 'ungraded student-directed programs, such as journals and moot court');
  cap('outside', 'Courses outside the Law School', R.outside, outside, 'courses outside the Law School', `${joint ? 'With 12 units of joint-degree credit, no other outside courses count. ' : ''}No more than ${R.language} of the 12 may be foreign language study.`);

  const terms = codes.map((code) => {
    const l = byTerm.get(code), lo = sum(l), hi = sum(l, (x) => x.hi), w = [], k = (...ks) => sum(l.filter((x) => ks.includes(x.kind)));
    if (isAway(state, code)) return { code, lo: 0, hi: 0, away: true, warnings: state.plan[code]?.length ? [`You marked ${termLabel(code)} as a term away, so the courses in it do not count.`] : w };
    for (const x of l) if (x.again) w.push(x.again === code ? `${x.title} is listed twice. It counts once.` : `You already have ${x.title} in ${termLabel(x.again)}. A repeated course does not add units toward the degree.`);
    for (const x of l) if (extraSaw.includes(x)) w.push(`Only one Supervised Analytic Writing paper counts. ${x.title} is marked as another, so change its mark${sp.length ? '' : ' to Substantial Paper'}.`);
    if (!l.length) { if (code < next && !credit.units) w.push(`No courses entered for ${termLabel(code)}, so its units are missing from your totals.`); return { code, lo, hi, warnings: w }; }
    if (code === start && !transfer) { if (lo !== R.first) w.push(`The first term is normally ${R.first} units. You have ${lo} listed.`); return { code, lo, hi, warnings: w }; }
    if (hi < R.min && !covered(code)) w.push(`${un(hi)} is under the 12-unit minimum. Add ${R.min - hi} more.`);
    if (lo > R.max) w.push(`${un(lo)} is over the 16-unit maximum. Drop ${lo - R.max}, or ask the registrar.`);
    if (k('research', 'reading') > R.researchTerm) w.push('At most 6 units of supervised research and reading are allowed in a term.');
    if (k('reading') > R.readingTerm) w.push('At most 3 units of supervised reading are allowed in a term.');
    if (l.filter((x) => x.kind === 'outside').length > 1) w.push('Only one course outside the Law School is allowed in a term.');
    if (code === second && sum(g2) + openU(l) < R.graded2) w.push(`The second term needs at least 9 graded units. You have ${sum(g2)}.`);
    if (res.length > 1 && code === res.at(-1) && saw.length && saw.every((x) => x.term === code)) w.push('Many faculty will not supervise a Supervised Analytic Writing paper begun in the last term. Start earlier.');
    return { code, lo, hi, warnings: w };
  });
  const blank = start && !credit.units ? res.filter((t) => t < next && (transfer || t !== start) && !byTerm.get(t)?.length) : [];
  return { items, terms, blank, headline: finalWord({ items, res, next, byTerm, blank, start }) };
}

// What still blocks graduation, in one plain line, for a student with one or two terms left. Null for everyone else.
const SHORT_NAME = { crim: 'Criminal Law and Administration', pr: 'a professional responsibility course', saw: 'the Supervised Analytic Writing paper', sp: 'the Substantial Paper', ccc: 'the second cross-cultural experience' };
function finalWord({ items, res, next, byTerm, blank, start }) {
  if (blank.length) return { tone: 'warn', text: `Add the courses you took in ${and(blank.map(termLabel))} first. Until then, the degree list shows more missing than there really is.` };
  const left = res.filter((t) => t >= next); if (!start || res.length < 2 || left.length > 2 || left.length === res.length) return null;
  const last = termLabel(res.at(-1)), it = (id) => items.find((i) => i.id === id), gap = (id) => { const x = it(id); return x?.status === 'short' ? x.need - x.have - x.planned : 0; };
  const miss = [gap('units') && more(gap('units')), !gap('units') && gap('classroom') && `${gap('classroom')} more units in scheduled classes`, gap('graded') && `${gap('graded')} more graded ${gap('graded') === 1 ? 'unit' : 'units'}`, gap('exp') && `${gap('exp')} more experiential ${gap('exp') === 1 ? 'unit' : 'units'}`, ...Object.keys(SHORT_NAME).map((id) => gap(id) && SHORT_NAME[id]), gap('terms') && `${gap('terms')} more ${gap('terms') === 1 ? 'term' : 'terms'} in residence`].filter(Boolean);
  const slow = left.length === 1 && gap('saw') ? ' Many faculty will not supervise that paper when it starts in the last term, so ask a professor now.' : '';
  const late = it('writingdeadline')?.status === 'short' ? ' The deadline for the first writing requirement also needs attention, so ask the registrar about it.' : '';
  if (!miss.length) return late ? { tone: 'warn', text: `Your courses cover the degree by ${last}.${late}` } : { tone: 'ok', text: `Nothing blocks graduation in ${last}, as long as you finish what is planned.` };
  if (!left.length) return { tone: 'warn', text: `Your last term, ${last}, is over, but this still shows ${and(miss)} missing. Check your graduation term, or add what you took.` };
  // Room: up to 16 units a term. Slots with no class chosen yet can hold a requirement, but add nothing new to the unit total.
  const here = left.map((t) => byTerm.get(t) ?? []), room = here.reduce((n, l) => n + Math.max(0, R.max - sum(l)), 0), slots = here.flat().filter((x) => x.open).reduce((n, x) => n + x.u, 0);
  const courses = gap('exp') + (gap('pr') && R.pr) + (gap('saw') && R.saw) + (gap('sp') && R.sp) + (gap('crim') && 3), fits = !gap('terms') && Math.max(gap('units'), gap('classroom'), gap('graded'), gap('afterfirst')) <= room && courses <= room + slots;
  const when = left.length === 1 ? `in ${termLabel(left[0])}, your last term` : `in your last two terms`;
  return { tone: 'warn', text: `To graduate in ${last} you still need ${and(miss)}. ${fits ? `This can fit ${when}: there is room for ${more(room)}${slots ? `, plus ${un(slots)} with no class chosen yet` : ''}.` : gap('terms') ? 'More courses cannot replace a term in residence, so check your graduation term or ask the registrar.' : `This does not fit ${when}: there is room for only ${more(room)}. Ask the registrar about your options, or drop something you do not need.`}${slow}${late}` };
}

// What to look for when choosing courses for D.next: [{key, title, text}], most pressing first. Empty before the student's second term.
export function gaps(state, D) {
  const res = termsOf(state).filter((t) => !isAway(state, t)), t = D.next, at = res.indexOf(t), transfer = isTransfer(state); if (at < 0 || (at === 0 && !transfer)) return [];
  const { items } = audit(state, D), get = (id) => items.find((i) => i.id === id), short = (id) => get(id)?.status === 'short', left = (id) => get(id).need - get(id).have - get(id).planned, out = [], L = termLabel(t);
  const blank = !state.profile.credit?.units && res.some((x, i) => x < t && (transfer || i > 0) && !effectiveTerm(state, x, D).entries.length), maybe = blank ? ' If you already took it, add it to your plan.' : '';
  if (short('crim')) out.push({ key: 'crim', title: 'Criminal Law', text: `Everyone takes Criminal Law and Administration after the first term, and it is not in your plan yet.${maybe}` });
  if (at === 1 && !transfer) { if (short('graded2')) out.push({ key: 'graded', title: `${R.graded2} graded units`, text: `Your second term needs at least ${R.graded2} graded units. Add ${left('graded2')} more for ${L}.` }); return out; }
  if (short('saw') || short('sp')) { const both = short('saw') && short('sp'), late = short('writingdeadline'); out.push({ key: 'writing', title: both ? 'Two writing requirements' : short('saw') ? 'Supervised Analytic Writing' : 'Substantial Paper', text: `${both ? 'You need one 3-unit Supervised Analytic Writing paper and one 2-unit Substantial Paper.' : short('saw') ? 'You need one graded 3-unit paper with a supervisor.' : 'You need one 2-unit paper.'}${late ? ' The first one is due before your next-to-last term.' : ''}${maybe && ' If you already wrote one, mark it in your plan.'}` }); }
  if (short('pr')) out.push({ key: 'pr', title: 'Professional responsibility', text: `You need one legal ethics course of at least ${R.pr} units.${maybe}` });
  if (short('exp')) out.push({ key: 'exp', title: 'Experiential units', text: `You need ${left('exp')} more experiential ${left('exp') === 1 ? 'unit' : 'units'}, from clinics, simulations, or field placements.` });
  if (get('ccc')?.need_key) out.push({ key: 'ccc', title: 'Cross-cultural competency', text: `You need a second experience, from a class, clinic, or program that is designated for it.${maybe}` });
  return out;
}
export { effectiveTerm, takenMap } from './planops.js';
