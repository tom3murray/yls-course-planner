// The schedule builder. Pure functions, no DOM. build() makes one schedule for next term that keeps every wish, or says what to change.
// Nothing here depends on the year: the units and requirements come from the degree rules, the classes from the catalog. tests/unit/suggest.test.mjs compares it with a search of its own that tries everything.
import { DAYS_LONG, seasonOf, time } from './format.js';
import { termsOf, isTransfer, schedOf } from './store.js';
import { isBlackLetter } from './blackletter.js';
import { examIssues, freeDays, totals, withUnits } from './schedule.js';
import { examCount } from './exams.js';
import { evalFor, evalForProfCourse } from './evals.js';
import { profId } from './profhist.js';
import { audit, gaps, RULES } from './requirements.js';
import { useClass } from './degree.js';
import { openNeeds } from './needs.js';
import { canonical, clinicName, clinicPair, effectiveTerm, isAway, notEntered, takenMap, titleOf, roomOf, totalUnits } from './planops.js';
import { catchesOf, wayOf } from './catches.js';
import { missingPre, missingPair, repeatOf, siblingOf, subjectOf } from './relations.js';
import { EARLIEST, LATEST, otherHalf } from './filters.js';

/** What a student can wish for. off: days without class (1 = Monday). from, until: no class before, or after, this minute of the day. closed: bidding is over, so a class with limited seats is not open either (read from the dates, not a wish). */
export const WISHES = { off: [], from: null, until: null, closed: false };
const CRIM = 'criminal-law-and-administration';
const list = (a, w = 'and') => (a.length < 3 ? a.join(` ${w} `) : `${a.slice(0, -1).join(', ')}, ${w} ${a.at(-1)}`);
const n = (k, one) => `${k} ${one}${k === 1 ? '' : 's'}`, clock = (m) => (m === 720 ? 'noon' : time(m).replace(':00', ''));
const overlap = (a, b) => (a.m ?? []).some((x) => (b.m ?? []).some((y) => x[0] === y[0] && x[1] < y[2] && y[1] < x[2]));
const offering = (D, crn) => D.offering.get(`${D.next}-${crn}`), classesOf = (D, crns) => crns.map((x) => offering(D, x)).filter(Boolean);
/** What the student heard about a class: 'in', 'wait', 'out' or undefined. */
export const markOf = (o, state) => state.bids?.[o.t]?.status?.[o.crn];
const needsAsking = (o) => o.en === 'permission' || o.en === 'clinic', shut = (o, c) => needsAsking(o) || (!!c.closed && o.en === 'limited');
/** The sections of Criminal Law next term: by the id of the course, and by the catalog's mark only if no class has that id. */
const crimOf = (D) => { const l = D.byTerm.get(D.next) ?? [], id = canonical(CRIM, D), own = l.filter((o) => o.g === id); return own.length ? own : l.filter((o) => o.req.includes('crim')); };
const isCrim = (o, D) => crimOf(D).includes(o);

/** What a class does against the wishes, in a few words. '' when it keeps them. */
export function breaks(o, c) {
  const m = o.m ?? [], days = [...new Set(m.map((x) => x[0]).filter((d) => c.off.includes(d)))], first = Math.min(...m.map((x) => x[1])), last = Math.max(...m.map((x) => x[2]));
  return [days.length && `meets on ${list(days.map((d) => DAYS_LONG[d]))}`, c.from && first < c.from && `starts at ${time(first)}`, c.until && last > c.until && `ends at ${time(last)}`].filter(Boolean).join(' and ');
}

