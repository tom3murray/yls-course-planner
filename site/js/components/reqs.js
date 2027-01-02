// The degree as a short checklist: the units, then what is still open, each with what is missing in a few words. What is done or planned
// waits in a fold. A line opens what counts for it (components/pick.js). How many credit/fail units are left is a line of its own. The limits on units are one fold, and one that is broken stands in the list.
import { h, icon, mountIn } from '../lib/dom.js';
import { seatNeeds } from '../lib/needs.js';
import { ruleNews, termOver } from '../lib/dates.js';
import { confirmed } from '../lib/waiting.js';
import { addOver } from '../lib/bids.js';
import { descNow } from '../lib/data.js';
import { degreeNews, degreeStamp, noVerdict, olderRules } from '../lib/degree.js';
import { audit, dependsOn, dueNow, riskText, steady, resolve, wantedFor, RULES, SOURCES, ONE_OF, NONE_NOW } from '../lib/requirements.js';
export { dependsOn }; // planned, but can one count on it? Every page that says "Planned" asks there
import { clinicName, effectiveTerm, halfOf, totalUnits, isTransfer, isAway, isHere, isVisit, HIGH, LOW, rangeText } from '../lib/planops.js';
import { canAdd, coming, creditFail, LIMITS, limitOf, LOOK, lookOf, termLoad, tight, unitsLeft } from '../lib/rules.js';
import { picksOf, termsOf } from '../lib/store.js';
import { lately, record } from '../lib/record.js';
import { andList, clock, date, nextTermCode, seasonOf, termLabel } from '../lib/format.js';

const RULES_OLD = 182 * 864e5; // the Bulletin is new each year, so half a year without a look at it is said

