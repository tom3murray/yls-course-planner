// The schedule builder. Pure functions, no DOM. buildSchedules() picks classes for next term that obey every choice, or says which choice to loosen.
import { DAYS_LONG, lastName, seasonOf, termLabel, time } from './format.js';
import { termsOf, isTransfer, schedOf } from './store.js';
import { isBlackLetter } from './blackletter.js';
import { examIssues, freeDays, hasExam, withUnits } from './schedule.js';
import { eitherWay, mustSit } from './exams.js';
import { evalFor, evalForProfCourse } from './evals.js';
import { profId } from './profhist.js';
import { audit, gaps } from './requirements.js';
import { effectiveTerm, takenMap, roomOf, totalUnits } from './planops.js';
import { catchesOf, wayOf } from './catches.js';
import { missingPre, preText, missingPair, repeatOf, siblingOf, subjectOf } from './relations.js';
import { sizeOf, lastSize } from './sizes.js';
import { counts, lineOf, otherHalf, LATEST } from './filters.js';
import { norm } from './search.js';
import { descText } from './desc.js';

/** What a student can wish for. Nothing is limited until they say so: what is usual (about 14 units, two exams) only decides the order, so no answer ever changes by itself.
 *  units: [least, most]. exams: the most, null for no limit. off: days without class (1 = Monday). from, until: no class before, or after, this minute of the day. papers: more classes with a paper than exams.
 *  size: 'large' | 'small' | null, for the graded classes we add, or 'both': at least one large and one small graded class on the schedule. noPerm: add no class that needs permission or an application.
 *  closed: bidding is over, so a class with limited seats is not open either. Not a wish: the caller reads it from the dates. */
export const CHOICES = { units: [12, 16], exams: null, off: [], from: null, until: null, papers: false, size: null, noPerm: true, closed: false };
export const UNITS = [[12, 13], [13, 15], [15, 16], [12, 16]];
export const LARGE = 31, SMALL = 15; // over SMALL the Honors cap begins
const CRIM = 'criminal-law-and-administration', isCrim = (o) => o.g === CRIM || o.req.includes('crim');
const list = (a, w = 'and') => (a.length < 3 ? a.join(` ${w} `) : `${a.slice(0, -1).join(', ')}, ${w} ${a.at(-1)}`);
const n = (k, one, many = one + 's') => `${k} ${k === 1 ? one : many}`;
const low = (t) => t[0].toLowerCase() + t.slice(1), onlyFor = (o, state, D) => (wayOf(o, { D, state })?.k !== 'only' ? '' : D.group.get(o.g)?.yl?.from ? `is only for students who took it in ${D.group.get(o.g).yl.from}` : 'is only for students who were in the clinic before'); // never a class to suggest: they cannot get in
/** The classes whose exam counts. An exam that a paper can replace counts as it does on the schedule, until the student limits the exams or asks for papers: then they can write the paper. */
const writes = (c) => c.exams != null || c.papers, hasPaper = (o) => /paper (required|option)/i.test(o.ev ?? '');
const counted = (c) => (o) => hasExam(o) && (!writes(c) || !eitherWay(o)), examHit = (a, b, c) => examIssues([...a, ...b].filter(counted(c))).some((e) => e.k === 'overlap');
/** What the student heard about a class: 'in', 'wait', 'out' or undefined. */
export const markOf = (o, state) => state.bids?.[o.t]?.status?.[o.crn];
const needsAsking = (o) => o.en === 'permission' || o.en === 'clinic', shut = (o, c) => needsAsking(o) || (!!c.closed && o.en === 'limited');
// What students say they are after when it is not a subject: the classes older students would name, best first.
const GOALS = [
  [/\bclerk(s|ing|ships?)?\b/, (l) => [/^federal courts/i, /^federal jurisdiction/i, /^evidence$/i, /^administrative law$/i, /^statutory interpretation/i, /^criminal procedure/i].flatMap((re) => l.filter((o) => re.test(o.title))), 'Often advised before a clerkship'],
  [/\b(papers?|writing samples?)\b/, (l, D) => l.filter((o) => /Paper Required/.test(o.ev ?? '') && o.gm !== 3).sort((a, b) => (lastSize(b, D)?.n ?? 0) - (lastSize(a, D)?.n ?? 0)), 'With a paper'],
];
/** {crns, says} for a goal such as a clerkship or a paper, or null. */
export function goalFor(word, D) { const g = GOALS.find(([re]) => re.test(norm(word))); return g ? { crns: g[1]((D.byTerm.get(D.next) ?? []).filter((o) => !o.hid), D).map((o) => o.crn), says: g[2] } : null; }
export const WEAK = /^(laws?|legal|policy|policies|class|classes|courses?|seminars?|clinics?|the|and|or|of|in|on|for|a|an|to|with|about|studies|lawyers?|attorneys?)$/;
/** For an interest of several words that no title has: the classes whose title and description have them all, two of them side by side. desc: {crn: html}. */
export function aboutWords(word, offs, desc) {
  const w = norm(word).split(' ').filter((x) => x && !WEAK.test(x)).slice(0, 6).map((x) => (x.length > 6 ? x.replace(/(ations?|ions?|ing|ors?|ers?|ive|s)$/, '') : x.length > 3 ? x.replace(/s$/, '') : x)); if (w.length < 2) return [];
  const each = w.map((x) => new RegExp(` ${x}[a-z]*(?= )`, 'g')), pairs = w.slice(1).map((x, i) => new RegExp(` ${w[i]}[a-z]* ${x}[a-z]*(?= )`, 'g'));
  return offs.filter((o) => desc[o.crn] && !o.hid).flatMap((o) => { const t = ` ${norm(o.title)} . ${norm(descText(desc[o.crn]))} `, n = each.map((re) => t.match(re)?.length ?? 0), side = pairs.reduce((k, re) => k + (t.match(re)?.length ?? 0), 0);
    return n.every(Boolean) && side && n.reduce((a, b) => a + b) + side > 3 ? [{ o, n: side * 3 + n.reduce((a, b) => a + Math.min(b, 4), 0) }] : []; }).sort((a, b) => b.n - a.n).slice(0, 8).map((x) => x.o.crn);
}
/** Why a class cannot simply be added, in a few words. */
export const askWords = (o) => (o.en === 'clinic' ? 'needs an application' : o.en === 'permission' ? 'needs the professor’s permission' : 'has limited seats, and bidding is over');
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
  const late = c.until && Math.max(...(o.m ?? []).map((x) => x[2])); if (late > c.until) out.push({ key: 'until', text: `ends at ${time(late)}` });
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
const gain = (x) => (x & 1) + (x & 2 ? 0.5 : 0) + (x & 4 ? 1 : 0); // what a class does for the degree. Three units are half of the experiential six
const clashing = (a, b) => a.os.some((x) => b.os.some((y) => overlap(x, y)));
// Subjects the student has shown interest in, to rank what we add.
const PLAIN = new Set('advanced american and contemporary course for from in into law laws legal of on policy practice regulation seminar the theory to topics united states with introduction workshop clinic fieldwork research'.split(' '));
const wordsOf = (t) => t.toLowerCase().split(/[^a-z]+/).filter((w) => w.length > 3 && !PLAIN.has(w));

