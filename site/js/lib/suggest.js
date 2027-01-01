// The schedule builder. Pure functions, no DOM. buildSchedules() picks classes for next term that obey every choice, or says which choice to loosen.
import { DAYS_LONG, termLabel, time } from './format.js';
import { termsOf, isTransfer, schedOf } from './store.js';
import { isBlackLetter } from './blackletter.js';
import { examIssues, freeDays, withUnits } from './schedule.js';
import { evalFor, evalForProfCourse } from './evals.js';
import { profId } from './profhist.js';
import { audit, gaps } from './requirements.js';
import { effectiveTerm, takenMap, roomOf, totalUnits } from './planops.js';
import { missingPre, missingPair, repeatOf, siblingOf, subjectOf } from './relations.js';
import { sizeOf, lastSize } from './sizes.js';
import { counts } from './filters.js';

/** What a student can wish for. Nothing is limited until they say so: what is usual (about 14 units, two exams) only decides the order, so no answer ever changes by itself.
 *  units: [least, most]. exams: the most, null for no limit. off: days without class (1 = Monday). from: no class before this minute of the day.
 *  size: 'large' | 'small' | null, for the graded classes we add, or 'both': at least one large and one small graded class on the schedule. noPerm: add no class that needs permission or an application.
 *  closed: bidding is over, so a class with limited seats is not open either. Not a wish: the caller reads it from the dates. */
export const CHOICES = { units: [12, 16], exams: null, off: [], from: null, size: null, noPerm: true, closed: false };
export const UNITS = [[12, 13], [13, 15], [15, 16], [12, 16]];
export const LARGE = 31, SMALL = 15; // over SMALL the Honors cap begins
const CRIM = 'criminal-law-and-administration', isCrim = (o) => o.g === CRIM || o.req.includes('crim');
const list = (a) => (a.length < 3 ? a.join(' and ') : a.slice(0, -1).join(', ') + ', and ' + a.at(-1));
const n = (k, one, many = one + 's') => `${k} ${k === 1 ? one : many}`;
const hasExam = (o) => !!(o.ex || o.exu || /^Exam/.test(o.ev ?? '')); // an exam that a paper can replace counts too, as it does on the schedule
const needsAsking = (o) => o.en === 'permission' || o.en === 'clinic', shut = (o, c) => needsAsking(o) || (!!c.closed && o.en === 'limited');
/** Why a class cannot simply be added, in a few words. */
export const askWords = (o) => (o.en === 'clinic' ? 'needs an application' : o.en === 'permission' ? 'needs permission' : 'had its seats given out by bid rank');
export const clock = (m) => (m === 720 ? 'noon' : time(m).replace(':00', ''));
const overlap = (a, b) => (a.m ?? []).some((x) => (b.m ?? []).some((y) => x[0] === y[0] && x[1] < y[2] && y[1] < x[2]));
const sideWork = /reading group|rdggrp|directed (research|reading)|supervised|fieldwork|workshop|independent|externship/i;

/** Is a graded class large or small? By the seats it has now and by how many enrolled last time. null: in between, or our record does not say. */
export function sizeClass(o, D) {
  const cap = sizeOf(o, D)?.cap ?? o.cap ?? null, last = lastSize(o, D)?.n ?? null;
  if ((cap != null && cap <= SMALL) || (last != null && last <= SMALL)) return 'small';
  return last >= LARGE && (cap == null || cap >= LARGE) ? 'large' : null;
}
/** Which choices one class breaks: [{key, text}]. added: false for a class the student already has. */
export function breaks(o, c, D, added = true) {
  const out = [], days = [...new Set((o.m ?? []).map((x) => x[0]).filter((d) => c.off.includes(d)))];
  if (days.length) out.push({ key: 'off', text: `meets on ${list(days.map((d) => DAYS_LONG[d]))}` });
  const early = c.from && (o.m ?? []).filter((x) => x[1] < c.from).sort((a, b) => a[1] - b[1])[0]; if (early) out.push({ key: 'from', text: `starts at ${time(early[1])}` });
  if (added && c.noPerm && shut(o, c)) out.push({ key: 'noPerm', text: askWords(o) });
  if (added && c.size && c.size !== 'both' && o.gm !== 3 && sizeClass(o, D) !== c.size) { const last = lastSize(o, D)?.n; out.push({ key: 'size', text: last ? `had ${last} enrolled last time` : 'has no enrollment on record' }); }
  return out;
}