const link = (s, text = s.label) => h('a', { href: s.url, target: '_blank', rel: 'noopener' }, text);
const pct = (n, of) => `${Math.max(0, Math.min(100, (100 * n) / of))}%`;
const MAIN = ['crim', 'torts', 'pr', 'exp', 'ccc', 'saw', 'sp'];
const TOTALS = ['classroom', 'afterfirst', 'graded']; // these follow from the unit total, so they are no open requirements until the end is near, or the plan could miss one (`risk`)
/** The units of next semester with a confirmed seat, once the student has said where they have one. null before that. */
function seatUnits(state, D) {
  const t = D.next, mark = state.bids?.[t]?.status ?? {}; if (isAway(state, t) || termOver(t) || !picksOf(t, undefined, state).some((c) => mark[c] === 'in')) return null;
  return totalUnits(effectiveTerm(confirmed(state, D)?.state ?? state, t, D).entries.filter((e) => e.g), t, D);
}
/** "17 taken, 12 taking now, 3 confirmed, 25 planned": a seat the student has is told apart from one they hope for. */
export function takenText(u, state, D) {
  const now = u.running ?? 0, ahead = u.planned - now, sure = Math.min(seatUnits(state, D) ?? -1, ahead), hope = ahead - Math.max(0, sure);
  return [`${u.have} taken`, now > 0 && `${now} taking now`, sure > 0 && `${sure} confirmed`, hope > 0 && `${hope} planned`, sure === 0 && 'none confirmed'].filter(Boolean).join(', ');
}
export const nameOf = (i) => i.name ?? i.title;
export function progress(i) { // "Done", "Planned", "2 of 6 units"
  const n = i.have + i.planned; if (i.word) { const x = i.word === 'May count' && (i.courses?.find((c) => c.on && c.title === i.odd?.title && c.term === i.odd?.term) ?? i.courses?.find((c) => c.on)); return x ? `${clinicName(x.title)} may count (${termLabel(x.term)})` : i.word; } if (i.check) return 'Ask the registrar'; if (i.status === 'done') return 'Done'; if (i.status === 'ontrack') return i.unsure ?? (i.ask ? `${i.now ? 'Taking now' : 'Planned'}, if the professor agrees` : i.now ? 'Taking now' : i.spare ? 'Planned, with one to spare' : 'Planned'); if (i.status === 'over') return 'Over the limit'; if (i.status === 'info') return `${n} of up to ${i.need} units`;
  return i.id === 'writingdeadline' ? (i.end ? 'Too late' : 'Not yet') : ['crim', 'torts', 'ccc'].includes(i.id) || !n ? 'Not yet' : `${n} of ${i.need} ${i.id === 'terms' ? 'terms' : 'units'}`;
}
/** The courses of a requirement with both halves of a clinic as one, which `label` then names. Each keeps the title and the buttons of the half that decides. */
export function oneClinic(l) {
  const out = []; for (const c of l) { const half = (y) => y.label || /\b(seminar|fieldwork)$/i.test(y.title), k = clinicKey(c.title), x = half(c) && out.find((y) => y.on === c.on && y.term === c.term && y.title !== c.title && half(y) && (y.label && y.label === c.label || clinicKey(y.title) === k)); if (!x) { out.push({ ...c }); continue; }
    const lead = /fieldwork$/i.test(x.title) ? c : x, by = x.to.length ? x : c; Object.assign(x, { label: clinicName(lead.title), title: by.title, i: by.i, to: by.to, why: lead.why || x.why, ...(!x.both && { u: x.u + c.u, hi: x.hi + c.hi }) }); } // both: the row has the units of both halves already
  return out;
}
/** What meets a requirement, each with its term, and first what is only planned while "Planned:" stands before it: "Immigration Law, Fall 2027", "Trial Practice, Spring 2028, and 2 more". '' when no course does. A clinic is one course, and a yearlong one has both its terms. */
export function byWhat(i) {
  const m = new Map(); for (const c of oneClinic((i.courses ?? []).filter((c) => c.on)).sort((a, b) => (i.status === 'ontrack' ? b.term.localeCompare(a.term) : 0))) { const k = c.label ?? clinicName(c.title); m.set(k, [...new Set([...(m.get(k) ?? []), termLabel(c.term)])]); }
  const l = [...m].map(([k, t]) => `${k}, ${andList(t)}`); return l.length > 2 ? `${l[0]}, and ${l.length - 1} more` : l.join(', and ');
}
const FIRST = (i) => `your first ${/externship/i.test(i.byTitle ?? '') ? 'externship' : 'clinic'} in ${termLabel(i.by)}`; // the rule: before or with it
const OTHER_OF = { pr: 'exp', exp: 'pr' };
/** What a change did to the degree, for the message after it, from every page: requirements that are open again, credit/fail units past what is left, and units over a limit. Only what it broke or made worse. */
export function reopened(was, now) {
  const old = new Map(was.map((i) => [i.id, i])), g = now.find((i) => i.id === 'graded'), g0 = old.get('graded'), worse = g?.free < Math.min(0, g0?.free ?? 0) && (g.unsure ? `At least ${g.need} units must be graded: ${g.unsure[0].toLowerCase()}${g.unsure.slice(1)}.` : `${-g.free} credit/fail ${g.free === -1 ? 'unit' : 'units'} too many. At least ${g.need} units must be graded.`);
  return [openAgain(was, now), worse, ...now.filter((i) => i.status === 'over' && i.have + i.planned > Math.max(i.need, (old.get(i.id)?.have ?? 0) + (old.get(i.id)?.planned ?? 0))).map((i) => i.text)].filter(Boolean).join(' ');
}
/** What a change did to the requirements: {open: names of those that are open again, due: a sentence}. was, now: items of reqsView(). */
function openAgain(was, now) {
  const old = new Map(was.map((i) => [i.id, i])), lost = now.filter((i) => MAIN.concat('graded2').includes(i.id) && i.status === 'short' && !['short', undefined].includes(old.get(i.id)?.status)), ccc = now.find((i) => i.id === 'ccc'), wd = now.find((i) => i.id === 'writingdeadline');
  const sooner = ccc?.by && ccc.by < (old.get('ccc')?.by ?? '9'), again = lost.includes(ccc) && !sooner; // again: the date stood already, so what came back is the requirement itself
  const due = ccc?.status === 'short' && ccc.by && (lost.includes(ccc) || sooner) ? (ccc.courses?.length ? `${missing(ccc)}.` : again ? `It is due by ${FIRST(ccc)}.` : `${nameOf(ccc)} is due by ${FIRST(ccc)}.`) : wd?.status === 'short' && wd.end && old.get(wd.id)?.status !== 'short' ? `The paper you have left, in ${termLabel(wd.end)}, is too late to be your first. That one is due by ${wd.due}.` : '';
  const e = now.find((i) => i.id === 'exp'), e0 = old.get('exp'), less = e?.status === 'short' && e0?.status === 'short' && e.have + e.planned < e0.have + e0.planned && `${nameOf(e)}: ${e.need - e.have - e.planned} more needed.`; // open before, and now further away
  const swap = ['pr', 'exp'].map((id) => { const i = lost.find((x) => x.id === id), to = OTHER_OF[id], took = i && old.get(id).courses?.find((c) => c.on && !i.courses?.some((x) => x.on && x.title === c.title) && now.find((x) => x.id === to)?.courses?.some((x) => x.on && x.title === c.title && x.term === c.term)); return took && { i, text: `${clinicName(took.title)} now counts for ${ONE_OF[to]}, so ${ONE_OF[id]} ${id === 'pr' ? 'needs another course' : 'are open again'}.` }; }).find(Boolean); // the reason, where a course changed sides
  if (swap) lost.splice(lost.indexOf(swap.i), 1); const names = lost.filter((i) => i !== ccc || !due || again).sort((a, b) => (a === ccc) - (b === ccc)).map(nameOf); if (again && due && names.length > 1) return [swap?.text, `No longer met: ${andList(names)}.`, less, due.replace(/^It/, nameOf(ccc))].filter(Boolean).join(' '); return [swap?.text, names.length && `No longer met: ${andList(names)}.`, less, due].filter(Boolean).join(' ');
}
/** The same for a whole course, whoever teaches it, for its page and its panel: every requirement that My plan could count it for stands here. */
export function countsLine(g, D) {
  const all = [g, halfOf(g.id, D)].filter(Boolean), t = nextTermCode(D.next), xs = all.flatMap((x) => [null, ...new Set(x.off.flatMap((o) => o.prof))].map((prof) => resolve({ g: x.id, ...(prof && { prof }) }, t, D, true)).concat(x.off.filter((o) => o.t === D.next).map((o) => resolve({ g: x.id, crn: o.crn }, D.next, D)))), text = countsFor(xs, ['crim', 'torts', 'pr', 'exp', 'ccc'].map((id) => ({ id, status: 'short' })), D); return text && `${text}.`;
}
// What an open requirement still lacks, in a few words: "6 more units", "One ethics course, 2 units or more".
export function missing(i) {
  if (i.id === 'load') return i.many ?? ''; if (i.id === 'graded' && (i.unknown || i.free != null)) return creditFail(i).line; // one answer, in every state
  if (i.newLabel && i.status === 'short') return `Ask if ${i.newLabel} counts. We could not read Yale’s label for it`;
  if (i.untagged) return `${i.id === 'exp' ? `${i.need - i.have - i.planned} more ${i.need - i.have - i.planned === 1 ? 'unit' : 'units'}. ` : ''}${NONE_NOW.slice(0, -1)}`;
  const n = i.have + i.planned, gap = i.need - n, more = `${gap} more ${i.id === 'terms' ? 'term' : i.added ? i.what.replace(/s$/, '') : 'unit'}${gap === 1 ? '' : 's'}${i.id === 'exp' ? ' of hands-on work' : ''}`;
  if (i.status === 'over') return `${n} units, only ${i.need} count`; if (i.status !== 'short') return '';
  if (i.id === 'writingdeadline') return i.end ? `${termLabel(i.end)} is too late: due by ${i.due}` : `${i.passed ? 'Was due' : 'Due'} by ${i.due}`;
  if (i.risk != null) return riskText(gap, gap + i.risk);
  if (i.id === 'graded2' && i.over) return `Is a ${termLabel(i.term)} course missing?`;
  if (i.id === 'ccc') return i.missed ? 'Was due by your first clinic' : !i.by ? 'One course, no later than your first clinic' : i.courses?.length ? `${clinicName(i.courses[0].title)}, ${termLabel(i.courses[0].term)}, is too late. Due by ${FIRST(i)}` : `One more course, by ${FIRST(i)}`;
  const other = i.id === 'exp' && i.courses?.find((c) => !c.on && c.to?.includes('exp') && /professional responsibility instead/.test(c.why)); if (other) return `${gap} more ${gap === 1 ? 'unit' : 'units'}. ${clinicName(other.title)} counts for professional responsibility instead`; // one course meets one of the two
  return { crim: i.fit === 'either' ? 'The one you have not taken' : 'One course', torts: 'One course', pr: `One ethics course, ${RULES.pr} units or more`, saw: !n && `One graded paper, ${RULES.saw} units${i.until ? `, by the end of ${i.until}` : ''}`, sp: !n && `One more paper, ${RULES.sp} units${i.until ? `, by the end of ${i.until}` : ''}` }[i.id] || more;
}
export const ALSO = { ...ONE_OF, ccc: 'cross-cultural competency', crim: 'the criminal law requirement', torts: 'the Torts requirement' };
// One course meets one of the four in ONE_OF, and cross-cultural competency or a required course besides.
export const bothOf = (l) => { const one = l.filter((i) => ONE_OF[i.id]).map((i) => ALSO[i.id]), too = l.filter((i) => !ONE_OF[i.id]).map((i) => ALSO[i.id]); return [one.join(' or '), andList(too)].filter(Boolean).join(one.length > 1 ? ', and ' : ' and '); };
/** What a course counts for, as a fact about it: "Counts for experiential units. May count for cross-cultural competency", or ''. Counts: every class of its last two terms did (steady). May: some class of the last four terms it ran did. It is the same before and after the course or the requirement is planned, and only what is done needs no more.
 *  xs: resolve() of the course, or of both halves of a clinic. items: of reqsView(). */
