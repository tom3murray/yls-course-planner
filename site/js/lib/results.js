// What a student heard after bidding (In, Waitlisted, Not in). No DOM.
// A class marked "Not in" leaves `picks` and waits in `out` of the same schedule (state.sched[term].list[i].out), so nothing that reads the schedule counts it. lib/store.js keeps the two in step.
import { halvesWith } from './relations.js';
import { schedOf } from './store.js';
import { bidsOver, termOver } from './dates.js';

const bidsOf = (s, t) => ({ order: {}, done: {}, status: {}, skip: {}, swap: {}, ...s.bids?.[t] });
const at = (D, t) => (c) => D.offering.get(`${t}-${c}`);
/** Does the page ask how it went? From the day bidding is over, or usually is where we do not know it, until the term is over: what happened can be corrected after add/drop too, and for good where an answer was given. */
export const canAnswer = (s, t, today) => (bidsOver(t, today) && !termOver(t, today)) || Object.keys(bidsOf(s, t).status).length > 0;
/** The other half of a clinic, wherever the student has it: on the schedule, or off it with the same mark. */
export function halvesOf(o, s, D) {
  const l = schedOf(o.t, s).list[schedOf(o.t, s).active], all = new Set([...l.picks, ...(l.out ?? []), ...Object.keys(bidsOf(s, o.t).status)]);
  return halvesWith(o, [...all].map(at(D, o.t)).filter(Boolean));
}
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

/** What the page says when "Not in" was pressed. The class leaves every saved schedule. before: the student until then. */
export const offText = (o, before) => `${o.title} is off ${schedOf(o.t, before).list.filter((l) => l.picks.includes(o.crn)).length > 1 ? 'all your schedules' : 'your schedule'}`;