// Earlier terms with nothing in them: then we cannot tell what is still needed.
const unknownPast = (state, D) => { const t = termsOf(state); return !state.profile?.credit?.units && t.some((x, i) => x < D.next && (isTransfer(state) || i > 0) && !effectiveTerm(state, x, D).entries.length); };
/** What My plan says about this student: year (0 when unknown), second (the second term), needs [{key, title}], and unknown: earlier classes are missing. */
export function standing(state, D) {
  const terms = termsOf(state), at = terms.indexOf(D.next), unknown = at > 0 && unknownPast(state, D); if (at < 0) return { year: 0, second: false, needs: [], unknown: false, ahead: 6 };
  return { year: Math.min(3, Math.floor(at / 2) + 1 + (isTransfer(state) ? 1 : 0)), second: at === 1 && !isTransfer(state), needs: (gaps(state, D) ?? []).filter((x) => !unknown || x.key !== 'crim'), unknown, ahead: terms.length - at };
}
/** About how many units fit this student: what is left of the 83, spread over the terms that are still empty. */
function aimFor(state, D, s) {
  if (!s.year || s.unknown || s.second) return 14;
  const u = audit(state, D).items.find((x) => x.id === 'units'), open = termsOf(state).filter((t) => t >= D.next && !state.profile.away?.includes(t) && (t === D.next || !effectiveTerm(state, t, D).entries.length));
  return u ? Math.max(12, Math.min(16, (u.need - u.have - u.planned + totalUnits(effectiveTerm(state, D.next, D).entries, D.next, D)) / Math.max(1, open.length))) : 14;
}
/** The first answers. While one can still bid or apply, a clinic on the student's own list is a reason to include classes that need it. */
export function defaultsFor(state, D, closed = false) {
  const asked = !closed && roomOf(state, D).some((e) => { const l = e.g ? (D.group.get(e.g)?.off ?? []).filter((o) => o.t === D.next) : []; return l.length > 0 && l.every(needsAsking); });
  return { ...CHOICES, noPerm: !asked, closed };
}

/** Why a course must never be added without the student asking for it. null means it is fine. named: they named its subject, so a workshop or a class one cannot drop is fine too. */
export function notAsFiller(o, state, D, others = [], named = false) {
  if (o.en === 'clinic' || o.hid) return 'permission';
  if (o.yl) return 'yearlong'; if (o.req.includes('nodrop') && !named) return 'nodrop'; if (o.req.includes('first') || o.req.includes('rg') || (named ? sideWork.test(o.title.replace(/workshop/i, '')) : sideWork.test(o.title)) || o.pair?.length) return 'kind';
  if (missingPre(o, state, D).length) return 'pre';
  return siblingOf(o.g, others, D) ? 'repeat' : null;
}

const evaluation = (o, D) => { const own = evalFor(o); if (own?.rating != null) return own; for (const p of o.prof) { const e = evalForProfCourse(profId(p, D), o.g); if (e?.rating != null) return e; } return null; };
const bits = (x) => { let k = 0; while (x) { k += x & 1; x >>= 1; } return k; };
const clashing = (a, b) => a.os.some((x) => b.os.some((y) => overlap(x, y)));
// Subjects the student has shown interest in, to rank what we add.
const PLAIN = new Set('advanced american and contemporary course for from in into law laws legal of on policy practice regulation seminar the theory to topics united states with introduction workshop clinic fieldwork research'.split(' '));
const wordsOf = (t) => t.toLowerCase().split(/[^a-z]+/).filter((w) => w.length > 3 && !PLAIN.has(w));

