// What a student heard after bidding (In, Waitlisted, Not in), and the classes that could take the place of a lost one. No DOM.
// A class marked "Not in" leaves `picks` and waits in `out` of the same schedule (state.sched[term].list[i].out), so nothing that reads the schedule counts it. lib/store.js keeps the two in step.
import { clashesWith, examIssues, withUnits, totals, freeDays, examDays } from './schedule.js';
import { missingPre, missingPair, repeatOf, siblingOf, halvesWith } from './relations.js';
import { COUNTS, counts, isClinic, partOfCourse, addOn } from './filters.js';
import { andList, DAYS_LONG } from './format.js';
import { isBlackLetter } from './blackletter.js';
import { wayOf } from './catches.js';
import { takenMap } from './planops.js';
import { paperIn } from './requirements.js';
import { breaks, CHOICES } from './suggest.js';
import { mustSit, mustWrite, eitherWay } from './exams.js';
import { lastSize } from './sizes.js';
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
/** Every class that could take the place of `target`, weighed. drop: a class that is thought away. -> {all, units: what stays, tight: classes that only the 16 units keep out, timed: those that only the hours or the exam do}. wishes: what the student chose in the builder ({exams, papers, off, until ...}). */
function weigh({ D, state, target, liked = new Map(), near, wishes = {} }, drop = []) {
  const term = target.t, b = bidsOf(state, term), held = Object.keys(b.status).filter((c) => b.status[c] === 'in'), mine = [...new Set([...picksOf(term, undefined, state), ...held])].map(at(D, term)).filter((x) => x && !drop.includes(x));
  const lost = [target, ...halvesOf(target, state, D)], kept = mine.filter((x) => !lost.some((y) => y.crn === x.crn)), load = (l, k = 'u') => withUnits(l, state.plan?.[term]).reduce((n, x) => n + (x[k] ?? x.u), 0);
  const base = load(kept), top = load(kept, 'u2'), floor = Math.min(LEAST, top + load(lost)), have = new Set([...takenMap(state, D).keys(), ...kept.map((x) => x.g)]), tags = (state.plan?.[term] ?? []).filter((e) => lost.some((x) => x.crn === e.crn)).map((e) => e.tag), keys = Object.keys(NEEDS).filter((k) => tags.includes(k) || lost.some((x) => counts(x, k)));
  for (const x of drop) have.delete(x.g); const days = new Set([...kept, ...lost].flatMap((x) => x.m.map((m) => m[0]))), does = (x, k) => (PAPERS.includes(k) ? x.gm !== 3 && paperIn(x, k) === 'yes' : counts(x, k)), self = near?.(target.g);
  const c = { ...CHOICES, ...wishes, noPerm: false }, sits = kept.filter(mustSit).length, size = (x) => (x.key === 'size' ? `not ${c.size}` : x.text); // what goes against a wish comes later, and says so
  const against = (add) => [...add.flatMap((x) => breaks(x, c, D).map(size)), ...(c.exams != null && add.some(mustSit) && sits >= c.exams ? [c.exams ? 'one exam too many' : 'an exam'] : [])];
  const part = (o) => partOfCourse(o.title, [o]), core = (o) => isBlackLetter(D.group.get(o.g) ?? { id: o.g, title: o.title, off: [o] }, state).v, clinic = lost.some(isClinic), kind = part(target), isCore = core(target), best = new Map(); let tight = 0, timed = 0;
  for (const o of D.byTerm.get(term) ?? []) {
    const same = o.g === target.g, way = o.en === 'open' || o.wl || same || (clinic && o.en === 'clinic');
    if (!way || o.hid || drop.includes(o) || lost.some((x) => x.crn === o.crn) || have.has(o.g) || b.status[o.crn] === 'out' || state.interest?.[o.g] === 'no' || wayOf(o, { D, state })?.k === 'only') continue;
    if (!same && ((addOn(o) && !addOn(target)) || o.yl || o.req.includes('first') || missingPre(o, state, D).length || repeatOf(o, state, D) || siblingOf(o.g, have, D))) continue;
    const like = liked.get(o.crn) ?? '', alike = self ? Math.min(1, near(o.g) / self) : 0, clash = !fits(o, kept);
    const halves = missingPair(o, [], D), half = halves.find((x) => fits(x, [...kept, o]) && !have.has(x.g)); if (halves.length && !half) continue;
    const add = half ? [o, half] : [o], full = base + load(add) > MOST; if (full) tight += !clash; else if (clash) timed++; if (full || clash) continue;
    const met = keys.filter((k) => add.some((x) => does(x, k))), no = same ? [] : against(add);
    const s = (same ? 2000 : 0) + met.reduce((n, k) => n + NEEDS[k], 0) + (part(o) === kind ? 150 : 0) + Math.max(like || state.interest?.[o.g] ? 300 : 0, alike * 140) - (add.some((x) => x.m.some((m) => !days.has(m[0]))) ? 20 : 0) + (isCore && core(o) ? 120 : 0) - (same || o.en === 'open' || o.en === lost[0].en ? 0 : o.en === 'limited' ? 40 : 150) + Math.min(40, (lastSize(o, D)?.n ?? 0) / 3) - Math.max(0, load(lost) - load(add)) * 20 + (clashesWith(o, lost).length ? 2 : 0) - (no.length ? 250 : 0) + (c.papers && add.some((x) => mustWrite(x) || eitherWay(x)) ? 130 : 0);
    const was = best.get(o.g); if (!was || was.s < s) best.set(o.g, { o, also: add.slice(1), counts: met.filter((k) => !PAPERS.includes(k)).map((k) => NAMES[k]), paper: met.find((k) => PAPERS.includes(k)), liked: like, against: no, s, full: top + load(add, 'u2') >= floor });
  }
  return { all: [...best.values()].sort((x, y) => y.s - x.s || x.o.title.localeCompare(y.o.title)), kept, units: base, tight, timed };
}
/** Classes for the place of `target`: no class or exam at the same time as anything that stays, at most 16 units and, where the lost class made the 12, 12 again.
 *  The backup the student chose comes first (`mine`), then the same course, then what does the same job (the requirement it met, or the paper it was marked for), then the same kind of class and the same subject, then what keeps their free days.
 *  liked: crn -> the interest it matches. near: course -> how much it shares with the lost one (alike() of lib/search.js). -> [{o, also: [its other half], counts: [words], paper: 'saw' | 'sp' | undefined, liked: word, against: [which wishes it breaks, in words], mine}]. The first ones are the same whatever `max` is. */