export function countsFor(xs, items, D) {
  const TAGS = ['pr', 'exp', 'ccc'], open = items.filter((i) => ['crim', 'torts', ...TAGS].includes(i.id) && i.status !== 'done' && !i.missed), of = xs.filter((x) => x.g && D.group.has(x.g)).map((x) => ({ x, g: D.group.get(x.g) }));
  const some = (i) => TAGS.includes(i.id) && of.some(({ x, g }) => { const ran = [...new Set(g.off.map((o) => o.t))].sort().slice(-4); return (i.id !== 'pr' || x.hi >= RULES.pr) && g.off.some((o) => ran.includes(o.t) && o.req.includes(i.id)); });
  const sure = open.filter((i) => xs.some(fitsFor(i)) && (!TAGS.includes(i.id) || of.some(({ g }) => steady(g, i.id)))), may = open.filter((i) => !sure.includes(i) && (xs.some(fitsFor(i)) || some(i)));
  const either = sure.some((i) => ONE_OF[i.id]) && may.some((i) => ONE_OF[i.id]), too = may.filter((i) => !ONE_OF[i.id]); // one course meets one of pr and exp, so what it may count for as well is "instead"
  return [sure.length && `Counts for ${bothOf(sure)}`, may.length && `May count for ${either ? `${bothOf(may.filter((i) => !too.includes(i)))} instead of ${ALSO[sure.find((i) => ONE_OF[i.id]).id]}${too.length ? `, and for ${bothOf(too)}` : ''}` : bothOf(may)}`].filter(Boolean).join('. ');
}
// Does a course count for a requirement? The same facts that lib/requirements.js reads.
const has = (k) => (x) => x.req.includes(k), paper = (id) => (x) => ['yes', 'some'].includes(x.write?.[id].v) && x.gm !== 3 && x.kind !== 'outside' && (x.year ?? x.hi) >= RULES[id], isGraded = (x) => (x.gm === 1 || x.gm === 2) && x.kind !== 'outside';
export const FITS = { crim: (x) => x.crim, torts: (x) => x.torts, pr: (x) => x.req.includes('pr') && x.hi >= RULES.pr, exp: has('exp'), ccc: has('ccc'), saw: paper('saw'), sp: paper('sp'), graded: isGraded, graded2: isGraded, classroom: (x) => x.kind === 'class', afterfirst: () => true };
export const fitsFor = (i, id = i?.id) => (i?.fit ? (x) => x.torts || (i.fit === 'either' && x.crim) : FITS[id] ?? (i?.titles ? (x) => i.titles.some((t) => t.toLowerCase() === x.title.toLowerCase()) : () => true));
export const PAPER_IDS = ['saw', 'sp'];
// ---- can a course still meet a requirement in time?
/** The terms a student can still choose courses for: until add/drop ends. The school assigns the first one. */
export const openTerms = (state, D) => termsOf(state).filter((t) => t >= D.next && !addOver(t) && isHere(state, t) && (t !== state.profile.start || isTransfer(state)));
/** Is term t early enough for requirement i? A paper has `pen` and `due` until the other one is surely in time, `by` is the term of the first clinic. */
export const inTime = (i, t) => (i.id === 'graded2' ? t === i.term : i.missed ? false : PAPER_IDS.includes(i.id) ? !i.pen || t < i.pen : !i.by || t <= i.by);
/** Does a course run in one of these terms? 2: listed, or it ran in that semester lately. 1: it did once, but not lately. 0: no. */
export function reach(g, terms, D, r = record(g, D)) {
  return Math.max(0, ...terms.map((t) => { if (D.term.has(t)) return g.off.some((o) => o.t === t) ? 2 : 0; const s = r[seasonOf(t)]; return lately(s) ? 2 : s.last ? 1 : 0; }));
}
export const lateText = (i) => (PAPER_IDS.includes(i.id) ? `Too late for your first paper, due by ${i.due}` : `Too late. Needed by ${termLabel(i.by)}`);
// The seminar, the fieldwork and the "Advanced" version of one clinic share a key.
export const clinicKey = (title) => title.toLowerCase().replace(/^advanced /, '').replace(/(:| [-–—])? *\b(fieldwork|seminar)\b.*$/, '').replace(/ clinic$/, '').trim();
/** The courses in "Want to take" that are used for requirement i: [{title, u, hi}]. wanted: from wantedFor(). A clinic with its fieldwork is one. */
export function linedUp(wanted, i) {
  const out = new Map(), fits = fitsFor(i), id = i.id;
  for (const [r, job] of wanted) {
    if (r.no === id) continue; // marked for a paper it cannot have
    if (ONE_OF[id] ? job !== id || (r.tag !== id && !fits(r)) || (id === 'exp' && r.alone) : !r.g || !fits(r)) continue;
    const k = r.clinic || /fieldwork/i.test(r.title) ? clinicKey(r.title) : r.g ?? r.title, x = out.get(k);
    const may = r.may || !!r.shaky?.includes(id); x ? Object.assign(x, { may: x.may && may, u: x.u + r.u, hi: x.hi + r.hi, title: clinicName(x.title) }) : out.set(k, { title: !r.g && PAPER_IDS.includes(r.tag) ? 'a paper without a course' : r.title, u: r.u, hi: r.hi, may });
  }
  return [...out.values()];
}
const BY_UNITS = ['exp', 'saw', 'sp', 'classroom', 'afterfirst', 'graded'], lack = (i, l = i.lined ?? []) => (BY_UNITS.includes(i.id) ? Math.max(0, i.need - i.have - i.planned - l.reduce((n, x) => n + x.u, 0)) : 0);
export const covered = (i, l = i.lined ?? []) => i.status === 'short' && l.length > 0 && !lack(i, l); // enough is chosen
/** What is still missing once these are counted: "4 more units". */
export const gapText = (i, l = i.lined ?? []) => { const n = lack(i, l); return n ? `${l.every((x) => x.u === x.hi) ? '' : 'up to '}${n} more ${n === 1 ? 'unit' : 'units'}` : ''; };
/** Courses on the list "Want to take" that could meet a requirement: "Want to take: Trial Practice. Not in a term yet", "Want to take: 2 courses. 1 more unit needed". '' when none is. They meet nothing until they have a term,
 *  and never a rule of one term, such as the graded units of the second. */