function problem(ctx) { // every class that may be used, as groups of sections: kept, planned, needed, on the student's list, or added by us
  const { D, term, state, keep, skip, c, who } = ctx, byG = new Map(), need = (k) => who.needs.some((x) => x.key === k), prefs = state.prefs?.profs ?? {};
  for (const o of D.byTerm.get(term) ?? []) byG.has(o.g) ? byG.get(o.g).push(o) : byG.set(o.g, [o]);
  const make = (os, role, base, why) => { // one candidate: a section, with the other half of a clinic where there is one
    const o = os[0], us = withUnits(os, state.plan?.[term]), ids = os.flatMap((x) => x.prof.map((p) => profId(p, D))), sum = (f) => us.reduce((k, x) => k + f(x), 0), ev = evaluation(o, D), last = lastSize(o, D)?.n ?? 0, like = ids.some((x) => prefs[x] === 'like'), avoid = ids.some((x) => prefs[x] === 'avoid');
    const score = base + (ev ? Math.max(-10, Math.min(10, (ev.rating - 3.9) * 9)) - ((ev.work ?? 3) - 3) * 1.5 : 0) + (like ? 12 : 0) - (avoid ? 30 : 0) + ({ open: 2, limited: -1, permission: -14, clinic: -4 }[o.en] ?? 0) + Math.min(last, 120) / 40;
    return { o, os, role, s: score, why: why ?? (like ? 'follow' : ev?.rating >= 4.2 ? 'rated' : null), ev, avoid, exam: os.filter(hasExam).length, big: os.reduce((b, x) => b | (x.gm === 3 ? 0 : { large: 1, small: 2 }[sizeClass(x, D)] ?? 0), 0), lo: sum((x) => x.u), graded: sum((x) => (x.gm === 1 || x.gm === 2 ? x.u : 0)), days: os.flatMap((x) => x.m ?? []).reduce((b, x) => b | (1 << x[0]), 0),
      pr: os.some((x) => x.req.includes('pr') && x.u >= 2), exp: sum((x) => (x.req.includes('exp') ? x.u : 0)), ccc: os.some((x) => x.req.includes('ccc')), subj: subjectOf(o.g, D) };
  };
  const out = [], seen = new Set(), add = (g, role, base, prof) => {
    if (seen.has(g) || !byG.has(g)) return; seen.add(g);
    const all = byG.get(g).flatMap((o) => { const b = base + (prof && o.prof.includes(prof) ? 12 : 0), pair = missingPair(o, [], D); return pair.length ? pair.map((y) => { seen.add(y.g); return make([o, y], role, b); }) : [make([o], role, b)]; });
    out.push({ g, role, title: D.group.get(g)?.title ?? g, all, ok: all.filter((x) => !x.os.some((o) => breaks(o, c, D).length)) });
  };
  ctx.kept = keep.map((o) => make([o], 'kept', 0)); for (const o of keep) seen.add(o.g);
  for (const e of state.plan?.[term] ?? []) if (e.g && !skip.includes(e.g)) add(D.group.get(e.g)?.id ?? e.g, 'plan', 50, e.prof);
  if (need('crim') && !skip.includes(CRIM) && !keep.some(isCrim)) add(CRIM, 'need', 46);
  roomOf(state, D).forEach((e, i) => { if (e.g && !skip.includes(e.g)) add(e.g, 'want', 34 - Math.min(i, 8) * 1.5, e.prof); });
  for (const x of out) if (x.role === 'want') { // the list is for some time, so a course that cannot be taken yet waits
    const o = x.all[0].o, pre = missingPre(o, state, D); x.no = pre.length ? `usually needs ${D.group.get(o.g).preAny ? pre.map((g) => g.title).join(' or ') : list(pre.map((g) => g.title))} first` : repeatOf(o, state, D) && !roomOf(state, D).find((e) => e.g === x.g)?.again ? 'already taken' : null; if (x.no) x.ok = [];
  }
  // What we may add ourselves.
  const taken = takenMap(state, D), others = new Set([...taken.keys(), ...seen, ...skip, ...Object.entries(state.plan ?? {}).filter(([t]) => t !== term).flatMap(([, l]) => (l ?? []).map((e) => e.g).filter(Boolean))]);
  const words = new Map(); for (const x of [...out.filter((y) => y.role !== 'need'), ...ctx.kept.filter((k) => !isCrim(k.o)).map((k) => ({ title: k.o.title }))]) for (const w of wordsOf(x.title)) words.set(w, x.title);
  const topicOf = new Map(); ctx.topics.forEach((t, i) => t.crns.forEach((x, rank) => { const was = topicOf.get(x); topicOf.set(x, { bits: (was?.bits ?? 0) | (1 << i), rank: Math.min(rank, was?.rank ?? 99) }); }));
  for (const x of [...ctx.kept, ...out.flatMap((g) => g.all)]) x.top = x.os.reduce((k, o) => k | (topicOf.get(o.crn)?.bits ?? 0), 0);
  ctx.closedOff = []; // what the student named and cannot simply add
  const late = who.ahead <= 3 ? 2 : 1, pool = []; ctx.helps = 8 * late; // what one more covered requirement is worth
  for (const [g, os] of byG) {
    if (seen.has(g) || state.interest?.[g] === 'no') continue;
    const ok = []; for (const o of os) {
      const named = topicOf.get(o.crn), no = o.hid ? [] : breaks(o, c, D); if (named && c.noPerm && no.length === 1 && no[0].key === 'noPerm' && o.u >= 2 && !others.has(o.g) && !/fieldwork/i.test(o.title) && !missingPre(o, state, D).length && !siblingOf(o.g, others, D)) ctx.closedOff.push({ o, rank: named.rank });
      if (!o.m?.length || o.u < 2 || notAsFiller(o, state, D, others, !!named) || no.length) continue;
      const pr = need('pr') && o.req.includes('pr'), exp = need('exp') && o.req.includes('exp'), ccc = need('ccc') && o.req.includes('ccc'), core = isBlackLetter({ ...D.group.get(g), off: [o] }, state).v, word = wordsOf(o.title).map((w) => words.get(w)).find(Boolean);
      const base = (need('writing') && /Paper/.test(o.ev ?? '') && o.gm !== 3 ? 2 * late : 0) + (word ? 5 : 0) + (core ? [2, 6, 3, 0][who.year] : 0) + Math.min(6, new Set(D.group.get(g).off.map((x) => x.t)).size) * 0.6 - (who.second && /^advanced/i.test(o.title) ? 12 : 0) - (ctx.shown.includes(g) ? 25 : 0) + (named ? 8 - Math.min(named.rank, 8) * 0.75 : 0);
      const x = make([o], 'fill', base, pr ? 'pr' : exp ? 'exp' : ccc ? 'ccc' : null); if (x.avoid) continue; if (!x.why && word) { x.why = 'word'; x.word = word; } x.core = core; x.top = named?.bits ?? 0; x.adds = (pr ? 1 : 0) | (exp ? 2 : 0) | (ccc ? 4 : 0); ok.push(x);
    }
    if (ok.length) pool.push({ g, role: 'fill', ok, all: ok, q: Math.max(...ok.map((x) => x.s + bits(x.adds) * ctx.helps + bits(x.top) * 24)) });
  }
  pool.sort((a, b) => b.q - a.q || a.g.localeCompare(b.g));
  if (ctx.wide) out.push(...pool); else { const some = new Set(pool.slice(0, 16)); for (const x of pool.filter((x) => !x.ok[0].exam).slice(0, 12)) some.add(x); out.push(...some); }
  return out;
}