/** What My plan says about this student: year (0 when unknown), second (the second term), needs [{key}], unknown: earlier classes are missing, ahead: terms left with this one. */
export function standing(state, D) {
  const terms = termsOf(state), at = terms.indexOf(D.next); if (at < 0) return { year: 0, second: false, needs: [], unknown: false, ahead: 6 };
  const unknown = at > 0 && notEntered(state, D).length > 0;
  return { year: Math.min(3, Math.floor(at / 2) + 1 + (isTransfer(state) ? 1 : 0)), second: at === 1 && !isTransfer(state), needs: (gaps(state, D) ?? []).filter((x) => !unknown || x.key !== 'crim'), unknown, ahead: terms.slice(at).filter((t) => !isAway(state, t)).length };
}
/** The units of work without a class that My plan has for next term: research with a professor, a journal. */
const workOf = (state, D) => (state.plan?.[D.next] ?? []).filter((e) => !e.g && !e.ask);
const otherUnits = (state, D) => totals([], workOf(state, D)).own;
/** The record of this student with these classes, and only these, on the schedule. */
const withPicks = (crns, state, term) => { const x = schedOf(term, state); return { ...state, sched: { ...state.sched, [term]: { ...x, list: x.list.map((l, i) => (i === x.active ? { ...l, picks: crns } : l)) } } }; };

/** About how many units fit this student: what is left for the degree, spread over the terms that are still empty. */
function aimFor(state, D, who) {
  const usual = Math.min(RULES.max, RULES.min + 2); if (!who.year || who.unknown || who.second) return usual;
  const u = audit(state, D).items.find((x) => x.id === 'units'), open = termsOf(state).filter((t) => t >= D.next && !isAway(state, t) && (t === D.next || !effectiveTerm(state, t, D).entries.length));
  return u ? Math.max(RULES.min, Math.min(RULES.max, (u.need - u.have - u.planned + totalUnits(effectiveTerm(state, D.next, D).entries, D.next, D)) / Math.max(1, open.length))) : usual;
}

// ---- the classes that may be used
const SIDE = /reading group|rdggrp|directed (research|reading)|supervised|fieldwork|workshop|independent|externship/i;
/** May the builder add this class by itself? Only one that is open to everyone, meets at a set time, and that this student can take. named: it is in a domain they chose, so a workshop or a class one cannot drop is fine too. */
function mayAdd(o, { D, state, c, others }, named) {
  if (o.hid || shut(o, c) || o.yl || o.pair?.length || !(o.u >= 2) || !o.m?.length || o.m.some((m) => !m[0]) || o.req.includes('first') || o.req.includes('rg')) return false;
  if (!named && o.req.includes('nodrop')) return false; if (SIDE.test(named ? o.title.replace(/workshop/i, '') : o.title)) return false;
  return !siblingOf(o.g, others, D) && wayOf(o, { D, state })?.k !== 'only' && !missingPre(o, state, D).length;
}
const evaluation = (o, D) => { const own = evalFor(o); if (own?.rating != null) return own; for (const p of o.prof) { const e = evalForProfCourse(profId(p, D), o.g); if (e?.rating != null) return e; } return null; };
// The second term is for the courses others build on: what the catalog itself asks for before a later course, then the first course of a field.
const askedFor = (D) => new Set(D.groups.flatMap((g) => g.pre ?? []));
const BASIC = /^(property|contracts|constitutional law|international law|intellectual property|evidence|wills, trusts)/i, LATER = /^(federal courts|research methods|federal jurisdiction|professional responsibility|remedies|negotiat|advanced)|law firms|litigation/i;

