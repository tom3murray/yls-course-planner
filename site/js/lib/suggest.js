// Automatic builders. Pure functions, no DOM. buildSchedules() picks sections for one posted term; suggestPlan() fills future terms.
import { DAYS_LONG, time, termLabel, chance, seasonOf } from './format.js';
import { termsOf, picksOf, isTransfer, isAway } from './store.js';
import { honorsStatus } from './honors.js';
import { isBlackLetter } from './blackletter.js';
import { examIssues, freeDays } from './schedule.js';
import { evalFor, evalForProfCourse } from './evals.js';
import { profId, likelyTeacher } from './profhist.js';
import * as reqs from './requirements.js';
import { chanceIn, unitsOf, totalUnits, sections, makeEntry, titleOf, takenMap } from './planops.js';
import { missingPre, missingPair, repeatOf, siblingOf, subjectOf } from './relations.js';
const { audit } = reqs;

// Times are minutes after midnight, `longest` is minutes from first class to last. null means no limit.
// shown: courses suggested in the last round, so that the next round rotates. prefer / avoid: professor ids. black / small: target counts for the term, null means ignore.
export const DEFAULTS = { min: 12, max: 16, off: [], early: null, late: null, longest: null, exams: null, spread: true, black: 1, small: null, exp: false, pr: false, ccc: false, noPerm: false, shown: [], prefer: [], avoid: [], fill: true };
const FLAGS = { exp: 'experiential', pr: 'professional responsibility', ccc: 'cross-cultural competency' };
const cap1 = (s) => s[0].toUpperCase() + s.slice(1);
const list = (a) => (a.length < 3 ? a.join(' and ') : a.slice(0, -1).join(', ') + ', and ' + a.at(-1));
const n = (k, one, many = one + 's') => `${k} ${k === 1 ? one : many}`;
const hours = (m) => n(+(m / 60).toFixed(1), 'hour');
const paperOption = (o) => /paper option/i.test(o.ev ?? ''); // you may write a paper, so it is not an exam you have to sit
const hasExam = (o) => !paperOption(o) && (!!o.ex || /^Exam (Required|and)/.test(o.ev ?? ''));
const ownTime = (o) => ['SS', 'RS', 'SB', 'SU'].includes(o.ex?.k); // self-scheduled: the student picks the day
const WORDS = ['No', 'One', 'Two', 'Three', 'Four', 'Five', 'Six'];
const CRIM = 'criminal-law-and-administration';
const last = (name) => name.replace(/,?\s+(Jr\.?|Sr\.?|I{2,3}|IV)$/, '').split(' ').at(-1);
export const who = (o) => (o.prof.length ? list(o.prof.map(last)) : `section ${o.sec}`);
const overlap = (a, b) => { for (const x of a.m ?? []) for (const y of b.m ?? []) if (x[0] === y[0] && x[1] < y[2] && y[1] < x[2]) return [x[0], Math.max(x[1], y[1]), Math.min(x[2], y[2])]; return null; };
const when = (c) => `${DAYS_LONG[c[0]]}, ${time(c[1])} to ${time(c[2])}`;
const sideWork = /reading group|rdggrp|directed (research|reading)|supervised|fieldwork|workshop|independent|externship/i;

// Why one section breaks the student's limits on its own. key names the constraint.
export function sectionBlocks(o, c) {
  const out = [], m = o.m ?? [], off = [...new Set(m.map((x) => x[0]).filter((d) => c.off.includes(d)))];
  if (off.length) out.push({ key: 'off', days: off, text: `meets on ${list(off.map((d) => DAYS_LONG[d]))}` });
  if (c.early != null) { const s = Math.min(...m.map((x) => x[1])); if (s < c.early) out.push({ key: 'early', text: `starts at ${time(s)}` }); }
  if (c.late != null) { const e = Math.max(...m.map((x) => x[2])); if (e > c.late) out.push({ key: 'late', text: `ends at ${time(e)}` }); }
  if (c.noPerm && (o.en === 'permission' || o.en === 'clinic')) out.push({ key: 'noPerm', text: o.en === 'clinic' ? 'needs a clinic application' : 'needs permission' });
  if (o.u > c.max) out.push({ key: 'max', text: `is ${o.u} units` });
  return out;
}
const evaluation = (o, D) => {
  const own = evalFor(o); if (own?.rating != null) return own;
  for (const p of o.prof) { const e = evalForProfCourse(profId(p, D), o.g); if (e?.rating != null) return e; }
  return null;
};

// What the student still needs for the degree and can fix with a course now: [{key, title, text}], most urgent first.
export function needsNow(state, D) {
  if (!state.profile?.start) return [];
  if (reqs.gaps) return reqs.gaps(state, D) ?? [];
  const words = { crim: 'Criminal Law and Administration', pr: 'professional responsibility', exp: 'experiential units', ccc: 'cross-cultural competency' };
  return audit(state, D).items.filter((x) => words[x.id] && x.status === 'short').map((x) => ({ key: x.id, title: x.title, text: x.text }));
}
const secondTerm = (state, term) => !isTransfer(state) && termsOf(state)[1] === term;
// What the student likes, so that a filler can say why it is there.
const PLAIN = new Set('advanced american and contemporary course for from in into law laws legal of on policy practice regulation seminar the theory to topics united states with introduction workshop clinic fieldwork research'.split(' '));
const wordsOf = (t) => new Set(t.toLowerCase().split(/[^a-z]+/).filter((w) => w.length > 3 && !PLAIN.has(w)));
function tastes(state, D, roles) {
  const by = new Map(), words = new Map(), add = (g, k) => { const x = D.group.get(g); if (!x) return; for (const o of x.off) for (const p of o.prof) { const id = profId(p, D); if (!by.has(id) || by.get(id).k < k) by.set(id, { g, k }); } for (const w of wordsOf(x.title)) if (!words.has(w)) words.set(w, g); };
  for (const [g, v] of roles) if (v !== 'need') add(g, 2); for (const [g, v] of Object.entries(state.interest ?? {})) if (v === 'must' || v === 'want' || v === 'maybe') add(g, 2);
  const follow = new Set(Object.entries(state.prefs?.profs ?? {}).filter(([, v]) => v === 'like').map(([k]) => k));
  return { by, words, follow };
}
// Why a course must never be added without the student asking for it. null means it is fine.
export function notAsFiller(o, state, D, others = []) {
  if (o.en !== 'open' && o.en !== 'limited') return 'permission';
  if (o.yl) return 'yearlong'; if (o.req.includes('nodrop')) return 'nodrop'; if (o.req.includes('first') || o.req.includes('rg') || sideWork.test(o.title) || o.pair?.length) return 'kind';
  if (missingPre(o, state, D).length) return 'pre';
  return siblingOf(o.g, others, D) ? 'repeat' : null;
}

