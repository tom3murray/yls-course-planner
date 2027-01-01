// What a card of a plan says under its course, for someone else's plan (views/shared.js). The words come from the same functions as on the
// cards of My plan (notes in views/plan.js), in the same order, and "a shared plan says what My plan says" in tests/e2e/scenarios/print.mjs compares the two pages.
import { meets, seasonOf, termLabel } from './format.js';
import * as P from './planops.js';
import { catchesOf, nextCatch } from './catches.js';
import { dependsOn, paperRecord, repeats, tagFor, tooFew, VISIT_IF } from './requirements.js';
import { preNote } from './relations.js';
import { clashesWith } from './schedule.js';
import { whoIn } from './usual.js';

/** Said of work that has no professor or size to show. */
export const COUNTS_SHORT = { saw: 'Counts as Supervised Analytic Writing', sp: 'Counts as Substantial Paper', pr: 'Counts as professional responsibility', exp: 'Counts as experiential' };
/** What the student counts it for, for its card: '' where the rules do not let it (tagFor), or where its title says so. */
export const countsAs = (e) => { const t = COUNTS_SHORT[tagFor(e)]; return t && !t.endsWith(e.custom) ? t : ''; };
/** Two courses planned for one later term that met at the same time the last time that fall or spring was held, with the professors expected now: {short, long}, or null. Of such pairs half met at the same time again the year after, and of any two
 *  courses 1 in 13 (docs/FORECAST.md), so it is worth a warning and is no fact about the term. It speaks only when every class the student could expect of one overlaps every one of the other, and on the later of the two cards. */
export function metTogether(e, term, list, D) {
  if (!e.g || D.term.has(term) || term < D.next) return null; const s = seasonOf(term), at = [...D.term.keys()].filter((t) => seasonOf(t) === s).sort().at(-1);
  const then = (x) => { const g = D.group.get(x.g), names = x.prof ? [x.prof] : whoIn(g ?? { off: [] }, s, D, true)?.people.flatMap((y) => y.names) ?? [], l = g ? P.sections(x.g, at, D).filter((o) => o.prof.some((n) => names.includes(n))) : []; return l.every((o) => o.m?.length) ? l : []; };
  const mine = then(e), i = list.indexOf(e), other = mine.length > 0 && list.slice(0, i).find((x) => { const l = x.g && x.g !== e.g ? then(x) : []; return l.length > 0 && l.every((o) => clashesWith(o, mine).length === mine.length); }); if (!other) return null;
  const name = (x) => P.clinicName(P.titleOf(x, D)), when = (x) => [...new Set(then(x).map((o) => meets(o.m)))].join(' or ');
  return { short: `Same time as ${name(other)} in ${termLabel(at)}`, long: `In ${termLabel(at)} this course met ${when(e)}, and ${name(other)} met ${when(other)}. Times can change, but about half of such pairs meet at the same time again.` };
}
/** Said on the card of a repeated course, whose units are left out of the total (lib/requirements.js). */
export const REPEATS = (t) => `Repeats ${termLabel(t)}, so its units may not count`;
/** [{text, clash?}]: everything there is to say, the weightiest first. state: the plan that is read. */
export function cardNotes(e, term, state, D) {
  const room = term === 'room', first = term === state.profile.start && !state.profile.transfer, list = state.plan[term] ?? [], few = !room && !first && tooFew(e, term, state, D), less = few ? [{ text: few, clash: true, units: true }] : []; if (e.kind === 'visit' && term >= D.next) return [{ text: VISIT_IF }]; if (!e.g || first) return less;
  const o = term === D.next && P.offeringOf(e, term, D), says = o ? catchesOf(o, { D, state }) : [], only = o?.yl && says.find((x) => x.k === 'only');
  const last = room && !!state.profile.start && !P.termCodes(state, D).some((t) => t > D.next && !P.isAway(state, t)), c = P.conflict(e.g, room ? (last ? D.next : e.season) : term, e.prof, D, [], state), fit = c ? [{ text: only ? only.text : c.short, clash: true }] : [];
  if (room && last && P.sections(e.g, D.next, D).length) { const n = nextCatch(e.g, { D, state }); if (n) return [{ text: !c || (c.level === 'year' && n.closed) ? n.short : `${c.short}. ${n.short}`, clash: true }]; }
  if (room) { const r = !c && !last && rareWant(e, D, state); return r ? [{ text: r.short }] : fit; } if (c?.level === 'no') return fit;
  const alone = P.partners(e, term, D, list)[0]; if (alone) return [{ text: P.needsHalf(alone) }, ...fit];
  if (term === D.next && !e.crn) return [{ text: 'Choose a section' }]; if (!D.group.has(e.g)) return [{ text: 'No longer in the catalog' }, ...fit];
  const as = { ...P.listingOf(e, term, D), t: term }, out = [...fit, ...less], paper = ['saw', 'sp'].includes(e.tag), more = P.lacksTerm(state, e.g, term, D); if (more) out.push({ text: `Yearlong. Add ${termLabel(more)}` });
  const w = paper && term >= D.next && paperRecord(e.g, e.tag, D, { term, prof: e.prof, crn: e.crn }), said = w && ['no', 'some'].includes(w.v); if (said) out.push({ text: w.short });
  const rep = repeats(as, state, D); if (rep) out.push({ text: REPEATS(rep) });
  const on = dependsOn(e, term, state, D), asks = on?.k === 'in' && !(P.isFieldwork(e, term, D) && !P.partners(e, term, D, list).length) ? on.text ? [{ text: on.text, clash: !!on.late }] : [] : !said && paper && !few ? [{ text: askPaper(e.tag) }] : [];
  if (term <= D.next) return [...out, ...says.filter((x) => ['clash', 'two'].includes(x.k)).map((x) => ({ ...x, clash: true })), ...(c && only ? [] : asks), ...says.filter((x) => ['pre', 'exam', 'noexp'].includes(x.k))].map(({ text, clash }) => ({ text, clash }));
  const rare = !c && P.unsureIn(e.g, term, D, state), pre = preNote(as, state, D), met = metTogether(e, term, list, D); if (rare) out.push({ text: rare.short }); if (pre) out.push({ text: pre, clash: true }); if (met) out.push({ text: met.short, clash: true });
  return [...out, ...asks];
}
/** A card has one caution: what is wrong with the place first, else the weightiest. The window of the course has the others. */
export const oneNote = (l) => { const n = l.find((x) => x.clash) ?? l[0]; return n ? [n] : []; };
export const shownNotes = (...a) => oneNote(cardNotes(...a));
/** Said of a course marked for a paper, by the name of the paper, since a plan has two. */
export const askPaper = (tag) => `${tag === 'saw' ? 'Supervised Analytic Writing' : 'Substantial Paper'}, if the professor agrees`;
/** A course without a year that is rare in the semester it waits for, as its window says too: {short, long}, or null. For either semester both have to be. */
export function rareWant(e, D, state) {
  const both = e.season === 'either', l = (both ? ['fall', 'spring'] : [e.season]).map((s) => { const c = P.conflict(e.g, s, e.prof, D, [], state); return c ? both && c.level !== 'prof' && c : P.rareIn(e.g, s === 'fall' ? '209903' : '210001', D, state); }), x = l.every(Boolean) && l.find((y) => y.rare);
  return x ? { short: x.short, long: '' } : null;
}