export function linedText(i, l = i.lined ?? []) {
  if (!l.length) return ''; const gap = gapText(i, l);
  return `Want to take: ${l.length === 1 ? clinicName(l[0].title) : `${l.length} courses`}. ${gap ? `${gap[0].toUpperCase()}${gap.slice(1)} needed` : i.by ? `Needed by ${termLabel(i.by)}` : 'Not in a term yet'}`;
}
/** One sentence that answers "am I done?": "24 units and 3 requirements still needed". Only a plan with nothing open says that it covers the degree, and then what is not certain.
 *  units: the item of the total. open: requirements still open. rest: every other item. low: a coming term with too few units. */
export function summary({ units: u, open, rest, low, high, visit, full, may = 0, broken, old }) { // old: the rules may not be the student's (noVerdict in lib/degree.js), so this is no verdict.
  // may: planned courses that may not run. broken: a coming term that a rule speaks against. // full: why the units cannot all fit. high: a term over the maximum. visit: a coming term at another law school
  const n = (k, one) => `${k} ${one}${k === 1 ? '' : 's'}`, gap = unitsLeft(u);
  const over = rest.filter((i) => i.status === 'over').length, ask = rest.filter((i) => i.check || i.word === 'Check').length, more = [over && !u.lost && `${over} over the limit`, ask && `${ask} to confirm with the registrar`].filter(Boolean).map((t) => `, ${t}`).join('');
  const need = [gap, open.length && n(open.length, 'requirement')].filter(Boolean).join(' and '); const weak = rest.filter((i) => i.id !== 'writingdeadline' && (i.status === 'ontrack' || (i.unknown && i.status === 'short')) && !i.check && !settledRow(i)).length, unsure = (k) => (weak ? `${weak} ${k && open.length ? 'more' : `requirement${weak === 1 ? '' : 's'}`} ${weak === 1 ? 'is' : 'are'} not certain` : '');
  if (need) return `${need[0].toUpperCase()}${need.slice(1)} still needed${weak ? `, and ${unsure(true)}` : ''}${more}${full ? `. ${full}.` : ''}`; // never finished while something rests on a seat, a professor or a course that may not run
  const dean = visit && `${termLabel(visit)} needs the dean’s permission`, runs = may > 0 && `${n(may, 'course')} may not run`, odd = broken && `${termLabel(broken)} may break a rule`, planned = u.have < u.need || rest.some((i) => i.status === 'ontrack');
  return `${!planned ? (old ? 'All of these are done' : 'Everything is done') : high || low ? `All planned, but ${andList([high && `${termLabel(high)} is over ${HIGH} units`, low && `${termLabel(low)} is under ${LOW}${high ? '' : ' units'}`, odd, dean, weak && unsure(), runs].filter(Boolean))}` : odd || dean || weak || runs ? `All planned, but ${andList([odd, dean, weak && unsure(), runs].filter(Boolean))}` : old ? 'All of these are planned' : 'Everything you need is planned'}${more}`;
}
/** How many courses of the later terms may not run then. A clinic with its fieldwork is one. */
const mayNotRun = (state, D) => new Set(termsOf(state).filter((t) => t > D.next && isHere(state, t)).flatMap((t) => effectiveTerm(state, t, D).entries.filter((e) => dependsOn(e, t, state, D)?.k === 'run').map((e) => `${t} ${clinicKey(D.group.get(e.g).title)}`))).size;
const isAllowance = (i) => i.id === 'graded' && i.status !== 'done'; // stays in sight while anything can still be credit/fail
const settledRow = (i) => ['done', 'ontrack'].includes(i.status) && !i.check && !i.word && !i.ask && !i.unsure;

