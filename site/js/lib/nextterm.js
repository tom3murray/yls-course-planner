// Next semester is one thing, shown in two places. Its courses ARE the active schedule on the Next semester page.
// plan[D.next] only keeps what a schedule cannot hold: own items, courses without a chosen section, units and what a course counts for.
// An entry with live: 1 has been in the schedule. If its section is gone from there, the student took it out.
import * as P from './planops.js';
import { offSeat, schedOf, UNDECIDED } from './store.js';

export const { readNext } = P;
export function writeNext(s, D, list) { // call inside store.update
  const t = D.next, new_ = !s.sched[t], sc = (s.sched[t] ??= schedOf(t, s)), slot = sc.list[sc.active], known = (c) => D.offering.has(`${t}-${c}`), was = s.plan[t] ?? [];
  const l = list.map(({ live, ...e }) => {
    if (e.crn && !known(e.crn) && slot.picks.includes(e.crn)) return { ...e, live: 1 }; // left the catalog: only the student replaces or removes it
    const o = P.offeringOf(e, t, D); if (!o) return e;
    const x = { ...e, crn: o.crn, live: 1 }; if (!o.u2) delete x.u; return x; });
  slot.picks = [...new Set([...slot.picks.filter((c) => !known(c)), ...l.filter((e) => e.live).map((e) => e.crn)])];
  // What the student noted about a class that is only on another of their schedules, or that they did not get, waits here until that one is open again.
  const wait = was.filter((e) => e.live && (e.tag || e.u != null) && !slot.picks.includes(e.crn) && sc.list.some((x) => x.picks.includes(e.crn) || x.out?.includes(e.crn)));
  if (wait.length || l.some((e) => !e.live || e.tag || e.u != null || e.from || !known(e.crn))) s.plan[t] = [...l, ...wait]; else delete s.plan[t];
  if (new_ && !slot.picks.length) delete s.sched[t]; // an empty schedule is nobody's choice
}
// Brings both places together. Changes nothing when they already agree.
export function settle(s, D) {
  if (!s.plan[D.next]?.length || P.isAway(s, D.next) || (s.profile.start && !P.termCodes(s, D).includes(D.next)) || s.sched[D.next]?.done) return; // done: this page has an older course list, and the term is over
  writeNext(s, D, readNext(s, D));
}
export const entriesOf = (s, term, D) => (term === D.next && !P.isAway(s, term) ? readNext(s, D) : P.effectiveTerm(s, term, D).entries);
// Electives not chosen yet hold the units of a later term. Whatever is added there, from any page, takes its units from them, and two of them in one term are one.
function hold(l, had, term, D) {
  const is = (e) => !e.g && e.custom === UNDECIDED, units = (x) => P.totalUnits(x.filter((e) => !is(e)), term, D), of = (x) => x.filter(is).reduce((n, e) => n + (+e.u || 0), 0), block = l.find(is); if (!block) return;
  const key = (e) => e.g ?? e.custom, more = l.filter((e) => !is(e) && !had.some((x) => key(x) === key(e))).length > 0, was = of(had), now = of(l), u = was && now === was && more ? Math.max(0, was - Math.max(0, units(l) - units(had))) : now;
  l.splice(0, l.length, ...l.filter((e) => !is(e) || (e === block && u > 0))); block.u = u;
}
// Change the entries of one term. What a term held that has begun is a fact, so it changes in every alternative plan. What My plan still asks about it stays asked, unless it is on the list now.
export function edit(s, term, D, fn) {
  const l = structuredClone(entriesOf(s, term, D)), had = structuredClone(l); fn(l); const away = P.isAway(s, term); if (term > D.next) hold(l, had, term, D); if (term >= D.next && away) l.push(...(s.plan[term] ?? []).filter((e) => ![...had, ...l].some((x) => same(x, e)))); // what is saved in a term away does not show, and stays
  if (term === D.next && !away) { writeNext(s, D, l); return offSeat(s, term, had.map((e) => e.crn).filter(Boolean)); }
  if (term >= D.next) { const gone = had.filter((e) => e.live && e.crn && !l.some((x) => x.crn === e.crn)).map((e) => e.crn), x = s.sched[term]; if (x && gone.length) x.list[x.active].picks = x.list[x.active].picks.filter((c) => !gone.includes(c)); return void (s.plan[term] = l); } // on a page with an older list, a class can be on a schedule that it does not show
  for (const e of l) { const a = !had.some((x) => same(x, e)) && P.askedIn(s, term, D).find((x) => same(x, e)); if (!a) continue; if (a.tag) e.tag ??= a.tag; if (a.gr) e.gr ??= a.gr; if (a.u != null && (!a.crn || !e.crn || a.crn === e.crn)) e.u ??= a.u; } // typed in or pasted instead of answered: what was noted stays
  const done = s.sched[term]?.done, in_ = (x, e) => x.find((y) => !y.g && y.custom === e.custom), alike = (a, b) => JSON.stringify(a) === JSON.stringify(b);
  const open = (e) => !l.some((x) => same(x, e)), asks = P.askedIn(s, term, D).filter(open).map((e) => ({ ...e, ask: 1 })), rest = (p) => (p[term] ?? []).filter((e) => e.ask && open(e));
  const x = (s.sched[term] ??= schedOf(term, s)), slot = x.list[x.active], crns = l.filter((e) => e.crn && D.offering.has(`${term}-${e.crn}`)).map((e) => e.crn), held = [...crns, ...asks.map((e) => e.crn)];
  if (x.list.some((y) => y.picks.length)) slot.picks = [...new Set([...slot.picks.filter((c) => !D.offering.has(`${term}-${c}`) || held.includes(c)), ...crns])]; // its week shows what was taken
  s.plan[term] = [...l, ...asks]; x.done = 1;
  (s.plans?.list ?? []).forEach((p, i) => { if (i === s.plans.active || !p.plan) return; const o = (p.plan[term] ?? (done ? [] : l)).filter((e) => !e.ask); // the classes are the same in every version; of the own work, only what this change was about
    p.plan[term] = structuredClone([...l.flatMap((e) => (e.g || !in_(had, e) ? e : !in_(o, e) ? [] : alike(e, in_(had, e)) ? in_(o, e) : e)), ...o.filter((e) => !e.g && !in_(had, e) && !in_(l, e)), ...(done ? rest(p.plan) : structuredClone(asks))]); });
}
const same = (a, b) => (b.g ? a.g === b.g : !a.g && a.custom === b.custom && a.kind === b.kind);
/** The answer to "Which did you take?" for some of what was asked. It holds in every plan. */
export function answer(s, term, D, list, yes) {
  const asked = P.askedIn(s, term, D), hit = (x, e) => same(x, e) && (!x.crn || !e.crn || x.crn === e.crn || !asked.some((y) => same(y, e) && y.crn === x.crn)); // of two sections, the one that was meant
  const was = asked.filter((e) => list.some((x) => hit(x, e))).map((e) => { const crn = list.find((x) => hit(x, e)).crn; if (crn && e.crn && crn !== e.crn) { const { u, ...own } = e; return { ...own, crn }; } const l = !e.crn && e.g ? P.sections(e.g, term, D) : []; return l.length === 1 ? { ...e, crn: l[0].crn } : e; });
  if (P.isAway(s, term)) { for (const p of [s.plan, ...(s.plans?.list ?? []).map((x) => x.plan)]) if (p?.[term]) p[term] = p[term].flatMap((e) => (!list.some((x) => same(x, e)) ? [e] : yes ? [(({ ask, ...x }) => x)(e)] : [])); { const x = (s.sched[term] ??= schedOf(term, s)); if (!x.done) x.done = x.away = 1; } return; } // credit from another school
  edit(s, term, D, (l) => { if (yes) l.push(...was.map(({ ask, ...e }) => e)); });
  if (!yes) { const x = s.sched[term], l = x.list[x.active]; l.picks = l.picks.filter((c) => !was.some((e) => e.crn === c)); } // off the week of that term too
  if (!yes) for (const p of [s.plan, ...(s.plans?.list ?? []).map((x) => x.plan)]) if (p?.[term]) p[term] = p[term].filter((e) => !(e.ask && list.some((x) => hit(x, e))));
}
export const whole = (s, terms, D) => ({ ...s, plan: { ...s.plan, ...Object.fromEntries(terms.map((t) => [t, entriesOf(s, t, D)])) } }); // for helpers that read state.plan