// Beam search over courses. The best few are kept for every number of units and exams, so that light and full schedules both survive.
function search(groups, c, width, ctx) {
  const kept = ctx.kept, cand = [...kept]; for (const g of groups) g.idx = g.ok.map((x) => cand.push(x) - 1);
  const N = cand.length, clash = new Uint8Array(N * N), pile = new Float32Array(N * N), K = kept.length, [least, most] = c.units, flat = cand.map((x) => x.os), aim = Math.max(least, Math.min(most, ctx.aim));
  for (let i = 0; i < N; i++) for (let j = 0; j < i; j++) {
    const A = cand[i], B = cand[j]; if (i < K) continue;
    let bad = clashing(A, B) || (A.role === 'fill' && A.subj === B.subj), p = 0;
    if (!bad && A.exam && B.exam) for (const x of examIssues([...flat[i], ...flat[j]])) { if (x.k === 'overlap') bad = true; p += x.k === 'sameday' ? 9 : 5; }
    if (bad) clash[i * N + j] = 1; pile[i * N + j] = p;
  }
  const value = (s) => s.s - bits(s.days) * 1.2 - Math.abs(s.lo - aim) * 2 - s.ex * 0.5 - (c.exams == null ? Math.max(0, s.ex - 2) * 12 : 0) + bits(s.adds) * ctx.helps + bits(s.top) * 24 - Math.max(0, s.sel.length - 4) * 6; // five classes are plenty
  const start = { sel: [], lo: 0, s: 0, ex: 0, days: 0, gr: 0, adds: 0, big: 0, top: 0 }; for (let i = 0; i < K; i++) { const x = cand[i]; start.sel.push(i); start.lo += x.lo; start.ex += x.exam; start.gr += x.graded; start.days |= x.days; start.big |= x.big; start.top |= x.top ?? 0; }
  if (start.lo > most || (c.exams != null && start.ex > c.exams) || kept.some((x) => breaks(x.o, c, ctx.D, false).length)) return [];
  start.v = value(start); let beam = [start]; const done = [];
  for (const g of groups) {
    if (!g.idx.length) continue; const next = beam.slice();
    for (const s of beam) for (const k of g.idx) {
      const x = cand[k]; if (s.lo + x.lo > most || (c.exams != null && s.ex + x.exam > c.exams)) continue;
      let bad = false, p = 0; for (const i of s.sel) { if (clash[k * N + i]) { bad = true; break; } p += pile[k * N + i]; } if (bad) continue;
      const t = { sel: [...s.sel, k], lo: s.lo + x.lo, gr: s.gr + x.graded, s: s.s + x.s - p, ex: s.ex + x.exam, days: s.days | x.days, adds: s.adds | (x.adds ?? 0), big: s.big | x.big, top: s.top | (x.top ?? 0) }; t.v = value(t);
      next.push(t); if (t.lo >= least && (c.size !== 'both' || t.big === 3)) done.push(t);
    }
    next.sort((a, b) => b.v - a.v); const seen = new Map();
    beam = next.filter((s) => { const k = (s.lo * 20 + s.ex) * 4 + (c.size === 'both' ? s.big : 0), had = seen.get(k) ?? 0; seen.set(k, had + 1); return had < width; });
  }
  done.sort((a, b) => b.v - a.v);
  const enough = ctx.who.second ? done.filter((s) => s.gr >= 9) : done; // the second term needs 9 graded units
  return (enough.length ? enough : done).map((s) => ({ s, l: s.sel.map((i) => cand[i]) }));
}

// Three schedules a student can tell apart: no two share more than one class that we were free to choose.
const freeOf = (l) => l.filter((x) => x.role === 'want' || x.role === 'fill').map((x) => x.o.g);
export const nearCopy = (a, b) => a.filter((g) => b.includes(g)).length > (Math.min(a.length, b.length) < 2 ? 0 : 1);
const setKey = (crns) => [...crns].sort().join(), crnsOf = (l) => l.flatMap((x) => x.os.map((o) => o.crn));
function pickThree(ctx, groups) {
  const never = new Set(ctx.never.map(setKey)), out = [], width = ctx.wide ? 14 : 10; let pool = search(groups, ctx.c, width, ctx).slice(0, 4000);
  while (out.length < 3) {
    let best = null, bv = -Infinity;
    for (const x of pool) {
      const other = (f) => out.length > 0 && out.every((y) => f(y.s) !== f(x.s)), v = x.s.v + (other((s) => s.ex) ? 8 : 0) + (other((s) => s.days) ? 5 : 0) + (other((s) => s.lo) ? 3 : 0); if (v <= bv) continue;
      x.free ??= freeOf(x.l); if (out.some((y) => nearCopy(y.free, x.free)) || (never.size && never.has(x.key ??= setKey(crnsOf(x.l))))) continue;
      best = x; bv = v;
    }
    if (!best) break; out.push(best);
    if (out.length < 3) { const used = new Set(out.flatMap((x) => x.free)); pool = [...pool, ...search(groups.filter((g) => !used.has(g.g)), ctx.c, 5, ctx).slice(0, 1500)]; } // and some that share nothing with it
  }
  return out;
}