function describe(o, role, c, state, D, x = {}) { // one candidate section (os adds a required second half), with everything the search needs precomputed
  const os = [o, ...(x.mates ?? [])], ids = o.prof.map((p) => profId(p, D)), ev = evaluation(o, D), g = D.group.get(o.g), sum = (f) => os.reduce((k, y) => k + f(y), 0);
  const pref = ids.some((y) => c.prefer.includes(y)), avoid = ids.some((y) => c.avoid.includes(y));
  let s = { must: 0, need: 46, want: 30, maybe: 8, fill: -4 }[role];
  if (ev) s += Math.max(-10, Math.min(10, (ev.rating - 3.9) * 9)) - ((ev.work ?? 3) - 3) * 1.5;
  if (pref) s += 12; if (avoid) s -= 30;
  s += { open: 2, limited: 0, permission: -8 }[o.en] ?? 0; // between equal sections, the one anybody can enter
  const again = Math.max(g?.fc?.fall ?? 0, g?.fc?.spring ?? 0), rare = again < 0.35;
  if (rare && (role === 'want' || role === 'maybe')) s += 4;
  const fixed = os.filter((y) => hasExam(y) && !ownTime(y)).length; s -= fixed * 0.5;
  return { o, os, role, s, ev, pref, avoid, rare, kept: x.kept, black: isBlackLetter(g ? { ...g, off: [o] } : { id: o.g, title: o.title, off: [o] }, state).v, small: honorsStatus(o).k === 'maybe', exam: sum((y) => (hasExam(y) ? 1 : 0)), fixed,
    flags: (os.some((y) => y.req.includes('exp')) ? 1 : 0) | (os.some((y) => y.req.includes('pr') && y.u >= 2) ? 2 : 0) | (os.some((y) => y.req.includes('ccc')) ? 4 : 0), crim: o.g === CRIM || o.req.includes('crim'),
    days: os.flatMap((y) => y.m ?? []).reduce((b, y) => b | (1 << y[0]), 0), lo: sum((y) => y.u), hi: sum((y) => y.u2 ?? y.u), graded: sum((y) => (y.gm === 1 || y.gm === 2 ? y.u : 0)) };
}
const bits = (x) => { let k = 0; while (x) { k += x & 1; x >>= 1; } return k; };
const clashing = (a, b) => { for (const x of a.os) for (const y of b.os) { const z = overlap(x, y); if (z) return z; } return null; };
const blocksOf = (x, c) => (x.kept ? [] : x.os.flatMap((o) => sectionBlocks(o, c)));

function problem(ctx) {
  const { D, term, state, must, want, keep, skip, c } = ctx, byG = new Map(); for (const o of D.byTerm.get(term) ?? []) byG.has(o.g) ? byG.get(o.g).push(o) : byG.set(o.g, [o]);
  const kept = new Map(); for (const crn of keep) { const o = D.offering.get(`${term}-${crn}`); if (o) kept.set(o.g, o); }
  const roles = new Map(); for (const g of want) roles.set(g, 'want'); for (const g of must) roles.set(g, 'must'); for (const g of kept.keys()) roles.set(g, 'must');
  for (const [g, v] of Object.entries(state.interest ?? {})) if (v === 'maybe' && !roles.has(g) && !skip.includes(g)) roles.set(g, 'maybe');
  const needs = needsNow(state, D), key = (k) => needs.some((x) => x.key === k); ctx.needs = needs;
  if (key('crim') && byG.has(CRIM) && !roles.has(CRIM) && !skip.includes(CRIM) && state.interest?.[CRIM] !== 'no') roles.set(CRIM, 'need');
  const second = secondTerm(state, term); ctx.second = second;
  // Seminar and fieldwork that go together are one candidate, with the units and hours of both.
  const mutual = (o, y) => y.pair?.includes(o.crn), inside = new Set(), groups = [];
  const cands = (o, role, kp) => {
    const alt = missingPair(o, [], D).filter((y) => mutual(o, y) || !roles.has(y.g)), chosen = alt.filter((y) => kept.get(y.g) === y), use = chosen.length ? chosen : alt;
    if (!use.length) return [describe(o, role, c, state, D, { kept: kp })];
    return use.map((y) => { if (roles.has(y.g)) inside.add(y.g); return describe(o, role, c, state, D, { kept: kp, mates: [y] }); });
  };
  const rank = { must: 0, need: 1, want: 2, maybe: 3, fill: 4 };
  for (const [g, role] of [...roles].sort((a, b) => rank[a[1]] - rank[b[1]])) {
    if (inside.has(g)) continue; const own = kept.get(g);
    const all = (own ? [own] : byG.get(g) ?? []).flatMap((o) => cands(o, role, !!own)), ok = all.filter((x) => !blocksOf(x, c).length);
    if (ok.some((x) => x.o.en === 'open')) for (const x of ok) if (x.o.en === 'permission') x.s -= 18; // a free choice of courses must not push the student into a section that needs permission
    groups.push({ g, role, kept: !!own, all, ok, title: D.group.get(g)?.title ?? g });
  }
  if (c.fill) {
    const taken = takenMap(state, D), others = new Set([...taken.keys(), ...roles.keys(), ...skip, ...Object.entries(state.plan ?? {}).filter(([t]) => t !== term).flatMap(([, l]) => (l ?? []).map((e) => e.g).filter(Boolean))]);
    const like = tastes(state, D, roles), pool = [], late = termsOf(state).filter((t) => t >= term).length <= 3, shown = new Set(c.shown);
    const want2 = (key('pr') ? 2 : 0) | (key('exp') ? 1 : 0) | (key('ccc') ? 4 : 0);
    for (const [g, os] of byG) {
      if (roles.has(g) || state.interest?.[g] === 'no') continue;
      const all = os.filter((o) => o.m?.length && o.u >= 2 && !notAsFiller(o, state, D, others)).map((o) => describe(o, 'fill', c, state, D)), ok = all.filter((x) => !x.avoid && !blocksOf(x, c).length); if (!ok.length) continue;
      const x0 = ok[0], prof = x0.o.prof.map((p) => profId(p, D)), near = prof.map((p) => like.by.get(p)).find(Boolean), fan = ok.some((x) => x.o.prof.some((p) => like.follow.has(profId(p, D)))), word = [...wordsOf(x0.o.title)].map((w) => like.words.get(w)).find(Boolean), title = (id) => D.group.get(id)?.title ?? id;
      const hit = x0.flags & want2, seasons = new Set(D.group.get(g).off.map((o) => o.t)).size; let extra = Math.min(seasons, 6) * 0.4, why;
      if (hit) { extra += late ? 14 : 7; const k = hit & 2 ? 'pr' : hit & 4 ? 'ccc' : 'exp'; why = k === 'exp' ? 'Counts toward the experiential units you still need' : `Meets the ${FLAGS[k]} requirement you still need`; }
      if (fan) { extra += 9; why ??= `You follow ${who(ok.find((x) => x.o.prof.some((p) => like.follow.has(profId(p, D)))).o)}`; }
      if (word) { extra += 6; why ??= `Close in subject to ${title(word)}, which you marked`; }
      if (near) { extra += 4; why ??= `${who(x0.o)} has also taught ${title(near.g)}, which you chose`; }
      if (x0.ev?.rating >= 4.2) why ??= `Rated ${x0.ev.rating.toFixed(1)} in the evaluations you loaded`;
      why ??= x0.small ? 'A small class, usually with no Honors cap' : x0.black ? 'A black-letter course (estimate) that anyone can enter' : seasons > 3 ? 'A regular course that is offered most years' : x0.o.en === 'open' ? 'Open to everyone, and it fits around the rest' : 'Fits around the rest';
      if (shown.has(g)) extra -= 14;
      for (const x of all) { x.s += extra; x.why = why; }
      pool.push({ g, role: 'fill', all, ok, title: x0.o.title, q: Math.max(...ok.map((x) => x.s)) });
    }
    pool.sort((a, b) => b.q - a.q || a.g.localeCompare(b.g));
    const picked = new Set(), take = (k, f) => { for (const x of pool.filter(f).slice(0, k)) picked.add(x); };
    take(7, () => true); take(5, (x) => !x.ok[0].black);
    if (c.black) take(6, (x) => x.ok[0].black);
    if (c.small || c.black != null) take(c.small ? 8 : 3, (x) => x.ok[0].small && !x.ok[0].black);
    ['exp', 'pr', 'ccc'].forEach((k, i) => c[k] && take(6, (x) => x.ok.some((y) => y.flags & (1 << i))));
    groups.push(...pool.filter((x) => picked.has(x)));
  }
  return groups.sort((a, b) => rank[a.role] - rank[b.role]);
}