/** One thing that can be chosen: a class, with the other half where a clinic has one. role: 'kept', 'plan' (in My plan for this term), 'need' (Criminal Law), 'want' (on the student's list) or 'fill' (added by us). bits: which goals it meets. */
function option(os, role, score, ctx) {
  const { D, state, topics } = ctx, us = withUnits(os, state.plan?.[D.next]), sum = (f) => us.reduce((k, x) => k + f(x), 0), ids = os.flatMap((x) => x.prof.map((p) => profId(p, D))), prefs = state.prefs?.profs ?? {}, ev = evaluation(os[0], D), mark = markOf(os[0], state);
  const has = (k) => os.some((o) => o.req.includes(k)), units = sum((x) => x.u ?? 0), doubt = mark === 'wait' || (role !== 'kept' && mark !== 'in' && os.some((o) => shut(o, ctx.c)));
  return { os, role, g: os[0].g, units, doubt, graded: sum((x) => (x.gm === 1 || x.gm === 2 ? x.u ?? 0 : 0)), exams: examCount(os), m: os.flatMap((o) => o.m ?? []),
    bits: topics.reduce((b, t, i) => b | (role !== 'kept' && os.some((o) => t.crns.includes(o.crn)) ? 1 << i : 0), 0) | (os.some((o) => isCrim(o, D)) ? GOAL.crim : 0) | (os.some((o) => o.req.includes('pr') && o.u >= 2) ? GOAL.pr : 0) | (has('exp') ? GOAL.exp : 0) | (has('ccc') ? GOAL.ccc : 0),
    score: score + (ids.some((x) => prefs[x] === 'like') ? 12 : 0) - (ids.some((x) => prefs[x] === 'avoid') ? 30 : 0) + (ev ? Math.max(-10, Math.min(10, (ev.rating - 3.9) * 9)) : 0) - (doubt ? 8 : 0) - (role === 'fill' && os[0].en !== 'open' ? 6 : 0) };
}
const GOAL = { crim: 1 << 20, pr: 1 << 21, exp: 1 << 22, ccc: 1 << 23 }; // the lower bits are the chosen domains
/** [[options of one course]]: what the student planned, what they need, what is on their list, and what we may add. */
function coursesFor(ctx) {
  const { D, term, state, kept, skip, c, who, topics } = ctx, byG = new Map(), out = [], seen = new Set([...kept.map((o) => o.g), ...skip]), fine = (os) => !os.some((o) => breaks(o, c));
  for (const o of D.byTerm.get(term) ?? []) if (markOf(o, state) !== 'out') byG.set(o.g, [...(byG.get(o.g) ?? []), o]);
  const add = (g, role, score, prof) => {
    if (seen.has(g) || !byG.has(g)) return; seen.add(g); const all = byG.get(g), ask = role !== 'need' && !c.closed && all.every(needsAsking), l = []; // a class that one must apply for is used only if the student chose it, and while one still can
    for (const o of all) { if (wayOf(o, { D, state })?.k === 'only' || (!ask && shut(o, c) && markOf(o, state) !== 'in')) continue; const halves = missingPair(o, [], D); for (const os of halves.length ? halves.map((y) => [o, y]) : [[o]]) { if (os[1]) seen.add(os[1].g); if (fine(os)) l.push(option(os, role, score + (prof && o.prof.includes(prof) ? 12 : 0), ctx)); } }
    if (l.length) out.push(l);
  };
  for (const e of state.plan?.[term] ?? []) if (e.g) add(canonical(e.g, D), 'plan', 50, e.prof);
  if (who.needs.some((x) => x.key === 'crim') && !kept.some((o) => isCrim(o, D))) for (const g of new Set(crimOf(D).map((o) => o.g))) add(g, 'need', 46);
  roomOf(state, D).forEach((e, i) => { const o = e.g && byG.get(e.g)?.[0]; if (o && (e.again || !repeatOf(o, state, D)) && !missingPre(o, state, D).length) add(e.g, 'want', 34 - Math.min(i, 8) * 1.5, e.prof); });
  const others = new Set([...takenMap(state, D).keys(), ...seen, ...Object.entries(state.plan ?? {}).filter(([t]) => t !== term).flatMap(([, l]) => (l ?? []).map((e) => e.g).filter(Boolean))]), need = (k) => who.needs.some((x) => x.key === k), helps = who.second ? 0 : who.ahead > 3 ? 4 : [0, 20, 14, 9][who.ahead] ?? 4, asked = who.second ? askedFor(D) : null;
  for (const [g, os] of byG) {
    if (seen.has(g) || state.interest?.[g] === 'no') continue; const l = [];
    for (const o of os) { const named = topics.some((t) => t.crns.includes(o.crn)); if (!fine([o]) || !mayAdd(o, { ...ctx, others }, named)) continue;
      const first = !asked ? 0 : LATER.test(o.title) ? -16 : asked.has(o.g) ? 12 : BASIC.test(o.title) ? 8 : 0, x = option([o], 'fill', (isBlackLetter({ ...D.group.get(g), off: [o] }, state).v ? 6 : 0) + (named ? Math.max(0, first) : first) + helps * ['pr', 'exp', 'ccc'].filter((k) => need(k) && o.req.includes(k)).length + (need('writing') && /paper/i.test(o.ev ?? '') && o.gm !== 3 ? 3 : 0), ctx);
      if (!o.prof.some((p) => state.prefs?.profs?.[profId(p, D)] === 'avoid')) l.push(x); }
    if (l.length) out.push(l);
  }
  return out;
}

