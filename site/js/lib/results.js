// What a student heard after bidding (In, Waitlisted, Not in), and the classes that could take the place of a lost one. No DOM.
// A class marked "Not in" leaves `picks` and waits in `out` of the same schedule (state.sched[term].list[i].out), so nothing that reads the schedule counts it. lib/store.js keeps the two in step.
import { clashesWith, examIssues, withUnits, totals, freeDays, examDays } from './schedule.js';
import { missingPre, preText, missingPair, repeatOf, siblingOf, halvesWith } from './relations.js';
import { COUNTS, counts, isClinic, partOfCourse, addOn, wholeOf } from './filters.js';
import { andList, lastName, yaleDay, DAYS_LONG } from './format.js';
import { isBlackLetter } from './blackletter.js';
import { wayOf } from './catches.js';
import { takenMap } from './planops.js';
import { audit, paperIn } from './requirements.js';
import { phaseFor } from './bids.js';
import { subjectOf, norm, SUBJECTS } from './search.js';
import { breaks, CHOICES } from './suggest.js';
import { mustSit, mustWrite, eitherWay, paperOf } from './exams.js';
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
/** Empties schedule i of term t. Its classes lose the answers they would lose one by one: "In", and "Not in" with its line. "Waitlisted" stays, because it is so at Yale whatever is planned here, as with "Put back". What another schedule has keeps its answer. */
export function cleared(s, t, i) {
  const { list } = s.sched[t], l = list[i], b = bidsOf(s, t), rest = list.filter((x) => x !== l); b.status = { ...b.status }; b.swap = { ...b.swap };
  for (const c of l.picks) if (b.status[c] === 'in' && !rest.some((x) => x.picks.includes(c))) delete b.status[c];
  for (const c of l.out ?? []) if (!rest.some((x) => x.out?.includes(c))) { if (b.status[c] === 'out') delete b.status[c]; delete b.swap[c]; }
  s.bids[t] = b; l.picks = []; delete l.out;
}
/** Puts `add` (a class, with its other half if it has one) in the place of o. A class on a waitlist waits beside the schedule, any other one goes. */
export function replace(s, D, o, add) {
  const t = o.t, x = (s.sched[t] ??= schedOf(t, s)), l = x.list[x.active], b = bidsOf(s, t), on = l.picks.map(at(D, t)).filter(Boolean), gone = l.picks.includes(o.crn) ? [o, ...halvesWith(o, on)].map((y) => y.crn) : [], i = l.picks.indexOf(o.crn), mark = b.status[o.crn];
  const head = (i < 0 ? l.picks : l.picks.slice(0, i)).filter((c) => !gone.includes(c)), tail = i < 0 ? [] : l.picks.slice(i).filter((c) => !gone.includes(c));
  l.picks = [...new Set([...head, ...add.map((y) => y.crn), ...tail])];
  if (mark === 'wait') l.out = [...new Set([...(l.out ?? []), ...gone])]; else if (mark === 'in') { b.status = { ...b.status }; for (const c of gone) delete b.status[c]; }
  if (add.length && (mark === 'wait' || mark === 'out')) b.swap = { ...b.swap, [o.crn]: add[0].crn }; s.bids[t] = b;
}

// ---- what could take its place
const fits = (o, list) => !clashesWith(o, list).length && !examIssues([o, ...list]).some((e) => e.k === 'overlap' && (e.a === o || e.b === o));
const NEEDS = { crim: 300, torts: 300, pr: 250, saw: 300, sp: 300, ccc: 150, exp: 120 }, NAMES = { ...COUNTS, torts: 'Torts' }, PAPERS = ['saw', 'sp'], MOST = 16, LEAST = 12, SHOWN = 5;
const load = (l, entries, k = 'u') => withUnits(l, entries).reduce((n, x) => n + (x[k] ?? x.u), 0), marked = (s, o) => bidsOf(s, o.t).status[o.crn];
const formOf = (o) => (mustSit(o) ? 'exam' : eitherWay(o) ? 'either' : 'none'), starts = (o) => o.m.map((m) => m[1]), ends = (o) => o.m.map((m) => m[2]), morning = (o) => o.m.length > 0 && Math.max(...starts(o)) < 720;
const hoursOf = (o) => starts(o).reduce((n, x) => n + x, 0) / o.m.length / 60, sameTime = (a, b) => a.m.length > 0 && [a, b].map((o) => JSON.stringify(o.m.map((m) => m.slice(0, 3)).sort())).every((x, _, l) => x === l[0]);
const swapped = (s, D, o, add) => { const next = { ...s, sched: structuredClone(s.sched), bids: structuredClone(s.bids) }; replace(next, D, o, add); return next; };
const shorts = (s, D) => new Set(audit(s, D).items.filter((i) => i.status === 'short').map((i) => i.id));
/** Every class that could take the place of `target`, weighed by what the lost one did for the student: the requirement, the subject, how it is finished, its hours, its size, its units.
 *  drop: a class that is thought away. -> {all: [{o, also, counts, paper, liked, against, why, s: weight, level: what keeps it from being the first answer}], units: what stays, tight: classes that only the 16 units keep out, timed: those that only the hours or the exam do}.
 *  wishes: what the student chose in the builder ({exams, papers, off, until ...}). late: bidding is over, so that only a class open to anyone can simply be added. */
