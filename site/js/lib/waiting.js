// Classes on next semester's schedule that the student has only a place in line for (marked "Waitlisted"), and what the term would lack without them. Pure, no DOM.
// The one answer for the Schedule page and My plan, so that neither calls a rule met that rests on a waitlist.
import { audit } from './requirements.js';
import { isAway, effectiveTerm, maxUnits, LOW } from './planops.js';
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
/** "Without Evidence, you need 4 more units this term." '' when nothing waits, or when the term holds without it. */
export function ifNotIn(state, D) {
  const gone = waitlisted(state, D); if (!gone.length || isAway(state, D.next)) return '';
  const s = without(state, D, gone), units = (x) => maxUnits(effectiveTerm(x, D.next, D).entries, D.next, D), all = units(state), sure = units(s), short = all >= LOW ? Math.max(0, LOW - sure) : 0;
  const name = `Without ${andList(gone.filter((o) => { const l = lineOf(o, D); return l === o || !gone.includes(l); }).map((o) => o.title.replace(/: seminar$/i, '')))}, `;
  const a = state.profile?.start ? audit(state, D) : null, b = a && audit(s, D), at = (x) => x.items.find((i) => i.id === 'graded2' && i.term === D.next), lack = a && at(a) && at(a).status !== 'short' && at(b)?.status === 'short' ? at(b).need - at(b).have - at(b).planned : 0;
  const more = (k, kind = '') => `${k} more ${kind}unit${k === 1 ? '' : 's'}`;
  if (short || lack) return lack >= short ? `${name}you need ${more(lack, 'graded ')} this term.` : `${name}you need ${more(short)} this term${lack ? `, at least ${lack} of them graded` : ''}.`;
  return a?.headline?.tone === 'ok' && b.headline?.tone !== 'ok' ? `${name}something you need to graduate is missing.` : '';
}
