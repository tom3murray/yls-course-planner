// J.D. degree audit. Pure functions, no DOM. Rules and their sources: docs/REQUIREMENTS.md. The registrar has the final word.
import { termsOf } from './store.js';
import { KINDS, unitsOf, listingOf, effectiveTerm, termCodes, canonical, isTransfer, isAway, partners, isFieldwork } from './planops.js';
import { termLabel, seasonOf } from './format.js';

const BULLETIN = 'https://catalog.yale.edu/law/academic-requirements-options/';
export const SOURCES = {
  bulletin: { label: 'YLS Bulletin, Academic Requirements and Options', url: BULLETIN },
  writing: { label: 'YLS Registrar, Writing Requirements', url: 'https://law.yale.edu/about-yale-law-school/offices-services/registrar/forms-policies/writing-requirements' },
  courses: { label: 'YLS:Courses', url: 'https://courses.law.yale.edu/' },
  degreeAudit: { label: 'Yale Degree Audit', url: 'https://degreeaudit.yale.edu' },
};
// The two papers, one plain sentence each. Used wherever they are explained.
export const PAPERS = { saw: 'A graded research paper of at least 3 units that one professor supervises closely and approves.', sp: 'A second paper of at least 2 units, graded or credit/fail, that a professor accepts for this requirement.' };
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
const SIMULATION = /trial practice|pretrial|negotiating|advocacy in|crisis management/i; // enrolled like a clinic, but no clients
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
    crim: req.includes('crim') || /^criminal law and administration/i.test(title), clinic: kind === 'field' || /clinic|externship/i.test(title) || (o?.en === 'clinic' && !SIMULATION.test(title)), paper: /paper/i.test(o?.ev ?? '') && !/short response/i.test(o?.ev ?? '') };
}
// Which of the four one-per-course requirements each course counts for. A student's `tag` always wins. The others are placed so that the fewest
// of the two (PR, experiential) stay unmet, and then so that the fewest units are still needed. prior: {pr: already met, exp: (list) => earlier units}.
export function assign(list, next, { pr: prDone = false, exp: before = () => 0 } = {}) {
  const out = new Map(), free = [];
  for (const x of list) {
    const pr = x.req.includes('pr'), exp = x.req.includes('exp') && !x.alone;
    if (x.tag) out.set(x, x.tag); else if (pr && exp) free.push(x); else if (pr) out.set(x, 'pr'); else if (x.req.includes('exp')) out.set(x, 'exp');
  }
  const base = (id) => [...out].filter(([x, v]) => v === id && !(id === 'exp' && x.alone)).map(([x]) => x);
  const past = (x) => x.term < next, prA = base('pr'), expA = base('exp'), prOK = (l) => prDone || l.some((x) => x.u >= R.pr);
  // [unmet, units still needed, no PR, the same two for finished terms only, units given up, term]: smaller is better, from the left.
  const cost = (p, e, pick) => { const need = (l) => Math.max(0, R.exp - sum(l) - before(l)), a = need(e), ok = prOK(p), pp = prOK(p.filter(past)), pe = need(e.filter(past));
    return [+!ok + +(a > 0), (ok ? 0 : R.pr) + a, +!ok, +!pp + +(pe > 0), (pp ? 0 : R.pr) + pe, pick?.u ?? 0, +(pick?.term ?? 0)]; };
  // One course of 2 units meets PR, so at most one shared course ever has to go there.
  let best = null;
  for (const pick of [null, ...free.filter((x) => x.u >= R.pr)]) {
    const c = cost(pick ? [...prA, pick] : prA, [...expA, ...free.filter((x) => x !== pick)], pick), d = best ? c.findIndex((v, i) => v !== best.c[i]) : -1;
    if (!best || (d >= 0 && c[d] < best.c[d])) best = { c, pick };
  }
  for (const x of free) out.set(x, x === best.pick ? 'pr' : 'exp');
  return out;
}

// Courses that change every time, or run over several terms, may be taken again for credit.
const AGAIN = /directed research|reading group|supervised|externship|^advanced .*(clinic|fieldwork|project)|workshop/i;
const markRepeats = (list) => { const seen = new Map(); for (const x of list) { if (!x.g || x.o?.yl || x.kind !== 'class' || AGAIN.test(x.title)) continue; seen.has(x.g) ? (x.again = seen.get(x.g)) : seen.set(x.g, x.term); } };