// A rule of this term in its own words: how many graded units there are so far.
const nowWords = (i, second, shut) => { const n = i.have + i.planned; return !second || i.id !== 'graded2' ? {} : { label: `At least ${i.need} graded units`, note: i.status !== 'short' || shut ? '' : n ? `${n} ${i.seat ? i.seat.some ? 'with a confirmed seat' : 'without the waitlist' : 'so far'}, ${i.need - n} more` : 'Not credit/fail' }; };
// What to show for a state. rows: the checklist, in order; `sub` is the date a paper must meet and `urgent` marks a missing item with little time left.
// papers: {text, late}, the same date in one line for under the two papers, which stand together. Null when no date is ahead, or one is met.
// left, totals, over, settled: every item is in exactly one. Pure, so tests can read it.
export function reqsView(state, D) {
  const open = openTerms(state, D), canStill = (x, i) => !x.g || !state.profile.start || reach(D.group.get(x.g), PAPER_IDS.includes(i.id) ? open : open.filter((t) => inTime(i, t)), D) > 0; // a course that will not run again in time meets nothing
  const { items, headline, blank, notes, terms } = audit(state, D), wanted = wantedFor(state, D, items); for (const i of items) if (i.status === 'short' && i.id !== 'graded2') i.lined = linedUp(wanted.filter(([x]) => canStill(x, i)), i);
  // The graded units of the second term are counted by the confirmed seats, as on the Schedule page (lib/needs.js).
  const seats = state.profile.start && !blank.length ? confirmed(state, D) : null, held = seats && audit(seats.state, D).items.find((i) => i.id === 'graded2' && i.term === D.next && i.status === 'short'), at = held ? items.findIndex((i) => i.id === 'graded2') : -1; if (at >= 0) items[at] = { ...held, seat: seats };
  // follows: nothing to do besides what the total of units asks
  const due = dueNow(state, D, { items, blank, terms }), risky = (i) => i.risk != null && !blank.length, follows = (i) => i.unknown || (i.id === 'graded' && i.free >= 0) || (i.id === 'afterfirst' && i.need - i.have - i.planned <= units.need - units.have - units.planned), waits = (i) => TOTALS.includes(i.id) && (follows(i) || (units.status === 'short' && !risky(i))), units = items.find((i) => i.id === 'units'), rest = items.filter((i) => i !== units), short = rest.filter((i) => i.status === 'short');
  const near = !!headline && !blank.length, totals = short.filter((i) => waits(i) || (!near && i.id === 'graded2' && i.have + i.planned === 0 && !blank.length)); // the second term has no courses yet: nothing to warn about
  // No paper yet is one fact, already said by the two paper requirements. The deadline is a row of its own only when a planned paper comes too late.
  const none = (id) => { const i = items.find((x) => x.id === id); return !i || i.have + i.planned === 0; }, late = short.find((i) => i.id === 'writingdeadline'), quiet = late && none('saw') && none('sp') ? late : null;
  // A second term with nothing entered says nothing about graded units. The line at the top asks for its courses.
  const hide = (i) => totals.includes(i) || i === quiet || (i.id === 'graded2' && blank.length > 0 && none('graded2'));
  const gone = quiet && !blank.length && quiet.passed, soon = quiet && !blank.length && quiet.pen <= nextTermCode(D.next); // a passed deadline means nothing until the finished terms are filled in
  const first = late && !(blank.length && late.passed) ? late : null, is = first?.passed ? 'was' : 'is', end = state.profile.start ? termLabel(termsOf(state).filter((t) => !isAway(state, t)).at(-1)) : ''; // neither paper is in time yet
  const told = quiet && (gone || !quiet.passed), paper = (i) => i.id === 'saw' || i.id === 'sp', paperText = told && (gone ? `Written one already? Open it and count it. The first was due by ${quiet.due}.${quiet.pen >= D.next && !addOver(quiet.pen) ? ` Without it you cannot register for ${termLabel(quiet.pen)}, so ask the registrar.` : ''}` : `Finish one of your two papers by ${quiet.due}, the other by the end of ${end}.${quiet.could ? ` ${quiet.could === 1 ? 'Your class with a paper does' : `Your ${quiet.could} classes with a paper do`} not count until a professor agrees. Then choose ${quiet.could === 1 ? 'it' : 'one'} here.` : ''}`);
  // Which of the two papers still has to be the first: this one, unless the other is in time. Also once it has a term, so that the terms on offer do not change under the student.
  const wd = items.find((i) => i.id === 'writingdeadline'), firstToo = (i) => wd?.ends && !first && !wd.passed && !((wd.ends[i.id === 'saw' ? 'sp' : 'saw'] ?? '9') < wd.pen), until = (i) => paper(i) && i.status !== 'done' && wd?.status === 'done';
  // A paper that is only planned still has its date, so the one sentence with both dates stays under the two papers until one of them is done.
  const held_ = wd?.status === 'ontrack' && !blank.length, dates = held_ ? `Finish one of your two papers by ${wd.due}, the other by the end of ${end}.${wd.sure || !wd.lead ? '' : ` ${clinicName(wd.lead.title)} is not certain to be the first.`}` : '';
  const dress = (i) => ({ ...i, ...(until(i) && { until: end }), ...(paper(i) && firstToo(i) && { pen: wd.pen, due: wd.due, passed: wd.passed }), late: (paper(i) && gone) || (i.id === 'writingdeadline' && i.status === 'short'), urgent: i.status === 'short' && !blank.length && (paper(i) && gone ? false : near || (paper(i) && soon)), ...(first && paper(i) && { pen: first.pen, due: first.due, passed: first.passed }),
    sub: i.id === 'ccc' && i.status === 'short' && !i.missed && !i.courses?.length ? (i.by ? `One more course is due by ${FIRST(i)}` : 'Take it before your first clinic or externship, or in the same term') : i.id === 'ccc' && i.by && i.courses?.length && i.status === 'short' ? `${clinicName(i.courses[0].title)} comes too late: one is due by ${FIRST(i)}. Move it, add another, or take the ${/externship/i.test(i.byTitle ?? '') ? 'externship' : 'clinic'} later` : paper(i) && i.status === 'short' && wd?.status === 'ontrack' ? (firstToo(i) ? `Your other paper is not certain, so plan this one by ${wd.due} too` : `Due by the end of ${end}, once your first paper is done by ${wd.due}`) : first && paper(i) ? (first.end ? `Your other paper comes too late to be the first, so this one ${is} due by ${first.due}` : `This paper or your other one ${is} due by ${first.due}${is === 'is' ? `, the second by the end of ${end}` : ''}`) : until(i) ? `Due by the end of ${end}` : '',
    help: gone && paper(i) ? `One of your two papers was due by ${quiet.due}. Written already? Count it below, or add it to the term when you wrote it. If not, ask the registrar before you register for more classes.` : i.missed ? i.text : '' });
  const left = short.filter((i) => !hide(i)).map(dress), over = rest.filter((i) => i.status === 'over');
  // What is due now stands apart from what the degree needs by graduation: {title, text, rows, term}, or null. In the second term those are its own rules, and once they are met one line says so.
  const paperRows = (told || held_) && due.items.includes(wd) ? rest.filter((i) => paper(i) && (i.status === 'short' || (i.status === 'ontrack' && i.courses?.some((c) => c.on && c.term === D.next)))) : [], nowRows = [...due.items.filter((i) => i !== wd || !paperRows.length), ...paperRows].map((i) => ({ ...dress(i), ...nowWords(i, due.second, addOver(D.next)) }));
  const now = nowRows.length ? { title: `For ${termLabel(D.next)}`, text: paperRows.length ? paperText || dates : (due.second && (at >= 0 ? seats.text : seatNeeds(state, D))) || due.text, seats: at >= 0, rows: nowRows, term: due.second } : null; // term: these are rules of the second term
  const open_ = new Set([...left.filter((i) => !waits(i)), ...nowRows.filter((i) => i.status === 'short')].map((i) => i.id)), low = terms.find((t) => t.code >= D.next && !termOver(t.code) && !t.away && t.hi < LOW && t.code !== state.profile.start)?.code;
  const there = canAdd(state, items), full = blank.length || !state.profile.start ? '' : tight(units, coming(state, D, terms), there), load = termLoad(state, D, terms, blank.length ? null : units, there), shaky = rest.filter((i) => i.id === 'graded2' && i.unsure && !open_.has(i.id)); // graded units that rest on a class that is credit/fail in some years
  const g = rest.find((i) => i.id === 'graded'), cf = g && { ...g, name: g.status === 'done' ? 'Graded units' : 'Credit/fail units', ...(!open_.has('graded') && g.status === 'short' && { look: 'info' }) }; // the one rule every student asks about: how much may be credit/fail. An allowance is nothing to reach, so it has no sign until it is planned or broken
  return { units, items, totals: load ? [load, ...totals] : totals, sum: summary({ units, open: [...open_], rest, low, high: load?.high, full, old: noVerdict(state.profile.start), may: mayNotRun(state, D), broken: terms.find((t) => t.code >= D.next && !termOver(t.code) && t.breaks?.length > +(t.lo > HIGH))?.code, visit: terms.find((t) => t.code >= D.next && isVisit(state, t.code))?.code }), limits: LIMITS.map((id) => (id === 'load' ? load : rest.find((i) => i.id === id))).filter((i) => i && !i.many && i.status !== 'over' && !open_.has(i.id)), left, now, papers: told ? { late: !!gone, text: paperText } : dates ? { late: false, text: dates } : null, pen: items.find((i) => i.id === 'writingdeadline')?.pen, // the term the first paper must come before
     over, near, settled: rest.filter((i) => i.status === 'done' || i.status === 'ontrack' || (i.status === 'info' && i.have + i.planned > 0)), headline,
    blank, notes, wanted, rows: [...MAIN.map((id) => rest.find((i) => i.id === id)).filter(Boolean).map((i) => ({ ...dress(i), ...(due.second && open.includes(D.next) && ['crim', 'torts'].includes(i.id) && i.status === 'short' && { note: 'Now or later' }) })), ...(cf ? [cf] : []), ...left.filter((i) => !MAIN.includes(i.id) && i !== g && i.id !== 'graded'), ...rest.filter((i) => i.added && ['done', 'ontrack'].includes(i.status) && !i.unsure && !left.some((x) => x.id === i.id)).map(dress), ...shaky, ...over, ...(load?.many ? [{ ...load, look: 'over', urgent: true }] : [])] };
}

