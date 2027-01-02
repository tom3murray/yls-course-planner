// What a card of a plan says under its course, for someone else's plan (views/shared.js). The words come from the same functions as on the
// cards of My plan (notes in views/plan.js), in the same order, and "a shared plan says what My plan says" in tests/e2e/scenarios/print.mjs compares the two pages.
import { meets, seasonOf, termLabel } from './format.js';
import * as P from './planops.js';
import { catchesOf, nextCatch } from './catches.js';
import { dependsOn, paperRecord, repeats, tagFor, tooFew, VISIT_IF } from './requirements.js';
import { preNote } from './relations.js';
import { clashesWith } from './schedule.js';

/** Said of work that has no professor or size to show. */
export const COUNTS_SHORT = { saw: 'Marked as Supervised Analytic Writing', sp: 'Marked as Substantial Paper', pr: 'Marked as professional responsibility', exp: 'Marked as experiential' };
/** What the student counts it for, for its card: '' where the rules do not let it (tagFor), or where its title says so. */
export const countsAs = (e) => { const t = COUNTS_SHORT[tagFor(e)]; return t && !t.endsWith(e.custom) ? t : ''; };
/** Two courses planned for one later term that met at the same time the last time that fall or spring was held: {short, long}, or null. It is no fact about the term, but worth a word.
 *  It speaks only when every class of one, or of the professor hoped for, overlapped every one of the other, and on the later of the two cards. */
export function metTogether(e, term, list, D) {
  if (!e.g || D.term.has(term) || term < D.next) return null; const s = seasonOf(term), at = [...D.term.keys()].filter((t) => seasonOf(t) === s).sort().at(-1);
  const then = (x) => { const all = D.group.has(x.g) ? P.sections(x.g, at, D) : [], l = x.prof ? all.filter((o) => o.prof.includes(x.prof)) : all; return l.every((o) => o.m?.length) ? l : []; };
  const mine = then(e), i = list.indexOf(e), other = mine.length > 0 && list.slice(0, i).find((x) => { const l = x.g && x.g !== e.g ? then(x) : []; return l.length > 0 && l.every((o) => clashesWith(o, mine).length === mine.length); }); if (!other) return null;
  const name = (x) => P.clinicName(P.titleOf(x, D)), when = (x) => [...new Set(then(x).map((o) => meets(o.m)))].join(' or ');
  return { short: `Same time as ${name(other)} in ${termLabel(at)}`, long: `In ${termLabel(at)} this course met ${when(e)}, and ${name(other)} met ${when(other)}. Times can change.` };
}
/** Said on the card of a repeated course, whose units are left out of the total (lib/requirements.js). */
export const REPEATS = (t) => `Repeats ${termLabel(t)}, so its units may not count`;
/** [{text, clash?}]: everything there is to say, the weightiest first. state: the plan that is read. */
export function cardNotes(e, term, state, D) {
  const room = term === 'room', first = term === state.profile.start && !state.profile.transfer, list = state.plan[term] ?? [], few = !room && !first && tooFew(e, term, state, D), less = few ? [{ text: few, clash: true, units: true }] : []; if (e.kind === 'visit' && term >= D.next) return [{ text: VISIT_IF }]; if (!e.g || first) return less;
  const o = term === D.next && P.offeringOf(e, term, D), says = o ? catchesOf(o, { D, state }) : [], only = o?.yl && says.find((x) => x.k === 'only');
  const last = room && !!state.profile.start && !P.termCodes(state, D).some((t) => t > D.next && !P.isAway(state, t)), c = P.conflict(e.g, room ? (last ? D.next : e.season) : term, e.prof, D, [], state), fit = c ? [{ text: only ? only.text : c.short, clash: true }] : [];
  if (room && last && P.sections(e.g, D.next, D).length) { const n = nextCatch(e.g, { D, state }); if (n) return [{ text: !c || (c.level === 'year' && n.closed) ? n.short : `${c.short}. ${n.short}`, clash: true }]; }
  if (room) { const r = !c && !last && notLately(e, D, state); return r ? [{ text: r.short }] : fit; } if (c?.level === 'no') return fit;
  const alone = P.partners(e, term, D, list)[0]; if (alone) return [{ text: P.needsHalf(alone) }, ...fit];
  if (!D.group.has(e.g)) return [{ text: P.LOST }]; if (term === D.next && !e.crn) return [{ text: 'Choose a section' }]; if (P.noUnits(e, term, D)) less.push({ text: P.NO_UNITS });
  const as = { ...P.listingOf(e, term, D), t: term }, out = [...fit, ...less], paper = ['saw', 'sp'].includes(e.tag), more = P.lacksTerm(state, e.g, term, D); if (more) out.push({ text: `Yearlong. Add ${termLabel(more)}` });
  const w = paper && term >= D.next && paperRecord(e.g, e.tag, D, { term, prof: e.prof, crn: e.crn }), said = w && ['no', 'some'].includes(w.v); if (said) out.push({ text: w.short });
  const rep = repeats(as, state, D); if (rep) out.push({ text: REPEATS(rep) });
  const on = dependsOn(e, term, state, D), asks = on?.k === 'in' && !(P.isFieldwork(e, term, D) && !P.partners(e, term, D, list).length) ? on.text ? [{ text: on.text, clash: !!on.late }] : [] : !said && paper && !few ? [{ text: askPaper(e.tag) }] : [];
  if (term <= D.next) return [...out, ...says.filter((x) => ['clash', 'two'].includes(x.k)).map((x) => ({ ...x, clash: true })), ...says.filter((x) => x.k === 'differs'), ...(c && only ? [] : asks), ...says.filter((x) => ['pre', 'exam', 'noexp', 'unk'].includes(x.k))].map(({ text, clash }) => ({ text, clash }));
  const rare = !c && P.unsureIn(e.g, term, D, state), pre = preNote(as, state, D), met = metTogether(e, term, list, D); if (rare) out.push({ text: rare.short }); if (pre) out.push({ text: pre, clash: true }); if (met) out.push({ text: met.short, clash: true });
  return [...out, ...asks];
}
/** A card has one caution: what is wrong with the place first, else the weightiest. The window of the course has the others. */
export const oneNote = (l) => { const n = l.find((x) => x.clash) ?? l[0]; return n ? [n] : []; };
export const shownNotes = (...a) => oneNote(cardNotes(...a));
/** Said of a course marked for a paper, by the name of the paper, since a plan has two. */
export const askPaper = (tag) => `${tag === 'saw' ? 'Supervised Analytic Writing' : 'Substantial Paper'}, if the professor agrees`;
/** A course that may be taken in either semester and has run in neither lately: {short, long}, or null. */
export function notLately(e, D, state) {
  const l = e.season === 'either' ? ['fall', 'spring'].map((s) => P.conflict(e.g, s, null, D, [], state)) : []; return l.length && l.every((c) => c?.level === 'season') ? { short: 'Has not run in the last 2 years', long: '' } : null;
}
