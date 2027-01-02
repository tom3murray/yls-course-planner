// THE ONE PLACE that says what speaks against a class of the coming term for this student. Every page asks here, so that no page is silent about what another one says,
// and nothing comes up only after a class was added. Each catch has one short wording. Pure, no DOM. It is loaded after the first screen.
import { sayAll, ENROLL, inMap, wayWord, andList, seasonOf, termLabel, yaleDay } from './format.js';
import { clashesWith, conflicts, examIssues } from './schedule.js';
import { YEARLONG, halvesWith, missingPair, preNote, repeatOf, sameWords } from './relations.js';
import { howIn, otherHalf } from './filters.js';
import { clinicRule } from './requirements.js';
import { askedIn, canonical, clinicPair, HIGH, isRunning, readNext, sections, unitsOf } from './planops.js';
import { wasIn, wayTag } from './bids.js';
import { paperOf } from './exams.js';
import { descNow } from './data.js';
import { yearCatch } from './clinics.js';
import { awayOf, walkTo } from './says.js';
import { AGAIN, get, picksOf } from './store.js';

// What stands between a student and a seat. Pages have a place of their own for it, so notesOf() leaves it out.
const WAY = ['only', 'closed', 'permission', 'limited'];
const on = (t, D, state) => picksOf(t, undefined, state).map((c) => D.offering.get(`${t}-${c}`)).filter(Boolean);

/** The way into any class, of any term: its kind, and the same in a word. A first-term class is listed as open, but the school assigns it. */
export const entryKind = (o) => (o.req?.includes('first') ? 'first' : o.en), entryWord = (o) => (entryKind(o) === 'first' ? 'Assigned by the school' : wayWord(o.en));
/** How a class can be entered, when not simply by adding it: {k: 'only' | 'closed' | 'permission' | 'limited', text}, or null. Nothing once the student said that they are in. html: its description, when it is not the loaded one. */
export function wayOf(o, { D, state = get(), html = descNow(o.t)?.[o.crn], today = yaleDay() }) {
  if (state.bids?.[o.t]?.status?.[o.crn] === 'in') return null; const year = yearCatch(o, html, state); if (o.en === 'open' && !o.yl) return year?.k === 'only' ? year : null;
  const from = o.yl && D.group.get(o.g)?.yl?.from; if (from && from !== seasonOf(o.t) && !wasIn(o, D, state)) return { k: 'only', text: `Only if you took it in ${from}` }; if (from && from !== seasonOf(o.t)) return null; // it goes on for those who began
  if (year?.k === 'only') return year;
  if (o.en === 'limited') return { k: 'limited', soft: true, text: 'Limited seats' };
  if (!inMap(ENROLL, o.en)) return { k: 'limited', soft: true, text: wayWord(o.en) }; // in the catalog's own words
  const tag = wayTag(o, html, today, { D, state }); if (tag) return { k: /^Only/.test(tag) ? 'only' : /^Apply/.test(tag) ? 'permission' : 'closed', text: tag };
  if (tag === '') return null; const how = o.en === 'permission' ? 'Needs the professor’s permission' : html === undefined ? 'May need an application' : howIn(html).replace('the instructor’s ', ''); // bidding is still ahead
  return { k: 'permission', text: how };
}
/** Is it no choice at all for this student? The second half of a class they did not begin, an advanced clinic without the first one where the school says so, or a course they took. A filter leaves these out (keeps() in lib/filters.js). */
export const cannotTake = (o, { D, state = get() }) => wayOf(o, { D, state })?.k === 'only' || [o, otherHalf(o, D)].some((x) => x && repeatOf(x, state, D));
/** Everything that speaks against a class, the weightiest first: [{k, text, soft?}]. swap: the class whose place it would take. Another section of the same course always makes room by itself, and a clinic is judged with its other half.
 *  For a class that is on the schedule: what speaks against it there. */