// ---- the search
const examCosts = new WeakMap();
/** What two exams cost a student: Infinity when nobody can sit both. Remembered, since the words of examIssues() take long to make. */
function examCost(a, b) { const m = examCosts.get(a) ?? examCosts.set(a, new Map()).get(a); if (!m.has(b.id)) m.set(b.id, examIssues([a, b]).reduce((s, x) => s + (x.k === 'overlap' ? Infinity : x.k === 'sameday' ? 9 : 5), 0)); return m.get(b.id); }
/** What two options cost together: Infinity when they cannot both be taken. */
function pairCost(a, b, { D, state, term }) {
  if (a.os.some((x) => b.os.some((y) => x.g === y.g || overlap(x, y)))) return Infinity;
  if ((a.role === 'fill' || b.role === 'fill') && subjectOf(a.g, D) === subjectOf(b.g, D)) return Infinity;
  if (a.os[0].en === 'clinic' && b.os[0].en === 'clinic') { const two = clinicPair(a.g, term, [b.g], state, D); if (two && !two.soft) return Infinity; }
  return a.os.reduce((s, x) => s + b.os.reduce((k, y) => k + examCost(x, y), 0), 0);
}
const ones = (x) => { let k = 0; while (x) { k += x & 1; x >>>= 1; } return k; };
/** The board of one search: every option with its number, and what each pair costs. */
function boardOf(ctx) {
  const courses = coursesFor(ctx), kept = ctx.kept.map((o) => option([o], 'kept', 0, ctx)), all = [...kept, ...courses.flat()], N = all.length, cost = new Float32Array(N * N);
  for (let i = kept.length; i < N; i++) for (let j = 0; j < i; j++) cost[i * N + j] = cost[j * N + i] = pairCost(all[i], all[j], ctx);
  let at = kept.length; return { all, N, cost, K: kept.length, groups: courses.map((l) => l.map(() => at++)) };
}
/** Picks from the board. goals: bits that the schedule must have. graded, sure: units it must have at least. apart(picked courses): false for a schedule that is too much like one before.
 *  The quick search keeps the best few at every number of units. Only when it finds nothing, the second one tries everything, so "nothing" is never said of something that exists. */
function find(ctx, { goals = 0, graded = 0, sure = 0, apart = () => true, quick = false } = {}) {
  const { all, N, cost, K, groups } = ctx.board, { min, max } = RULES, good = (s) => s.sel.length > K && s.units >= min && s.graded >= graded && s.sure >= sure && (s.bits & goals) === goals && apart(s.sel.slice(K).map((i) => all[i]), s);
  const put = (s, k) => { const x = all[k]; let near = 0; for (const i of s.sel) near += cost[k * N + i]; return near === Infinity || s.units + x.units > max ? null : { sel: [...s.sel, k], units: s.units + x.units, graded: s.graded + x.graded, sure: s.sure + (x.doubt ? 0 : x.units), bits: s.bits | x.bits, exams: s.exams + x.exams, score: s.score + x.score - near - (ctx.used.has(x.g) && x.role !== 'plan' && x.role !== 'need' ? 9 : 0) }; };
  const value = (s) => { const day = [0, 0, 0, 0, 0, 0, 0, 0]; for (const i of s.sel) for (const [d, a, b] of all[i].m) day[d] += b - a; // four classes, two exams and no day of more than five and a half hours are a normal term
    return s.score + ones(s.bits & goals) * 40 - Math.abs(s.units - ctx.aim) * 2 - Math.max(0, s.exams - 2) ** 2 * 12 - s.exams * 0.5 - Math.max(0, s.sel.length - 4) ** 2 * 9 - day.reduce((k, m) => k + (m ? 1.2 : 0) + Math.max(0, m - 330) / 10, 0); };
  let start = { sel: [], units: ctx.other, graded: 0, sure: ctx.other, bits: 0, exams: 0, score: 0 }; for (let i = 0; i < K; i++) { const s = put({ ...start, units: -1e3 }, i); start = { ...s, units: start.units + all[i].units }; }
  if (start.units > max || ctx.kept.some((o) => breaks(o, ctx.c))) return null;
  let beam = [start], best = null; start.v = value(start);
  for (const g of groups) {
    const next = beam.slice(); for (const s of beam) for (const k of g) { const t = put(s, k); if (!t) continue; t.v = value(t); next.push(t); if ((!best || t.v > best.v) && good(t)) best = t; }
    next.sort((a, b) => b.v - a.v); const had = new Map(); beam = next.filter((s) => { const k = s.units * 64 + ones(s.bits & goals), h = had.get(k) ?? 0; had.set(k, h + 1); return h < 12; });
  }
  if (best || quick) return best;
  const order = [...groups].sort((a, b) => ones(all[b[0]].bits & goals) - ones(all[a[0]].bits & goals)), rest = order.map(() => null); let acc = { units: 0, bits: 0 }; // what the courses from here on can still bring
  for (let i = order.length - 1; i >= 0; i--) rest[i] = acc = { units: acc.units + Math.max(...order[i].map((k) => all[k].units)), bits: order[i].reduce((b, k) => b | all[k].bits, acc.bits) };
  const deep = (s, i) => { if (good(s)) return s; if (i === order.length || s.units + rest[i].units < min || ((s.bits | rest[i].bits) & goals) !== goals) return null; for (const k of order[i]) { const t = put(s, k), hit = t && deep(t, i + 1); if (hit) return hit; } return deep(s, i + 1); };
  return deep(start, 0);
}