export function replacements({ max = 3, ...ask }) {
  const { all } = weigh(ask), own = chosen(ask.state, ask.target), l = all.some((x) => x.full) ? all.filter((x) => x.full) : all, mine = all.find((x) => x.o.crn === own);
  let asks = 0; const open = l.filter((x) => x !== mine && (x.o.en === 'open' || x.o.wl || x.o.g === ask.target.g || ++asks < 3)); // most of them are classes one can simply add
  return [mine && { ...mine, mine: true }, ...open].filter(Boolean).slice(0, max).map(({ s, full, ...x }) => x);
}
// ---- backups: what the student would take in the place of a class. Kept with the schedule: sched[term].list[i].backup = {crn: crn}
const chosen = (s, o) => schedOf(o.t, s).list[schedOf(o.t, s).active].backup?.[o.crn];
/** add: the class to take in the place of o, or null for none. Called inside store.update. */
export function keepBackup(s, o, add) { const x = (s.sched[o.t] ??= schedOf(o.t, s)), l = x.list[x.active], b = { ...l.backup }; if (add) b[o.crn] = add.crn; else delete b[o.crn]; Object.keys(b).length ? (l.backup = b) : delete l.backup; }
/** The backup the student chose for o, {o, also}, while it still fits beside the other classes. null when there is none. */
export const backupOf = (o, state, D) => { const x = chosen(state, o) && replacements({ D, state, target: o, max: 1 })[0]; return x?.mine ? x : null; };
/** The one that was chosen and fits no more, or null. */
export const lapsed = (o, state, D) => { const c = chosen(state, o); return c && !backupOf(o, state, D) ? at(D, o.t)(c) ?? null : null; };
/** What Backups and Bidding both ask replacements() with, so that they name the same classes: the answers in the builder, and the subject of the lost class. read: interests() of lib/interests.js. search: makeSearch(). Both may still be loading. */
export function askFor(target, { D, state, read, search }) {
  const wishes = state.prefs?.suggest?.own ?? {}, topics = read?.(wishes.about) ?? [], liked = new Map(); for (const { word, crns } of topics) for (const c of crns) if (!liked.has(c)) liked.set(c, word);
  return { D, state, target, wishes, topics, liked, near: search?.alike([target.g]) };
}
/** How likely a class is to be missed: one on a waitlist first, then a seat that somebody gives, then one of few, then a room that was nearly full. */
export const chance = (o, D, state) => (bidsOf(state, o.t).status[o.crn] === 'wait' ? 9 : ({ clinic: 6, permission: 4, limited: 2 }[o.en] ?? 0) + Math.min(1, (lastSize(o, D)?.n ?? 40) / (o.cap ?? 150)));
/** What the week would be with `add` in the place of o: {state: the student with that schedule, says: [what differs, in short sentences]}. */
export function instead(o, add, { D, state }) {
  const t = o.t, next = structuredClone({ ...state, plan: state.plan, sched: state.sched, bids: state.bids }); replace(next, D, o, add);
  const list = (s) => picksOf(t, undefined, s).map(at(D, t)).filter(Boolean), before = list(state), after = list(next), sum = (l) => totals(withUnits(l, state.plan?.[t]), state.plan?.[t]), a = sum(before), b = sum(after), range = (x) => (x.lo === x.hi ? `${x.lo}` : `${x.lo} to ${x.hi}`);
  const free = freeDays(before), now = freeDays(after), days = (l) => andList(l.map((d) => DAYS_LONG[d])), had = examDays(before), lost = free.filter((d) => !now.includes(d)), won = now.filter((d) => !free.includes(d));
  return { state: next, says: [range(a) !== range(b) && `${range(b)} units in all, not ${range(a)}${b.hi < LEAST ? `. At least ${LEAST} are needed` : ''}`, won.length > 0 && `${days(won)} free`, lost.length > 0 && `Class on ${days(lost)} too`, ...examDays(after).filter((x) => !had.includes(x))].filter(Boolean) };
}
/** When there is no replacement: why, and what would make one fit. */
export function whyNone(ask) {
  const { D, state, target } = ask, { kept, units, tight, timed } = weigh(ask), mark = bidsOf(state, target.t).status;
  const ways = kept.filter((o) => mark[o.crn] !== 'in' && !/fieldwork/i.test(o.title)).map((o) => ({ o, n: weigh(ask, [o, ...halvesWith(o, kept)]).all.length, wait: mark[o.crn] === 'wait' })).filter((x) => x.n).sort((x, y) => y.wait - x.wait || y.n - x.n)[0];
  return `${tight ? `Your other classes make ${units} units, ${units >= MOST ? 'the maximum' : `and the maximum is ${MOST}`}.` : timed ? 'Every class you could add meets, or has its exam, at the same time as one of yours.' : 'No class is left that you could add.'}${ways ? ` Without ${ways.o.title}, ${ways.n === 1 ? 'one class' : `${ways.n} classes`} would fit.` : ''}`;
}