// Beam search over courses. States are kept in separate buckets by units so that light and full schedules both survive.
function search(groups, c, width, ctx) {
  const cand = []; for (const g of groups) { g.idx = g.ok.map((x) => cand.push(x) - 1); }
  for (const x of cand) x.subj = subjectOf(x.o.g, ctx.D);
  const N = cand.length, clash = new Uint8Array(N * N), pile = new Float32Array(N * N);
  for (let i = 0; i < N; i++) for (let j = 0; j < i; j++) {
    const A = cand[i], B = cand[j], a = A.o, b = B.o; if (clashing(A, B) || (A.role === 'fill' && B.role === 'fill' && A.subj === B.subj)) { clash[i * N + j] = clash[j * N + i] = 1; continue; }
    if (a.ex && b.ex) for (const x of examIssues([a, b])) pile[i * N + j] = pile[j * N + i] = (x.k === 'overlap' ? 14 : c.spread ? (x.k === 'sameday' ? 9 : 4) : 0) * (paperOption(a) || paperOption(b) ? 0.4 : 1);
  }
  const need = (c.exp ? 1 : 0) | (c.pr ? 2 : 0) | (c.ccc ? 4 : 0);
  const long = (sel, k) => { const lo = {}, hi = {}; for (const i of [...sel, k]) for (const [d, a, b] of cand[i].os.flatMap((o) => o.m ?? [])) { lo[d] = Math.min(lo[d] ?? a, a); hi[d] = Math.max(hi[d] ?? b, b); if (hi[d] - lo[d] > c.longest) return true; } return false; };
  const finish = (s) => {
    let v = s.s - bits(s.days) * 1.2 - Math.abs(s.lo - 14) * 0.6 - (ctx.second ? Math.max(0, 9 - s.gr) * 3 : 0) + bits(s.flags & need) * 6;
    if (c.black != null) v += c.black ? Math.min(s.nb, c.black) * 10 - Math.max(0, s.nb - c.black) * 10 : -s.nb * 10;
    if (c.small) v += Math.min(s.ns, c.small) * 10;
    s.v = v; return s;
  };
  let beam = [finish({ sel: [], lo: 0, hi: 0, s: 0, nb: 0, ns: 0, ex: 0, flags: 0, days: 0, gr: 0 })]; const done = [], musts = groups.filter((g) => g.role === 'must').length;
  const complete = (s) => { if (s.sel.length >= Math.max(1, musts) && s.lo >= c.min && (s.flags & need) === need) done.push(s); };
  groups.forEach((g, at) => {
    const next = g.role === 'must' ? [] : beam.slice();
    for (const s of beam) for (const k of g.idx) {
      const x = cand[k]; if (s.lo + x.lo > c.max) continue;
      if (c.exams != null && s.ex + x.exam > c.exams) continue;
      let bad = false, p = 0; for (const i of s.sel) { if (clash[k * N + i]) { bad = true; break; } p += pile[k * N + i]; }
      if (bad || (c.longest && long(s.sel, k))) continue;
      const t = finish({ sel: [...s.sel, k], lo: s.lo + x.lo, hi: s.hi + x.hi, gr: s.gr + x.graded, s: s.s + x.s - p, nb: s.nb + x.black, ns: s.ns + x.small, ex: s.ex + x.exam, flags: s.flags | x.flags, days: s.days | x.days });
      next.push(t); if (at >= musts - 1) complete(t);
    }
    next.sort((a, b) => b.v - a.v); const seen = new Int32Array(64);
    beam = next.filter((s) => seen[Math.min(63, Math.floor(s.lo))]++ < width);
  });
  return { cand, done: done.sort((a, b) => b.v - a.v), beam };
}

const same = (a, b) => { // 0 to 1: how alike two schedules look to a student
  const B = new Map(b.map((x) => [x.o.g, x.o.id])); let k = 0;
  for (const x of a) if (B.has(x.o.g)) k += B.get(x.o.g) === x.o.id ? 1 : 0.6;
  return k / (a.length + b.length - Math.min(k, a.length, b.length));
};
function pickDistinct(done, cand, max = 6) { // the best schedule first, then ones that differ from it, with different added courses
  const pool = done.slice(0, 500).map((s) => ({ s, l: s.sel.map((i) => cand[i]) })), out = [], used = new Map();
  while (out.length < max && pool.length) {
    let best = -1, bv = -Infinity;
    pool.forEach((x, i) => { const sim = out.reduce((m, y) => Math.max(m, same(x.l, y.l)), 0), v = x.s.v - 45 * sim * sim - x.l.reduce((k, y) => k + (y.role === 'fill' ? 7 * (used.get(y.o.g) ?? 0) : 0), 0); if (sim < 0.8 && v > bv) { bv = v; best = i; } });
    if (best < 0) break; const [x] = pool.splice(best, 1);
    if (out.length >= 3 && x.s.v < out[0].s.v - 45) continue;
    out.push(x); for (const y of x.l) if (y.role === 'fill') used.set(y.o.g, (used.get(y.o.g) ?? 0) + 1);
  }
  return out;
}