/** One line of the checklist or of the limits, by its id, wherever it stands. */
export const lineOf = (v, id) => [...v.rows, ...v.totals, ...v.settled, ...v.limits].find((i) => i.id === id);
// The courses behind a requirement: what counts, then what does not and why. onMove(course, requirement id) lets one count for another; onOpen(course) opens one that is still ahead, where it is moved or removed. Without them the list is only to read.
export function courseList(i, onMove, onOpen) {
  if (i.list) return [h('ul.reqs-terms', i.list.map((t) => h('li', t)))]; // the units of each term
  const l = oneClinic(i.courses ?? []), on = l.filter((x) => x.on), off = l.filter((x) => !x.on), units = on.reduce((n, x) => n + x.u, 0);
  const line = (x) => h('li', h('div.grow', h('strong', x.label ?? x.title), h('span.muted.small', [termLabel(x.term), rangeText(x.u, x.hi), x.why].filter(Boolean).join(' · '))),
    onMove && x.to.map((k) => h('button.btn', { type: 'button', onClick: () => onMove(x, k), 'aria-label': `Count ${x.label ?? x.title} for ${ONE_OF[k]}` }, x.on ? `Count for ${ONE_OF[k]}` : 'Count it here')),
    onOpen?.(x) && h('button.btn', { type: 'button', onClick: onOpen(x), 'aria-label': `Move ${x.label ?? x.title}` }, 'Move'));
  const part = (title, list) => list.length > 0 && (list.length > 6 ? h('details', h('summary', title), h('ul.plan-pick.reqs-list', list.map(line))) : h('div', h('h3', title), h('ul.plan-pick.reqs-list', list.map(line))));
  return [part(i.word === 'May count' ? 'May count' : ['crim', 'torts', 'pr', 'ccc'].includes(i.id) ? (i.now ? 'Taking now' : LOOK[i.status]) : i.id === 'graded' ? `Graded: ${rangeText(units)}` : `${i.unsure || i.ask || i.spare ? (i.now ? 'Taking now' : 'Planned') : 'Counted'}: ${rangeText(units)}`, on), part(i.id === 'graded' ? 'Not graded, or not known yet' : 'Not counted', off)];
}
/** What a line of the checklist says after its name: what is missing, or what meets it and when. Every course it rests on is named with its term. */
export function says(i) {
  if (i.id === 'graded') return missing(i); const by = MAIN.includes(i.id) ? byWhat(i) : '', lack = i.note || missing(i); if (lack) return lack + (by && !i.note ? `. So far ${by}` : '');
  return i.word || i.check || i.named || !by ? (i.check || i.word || i.ask || i.unsure) && progress(i) : `${progress(i)}: ${by}`;
}
/** What speaks against the rules we count by: [[sentence, address, name of the page, end]]. Each fact stands for itself, so one that has waited for months never hides a new one. Two at most, the newest doubt first. */
export function ruleNotes(start) {
  const day = (d) => date(d, { month: 'long', day: 'numeric', year: 'numeric' }), { more, changed, at } = ruleNews, old = olderRules(start), one = changed.length === 1, { url } = SOURCES.bulletin, ask = ' or ask the registrar.';
  return [more && [`Yale has changed what it says about the degree since ${day(more.since)}, and this list does not know of it yet.`, more.see, 'the Bulletin', ask],
    changed.length > 0 && [`Yale no longer words ${one ? 'this rule' : 'these rules'} the way we know ${one ? 'it' : 'them'}: ${changed.map((x) => x.what).join('; ')}.`, changed[0].see, changed[0].page, ask],
    old && [`These are the rules of the ${old} Bulletin. Yours may differ.`, url, 'the newest one', '.'],
    !old && !more && !changed.length && at && clock() - Date.parse(at) > RULES_OLD && [`We last compared these rules with Yale’s pages on ${day(at)}.`, url, 'the Bulletin', ' for newer ones.']].filter(Boolean).slice(0, 2);
}
let kept = null; // on a phone: open or folded, as the student left it during this visit
export function reqsPanel({ D, store, onOpen, all: whole = false, reader }) { // reader: someone else's plan, so nothing asks to be filled in
  // all: no fold on a phone
  const el = h('section.reqs', { 'aria-label': 'Degree requirements' }); let last = null, fold = false, shown = whole || (kept ?? (store.get().profile.grad > nextTermCode(D.next) && !Object.entries(store.get().plan).some(([t, l]) => t > D.next && l.length))), met = whole, span = ''; const stay = new Set(), was = new Map(); // was: what each line said, so that a new choice can be shown
  // stay: what was open when the page came up keeps its place once it is planned // shown: the whole list on a phone. It starts open while nothing is planned after next semester, and else only what is urgent shows
  const row = (i) => { const up = MAIN.includes(i.id) && linedText(i), look = i.look ?? lookOf(i), odd = look === 'check', says_ = !up && says(i), now = up || i.status + (i.by ?? ''), fresh = was.has(i.id) && was.get(i.id) !== now && (up || i.status === 'ontrack' || (i.status === 'short' && !!i.by) || was.get(i.id).startsWith('ontrack')); was.set(i.id, now); return h('li', { 'data-left': !settledRow(i) || isAllowance(i) }, h('button.reqs-row' + (fresh ? '.is-new' : ''), { type: 'button', 'data-s': look, 'data-urgent': i.urgent || i.status === 'over', 'data-f': 'req|' + i.id, 'aria-haspopup': 'dialog', onClick: () => onOpen(i.id) },
    h('span.reqs-dot', { 'aria-hidden': 'true' }, odd ? '?' : i.status === 'done' && icon('check')), h('span.reqs-name', i.label ?? nameOf(i), up ? [' ', h('span.reqs-up', up)] : says_ && [' ', h('span' + (i.id === 'writingdeadline' ? '.is-late' : ''), says_)]), !up && !says_ && h('span.reqs-note', progress(i)), look === 'short' && h('span.sr-only', `. ${LOOK[look]}`), (odd || i.word || i.status === 'short' || isAllowance(i)) && icon('right'))); };
  // One of the unit limits: what it asks, and the student's own number beside it. It has no sign, because a limit is nothing to tick off.
  const ruleRow = (i) => { const r = limitOf(i); return h('li', h('button.reqs-row', { type: 'button', 'data-f': 'req|' + i.id, 'aria-haspopup': 'dialog', onClick: () => onOpen(i.id) },
    h('span.reqs-name', r.text, r.why && [' ', h('span', r.why)]), h('span.reqs-mine', h('span.sr-only', '. Yours: '), r.mine))); };
  // The rules this plan was last counted by. When they change, the page says what is different for this student (lib/degree.js).
  const stamp = () => store.update('term seen', (s) => { s.prefs.degree = { start: s.profile.start, ...degreeStamp(s.profile.start) }; });
  function refresh() {
    const s = store.get(), was_ = s.prefs?.degree, news = reader || !s.profile.start || was_?.start !== s.profile.start ? [] : degreeNews(was_, s.profile.start); if (!reader && s.profile.start && was_?.start !== s.profile.start) { stamp(); if (store.get().prefs.degree?.start === s.profile.start) return refresh(); } // not when this page may not save
    const key = JSON.stringify([s.plan, s.profile, s.sched, s.bids, s.interest, s.prefs?.room, isTransfer(s), shown, met, !!descNow(D.next)]);
    if (key === last) return; last = key;
    const { units: u, limits, rows, blank, headline, notes, papers, near, now: due, sum } = reqsView(s, D), all = u.have + u.planned, open = shown;
    const now = [s.profile.start, s.profile.grad, isTransfer(s)].join(); if (now !== span) { span = now; stay.clear(); } for (const i of [...rows, ...(due?.rows ?? [])]) if (!settledRow(i) || isAllowance(i)) stay.add(i.id);
    const dueRows = (due?.rows ?? []).filter((i) => stay.has(i.id)), apart = new Set(dueRows.map((i) => i.id)), rest = rows.filter((i) => !apart.has(i.id));
    const list = rest.filter((i) => stay.has(i.id)).flatMap((i) => [row(i), i.id === 'sp' && papers && papers.text !== due?.text && h('li.reqs-due', { 'data-urgent': !!i.urgent }, papers.text)]), folded = rest.filter((i) => !stay.has(i.id)), kinds = ['done', 'ontrack'].filter((k) => folded.some((i) => i.status === k)).join();
    el.toggleAttribute('data-open', open); el.toggleAttribute('data-near', near); // near the end a phone shows everything that is open without a press, and before that only the date of the paper
    mountIn(el,
      due && (dueRows.length > 0 || due.text) && h('div.reqs-now', h('h2', due.title), (!due.term || due.seats || !dueRows.length) && due.text && h('p', due.text), h('ul', dueRows.map((i) => row(i)))),
      h('h2', { class: 'reqs-h' + (whole ? '' : ' has-peek') }, h('span', 'Degree requirements'), !whole && h('button.btn.link.reqs-peek.no-print', { type: 'button', 'data-f': 'req|peek', 'aria-expanded': String(open), onClick: () => { kept = shown = !open; refresh(); el.querySelector('.reqs-peek').focus(); } }, 'Degree requirements', icon('down'))),
      h('p.reqs-units', h('strong', `${u.hi > all ? `${all}–${u.hi}` : all}${all > u.need ? ` units, ${u.need} needed` : ` of ${u.need} units`}`), (u.planned > 0 || u.lost > 0 || u.twice) && h('span', [u.planned > 0 && takenText(u, s, D), u.lost > 0 && `${u.lost} over a limit ${u.lost === 1 ? 'does' : 'do'} not count`, u.twice && `${u.twice} may not count twice`].filter(Boolean).join('. '))),
      h('span.reqs-bar', { 'aria-hidden': 'true' }, h('span.reqs-have', { style: { width: pct(u.have, u.need) } }), h('span.reqs-plan', { style: { width: pct(Math.min(u.planned, u.need - u.have), u.need) } })),
      (!near || reader) && h('p.reqs-sum', sum),
      isTransfer(s) && h('p.reqs-blank', s.profile.credit?.units ? `Includes ${((u) => `${u} ${u === 1 ? 'unit' : 'units'}`)(Math.min(RULES.transfer, +s.profile.credit.units))} from the first law school.` : 'Does not include units from the first law school yet.'),
      blank.length > 0 && h('p.reqs-blank', reader ? `${andList(blank.map(termLabel))} ${blank.length > 1 ? 'are' : 'is'} not entered, so the units taken may be higher.` : headline.text),
      news.length > 0 && h('div.reqs-news', { role: 'note' }, icon('warn'), h('div', h('p', h('strong', news[0])), h('ul', news.slice(1).map((t) => h('li', t))), h('p', 'Your courses are as you left them. What is still needed is counted by the new rules. ', h('button.btn.link', { type: 'button', onClick: () => { stamp(); last = null; refresh(); } }, 'Got it')))),
      notes.filter((n) => n.fresh).map((n) => h('p.reqs-news', { role: 'note' }, icon('warn'), h('span', h('strong', `${n.title}. `), n.text, ' ', h('a', { href: n.url, target: '_blank', rel: 'noopener' }, 'Read the rule'), '.'))),
      ruleNotes(s.profile.start).map(([text, see, page, tail]) => h('p.reqs-news', { role: 'note' }, icon('warn'), h('span', text, ' Check ', h('a', { href: see, target: '_blank', rel: 'noopener' }, page), tail))),
      h('details.reqs-limits', { open: fold, onToggle: (e) => { const el_ = e.currentTarget; if (el_.open && !fold) el_.scrollIntoView({ block: 'nearest' }); fold = el_.open; } }, h('summary', { 'data-f': 'req|more' }, h('span', 'Unit limits'), icon('down')),
          h('ul.reqs-rules', limits.map(ruleRow), notes.filter((n) => !n.fresh).map((n) => h('li', h('p', h('strong', n.title)), h('p', n.text))))), // beside the total, where one looks for how much is allowed
      h('div.reqs-body', h('ul', list),
        folded.length > 0 && list.length > 0 && h('button.btn.link.reqs-fold.no-print', { type: 'button', 'data-f': 'req|met', 'aria-expanded': String(met), onClick: () => { met = !met; refresh(); el.querySelector('.reqs-fold').focus(); } }, h('span', { done: 'Done', ontrack: folded.every((i) => i.now) ? 'Taking now' : 'Planned' }[kinds] ?? 'Done and planned', !met && h('span.reqs-names', `: ${folded.map(nameOf).join(', ')}`)), icon('down')),
        folded.length > 0 && h('ul', { class: met || !list.length ? null : 'reqs-shut' }, folded.map((i) => row(i))),
        h('p.small.muted.reqs-final', 'From the ', link(SOURCES.bulletin, 'YLS Bulletin'), '. The registrar and ', link(SOURCES.degreeAudit), ' have the final word.')));
  }
  refresh(); return { el, refresh };
}
