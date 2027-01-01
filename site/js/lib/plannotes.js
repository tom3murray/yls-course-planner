// What a card of a plan says under its course, for someone else's plan (views/shared.js). The words come from the same functions as on the
// cards of My plan (notes in views/plan.js), in the same order, and "a shared plan says what My plan says" in tests/e2e/scenarios/print.mjs compares the two pages.
import { termLabel } from './format.js';
import * as P from './planops.js';
import { catchesOf, nextCatch } from './catches.js';
import { dependsOn, paperRecord } from './requirements.js';
import { missingPre, preText, repeatOf } from './relations.js';

/** Said of work that has no professor or size to show. */
export const COUNTS_SHORT = { saw: 'Counts as Supervised Analytic Writing', sp: 'Counts as Substantial Paper', pr: 'Counts as professional responsibility', exp: 'Counts as experiential' };
/** [{text, clash?}]: the weightiest, and every trouble with the semester. state: the plan that is read. */
export function cardNotes(e, term, state, D) {
  const room = term === 'room', first = term === state.profile.start && !state.profile.transfer, list = state.plan[term] ?? []; if (!e.g || first) return [];
  const o = term === D.next && P.offeringOf(e, term, D), says = o ? catchesOf(o, { D, state }) : [], only = o?.yl && says.find((x) => x.k === 'only');
  const last = room && !!state.profile.start && !P.termCodes(state, D).some((t) => t > D.next && !P.isAway(state, t)), c = P.conflict(e.g, room ? (last ? D.next : e.season) : term, e.prof, D, [], state), fit = c ? [{ text: only ? only.text : c.short, clash: true }] : [];
  if (room && last && P.sections(e.g, D.next, D).length) { const n = nextCatch(e.g, { D, state }); if (n) return [{ text: !c || (c.level === 'year' && n.closed) ? n.short : `${c.short}. ${n.short}`, clash: true }]; }
  if (room || c?.level === 'no') return fit;
  const alone = P.isFieldwork(e, term, D) && P.partners(e, term, D, list)[0]; if (alone) return [{ text: 'Needs its seminar' }, ...fit];
  if (term === D.next && !e.crn) return [{ text: 'Choose a section' }]; if (!D.group.has(e.g)) return [{ text: 'No longer in the catalog' }, ...fit];
  const as = { ...P.listingOf(e, term, D), t: term }, out = [...fit], paper = ['saw', 'sp'].includes(e.tag), more = P.lacksTerm(state, e.g, term, D); if (more) out.push({ text: `Yearlong. Add ${termLabel(more)}` });
  const w = paper && term >= D.next && paperRecord(e.g, e.tag, D, { term, prof: e.prof, crn: e.crn }), said = w && ['no', 'some'].includes(w.v); if (said) out.push({ text: w.short });
  const rep = repeatOf(as, state, D); if (rep && !D.group.get(e.g).yl) out.push({ text: `Repeats ${termLabel(rep)}` });
  const on = dependsOn(e, term, state, D), asks = on?.k === 'in' && !(P.isFieldwork(e, term, D) && !P.partners(e, term, D, list).length) ? on.text ? [{ text: on.text, clash: !!on.late }] : [] : !said && paper ? [{ text: 'Paper, if the professor agrees' }] : [];
  if (term <= D.next) return [...out, ...says.filter((x) => x.k === 'clash').map((x) => ({ ...x, clash: true })), ...(c && only ? [] : asks), ...says.filter((x) => ['pre', 'exam', 'noexp'].includes(x.k))].map(({ text, clash }) => ({ text, clash }));
  const rare = !c && P.unsureIn(e.g, term, D, state), pre = missingPre(as, state, D); if (rare) out.push({ text: rare.short }); if (pre.length) out.push({ text: preText(as, pre, D) });
  return [...out, ...asks];
}
export const shownNotes = (...a) => cardNotes(...a).filter((n, k) => !k || n.clash);