const REQS = { torts: 'Torts', crim: 'Criminal Law', pr: 'professional responsibility', ccc: 'cross-cultural competency', saw: 'Supervised Analytic Writing', sp: 'Substantial Paper' };
const isMet = (x) => x.status === 'done' || x.status === 'ontrack';
/** What a schedule meets of the degree, by the count of My plan: ['Criminal Law', '3 of 6 experiential units']. [] when we do not know the student. */
function forDegree(os, { D, state, term }) {
  if (!state.profile?.start) return [];
  const x = schedOf(term, state), s = { ...state, sched: { ...state.sched, [term]: { ...x, list: x.list.map((l, i) => (i === x.active ? { ...l, picks: os.map((o) => o.crn) } : l)) } } }, items = audit(s, D).items, exp = items.find((i) => i.id === 'exp');
  const here = (i) => i.courses?.some((k) => k.on && k.term === term), units = (exp?.courses ?? []).filter((k) => k.on && k.term === term).reduce((k, y) => k + y.u, 0);
  return [...items.filter((i) => REQS[i.id] && isMet(i) && here(i)).map((i) => REQS[i.id]), ...(units ? [`${units} of ${exp.need} experiential units`] : [])];
}
/** What the degree still needs that a class of next term can meet: [{key, text}], key being a list of its own on the Courses tab (#/next/key). [] for a student whose record we do not have. */
export function openNeeds(state, D) {
  if (!state.profile?.start || unknownPast(state, D)) return [];
  const open = new Map(audit(state, D).items.filter((i) => i.status === 'short').map((i) => [i.id, i])), exp = open.get('exp'), papers = ['saw', 'sp'].filter((k) => open.has(k)), now = D.byTerm.get(D.next).filter((o) => !o.hid && !o.req.includes('first'));
  return [...['crim', 'pr'].filter((k) => open.has(k)).map((k) => ({ key: k, text: REQS[k] })), exp && { key: 'exp', text: n(exp.need - exp.have - exp.planned, 'experiential unit') }, open.has('ccc') && { key: 'ccc', text: REQS.ccc }]
    .filter((x) => x && now.some((o) => counts(o, x.key))).concat(papers.length ? { key: 'writing', text: papers.length > 1 ? 'two papers' : REQS[papers[0]] } : []);
}
const short = (o) => o.title.split(': ')[0].replace(/^\[(The|A)\] /, '');
function report({ s, l }, ctx) {
  const { D, state, c, who } = ctx, crimFirst = (x) => (x.os.some(isCrim) ? 0 : x.role === 'kept' ? 1 : 2); l = [...l].sort((a, b) => crimFirst(a) - crimFirst(b));
  const os = l.flatMap((x) => x.os), of = (f) => l.filter((x) => x.role !== 'kept' && f(x)), names = (a) => list(a.map((x) => short(x.o))), are = (a) => (a.length === 1 ? 'is' : 'are');
  const meets = forDegree(os, ctx), plan = of((x) => x.role === 'plan'), want = of((x) => x.role === 'want'), told = new Set([...plan, ...want]), says = [];
  if (meets.length) says.push(`${meets.length === 1 && /^\d/.test(meets[0]) ? 'Adds' : 'Meets'} ${list(meets)}.`);
  ctx.topics.forEach((t, i) => { const a = l.filter((x) => (x.top ?? 0) & (1 << i)); if (a.length) says.push(`For “${t.word}”: ${names(a)}.`); });
  if (plan.length) says.push(`${names(plan)} ${are(plan)} in your plan.`); if (want.length) says.push(`${names(want)} ${are(want)} on your list.`);
  const like = of((x) => !told.has(x) && x.why === 'follow'), rated = of((x) => !told.has(x) && x.why === 'rated');
  if (like.length) says.push(`You follow the professor of ${names(like)}.`); else if (rated.length) says.push(`${names(rated)} ${are(rated)} rated 4.2 or higher in the evaluations you loaded.`);
  const sizes = os.map((o) => lastSize(o, D)?.n).filter(Boolean).sort((a, b) => a - b); if (sizes.length > 1) says.push(`Classes had ${sizes[0] === sizes.at(-1) ? sizes[0] : `${sizes[0]} to ${sizes.at(-1)}`} students last time.`);
  if (!says.length) says.push('These classes fit each other.');
  const notes = examIssues(os).map((x) => ({ exam: true, text: x.text })), note = (text) => notes.push({ text });
  if (who.second && s.gr < 9) note(`Only ${n(s.gr, 'unit')} here can be graded, and your second term needs at least 9.`);
  for (const x of of(() => true)) for (const o of x.os) {
    const pre = x.role === 'plan' ? missingPre(o, state, D) : []; if (pre.length) note(`${o.title} usually needs ${D.group.get(o.g).preAny ? pre.map((g) => g.title).join(' or ') : list(pre.map((g) => g.title))} first.`);
    if (o.en === 'limited') note(c.closed ? `${short(o)} has limited seats, and bidding is closed. Look for an open seat.` : `${short(o)} has limited seats, given by bid rank, so keep a backup.`);
    else if (o.en === 'permission') note(`${short(o)} needs permission, so keep a backup.`); else if (o.en === 'clinic' && o === x.o) note(`${short(o)} fills by application, so keep a backup.`);
    if (o === x.o && x.os.some((y) => y.req.includes('nodrop'))) note(`${short(o)} cannot be dropped once you enroll.`);
  }
  return { crns: os.map((o) => o.crn), added: of(() => true).flatMap((x) => x.os.map((o) => o.g)), chosen: freeOf(l), units: s.lo, exams: s.ex, free: freeDays(os), covers: meets.length, meets, line: says.join(' '), top: s.top, core: os.filter((o) => isBlackLetter({ ...D.group.get(o.g), off: [o] }, state).v).length, wants: want.length + plan.length, close: notes.filter((x) => x.exam).length, notes };
}
// What sets each one apart, always true among those shown.
function headline(rs, D, term) {
  const names = (d) => list(d.map((x) => DAYS_LONG[x])), left = new Set(rs), give = (f, text, high) => { // the only one with the most (or the least) of something
    const best = (high ? Math.max : Math.min)(...rs.map(f)), top = rs.filter((r) => f(r) === best); if (rs.length > 1 && top.length === 1 && left.delete(top[0])) top[0].label = text(top[0]);
  };
  give((r) => r.covers, () => 'Does the most for your degree', true); give((r) => r.wants, () => 'Most of your own list', true);
  give((r) => r.exams, (r) => (r.exams ? 'Fewest exams' : 'No exams')); give((r) => r.free.length, (r) => (r.free.length > 2 ? `Only ${n(5 - r.free.length, 'day')} of class` : `${names(r.free)} free`), true);
  give((r) => r.core, () => 'Most black letter classes', true); give((r) => r.close, () => 'Exams furthest apart'); give((r) => r.units, () => 'Lightest load'); give((r) => r.units, () => 'Most units', true);
  for (const r of left) { const own = r.crns.map((x) => D.offering.get(`${term}-${x}`)).filter((o) => rs.every((x) => x === r || !x.crns.includes(o.crn))).sort((a, b) => b.u - a.u || short(a).length - short(b).length)[0]; r.label = own ? `With ${short(own)}` : 'A schedule that fits'; }
}