// ---- one schedule
const courses = (l) => [...new Set(l.flatMap((x) => x.os.map((o) => o.g)))].sort(), sameSet = (a, b) => a.length === b.length && a.every((x, i) => x === b[i]);
const free = (l, board) => l.filter((x) => (x.role === 'want' || x.role === 'fill') && !(x.bits & 0xfffff)).map((x) => x.g); // what we were free to choose. A class in a chosen domain may be in every schedule
function contextOf({ D, state, wishes, keep = [], skip = [], topics = [], seen = [], never = [] }) {
  const term = D.next, c = { ...WISHES, ...wishes }, s = withPicks(keep, { ...state, plan: { ...state.plan, [term]: (state.plan?.[term] ?? []).filter((e) => !skip.includes(canonical(e.g, D))) } }, term); useClass(state.profile?.start);
  const who = standing(s, D), ctx = { D, term, state: s, c, kept: classesOf(D, keep), skip, topics: topics.slice(0, 20), seen, who, aim: aimFor(s, D, who), other: otherUnits(s, D), used: new Set(seen.flatMap((r) => r.free)) };
  ctx.never = [...never.map((l) => classesOf(D, l).map((o) => o.g)), ...seen.map((r) => r.courses)].map((l) => [...new Set(l)].sort()); ctx.board = boardOf(ctx); return ctx;
}
const fresh = (ctx) => (l) => { const all = courses([...l, { os: ctx.kept }]); return !ctx.never.some((x) => sameSet(x, all)); }; // other courses than each one before, and than the saved ones
/** One that shares at most one freely chosen class with each before it. */
const distinct = (ctx) => (l) => { const mine = free(l); return fresh(ctx)(l) && ctx.seen.every((r) => mine.filter((g) => r.free.includes(g)).length <= (Math.min(mine.length, r.free.length) < 2 ? 0 : 1)); };
/** The next schedule: {crns, courses, free, units, other, sure, doubt, days, meets, none: [{word, fits}], notes}, or null when there is no other. */
function one(ctx) {
  const { D, who, topics } = ctx, can = (want) => find(ctx, want); let want = { apart: distinct(ctx), quick: true }, hit = ctx.seen.length ? can(want) : null; if (!hit) hit = can(want = { apart: fresh(ctx) }); if (!hit) return null;
  const last = who.ahead < 2 && !who.unknown, needs = ['crim', 'pr', 'exp', 'ccc'].filter((k) => GOAL[k] && who.needs.some((x) => x.key === k)), ask = (more) => { const y = can({ ...want, ...more }); if (y) { want = { ...want, ...more }; hit = y; } return !!y; }, goal = (b) => ask({ goals: (want.goals ?? 0) | b });
  if (ctx.kept.some((o) => markOf(o, ctx.state) === 'wait')) ask({ sure: RULES.min }); if (who.second) ask({ graded: RULES.graded2 }); if (last) for (const k of needs) goal(GOAL[k]);
  const none = topics.flatMap((t, i) => (goal(1 << i) || ctx.kept.some((o) => t.crns.includes(o.crn)) ? [] : [{ word: t.word, fits: !!find(ctx, { goals: 1 << i }) }])); if (!last && needs.includes('crim')) goal(GOAL.crim);
  return report(hit, none, ctx);
}