function weigh({ D, state, target, liked = new Map(), near, subjects, wishes = {}, late = ['review', 'results', 'adddrop', 'done'].includes(phaseFor(target.t, yaleDay()).id) }, drop = []) {
  const term = target.t, b = bidsOf(state, term), held = Object.keys(b.status).filter((c) => b.status[c] === 'in'), mine = [...new Set([...picksOf(term, undefined, state), ...held])].map(at(D, term)).filter((x) => x && !drop.includes(x)), plan = state.plan?.[term];
  const lost = [target, ...halvesOf(target, state, D)], kept = mine.filter((x) => !lost.some((y) => y.crn === x.crn));
  const base = load(kept, plan), top = load(kept, plan, 'u2'), sure = load(kept.filter((x) => b.status[x.crn] !== 'wait'), plan, 'u2'), floor = Math.min(LEAST, top + load(lost, plan)), have = new Set([...takenMap(state, D).keys(), ...kept.map((x) => x.g)]), tags = (plan ?? []).filter((e) => lost.some((x) => x.crn === e.crn)).map((e) => e.tag);
  for (const x of drop) have.delete(x.g); const days = new Set([...kept, ...lost].flatMap((x) => x.m.map((m) => m[0]))), does = (x, k) => (PAPERS.includes(k) ? x.gm !== 3 && paperIn(x, k) === 'yes' : counts(x, k)), self = near?.(target.g);
  // What the lost class did for the degree: only what is open again without it.
  const open = state.profile?.start && !drop.length ? shorts(swapped(state, D, target, []), D) : null, keys = Object.keys(NEEDS).filter((k) => tags.includes(k) || (lost.some((x) => counts(x, k)) && (!open || open.has(k))));
  const c = { ...CHOICES, ...wishes, noPerm: false }, sits = kept.filter(mustSit).length; // what goes against a wish comes later, and says so
  const against = (add) => [...add.flatMap((x) => breaks(x, c, D).map((y) => (y.key === 'size' ? { ...y, text: `not ${c.size}` } : y))), ...(c.exams != null && add.some(mustSit) && sits >= c.exams ? [{ key: 'exams', text: c.exams ? 'one exam too many' : 'an exam' }] : [])];
  const broke = new Set(against(lost).map((y) => y.key)), part = (o) => partOfCourse(o.title, [o]), core = (o) => isBlackLetter(D.group.get(o.g) ?? { id: o.g, title: o.title, off: [o] }, state).v, size = (o) => lastSize(o, D)?.n ?? (o.cap <= 30 ? o.cap : 0), clinic = lost.some(isClinic), kind = part(target), isCore = core(target), form = paperOf(state, term).includes(target.crn) ? 'none' : formOf(target), quiet = form === 'none' || c.papers, had = examDays([...kept, ...lost]), many = size(target), best = new Map(); let tight = 0, timed = 0;
  const shared = (o) => { const l = subjects?.get(target.g) ?? []; return (subjects?.get(o.g) ?? []).flatMap(([t, w]) => l.filter(([u]) => u === t).map(([, v]) => [t, v * w])).sort((x, y) => y[1] - x[1])[0]?.[0]; };
  for (const o of D.byTerm.get(term) ?? []) {
    const same = o.g === target.g, way = o.en === 'open' || o.wl || same || o.crn === chosen(state, target) || (clinic && o.en === 'clinic') || (o.en === 'limited' && liked.has(o.crn));
    if (!way || o.hid || drop.includes(o) || lost.some((x) => x.crn === o.crn) || (have.has(o.g) && !(same && !kept.some((x) => x.g === o.g))) || ['out', 'wait'].includes(b.status[o.crn]) || state.interest?.[o.g] === 'no' || wayOf(o, { D, state })?.k === 'only') continue;
    if (!same && ((addOn(o) && !addOn(target)) || o.yl || o.req.includes('first') || missingPre(o, state, D).length || repeatOf(o, state, D) || siblingOf(o.g, have, D))) continue;
    const like = liked.get(o.crn) ?? '', alike = self ? Math.min(1, near(o.g) / self) : 0, clash = !fits(o, kept);
    const halves = missingPair(o, [], D), half = halves.find((x) => fits(x, [...kept, o]) && !have.has(x.g)); if (halves.length && !half) continue;
    const add = half ? [o, half] : [o], full = base + load(add, plan) > MOST; if (full) tight += !clash; else if (clash) timed++; if (full || clash) continue;
    const met = keys.filter((k) => add.some((x) => does(x, k))), no = against(add).filter((y) => !same || !broke.has(y.key)), easy = same || o.en === 'open', n = size(o), f = formOf(o), needs = met.filter((k) => !PAPERS.includes(k)), cored = isCore && core(o), topic = shared(o), newExam = quiet && f === 'exam' && !same && !like && (!met.length || !!open); // an exam for a student who writes papers. What costs a requirement still comes later: leads()
    const thin = !same && sure < top && top + load(add, plan, 'u2') >= LEAST && sure + load(add, plan, 'u2') < LEAST; // too few units if a waitlist does not come through: after every class that leaves enough
    const s = (same ? 2000 : 0) + met.reduce((n, k) => n + NEEDS[k], 0) + (part(o) === kind ? 150 : 0) + (like || state.interest?.[o.g] ? 340 : 0) + alike * 220 + (f === form ? 60 : f === 'either' || form === 'either' ? 40 : 0) + (cored ? 40 : 0)
      - (add.some((x) => x.m.some((m) => !days.has(m[0]))) ? 60 : 0) - (examDays([...kept, ...add]).some((x) => !had.includes(x)) ? 60 : 0) - (newExam ? 120 : 0) - Math.max(0, load(add, plan) - load(lost, plan)) * 15 - (o.m.length && target.m.length ? Math.min(90, Math.abs(hoursOf(o) - hoursOf(target)) * 15) : 0) - (n && many ? Math.min(60, Math.abs(Math.log(n / many)) * 30) : 20)
      - Math.max(0, load(lost, plan) - load(add, plan)) * 30 - (easy || o.en === lost[0].en && !late ? 0 : (o.en === 'limited' ? 40 : 150) + 80 * late) + (clashesWith(o, lost).length ? 2 : 0) - (no.length ? 300 : 0) + (c.papers && add.some((x) => mustWrite(x) || eitherWay(x)) ? 60 : 0) - (thin ? 1500 : 0);
    const was = best.get(o.g); if (was && was.s >= s) continue;
    // Why this one: the two weightiest things that it shares with the lost class.
    const why = [same && 'Another section', needs.length > 0 && (needs.join() === 'exp' ? 'Also experiential units' : needs.length < keys.filter((k) => !PAPERS.includes(k)).length ? 'Meets one of the same requirements' : 'Meets the same requirement'), met.length > needs.length && `Could also be your ${met.includes('saw') ? 'Supervised Analytic Writing' : 'Substantial Paper'}`, like && `Matches “${like}”`, topic && underOf(like) !== topic && `Also ${SPOKEN[topic] ?? topic[0].toLowerCase() + topic.slice(1)}`, cored && !topic && 'Also black letter',
      form === 'none' && f === 'none' && kind === part(o) && kind !== 1 && 'Also no exam', n && many && n <= 15 && many <= 15 && 'Also a small class', sameTime(o, target) ? 'Also at the same hours' : morning(o) && morning(target) && 'Also in the morning', form === 'none' && f === 'either' && 'You may write a paper, not the exam', load(add, plan) === load(lost, plan) && 'Same units', easy && 'Open to anyone'].filter(Boolean);
    best.set(o.g, { o, near: !!(like && topic), also: add.slice(1), counts: needs.map((k) => NAMES[k]), paper: met.find((k) => PAPERS.includes(k)), liked: like, against: no.map((y) => y.text), why: why.slice(0, same || /^(Same units|Open)/.test(why[1]) ? 1 : 2), s, full: same || top + load(add, plan, 'u2') >= floor,
      level: same && !no.length ? -1 : no.reduce((n, y) => Math.max(n, y.key === 'exams' ? 9 : ['off', 'from', 'until'].includes(y.key) ? 3 : 1), 0) + (late && !easy ? 2 : 0) + (newExam ? 1 : 0) + (thin ? 5 : 0) });
  }
  // On what the student typed and on the subject of the lost class: limited seats put it back only where such a class is open to anyone.
  const typed = [...best.values()].filter((x) => x.near); if (late && !typed.some((x) => x.o.en === 'open' && !x.level)) for (const x of typed) if (x.o.en === 'limited') x.level -= 2;
  const all = [...best.values()].sort((x, y) => y.s - x.s || x.o.title.localeCompare(y.o.title));
  return { all: all.some((x) => x.full) ? all.filter((x) => x.full) : all, every: all, kept, units: base, tight, timed, open };
}
// The subject on Courses that a typed interest belongs to: "civil rights" is half the name of one.
const underOf = (word) => subjectOf(word) || (word && SUBJECTS.find((s) => norm(s).split(' and ').some((x) => x.replace(/ law$/, '') === norm(word).replace(/ law$/, '')))) || '';
const SPOKEN = { 'International and human rights': 'international and human rights law', 'Technology and AI': 'technology and AI', 'Civil rights and equality': 'civil rights and equality' };
/** The first answers: no class is the first one for two of them, because it can take only one place. What has an exam the student asked not to have leads last of all, then what costs a requirement, then what breaks the hours or days the student chose, then, once bidding is over, what is not open to anyone (but see `typed` in weigh()).
 *  Of two that want the same class, the one it suits better has it. -> Map: crn -> the entry of weigh() */
