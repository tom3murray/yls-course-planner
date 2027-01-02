// Classes on next semester's schedule without a confirmed seat ("Waitlisted", or no answer while another class has one), and the student without them. Pure, no DOM.
// The one answer for the Schedule page, My plan and paper, so that none calls a rule met that rests on a seat nobody has.
import { isAway, effectiveTerm, maxUnits, totalUnits, LOW } from './planops.js';
import { totals, withUnits, waitWords } from './schedule.js';
import { lineOf } from './filters.js';
import { picksOf, schedOf } from './store.js';
import { andList } from './format.js';

export function waitlisted(state, D) {
  const t = D.next, mark = state.bids?.[t]?.status ?? {};
  return picksOf(t, undefined, state).filter((c) => mark[c] === 'wait').map((c) => D.offering.get(`${t}-${c}`)).filter(Boolean);
}
/** ", 3 of them waitlisted" after the units of next semester on another page. */
export const waitText = (state, D, t) => waitWords({ ...totals(withUnits(waitlisted(state, D), state.plan[D.next], state.bids[D.next]?.status)), ...t });
/** The same student without those classes. */
function without(state, D, gone) {
  const t = D.next, x = schedOf(t, state), crns = new Set(gone.map((o) => o.crn)), gs = new Set(gone.map((o) => o.g));
  return { ...state, sched: { ...state.sched, [t]: { ...x, list: x.list.map((l, i) => (i === x.active ? { ...l, picks: l.picks.filter((c) => !crns.has(c)) } : l)) } },
    plan: { ...state.plan, [t]: (state.plan[t] ?? []).filter((e) => !crns.has(e.crn) && !(gs.has(e.g) && !e.crn)) } };
}
/** The same student without the classes that the catalog took down: nobody has a seat in those, whatever the schedule still holds. */
export function listed(state, D) { const gone = picksOf(D.next, undefined, state).filter((c) => !D.offering.has(`${D.next}-${c}`)); return gone.length ? without(state, D, gone.map((crn) => ({ crn, g: 0 }))) : state; }
/** Is this class marked In? The mark stays with the number, so it counts for nothing once the school gave that number to another course, until the student answers what Schedule asks. */
export function isIn(state, D, c) { const t = D.next, was = state.sched?.[t]?.other?.[c], o = was && D.offering.get(`${t}-${c}`); return state.bids?.[t]?.status?.[c] === 'in' && !(o && D.group.get(was)?.id !== o.g); }
/** The classes without a confirmed seat: those on a waitlist, and, once one is marked In, whatever is not. Before that the student has not said, so nothing else is called unsure. */
export function unsure(state, D) {
  const t = D.next, mark = state.bids?.[t]?.status ?? {}, l = picksOf(t, undefined, state); const some = l.some((c) => mark[c] === 'in');
  return l.filter((c) => (some ? !isIn(state, D, c) : mark[c] === 'wait')).map((c) => D.offering.get(`${t}-${c}`)).filter(Boolean);
}
/** The student with the confirmed seats alone, {state, short, text}: what the needs of the term are counted by. text: "Your confirmed seats make 4 of at least 12 units." null while nothing is unsure. */
export function confirmed(state, D) {
  state = listed(state, D); const t = D.next, gone = unsure(state, D); if (!gone.length || isAway(state, t)) return null;
  const s = without(state, D, gone), of = (x) => { const e = effectiveTerm(x, t, D).entries; return [totalUnits(e, t, D), maxUnits(e, t, D)]; }, [lo, hi] = of(s), short = hi < LOW, own = (s.plan[t] ?? []).some((e) => !e.g && e.u), some = picksOf(t, undefined, state).some((c) => isIn(state, D, c)), n = lo === hi ? lo : `${lo} to ${hi}`;
  return { state: s, short, some, text: !some && picksOf(t, undefined, s).length ? `Without ${names(gone, D).length > 1 ? 'the classes you are' : 'the class you are'} waitlisted for, you have ${n}${short ? ` of at least ${LOW}` : ''} units.` : !picksOf(t, undefined, s).length && !own ? 'You have no confirmed seat yet.' : `Your confirmed seats${own ? ' and other work' : ''} make ${n}${short && of(state)[1] >= LOW ? ` of at least ${LOW} units` : hi === 1 ? ' unit' : ' units'}.` };
}
// A clinic once.
const names = (l, D) => l.filter((o) => { const x = lineOf(o, D); return x === o || !l.includes(x); }).map((o) => o.title.replace(/:? *\bseminar$/i, ''));
/** For whoever reads a schedule on paper or from a link, and might take it for an enrollment. */
export const PLAN_ONLY = 'A plan, not proof of a seat in any class.';
/** The same for the student's own page on paper, which knows their answers. '' when every seat is confirmed. */
export const seatNote = (state, D) => { const t = D.next, l = picksOf(t, undefined, state), mark = state.bids?.[t]?.status ?? {}, open = names(unsure(state, D), D), all = names(l.map((c) => D.offering.get(`${t}-${c}`)).filter(Boolean), D).length; return !all ? '' : open.length && !l.some((c) => mark[c] === 'in') && open.length < all ? `${PLAN_ONLY} Waitlisted for ${andList(open)}.` : open.length ? `No confirmed seat yet in ${open.length === all ? 'any class' : open.length < 3 ? andList(open) : `${open.length} of ${all} classes`}.` : l.some((c) => mark[c]) ? '' : PLAN_ONLY; };