function problem(ctx) { // every class that may be used, as groups of sections: kept, planned, needed, on the student's list, or added by us
  const { D, term, state, keep, skip, c, who } = ctx, byG = new Map(), need = (k) => who.needs.some((x) => x.key === k), prefs = state.prefs?.profs ?? {};
  for (const o of D.byTerm.get(term) ?? []) if (state.bids?.[term]?.status?.[o.crn] !== 'out') byG.has(o.g) ? byG.get(o.g).push(o) : byG.set(o.g, [o]);
  const make = (os, role, base, why) => { // one candidate: a section, with the other half of a clinic where there is one
    const o = os[0], us = withUnits(os, state.plan?.[term]), ids = os.flatMap((x) => x.prof.map((p) => profId(p, D))), sum = (f) => us.reduce((k, x) => k + f(x), 0), ev = evaluation(o, D), last = lastSize(o, D)?.n ?? 0, like = ids.some((x) => prefs[x] === 'like'), avoid = ids.some((x) => prefs[x] === 'avoid');
    const score = base + (ev ? Math.max(-10, Math.min(10, (ev.rating - 3.9) * 9)) - ((ev.work ?? 3) - 3) * 1.5 : 0) + (like ? 12 : 0) - (avoid ? 30 : 0) + ({ open: 2, limited: -5, permission: -14, clinic: -4 }[o.en] ?? 0) + Math.max(-2, Math.min(7, 2.4 * Math.log2((last || 9) / 15))); // what many took before is what older students would name first
    return { o, os, role, s: score, why: why ?? (like ? 'follow' : ev?.rating >= 4.2 ? 'rated' : null), ev, avoid, exam: os.filter(counted(c)).length, pap: os.filter(hasPaper).length, big: os.reduce((b, x) => b | (x.gm === 3 ? 0 : { large: 1, small: 2 }[sizeClass(x, D)] ?? 0), 0), lo: sum((x) => x.u), mins: os.flatMap((x) => x.m ?? []).reduce((b, [d, from, to]) => b + (d < 6 ? Math.round((to - from) / 10) * 64 ** (d - 1) : 0), 0), graded: sum((x) => (x.gm === 1 || x.gm === 2 ? x.u : 0)), days: os.flatMap((x) => x.m ?? []).reduce((b, x) => b | (1 << x[0]), 0),
      pr: os.some((x) => x.req.includes('pr') && x.u >= 2), exp: sum((x) => (x.req.includes('exp') ? x.u : 0)), ccc: os.some((x) => x.req.includes('ccc')), subj: subjectOf(o.g, D) };
  };
  const out = [], seen = new Set(), add = (g, role, base, prof) => {
    if (seen.has(g) || !byG.has(g)) return; seen.add(g); const ok = (o) => !breaks(o, ctx.allow?.has(o.crn) ? { ...c, noPerm: false } : c, D).length;
    const all = byG.get(g).flatMap((o) => { const b = base + (prof && o.prof.includes(prof) ? 12 : 0), pair = missingPair(o, [], D); return pair.length ? pair.map((y) => { seen.add(y.g); return make([o, y], role, b); }) : [make([o], role, b)]; });
    out.push({ g, role, title: D.group.get(g)?.title ?? g, all, ok: all.filter((x) => x.os.every(ok)) });
  };
  ctx.kept = [...keep.map((o) => make([o], 'kept', 0)), ...(ctx.use ? [make(ctx.use, 'use', 0)] : [])]; for (const o of [...keep, ...ctx.use ?? []]) seen.add(o.g);
  for (const e of state.plan?.[term] ?? []) if (e.g && !skip.includes(e.g) && !(e.crn && state.bids?.[term]?.status?.[e.crn] === 'out')) add(D.group.get(e.g)?.id ?? e.g, 'plan', 50, e.prof);
  if (need('crim') && !skip.includes(CRIM) && !keep.some(isCrim)) add(CRIM, 'need', ctx.use ? 76 : 46);
  roomOf(state, D).forEach((e, i) => { if (e.g && !skip.includes(e.g)) add(e.g, 'want', 34 - Math.min(i, 8) * 1.5, e.prof); });
  for (const x of out) if (x.role === 'want') { // the list is for some time, so a course that cannot be taken yet waits
    const o = x.all[0].o, pre = missingPre(o, state, D); x.no = onlyFor(o, state, D) || (pre.length ? low(preText(o, pre, D)) : repeatOf(o, state, D) && !roomOf(state, D).find((e) => e.g === x.g)?.again ? 'already taken' : null); if (x.no) x.ok = [];
  }
  // What we may add ourselves.
  const taken = takenMap(state, D), others = new Set([...taken.keys(), ...seen, ...skip, ...Object.entries(state.plan ?? {}).filter(([t]) => t !== term).flatMap(([, l]) => (l ?? []).map((e) => e.g).filter(Boolean))]);
  const words = new Map(); for (const x of [...out.filter((y) => y.role !== 'need'), ...ctx.kept.filter((k) => !isCrim(k.o)).map((k) => ({ title: k.o.title }))]) for (const w of wordsOf(x.title)) words.set(w, x.title);
  const topicOf = new Map(); ctx.topics.forEach((t, i) => t.crns.forEach((x, rank) => { const was = topicOf.get(x); topicOf.set(x, { bits: (was?.bits ?? 0) | (1 << i), rank: Math.min(rank, was?.rank ?? 99), subject: was?.subject || !t.work, work: (was?.work ?? 0) + !!t.work }); })); // work: a wish such as credit/fail is for as many classes as possible, and makes no class fit for a 1L
  const related = new Set(ctx.topics.flatMap((t) => t.near ?? [])); // close to an interest: better than a class on something else
  const sub = new Set(ctx.topics.filter((t) => !t.work).flatMap((t) => t.crns.filter((k) => !t.told?.includes(k)))), onIt = (x) => +x.os.some((o) => sub.has(o.crn)); // a class whose title is on a subject they named
  for (const x of [...ctx.kept, ...out.flatMap((g) => g.all)]) { x.top = x.os.reduce((k, o) => k | (topicOf.get(o.crn)?.bits ?? 0), 0); x.on = onIt(x); }
  ctx.closedOff = []; ctx.kinOff = []; // what the student named and cannot simply add, and what is only related to it
  const late = who.ahead <= 3 ? 2 : 1, pool = []; ctx.helps = who.second ? 0 : who.ahead > 3 ? 4 : [0, 20, 14, 9][who.ahead]; // what one more covered requirement is worth
  for (const [g, os] of byG) {
    if (seen.has(g) || state.interest?.[g] === 'no') continue;
    const ok = []; for (const o of os) {
      const asked = topicOf.get(o.crn), named = asked?.subject ? asked : null, no = o.hid ? [] : breaks(o, c, D), kin = !named && related.has(o.crn); if ((named || kin) && c.noPerm && no.length === 1 && no[0].key === 'noPerm' && o.u >= 2 && !others.has(o.g) && !/fieldwork/i.test(o.title) && !(o.en === 'clinic' && /^advanced/i.test(o.title)) && !missingPre(o, state, D).length && !onlyFor(o, state, D) && !siblingOf(o.g, others, D)) (kin ? ctx.kinOff : ctx.closedOff).push({ o, rank: named?.rank ?? 0, bits: named?.bits ?? 0 });
      if (!o.m?.length || o.u < 2 || notAsFiller(o, state, D, others, !!named) || no.length) continue;
      const pr = need('pr') && o.req.includes('pr'), exp = need('exp') && o.req.includes('exp'), ccc = need('ccc') && o.req.includes('ccc'), core = isBlackLetter({ ...D.group.get(g), off: [o] }, state).v, word = wordsOf(o.title).map((w) => words.get(w)).find(Boolean);
      const base = (!named && related.has(o.crn) ? 14 : 0) + (need('writing') && /Paper/.test(o.ev ?? '') && o.gm !== 3 ? 2 * late : 0) + (word ? 5 : 0) + (core ? [5, 6, 6, 3][who.year] : 0) + (c.papers && hasPaper(o) ? 10 : 0) - (c.size === 'large' && o.gm === 3 && sizeClass(o, D) !== 'large' ? 10 : 0) + Math.min(6, new Set(D.group.get(g).off.map((x) => x.t)).size) * 0.6 + (who.second ? Math.max(early(o, D), asked ? 0 : -99) : 0) - (ctx.shown.includes(g) && !named ? 25 : 0) + (asked?.work ?? 0) * 24 + (named ? 12 - Math.min(named.rank, 12) : 0) + (named?.rank === 0 && ctx.use ? 30 : 0); // beside a class they asked for, the main class on their interest stays
      const x = make([o], 'fill', base, pr ? 'pr' : exp ? 'exp' : ccc ? 'ccc' : null); if (x.avoid) continue; if (!x.why && word) { x.why = 'word'; x.word = word; } x.core = core; x.top = asked?.bits ?? 0; x.on = onIt(x); x.adds = (pr ? 1 : 0) | (exp && o.u > 2 ? 2 : 0) | (ccc ? 4 : 0); ok.push(x);
    }
    if (ok.length) pool.push({ g, role: 'fill', ok, all: ok, q: Math.max(...ok.map((x) => x.s + gain(x.adds) * ctx.helps + bits(x.top) * 24)) });
  }
  pool.sort((a, b) => b.q - a.q || a.g.localeCompare(b.g));
  if (ctx.wide) out.push(...pool); else { const some = new Set(pool.slice(0, 16)); for (const x of pool.filter((x) => !x.ok[0].exam).slice(0, 12)) some.add(x); out.push(...some); }
  return out;
}

// The second term is for the courses others build on. What the catalog itself asks for before a later course comes first, then the first course of a field. Nothing else says what 1Ls take, so the page claims nothing.
const asked = new WeakMap(), askedFor = (D) => { if (!asked.has(D)) asked.set(D, new Set(D.groups.flatMap((g) => g.pre ?? []))); return asked.get(D); };
const BASIC = /^(property|contracts|constitutional law|international law|intellectual property|evidence|wills, trusts)/i, LATER = /^(federal courts|research methods|federal jurisdiction|professional responsibility|remedies|negotiat|advanced)|law firms|litigation/i;
const early = (o, D) => (LATER.test(o.title) ? -16 : o.en !== 'open' ? 0 : askedFor(D).has(o.g) ? 12 : BASIC.test(o.title) ? 8 : 0);
// Packed in `mins`: ten minutes of class on each weekday, six bits a day. More than five and a half hours on one day is a day nobody asks for.
const longDays = (x) => { let k = 0; while (x > 0) { k += Math.max(0, (x % 64) - 33); x = Math.floor(x / 64); } return k; };
const costs = new WeakMap(); // first exam -> other exam -> cost. The words of examIssues() take long to make, and the same pairs come up in every search
/** What two classes' exams cost a student: Infinity when nobody can sit both. */
function examCost(a, b) { let m = costs.get(a[0]); if (!m) costs.set(a[0], m = new Map()); const k = b.map((o) => o.id).join(); if (!m.has(k)) m.set(k, examIssues([...a, ...b]).reduce((s, x) => s + (x.k === 'overlap' ? Infinity : x.k === 'sameday' ? 9 : 5), 0)); return m.get(k); }
/** A class that the student may not get: on a waitlist, or added though it is not open to everyone. */
const unsure = (x, { state, c }) => { const m = markOf(x.o, state); return m === 'wait' || (x.role !== 'kept' && m !== 'in' && shut(x.o, c)); }, riskOf = (l, ctx) => l.filter((x) => unsure(x, ctx)).reduce((k, x) => k + x.lo, 0);
// Beam search over courses. The best few are kept for every number of units and exams, so that light and full schedules both survive.
function search(groups, c, width, ctx, limit = Infinity) {
  const kept = ctx.kept, cand = [...kept]; for (const g of groups) g.idx = g.ok.map((x) => cand.push(x) - 1);
  const N = cand.length, clash = new Uint8Array(N * N), pile = new Float32Array(N * N), K = kept.length, [least, most] = c.units, flat = cand.map((x) => x.os), aim = Math.max(least, Math.min(most, Math.max(ctx.aim, 12 + riskOf(kept, ctx))));
  for (let i = 0; i < N; i++) for (let j = 0; j < i; j++) {
    const A = cand[i], B = cand[j]; if (i < K) continue;
    let bad = clashing(A, B) || (A.role === 'fill' && A.subj === B.subj), p = 0;
    if (!bad && A.exam && B.exam) { p = examCost(flat[i], flat[j]); bad = p === Infinity; }
    if (bad) clash[i * N + j] = 1; pile[i * N + j] = p;
  }
  const risk = [riskOf(kept, ctx), kept.filter((x) => unsure(x, ctx)).reduce((k, x) => k + x.graded, 0)], short = (s) => (!risk[0] || s.lo < 12 ? 0 : Math.max(0, 12 - (s.lo - risk[0])) * 14 + (ctx.who.second && s.gr >= 9 && s.gr - risk[1] < 9 ? 10 : 0)); // a class on a waitlist may not come, and a full term has to stand without it
  const value = (s) => s.s - short(s) - bits(s.days) * 1.2 - Math.abs(s.lo - aim) * 2 - s.ex * 0.5 - (c.exams == null ? Math.max(0, s.ex - 2) ** 2 * 12 : 0) + gain(s.adds) * ctx.helps + bits(s.top) * 24 + Math.max(0, Math.min(3, s.on) - bits(s.top)) * 24 - Math.max(0, s.sel.length - 4) * 9 - longDays(s.mins) + (c.papers ? Math.min(0, s.pap - s.ex - 1) * 8 : 0); // four classes are a normal term
  const start = { sel: [], lo: 0, s: 0, ex: 0, pap: 0, days: 0, mins: 0, near: 0, gr: 0, adds: 0, big: 0, top: 0, on: 0 }; for (let i = 0; i < K; i++) { const x = cand[i]; start.sel.push(i); start.lo += x.lo; start.ex += x.exam; start.pap += x.pap; start.gr += x.graded; start.days |= x.days; start.mins += x.mins; start.big |= x.big; } // an interest is for a new class: one they have, or asked for, does not answer it
  if (start.lo > most || (c.exams != null && start.ex > c.exams) || kept.some((x) => x.os.some((o) => breaks(o, c, ctx.D, false).length))) return [];
  start.v = value(start); let beam = [start]; const done = [];
  for (const g of groups) {
    if (!g.idx.length) continue; const next = beam.slice();
    for (const s of beam) for (const k of g.idx) {
      const x = cand[k]; if (s.lo + x.lo > most || (c.exams != null && s.ex + x.exam > c.exams)) continue;
      let bad = false, p = 0; for (const i of s.sel) { if (clash[k * N + i]) { bad = true; break; } p += pile[k * N + i]; } if (bad) continue;
      const t = { sel: [...s.sel, k], lo: s.lo + x.lo, gr: s.gr + x.graded, s: s.s + x.s - p, ex: s.ex + x.exam, pap: s.pap + x.pap, near: s.near + p, days: s.days | x.days, mins: s.mins + x.mins, adds: s.adds | (x.adds ?? 0), big: s.big | x.big, top: s.top | (x.top ?? 0), on: s.on + (x.on ?? 0) }; t.v = value(t);
      next.push(t); if (t.lo >= least && (c.size !== 'both' || t.big === 3) && (!c.papers || t.pap > t.ex)) done.push(t);
    }
    next.sort((a, b) => b.v - a.v); const seen = new Map();
    beam = next.filter((s) => { const k = (s.lo * 20 + s.ex) * 4 + (c.size === 'both' ? s.big : 0), had = seen.get(k) ?? 0; seen.set(k, had + 1); return had < width; });
  }
  done.sort((a, b) => b.v - a.v);
  const enough = ctx.who.second ? done.filter((s) => s.gr >= 9) : done; // the second term needs 9 graded units
  return (enough.length ? enough : done).slice(0, limit).map((s) => ({ s, l: s.sel.map((i) => cand[i]) }));
}