function leads(rows, { D, state }) {
  const out = new Map(), own = new Set(), pairs = [];
  for (const { o, all, open } of rows) {
    let base = null; const known = new Map(), risk = (x) => { // the requirements that are open with x in the place of o, and were not with o
      if (!state.profile?.start) return 0; if (!base) { const s = { ...state, plan: structuredClone(state.plan), sched: structuredClone(state.sched), bids: structuredClone(state.bids) }; if (marked(s, o)) setResult(s, D, o, null); const had = shorts(s, D), more = (now) => [...now].filter((k) => !had.has(k)).length; base = { lack: (add) => more(shorts(swapped(state, D, o, add), D)), bare: more(open) }; }
      if (!base.bare && x.o.gm !== 3) return 0;
      const l = [x.o, ...x.also], k = JSON.stringify([x.o.g === o.g, ...l.map((y) => [y.req, y.gm, y.u, y.u2, y.ev, y.saw, y.sp])]); if (!known.has(k)) known.set(k, base.lack(l)); return known.get(k); }; // classes of one kind have one answer
    let safe = 0; for (const x of [...all].sort((a, b) => a.level - b.level || b.s - a.s)) { // as many that cost nothing as there are lists to fill: the others cannot come first
      if (safe === rows.length) break; if (rows.some((y) => y.o !== o && y.mine === x.o.g)) continue; const n = x.level < 0 ? 0 : risk(x); safe += !n; pairs.push({ o, x, level: n * 8 + x.level }); }
  }
  for (const { o, x } of pairs.sort((a, b) => a.level - b.level || b.x.s - a.x.s)) if (!out.has(o.crn) && !own.has(x.o.g)) { out.set(o.crn, x); own.add(x.o.g); }
  return out;
}
/** The answers for every class the student may lose, or has lost: Map: crn -> [{o, also: [its other half], why: 'Also tax, at the same hours', counts: [words], paper: 'saw' | 'sp' | undefined, liked: word, against: [which wishes it breaks, in words], mine}].
 *  No class or exam at the same time as anything that stays, at most 16 units and, where the lost class made the 12, 12 again. The backup the student chose comes first (`mine`), then the one leads() gives, then the nearest; what stands first for another class comes late, so that the lists differ.
 *  target, liked, near, subjects, wishes: see askFor(). */
