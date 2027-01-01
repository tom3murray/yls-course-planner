// What a student heard after bidding (In, Waitlisted, Not in), and the classes that could take the place of a lost one. No DOM.
// A class marked "Not in" leaves `picks` and waits in `out` of the same schedule (state.sched[term].list[i].out), so nothing that reads the schedule counts it. lib/store.js keeps the two in step.
import { clashesWith, examIssues, withUnits } from './schedule.js';
import { missingPre, missingPair, repeatOf, siblingOf, halvesWith } from './relations.js';
import { COUNTS, counts, isClinic, partOfCourse, addOn } from './filters.js';
import { workWords } from './format.js';
import { isBlackLetter } from './blackletter.js';
import { wayOf } from './catches.js';
import { takenMap } from './planops.js';
import { paperIn } from './requirements.js';
import { schedOf, picksOf } from './store.js';

const bidsOf = (s, t) => ({ order: {}, done: {}, status: {}, skip: {}, swap: {}, ...s.bids?.[t] });
const at = (D, t) => (c) => D.offering.get(`${t}-${c}`);
/** The classes on the active schedule that the student was not given, or whose place another class took. */
export const missedOf = (s, t, D) => (schedOf(t, s).list[schedOf(t, s).active].out ?? []).map(at(D, t)).filter(Boolean);
/** The other half of a clinic, wherever the student has it: on the schedule, or off it with the same mark. */
export function halvesOf(o, s, D) {
  const l = schedOf(o.t, s).list[schedOf(o.t, s).active], all = new Set([...l.picks, ...(l.out ?? []), ...Object.keys(bidsOf(s, o.t).status)]);
  return halvesWith(o, [...all].map(at(D, o.t)).filter(Boolean));
}
/** The class that took its place and is still on the schedule, or null. */
export const standIn = (o, s, D) => { const c = bidsOf(s, o.t).swap[o.crn]; return c && picksOf(o.t, undefined, s).includes(c) ? at(D, o.t)(c) : null; };

// ---- changes, called inside store.update
const without = (l, gone) => { l.picks = l.picks.filter((c) => !gone.includes(c)); if (l.out) l.out = l.out.filter((c) => !gone.includes(c)); };
/** v: 'in' | 'wait' | 'out' | null. Both halves of a clinic share one answer. */
export function setResult(s, D, o, v) {
  const t = o.t, all = [o, ...halvesOf(o, s, D)], crns = all.map((x) => x.crn), x = (s.sched[t] ??= schedOf(t, s)), b = bidsOf(s, t);
  b.status = { ...b.status }; b.swap = { ...b.swap }; for (const c of crns) { v ? (b.status[c] = v) : delete b.status[c]; delete b.swap[c]; } s.bids[t] = b;
  for (const l of x.list) { const had = crns.filter((c) => l.picks.includes(c)), out = crns.filter((c) => l.out?.includes(c));
    if (v === 'out') { l.picks = l.picks.filter((c) => !had.includes(c)); l.out = [...(l.out ?? []), ...had]; }
    else if (out.length) { l.out = l.out.filter((c) => !out.includes(c)); l.picks = [...new Set([...l.picks, ...out])]; } }
  const now = x.list[x.active]; if (v === 'in') now.picks = [...new Set([...now.picks, ...crns])]; // a class one has a seat in is on the schedule
  if (v === 'out') for (const p of [s.plan, ...(s.plans?.list ?? []).map((y) => y.plan)]) for (const e of p?.[t] ?? []) { // no plan may bring it back by itself
    const mine = all.find((y) => y.g === e.g && (e.crn ? e.crn === y.crn : D.byTerm.get(t).filter((z) => z.g === y.g).length === 1)); if (mine) { e.crn = mine.crn; e.live = 1; } }
}
/** Takes a class the student did not get off the list for good. */
export function forget(s, D, o) {
  const crns = [o, ...halvesOf(o, s, D)].map((x) => x.crn), b = bidsOf(s, o.t); b.status = { ...b.status }; b.swap = { ...b.swap };
  for (const c of crns) { delete b.status[c]; delete b.swap[c]; } s.bids[o.t] = b; for (const l of s.sched[o.t]?.list ?? []) without(l, crns);
}
/** Puts `add` (a class, with its other half if it has one) in the place of o. A class on a waitlist waits beside the schedule, any other one goes. */
export function replace(s, D, o, add) {
  const t = o.t, x = (s.sched[t] ??= schedOf(t, s)), l = x.list[x.active], b = bidsOf(s, t), on = l.picks.map(at(D, t)).filter(Boolean), gone = l.picks.includes(o.crn) ? [o, ...halvesWith(o, on)].map((y) => y.crn) : [], i = l.picks.indexOf(o.crn), mark = b.status[o.crn];
  const head = (i < 0 ? l.picks : l.picks.slice(0, i)).filter((c) => !gone.includes(c)), tail = i < 0 ? [] : l.picks.slice(i).filter((c) => !gone.includes(c));
  l.picks = [...new Set([...head, ...add.map((y) => y.crn), ...tail])];
  if (mark === 'wait') l.out = [...new Set([...(l.out ?? []), ...gone])]; else if (mark === 'in') { b.status = { ...b.status }; for (const c of gone) delete b.status[c]; }
  if (mark === 'wait' || mark === 'out') b.swap = { ...b.swap, [o.crn]: add[0].crn }; s.bids[t] = b;
}