// Schedules a student can tell apart: no two share more than one class that we were free to choose. A class on a subject they named may be in all of them.
const freeOf = (l) => l.filter((x) => x.role === 'want' || x.role === 'fill').map((x) => x.o.g), ownPick = (l) => freeOf(l.filter((x) => !x.top));
export const nearCopy = (a, b) => a.filter((g) => b.includes(g)).length > (Math.min(a.length, b.length) < 2 ? 0 : 1);
const lacks = (x, y) => x.all.filter((g) => !y.all.includes(g)).length, alike = (x, y) => nearCopy(x.free, y.free) || Math.min(lacks(x, y), lacks(y, x)) < Math.min(2, x.all.length, y.all.length);
const setKey = (crns) => [...crns].sort().join(), crnsOf = (l) => l.flatMap((x) => x.os.map((o) => o.crn));
/** before: schedules already shown, [{chosen, free}]. */
function pickSome(ctx, groups, { count = 3, before = [] } = {}) {
  const never = new Set(ctx.never.map(setKey)), out = [], width = ctx.width ?? (ctx.wide ? 14 : 10), old = before.map((y) => ({ all: y.chosen, free: y.free })); let pool = search(groups, ctx.c, width, ctx, ctx.width ? 300 : 4000);
  // The first one is what a sensible adviser would show first: 12 to 15 units, no more than three exams, and Criminal Law while it is needed, when there is such a schedule.
  const risk = riskOf(ctx.kept, ctx), crim = groups.some((g) => g.g === CRIM && g.role === 'need' && g.ok.length), plain = (x) => x.s.lo <= Math.max(15, Math.round(ctx.aim), risk && Math.min(16, 12 + risk)) && x.s.ex <= 3 && (!crim || x.l.some((y) => y.os.some(isCrim))), lead = !before.length && !ctx.use && pool.some(plain);
  const typed = ctx.topics.reduce((k, t, i) => (t.work ? k : k | (1 << i)), 0), saved = new Set(), full = () => out.length - saved.size >= count; // one that is saved already is passed over only after it was chosen, so the others stay as they were
  while (!full()) {
    let best = null, bv = -Infinity; const used = new Set([...old, ...out].flatMap((y) => y.free)), named = new Set(out.flatMap((y) => y.all)), strained = out.length > 0 && out.every((y) => y.s.near > 0);
    for (const x of pool) {
      if (lead && out.length === saved.size && !plain(x)) continue; const other = (f) => out.length > 0 && out.every((y) => f(y.s) !== f(x.s)), top = x.s.v + 16 + (strained && !x.s.near ? 8 : 0); if (top <= bv) continue;
      x.free ??= ownPick(x.l); const v = top - 16 + (other((s) => s.ex) ? 8 : 0) + (other((s) => s.days) ? 5 : 0) + (other((s) => s.lo) ? 3 : 0) - x.free.filter((g) => used.has(g)).length * 9 - (x.l.filter((y) => y.top && named.has(y.o.g)).length) * 6 - (out.length ? bits(typed & out[0].s.top & ~x.s.top) * 30 : 0); if (v <= bv) continue; // what the student typed and the first one has, the others have too where they can
      x.all ??= freeOf(x.l); if (out.some((y) => alike(y, x)) || old.some((y) => alike(y, x))) continue;
      best = x; bv = v;
    }
    if (!best) break; out.push(best); if (never.size && never.has(setKey(crnsOf(best.l)))) saved.add(best);
    if (!full()) { const used = new Set(out.flatMap((x) => x.free)); pool = [...pool, ...search(groups.filter((g) => !used.has(g.g)), ctx.c, 5, ctx, 1500)]; } // and some that share nothing with it
  }
  return out.filter((x) => !saved.has(x));
}
/** As many as asked for, looking through every class when the usual ones are not enough. */
function find(ctx, want = {}) { const n = want.count ?? 3; let groups = problem(ctx), some = pickSome(ctx, groups, want); if (some.length < n) { ctx.wide = true; groups = problem(ctx); some = pickSome(ctx, groups, want); } ctx.groups = groups; return some; }