const rating = (x) => x.ev.rating.toFixed(1);
// Why this section and not the others offered the same term.
function explainSection(x, group, l, c) {
  if (x.kept || !group) return null; const others = group.all.filter((y) => y.o.id !== x.o.id); if (!others.length) return null;
  const rest = l.filter((y) => y !== x), bits_ = [], also = [];
  for (const y of others.slice(0, 3)) {
    const b = blocksOf(y, c), hit = rest.find((z) => clashing(z, y)), name = who(y.o) === who(x.o) ? `the ${y.o.sec} section` : who(y.o);
    if (b.length) bits_.push(`${name}'s section ${b[0].text}`);
    else if (hit) bits_.push(`${name}'s section overlaps ${hit.o.title}`);
    else if (x.pref && !y.pref) bits_.push(`you prefer ${who(x.o)}`);
    else if (y.avoid && !x.avoid) bits_.push(`you asked to avoid ${name}`);
    else if (x.o.en === 'open' && y.o.en === 'permission') bits_.push(`${name}'s section needs permission and this one is open to everyone`);
    else if (x.ev && y.ev && x.ev.rating - y.ev.rating >= 0.1) bits_.push(`${who(x.o)} is rated ${rating(x)} and ${name} ${rating(y)} in the evaluations you loaded`);
    else if (examIssues([...y.os, ...rest.flatMap((z) => z.os)]).length > examIssues(l.flatMap((z) => z.os)).length) bits_.push(`${name}'s exam falls close to another one`);
    else if (x.ev && y.ev && y.ev.rating - x.ev.rating >= 0.1) bits_.push(`${name} is rated higher (${rating(y)} against ${rating(x)}) and also fits, so compare the two`);
    else also.push(name);
  }
  if (also.length) bits_.push(also.length === 1 ? `${also[0]}'s section also fits, so choose by professor and time` : `the sections ${list(also.map((x) => 'with ' + x))} also fit, so choose by professor and time`);
  return `${x.o.title} with ${who(x.o)}: ${[...new Set(bits_)].join('; ')}.`;
}

function report({ s, l }, groups, ctx) {
  const { c, D, state, term } = ctx, os = l.flatMap((x) => x.os), reasons = [], tradeoffs = [], role = (r) => l.filter((x) => x.role === r), all = (r) => groups.filter((g) => g.role === r && !g.kept), kept = l.filter((x) => x.kept), titles = (x) => list(x.map((y) => y.o.title));
  if (kept.length) reasons.push(`Keeps ${kept.length === 1 ? titles(kept) : `the ${kept.length} courses already in your schedule`}.`);
  const need = role('need'); if (need.length) reasons.push(`${titles(need)} is required for the degree${ctx.second ? ', and most students take it in the second term' : ''}.`);
  const got = [all('must').length && `${['', 'your must-have', 'both must-haves'][all('must').length] ?? `all ${all('must').length} must-haves`}`, all('want').length && (all('want').length === 1 ? (role('want').length ? 'the course you want' : '') : `${role('want').length} of the ${all('want').length} courses you want`)].filter(Boolean);
  if (got.length) reasons.push(`Includes ${list(got)}.`);
  for (const x of l) if (x.os.length > 1) reasons.push(`${list(x.os.map((o) => o.title))} go together, so both are included.`);
  for (const x of l) { const t = explainSection(x, groups.find((g) => g.g === x.o.g), l, c); if (t) reasons.push(t); }
  const free = freeDays(os); if (free.length) reasons.push(`No class on ${list(free.map((d) => DAYS_LONG[d])).replace(' and ', ' or ')}.`);
  const later = []; if (c.black != null) (s.nb === c.black ? reasons : later).push(s.nb ? `${n(s.nb, 'black-letter course')} (our estimate): ${titles(l.filter((x) => x.black))}.${s.nb === c.black ? '' : ` You aimed for ${c.black}. Two a year is common advice.`}` : c.black ? `No black-letter course. You aimed for ${c.black}. Two a year is common advice.` : 'No black-letter courses, as you asked.');
  if (c.small || s.ns) (c.small && s.ns < c.small ? later : reasons).push(`${n(s.ns, 'small course')} usually without an Honors cap${s.ns ? ': ' + titles(l.filter((x) => x.small)) : ''}.${c.small && s.ns < c.small ? ` You aimed for ${c.small}.` : ' Confirm on YLS:Courses.'}`);
  ['exp', 'pr', 'ccc'].forEach((k, i) => { if (c[k]) reasons.push(`${cap1(FLAGS[k])}: ${titles(l.filter((x) => x.flags & (1 << i)))}.`); });
  if (c.exp && c.pr && l.filter((x) => x.flags & 3).length === 1) tradeoffs.push('One course carries both the experiential and the professional responsibility label, but it can count for only one of them.');
  for (const x of l) if (x.rare && x.role !== 'fill') reasons.push(`${x.o.title} may not come back soon (our estimate), so this could be the term for it.`);
  if (s.ex && s.ex > l.reduce((k, x) => k + x.fixed, 0)) reasons.push(`${n(s.ex - l.reduce((k, x) => k + x.fixed, 0), 'exam')} can be taken on a day you choose.`);
  for (const o of os) if (paperOption(o)) reasons.push(`${o.title} lets you write a paper instead of the exam, so we did not count it as an exam.`);

  tradeoffs.push(...ctx.freed);
  // What the student should know first: a degree need left out, then problems with courses they chose.
  if (ctx.needs.some((x) => x.key === 'crim') && !l.some((x) => x.crim)) {
    const g = groups.find((y) => y.g === CRIM), why = ctx.skip.includes(CRIM) || state.interest?.[CRIM] === 'no' ? 'because you left it out' : !g?.all.length ? 'because it is not offered this term' : !g.ok.length ? `because it ${blocksOf(g.all[0], c)[0].text}` : g.ok.every((x) => l.some((y) => clashing(x, y))) ? `because it meets at the same time as ${l.find((y) => clashing(g.ok[0], y)).o.title}` : 'because it does not fit with the rest';
    tradeoffs.push(`Leaves out Criminal Law and Administration, ${why}. You need it to graduate${ctx.second ? ', and most students take it in the second term' : ''}.`);
  }
  if (ctx.second && s.gr < 9) tradeoffs.push(`Only ${n(s.gr, 'unit')} here can be graded, and your second term needs at least 9.`);
  for (const x of l) for (const o of x.os) {
    if (x.role !== 'fill') {
      const pre = missingPre(o, state, D), again = repeatOf(o, state, D);
      if (pre.length) tradeoffs.push(`${o.title} asks for ${D.group.get(o.g).preAny ? pre.map((g) => g.title).join(' or ') : list(pre.map((g) => g.title))} first, and that is not in an earlier term of your plan.`);
      if (again) tradeoffs.push(`You already have ${o.title} in ${termLabel(again)}.`);
      if (o.yl) tradeoffs.push(`${o.title} runs all year, so check that you can join it in ${termLabel(term)}.`);
    }
    if (x.avoid && o === x.o) tradeoffs.push(`${o.title} is with ${who(o)}, whom you asked to avoid. ${x.kept ? 'It is already in your schedule.' : 'No other section fits.'}`);
    if (o.en === 'permission') tradeoffs.push(`${o.title} is listed as needing permission. Check how to get in, and keep a backup.`);
  }
  for (const x of l) if (x.o.en === 'clinic') tradeoffs.push(`${x.o.title} fills by application, so keep a backup.${x.o.req.includes('nodrop') ? ' You cannot drop it once you enroll.' : ''}`); else if (x.role !== 'fill' && x.o.req.includes('nodrop')) tradeoffs.push(`${x.o.title} cannot be dropped once you enroll.`);
  for (const g of all('want')) if (!l.some((x) => x.os.some((o) => o.g === g.g))) tradeoffs.push(whyOut(g, l, s, c));
  for (const e of examIssues(os)) tradeoffs.push(e.text + (paperOption(e.a) || paperOption(e.b) ? ` ${(paperOption(e.a) ? e.a : e.b).title} lets you write a paper instead.` : ''));
  tradeoffs.push(...later);
  const why = {}; for (const x of l) for (const o of x.os) why[o.crn] = x.kept ? 'Already in your schedule' : { must: 'You marked it Must', want: 'You marked it Want', maybe: 'You marked it Maybe', need: 'Required for the degree', fill: x.why }[x.role] ?? '';
  return { crns: os.map((o) => o.crn), score: +s.v.toFixed(1), reasons, tradeoffs, why, added: role('fill').map((x) => x.o.g), units: { lo: s.lo, hi: s.hi }, exams: s.ex, days: bits(s.days), black: s.nb, small: s.ns, wants: role('want').length, free };
}
function whyOut(g, l, s, c) {
  const t = g.title;
  if (!g.all.length) return `${t} is not offered this term.`;
  if (!g.ok.length) { const b = blocksOf(g.all[0], c)[0]; return `Leaves out ${t}, which ${b.text}.`; }
  const free = g.ok.filter((x) => !l.some((y) => clashing(x, y)));
  if (!free.length) { const y = l.find((z) => clashing(g.ok[0], z)); return `Leaves out ${t}, which meets at the same time as ${y.o.title}.`; }
  if (free.every((x) => s.lo + x.lo > c.max)) return `Leaves out ${t}, which would bring you to ${s.lo + free[0].lo} units.`;
  if (c.exams != null && free.every((x) => s.ex + x.exam > c.exams)) return `Leaves out ${t}, which would go over your limit of ${n(c.exams, 'exam')}.`;
  return `Leaves out ${t}, to give you a different mix.`;
}
function headline(rs, D, term) { // one true line for each option, such as "Two exams, no Friday class, 14 units"
  const line = (r) => { const d = r.free.includes(5) ? 5 : r.free.includes(1) ? 1 : r.free[0]; return [`${WORDS[r.exams] ?? r.exams} ${r.exams === 1 ? 'exam' : 'exams'}`, r.free.length > 1 ? `class on ${n(r.days, 'day')}` : d ? `no ${DAYS_LONG[d]} class` : 'class every day', r.units.lo === r.units.hi ? n(r.units.lo, 'unit') : `${r.units.lo}–${r.units.hi} units`].join(', '); };
  for (const r of rs) r.label = line(r);
  for (const r of rs) { // same line twice: add a course that only this one has
    const twins = rs.filter((x) => line(x) === line(r)); if (twins.length < 2) continue;
    const own = r.crns.filter((c) => twins.every((x) => x === r || !x.crns.includes(c))).map((c) => D.offering.get(`${term}-${c}`).title.split(': ')[0]).sort((a, b) => a.length - b.length)[0]; if (own) r.label += `, with ${own}`;
  }
}