// ---- what could take its place
const fits = (o, list) => !clashesWith(o, list).length && !examIssues([o, ...list]).some((e) => e.k === 'overlap' && (e.a === o || e.b === o));
const NEEDS = { crim: 300, torts: 300, pr: 200, saw: 200, sp: 200, ccc: 100, exp: 100 }, NAMES = { ...COUNTS, torts: 'Torts' }, PAPERS = ['saw', 'sp'], MOST = 16, LEAST = 12;
/** Classes that truly fit in the place of `target`: no class or exam at the same time as anything that stays, at most 16 units and, where the lost class made the 12, 12 again.
 *  The same course comes first, then what does the same job (the requirement it met, or the paper it was marked for), then the same kind of class, then what the student is interested in, then what keeps their free days.
 *  liked: crn -> the interest it matches. -> [{o, also: [its other half], counts: [words], paper: 'saw' | 'sp' | undefined, liked: word}] */
export function replacements({ D, state, target, max = 3, liked = new Map() }) {
  const term = target.t, b = bidsOf(state, term), held = Object.keys(b.status).filter((c) => b.status[c] === 'in'), mine = [...new Set([...picksOf(term, undefined, state), ...held])].map(at(D, term)).filter(Boolean);
  const lost = [target, ...halvesOf(target, state, D)], kept = mine.filter((x) => !lost.some((y) => y.crn === x.crn)), load = (l, k = 'u') => withUnits(l, state.plan?.[term]).reduce((n, x) => n + (x[k] ?? x.u), 0);
  const base = load(kept), top = load(kept, 'u2'), floor = Math.min(LEAST, top + load(lost)), have = new Set([...takenMap(state, D).keys(), ...kept.map((x) => x.g)]), tags = (state.plan?.[term] ?? []).filter((e) => lost.some((x) => x.crn === e.crn)).map((e) => e.tag), keys = Object.keys(NEEDS).filter((k) => tags.includes(k) || lost.some((x) => counts(x, k)));
  const days = new Set([...kept, ...lost].flatMap((x) => x.m.map((m) => m[0]))), does = (x, k) => (PAPERS.includes(k) ? x.gm !== 3 && paperIn(x, k) === 'yes' : counts(x, k));
  const part = (o) => partOfCourse(o.title, [o]), core = (o) => isBlackLetter(D.group.get(o.g) ?? { id: o.g, title: o.title, off: [o] }, state).v, clinic = lost.some(isClinic), kind = part(target), isCore = core(target), best = new Map();
  for (const o of D.byTerm.get(term) ?? []) {
    const same = o.g === target.g, way = o.en === 'open' || o.wl || same || (clinic && o.en === 'clinic');
    if (!way || o.hid || lost.some((x) => x.crn === o.crn) || have.has(o.g) || b.status[o.crn] === 'out' || state.interest?.[o.g] === 'no' || !fits(o, kept) || wayOf(o, { D, state })?.k === 'only') continue;
    if (!same && ((addOn(o) && !addOn(target)) || o.yl || o.req.includes('first') || missingPre(o, state, D).length || repeatOf(o, state, D) || siblingOf(o.g, have, D))) continue;
    const halves = missingPair(o, [], D), half = halves.find((x) => fits(x, [...kept, o]) && !have.has(x.g)); if (halves.length && !half) continue;
    const add = half ? [o, half] : [o]; if (base + load(add) > MOST) continue;
    const met = keys.filter((k) => add.some((x) => does(x, k))), like = liked.get(o.crn) ?? '';
    const s = (same ? 2000 : 0) + met.reduce((n, k) => n + NEEDS[k], 0) + (part(o) === kind ? 150 : 0) + (like || state.interest?.[o.g] ? 120 : 0) - (add.some((x) => x.m.some((m) => !days.has(m[0]))) ? 60 : 0) + (isCore && core(o) ? 20 : 0) + (load(add) === load(lost) ? 3 : 0) + (clashesWith(o, lost).length ? 2 : 0);
    const was = best.get(o.g); if (!was || was.s < s) best.set(o.g, { o, also: add.slice(1), counts: met.filter((k) => !PAPERS.includes(k)).map((k) => NAMES[k]), paper: met.find((k) => PAPERS.includes(k)), liked: like, s, full: top + load(add, 'u2') >= floor });
  }
  const all = [...best.values()].sort((x, y) => y.s - x.s || x.o.title.localeCompare(y.o.title)), l = all.some((x) => x.full) ? all.filter((x) => x.full) : all;
  let asks = 0; return l.filter((x) => x.o.en === 'open' || x.o.wl || x.o.g === target.g || ++asks <= Math.ceil(max / 2)).slice(0, max).map(({ s, full, ...x }) => x); // half of them, at least, are classes one can simply add
}