const REQS = { torts: 'Torts', crim: 'Criminal Law', pr: 'professional responsibility', ccc: 'cross-cultural competency', saw: 'Supervised Analytic Writing', sp: 'Substantial Paper' };
const isMet = (x) => x.status === 'done' || x.status === 'ontrack';
/** What a schedule meets of the degree, by the count of My plan, each with the classes that do it: [{key, text, by: [names]}]. [] when we do not know the student. */
function forDegree(os, { D, state, term }) {
  if (!state.profile?.start) return [];
  const items = audit(withPicks(os, { state, term }), D).items, exp = items.find((i) => i.id === 'exp'), on = (i) => (i?.courses ?? []).filter((k) => k.on && k.term === term), units = on(exp).reduce((k, y) => k + y.u, 0);
  const by = (i) => [...new Set(on(i).map((k) => { const o = os.find((y) => y.title === k.title); return o ? short(o) : k.title; }))];
  return [...items.filter((i) => REQS[i.id] && isMet(i) && on(i).length).map((i) => ({ key: i.id, text: REQS[i.id], by: by(i) })), ...(units ? [{ key: 'exp', text: `${units} of ${exp.need} experiential (hands-on) units`, by: by(exp) }] : [])];
}
/** "Meets professional responsibility and cross-cultural competency (Human Rights Law), and 3 of 6 experiential (hands-on) units (Negotiating)": a class is named once. */
function meetsLine(meets) {
  const by = new Map(); for (const m of meets) { const who = list(m.by.filter((t) => !t.toLowerCase().startsWith(m.text.toLowerCase()))); by.set(who, [...(by.get(who) ?? []), m.text]); }
  const parts = [...by].sort((a, b) => !!a[0] - !!b[0]).map(([who, l]) => (who ? `${list(l)} (${who})` : list(l))); // what its own name says comes first
  return parts.length ? `${meets.every((m) => m.key === 'exp') ? 'Adds' : 'Meets'} ${parts.length === 2 && /^[^(]*$/.test(parts[0]) ? parts.join(', and ') : list(parts)}.` : '';
}
export { openNeeds } from './needs.js';
/** The title without what no student says: which half of a clinic it is, and the "Legal Assistance" before its name. */
const bare = (o, D) => (D && otherHalf(o, D) ? o.title.replace(/:? *\b(seminar|fieldwork)$/i, '') : o.title).replace(/^(Advanced )?Legal Assistance: /, '$1').replace(/^\[(The|A)\] /, '');
const head = (o) => bare(o, twins?.D).split(': ')[0];
const once = (t) => t.replaceAll('..', '.'); // after "Prof. Resp."
let twins = null; // names that two different courses of the term share: these keep their full title
const nameTwins = (D) => { if (twins?.D === D && twins.t === D.next) return; twins = { D, t: D.next, by: new Map() }; for (const o of D.byTerm.get(D.next) ?? []) { const k = head(o); twins.by.set(k, (twins.by.get(k) ?? new Set()).add(lineOf(o, D).g)); } };
const short = (o) => (twins?.by.get(head(o))?.size > 1 ? bare(o, twins.D) : head(o));
/** The record of this student with these classes, and only these, on the schedule. */
const withPicks = (os, { state, term }) => { const x = schedOf(term, state); return { ...state, sched: { ...state.sched, [term]: { ...x, list: x.list.map((l, i) => (i === x.active ? { ...l, picks: os.map((o) => o.crn) } : l)) } } }; };
function report({ s, l }, ctx) {
  const { D, state, c, who } = ctx, crimFirst = (x) => (x.os.some(isCrim) ? 0 : x.role === 'kept' ? 1 : 2); l = [...l].sort((a, b) => crimFirst(a) - crimFirst(b));
  const os = l.flatMap((x) => x.os), of = (f) => l.filter((x) => x.role !== 'kept' && f(x)), names = (a) => list(a.map((x) => short(x.o))), are = (a) => (a.length === 1 ? 'is' : 'are');
  const meets = forDegree(os, ctx), own = withPicks(os, ctx), plan = of((x) => x.role === 'plan'), want = of((x) => x.role === 'want'), told = new Set([...plan, ...want]), says = [], more = []; // more: what is said only while there is room
  const quote = (a) => list(a.map((t) => `“${t.word}”`)), fresh = l.filter((x) => x.role !== 'kept'), met = ctx.topics.filter((t, i) => (t.work ? l : fresh).some((x) => (x.top ?? 0) & (1 << i))), subject = met.filter((t) => !t.work), on = l.filter((x) => subject.some((t) => x.os.some((o) => t.crns.includes(o.crn))));
  if (on.length) says.push(`For ${quote(subject)}: ${list(on.map((x) => short(x.o) + (subject.every((t) => x.os.every((o) => !t.crns.includes(o.crn) || t.told?.includes(o.crn))) ? ' (only its description mentions it)' : '')))}.${[...new Set(subject.map((t) => t.says).filter(Boolean))].map((t) => ` ${t}.`).join('')}`); // each class once, whatever it answers
  for (const t of met.filter((t) => t.work)) { const a = l.filter((x) => x.os.some((o) => t.crns.includes(o.crn))); says.push(`For “${t.word}”: ${a.length === l.length ? 'every class' : names(a)}.`); }
  const akin = ctx.topics.filter((t, i) => t.crns.length && !met.includes(t) && fresh.some((x) => x.os.some((o) => t.near?.includes(o.crn)))); const kinOf = fresh.filter((x) => !on.includes(x) && x.os.some((o) => akin.some((t) => t.near.includes(o.crn)))); if (kinOf.length) says.push(`Related to ${quote(akin)}: ${names(kinOf)}.`); // what Courses lists under the same words
  if (plan.length) says.push(`${names(plan)} ${are(plan)} in your plan.`); if (want.length) says.push(`${names(want)} ${are(want)} on your list.`);
  const like = of((x) => !told.has(x) && x.why === 'follow'), rated = of((x) => !told.has(x) && x.why === 'rated');
  if (like.length) more.push(`You follow the professor of ${names(like)}.`); else if (rated.length) more.push(`${names(rated)} ${are(rated)} rated 4.2 or higher in the evaluations you loaded.`);
  const core = of((x) => x.core && !told.has(x) && !x.top && !x.why && !x.os.some(isCrim) && !meets.some((m) => m.by.includes(short(x.o)))); if (core.length) more.push(`${names(core)} ${are(core)} black letter${core.length > 1 ? ' classes' : ''}.`);
  const either = writes(c) ? os.filter(eitherWay) : [], all = os.filter(hasExam).length, write = either.length > 0 && (c.papers || all > c.exams || examIssues(os).some((x) => x.k === 'overlap')), sat = write ? os.filter((o) => !eitherWay(o)) : os; // sat: the exams that are left when the student writes the papers
  const notes = examIssues(sat).map((x) => ({ exam: true, text: x.text })), note = (text) => notes.push({ text }); if (write) note(`In ${list(either.map(short))}, choose the paper, not the exam.`);
  if (who.second && s.gr < 9) note(`Only ${n(s.gr, 'unit')} here can be graded, and your second term needs at least 9.`);
  // What speaks against each class, in the words every page uses and as it will be with this schedule: one line for a class, a clinic with both halves. A kept class has said its own before, so only what the whole schedule decides is told of it.
  const first = new Set(), byName = new Map(), tell = (o, t) => { const l = byName.get(short(o)) ?? byName.set(short(o), []).get(short(o)); if (!l.includes(t)) l.push(t); };
  for (const x of l) for (const o of x.os) {
    if (/fieldwork/i.test(o.title) && os.includes(otherHalf(o, D))) continue;
    const against = catchesOf(o, { D, state: own }), kept = x.role === 'kept', has = (k) => against.find((y) => y.k === k); if (has('ccc')) first.add(has('ccc').text); if (kept) continue;
    const way = wayOf(o, { D, state }); if (way && way.k !== 'limited') tell(o, way.text); else if (o.en === 'limited') tell(o, c.closed ? 'Limited seats, and bidding is over' : 'Limited seats, filled mostly by your rank in bidding'); else if (needsAsking(o) && !way) tell(o, 'Limited seats');
    if (way?.k !== 'only') for (const y of against) if (['taken', 'two', 'pre', 'noexp', 'yl', 'nodrop', 'pair'].includes(y.k)) tell(o, y.text);
  }
  const doubt = l.filter((x) => unsure(x, ctx)), sure = s.lo - riskOf(l, ctx);
  if (doubt.length && sure < 12 && s.lo >= 12) note(`Without ${names(doubt)}, this has ${n(sure, 'unit')}, and you need at least 12.`);
  for (const t of first) note(`${t}.`); for (const [name, l] of byName) note(`${name}: ${low(l.join('. '))}.`);
  return { crns: os.map((o) => o.crn), added: of(() => true).flatMap((x) => x.os.map((o) => o.g)), chosen: freeOf(l), open: ownPick(l), units: s.lo, classes: l.length, sure, doubt: names(doubt), must: os.filter((o) => /Paper Required/.test(o.ev ?? '')).length, akin: akin.map((t) => t.word), exams: os.filter(mustSit).length, either: os.filter(eitherWay).length, papers: write ? either.map((o) => o.crn) : [], written: os.filter(hasPaper).length, free: freeDays(os), covers: meets.length, meets, says, more, on: l.filter((x) => x.on && x.role !== 'kept').length, line: '', top: met.reduce((k, t) => k | (1 << ctx.topics.indexOf(t)), 0), waiting: l.filter((x) => markOf(x.o, state) === 'wait').reduce((k, x) => k + x.lo, 0), loose: os.some((o) => hasExam(o) && (!o.ex?.s || o.ex.e)), core: os.filter((o) => isBlackLetter({ ...D.group.get(o.g), off: [o] }, state).v).length, wants: want.length + plan.length, close: notes.filter((x) => x.exam).length, notes };
}
const DEEP = 'deep'; // the most classes on the one interest
/** The one to begin with, as an adviser would: first in the list, with what it has over the others. Every part is true against each of them, and without one there is no pick. */
function choose(rs, { D, term, c, topics, aim }, sort = false) { // sort: only put the best one first
  if (rs.length < 2) return; const crim = (r) => r.crns.some((k) => isCrim(D.offering.get(`${term}-${k}`))), most = (f) => (r) => rs.every((x) => x === r || f(r) > f(x)), subject = topics.filter((t) => !t.work), sat = (r) => r.exams + (r.papers.length ? 0 : r.either), plain = (r) => r.units <= (r.sure < r.units ? 16 : Math.max(15, Math.round(aim))) && sat(r) <= 3;
  const calm = (r) => !r.close && !r.loose && sat(r) > 1, rare = (r) => r.free.filter((d) => !c.off.includes(d)), days = (r) => rare(r).length, met = (r) => bits(r.top);
  const safe = (r) => r.sure >= 12 || r.sure === r.units, worth = (r) => (r.lead ? 300 : 0) + (crim(r) ? 100 : 0) + (safe(r) ? 60 : 0) + (plain(r) ? 40 : 0) + met(r) * 9 + Math.min(3, r.on) * 7 + r.akin.length * 7 + r.wants * 6 + r.covers * 3 + Math.min(2, r.core) * 5 - Math.min(4, Math.abs(r.units - Math.max(aim, r.units > r.sure ? 12 + r.units - r.sure : 0))) * 1.5 - (r.units === 12) * 2 - (c.papers || met(r) ? 0 : Math.max(0, r.papers.length + r.must - 2) * 4) - Math.max(0, r.exams + (sat(r) - r.exams) / 2 - 1) * 4 - r.close * 3 + Math.min(2, days(r)) * 2 - Math.max(0, r.classes - 4) * 9; // about four classes are a normal term
  rs.sort((a, b) => worth(b) - worth(a)); if (sort) return; const r = rs[0], off = `no class on ${list(rare(r).map((d) => DAYS_LONG[d]), 'or')}`, parts = [
    r.sure >= 12 && r.sure < r.units && `${n(r.sure, 'unit')} even without ${r.doubt}`, // the one thing that somebody on a waitlist has to know
    crim(r) && most((x) => +crim(x))(r) && 'the only one with Criminal Law', most(met)(r) && topics.length > 1 && 'the most of your interests', subject.length > 0 && most((x) => x.on)(r) && (subject.length === 1 ? DEEP : 'the most classes on your interests'),
    most((x) => x.wants)(r) && 'the most from your own list', c.exams !== 0 && most((x) => -x.exams)(r) && most((x) => -sat(x))(r) && (r.exams + r.either ? 'the fewest exams' : 'no exams'), calm(r) && rs.every((x) => x === r || x.close) && 'no back-to-back exams',
    days(r) > 0 && most(days)(r) && off, most((x) => x.core)(r) && 'the most black letter classes'].filter(Boolean);
  // What is good about it, though another may have it too, in words that compare nothing.
  for (const x of [!r.either && r.exams > 0 && r.exams < 3 && !parts.includes('the fewest exams') && `only ${n(r.exams, 'exam')}`, calm(r) && 'no back-to-back exams', days(r) > 0 && off, most((y) => y.covers)(r) && 'the most requirements met']) if (x && parts.length < 2 && !parts.includes(x)) parts.push(x);
  if (!parts.length && r.core > 1) parts.push(`${r.core} black letter classes`);
  parts.splice(parts.includes(DEEP) ? 3 : 2);
  if (!parts.length) return; const rest = parts.filter((x) => x !== DEEP), said = list(rest); r.label = 'Our pick'; r.pick = rest.length ? `${said[0].toUpperCase()}${said.slice(1)}.` : '';
  if (rest.length < parts.length) r.says[0] = r.says[0].replace(/^For /, 'The most classes on '); // the classes follow at once
}
// What sets each one apart, always true among those shown.
function headline(rs, D, term, second) {
  const names = (d) => list(d.map((x) => DAYS_LONG[x])), left = new Set(rs.filter((r) => r.label !== 'Our pick')), give = (f, text, high) => { // the only one with the most (or the least) of something
    const best = (high ? Math.max : Math.min)(...rs.map(f)), top = rs.filter((r) => f(r) === best); if (rs.length > 1 && top.length === 1 && left.delete(top[0])) top[0].label = text(top[0]);
  };
  const only = (r) => r.meets.filter((m) => rs.every((x) => x === r || !x.meets.some((y) => y.key === m.key))), degree = (r) => { const l = only(r), exp = l.find((m) => m.key === 'exp'), rest = l.filter((m) => m !== exp).map((m) => REQS[m.key]); return rest.length ? `Meets ${list(rest)}` : exp ? 'Adds hands-on units' : 'Meets the most requirements'; };
  for (const r of left) if (r.few) { left.delete(r); r.label = `Only ${n(5 - r.free.length, 'day')} of class`; }
  give((r) => r.wants, () => 'Most of your own list', true); const need = () => give((r) => r.covers, degree, true); if (!second) need(); // in the second term of law school there is time for the rest, so a calmer term comes first
  give((r) => r.exams, (r) => (r.exams || r.either ? 'Fewest exams' : 'No exams')); give((r) => r.free.length, (r) => (r.free.length > 2 ? `Only ${n(5 - r.free.length, 'day')} of class` : `${names(r.free)} free`), true);
  const light = [...rs].sort((a, b) => a.units - b.units); if (rs.length > 1 && light[1].units - light[0].units > 1 && rs.every((x) => x.exams >= light[0].exams)) give((r) => r.units, () => 'Lightest load'); // one unit is no reason give((r) => r.core, () => 'Most black letter classes', true);
  const calm = rs.filter((r) => !r.close); if (rs.length > 1 && calm.length === 1 && calm[0].exams + calm[0].either > 1 && !calm[0].loose && left.delete(calm[0])) calm[0].label = 'No back-to-back exams'; // only while every date is fixed
  if (second) need();
  const os = (r) => r.crns.map((x) => D.offering.get(`${term}-${x}`)); for (const r of left) { // a course the others do not have, else a section of its own, with who teaches it
    const own = (same) => os(r).filter((o) => rs.every((x) => x === r || !os(x).some((y) => same(o, y)))).sort((a, b) => b.u - a.u || short(a).length - short(b).length)[0], course = own((a, b) => a.g === b.g), section = course ? null : own((a, b) => a === b);
    r.label = course ? `With ${short(course)}` : section ? `With ${short(section)}, ${list(section.prof.map(lastName))}` : 'A schedule that fits'; }
}