export function catchesOf(o, { D, state = get(), swap, html, today } = {}) {
  if (o.t !== D.next) return [];
  const list = on(o.t, D, state), has = list.includes(o), f = otherHalf(o, D), all = [o, f].filter(Boolean), twin = list.find((x) => x.g === o.g && x !== o), was = has ? null : swap ?? twin, gone = was && was !== o ? [was, ...halvesWith(was, list)] : [];
  const rest = list.filter((x) => !all.includes(x) && !gone.includes(x)), c = [...new Set(all.flatMap((x) => clashesWith(x, rest.filter((y) => y.g !== o.g))))], exam = rest.filter((x) => x.g !== o.g && !c.includes(x) && examIssues([o, x], paperOf(state, o.t)).some((e) => e.k === 'overlap'));
  const way = wayOf(o, { D, state, html, today }), took = repeatOf(o, state, D) || (f && repeatOf(f, state, D)), pre = took || way?.k === 'only' ? '' : preNote(o, state, D) || (f && preNote(f, state, D)), pair = f ? [] : missingPair(o, [...rest, o], D);
  // The units that the term would hold, by the count of My plan, which knows more than the classes: a paper with a professor, too.
  const units = (l) => l.reduce((n, e) => n + unitsOf(e, o.t, D).v, 0), base = has ? 0 : units(readNext(state, D).filter((e) => ![...gone, ...all].some((x) => x.crn === e.crn))), sum = has ? 0 : base + units(all.map((x) => ({ g: x.g, crn: x.crn })));
  const two = clinicPair(D.group.get(o.g)?.id, o.t, rest.map((x) => x.g), state, D, !!o.yl && wasIn(o, D, state)) ?? (f && clinicPair(f.g, o.t, rest.map((x) => x.g), state, D, !!f.yl && wasIn(f, D, state)));
  const open = !took && !o.yl && !AGAIN.test(o.title) && Object.keys({ ...state.plan, ...state.sched }).sort().reverse().find((t) => askedIn(state, t, D).some((e) => e.g && canonical(e.g, D) === canonical(o.g, D)));
  const far = walkTo(o, rest.filter((x) => !c.includes(x)), (x) => (x === o && html) || descNow(o.t)?.[x.crn]);
  return [
    twin && twin !== swap && { k: 'twin', text: 'Another section is on your schedule' },
    o.dif?.includes('mixed') && { k: 'mixed', soft: true, text: 'The name of this class may belong to another course, so check it on YLS:Courses' },
    o.dif?.some((x) => x !== 'mixed') && { k: 'differs', soft: true, text: `YLS:Courses now shows a different ${andList(o.dif.filter((x) => x !== 'mixed'))}, so check it there` },
    c.length > 0 && { k: 'clash', text: `Clashes with ${andList(c.map((x) => x.title))}` },
    ...[way && way.k !== 'limited' && way],
    state.bids?.[o.t]?.status?.[o.crn] === 'out' && { k: 'missed', soft: true, text: 'You marked this class “Not in”' },
    two && { k: 'two', soft: two.soft, text: two.short, other: two.other },
    far && { k: 'far', soft: true, text: far },
    took && { k: 'taken', text: sameWords(o.g, state, D) || (f && sameWords(f.g, state, D)) || (isRunning(took, D) ? 'You are taking this now' : `You took this in ${termLabel(took)}`) },
    !took && open && { k: 'open', soft: true, text: `Planned for ${termLabel(open)}, not confirmed` },
    pre && { k: 'pre', soft: true, text: pre },
    way?.k !== 'only' && [yearCatch(o, html ?? descNow(o.t)?.[o.crn], state)].find((x) => x?.k === 'year'),
    sum > HIGH && { k: 'units', soft: true, full: base >= HIGH, // full: true of every class, so a list leaves it to the line that counts the units
      text: `Makes ${sum} units, over the maximum of ${HIGH}` },
    exam.length > 0 && { k: 'exam', soft: true, text: `Its exam is at the same time as the one for ${andList(exam.map((x) => x.title))}` },
    pair.length > 0 && { k: 'pair', soft: true, text: `Taken together with its ${/fieldwork/i.test(pair[0].title) ? 'fieldwork' : 'seminar'}${pair.length === 1 ? `, ${pair[0].title}` : ''}` },
    ...[clinicRule(all.map((x) => x.g), o.t, state, D)].filter(Boolean).map((text) => ({ k: 'ccc', soft: true, text })),
    noExp(o) && { k: 'noexp', soft: true, text: NO_EXP },
    way?.k === 'limited' && way,
    o.yl && !D.group.get(o.g)?.yl && { k: 'yl', soft: true, text: YEARLONG },
    all.some((x) => x.req.includes('nodrop')) && { k: 'nodrop', soft: true, text: 'You cannot drop this class once you enroll' },
  ].filter(Boolean);
}
/** Clinic work that one would take for experiential, and that the catalog does not list as such: most fieldwork of advanced clinics. */
export const NO_EXP = 'Does not count as experiential', noExp = (o) => o?.en === 'clinic' && !o.req.includes('exp') && !o.unk?.includes('exp'); // unk: the catalog's marks could not be read
/** The same for a place that shows how to enroll elsewhere. all: also what matters only once a student looks closely. ctx: {D, store, swap}. */
export const notesOf = (o, { D, store, swap }, all) => catchesOf(o, { D, state: store.get(), swap }).filter((x) => !WAY.includes(x.k) && (all || !['yl', 'nodrop'].includes(x.k)));
/** In one line, for a place with no room for more: "Only if you took it in fall. Clashes with Evidence". Limited seats and the like are left to the class itself. */
export const catchLine = (o, ctx) => catchesOf(o, ctx).filter((x) => !['limited', 'yl', 'nodrop'].includes(x.k)).map((x) => x.text).join('. ');
/** What the row of a class says under its name, in small letters: the way in, and on one's own schedule what it usually needs first. */
export const rowSays = (o, state, D, own) => [wayOf(o, { D, state })?.text, own && catchesOf(o, { D, state }).find((x) => x.k === 'pre')?.text.replace(/^Usually/, 'usually')];
/** The walk between two classes of a schedule, said once: in the row of the class that is away from the Law School. */
export const rowWalk = (o, state, D) => awayOf(descNow(o.t)?.[o.crn]) && catchesOf(o, { D, state }).find((x) => x.k === 'far')?.text;
/** What speaks against a course next semester, whichever of its classes one takes: only what is true of every one. */
export function courseCatches(gid, ctx) {
  const [a, ...more] = sections(gid, ctx.D.next, ctx.D).map((o) => catchesOf(o, ctx)); return (a ?? []).filter((x) => more.every((l) => l.some((y) => y.k === x.k && y.text === x.text)));
}
/** What speaks against next semester for a course, for a place that offers it there: {short, long, closed}, or null. closed: nobody can simply apply any more, so it is no ordinary choice. crn: one class of it, else what is true of all. */
export function nextCatch(gid, { D, state = get(), crn }) {
  const l = (crn ? catchesOf(D.offering.get(`${D.next}-${crn}`), { D, state }) : courseCatches(gid, { D, state })).filter((x) => !['limited', 'yl', 'nodrop', 'noexp', 'pair', 'twin', 'far'].includes(x.k) && !x.full); if (!l.length) return null;
  const short = sayAll(l.map((x) => x.text)); return { level: 'next', short, long: `${short}.`, closed: l.some((x) => ['closed', 'only'].includes(x.k)), better: null };
}
/** May this page say that the schedule keeps the rules of the term? No with too many units, classes at the same time, two sections of one course, or a class this student cannot take or has taken. 'if': yes, once they get in. */
export function sound(state, D) {
  const list = on(D.next, D, state), all = list.flatMap((o) => catchesOf(o, { D, state }));
  if (readNext(state, D).reduce((n, e) => n + unitsOf(e, D.next, D).v, 0) > HIGH || conflicts(list).length || all.some((x) => ['twin', 'only', 'taken', 'exam'].includes(x.k) || (x.k === 'two' && !x.soft))) return false;
  return state.unsaid || all.some((x) => ['closed', 'permission'].includes(x.k)) ? 'if' : true; // unsaid: a shared plan, which does not say which seats are confirmed
}