// Is there a schedule with these choices changed? must: and with a class of this kind in it.
function tries(ctx) {
  return (patch, drop, must) => { const x = { ...ctx, c: { ...ctx.c, ...patch }, keep: drop ? ctx.keep.filter((o) => !drop.includes(o.crn)) : ctx.keep, skip: drop ? [...ctx.skip, ...ctx.keep.filter((o) => drop.includes(o.crn)).map((o) => o.g)] : ctx.skip, wide: true }, never = new Set(ctx.never.map(setKey));
    return search(problem(x), x.c, 3, x).some((y) => (!must || y.l.some((z) => z.os.some(must))) && !never.has(setKey(crnsOf(y.l)))); };
}
const FROM = [660, 600, 540, null], dropLabel = (o) => `Do not keep ${short(o)}`;
// Nothing fits: which single choice, changed as little as possible, is enough. Two together when no single one is.
function loosen(ctx) {
  const { c } = ctx, works = tries(ctx), ask = c.closed ? 'Include classes that are not open to everyone' : 'Include classes that need permission';
  const out = [], put = (label, patch, drop) => out.push({ label, ...(patch && { patch }), ...(drop && { drop }) });
  if (c.exams != null) for (const k of [1, 2, 3].map((x) => c.exams + x).filter((x) => x < 4).concat(null)) if (works({ exams: k })) { put(k == null ? 'Allow any number of exams' : `Allow ${n(k, 'exam')}`, { exams: k }); break; }
  for (const d of c.off) { const off = c.off.filter((x) => x !== d); if (works({ off })) put(`Allow classes on ${DAYS_LONG[d]}`, { off }); }
  if (c.off.length > 1 && !out.length) {
    c.off.forEach((d, i) => c.off.slice(i + 1).forEach((e) => { const off = c.off.filter((x) => x !== d && x !== e); if (off.length && out.length < 3 && works({ off })) put(`Allow classes on ${DAYS_LONG[d]} and ${DAYS_LONG[e]}`, { off }); }));
    if (!out.length && works({ off: [] })) put('Allow classes on any day', { off: [] });
  }
  if (c.from) for (const t of FROM.filter((x) => x !== 660 && (x ?? 0) < c.from)) if (works({ from: t })) { put(t ? `Allow classes from ${clock(t)}` : 'Allow classes at any hour', { from: t }); break; }
  if (c.units[0] > 12 || c.units[1] < 16) if (works({ units: [12, 16] })) put('Allow 12 to 16 units', { units: [12, 16] });
  if (c.size && works({ size: null })) put('Allow graded classes of any size', { size: null });
  if (c.noPerm && works({ noPerm: false })) put(ask, { noPerm: false });
  for (const o of ctx.keep) if (out.length < 5 && works({}, [o.crn])) put(dropLabel(o), null, [o.crn]);
  if (!out.length) {
    const all = [c.exams != null && [{ exams: null }, 'any number of exams'], c.off.length && [{ off: [] }, 'classes on any day'], c.from && [{ from: null }, 'classes at any hour'], (c.units[0] > 12 || c.units[1] < 16) && [{ units: [12, 16] }, '12 to 16 units'], c.size && [{ size: null }, 'graded classes of any size'], c.noPerm && [{ noPerm: false }, c.closed ? 'classes that are not open to everyone' : 'classes that need permission']].filter(Boolean);
    all.forEach((a, i) => all.slice(i + 1).forEach((b) => { if (out.length < 2 && works({ ...a[0], ...b[0] })) put(`Allow ${a[1]} and ${b[1]}`, { ...a[0], ...b[0] }); }));
  }
  if (!out.length) { const open = { units: [12, 16], exams: null, off: [], from: null, size: null, noPerm: false }; works(open) ? put('Clear these wishes', open) : ctx.keep.length && put('Start without the classes I have', open, ctx.keep.map((o) => o.crn)); }
  return out;
}
// Why no schedule has this course, in a few words, and what it clashes with.
function whyNot(x, ctx) {
  const { c, D } = ctx; if (x.no) return { why: x.no };
  const first = [...x.all].sort((a, b) => a.os.some((o) => shut(o, c)) - b.os.some((o) => shut(o, c)))[0], no = first.os.flatMap((o) => breaks(o, c, D)); if (!x.ok.length) return { why: no[0].text, keys: no.map((y) => y.key) };
  const hit = ctx.kept.filter((k) => x.ok.every((y) => clashing(k, y))); if (hit.length) return { why: `clashes with ${list(hit.map((k) => k.o.title))}`, drop: hit.map((k) => k.o) };
  const exam = ctx.kept.find((k) => x.ok.every((y) => examIssues([...k.os, ...y.os]).some((e) => e.k === 'overlap'))); if (exam) return { why: `has its exam at the same time as ${exam.o.title}`, drop: [exam.o] };
  const had = ctx.kept.reduce((k, y) => k + y.exam, 0); if (c.exams != null && x.ok.every((y) => had + y.exam > c.exams)) return { why: 'has an exam', keys: ['exams'] };
  const crim = ctx.groups?.find((g) => g.g === CRIM && g.role === 'need'); if (crim?.ok.length && x.g !== CRIM && x.ok.every((y) => crim.ok.every((z) => clashing(y, z)))) return { why: 'clashes with Criminal Law' };
  return { why: 'does not fit beside the others' };
}
// Criminal Law is required, and no schedule has it: why, and the smallest change that brings it in.
function crimOut(ctx, groups, skipped) {
  const g = groups.find((x) => x.g === CRIM); if (!g) return skipped ? { why: 'you chose not to keep it', fixes: [] } : null;
  const { c, D } = ctx, { why, keys, drop } = whyNot(g, ctx), works = tries(ctx), fixes = [], put = (label, patch, d) => { if (fixes.length < 2 && works(patch ?? {}, d, isCrim)) fixes.push({ label, ...(patch && { patch }), ...(d && { drop: d }) }); };
  if (drop) for (const o of drop) put(drop.length > 1 ? 'Do not keep these' : dropLabel(o), null, drop.map((x) => x.crn));
  if (c.off.length) { const days = new Set(g.all.filter((x) => !x.os.some((o) => shut(o, c))).flatMap((x) => x.os.flatMap((o) => o.m.map((m) => m[0])))), hit = c.off.filter((d) => days.has(d)); if (hit.length) put(`Allow classes on ${list(hit.map((d) => DAYS_LONG[d]))}`, { off: c.off.filter((d) => !days.has(d)) }); }
  if (c.from && keys?.includes('from')) put('Allow classes at any hour', { from: null });
  if (c.size && c.size !== 'both') put('Allow graded classes of any size', { size: null });
  if (c.exams != null) put(c.exams < 3 ? `Allow ${n(c.exams + 1, 'exam')}` : 'Allow any number of exams', { exams: c.exams < 3 ? c.exams + 1 : null });
  return { why, fixes: fixes.filter((f, i) => fixes.findIndex((y) => y.label === f.label) === i) };
}
/** Two kept classes that cannot both stay: {a, b, twin, both: [{from, to}]}, both being another section of either that lets the two stay. null when there is no clash. */
export function keptClash(os, D, c = CHOICES) {
  for (const [i, a] of os.entries()) for (const b of os.slice(i + 1)) if (a.g === b.g || overlap(a, b)) {
    const rest = os.filter((x) => x !== a && x !== b), twin = a.g === b.g, both = twin ? [] : [[a, b], [b, a]].flatMap(([from, other]) => D.byTerm.get(from.t).filter((x) => x.g === from.g && x !== from && !x.hid && ![other, ...rest].some((y) => overlap(x, y)) && !examIssues([x, other, ...rest]).some((e) => e.k === 'overlap')).map((to) => ({ from, to, ask: shut(to, c) })));
    return { a, b, twin, both: both.sort((x, y) => x.ask - y.ask).slice(0, 2) };
  }
  return null;
}