// Is there a schedule with these choices changed? must: and with a class of this kind in it.
function tries(ctx) {
  return (patch, drop, must) => { const x = { ...ctx, c: { ...ctx.c, ...patch }, keep: drop ? ctx.keep.filter((o) => !drop.includes(o.crn)) : ctx.keep, skip: drop ? [...ctx.skip, ...ctx.keep.filter((o) => drop.includes(o.crn)).map((o) => o.g)] : ctx.skip, wide: true }, never = new Set(ctx.never.map(setKey));
    return search(problem(x), x.c, 3, x).some((y) => (!must || y.l.some((z) => z.os.some(must))) && !never.has(setKey(crnsOf(y.l)))); };
}
const FROM = [660, 600, 540, null], dropLabel = (o) => `Do not keep ${short(o)}`;
// Nothing fits: which single choice, changed as little as possible, is enough. Two together when no single one is.
function loosen(ctx) {
  const { c } = ctx, works = tries(ctx), ask = c.closed ? 'Include classes that are not open to everyone' : 'Include classes that need the professor’s permission';
  const out = [], put = (label, patch, drop) => out.push({ label, ...(patch && { patch }), ...(drop && { drop }) });
  if (c.exams != null) for (const k of [1, 2, 3].map((x) => c.exams + x).filter((x) => x < 4).concat(null)) if (works({ exams: k })) { put(k == null ? 'Allow any number of exams' : `Allow ${n(k, 'exam')}`, { exams: k }); break; }
  for (const d of c.off) { const off = c.off.filter((x) => x !== d); if (works({ off })) put(`Allow classes on ${DAYS_LONG[d]}`, { off }); }
  if (c.off.length > 1 && !out.length) {
    c.off.forEach((d, i) => c.off.slice(i + 1).forEach((e) => { const off = c.off.filter((x) => x !== d && x !== e); if (off.length && out.length < 3 && works({ off })) put(`Allow classes on ${DAYS_LONG[d]} and ${DAYS_LONG[e]}`, { off }); }));
    if (!out.length && works({ off: [] })) put('Allow classes on any day', { off: [] });
  }
  if (c.from) for (const t of FROM.filter((x) => x !== 660 && (x ?? 0) < c.from)) if (works({ from: t })) { put(t ? `Allow classes from ${clock(t)}` : 'Allow early classes', { from: t }); break; }
  if (c.until) for (const t of [...LATEST, null].filter((x) => (x ?? 1e4) > c.until)) if (works({ until: t })) { put(t ? `Allow classes until ${clock(t)}` : 'Allow late classes', { until: t }); break; }
  if (c.papers && works({ papers: false })) put('Allow more exams', { papers: false });
  if (c.units[0] > 12 || c.units[1] < 16) if (works({ units: [12, 16] })) put('Allow 12 to 16 units', { units: [12, 16] });
  if (c.size && works({ size: null })) put('Allow graded classes of any size', { size: null });
  if (c.noPerm && works({ noPerm: false })) put(ask, { noPerm: false });
  for (const o of ctx.keep) if (markOf(o, ctx.state) !== 'in' && out.length < 5 && works({}, [o.crn])) put(dropLabel(o), null, [o.crn]);
  if (!out.length) {
    const all = [c.exams != null && [{ exams: null }, 'any number of exams'], c.off.length && [{ off: [] }, 'classes on any day'], (c.from || c.until) && [{ from: null, until: null }, 'classes at any hour'], c.papers && [{ papers: false }, 'more exams'], (c.units[0] > 12 || c.units[1] < 16) && [{ units: [12, 16] }, '12 to 16 units'], c.size && [{ size: null }, 'graded classes of any size'], c.noPerm && [{ noPerm: false }, c.closed ? 'classes that are not open to everyone' : 'classes that need the professor’s permission']].filter(Boolean);
    all.forEach((a, i) => all.slice(i + 1).forEach((b) => { if (out.length < 2 && works({ ...a[0], ...b[0] })) put(`Allow ${a[1]} and ${b[1]}`, { ...a[0], ...b[0] }); }));
  }
  if (!out.length) { const open = { units: [12, 16], exams: null, off: [], from: null, until: null, papers: false, size: null, noPerm: false }; works(open) ? put('Clear these wishes', open) : ctx.keep.length && put('Start without the classes I have', open, ctx.keep.map((o) => o.crn)); }
  return out;
}
/** As many days without class as were asked for, on other days that do work: [[day]]. Those that keep a chosen day come alone where there are any. */
function otherDays(ctx) {
  const { off } = ctx.c, k = off.length; if (k < 2 || k > 3) return [];
  const all = [...Array(32).keys()].map((m) => [1, 2, 3, 4, 5].filter((d) => (m >> (d - 1)) & 1)).filter((l) => l.length === k), works = tries(ctx), ok = all.filter((l) => l.join() !== off.join() && works({ off: l })), near = ok.filter((l) => l.some((d) => off.includes(d)));
  return near.length ? near : ok;
}
const FITS_NOT = 'fits no schedule with your other answers';
// Why no schedule has this course, in a few words, and what it clashes with. It is never said to clash with itself, its other half or another section of it, though a class that was asked for stands among the kept ones.
function whyNot(x, all) {
  const own = new Set(x.all.flatMap((y) => y.os.map((o) => o.g))), ctx = { ...all, kept: all.kept.filter((k) => !k.os.some((o) => own.has(o.g))) }, { c, D } = ctx; if (x.no) return { why: x.no };
  const first = [...x.all].sort((a, b) => a.os.some((o) => shut(o, c)) - b.os.some((o) => shut(o, c)))[0], no = first.os.flatMap((o) => breaks(o, c, D)); if (!x.ok.length) return { why: no[0].text, keys: no.map((y) => y.key) };
  const hit = ctx.kept.filter((k) => x.ok.every((y) => clashing(k, y))); if (hit.length) return { why: `clashes with ${list(hit.map((k) => k.o.title))}`, drop: hit.map((k) => k.o) };
  const exam = ctx.kept.find((k) => x.ok.every((y) => examHit(k.os, y.os, c))); if (exam) return { why: `has its exam at the same time as ${exam.o.title}`, drop: [exam.o] };
  const had = ctx.kept.reduce((k, y) => k + y.exam, 0); if (c.exams != null && x.ok.every((y) => y.exam && had + y.exam > c.exams)) return { why: c.exams ? 'would be one exam too many' : 'has an exam', keys: ['exams'] };
  const crim = ctx.groups?.find((g) => g.g === CRIM && g.role === 'need')?.ok ?? []; if (crim.length && ctx.crimIn !== false && x.g !== CRIM) { // it is in every schedule
    if (x.ok.every((y) => crim.every((z) => clashing(y, z)))) return { why: `clashes with ${crim.length === 1 ? `${lastName(crim[0].o.prof[0])}’s ` : ''}Criminal Law`, crim: true };
    if (c.exams != null && x.ok.every((y) => y.exam && had + y.exam + 1 > c.exams)) return { why: 'would be one exam too many beside Criminal Law', keys: ['exams'] };
  }
  return { why: FITS_NOT };
}
// Criminal Law is required, and no schedule has it: why, and the smallest change that brings it in.
function crimOut(ctx, groups, skipped) {
  const g = groups.find((x) => x.g === CRIM); if (!g) return skipped ? { why: 'you chose not to keep it', fixes: [] } : null;
  const { c, D } = ctx, { why, keys, drop } = whyNot(g, ctx), works = tries(ctx), fixes = [], put = (label, patch, d) => { if (fixes.length < 2 && works(patch ?? {}, d, isCrim)) fixes.push({ label, ...(patch && { patch }), ...(d && { drop: d }) }); };
  if (drop) for (const o of drop) put(drop.length > 1 ? 'Do not keep these' : dropLabel(o), null, drop.map((x) => x.crn));
  if (c.off.length) { const days = new Set(g.all.filter((x) => !x.os.some((o) => shut(o, c))).flatMap((x) => x.os.flatMap((o) => o.m.map((m) => m[0])))), hit = c.off.filter((d) => days.has(d)); if (hit.length) put(`Allow classes on ${list(hit.map((d) => DAYS_LONG[d]))}`, { off: c.off.filter((d) => !days.has(d)) }); }
  for (const k of ['from', 'until']) if (c[k] && keys?.includes(k)) put(`Allow ${k === 'from' ? 'early' : 'late'} classes`, { [k]: null });
  if (c.size && c.size !== 'both') put('Allow graded classes of any size', { size: null });
  if (c.exams != null) for (const k of [1, 2, 3].map((x) => c.exams + x).filter((x) => x < 4).concat(null)) { const had = fixes.length; put(k == null ? 'Allow any number of exams' : `Allow ${n(k, 'exam')}`, { exams: k }); if (fixes.length > had) break; }
  if (c.papers) put('Allow more exams', { papers: false });
  return { why, fixes: fixes.filter((f, i) => fixes.findIndex((y) => y.label === f.label) === i) };
}
/** Two kept classes that cannot both stay: {a, b, twin, both: [{from, to}]}, both being another section of either that lets the two stay. null when there is no clash. */
export function keptClash(os, D, c = CHOICES, state = {}) {
  for (const [i, a] of os.entries()) for (const b of os.slice(i + 1)) if (a.g === b.g || overlap(a, b)) {
    const rest = os.filter((x) => x !== a && x !== b), twin = a.g === b.g, both = twin ? [] : [[a, b], [b, a]].flatMap(([from, other]) => D.byTerm.get(from.t).filter((x) => x.g === from.g && x !== from && !x.hid && markOf(x, state) !== 'out' && ![other, ...rest].some((y) => overlap(x, y)) && !examIssues([x, other, ...rest]).some((e) => e.k === 'overlap')).map((to) => ({ from, to, ask: shut(to, c) })));
    return { a, b, twin, both: both.sort((x, y) => x.ask - y.ask).slice(0, 2) };
  }
  return null;
}

