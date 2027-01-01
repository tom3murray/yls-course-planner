// "Other rules" in My plan and in a shared plan: one plain sentence for each rule, with the student's own number beside it. Pure, no DOM. The counting is done in lib/requirements.js.
import { RULES as R } from './requirements.js';
import { andList, termLabel } from './format.js';
import { isAway, isTransfer, rangeText } from './planops.js';

const SAYS = {
  load: (i) => `Take ${R.min} to ${R.max} units in every term${i.first ? ' after the first' : ''}.`,
  terms: (i) => `Study law for at least ${i.need} fall or spring terms.`,
  first: (i) => `Take the ${i.need} units of first-term courses, all credit/fail.`,
  classroom: (i) => `Take at least ${i.need} units in regular classes and clinics.`,
  afterfirst: (i) => `Take at least ${i.need} units after your first term.`,
  graded: (i) => `Take at least ${i.need} graded units${/after the first/.test(i.title) ? ' after your first term' : ''}.`,
  graded2: (i) => `Take at least ${i.need} graded units in ${i.term ? termLabel(i.term) : 'your second term'}.`,
  writingdeadline: (i) => `Finish one of your two papers${i.due ? ` by ${i.due}` : ' before your next-to-last term'}.`,
  research: (i) => `At most ${i.need} units of supervised research, supervised reading and reading groups count.`,
  groups: (i) => `At most ${i.need} units of reading groups count.`,
  student: (i) => `At most ${i.need} units of journals, moot court and similar work count.`,
  outside: (i) => `At most ${i.need} units from outside the Law School count.`,
  language: (i) => `At most ${i.need} units of language classes count.`,
};
/** THE ONE ANSWER to "done, planned or open?", for the sign of every line and the word a screen reader says: done is finished, planned is not. A limit has no sign, because it is nothing to reach. */
export const LOOK = { done: 'Done', ontrack: 'Planned', short: 'Still needed', info: 'Within the limit', over: 'Over the limit', check: 'Ask the registrar' };
export const lookOf = (i) => (i.check || i.word === 'Check' ? 'check' : i.status);
/** {text: the rule, mine: the student's own number, why: what keeps it from being sure or met, met: whether it is kept}. i: an item of audit(), or termLoad(). */
export function ruleOf(i) {
  const n = i.have + i.planned, met = ['done', 'ontrack', 'info'].includes(i.status) && !i.unsure && i.word !== 'Possible' && !(i.id === 'writingdeadline' && i.status === 'ontrack' && !i.sure);
  const text = SAYS[i.id]?.(i) ?? `${i.title}.`; if (i.id === 'load') return { text, mine: i.mine, why: i.why, met };
  if (i.id === 'writingdeadline') return { text, mine: i.end ? termLabel(i.end) : met ? 'Done' : 'None yet', why: met || !i.end ? '' : i.status === 'short' ? 'Too late' : i.sure ? 'If the professor agrees' : 'Not certain', met };
  const open = i.status === 'ontrack' && n < i.need;
  return { text, mine: `${n} ${i.status === 'done' ? 'taken' : i.status === 'ontrack' && !open ? 'planned' : 'so far'}`, why: i.unsure ?? (i.status === 'over' ? `${n - i.need} over the limit` : i.free != null && !met ? `Room for ${i.free} more credit/fail ${i.free === 1 ? 'unit' : 'units'}` : ''), met };
}
/** What each empty term has to hold so that the degree is reached: ", so 13 to 14 units in each". gap: the units still missing. */
const pace = (n, gap) => { if (!(gap > 0)) return ''; const lo = Math.max(R.min, Math.floor(gap / n)), hi = Math.max(R.min, Math.ceil(gap / n)); return hi > R.max ? '' : `, so ${lo === hi ? lo : `${lo} to ${hi}`} units${n > 1 ? ' in each' : ''} to reach ${R.units}`; };
/** The rule of 12 to 16 units a term, as one more item of the checklist. terms: from audit(). Nothing is said of a finished term that the student's running total may cover. null without a term to judge. */
export function termLoad(state, D, terms, gap = 0) {
  const transfer = isTransfer(state), { start, credit } = state.profile, l = terms.filter((t) => !t.away && (transfer || t.code !== start) && (t.code >= D.next || (!credit?.units && t.hi > 0))); if (!start || !l.length) return null;
  const low = l.filter((t) => t.hi > 0 && t.hi < R.min), over = l.filter((t) => t.lo > R.max), empty = l.filter((t) => !t.hi), full = l.filter((t) => t.hi), name = (t) => termLabel(t.code), units = (t) => rangeText(t.lo, t.hi).replace('–', ' to ');
  const odd = [...low, ...over].sort((a, b) => a.code - b.code), why = [odd.length > 2 ? `${odd.length} terms are ${!over.length ? 'under' : !low.length ? 'over' : 'not within'} ${!over.length ? R.min : !low.length ? R.max : 'this'}` : andList(odd.map((t) => `${name(t)} has ${units(t).replace(/ units?$/, '')}`)), empty.length > 0 && (empty.length > 1 ? `${empty.length} terms are empty` : `${name(empty[0])} is empty`) + pace(empty.length, gap)].filter(Boolean).join('. ');
  const lo = Math.min(...full.map((t) => t.lo)), hi = Math.max(...full.map((t) => t.hi)), need = (t) => (!t.hi ? `needs at least ${R.min}` : low.includes(t) ? `${units(t)}, ${R.min - t.hi} more needed` : over.includes(t) ? `${units(t)}, ${t.lo - R.max} too many` : units(t));
  return { id: 'load', title: 'Units in each term', need: R.min, have: 0, planned: 0, first: !transfer, status: why ? 'short' : l.every((t) => t.code < D.next) ? 'done' : 'ontrack', why, mine: !full.length ? 'None yet' : lo === hi ? String(lo) : `${lo} to ${hi}`,
    text: `Every term needs ${R.min} to ${R.max} units${transfer ? '' : ', except the first'}. That includes the last one, and a full term does not make another one shorter. Anything else needs the registrar’s approval.`, list: l.map((t) => `${name(t)}: ${need(t)}`) };
}