const REQS = { torts: 'Torts', crim: 'Criminal Law', pr: 'professional responsibility', ccc: 'cross-cultural competency', saw: 'Supervised Analytic Writing', sp: 'Substantial Paper' };
/** What a schedule meets of the degree, by the count of My plan, each with the classes that do it: [{key, text, by: [names]}]. [] when we do not know the student. */
function forDegree(os, state, D) {
  if (!state.profile?.start) return [];
  const { items } = audit(state, D), exp = items.find((i) => i.id === 'exp'), on = (i) => (i?.courses ?? []).filter((k) => k.on && k.term === D.next), units = on(exp).reduce((k, y) => k + y.u, 0), by = (i) => [...new Set(on(i).map((k) => { const o = os.find((y) => y.title === k.title); return o ? nameOf(o, D) : k.title; }))];
  return [...items.filter((i) => REQS[i.id] && ['done', 'ontrack'].includes(i.status) && on(i).length).map((i) => ({ key: i.id, text: REQS[i.id], by: by(i) })), ...(units ? [{ key: 'exp', text: `${units} experiential (hands-on) ${units === 1 ? 'unit' : 'units'}`, by: by(exp) }] : [])];
}
/** "Meets professional responsibility and cross-cultural competency (Human Rights Law), and 3 of 6 experiential (hands-on) units (Negotiating)": a class is named once. */
export function meetsLine(meets) {
  const by = new Map(); for (const m of meets) { const who = list(m.by.filter((t) => !t.toLowerCase().startsWith(m.text.toLowerCase()))); by.set(who, [...(by.get(who) ?? []), m.text]); }
  const parts = [...by].sort((a, b) => !!a[0] - !!b[0]).map(([who, l]) => (who ? `${list(l)} (${who})` : list(l))); // what its own name says comes first
  return parts.length ? `${meets.every((m) => m.key === 'exp') ? 'Adds' : 'Meets'} ${parts.length === 2 && /^[^(]*$/.test(parts[0]) ? parts.join(', and ') : list(parts)}.` : '';
}
/** The title without which half of a clinic it is, and up to its colon, unless another course of the term begins with the same words. */
const nameOf = (o, D) => { const t = (x) => (otherHalf(x, D) ? clinicName(x.title) : x.title).replace(/^\[(The|A)\] /, ''), head = (x) => t(x).split(': ')[0]; return (D.byTerm.get(D.next) ?? []).some((x) => head(x) === head(o) && t(x) !== t(o)) ? t(o) : head(o); };
function report(s, none, ctx) {
  const { D, c, who } = ctx, l = s.sel.map((i) => ctx.board.all[i]), os = l.flatMap((x) => x.os), crns = os.map((o) => o.crn), state = withPicks(crns, ctx.state, D.next), notes = [], name = (o) => nameOf(o, D), work = workOf(ctx.state, D).filter((e) => +e.u > 0);
  if (work.length) notes.push(`Counts ${n(ctx.other, 'unit')} of ${list(work.map((e) => titleOf(e, D)))} from My plan.`);
  const doubt = l.filter((x) => x.doubt); if (doubt.length) notes.push(`Only ${n(s.sure, 'unit')} if you do not get ${list(doubt.map((x) => name(x.os[0])))}.`);
  if (who.year && who.ahead < 2 && !who.unknown) { const t = openNeeds({ ...state, bids: { ...state.bids, [D.next]: { ...state.bids?.[D.next], status: {} } } }, D); /* as if they get in: what is not sure has a line of its own */ if (!t.some((x) => x.met)) notes.push(t.map((x) => x.before + (x.text ?? '')).join('').trim()); } // the last term: whatever is missing, in the words of the Schedule page
  else { if (who.second && s.graded < RULES.graded2) notes.push(`Only ${n(s.graded, 'unit')} here can be graded, and your second term needs at least ${RULES.graded2}.`); if (needsCrim({ crns }, { D, state: ctx.state })) notes.push('Goes without Criminal Law, which you still need to graduate.'); }
  for (const x of none) notes.push(x.fits ? `No class here is in ${x.word}.` : `No ${x.word} class fits.`);
  notes.push(...examIssues(os).map((x) => x.text));
  // What speaks against each class we added, in the words every page uses: one line for a class, a clinic with both halves. A kept class has said its own before, so only what the whole schedule decides is told of it.
  const whole = new Set(), by = new Map(), few = [];
  for (const x of l) for (const o of x.os) {
    if (/fieldwork/i.test(o.title) && os.includes(otherHalf(o, D))) continue; const against = catchesOf(o, { D, state }), rule = against.find((y) => y.k === 'ccc'); if (rule) whole.add(`${rule.text}.`); if (x.role === 'kept') continue;
    const way = wayOf(o, { D, state }); if (way?.text === 'Limited seats') few.push(name(o)); const says = [way && way.text !== 'Limited seats' && way.text, ...against.filter((y) => ['taken', 'two', 'pre', 'noexp', 'yl', 'nodrop', 'pair', 'far'].includes(y.k)).map((y) => y.text)].filter(Boolean); if (says.length) by.set(name(o), [...new Set([...(by.get(name(o)) ?? []), ...says])]);
  }
  if (few.length) notes.push(`Limited seats: ${list([...new Set(few)])}.`); notes.push(...whole, ...[...by].map(([t, l]) => `${t}: ${l.join('. ')}.`));
  return { crns, courses: courses(l), free: free(l), units: s.units, upTo: Math.max(s.units, Math.min(RULES.max, s.units + withUnits(os, ctx.state.plan?.[D.next]).reduce((k, x) => k + Math.max(0, (x.u2 ?? 0) - x.u), 0))), other: ctx.other, sure: s.sure, days: freeDays(os), meets: forDegree(os, state, D), none, notes: [...new Set(notes)].filter(Boolean) };
}