/** Up to three clash-free schedules that obey every choice and differ clearly: [{crns, added, label, units, exams, papers (crns where the paper must take the place of the exam), free, meets, line, notes: [{text, exam?}]}]. line: what it does for the student, in a sentence or two, or ''.
 *  keep: crns that stay. skip: courses never to add. shown: courses suggested before, so that others come first. never: whole schedules ([crn]) not to offer, such as the saved ones.
 *  topics: [{word, crns, says?}], what the student is interested in and its classes, best first. says: why these classes.
 *  seen: results shown before; nothing like them comes again. nick: how a label names a class.
 *  use: crns the student wants though they are not open to everyone. Each result has one of them, and `unused` ([{o, why}]) says which could not be used.
 *  On the array: `who` (standing), `clash` (keptClash: then nothing is built until the student chooses), `crim` ({why, fixes} when it is required and no schedule has it), `other` ({o, why}: then a section of it that one has to ask for),
 *  `out` (courses on the student's own list that no schedule has, and why), `asks` ([{o, why, where}], classes that cannot simply be added, and which schedules they fit), `missed` ([{word, o?, why?, asked, left}], interests no schedule has; left: every class on it that is not among `asks`, [{o, why}]), `more` ([{word, left}], the same for interests that are met),
 *  `fixes` when nothing fits: [{label, patch?, drop?}], and `kept` ([{title, why}], the kept classes that go against a wish). */