/** Up to three clash-free schedules that obey every choice and differ clearly: [{crns, added, label, units, exams, free, meets, line, notes: [{text, exam?}]}]. line: what it does for the student, in a sentence or two.
 *  keep: crns that stay. skip: courses never to add. shown: courses suggested before, so that others come first. never: whole schedules ([crn]) not to offer, such as the saved ones.
 *  topics: [{word, crns}], what the student is interested in and its classes, best first.
 *  On the array: `who` (standing), `clash` (keptClash: then nothing is built until the student chooses), `crim` ({why, fixes} when it is required and no schedule has it),
 *  `out` (courses on the student's own list that no schedule has, and why), `asks` ([{o, why}], classes that fit but cannot simply be added), `missed` ([{word, o?, why?}], interests no schedule has),
 *  `fixes` when nothing fits: [{label, patch?, drop?}], and `kept` ([{title, why}], the kept classes that go against a wish). */
export function buildSchedules({ D, state, choices = {}, keep = [], skip = [], shown = [], never = [], topics = [], fixes = true }) {
  const term = D.next, c = { ...CHOICES, ...choices }, held = keep.map((x) => D.offering.get(`${term}-${x}`)).filter(Boolean), clash = keptClash(held, D, c);
  if (clash) return Object.assign([], { who: standing(state, D), clash, out: [], asks: [], missed: [], fixes: [], kept: [] });
  // The student's record as it would be with only the kept classes on the schedule.
  const x = schedOf(term, state), s = { ...state, sched: { ...state.sched, [term]: { ...x, list: x.list.map((l, i) => (i === x.active ? { ...l, picks: held.map((o) => o.crn) } : l)) } }, plan: { ...state.plan, [term]: (state.plan?.[term] ?? []).filter((e) => !skip.includes(e.g)) } }, who = standing(s, D);
  const ctx = { D, term, state: s, keep: held, skip, shown, never, topics: topics.slice(0, 5), c, who, aim: aimFor(s, D, who) }; let groups = problem(ctx), three = pickThree(ctx, groups);
  if (three.length < 3) { ctx.wide = true; groups = problem(ctx); three = pickThree(ctx, groups); }
  ctx.groups = groups; const res = three.map((y) => report(y, ctx)); headline(res, D, term); res.who = who;
  const has = new Set(res.flatMap((r) => r.added)), own = groups.filter((g) => g.role !== 'fill'), needs = who.needs.some((y) => y.key === 'crim') && !held.some(isCrim);
  res.out = own.filter((g) => g.role !== 'need' && !has.has(g.g)).map((g) => ({ title: g.title, why: whyNot(g, ctx).why }));
  const fits = (y) => !clashing(y, { os: held }) && !examIssues([...held, ...y.os]).some((e) => e.k === 'overlap'), only = (y) => c.noPerm && y.os.some((o) => shut(o, c)) && !y.os.some((o) => o.hid || breaks(o, { ...c, noPerm: false }, D).length);
  const asks = [...own.filter((g) => !g.no).sort((a, b) => (b.role === 'need') - (a.role === 'need')).flatMap((g) => g.all.filter((y) => only(y) && fits(y)).slice(0, 2).map((y) => y.o)), ...ctx.closedOff.sort((a, b) => a.rank - b.rank).map((y) => y.o).filter((o) => fits({ os: [o] })).slice(0, 2)];
  res.asks = [...new Set(asks)].slice(0, 3).map((o) => ({ o, why: askWords(o) }));
  res.missed = !res.length ? [] : ctx.topics.filter((t, i) => !res.some((r) => r.top & (1 << i))).map((t) => { // the best class on it, and what is in its way
    const o = t.crns.map((k) => D.offering.get(`${term}-${k}`)).find((o) => o && !o.hid), g = o && groups.find((y) => y.g === o.g); if (!o) return { word: t.word };
    const was = takenMap(s, D).has(o.g), y = { all: [{ os: [o] }], ok: breaks(o, c, D).length ? [] : [{ os: [o], exam: hasExam(o) ? 1 : 0 }], no: g?.no ?? (was ? 'already taken' : missingPre(o, s, D).length ? `usually needs ${missingPre(o, s, D)[0].title} first` : o.u < 2 ? `has only ${n(o.u, 'unit')}` : null) };
    return { word: t.word, o, why: whyNot(y, ctx).why };
  });
  res.asks = res.asks.filter((y) => !res.missed.some((m) => m.o === y.o)); // said once
  res.crim = needs && !res.some((r) => r.crns.some((k) => isCrim(D.offering.get(`${term}-${k}`)))) && res.length ? crimOut(ctx, groups, skip.includes(CRIM)) : null;
  res.kept = res.length ? [] : held.flatMap((o) => breaks(o, c, D, false).map((y) => ({ title: short(o), why: y.text })));
  res.fixes = res.length || !fixes ? [] : loosen(ctx); return res;
}

/** Where the builder opens: every class the student has stays. Only when nothing at all could be added to them, whatever the wishes, does it show other schedules instead.
 *  own: choices they made before, which we never change. -> {keep: [crn], choices, fresh}. fresh: the classes were let go, because the schedule is full. */
export function openWith({ D, state, keep = [], own = {}, closed = false }) {
  const choices = { ...defaultsFor(state, D, closed), ...own }, any = { ...CHOICES, noPerm: false }, build = (some, c) => buildSchedules({ D, state, choices: c, keep: some, skip: groupsOf(keep, D).filter((g) => !groupsOf(some, D).includes(g)), fixes: false });
  const first = keep.length ? build(keep, choices) : [1]; if (first.length || first.clash || build(keep, any).length) return { keep, choices, fresh: false };
  const crim = keep.filter((x) => isCrim(D.offering.get(`${D.next}-${x}`) ?? { g: '', req: [] })); return { keep: crim, choices, fresh: true };
}
export const groupsOf = (crns, D) => crns.map((x) => D.offering.get(`${D.next}-${x}`)?.g).filter(Boolean);