export function answers(ask) {
  const { D, state, target, search } = ask, t = target.t, gone = missedOf(state, t, D), marks = bidsOf(state, t), on = picksOf(t, undefined, state).map(at(D, t)).filter(Boolean), whole = [...on, ...gone];
  const list = [...new Set([...whole.filter((o) => marks.status[o.crn] !== 'in' && !standIn(o, state, D) && !(/fieldwork/i.test(o.title) && whole.some((y) => halvesWith(y, whole).includes(o)))), target])].sort((a, b) => chance(b, D, state) - chance(a, D, state) || a.crn.localeCompare(b.crn));
  const keeps = new Map(list.map((o) => [o, at(D, t)(chosen(state, o))])), hits = (x, o) => x.o.g !== o.g && list.some((y) => y !== o && keeps.get(y) && keeps.get(y).g !== x.o.g && [x.o, ...x.also].some((z) => !fits(z, [keeps.get(y)]))); // with a backup that is kept for another class: both may be needed
  const gentle = ({ all, every, ...r }, o) => ({ ...r, own: every.find((x) => x.o.crn === chosen(state, o)), all: all.map((x) => (hits(x, o) ? { ...x, s: x.s - 250, level: x.level + 4 } : x)) });
  const rows = list.map((o) => ({ o, mine: keeps.get(o)?.g, ...gentle(weigh(o === target ? ask : { ...ask, target: o, near: search?.alike([o.g]) }), o) })), first = leads(rows, { D, state }), used = new Map(), taken = new Set([...first.values()].map((x) => x.o.g)), out = new Map();
  for (const { o, all, own: mine } of rows) { // mine: the kept backup stays, also when the week has become too light for one class to fill it
    const lead = first.get(o.crn), late = (x) => x.s - (taken.has(x.o.g) ? 200 : 0) - 30 * (used.get(x.o.g) ?? 0); let asks = 0;
    const l = [lead, ...all.filter((x) => x !== lead).sort((a, b) => late(b) - late(a) || a.o.title.localeCompare(b.o.title))].filter((x) => x && x.o !== mine?.o && (x === lead || x.why.length) && (x.o.en === 'open' || x.o.g === o.g || ++asks < 3)); // most of them are classes one can simply add
    const res = [mine && { ...mine, mine: true }, ...l].filter(Boolean); for (const x of res.slice(0, SHOWN)) used.set(x.o.g, (used.get(x.o.g) ?? 0) + 1); out.set(o.crn, res.map(({ s, full, level, near, ...x }) => ({ ...x, why: whyText(x.why) })));
  }
  return out;
}
/** Its reasons as one sentence: "Also tax, at the same hours". */
const whyText = (l) => l.map((t, i) => (i && /^Also /.test(t) && /^Also /.test(l[i - 1]) ? `, ${/^Also (an?|no) /.test(t) ? 'and ' : ''}${t.slice(5)}` : `${i ? '. ' : ''}${t}`)).join('');
/** The answers for one class. The first ones are the same whatever `max` is. */
export const replacements = ({ max = 3, ...ask }) => answers(ask).get(ask.target.crn).slice(0, max);
/** What the page says when "Not in" was pressed. The class leaves every saved schedule. before: the student until then. */
export const offText = (o, before) => `${o.title} is off ${schedOf(o.t, before).list.filter((l) => l.picks.includes(o.crn)).length > 1 ? 'all your schedules' : 'your schedule'}`;
/** What keeps these classes from standing beside the kept ones, after the name of the class: "clashes with Evidence". '' when nothing does. */
function blocked(add, kept, plan) {
  const names = (l) => andList([...new Set(l.map((x) => x.title))]), hit = add.flatMap((o) => clashesWith(o, kept)), exam = add.flatMap((o) => examIssues([o, ...kept]).filter((e) => e.k === 'overlap' && (e.a === o || e.b === o)).map((e) => (e.a === o ? e.b : e.a))), n = load([...kept, ...add], plan);
  return { all: [...new Set([...hit, ...exam])], why: hit.length ? `clashes with ${names(hit)}` : exam.length ? `has its exam at the same time as ${names(exam)}` : n > MOST ? `would make ${n} units, over the maximum of ${MOST}` : '' };
}
/** Another section of the lost course is the nearest answer there is. Where one does not fit, why: ["The section with Bell clashes with Election Law"], and the one change that makes room: "... Business Organizations with Sanga leaves room for it". */
export function sectionsOut({ D, state, target }) {
  const t = target.t, lost = [target, ...halvesOf(target, state, D)], kept = picksOf(t, undefined, state).map(at(D, t)).filter((x) => x && !lost.includes(x)), sum = (o, l = kept) => load([...l, o], state.plan?.[t]), who = (o) => andList(o.prof.map(lastName)), names = (l) => andList(l.map((x) => x.title)); if (kept.some((x) => x.g === target.g)) return [];
  return D.byTerm.get(t).filter((o) => o.g === target.g && o !== target && !o.hid && marked(state, o) !== 'out').flatMap((o) => {
    const { all, why } = blocked([o], kept, state.plan?.[t]);
    if (!why) return [];
    // The one class in the way may have another section that leaves room. Where that one meets with a class too, this is said, because either one may matter more to the student.
    const rest = kept.filter((x) => x !== all[0]), turn = all.length === 1 && marked(state, all[0]) !== 'in' && D.byTerm.get(t).filter((x) => x.g === all[0].g && x !== all[0] && !x.hid && x.prof.length && marked(state, x) !== 'out' && fits(x, [o]) && sum(o, [...rest, x]) <= MOST)
      .map((x) => ({ x, off: rest.filter((y) => !fits(x, [y])) })).filter((y) => y.off.length < 2).sort((a, b) => a.off.length - b.off.length)[0], ask = o.en === 'permission' ? `. The section with ${who(o)} needs the professor’s permission` : '';
    return [`The section with ${who(o) || 'a professor not posted yet'} ${why}${turn ? `. ${turn.x.title} with ${who(turn.x)} leaves room for it${turn.off.length ? `, but clashes with ${names(turn.off)}` : ''}${ask}` : ''}`];
  });
}
// ---- backups: what the student would take in the place of a class. Kept with the schedule: sched[term].list[i].backup = {crn: crn}
const chosen = (s, o) => schedOf(o.t, s).list[schedOf(o.t, s).active].backup?.[o.crn];
/** add: the class to take in the place of o, or null for none. Called inside store.update. */
export function keepBackup(s, o, add) { const x = (s.sched[o.t] ??= schedOf(o.t, s)), l = x.list[x.active], b = { ...l.backup }; if (add) b[o.crn] = add.crn; else delete b[o.crn]; Object.keys(b).length ? (l.backup = b) : delete l.backup; }
/** The backup the student chose for o, {o, also}, while it still fits beside the other classes. null when there is none. */
export const backupOf = (o, state, D) => { const c = chosen(state, o); return (c && weigh({ D, state, target: o }).every.find((x) => x.o.crn === c)) || null; };
/** Its name with the professor, because another section of the lost course has the same title: "Evidence (Carter)". */
export const backupName = (o, D) => `${wholeOf(o, D).title}${o.prof.length ? ` (${andList(o.prof.slice(0, 2).map(lastName))})` : ''}`;
/** The one that was chosen and fits no more, or null. */
export const lapsed = (o, state, D) => { const c = chosen(state, o); return c && !backupOf(o, state, D) ? at(D, o.t)(c) ?? null : null; };
/** Why it fits no more, after its name: "clashes with Evidence", "would make 17 units, over the maximum of 16". */
export function whyLapsed(o, state, D) {
  const x = lapsed(o, state, D), t = o.t, lost = [o, ...halvesOf(o, state, D)], kept = picksOf(t, undefined, state).map(at(D, t)).filter((y) => y && !lost.includes(y)), twin = kept.find((y) => y.g === x?.g), mark = x && marked(state, x); if (!x) return '';
  if (twin) return twin === x ? 'is on your schedule already' : 'is a course on your schedule already'; if (mark === 'out') return 'is marked “Not in”'; if (mark === 'wait') return 'is waitlisted too';
  const { why } = blocked([x, ...missingPair(x, [], D).slice(0, 1)], kept, state.plan?.[t]), pre = missingPre(x, state, D); if (why) return why; if (state.interest?.[x.g] === 'no') return 'is a class you said no to'; if (repeatOf(x, state, D)) return 'is already taken';
  if (pre.length) return preText(x, pre, D).replace(/^./, (c) => c.toLowerCase()); const near = siblingOf(x.g, kept.map((y) => y.g), D); return near ? `covers the same subject as ${D.group.get(near).title}` : 'no longer fits';
}
/** What Backups and Bidding both ask replacements() with, so that they name the same classes: the answers in the builder, and the subject of the lost class. read: interests() of lib/interests.js. search: makeSearch(). Both may still be loading. */
export function askFor(target, { D, state, read, search }) {
  const wishes = state.prefs?.suggest?.own ?? {}, subjects = search?.subjects(), topics = read?.(wishes.about) ?? [], liked = new Map(); for (const { word, crns } of topics) for (const c of crns) if (!liked.has(c)) liked.set(c, word);
  for (const { word } of topics) { const s = underOf(word); if (s) for (const o of D.byTerm.get(target.t)) if (!liked.has(o.crn) && subjects?.get(o.g)?.some(([x]) => x === s)) liked.set(o.crn, word); } // "civil rights" is also every class that Courses has under that subject
  return { D, state, target, wishes, topics, liked, search, subjects, near: search?.alike([target.g]) };
}
/** How likely a class is to be missed: one on a waitlist first, then a seat that somebody gives, then one of few, then a room that was nearly full. */
export const chance = (o, D, state) => (bidsOf(state, o.t).status[o.crn] === 'wait' ? 9 : ({ clinic: 6, permission: 4, limited: 2 }[o.en] ?? 0) + Math.min(1, (lastSize(o, D)?.n ?? 40) / (o.cap ?? 150)));
/** What the week would be with `add` in the place of o: {state: the student with that schedule, says: [what differs, in short sentences]}. */
export function instead(o, add, { D, state }) {
  const t = o.t, next = swapped(state, D, o, add);
  const list = (s) => picksOf(t, undefined, s).map(at(D, t)).filter(Boolean), before = list(state), after = list(next), sum = (l) => totals(withUnits(l, state.plan?.[t]), state.plan?.[t]), a = sum(before), b = sum(after), range = (x) => (x.lo === x.hi ? `${x.lo}` : `${x.lo} to ${x.hi}`);
  // What is left when a class with only a place on a waitlist fails too.
  const mark = bidsOf(state, t).status, wait = after.filter((x) => mark[x.crn] === 'wait'), less = (l) => sum(l.filter((x) => !wait.includes(x))).hi, left = less(after), thin = wait.length > 0 && b.hi >= LEAST && left < LEAST && (left !== less(before) || range(a) !== range(b));
  const free = freeDays(before), now = freeDays(after), days = (l) => andList(l.map((d) => DAYS_LONG[d])), had = examDays(before), lost = free.filter((d) => !now.includes(d)), won = now.filter((d) => !free.includes(d));
  return { state: next, says: [range(a) !== range(b) && `${range(b)} units in all, not ${range(a)}${b.hi < LEAST ? `. At least ${LEAST} are needed` : ''}`, thin && `Only ${left} if you do not get ${andList(wait.filter((x) => !/fieldwork/i.test(x.title)).map((x) => x.title))} either`, won.length > 0 && `${days(won)} free`, lost.length > 0 && `Class on ${days(lost)} too`, ...examDays(after).filter((x) => !had.includes(x))].filter(Boolean) };
}
/** When there is no replacement: why, and what would make one fit. */
export function whyNone(ask) {
  const { D, state, target } = ask, { kept, units, tight, timed } = weigh(ask), mark = bidsOf(state, target.t).status;
  const ways = kept.filter((o) => mark[o.crn] !== 'in' && !/fieldwork/i.test(o.title)).map((o) => ({ o, n: weigh(ask, [o, ...halvesWith(o, kept)]).all.length, wait: mark[o.crn] === 'wait' })).filter((x) => x.n).sort((x, y) => y.wait - x.wait || y.n - x.n)[0];
  return `${tight ? `Your other classes make ${units} units, ${units >= MOST ? 'the maximum' : `and the maximum is ${MOST}`}.` : timed ? 'Every class you could add meets, or has its exam, at the same time as one of yours.' : 'No class is left that you could add.'}${ways ? ` Without ${ways.o.title}, ${ways.n === 1 ? 'one class' : `${ways.n} classes`} would fit.` : ''}`;
}
