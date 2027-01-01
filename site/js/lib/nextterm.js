// Next semester is one thing, shown in two places. Its courses ARE the active schedule on the Next semester page.
// plan[D.next] only keeps what a schedule cannot hold: own items, courses without a chosen section, units and what a course counts for.
// An entry with live: 1 has been in the schedule. If its section is gone from there, the student took it out.
import * as P from './planops.js';
import { schedOf } from './store.js';

export const { readNext } = P;
export function writeNext(s, D, list) { // call inside store.update
  const t = D.next, sc = (s.sched[t] ??= schedOf(t, s)), slot = sc.list[sc.active], known = (c) => D.offering.has(`${t}-${c}`), was = s.plan[t] ?? [];
  const l = list.map(({ live, ...e }) => {
    if (e.crn && !known(e.crn) && slot.picks.includes(e.crn)) return { ...e, live: 1 }; // left the catalog: only the student replaces or removes it
    const o = P.offeringOf(e, t, D); if (!o) return e;
    const x = { ...e, crn: o.crn, live: 1 }; if (!o.u2) delete x.u; return x; });
  slot.picks = [...new Set([...slot.picks.filter((c) => !known(c)), ...l.filter((e) => e.live).map((e) => e.crn)])];
  // What the student noted about a class that is only on another of their schedules, or that they did not get, waits here until that one is open again.
  const wait = was.filter((e) => e.live && (e.tag || e.u != null) && !slot.picks.includes(e.crn) && sc.list.some((x) => x.picks.includes(e.crn) || x.out?.includes(e.crn)));
  if (wait.length || l.some((e) => !e.live || e.tag || e.u != null || e.from)) s.plan[t] = [...l, ...wait]; else delete s.plan[t];
}
// Brings both places together. Changes nothing when they already agree.
export function settle(s, D) {
  if (!s.plan[D.next]?.length || P.isAway(s, D.next)) return;
  writeNext(s, D, readNext(s, D));
}
export const entriesOf = (s, term, D) => (term === D.next && !P.isAway(s, term) ? readNext(s, D) : P.effectiveTerm(s, term, D).entries);
// Change the entries of one term. Finished terms are facts, so they change in every alternative plan.
export function edit(s, term, D, fn) {
  const l = structuredClone(entriesOf(s, term, D)); fn(l);
  if (term === D.next) return writeNext(s, D, l);
  s.plan[term] = l; if (term < D.next && s.sched[term]) s.sched[term].done = 1;
  if (term < D.next) (s.plans?.list ?? []).forEach((p, i) => { if (i !== s.plans.active && p.plan) p.plan[term] = structuredClone(l); });
}
export const whole = (s, terms, D) => ({ ...s, plan: { ...s.plan, ...Object.fromEntries(terms.map((t) => [t, entriesOf(s, t, D)])) } }); // for helpers that read state.plan