// The four requirements of which one course can meet only one, as they read inside a sentence.
export const ONE_OF = { pr: 'professional responsibility', exp: 'experiential units', saw: 'Supervised Analytic Writing', sp: 'the Substantial Paper' };
// items: see docs/ARCHITECTURE.md. `courses` lists what counts, and what looks as if it should but does not:
// [{term, i, title, u, hi, on, why, to: requirements it could count for instead, tag}]. i is the place in the term's list. `check`: met, but something is left to ask the registrar.
// `step` is what to do next, in one or two plain sentences. Also `need_key`, the kind of course that would fix an unmet item, and `hi` on the unit total.
// The item writingdeadline also has `due`, the date in words, and `pen`, the next-to-last term.
// headline: {text, tone: 'ok'|'warn'} for a student near the end or with an empty past term, or null. blank: past terms with nothing in them.
export function audit(state, D) {
  const next = D.next, span = termsOf(state), start = state.profile.start, joint = !!state.profile.joint;
  const transfer = isTransfer(state), credit = state.profile.credit ?? {}, res = span.filter((t) => !isAway(state, t)); // res: terms in residence here
  const codes = termCodes(state, D), byTerm = new Map(codes.map((c) => [c, effectiveTerm(state, c, D).entries.map((e, i, l) => ({ ...resolve(e, c, D), i, alone: isFieldwork(e, c, D) && partners(e, c, D, l).length > 0 }))]));
  // First-term courses are fixed, so credit them when the student has not listed them. Transfers took theirs at another school.
  const assumed = !!start && !transfer && !isAway(state, start) && !byTerm.get(start)?.length;
  if (assumed) byTerm.set(start, [{ term: start, title: 'First-term required courses', u: R.first, hi: R.first, kind: 'class', req: [], gm: 3, assumed: true }]);
  const every = [...byTerm.values()].flat(); markRepeats(every);
  const all = every.filter((x) => !x.again), past = (x) => x.term < next, later = transfer ? all : start ? all.filter((x) => x.term > start) : all.filter((x) => !x.req.includes('first'));
  // Earlier credit. A transfer's comes from another school, so it adds to everything here. For anyone else it is the total so far
  // (through the term before `asOf`, when that is known), so it only adds what the listed courses do not already show.
  const early = (n, list) => { const c = Math.min(Number(n) || 0, transfer ? R.transfer : Infinity); return transfer ? c : Math.max(0, c - sum(list.filter((x) => x.term < (credit.asOf ?? next)))); };
  const jobs = assign(all, next, { pr: !!credit.pr, exp: (l) => early(credit.exp, l) }), job = (id) => all.filter((x) => jobs.get(x) === id && !(id === 'exp' && x.alone));
  const items = [], split = (l) => [sum(l.filter(past)), sum(l.filter((x) => !past(x)))];
  const FIX = { crim: 'crim', pr: 'pr', exp: 'exp', ccc: 'ccc', sp: 'writing' };
  const put = (id, title, need, have, planned, text, source = SOURCES.bulletin, status, fixable = true) => { const st = status ?? (have >= need ? 'done' : have + planned >= need ? 'ontrack' : 'short'); items.push({ id, title, need, have, planned, status: st, text, source, need_key: st === 'short' && fixable ? FIX[id] ?? null : null }); };
  const inOrder = (l) => [...l].sort((a, b) => (a.term < b.term ? -1 : a.term > b.term ? 1 : 0));
  const told = 'You marked this as done.';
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
    if (!transfer) goal('afterfirst', 'Units after the first term', R.afterFirst, later, 'units after the first term', 'Of your 83 units, 66 must come after your first term.', { plus: early(Math.max(0, (Number(credit.units) || 0) - R.first), later) });
    const gone = joint ? span.filter((t) => isAway(state, t)) : [], prior = transfer ? 2 : +(gone.length > 0), n = res.length + prior, took = res.filter((c) => c < next).length + (transfer ? 2 : +gone.some((t) => t < next)); // an approved joint degree supplies one of the six terms
    const also = joint ? (prior ? ' One of them is your joint-degree term.' : ' An approved joint degree can supply one of the six.') : '';
    put('terms', 'Six terms in residence', R.terms, took, n - took, transfer ? `We count two terms at your first school and ${res.length} at Yale. You must spend at least ${R.transferTerms} here.` : n >= R.terms ? `Your plan covers ${n} terms.${span.length > res.length ? ' Terms away do not count.' : ''}${also}` : `Your plan covers ${n} of 6 terms.${span.length > res.length ? ' Terms away do not count.' : ''}${also || ' Check your graduation term.'}`);
    const f = byTerm.get(start), fu = sum(f);
    if (!transfer && f.length) put('first', 'First-term courses', R.first, past(f[0]) ? fu : 0, past(f[0]) ? 0 : fu, `Constitutional Law, Contracts, Procedure, Torts and Regulation, and Introduction to Legal Analysis and Writing, all credit/fail.${assumed ? ' We assume you took all five.' : fu < R.first ? ` Your plan lists ${fu} of ${R.first} units for that term.` : ''}`);
  }
  const crim = all.filter((x) => x.crim), ck = credit.crim || crim.filter(past).length ? 'done' : crim.length ? 'ontrack' : 'short';
  put('crim', 'Criminal Law and Administration', 1, +(ck === 'done'), +(ck === 'ontrack'), credit.crim ? told : crim.length ? `${ck === 'done' ? 'Taken' : 'Planned'}: ${crim[0].title}, ${termLabel(crim[0].term)}.` : 'Not in your plan yet. Take it in any term after your first.', SOURCES.bulletin, ck);
  const pr = job('pr').filter((x) => x.u >= R.pr).sort((a, b) => (a.term < b.term ? -1 : 1))[0], prS = credit.pr ? 'done' : pr ? (past(pr) ? 'done' : 'ontrack') : 'short';
  put('pr', 'Professional responsibility', R.pr, prS === 'done' ? pr?.u ?? R.pr : 0, prS === 'ontrack' ? pr.u : 0, credit.pr ? told : pr ? `${prS === 'done' ? 'Taken' : 'Planned'}: ${pr.title}, ${termLabel(pr.term)}.${pr.req.includes('exp') ? ' It could count as experiential instead, but not as both.' : ''}` : 'Add one legal ethics course of at least 2 units. Check separately that it meets your state bar’s rules.', SOURCES.bulletin, prS);
  const expPlus = early(credit.exp, job('exp'));
  goal('exp', 'Experiential units', R.exp, job('exp'), 'experiential units', job('exp').length || expPlus ? '' : pr?.req.includes('exp') ? `${pr.title} counts for professional responsibility instead, because one course can meet only one of the two.` : 'These are courses where you practice legal work: clinics, simulations, and field placements.', { plus: expPlus });
  if (!start || start >= '202303') {
    // Orientation is the first experience. The second comes from a course, a clinic, or an approved program, and by the first clinic or placement if there is one.
    const first = (l) => inOrder(l)[0], ccc = first(all.filter((x) => x.req.includes('ccc'))), clinic = first(all.filter((x) => x.clinic)), late = !!(ccc && clinic && ccc.term > clinic.term), gone = !!clinic && past(clinic), at = (x) => `${x.title}, ${termLabel(x.term)}`;
    const s = credit.ccc || (ccc && past(ccc) && (!late || gone)) ? 'done' : ccc && (!late || gone) ? 'ontrack' : 'short', check = !credit.ccc && late && gone, what = 'You need a second experience on bias, racism, and working across cultures. Orientation was the first.';
    const lost = !credit.ccc && gone && (late || !ccc) && [...new Set(all.filter((x) => x.term <= clinic.term && x.i != null).flatMap((x) => { const { entries } = effectiveTerm(state, x.term, D); return partners(entries[x.i], x.term, D, entries); }).filter((o) => o.req.includes('ccc')).map((o) => o.title))][0]; // the other half of a clinic that may simply not be entered
    const ask = lost ? `${lost} counts for it, so add it if you took it.` : 'If that clinic or an approved program counted, mark it as done. Otherwise ask the registrar.';
    put('ccc', 'Cross-cultural competency', 2, s === 'done' ? 2 : 1, s === 'ontrack' ? 1 : 0, (credit.ccc ? told : check ? `Your second experience (${at(ccc)}) comes after your first clinic or placement (${at(clinic)}), and it was due by then. ${ask}`
      : late ? `Your second experience (${at(ccc)}) comes too late, because it is due by your first clinic or placement (${at(clinic)}). Add one by ${termLabel(clinic.term)}, or move the clinic later.`
        : ccc ? `Orientation was the first of two experiences. The second is ${at(ccc)}.`
          : gone ? `${what} The second was due by your first clinic or placement (${at(clinic)}). ${ask}` : `${what} Add a course that counts${clinic ? ` by ${termLabel(clinic.term)}, when you take your first clinic or placement (${clinic.title})` : ''}, or mark it as done if you attended an approved program.`) + (start ? '' : ' Applies if you started in Fall 2023 or later.'), SOURCES.bulletin, s);
    Object.assign(items.at(-1), { ...(check && { check }), ...(clinic && !gone && { by: clinic.term }), uses: ccc });
  }
  // Writing. Only the student knows which paper is for which requirement, so nothing is assumed.
  const finish = (l, need) => { let n = 0; for (const x of [...l].sort((a, b) => (a.term < b.term ? -1 : 1))) if ((n += x.u) >= need) return x.term; return null; };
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
  write('saw', 'Supervised Analytic Writing', R.saw, saw, `${PAPERS.saw} A course with a paper does not meet this by itself: a professor must agree to supervise and approve yours.${mark}`, `${extraSaw.length ? ` You marked more than one, so ${names(extraSaw)} does not count here.` : ''}${sawAll.length > sawOK.length ? ' Work that is ungraded or outside the Law School cannot count.' : ''}${new Set(saw.map((x) => x.title)).size > 1 ? ' You marked more than one course, which works only if they are parts of the same paper.' : ''}`, SOURCES.writing);
  write('sp', 'Substantial Paper', R.sp, sp, `${PAPERS.sp}${hint || mark}`, '', SOURCES.writing);
  const pen = start ? (joint ? res[3] : res.at(-2)) : null;
  if (pen) {
    const y = +pen.slice(0, 4), due = seasonOf(pen) === 'fall' ? `August 1, ${y}` : EXAMS_END[y - 1] ?? `the last day of Fall ${y - 1} exams`;
    const ends = [finish(saw, R.saw), finish(sp, R.sp)].filter(Boolean).sort(), end = ends[0], s = credit.saw || credit.sp ? 'done' : end && end < pen ? (end < next ? 'done' : 'ontrack') : 'short';
    put('writingdeadline', 'First writing requirement on time', 1, +(s === 'done'), +(s === 'ontrack'), credit.saw || credit.sp ? told : `Finish one of the two papers, with a final grade, by ${due}.${s === 'short' ? (end ? ` Your plan finishes the first in ${termLabel(end)}, which is too late.` : '') : ` Your plan finishes one in ${termLabel(end)}.`}`, SOURCES.writing, s);
    Object.assign(items.at(-1), { due, pen }); // pen: the term one may not register for until the first paper is done
  }
  const graded = later.filter((x) => x.gm === 1 || x.gm === 2), opt = sum(graded.filter((x) => x.gm === 2));
  const openU = (l) => sum(l.filter((x) => x.open));
  goal('graded', transfer ? 'Graded units' : 'Graded units after the first term', R.graded, graded, 'graded units', transfer && !credit.graded ? 'Ask the registrar how many graded units carry over from your first school.' : `${transfer ? '' : 'Of the units after your first term, 51 must be graded, not credit/fail.'}${opt ? ` ${un(opt)} may be taken graded or credit/fail. We count them as graded.` : ''}`.trim(), { plus: early(credit.graded, graded), open: openU(later) });
  const second = start && !transfer ? res[1] : null, g2 = second ? graded.filter((x) => x.term === second) : [];
  const covered = (c) => !!credit.units && c < next; // that term is inside the student's running total, so its own list may be partial
  if (second && !(covered(second) && !byTerm.get(second)?.length)) goal('graded2', 'Graded units in the second term', R.graded2, g2, `graded units for ${termLabel(second)}`, '', { open: openU(byTerm.get(second) ?? []) }); if (second < next && items.at(-1).id === 'graded2') items.at(-1).step = `You listed ${sum(g2)} graded units for ${termLabel(second)}, and the rule is ${R.graded2}. Add any course that is missing.`;
  const rr = [...groups, ...super_];
  cap('research', 'Supervised research and reading', R.research, rr, 'supervised research, supervised reading, and reading groups');
  cap('groups', 'Reading groups', R.groups, groups, 'reading groups');
  cap('student', 'Ungraded student-directed work', R.student, student, 'ungraded student-directed programs, such as journals and moot court');
  cap('outside', 'Courses outside the Law School', R.outside, outside, 'courses outside the Law School', `${joint ? 'With 12 units of joint-degree credit, no other outside courses count. ' : ''}No more than ${R.language} of the 12 may be foreign language study.`);

  // Which courses count for what, and why the others do not.
  const twice = every.filter((x) => x.again), lateOnes = twice.filter((x) => later.some((y) => y.term === x.term) || x.term > (start ?? ''));
  const row = (id, x, why = '') => { const now = jobs.get(x), can = [x.req.includes('pr') && x.u >= R.pr && 'pr', x.req.includes('exp') && !x.alone && 'exp'].filter(Boolean);
    return { term: x.term, i: x.i, title: x.title, u: x.u, hi: x.hi, on: !why, why: why || (x.tag === id && ['pr', 'exp'].includes(id) && !x.req.includes(id) ? 'You chose this. YLS:Courses does not list it for this.' : ''), tag: x.tag, to: x.i == null || x.again || !ONE_OF[id] ? [] : !why ? can.filter((k) => k !== id) : now !== id && can.includes(id) ? [id] : [] }; };
  const again = (x) => (x.again === x.term ? 'Listed twice, so it counts once' : `Repeats ${termLabel(x.again)}, and a course counts once`), other = (x) => `Counts for ${ONE_OF[jobs.get(x)]} instead`;
  const show = (id, on, off = [], rep = () => false) => { const it = items.find((i) => i.id === id); if (it) it.courses = [...inOrder(on).map((x) => row(id, x)), ...inOrder(off.map(([x]) => x)).map((x) => row(id, x, off.find(([y]) => y === x)[1])), ...twice.filter(rep).map((x) => row(id, x, again(x)))]; };
  const is = (k) => (x) => x.req.includes(k), cccOf = items.find((i) => i.id === 'ccc');
  show('crim', credit.crim ? [] : crim.slice(0, 1), [], (x) => x.crim);
  show('pr', pr && !credit.pr ? [pr] : [], all.filter((x) => (is('pr')(x) || x.tag === 'pr') && (x !== pr || credit.pr)).map((x) => [x, x.u < R.pr ? `Only ${un(x.u)}, and this needs ${R.pr}` : jobs.get(x) !== 'pr' ? other(x) : credit.pr ? 'You marked this as done' : 'One course is enough']), is('pr'));
  show('exp', job('exp'), all.filter((x) => (is('exp')(x) || x.tag === 'exp') && (x.alone || jobs.get(x) !== 'exp')).map((x) => [x, x.alone ? 'Clinic fieldwork counts only with its seminar in the same term' : other(x)]), is('exp'));
  if (cccOf) { const u = cccOf.uses; delete cccOf.uses; show('ccc', u && !credit.ccc && (cccOf.status !== 'short') ? [u] : [], u && cccOf.status === 'short' ? [[u, 'After your first clinic or placement']] : []); }
  show('saw', saw, sawAll.filter((x) => !saw.includes(x)).map((x) => [x, x.kind === 'outside' ? 'Work outside the Law School cannot count' : x.gm === 3 ? 'Ungraded work cannot count' : credit.saw ? 'You marked this as done, and only one counts' : 'Only one can count']));
  show('sp', credit.sp ? [] : sp, job('sp').filter((x) => credit.sp || !sp.includes(x)).map((x) => [x, credit.sp ? 'You marked this as done' : 'Work outside the Law School cannot count']));
  const ungraded = (l) => l.filter((x) => !(x.gm === 1 || x.gm === 2)).map((x) => [x, x.open ? 'Not known until you choose a class' : x.gm === 3 ? 'Credit/fail' : 'Grading not listed']);
  show('graded', graded, ungraded(later), (x) => lateOnes.includes(x)); if (second) show('graded2', g2, ungraded(later.filter((x) => x.term === second)), (x) => x.term === second);
  show('classroom', all.filter((x) => x.kind === 'class'), all.filter((x) => x.kind !== 'class').map((x) => [x, `${KINDS[x.kind]} does not count here`]), () => true); show('afterfirst', later, [], (x) => lateOnes.includes(x));
  show('research', rr); show('groups', groups); show('student', student); show('outside', outside);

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
    if (res.length > 1 && code === res.at(-1) && saw.length && saw.every((x) => x.term === code)) w.push('Many professors will not supervise a Supervised Analytic Writing paper that starts in the last term. Start earlier.');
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
  const slow = left.length === 1 && gap('saw') ? ' Many professors will not supervise a Supervised Analytic Writing paper that starts in the last term, so ask one now.' : '';
  const wd = it('writingdeadline'), late = wd?.status !== 'short' ? '' : wd.pen <= next ? ` The first of your two papers was due by ${wd.due}, so ask the registrar about it.` : ` The first of your two papers is due by ${wd.due}, and nothing in your plan meets that yet.`;
  const ask = it('ccc')?.check ? ' Also ask the registrar about the timing of your second cross-cultural experience.' : '';
  if (!miss.length) return late || ask ? { tone: 'warn', text: `Your courses cover the degree by ${last}.${late}${ask}` } : { tone: 'ok', text: `Nothing blocks graduation in ${last}, as long as you finish what is planned.` };
  if (!left.length) return { tone: 'warn', text: `Your last term, ${last}, is over, but this still shows ${and(miss)} missing. Check your graduation term, or add what you took.` };
  // Room: up to 16 units a term. A full term can still take a requirement when a class in it is replaced, but it adds no units.
  const here = left.map((t) => byTerm.get(t) ?? []), space = (f) => here.reduce((n, l) => n + Math.max(0, R.max - sum(l, f)), 0), room = space((x) => x.u), tight = space((x) => x.hi), slots = here.flat().filter((x) => x.open).reduce((n, x) => n + x.u, 0);
  const vary = [...byTerm.values()].flat().filter((x) => x.term < next && !x.again && x.hi > x.u), spare = sum(vary, (x) => x.hi - x.u); // finished classes whose units the student has not chosen yet
  const lack = Math.max(0, Math.max(gap('units'), gap('classroom'), gap('graded'), gap('afterfirst')) - spare), courses = gap('exp') + (gap('pr') && R.pr) + (gap('saw') && R.saw) + (gap('sp') && R.sp) + (gap('crim') && 3) + (gap('ccc') && 2);
  const when = left.length === 1 ? `in ${termLabel(left[0])}, your last term` : 'in your last two terms', full = left.length === 1 ? `${termLabel(left[0])} already has ${un(sum(here[0]))}` : 'Your last two terms are already full';
  const depends = tight < room ? ` It depends on the units you choose for ${and([...new Set(here.flat().filter((x) => x.hi > x.u).map((x) => x.title))])}.` : '';
  const first = spare && gap('units') ? ` Choosing the units you took in past classes can supply up to ${spare} of them.` : '';
  const fit = gap('terms') ? 'More courses cannot replace a term in residence, so check your graduation term or ask the registrar.'
    : lack > room ? (room ? `This does not fit ${when}: there is room for only ${more(room)} under the 16-unit limit. Ask the registrar about your options.` : `${full}, and 16 is the most a term allows, so more units do not fit. Ask the registrar about your options.`)
      : courses <= room + slots ? `This can fit ${when}${room ? `: there is room for ${tight < room ? `${tight} to ${more(room)}` : more(room)}` : ''}${slots ? `${room ? ', plus' : ', in the'} ${un(slots)} with no class chosen yet` : ''}.${depends}`
        : room ? `There is room for only ${more(room)} ${when}, so replace a class you do not need with one that counts.` : `${full}, so replace a class you do not need with one that counts.`;
  return { tone: 'warn', text: `To graduate in ${last} you still need ${and(miss)}.${first} ${fit}${slow}${late}` };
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