/** Two kept classes that cannot both stay: {a, b}, or null. */
export function keptClash(os) { for (const [i, a] of os.entries()) for (const b of os.slice(i + 1)) if (a.g === b.g || overlap(a, b) || examCost(a, b) === Infinity) return { a, b }; return null; }
/** Which one change is enough, each tried out: [{label, patch?, drop?, allow?}]. left: courses the student left out. */
function changes(x, left) {
  const { D, state, keep = [] } = x, c = { ...WISHES, ...x.wishes }, out = [], works = (more) => { const ctx = contextOf({ ...x, ...more }); return !keptClash(ctx.kept) && !!find(ctx, { apart: fresh(ctx) }); }, put = (label, patch, more) => { const ok = works({ ...(patch && { wishes: { ...c, ...patch } }), ...(more && { keep: more.drop ? keep.filter((k) => !more.drop.includes(k)) : keep, skip: more.skip }) }); if (ok) out.push({ label, ...(patch && { patch }), ...(more?.drop && { drop: more.drop }), ...(more?.allow && { allow: true }) }); return ok; };
  const skip = x.skip ?? []; for (const d of c.off) put(`Allow classes on ${DAYS_LONG[d]}`, { off: c.off.filter((y) => y !== d) });
  if (c.from) [...EARLIEST].reverse().filter((t) => t < c.from).concat(null).some((t) => put(t ? `Allow classes from ${clock(t)}` : 'Allow early classes', { from: t })); if (c.until) LATEST.filter((t) => t > c.until).concat(null).some((t) => put(t ? `Allow classes until ${clock(t)}` : 'Allow late classes', { until: t }));
  if (left.length) put('Allow the classes you left out', null, { skip: skip.filter((g) => !left.includes(g)), allow: true });
  for (const o of classesOf(D, keep)) if (markOf(o, state) !== 'in' && out.length < 5) put(`Do not keep ${nameOf(o, D)}`, null, { drop: [o.crn, ...(otherHalf(o, D) && keep.includes(otherHalf(o, D).crn) ? [otherHalf(o, D).crn] : [])], skip: [...skip, o.g] });
  if (!out.length) c.off.forEach((d, i) => c.off.slice(i + 1).forEach((e) => { if (out.length < 3 && c.off.length > 2) put(`Allow classes on ${DAYS_LONG[d]} and ${DAYS_LONG[e]}`, { off: c.off.filter((y) => y !== d && y !== e) }); })); // two days, when one is not enough
  const none = { off: [], from: null, until: null }, wished = c.off.length || c.from || c.until, sure = classesOf(D, keep).filter((o) => markOf(o, state) === 'in').map((o) => o.crn);
  if (!out.length && wished) put('Clear these wishes', none); if (!out.length && keep.length > sure.length) put('Start without the classes I have', wished ? none : null, { drop: keep.filter((k) => !sure.includes(k)), skip });
  return out;
}
/** The next schedule that keeps every wish. wishes: see WISHES. keep: crns that stay. skip: courses never to add, left: those of them that the student left out by hand. topics: [{word, crns}], the chosen domains.
 *  seen: the schedules shown before. never: whole schedules ([crn]) not to offer, such as the saved ones. -> {r, clash, lead, why, fixes}. r: the schedule (see one()), or null, and then
 *  clash {a, b}: two kept classes that cannot both stay, or lead: why there is none, why: [what a kept class does against the wishes], and fixes: single changes that are enough. */