// Exactly what stands in the way, with a one-step fix where there is one.
function diagnose(ctx, groups) {
  const { c, D, term } = ctx, out = [], musts = groups.filter((g) => g.role === 'must'), L = termLabel(term);
  const demote = (g) => (g.kept ? { label: `Do not keep ${g.title}`, drop: g.g } : { label: `Treat ${g.title} as a want`, demote: g.g }), relax = { off: 'Allow classes on those days', early: 'Remove the earliest start', late: 'Remove the latest end', noPerm: 'Allow permission and clinic courses', max: 'Raise the unit limit to 16' };
  const undo = (b) => (b.key === 'off' ? { label: `Allow classes on ${list(b.days.map((d) => DAYS_LONG[d]))}`, patch: { off: c.off.filter((d) => !b.days.includes(d)) } } : b.key === 'max' ? (c.max < 16 ? { label: relax.max, patch: { max: 16 } } : null) : { label: relax[b.key], patch: { [b.key]: b.key === 'noPerm' ? false : null } });
  for (const g of musts) {
    if (!g.all.length) { out.push({ text: `${g.title} is not offered in ${L}.`, fix: { label: `Leave out ${g.title}`, drop: g.g } }); continue; }
    if (g.ok.length) continue;
    const b = g.all.map((x) => blocksOf(x, c)[0]);
    out.push({ text: g.all.length === 1 ? `${g.title} ${b[0].text}, which your limits rule out.` : `No section of ${g.title} fits your limits: ${list(g.all.map((x, i) => `${who(x.o)}'s ${b[i].text}`))}.`, fix: undo(b[0]) });
  }
  const live = musts.filter((g) => g.ok.length);
  live.forEach((a, i) => live.slice(i + 1).forEach((b) => {
    let hit = null; for (const x of a.ok) for (const y of b.ok) { const z = clashing(x, y); if (!z) return; hit ??= z; }
    const cut = a.all.length > a.ok.length || b.all.length > b.ok.length;
    out.push({ text: `${a.title} and ${b.title} meet at the same time (${when(hit)}).${a.ok.length + b.ok.length > 2 ? ' Every pairing of their sections clashes.' : ''}${cut ? ' Another section exists, but your limits rule it out.' : ''}`, fix: demote(b) });
  }));
  const least = live.reduce((k, g) => k + Math.min(...g.ok.map((x) => x.lo)), 0);
  if (least > c.max) out.push({ text: `Your must-haves add up to at least ${least} units, over your limit of ${c.max}.`, fix: c.max < 16 && least <= 16 ? { label: 'Raise the unit limit to 16', patch: { max: 16 } } : live.length ? demote(live.at(-1)) : null });
  const ex = live.reduce((k, g) => k + Math.min(...g.ok.map((x) => x.exam)), 0);
  if (c.exams != null && ex > c.exams) out.push({ text: `Your must-haves have ${n(ex, 'exam')}, over your limit of ${c.exams}.`, fix: { label: `Allow ${n(ex, 'exam')}`, patch: { exams: ex } } });
  if (c.min > c.max) out.push({ text: `The fewest units (${c.min}) is higher than the most (${c.max}).`, fix: { label: 'Use 12 to 16 units', patch: { min: 12, max: 16 } } });
  if (out.length) return out;
  // Nothing obvious: lift one limit at a time and report each that would be enough.
  const works = (patch, must = ctx.must, want = ctx.want) => { const c2 = { ...c, ...patch }; const x = { ...ctx, must, want, c: c2 }; return search(problem(x), c2, 6, x).done.length > 0; };
  const tries = [
    c.longest && ['longest', null, `No schedule keeps every day within ${hours(c.longest)}.`, 'Remove the longest-day limit'],
    c.exams != null && ['exams', null, `No schedule stays within ${n(c.exams, 'exam')}.`, 'Remove the exam limit'],
    ...['exp', 'pr', 'ccc'].map((k) => c[k] && [k, false, `No ${FLAGS[k]} course fits with the rest.${k === 'pr' ? '' : ' Clinics are not added for you, so mark one you want.'}`, `Stop requiring ${FLAGS[k]}`]),
    c.off.length && ['off', [], `No schedule keeps ${list(c.off.map((d) => DAYS_LONG[d]))} free.`, 'Allow classes on any day'],
    c.early != null && ['early', null, `Too few courses start at ${time(c.early)} or later.`, 'Remove the earliest start'], c.late != null && ['late', null, `Too few courses end by ${time(c.late)}.`, 'Remove the latest end'],
    c.noPerm && ['noPerm', false, 'Skipping permission and clinic courses leaves too few.', 'Allow permission and clinic courses'],
    !c.fill && ['fill', true, `The courses you marked do not reach ${c.min} units together.`, 'Suggest courses to fill the gap'],
  ].filter(Boolean);
  for (const [k, v, text, label] of tries) if (works({ [k]: v })) out.push({ text, fix: { label, patch: { [k]: v } } });
  if (!out.length) for (const g of musts) if (musts.length > 1 && works({}, ctx.must.filter((x) => x !== g.g), [...ctx.want, g.g])) out.push({ text: `Your must-haves do not all fit together. They fit if ${g.title} is not required.`, fix: demote(g) });
  if (!out.length) out.push(!groups.length ? { text: `There is nothing to build from yet. Add a course you want in ${L}${c.fill ? '' : ', or let us suggest courses'}.` } : { text: `No combination reaches ${c.min} units within all of your limits. Loosen two or more of them.`, fix: { label: 'Clear every limit', patch: { ...DEFAULTS, black: c.black, prefer: c.prefer, avoid: c.avoid, shown: [] } } });
  return out;
}

/** Best distinct, clash-free schedules for a posted term. When there are none, the array is empty and `.blocked` says why: [{text, fix?: {label, patch?|drop?|demote?}}]. */
export function buildSchedules({ D, term = D.next, state = {}, must, want, keep = [], skip = [], constraints = {} }) { // keep: crns that stay. skip: courses the student left out.
  const interest = Object.entries(state.interest ?? {}), offered = new Set((D.byTerm.get(term) ?? []).map((o) => o.g)), chosen = (v) => interest.filter(([g, x]) => x === v && offered.has(g) && !skip.includes(g)).map(([g]) => g);
  must = [...new Set(must ?? chosen('must'))]; want = [...new Set(want ?? chosen('want'))].filter((g) => !must.includes(g));
  const c = { ...DEFAULTS, ...constraints }, prof = (v) => Object.entries(state.prefs?.profs ?? {}).filter(([, x]) => x === v).map(([k]) => k);
  c.prefer = [...c.prefer, ...prof('like').filter((x) => !c.avoid.includes(x))]; c.avoid = [...c.avoid, ...prof('avoid').filter((x) => !c.prefer.includes(x))];
  // Two courses in the current schedule that meet at the same time cannot both stay. The one the student wants less gives way.
  const like = { must: 4, want: 3, maybe: 2, no: 0 }, love = (o) => like[state.interest?.[o.g]] ?? 1, held = [], freed = [];
  for (const o of keep.map((x) => D.offering.get(`${term}-${x}`)).filter(Boolean).sort((a, b) => love(b) - love(a))) { const hit = held.find((x) => overlap(x, o)); hit ? freed.push(`Leaves out ${o.title}, because it clashes with ${hit.title} in your current schedule.`) : held.push(o); }
  keep = held.map((o) => o.crn);
  const ctx = { D, term, state, must, want, keep, skip, c, freed }, groups = problem(ctx), { cand, done } = search(groups, c, 36, ctx), out = pickDistinct(done, cand).map((x) => report(x, groups, ctx));
  headline(out.slice(0, 3), D, term); headline(out.slice(3), D, term); out.needs = ctx.needs; out.blocked = out.length ? [] : diagnose(ctx, groups); return out;
}

// ---------------------------------------------------------------- the whole-school plan
export const PLAN_DEFAULTS = { min: 12, max: 16, black: 2, fill: true, touchNext: false }; // touchNext: also change a next term that is already full enough
const yearOf = (t) => (seasonOf(t) === 'fall' ? +t.slice(0, 4) : +t.slice(0, 4) - 1);
const WEAK = 0.25;

/** Fills open terms (never past ones, never touching entries already there). plan holds only the ADDITIONS.
 *  reasons: [{t, g, title, text, est}], est = the term is not posted yet, so the placement is our estimate. */
export function suggestPlan({ D, state, options = {} }) {
  const aim = state.prefs?.plan?.blYear, opt = { ...PLAN_DEFAULTS, ...(aim !== undefined ? { black: aim || null } : {}), ...options }, out = { plan: {}, reasons: [], unplaced: [], left: [], notes: [], problem: null };
  const span = termsOf(state).filter((t) => !isAway(state, t)), first = isTransfer(state) ? null : state.profile?.start;
  if (!first && !span.length) { out.problem = 'Tell us when you started so that we know which terms to fill.'; return out; }
  let open = span.filter((t) => t >= D.next && t !== first);
  if (span.includes(first) && first >= D.next) out.notes.push(`${termLabel(first)} is left alone because the school assigns your first-term courses.`);
  const blank = span.filter((t) => t < D.next && t !== first && !(state.plan?.[t]?.length) && !picksOf(t, undefined, state).length && !(state.profile?.credit?.units));
  if (blank.length) out.notes.push(`You have not entered your courses for ${list(blank.map(termLabel))}. Add them to your plan first, or this will suggest requirements you may have met.`);
  if (!open.length) { out.problem = 'There are no open terms left in your plan. Check your graduation term.'; return out; }
  const sim = { ...state, plan: structuredClone(state.plan ?? {}) }, at = (t) => (sim.plan[t] ??= []), title = (g) => D.group.get(g)?.title ?? g;
  const push = (t, e, text) => { at(t).push(e); (out.plan[t] ??= []).push(e); const est = !D.term.has(t); out.reasons.push({ t, g: e.g, title: titleOf(e, D), text, est }); };
  // A schedule already chosen for the next term is the student's own choice. When it is full enough it stays exactly as it is.
  if (open.includes(D.next)) {
    const own = at(D.next).length ? [] : picksOf(D.next, undefined, state).map((crn) => D.offering.get(`${D.next}-${crn}`)).filter(Boolean), have = totalUnits([...at(D.next), ...own.map((o) => ({ g: o.g, crn: o.crn }))], D.next, D);
    if (have >= opt.min && !opt.touchNext) {
      at(D.next).push(...own.map((o) => ({ g: o.g, crn: o.crn }))); open = open.filter((t) => t !== D.next); out.kept = D.next; out.notes.push(`${termLabel(D.next)} stays as it is, because it already has ${n(have, 'unit')}.`);
      if (!open.length) { out.problem = `${termLabel(D.next)} is your last open term, and it already has ${n(have, 'unit')}. There is nothing to add.`; return out; }
    } else for (const o of own) push(D.next, { g: o.g, crn: o.crn }, 'Already in your schedule for this term.');
  }
  const taken = [...takenMap(state, D).keys()], everything = () => [...taken, ...Object.values(sim.plan).flat().map((e) => e?.g).filter(Boolean)], reqIn = new Map(), title2 = (l) => list(l.map((g) => g.title));
  const has = (g) => taken.includes(g) || Object.values(sim.plan).some((l) => l?.some((e) => e.g === g)), units = (t) => totalUnits(at(t), t, D), bl = (g) => D.group.has(g) && isBlackLetter(D.group.get(g), state).v;
  const inTerm = (t) => at(t).filter((e) => bl(e.g)).length, inYear = (t) => Object.keys(sim.plan).filter((x) => x !== first && yearOf(x) === yearOf(t)).reduce((k, x) => k + inTerm(x), 0);
  const p = (g, t) => Math.min(chanceIn(g, t, D), D.term.has(t) ? 1 : 0.9), rarity = (g) => open.reduce((k, t) => k + p(g, t), 0);
  const fits = (g, t) => { // a listed term must have a section that does not clash with the rest
    if (!D.term.has(t)) return makeEntry(g, t, D);
    const here = at(t).map((e) => e.g && ((e.crn && D.offering.get(`${t}-${e.crn}`)) || sections(e.g, t, D)[0])).filter(Boolean);
    const ok = sections(g, t, D).filter((o) => !here.some((x) => overlap(o, x))).sort((a, b) => (evaluation(b, D)?.rating ?? 0) - (evaluation(a, D)?.rating ?? 0) || (a.en === 'permission') - (b.en === 'permission'));
    return ok.length ? { g, crn: ok[0].crn } : null;
  };
  // The other half of a clinic, placed in the same term. A plan needs one of the alternatives.
  const mateOf = (g, t) => { const o = sections(g, t, D)[0] ?? D.group.get(g)?.off.at(-1); if (!o?.pair?.length) return null; const alt = missingPair(o, at(t).map((e) => e.crn).filter(Boolean), D); return !alt.length || alt.some((x) => at(t).some((e) => e.g === x.g)) || has(alt[0].g) ? null : alt[0].g; };
  function place(g, why, { by = null, cap = opt.max, only = open, floor = WEAK, tag, req = false, deep = 0 } = {}) {
    if (has(g)) return true; let best = null, clash = false, full = false, needs = null;
    const early = (t) => missingPre({ g, t }, sim, D);
    if (deep < 2 && only.every((t) => early(t).length)) for (const x of (D.group.get(g).preAny ? early(only.at(-1)).slice(0, 1) : early(only.at(-1)))) if (state.interest?.[x.id] !== 'no') place(x.id, `${title(g)} asks for it first.`, { cap, deep: deep + 1 });
    only.forEach((t) => {
      const q = p(g, t), i = open.indexOf(t); if (q < floor) return;
      const miss = early(t); if (miss.length) { needs = miss; return; }
      const m = mateOf(g, t), u = unitsOf({ g }, t, D).v + (m ? unitsOf({ g: m }, t, D).v : 0); if (units(t) + u > cap) { full = true; return; }
      const e = fits(g, t); if (!e) { clash = true; return; }
      const v = q - i * (rarity(g) < 1 ? 0.06 : 0.02) - Math.max(0, units(t) + u - 14) * 0.05 - units(t) * 0.012 - (bl(g) ? (opt.black != null && inYear(t) >= opt.black ? 0.35 : 0) + inTerm(t) * 0.12 : 0) - (by && t > by ? 0.5 : 0) - (req ? (reqIn.get(t) ?? 0) * 0.5 : 0); // requirements spread out instead of stacking up in one term
      if (!best || v > best.v) best = { t, v, e, q, m };
    });
    if (!best) { out.lastWhy = needs ? `it needs ${D.group.get(g).preAny ? needs.map((x) => x.title).join(' or ') : title2(needs)} in an earlier term, and that does not fit` : clash ? 'it clashes with other courses in the only term where it is likely' : full ? 'the terms when it is likely are already full' : 'we do not expect it to be offered in the terms you have left'; return false; }
    const listed = D.term.has(best.t), likely = !listed && likelyTeacher(D.group.get(g), seasonOf(best.t), D);
    const odds = listed ? `It is listed for ${termLabel(best.t)}.` : `${chance(best.q)} to be offered that term${likely ? `, likely with ${likely.name}` : ''} (our estimate).`;
    const rare = open.length > 1 && Math.max(D.group.get(g).fc?.fall ?? 0, D.group.get(g).fc?.spring ?? 0) < 0.35 ? ' It is not offered often, so it goes in early.' : '';
    if (req) reqIn.set(best.t, (reqIn.get(best.t) ?? 0) + 1);
    const o = D.group.get(g).off.at(-1), more = o.yl ? ' It runs all year, so keep room for it in both terms.' : '';
    push(best.t, tag ? { ...best.e, tag } : best.e, `${why} ${odds}${rare}${more}`);
    if (best.m) push(best.t, { ...(fits(best.m, best.t) ?? { g: best.m }), ...(tag ? { tag } : {}) }, `Goes together with ${title(g)}, so both are here.`); return true;
  }
  const marked = (v) => Object.entries(state.interest ?? {}).filter(([g, x]) => x === v && D.group.has(g) && !has(g)).map(([g]) => g).sort((a, b) => rarity(a) - rarity(b));
  const item = (id) => audit(sim, D).items.find((x) => x.id === id), short = (id) => item(id)?.status === 'short';

  for (const g of marked('must')) if (has(g)) continue; else if (!place(g, 'You marked it Must.')) out.unplaced.push({ g, title: title(g), text: `Not placed, because ${out.lastWhy}.` });

  // Requirements, using courses the student already likes whenever one fits.
  const like = { must: 3, want: 2, maybe: 1 };
  const pool = (f) => D.groups.filter((g) => { const o = g.off.at(-1), mine = like[state.interest?.[g.id]]; return f(o, g) && (mine || !notAsFiller({ ...o, t: open.at(-1) }, sim, D, everything())) && state.interest?.[g.id] !== 'no' && !has(g.id) && !o.req.includes('first') && ((o.en !== 'permission' && o.en !== 'clinic' && !sideWork.test(g.title)) || like[state.interest?.[g.id]]); })
    .map((g) => ({ g, s: (like[state.interest?.[g.id]] ?? 0) + Math.min(1, Math.max(...open.map((t) => p(g.id, t)))) * 2 + Math.min(g.off.length, 8) * 0.05 + (follows(g) ? 0.8 : 0) })).sort((a, b) => b.s - a.s);
  const follows = (g) => g.off.some((o) => o.prof.some((x) => state.prefs?.profs?.[profId(x, D)] === 'like'));
  const need = (f, why, o) => { for (const { g } of pool(f).slice(0, 25)) if (place(g.id, why, { floor: 0.45, req: true, ...o })) return true; return false; };
  const early = open[Math.min(1, open.length - 1)], mid = open[Math.max(0, open.length - 2)], room = opt.max - 1;
  if (short('crim') && state.interest?.[CRIM] !== 'no' && D.group.has(CRIM)) {
    const second = !isTransfer(state) && span[1] === open[0]; // most students take it in the second term
    if (!(second && place(CRIM, 'Required for the degree, and most students take it in the second term.', { only: [open[0]], req: true }))) {
      const ok = place(CRIM, 'Required for the degree, and useful early.', { by: early, cap: room, req: true });
      if (second && ok) out.notes.push(`Criminal Law and Administration did not fit in ${termLabel(open[0])}, so it comes later.`);
    }
    if (out.kept && out.kept === span[1]) out.notes.push(`Your ${termLabel(out.kept)} schedule does not include Criminal Law and Administration, which most students take in the second term. You need it to graduate.`);
  }
  if (short('pr')) need((o) => o.req.includes('pr') && o.u >= 2, 'Meets the professional responsibility requirement.', { by: mid, cap: room, tag: 'pr' });
  for (let i = 0; i < 4 && short('exp'); i++) if (!need((o) => o.req.includes('exp') && (o.u >= 2 || i > 1), 'Counts toward the 6 experiential units.', { by: mid, cap: room, tag: 'exp' })) break;
  if (short('ccc')) need((o) => o.req.includes('ccc'), 'Meets the second cross-cultural competency experience.', { by: mid, cap: room });

  // One paper has to be finished before the student registers for the next-to-last term.
  if (short('writingdeadline')) {
    const pen = state.profile.joint ? span[3] : span.at(-2), ok = open.filter((t) => t < pen && units(t) + 3 <= opt.max), t = ok.sort((a, b) => units(a) - units(b) || (a < b ? 1 : -1))[0] ?? open.find((x) => units(x) + 3 <= opt.max);
    if (t) push(t, { g: null, custom: 'Supervised Analytic Writing paper', kind: 'research', tag: 'saw', u: 3 }, t < pen ? `One writing requirement must be finished before you register for ${termLabel(pen)}. Find a supervisor, or move this onto a paper course you like.` : `One writing requirement must be finished before you register for ${termLabel(pen)}, but this is the first term with room for it. Ask the registrar about timing.`);
  }
  const paper = (id, u, tag, name, why) => {
    if (!short(id) || at_(tag)) return;
    const wr = (t) => at(t).some((e) => e.tag === 'saw' || e.tag === 'sp'), t = open.filter((x) => !wr(x) && units(x) + u <= opt.max).sort((a, b) => units(a) - units(b))[0];
    if (t) push(t, { g: null, custom: name, kind: 'research', tag, u }, why);
  };
  const at_ = (tag) => Object.values(sim.plan).some((l) => l?.some((e) => e.tag === tag));
  paper('saw', 3, 'saw', 'Supervised Analytic Writing paper', 'Meets the Supervised Analytic Writing requirement. You can move it onto a paper course.');
  paper('sp', 2, 'sp', 'Substantial Paper', 'Meets the Substantial Paper requirement. Many seminars allow one, so you can move it onto a course you like.');

  for (const g of marked('want')) if (has(g)) continue; else if (!place(g, 'You marked it Want.')) out.unplaced.push({ g, title: title(g), text: `Not placed, because ${out.lastWhy}.` });

  if (opt.fill) {
    if (opt.black) for (const y of [...new Set(open.map(yearOf))]) {
      const ts = open.filter((t) => yearOf(t) === y); let guard = 0;
      while (inYear(ts[0]) < opt.black && guard++ < opt.black) {
        const c = D.groups.filter((g) => bl(g.id) && !has(g.id) && state.interest?.[g.id] !== 'no' && !/^(criminal-law|torts|contracts|constitutional-law-i|procedure-i)/.test(g.id) && !notAsFiller({ ...g.off.at(-1), t: ts.at(-1) }, sim, D, everything())).map((g) => ({ g, s: Math.min(8, g.off.length) + (follows(g) ? 3 : 0) + (like[state.interest?.[g.id]] ?? 0) * 4 })).sort((a, b) => b.s - a.s);
        if (!c.slice(0, 15).some(({ g }) => place(g.id, `A black-letter course (our label) to reach about ${opt.black} this year. You have not marked it, so swap it freely.`, { deep: 2, only: ts, cap: 14, floor: 0.5 }))) break;
      }
    }
    for (const g of marked('maybe')) if (open.some((t) => units(t) < opt.min)) place(g, 'You marked it Maybe.', { only: open.filter((t) => units(t) < opt.min) });
    const rest = item('units'), missing = rest ? rest.need - rest.have - rest.planned : 0, extra = open.reduce((k, t) => k + Math.max(0, opt.min - units(t)), 0);
    let slots = 0, more = blank.length ? 0 : Math.max(0, missing - extra); // units past the minimum that the degree still needs
    const line = [...open].sort((a, b) => units(b) - units(a)); // the fullest first, so that what does not fit there moves on
    for (const [i, t] of line.entries()) {
      const goal = Math.min(opt.max, Math.max(opt.min, units(t)) + Math.min(more, Math.max(0, Math.ceil(more / (line.length - i))))); more -= Math.max(0, goal - Math.max(opt.min, units(t)));
      let gap = goal - units(t); while (gap > 0) { const u = Math.min(gap === 4 ? 2 : 3, gap) || gap; push(t, { g: null, custom: 'Open slot, choose later', u }, `Suggested. It holds ${n(u, 'unit')} so that the term reaches ${goal}. Small classes, which usually have no Honors cap, work well here.`); slots += u; gap -= u; }
    }
    out.slots = slots;
  }
  const order = new Map(open.map((t, i) => [t, i])); out.reasons.sort((a, b) => order.get(a.t) - order.get(b.t));
  const end = audit(sim, D), second = isTransfer(state) ? null : termsOf(state)[1], lack = (x) => x.need - x.have - x.planned;
  out.left = end.items.filter((x) => (x.status === 'short' || x.status === 'over') && !(x.id === 'graded2' && second < D.next)); // a past term cannot be changed
  // Open slots can still become graded classes, so ask for that instead of calling the units missing.
  const graded = out.left.find((x) => x.id === 'graded');
  if (graded && lack(graded) <= (out.slots ?? 0)) { out.left = out.left.filter((x) => x !== graded); out.notes.push(`Choose graded classes for at least ${lack(graded)} of the ${n(out.slots, 'unit')} in open slots. The degree asks for ${graded.need} graded units after the first term.`); }
  const total = end.items.find((x) => x.id === 'units'), room16 = open.reduce((k, t) => k + Math.max(0, 16 - units(t)), 0);
  if (total && !blank.length && lack(total) > room16) { out.short = lack(total) - room16; out.notes.unshift(`Graduation does not fit yet. Even with 16 units in every open term, you would be ${n(out.short, 'unit')} short of ${total.need}. Add a term, or check that all of your past courses are entered.`); }
  out.terms = open.map((t) => ({ t, units: units(t), listed: D.term.has(t), warnings: end.terms.find((x) => x.code === t)?.warnings ?? [] })); delete out.lastWhy;
  return out;
}
