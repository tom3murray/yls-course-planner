// The rules that go by units, in My plan and in a shared plan: what each asks, with the student's own number beside it. Pure, no DOM. The counting is done in lib/requirements.js.
import { RULES as R } from './requirements.js';
import { andList, termLabel } from './format.js';
import { termOver } from './dates.js';
import { addOver } from './bids.js';
import { unsure } from './waiting.js';
import { inTotal, isTransfer, maxUnits, rangeText, totalUnits } from './planops.js';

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
  visit: (i) => `At most ${i.need} units from another law school count.`,
};
/** THE ONE ANSWER to "done, planned or open?", for the sign of every line and the word a screen reader says: done is finished, planned is not. A limit has no sign, because it is nothing to reach. */
export const LOOK = { done: 'Done', ontrack: 'Planned', short: 'Still needed', info: 'Within the limit', over: 'Over the limit', check: 'Ask the registrar' };
export const lookOf = (i) => (i.check || i.word === 'Check' ? 'check' : i.status);
/** {text: the rule, mine: the student's own number, why: what keeps it from being sure or met, met: whether it is kept}. i: an item of audit(), or termLoad(). */
export function ruleOf(i) {
  const n = i.have + i.planned, met = ['done', 'ontrack', 'info'].includes(i.status) && !i.unsure && i.word !== 'May count' && !(i.id === 'writingdeadline' && i.status === 'ontrack' && !i.sure);
  const text = SAYS[i.id]?.(i) ?? `${i.title}.`; if (i.id === 'load') return { text, mine: i.mine, why: i.why, met };
  if (i.id === 'writingdeadline') return { text, mine: i.end ? termLabel(i.end) : met ? 'Done' : 'None yet', why: met || !i.end ? '' : i.status === 'short' ? 'Too late' : i.sure ? 'If the professor agrees' : 'Not certain', met };
  const open = i.status === 'ontrack' && n < i.need;
  return { text, mine: `${n} ${i.status === 'done' ? 'taken' : i.status === 'ontrack' && !open ? 'planned' : 'so far'}`, why: i.unsure ?? (i.status === 'over' ? `${n - i.need} over the limit` : i.free != null && !met ? `Room for ${i.free} more credit/fail ${i.free === 1 ? 'unit' : 'units'}` : ''), met };
}
/** "Unit limits": always the same few, in this order, so that none comes as a surprise. A limit that is broken stands among the requirements instead. */
export const LIMITS = ['load', 'classroom', 'research', 'groups', 'student', 'outside', 'language', 'visit'];
const SHORT = { load: (i) => `${R.min} to ${R.max} units in each term${i.first ? ' after the first' : ''}`, classroom: (i) => `At least ${i.need} units in regular classes and clinics`, research: (i) => `At most ${i.need} units of supervised work and reading groups`, groups: (i) => `At most ${i.need} units of reading groups`, student: (i) => `At most ${i.need} units of journals and moot court`, outside: (i) => `At most ${i.need} units outside the Law School`, language: (i) => `At most ${i.need} units of language classes`, visit: (i) => `At most ${i.need} units at another law school` };
/** A line of that list: {text, mine}. */
export const limitOf = (i) => ({ text: SHORT[i.id](i), mine: i.id === 'load' ? i.mine : `${i.have + i.planned}`, why: i.id === 'load' ? i.why : i.unsure ?? '' });
/** THE ONE ANSWER to "how much can I still take credit/fail?": {line, long}. i: the graded units of audit(). '' when they are all taken: then it does not matter any more. */
export function creditFail(i) {
  const n = i.have + i.planned, u = (k) => `${k} ${k === 1 ? 'unit' : 'units'}`; if (i.status === 'done') return { line: '', long: `You have taken ${u(i.have)} graded, and ${i.need} are needed. The rest may be credit/fail.` };
  if (i.unknown) return { line: 'Say how many of your finished units were graded', long: `At least ${i.need} units must be graded. We cannot tell how many you have until you add how many of your finished units were graded.` };
  const rule = `Of your ${i.of} units${/after the first/.test(i.title) ? ' after the first term' : ''}, at least ${i.need} must be graded${i.second ? `, ${R.graded2} of them in the second term` : ''}. That leaves room for ${i.of - i.need} credit/fail.`, used = i.cf ? ` Your plan uses ${i.cf}, so ${i.free < 0 ? `${-i.free} too many` : i.free ? `${i.old ? 'up to ' : ''}${i.free} ${i.free === 1 ? 'is' : 'are'} left` : 'none is left'}.` : '';
  const held = i.blank - i.old, pick = i.pick ?? [], may = pick.reduce((k, x) => k + x.u, 0), more = `${pick.map((x) => ` ${x.name} is ${x.as}. Until you choose its professor, we count its ${u(x.u)} as credit/fail.`).join('')}${held ? ` Your ${u(held)} without a chosen class ${held === 1 ? 'is' : 'are'} not counted as either yet.` : ''}${i.old ? ` We do not know whether ${u(i.old)} you took ${i.old === 1 ? 'was' : 'were'} graded. Add those classes from the list of their term, and we do.` : ''}${i.opt ? ` ${u(i.opt)} ${i.opt === 1 ? 'is' : 'are'} in classes where you may choose (${andList(i.optIn)}), and we count them as graded.` : ''}${i.guess?.length ? ` We do not know how ${andList(i.guess)} will be graded, so we count ${i.guess.length > 1 ? 'them' : 'it'} as credit/fail.` : ''}${i.unmarked?.length ? ` You have not marked ${andList(i.unmarked)} graded or credit/fail yet, so we count ${i.unmarked.length > 1 ? 'them' : 'it'} as credit/fail. Open ${i.unmarked.length > 1 ? 'each' : 'it'} in My plan to choose.` : ''}`;
  return { line: i.free < 0 ? i.unsure ?? `${-i.free} too many. At least ${i.need} units must be graded` : may ? `${i.old ? 'Up to ' : ''}${i.free}${i.old ? '' : ` to ${i.free + may}`} left. Choose a professor for ${andList(pick.map((x) => x.name))}` : i.free ? `${i.old ? 'Up to ' : ''}${i.free} left. At least ${i.need} units must be graded` : 'None left. Every other class must be graded', long: rule + used + more };
}
/** What a change did to the units of a term: "Fall 2028 now has 10 units, under the minimum of 12." Only what it broke or made worse. was, now: from loadsOf(). */
export const loadsOf = (terms, D) => new Map(terms.map(([t, l]) => [t, { lo: totalUnits(l, t, D), hi: maxUnits(l, t, D) }]));
export const overfull = (lo) => (lo > R.max ? `${lo} units, over the maximum of ${R.max}` : '');
export function offLoad(was, now) {
  const l = [...now].filter(([t, n]) => { const w = was.get(t) ?? { lo: 0, hi: 0 }; return (n.lo > R.max && n.lo > w.lo) || (n.hi > 0 && n.hi < R.min && w.hi >= R.min); }), [[t, n] = []] = l; if (!l.length) return '';
  return l.length > 1 ? `Now ${andList(l.map(([x, y]) => `${termLabel(x)} has ${rangeText(y.lo, y.hi)}`))}, and the rule is ${R.min} to ${R.max}.` : `${termLabel(t)} now has ${n.lo > R.max ? overfull(n.lo) : `${rangeText(n.lo, n.hi)}, under the minimum of ${R.min}`}.`;
}
/** The units the degree still lacks, in the words of every line that says so: "24 units", "52–54 units", "up to 2 units", ''. u: the total of audit(). */
export const unitsLeft = (u) => { const all = u.have + u.planned, top = u.hi ?? all, k = u.need - all; return k <= 0 ? '' : top >= u.need ? `up to ${k} ${k === 1 ? 'unit' : 'units'}` : rangeText(u.need - top, k); };
/** How many units each term that is still open (under 12 units) has to reach, when the units still missing are spread evenly: 13.2. What such a term holds already counts, so the answer stays the same while one plans. open: [{lo}]. */
export const evenly = (open, gap) => (open.length ? (gap + open.reduce((n, t) => n + t.lo, 0)) / open.length : 0);
/** THE ONE ANSWER to "how many units should this term have?", for a term that is not planned yet: {lo, text}. The rule asks for 12, and the degree often for more. l: the coming terms, {lo, hi}. */
export function aim(u, l) {
  const open = l.filter((t) => t.hi < R.min), x = u ? evenly(open, u.need - u.have - u.planned) : 0, lo = Math.min(R.max, Math.floor(x)), hi = Math.min(R.max, Math.ceil(x));
  return x <= R.min ? { lo: R.min, text: `at least ${R.min}` } : { lo, text: lo === hi ? `${lo}` : `${lo} to ${hi}` };
}
/** The coming terms here whose units are still the student's to choose: until add/drop ends. terms: from audit(). */
export const coming = (state, D, terms) => terms.filter((t) => !t.away && t.code >= D.next && !addOver(t.code) && (isTransfer(state) || t.code !== state.profile.start));
/** THE ONE ANSWER to "do the units that are missing still fit?": one sentence when they do not, else ''. there: what the other school of a joint degree can still supply. */
export function tight(u, l, there = 0) {
  const gap = u.need - u.have - u.planned, room = l.reduce((n, t) => n + Math.max(0, R.max - t.lo), 0), only = `Only ${room} ${room === 1 ? 'unit fits' : 'units fit'} in the terms you have left${there ? ' here' : ''}, at ${R.max} each`;
  return gap <= room ? '' : !l.length && !there ? 'No term is left to add them in' : !there ? only : gap <= room + there ? `${only}, so at least ${gap - room} must come from your other degree` : `${only}, and your other degree can add at most ${there}`;
}
/** Units that the other school can still supply. items: from audit(). */
export const canAdd = (state, items) => { const o = items.find((i) => i.id === 'outside'); return state.profile.joint ? Math.max(0, R.outside - o.have - o.planned) : 0; };
// What is still to plan, in all. Terms that are not planned yet are no problem of their own, so none is named.
function toPlan(u, l, there) {
  const gap = u.need - u.have - u.planned, left = unitsLeft(u), open = l.filter((t) => t.hi < R.min), full = tight(u, l, there), x = evenly(open, gap), lo = Math.floor(x), hi = Math.ceil(x);
  return `${left[0].toUpperCase()}${left.slice(1)} ${l.length ? 'still to plan' : 'missing'}${full ? `. ${full}` : open.length > 1 && lo >= R.min && hi <= R.max ? `. Take ${lo === hi ? lo : `${lo} to ${hi}`} a term to reach ${u.need}` : ''}`;
}
/** The rule of 12 to 16 units a term, as one more item of the checklist. terms: from audit(). units: the total, or null while a finished term is not entered, when nobody can say how much is missing. As long as units are missing, a coming term under 12 is only not planned yet. Nothing is said of a finished term that the student's running total may cover. null without a term to judge. */
export function termLoad(state, D, terms, units = null, there = 0) {
  const transfer = isTransfer(state), { start } = state.profile, l = terms.filter((t) => !t.away && (transfer || t.code !== start) && ((t.code >= D.next && !termOver(t.code)) || (!inTotal(state, t.code, D) && t.hi > 0))); if (!start || !l.length) return null;
  const open = !units || units.have + units.planned < units.need, later = l.filter((t) => t.code >= D.next && !addOver(t.code)), wait = (t) => open && later.includes(t) && t.hi < R.min, low = l.filter((t) => t.hi > 0 && t.hi < R.min), over = l.filter((t) => t.lo > R.max), empty = l.filter((t) => !t.hi), full = l.filter((t) => t.hi), name = (t) => termLabel(t.code), says = (t) => rangeText(t.lo, t.hi).replace('–', ' to ');
  const odd = [...low.filter((t) => !wait(t)), ...over].sort((a, b) => a.code - b.code), why = [odd.length > 2 ? `${odd.length} terms are ${!over.length ? 'under' : over.length === odd.length ? 'over' : 'not within'} ${!over.length ? R.min : over.length === odd.length ? R.max : 'this'}` : andList(odd.map((t) => `${name(t)} has ${says(t).replace(/ units?$/, '')}`)), open ? units && toPlan(units, later, there) : empty.length > 0 && (empty.length > 1 ? `${empty.length} terms are empty` : `${name(empty[0])} is empty`)].filter(Boolean).join('. ');
  const set = full.filter((t) => !wait(t)), lo = Math.min(...set.map((t) => t.lo)), hi = Math.max(...set.map((t) => t.hi)), need = (t) => (!t.hi ? `needs at least ${R.min}` : low.includes(t) ? `${says(t)}${t.code === D.next && unsure(state, D).length ? ' if you get every class' : ''}, ${termOver(t.code) ? `under ${R.min}` : `${R.min - t.hi} more needed`}` : over.includes(t) ? `${says(t)}, ${t.lo - R.max} too many` : says(t));
  const many = over.map((t) => `${name(t)} has ${says(t)}, and ${R.max} is the most`).join('. ');
  return { id: 'load', title: 'Units in each term', need: R.min, ...(many && { many, high: over[0].code }), have: 0, planned: 0, first: !transfer, status: why || l.some(wait) ? 'short' : l.every((t) => termOver(t.code)) ? 'done' : 'ontrack', why, mine: !set.length ? 'None yet' : lo === hi ? String(lo) : `${lo} to ${hi}`,
    text: `Every term needs ${R.min} to ${R.max} units${transfer ? '' : ', except the first'}. That includes the last one, and a full term does not make another one shorter. Anything else needs the registrar’s approval.`, list: l.map((t) => `${name(t)}: ${need(t)}`) };
}