export function build({ left = [], ...x }) {
  const { D, state, keep = [] } = x, held = classesOf(D, keep), clash = keptClash(held); if (clash) return { r: null, clash, lead: '', why: [], fixes: [] };
  const ctx = contextOf(x), r = one(ctx); if (r || x.seen?.length) return { r, clash: null, lead: '', why: [], fixes: [] };
  const load = withUnits(held, state.plan?.[D.next]).reduce((k, o) => k + (o.u ?? 0), ctx.other);
  return { r, clash: null, lead: load >= RULES.max ? `You already have ${n(load, 'unit')}, so nothing fits beside them.` : 'Nothing fits.', why: held.map((o) => [o, breaks(o, ctx.c)]).filter(([, t]) => t).map(([o, t]) => `${nameOf(o, D)} ${t}.`), fixes: changes(x, left) };
}

/** Where the builder opens: every class the student has stays. Only when they already make a full term, or nothing at all could be added to them, does it open on other ways to build the term, around the classes the student is in and Criminal Law. -> {keep: [crn], full} */
export function openWith({ D, state, keep = [], wishes, never = [] }) {
  const os = classesOf(D, keep), full = isFull(os, state, D), sure = os.filter((o) => markOf(o, state) === 'in').map((o) => o.crn), crim = os.filter((o) => isCrim(o, D) && markOf(o, state) !== 'wait').map((o) => o.crn), works = (k, w) => { const r = build({ D, state, wishes: w, keep: k, skip: os.filter((o) => !k.includes(o.crn)).map((o) => o.g), never }); return r.clash || r.r; };
  if (!os.length || keptClash(os)) return { keep, full }; const any = { ...WISHES, closed: wishes?.closed };
  if (!full) return { keep: works(keep, wishes) || works(keep, any) ? keep : sure, full };
  const both = [...new Set([...sure, ...crim])]; return { keep: works(both, wishes) ? both : sure, full };
}
/** Does this student still need Criminal Law, and is it missing from this schedule? */
export const needsCrim = (r, { D, state }) => !classesOf(D, r.crns).some((o) => isCrim(o, D)) && standing(withPicks([], state, D.next), D).needs.some((x) => x.key === 'crim');
/** Enough for a term, with the work My plan has beside the classes: then a student who asks again wants another way to build it, not one more class. */
export const isFull = (os, state, D) => { useClass(state.profile?.start); return withUnits(os, state.plan?.[D.next]).reduce((k, o) => k + (o.u ?? 0), otherUnits(state, D)) >= RULES.min; };
export const groupsOf = (crns, D) => classesOf(D, crns).map((o) => o.g);