export function buildSchedules({ D, state, choices = {}, keep = [], skip = [], shown = [], seen = [], never = [], topics = [], use = [], nick = short, fixes = true }) {
  nameTwins(D);
  const term = D.next, c = { ...CHOICES, ...choices }, held = keep.map((x) => D.offering.get(`${term}-${x}`)).filter(Boolean), clash = keptClash(held, D, c, state);
  if (clash) return Object.assign([], { who: standing(state, D), clash, out: [], asks: [], missed: [], fixes: [], kept: [] });
  const made = (x) => contextOf({ D, state, c, skip, shown, never, topics, ...x }), before = seen.map((r) => ({ chosen: r.chosen, free: r.open })), all = new Map((D.byTerm.get(term) ?? []).map((o) => [o.crn, o]));
  if (use.length) { const res = withUse(use.map((k) => all.get(k)).filter(Boolean), held, made, before, nick); return finish(res, res.ctx ?? made({ keep: held }), held, fixes); }
  const ctx = made({ keep: held }), res = withFew(withTyped(withCrim(find(ctx, { before }).map((y) => report(y, ctx)), ctx, held, made, before), ctx, held, made, before), ctx, held, made, before); if (!before.length) choose(res, ctx); headline(res, D, term, ctx.who.second); if (res.crimFor && res[0].label !== 'Our pick') res[0].label = res.crimFor; return finish(res, ctx, held, fixes);
}
/** Criminal Law is required, so when it fits at all, one of the schedules has it, whatever else the student is after, and that one comes first. */
function withCrim(res, ctx, held, made, before) {
  const has = (r) => r.crns.some((k) => isCrim(ctx.D.offering.get(`${ctx.term}-${k}`))), need = ctx.groups.find((g) => g.g === CRIM && g.role === 'need')?.ok ?? []; if (!need.length || !res.length) return res;
  if (res.some(has)) return res.sort((a, b) => has(b) - has(a));
  for (const past of before.length ? [before, []] : [before]) for (const x of need) {
    if (held.some((o) => x.os.some((y) => overlap(o, y) || examHit([o], [y], ctx.c)))) continue;
    const own = made({ keep: held, use: x.os, skip: ctx.skip }), [y] = find(own, { count: 1, before: past }); if (!y) continue;
    const r = report(y, own), rest = find(ctx, { count: 2, before: [...past, { chosen: r.chosen, free: r.open }] }).map((z) => report(z, ctx)); return Object.assign([r, ...rest], { crimFor: `With ${short(x.o)}` });
  }
  return res;
}
const crimIn = (r, { D, term }) => r.crns.some((k) => isCrim(D.offering.get(`${term}-${k}`)));
/** A class that the student typed leads, also where it meets at the same time as Criminal Law: that one can wait for a later term, and the last of the three has it. `typed` on the array says so. */
function withTyped(res, ctx, held, made, before) {
  const typed = ctx.topics.reduce((k, t, i) => (t.work || !t.crns.some((x) => !t.told?.includes(x)) ? k : k | (1 << i)), 0), miss = typed & ~res.reduce((k, r) => k | r.top, 0) & ~ctx.kept.reduce((k, x) => k | x.top, 0), has = (r) => crimIn(r, ctx);
  if (!miss || ctx.who.ahead < 2 || !res.some(has) || held.some(isCrim) || ctx.groups.some((g) => g.g === CRIM && g.role !== 'need')) return res;
  const crim = res.find(has), own = made({ keep: held, skip: [...ctx.skip, CRIM] }), l = find(own, { count: 2, before: [...before, { chosen: crim.chosen, free: crim.open }] }).filter((y) => y.l.some((x) => x.top & miss)).map((y) => Object.assign(report(y, own), { lead: true })); if (!l.length) return res;
  return Object.assign([...l, crim], { typed: true });
}
/** The fewest days of class that the wishes allow: when none of the three has so few, one of them gives way to one that does. It keeps what was typed, and Criminal Law in the last term that is left for it. */
function withFew(res, ctx, held, made, before) {
  const days = (r) => 5 - r.free.length, { c, who } = ctx; if (before.length || res.length < 3 || res.typed || ctx.topics.some((t) => t.work)) return res;
  const apart = (a, b) => !nearCopy(a.open, b.open) && Math.min(a.added.filter((g) => !b.added.includes(g)).length, b.added.filter((g) => !a.added.includes(g)).length) > 1; choose(res, ctx, true); const week = [1, 2, 3, 4, 5], sets = (k) => week.flatMap((a) => week.filter((b) => b > a).flatMap((b) => (k === 2 ? [[a, b]] : week.filter((d) => d > b).map((d) => [a, b, d])))), top = res[0].top, must = who.ahead < 2 && res.some((r) => crimIn(r, ctx)) ? 3 : +res.some((r) => crimIn(r, ctx));
  for (let k = 2; k < Math.min(4, ...res.map(days)); k++) {
    const l = sets(k).filter((on) => !on.some((d) => c.off.includes(d)) && held.every((o) => (o.m ?? []).every((m) => m[0] > 5 || on.includes(m[0])))).flatMap((on) => { const own = made({ keep: held, c: { ...c, off: week.filter((d) => !on.includes(d)) } }); return [[], [{ chosen: [], free: res[0].open }]].flatMap((before) => find(own, { count: 1, before })).map((y) => ({ y, own })); })
      .filter(({ y }) => !(who.second && y.s.gr < 9) && (top & ~y.s.top) === 0).sort((a, b) => b.y.s.v - a.y.s.v);
    const few = l.map(({ y, own }) => Object.assign(report(y, own), { few: true })).find((r) => apart(r, res[0])); if (!few) { if (l.length) return res; continue; }
    const out = res.filter((r) => apart(r, few)).slice(0, 2);
    if (out.length < 2) out.push(...find(ctx, { count: 1, before: [res[0], few].map((r) => ({ chosen: r.chosen, free: r.open })) }).map((y) => report(y, ctx)).filter((r) => out.every((x) => apart(x, r)) && apart(r, few)));
    out.push(few); return out.length < 3 || out.filter((r) => crimIn(r, ctx)).length < must ? res : Object.assign(out, { crimFor: res.crimFor });
  }
  return res;
}
// The student's record as it would be with only the kept classes on the schedule.
function contextOf({ D, state, c, keep, skip, ...more }) {
  const term = D.next, x = schedOf(term, state), s = { ...state, sched: { ...state.sched, [term]: { ...x, list: x.list.map((l, i) => (i === x.active ? { ...l, picks: keep.map((o) => o.crn) } : l)) } }, plan: { ...state.plan, [term]: (state.plan?.[term] ?? []).filter((e) => !skip.includes(e.g)) } }, who = standing(s, D);
  return { D, term, state: s, keep, skip, c, who, aim: aimFor(s, D, who), ...more, topics: more.topics.slice(0, 5) };
}
/** The main class on an interest, when it is open to anyone and a schedule built around another class does without it: that is said, with what it clashes with. */
function leftOut(r, { D, topics, state, term, c }, held) {
  const l = r.crns.map((k) => D.offering.get(`${term}-${k}`)), taken = takenMap(state, D);
  for (const g of new Set(topics.filter((t) => t.crns.length && !t.told?.includes(t.crns[0])).map((t) => D.offering.get(`${term}-${t.crns[0]}`)?.g))) {
    const all = (D.byTerm.get(term) ?? []).filter((o) => o.g === g && !o.hid && !shut(o, c)); if (!all.length || taken.has(g) || [...l, ...held].some((o) => o.g === g)) continue;
    const fixed = l.filter((x) => x === r.use || isCrim(x) || held.includes(x)), hit = all.map((o) => fixed.filter((x) => overlap(o, x) || examHit([o], [x], c))); r.notes.push({ text: `Leaves out ${short(all[0])}${hit.every((x) => x.length) ? `, which clashes with ${list([...new Set(hit.flat().map(short))])}` : ''}.` });
  }
}
/** Schedules with classes the student asked for though they are not open to everyone: one for each, in turn, up to three. `unused`: [{o, why}]. */
function withUse(use, held, made, before, nick, count = 3) {
  const res = [], left = [...use], { D, topics } = made({ keep: held }), mains = new Set(topics.map((t) => D.offering.get(`${D.next}-${t.crns[0]}`)?.g)); res.unused = []; // mains: the first class on each interest may stand beside every class they asked for
  const crims = D.byTerm.get(D.next).filter((o) => isCrim(o) && !o.hid), open = crims.filter((o) => !needsAsking(o));
  for (let turn = 0; res.length < count && left.length && turn < 9; turn++) {
    const o = left.shift(), os = [o, ...missingPair(o, held, D).slice(0, 1)], more = open.every((x) => os.some((y) => overlap(x, y))) ? crims : []; // no open section of Criminal Law beside it: then one that asks for permission
    const ctx = made({ keep: held.filter((x) => x.g !== o.g), use: os, allow: new Set([...use, ...os, ...more].map((x) => x.crn)) }), [y] = held.some((x) => x.g !== o.g && os.some((z) => overlap(x, z))) ? ((ctx.groups = problem(ctx)), []) : find(Object.assign(ctx, { never: [...ctx.never, ...res.map((r) => r.crns)] }), { count: 1, before: [...before, ...res.map((r) => ({ chosen: r.chosen.filter((g) => !mains.has(g)), free: r.open }))] });
    if (!y) { if (!res.some((r) => r.use === o)) res.unused.push({ o, why: os.flatMap((z) => breaks(z, ctx.c, D, false))[0]?.text ?? whyNot({ g: o.g, all: [{ os }], ok: [{ os, exam: os.filter(counted(ctx.c)).length }] }, ctx).why }); continue; }
    const r = report(y, ctx); r.use = o; leftOut(r, ctx, held); r.label = `With ${short(o)}${crims.includes(o) ? `, ${list(o.prof.map(lastName))}` : ''}`; res.push(r); res.ctx = ctx; left.push(o);
  }
  const once = (r) => res.filter((x) => x.use === r.use).length < 2; for (const r of res) if (!once(r)) { const own = r.chosen.map((g) => r.crns.map((x) => D.offering.get(`${D.next}-${x}`)).find((o) => o.g === g)).find((o) => o && res.every((x) => x === r || !x.chosen.includes(o.g))); if (own) r.label += ` and ${short(own)}`; }
  return res;
}
/** Everything that keeps one class off the schedules, in a few words each: {why, crim?}. What no answer changes comes first and alone. */
function reasons(o, ctx, groups) {
  const { D, c, state, term, skip } = ctx, taken = takenMap(state, D).get(o.g), later = Object.entries(state.plan ?? {}).find(([t, l]) => t !== term && l?.some((e) => e.g === o.g))?.[0], pre = missingPre(o, state, D), others = [...takenMap(state, D).keys(), ...ctx.kept.map((k) => k.o.g)];
  const half = o.yl && D.group.get(o.g).yl?.from;
  const twin = siblingOf(o.g, others, D), fixed = taken ? (half && half !== seasonOf(term) ? 'goes on from last term, so add it under Courses' : 'already taken') : skip.includes(o.g) ? 'you chose not to keep it' : later ? `is in your plan for ${termLabel(later)}` : state.bids?.[term]?.status?.[o.crn] === 'out' ? 'you did not get in' : state.interest?.[o.g] === 'no' ? 'you said no to it' : onlyFor(o, state, D) ? onlyFor(o, state, D) : pre.length ? low(preText(o, pre, D)) : twin ? `covers the same subject as ${D.group.get(twin)?.title ?? 'a class you have'}` : null;
  if (fixed) return { why: fixed };
  const broken = breaks(o, c, D).map((y) => (y.key === 'size' && lastSize(o, D)?.n ? `is not ${c.size}` : y.text)), kind = `${o.title} ${o.req.includes('rg') ? 'reading group' : ''}`, out = [...broken];
  if (o.en === 'clinic' && !broken.includes(askWords(o))) out.push(askWords(o)); else if (o.hid && !out.length) out.push('is not in the bidding');
  if (o.yl) out.push('runs for two terms'); if (o.req.includes('first')) out.push('is for first-term students');
  if (/reading group|rdggrp/i.test(kind)) out.push('is a reading group'); else if (/directed (research|reading)|supervised|independent/i.test(kind)) out.push('is research, not a class'); else if (o.u < 2 && o.en !== 'clinic') out.push(`has only ${o.u2 ? `${o.u} to ${n(o.u2, 'unit')}` : n(o.u, 'unit')}`);
  if (!o.m?.length && o.en !== 'clinic') out.push('has no set time');
  const y = { os: [o], exam: [o].filter(counted(c)).length }, no = whyNot({ g: o.g, all: [y], ok: [y] }, { ...ctx, groups }), only = !out.length; if (no.why !== FITS_NOT) out.push(no.why); else if (only) out.push(tries(ctx)({}, null, (x) => x === o) ? 'fits a schedule with your answers' : 'fits no schedule that follows your answers');
  const ask = askWords(o); return { why: [...out.filter((x) => x !== ask), ...out.filter((x) => x === ask)].join(', '), crim: only && !!no.crim }; // "and bidding is over" ends a list
}
/** How a class stands to the schedules shown, before anything is built with it: which ones have room for it, or what it clashes with. */
function whereFits(o, res, { D, c, term }, held) {
  const os = [o, ...missingPair(o, held, D).slice(0, 1)], u = withUnits(os, []).reduce((k, x) => k + x.u, 0), of = (r) => r.crns.map((k) => D.offering.get(`${term}-${k}`));
  const hits = res.map((r) => of(r).filter((x) => x.g !== o.g && os.some((y) => overlap(x, y) || examHit([x], [y], c)))), twin = (r) => of(r).find((x) => x.g === o.g), free = res.filter((r, i) => !hits[i].length), room = free.filter((r) => twin(r) || (r.units + u <= Math.max(c.units[1], 16) && (c.exams == null || !counted(c)(o) || r.exams < c.exams)));
  const names = (l) => list([...new Set(l.map(short))]), all = res.length > 1 ? 'each of these' : 'this one';
  if (room.length) { const t = twin(room[0]); return `${t ? `Fits in place of ${lastName(t.prof[0] ?? '')}’s section` : 'Fits'}${t && room.length === res.length ? '' : ` in ${room.length === res.length ? all : list(room.map((r) => `“${r.label}”`))}`}`; }
  if (free.length) return 'No clash, but the schedules here are full without it';
  const common = hits[0].filter((x) => hits.every((l) => l.some((y) => y.g === x.g))); return `Clashes with ${names(common.length ? common : hits.flat())}${common.length || res.length < 2 ? '' : ' here'}`;
}
// What the page says beside the schedules.
function finish(res, ctx, held, fixes) {
  const { D, c, term, who, skip, state: s } = ctx, groups = ctx.groups ?? problem(ctx); res.who = who;
  const has = new Set(res.flatMap((r) => r.added)), own = groups.filter((g) => g.role !== 'fill'), needs = who.needs.some((y) => y.key === 'crim') && !held.some(isCrim);
  const crimHas = (r) => r.crns.some((k) => isCrim(D.offering.get(`${term}-${k}`))); ctx.groups = groups; ctx.crimIn = res.length > 0 && res.every(crimHas);
  for (const r of res) r.line = once([...r.says, ...[meetsLine(r.meets.filter((m) => (m.key !== 'crim' || !ctx.crimIn))), ...r.more].filter(Boolean).slice(0, Math.max(1, 2 - r.says.length))].join(' ')); // what all of them have is said once, above them
  // An interest that only some of them have: the others say so, and whether anything could be had.
  const some = ctx.topics.filter((t, i) => t.crns.length && res.some((r) => r.top & (1 << i)));
  for (const r of res) { const not = some.filter((t) => !(r.top & (1 << ctx.topics.indexOf(t))) && !r.akin.includes(t.word) && !held.some((o) => t.crns.includes(o.crn) || t.near?.includes(o.crn))), could = not.filter((t) => !r.ctx || tries(r.ctx)({}, null, (o) => t.crns.includes(o.crn))), none = not.filter((t) => !could.includes(t)), all = (l) => l.map((t) => `“${t.word}”`);
    const at = r.line.indexOf(`${r.label} (`), end = r.line.indexOf(').', at); if (at >= 0 && end > 0 && !/\(/.test(r.line.slice(at + r.label.length + 2, end))) { const who = r.line.slice(at + r.label.length + 2, end); r.line = `${who} ${/ and /.test(who) && r.crns.every((k) => short(D.offering.get(`${term}-${k}`)) !== who) ? 'meet' : 'meets'} it. ${r.line.slice(0, at)}${r.line.slice(end + 3)}`.trim(); } // the title says what, the line by which class
    const gone = [...all(not), needs && !crimHas(r) && res.some(crimHas) && 'Criminal Law'].filter(Boolean); r.line = [r.line, gone.length && `Goes without ${list(gone)}.`].filter(Boolean).join(' '); }
  res.out = own.filter((g) => g.role !== 'need' && !has.has(g.g)).map((g) => ({ title: g.title, why: whyNot(g, ctx).why }));
  const fits = (y) => !clashing(y, { os: held }) && !examHit(held, y.os, c), only = (y) => c.noPerm && y.os.some((o) => shut(o, c)) && !y.os.some((o) => o.hid || breaks(o, { ...c, noPerm: false }, D).length);
  const met = res.reduce((k, r) => k | r.top, 0), ease = (o) => ({ limited: 0, permission: 1 }[o.en] ?? 2), why = new Map(), whyOf = (o) => why.get(o) ?? why.set(o, reasons(o, ctx, groups)).get(o);
  const named = ctx.closedOff.filter((y) => fits({ os: [y.o] })).sort((a, b) => ease(a.o) - ease(b.o) || a.rank - b.rank), ofTopic = (t) => [...new Set(t.crns)].map((k) => D.offering.get(`${term}-${k}`)).filter(Boolean);
  // For an interest that no schedule has: also a class whose one obstacle is the open section of Criminal Law. In turn for each interest, then for those that are met.
  const missed = res.length ? ctx.topics.filter((t, i) => !(met & (1 << i))) : [], mineOf = (t) => own.filter((g) => g.role === 'need').flatMap((g) => g.all.filter((y) => t.crns.includes(y.o.crn) && only(y) && fits(y)).map((y) => y.o)), turns = missed.map((t) => [...mineOf(t), ...ofTopic(t).filter((o) => o.en === 'open' && whyOf(o).crim), ...named.map((y) => y.o).filter((o) => t.crns.includes(o.crn)), ...(res.some((r) => r.akin.includes(t.word)) ? [] : ctx.kinOff.map((y) => y.o).filter((o) => t.near?.includes(o.crn) && fits({ os: [o] })).sort((a, b) => ease(a) - ease(b)).slice(0, 1))]), byTurn = []; for (let i = 0; turns.some((l) => l[i]); i++) for (const l of turns) if (l[i]) byTurn.push(l[i]);
  const asks = [...own.filter((g) => !g.no && g.role !== 'need').flatMap((g) => g.all.filter((y) => only(y) && fits(y)).slice(0, 2).map((y) => y.o)), ...byTurn, ...named.map((y) => y.o).slice(0, 3)];
  const works = (o) => withUse([o], held, (x) => ({ ...ctx, never: [], width: 3, ...x }), [], short, 1).length > 0; // never offer what then gives nothing
  // Another section of Criminal Law, while no schedule has it: the same answer for the same classes and wishes, whatever else the student looks for.
  const bell = needs && res.length && (res.typed || !res.some(crimHas)) && own.filter((g) => g.g === CRIM).flatMap((g) => g.all.filter((y) => only(y) && fits(y))).map((y) => y.o).find((o) => (res.typed ? withUse([o], held, (x) => ({ ...ctx, never: [], width: 3, ...x }), [], short, 1).some((r) => r.top & res[0].top) : works(o))); res.other = bell ? { o: bell, why: askWords(bell) } : null;
  res.asks = []; for (const o of new Set(asks)) if (o !== bell && res.asks.length < 3 && !res.some((r) => r.crns.includes(o.crn)) && works(o)) res.asks.push({ o, why: shut(o, c) ? askWords(o) : whyOf(o).why, where: shut(o, c) && res.length ? whereFits(o, res, ctx, held) : '' });
  res.asks.sort((a, b) => /^Clash/.test(a.where) - /^Clash/.test(b.where)); // what fits stands first
  // Every class on an interest that no schedule has, and why. A clinic and its fieldwork are one.
  const left = (t) => { const seen = new Set(), own = ofTopic(t); return own.flatMap((x) => { const o = lineOf(x, D); if (seen.has(o) || (has.has(o.g) && !missed.includes(t)) || held.some((y) => y.g === o.g) || res.asks.some((y) => y.o === o || lineOf(y.o, D) === o)) return []; seen.add(o); return [{ o, why: whyOf(o).why }]; }); };
  res.missed = missed.map((t) => { const asked = res.asks.filter((y) => t.crns.includes(y.o.crn) || t.near?.includes(y.o.crn)), l = left(t), best = asked[0] ?? l[0]; return { word: t.word, ...best, asked: asked.length, left: l, akin: res.filter((r) => r.akin.includes(t.word)).length, kin: best && !t.crns.includes(best.o.crn), had: held.find((o) => t.crns.includes(o.crn)) }; });
  res.more = res.length ? ctx.topics.filter((t) => !missed.includes(t) && !t.work).map((t) => ({ word: t.word, left: left(t) })).filter((x) => x.left.length) : [];
  res.crim = needs && !res.some(crimHas) && res.length ? crimOut(ctx, groups, skip.includes(CRIM)) : null;
  res.kept = res.length ? [] : held.flatMap((o) => breaks(o, c, D, false).map((y) => ({ title: short(o), why: y.text })));
  res.fixes = res.length || !fixes ? [] : loosen(ctx); res.days = res.length || !fixes ? [] : otherDays(ctx); return res;
}

/** Where the builder opens: every class the student has stays. Only when they already make a full term, or nothing at all could be added to them, does it open on other ways to build the term. What to do when one class is full is under Backups (lib/results.js).
 *  Those keep the classes the student is in, Criminal Law, and what they chose to keep before (`kept`: crn -> true or false), never one on a waitlist by itself. When nothing fits that way, it opens on what does.
 *  own: choices they made before, which we never change. -> {keep: [crn], choices, fresh, beyond}. fresh: the classes are not kept in every result, because the schedule is full. beyond: no schedule follows all the earlier wishes, so `choices` is looser. */
export function openWith({ D, state, keep = [], own = {}, kept = {}, closed = false }) {
  const choices = { ...defaultsFor(state, D, closed), ...own }, any = { ...CHOICES, noPerm: false }, os = keep.map((x) => D.offering.get(`${D.next}-${x}`)).filter(Boolean), sure = (o) => markOf(o, state) === 'in';
  const some = (chosen) => os.filter((o) => sure(o) || (markOf(o, state) !== 'wait' && (chosen[o.crn] ?? (isCrim(o) && !shut(o, choices))))).map((o) => o.crn), build = (c, k = keep, more) => buildSchedules({ D, state, choices: c, keep: k, fixes: false, ...more });
  if (isFull(os, state)) {
    if (keptClash(os, D, choices, state)) return { keep, choices, fresh: false };
    const never = schedOf(D.next, state).list.map((l) => l.picks).filter((l) => l.length), skip = os.filter((o) => kept[o.crn] === false).map((o) => o.g), look = (k, c, fixes = false) => build(c, k, { skip, never, fixes });
    const mine = some(kept), tries = [mine.length < keep.length && mine, some({})].filter(Boolean); let out;
    for (const k of tries) { out = look(k, choices, k === tries.at(-1)); if (out.length) return { keep: k, choices, fresh: true, beyond: k !== tries[0] && tries[0].some((x) => !k.includes(x)) }; }
    for (const f of out.fixes.filter((f) => f.patch)) if (look(tries.at(-1), { ...choices, ...f.patch }).length) return { keep: tries.at(-1), choices: { ...choices, ...f.patch }, fresh: true, beyond: true };
    return { keep: tries.at(-1), choices, fresh: true };
  }
  const first = keep.length ? build(choices) : [1]; if (first.length || first.clash || build(any).length) return { keep, choices, fresh: false };
  return { keep: some({}), choices, fresh: true };
}
/** Enough classes for a term: then a student who asks again wants another way to build it, not one more class. */
export const isFull = (os, state) => withUnits(os, state.plan?.[os[0]?.t]).reduce((k, o) => k + o.u, 0) >= 12;
export const groupsOf = (crns, D) => crns.map((x) => D.offering.get(`${D.next}-${x}`)?.g).filter(Boolean);

/** The choices in words: "at most 1 exam and no class on Friday", or ''. */
export const wishWords = (c) => list([c.units.join() !== CHOICES.units.join() && `${c.units[0]} to ${c.units[1]} units`, c.exams === 0 ? 'no exams' : c.exams != null && `at most ${n(c.exams, 'exam')}`, c.papers && 'more papers than exams', c.from && `no class before ${clock(c.from)}`, c.until && `no class after ${clock(c.until)}`, c.off.length > 0 && `no class on ${list(c.off.map((d) => DAYS_LONG[d]))}`, c.size && (c.size === 'both' ? 'a large and a small graded class' : `${c.size} graded classes`)].filter(Boolean));
/** Why some schedules do without Criminal Law: the class that all of those have and that meets at the same time. '' when there is no single one. */
function besides(out, D, nick) {
  const of = (r) => r.crns.map((k) => D.offering.get(`${D.next}-${k}`)), all = out.map(of), crim = all.flatMap((l) => l.filter(isCrim)), rest = all.filter((l) => !l.some(isCrim)); if (!rest.length || out.some((r, i) => r.few && rest.includes(all[i]))) return ''; // with the fewest days, the days are the reason
  const o = rest[0].find((x) => rest.every((l) => l.includes(x)) && crim.every((y) => overlap(x, y))); return o ? ` It meets at the same time as ${nick(o)}.` : '';
}
/** Which days work instead: free pairs, or for three free days the two days of class. */
const daysLine = (l) => { const two = l[0].length === 2, of = l.map((off) => (two ? off : [1, 2, 3, 4, 5].filter((d) => !off.includes(d)))).sort((a, b) => a[0] - b[0] || a[1] - b[1]).map((x) => x.map((d) => DAYS_LONG[d]).join(' and ')); return `${two ? 'Days that can be free together: ' : 'Two days of class work on '}${of.length > 1 ? `${of.slice(0, -1).join('; ')}; or ${of.at(-1)}` : of[0]}.`; };
/** What stands above the schedules: {lead, then: [sentences]}. tests/unit/buildtruth.test.mjs checks each against the catalog, so a new sentence needs its check there.
 *  held: the kept classes. fresh, full: the schedule opened without all of its classes, and because it makes a full term. others: these follow "Show others". beyond: openWith() loosened the wishes. */
export function leadOf(out, { D, state, c, held = [], use = false, fresh = false, full = false, own = [], others = false, beyond = false, nick = short }) {
  const k = out.length, wish = wishWords(c), names = (l) => list([...new Set(l.map(nick))]), load = withUnits(held, state.plan?.[D.next]).reduce((n, o) => n + o.u, 0), keeps = new Set(held.map(nick)).size;
  const around = keeps ? ` around ${keeps > 3 ? `the ${keeps} classes you keep` : names(held)}` : '', press = 'choose it under “Keep in every schedule”', drop = 'press its name under “Keep in every schedule”';
  if (!k) return { lead: use ? 'None of these classes fits.' : others ? 'These were all the schedules that differ clearly.' : load >= c.units[1] ? `Your classes already make ${load} units, so nothing fits beside them.` : once(`${full ? 'No other schedule' : 'Nothing'} fits${around}${wish && ` with ${wish}`}.`),
    then: [out.kept.map((x) => `${x.title} ${x.why}.`).join(' '), out.days?.length > 0 && daysLine(out.days), out.fixes.length > 0 && `${out.fixes.length > 1 ? 'Any one of these changes is' : 'This change is'} enough:`].filter(Boolean) };
  const past = beyond && 'Nothing fits all your earlier answers, so we loosened them here.';
  const has = out.filter((r) => r.crns.some((x) => isCrim(D.offering.get(`${D.next}-${x}`)))).length, mine = held.some(isCrim), crim = !mine && has > 0 && out.who.needs.some((x) => x.key === 'crim');
  const odd = ['large', 'small'].includes(c.size) ? held.filter((o) => o.gm !== 3 && sizeClass(o, D) !== c.size) : [], off = odd.filter((o) => lastSize(o, D)?.n), blank = odd.filter((o) => !off.includes(o));
  const many = k === 1 ? 'One schedule' : use ? `${k} schedules` : `${k} different schedules`, withWish = wish && ` with ${wish}`;
  const first = Math.min(...out.flatMap((r) => r.crns.filter((x) => !r.papers.includes(x)).map((x) => D.offering.get(`${D.next}-${x}`)).filter((o) => hasExam(o) && o.ex?.at >= 360 && o.ex.at < c.from).map((o) => o.ex.at))), early = c.from && first < c.from && first;
  const offExams = c.off.filter((d) => out.some((r) => r.crns.some((x) => { const o = D.offering.get(`${D.next}-${x}`); return !r.papers.includes(x) && hasExam(o) && o.ex?.s && !o.ex.e && new Date(`${o.ex.s}T12:00:00Z`).getUTCDay() === d; })));
  return { lead: use ? `${many}${withWish}, each with ${new Set(out.map((r) => r.use)).size === 1 && out[0].use ? nick(out[0].use) : 'one of the classes you asked for'}.` : once(`${many}${around}${withWish}.`),
    then: [past, fresh ? `${full ? `Your schedule already has ${withUnits(own, state.plan?.[D.next]).reduce((n, o) => n + o.u, 0)} units` : 'Nothing fits beside all of your classes'}, so ${k === 1 ? 'this is another way' : 'these are other ways'} to build it. To keep a class, ${press}.` : load >= 12 && `Your classes already make ${load} units. To build without one, ${drop}.`,
    early && `Some exams start at ${clock(early)}.`, offExams.length > 0 && `Days without class are about class only: some exams here fall on a ${offExams.map((d) => DAYS_LONG[d]).join(' or ')}.`, crim && `${has < k ? (has === 1 ? 'One has' : `${has} of them have`) : k === 1 ? 'It has' : 'Each has'} Criminal Law. You need it to graduate${out.who.ahead > 1 ? ', now or in a later term' : ''}.${besides(out, D, nick)}`,
    off.length > 0 && `${names(off)}, which you keep, ${off.length > 1 ? 'are' : 'is'} not ${c.size}.`, blank.length > 0 && `We have no class size for ${names(blank)}, which you keep.`].filter(Boolean) };
}
