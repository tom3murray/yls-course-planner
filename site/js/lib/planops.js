// Pure helpers for the long-term plan board. Nothing here touches the DOM or the store.
// A plan entry is { g: groupId|null, crn?, u?, tag?: 'sp'|'saw'|'pr'|'exp', custom?: title, kind?: a KINDS key, the same words lib/requirements.js uses }.
import { nextTermCode, seasonOf, termLabel, lastName, surnames, andList } from './format.js';
import { get, update, isTransfer, isAway, termsOf, scheduled, tookIn, catalog, subscribe } from './store.js';
import { halfUnits, leftOut, offWords, offYear, recordOf, regularity, regularWords, seasonChance, someYears, startsIn, usualClass, yearSince } from './regular.js';
import { teachers } from './profhist.js';
import { whoIn } from './usual.js';
import { sizeOf } from './sizes.js';
import { isClinic } from './filters.js';
import { coursesIn } from './relations.js';
export { isTransfer, isAway };

export const REQUIRED = ['constitutional-law-i', 'contracts-i', 'procedure-i', 'torts-and-regulation-i', 'introduction-to-legal-analysis-and-writing'];
// Classes that started earlier had other first-term courses (lib/requirements.js, cohort). For Fall 2024 it was Criminal Law or Torts: only the student knows which.
const SET23 = ['constitutional-law-i', 'contracts-i', 'criminal-law-and-administration', 'procedure-i'], TORTS = 'torts-and-regulation-i';
export const EITHER = ['criminal-law-and-administration', TORTS];
export const requiredOf = (start) => (!start || start >= '202503' ? REQUIRED : start >= '202403' ? REQUIRED.filter((g) => g !== TORTS) : SET23);
export const asksEither = (start, l) => start >= '202403' && start < '202503' && !l.some((e) => EITHER.includes(e.g));
// Older versions filled in today's five for everyone. Untouched, that list says nothing about Torts. A Fall 2024 student who names Torts has it last on the list.
export const wrongFirst = (start, l) => !!start && start < '202503' && !!l?.some((e) => e.g === TORTS) && l.every((e) => REQUIRED.includes(e.g) && !e.crn) && (start < '202403' || l.at(-1).g !== TORTS);
export const isPrefill = (start, l) => !!l && (wrongFirst(start, l) || (l.length === requiredOf(start).length && l.every((e) => requiredOf(start).includes(e.g) && !e.crn)));
export const KINDS = { research: 'Supervised research or writing', reading: 'Supervised reading', student: 'Journal, moot court or other student activity', field: 'Externship fieldwork', outside: 'Course outside the Law School', language: 'Foreign language class', visit: 'Semester at another law school', group: 'Reading group', class: 'Law School class not chosen yet, or not in our list' };
export let LOW = 12, HIGH = 16; // units in a term, for the class of the student at hand (lib/degree.js)
export const setRange = (lo, hi) => { LOW = lo; HIGH = hi; };
export const WEAK = 0.25;

/** A term at another law school, for units there (`kind: 'visit'`). Nothing else is taken in it, so no page offers it for a course. */
export const isVisit = (s, term) => !!s.plan[term]?.some((e) => e.kind === 'visit');
/** Units from the other school of a joint degree, as one entry of a term there. They count like other work outside the Law School (Bulletin, Joint Degrees), and nothing else in such a term does. */
export const JOINT = 'Credit from your other degree', creditThere = (s, term) => (s.profile.joint ? (s.plan[term] ?? []).filter((e) => e.custom === JOINT) : []);
/** The terms a student spends here. */
export const isHere = (s, term) => !isAway(s, term) && !isVisit(s, term);

// ---- terms and years
export const addTerms = (code, n) => { let c = code; for (let i = 0; i < n; i++) c = nextTermCode(c); return c; };
const fallOf = (code) => (seasonOf(code) === 'fall' ? code : +code.slice(0, 4) - 1 + '03'); // the fall that opens this school year
export function classChoices(next) { // who is planning `next` right now
  const y = +fallOf(next).slice(0, 4);
  return ['1L', '2L', '3L'].map((label, i) => { const start = y - i + '03'; return { label, start, grad: addTerms(start, 5), text: `Graduating ${termLabel(addTerms(start, 5))}` }; });
}
export function yearsOf(terms, transfer) { // [{label, terms}] grouped by school year
  const out = [];
  for (const t of terms) { const k = fallOf(t); if (out.at(-1)?.k !== k) { const n = out.length + 1 + (transfer ? 1 : 0); out.push({ k, label: n <= 3 ? n + 'L' : 'Year ' + n, terms: [] }); } out.at(-1).terms.push(t); }
  return out;
}
export const phase = (term, D) => (term < D.next ? 'taken' : term === D.next ? 'next' : 'future');

// ---- entries
export function prefill(D, start, plan = {}) { // plan: for Fall 2024, whichever of the two a later term holds, the first term held the other
  const l = requiredOf(start).map((g) => ({ g })), later = asksEither(start, l) && Object.entries(plan).flatMap(([t, x]) => (t > start ? x : [])).map((e) => e.g);
  if (later) { if (later.includes(EITHER[0])) l.push({ g: TORTS }); else if (later.includes('torts-and-regulation')) l.push({ g: EITHER[0] }); }
  return l.filter((e) => D.group.has(e.g));
}
export const sections = (g, term, D) => { const x = D.group.get(g); return x ? x.off.filter((o) => o.t === term) : []; };
export const offeringOf = (e, term, D) => { if (!e.g) return null; const s = sections(e.g, term, D); return (e.crn && s.find((o) => o.crn === e.crn)) || (s.length === 1 ? s[0] : null); };
// The listing an entry stands for: the chosen section, else that term's own listing, else the course's latest one.
export const listingOf = (e, term, D) => (e.g ? offeringOf(e, term, D) ?? sections(e.g, term, D)[0] ?? D.group.get(e.g)?.off.at(-1) ?? null : null);
// The only unit math in the site. v is what we count; max is higher while a variable-unit course (or a choice of sections) is still open.
export function unitsOf(e, term, D) { // {v, lo, hi, max}
  if (!e.g) { const v = Math.max(0, Number(e.u) || 0); return { v, lo: 0, hi: 8, max: v }; }
  const g = D.group.get(e.g), total = g?.yl?.u; if (total && !/^\d/.test(term)) return { v: total, lo: total, hi: total, max: total }; // on the list: both terms of a yearlong course together
  const s = sections(e.g, term, D), one = offeringOf(e, term, D), his = e.prof ? s.filter((o) => o.prof.includes(e.prof)) : [], from = one ? [one] : his.length ? his : s.length ? s : [usualClass(g, D, e.prof) ?? listingOf(e, term, D)];
  const lo = Math.min(...from.map((o) => (o ?? D.old?.get(e.g))?.u ?? 3)), hi = Math.max(lo, ...from.map((o) => o?.u2 ?? o?.u ?? lo)), set = e.u != null && Number.isFinite(+e.u), fit = (n) => Math.min(hi, Math.max(lo, n)), half = !set && term > D.next && lo !== hi ? halfUnits(g, term) : null, v = set ? fit(+e.u) : half ? fit(half) : lo;
  return { v, lo, hi, max: set || half ? v : hi };
}
export const rangeText = (lo, hi = lo) => `${lo === hi ? lo : `${lo}–${hi}`} ${lo === 1 && hi === 1 ? 'unit' : 'units'}`; // "8–9 units", the one way we write a range
export const makeEntry = (g, term, D) => { const s = sections(g, term, D); return s.length === 1 ? { g, crn: s[0].crn } : { g }; };
/** The other half that an entry still lacks, in the words of its card: "Needs its seminar", "Needs its fieldwork". */
export const needsHalf = (half) => `Needs its ${/fieldwork/i.test(half.title) ? 'fieldwork' : 'seminar'}`;
/** A plan without this course, and without the other half of a clinic, so that a term can be judged as a start. */
export const withoutIt = (s, gid, D) => { const not = [gid, halfOf(gid, D)?.id]; return { ...s, plan: Object.fromEntries(Object.entries(s.plan).map(([t, l]) => [t, t < D.next || !l ? l : l.filter((e) => !e.g || !not.includes(canonical(e.g, D)))])) }; };
export const isFieldwork = (e, term, D) => /fieldwork/i.test(listingOf(e, term, D)?.title ?? '');
// The other half of a clinic (its seminar, or its fieldwork) when `list`, the same term, does not have it. More than one: any of them will do.
export function partners(e, term, D, list) {
  const o = listingOf(e, term, D), l = (o?.pair ?? []).map((c) => D.offering.get(`${o.t}-${c}`)).filter((x) => x && D.group.has(x.g) && (/fieldwork/i.test(x.title) || /fieldwork/i.test(o.title)));
  return l.some((x) => list.some((y) => y.g && canonical(y.g, D) === x.g)) ? [] : l;
}
export const totalUnits = (list, term, D) => (list ?? []).reduce((n, e) => n + unitsOf(e, term, D).v, 0);
export const maxUnits = (list, term, D) => (list ?? []).reduce((n, e) => n + unitsOf(e, term, D).max, 0);
// What a term really holds. The plan's entries come first. A term that has started or is next and has none uses the picks of its active schedule.
// origin: 'plan' | 'schedule' | 'away' | 'before' (earlier than the student's start) | 'none'
export const readNext = (s, D) => scheduled(s, D.next, D); // the entries of next semester, for the board
export function effectiveTerm(state, term, D) {
  const none = (origin) => ({ entries: [], origin }), { start } = state.profile;
  if (isAway(state, term)) { const entries = creditThere(state, term); return entries.length ? { entries, origin: 'plan' } : none('away'); }
  if (start && term < start) return none('before');
  if (term === D.next) { const entries = readNext(state, D); return entries.length ? { entries, origin: state.plan[term]?.length ? 'plan' : 'schedule' } : none('none'); }
  const entries = term > D.next ? state.plan[term] ?? [] : tookIn(state, term, D);
  return entries.length ? { entries, origin: state.plan[term]?.length ? 'plan' : 'schedule' } : none('none');
}
export function termUnits(state, term, D) { const { entries, origin } = effectiveTerm(state, term, D), lo = totalUnits(entries, term, D), hi = maxUnits(entries, term, D); return { entries, origin, lo, hi, text: rangeText(lo, hi) }; }
export const canonical = (g, D) => D.group.get(g)?.id ?? g; // an old id of a renamed course gives the current one
// Every term that can hold something: the student's own span, or any term with data while we do not know the start.
export const termCodes = (state, D) => { const span = termsOf(state); return span.length ? span : [...new Set([...Object.keys(state.plan), ...Object.keys(state.sched).filter((t) => t <= D.next)])].sort(); };
// ---- yearlong courses hold two terms in a row
/** Every stay of a yearlong course in a plan: [{start, end}], end null when the second term is missing. [] for any other course. */
export function staysOf(state, gid, D) {
  const g = D.group.get(gid), out = []; if (!g?.yl) return out;
  const l = termCodes(state, D).filter((t) => effectiveTerm(state, t, D).entries.some((e) => e.g && canonical(e.g, D) === g.id));
  for (let i = 0; i < l.length; i++) { const on = startsIn(g, seasonOf(l[i])) && l[i + 1] === nextTermCode(l[i]); out.push({ start: l[i], end: on ? l[++i] : null }); }
  return out;
}
/** The term a yearlong course started in, when `term` is its second one. Else null. */
export const startOf = (state, gid, term, D) => staysOf(state, gid, D).find((x) => x.end === term)?.start ?? null;
/** Can a student be enrolled in this term? Yes too when we do not know their years. */
const hasTerm = (state, t) => { const span = termsOf(state); return isHere(state, t) && (!span.length || span.includes(t)); };
/** The second term that a yearlong course in `term` still lacks in the plan, or null. */
export const lacksTerm = (state, gid, term, D) => { const x = staysOf(state, gid, D).find((y) => y.start === term), t = nextTermCode(term); return x && !x.end && t >= D.next && startsIn(D.group.get(gid), seasonOf(term)) && hasTerm(state, t) ? t : null; };
/** "Fall 2027", or "Fall 2027 and Spring 2028" for a yearlong course that can start then. */
export const spanLabel = (gid, term, D) => { const g = D.group.get(gid); return g?.yl && startsIn(g, seasonOf(term)) ? `${termLabel(term)} and ${termLabel(nextTermCode(term))}` : termLabel(term); };
// Courses already taken: Map(group id -> the first term it was taken). Only terms before D.next.
export function takenMap(state, D) {
  const m = new Map(), { start } = state.profile;
  for (const t of termCodes(state, D)) {
    if (t >= D.next) continue; const { entries, origin } = effectiveTerm(state, t, D);
    for (const e of entries) if (e.g) { const g = canonical(e.g, D); if (!m.has(g)) m.set(g, t); }
    if (t === start && origin === 'none' && !isTransfer(state)) for (const g of requiredOf(start)) if (!m.has(g)) m.set(g, t);
  }
  return m;
}
export const titleOf = (e, D) => e.custom || ((t) => t && asHalf(t, e.g, D))((D.group.get(e.g) ?? D.old?.get(e.g))?.title) || 'Course no longer in the catalog';
export const chanceIn = (g, term, D) => (D.term.has(term) ? (sections(g, term, D).length ? 1 : 0) : D.group.get(g)?.fc?.[seasonOf(term)] ?? 0);

// ---- may two clinics stand in one term?
const SHORT = ['Not allowed', 'May not be allowed', 'Not advised'], LONG = ['The catalog says that students may not take these two in the same term.', 'A clinic in this term may not be started with another one. Ask it whether that holds here.', 'One of these clinics strongly advises new students not to start another in the same term.'];
/** THE ONE ANSWER to "can this clinic be taken with what else that term holds?", from the catalog's own words (group.no and group.solo, scripts/relations.mjs): null, or {short: "Not allowed in the same term as Legal Assistance: Reentry Clinic", long, soft}.
 *  others: the courses of that term, by id. soft: the catalog does not forbid it outright. A yearlong one is asked for each of its terms (term + 1: it has begun). The second half of one that starts in the other season is never a start. */
export function clinicPair(gid, term, others, state, D, began) {
  const a = D.group.get(gid); if (!a?.off?.length || !isClinic(a.off.at(-1)) || !others.length) return null;
  const stemOf = (g) => clinicName(g.title.replace(/^advanced /i, '')).split(':')[0], had = coursesIn(state, D).filter((x) => x.t < term).map((x) => D.group.get(x.g)).filter(Boolean), isNew = (g) => !/^advanced /i.test(g.title) && !(g.yl?.from && g.yl.from !== seasonOf(term)) && !had.some((x) => x === g || halfOf(g.id, D) === x);
  let worst = null; for (const b of new Set(others.map((x) => D.group.get(x)))) {
    if (!b?.off?.length || !isClinic(b.off.at(-1)) || stemOf(a) === stemOf(b) || b.base === a.id || a.base === b.id) continue; // its own halves, its advanced part and its evidence class
    const both = [[a, !began && isNew(a), b, isNew(b)], [b, isNew(b), a, !began && isNew(a)]], n = a.no && b.no && a.no !== b.no ? 0 : Math.min(...both.map(([x, xNew, y, yNew]) => (!x.solo || !xNew || !isClinic(y.off.at(-1)) || (x.solo !== 2 && !yNew) ? 9 : x.solo === 3 ? 2 : /clinic|externship/i.test(y.title) ? 0 : 1)));
    if (n < 9 && !(worst?.n <= n)) worst = { n, b };
  }
  const other = worst && fullName(worst.b, D); return worst && { other, short: `${SHORT[worst.n]} in the same term as ${other}`, long: LONG[worst.n], soft: worst.n > 0 };
}
/** The same for a later term of a plan, where a yearlong clinic fills the term after it too. */
function pairIn(g, term, state, D) {
  if (!g.off?.length || !isClinic(g.off.at(-1))) return null;
  const at = (t, began) => { const half = halfOf(g.id, D)?.id, l = effectiveTerm(state, t, D).entries.map((e) => e.g && canonical(e.g, D)).filter((x) => x && x !== g.id && x !== half); return l.length ? clinicPair(g.id, t, l, state, D, began) : null; }, began = !!g.yl && !!startOf(state, g.id, term, D);
  return at(term, began) ?? (g.yl && !began && hasTerm(state, nextTermCode(term)) ? at(nextTermCode(term), true) : null);
}

// ---- does the semester fit the course, and the professor hoped for?
const people = (l) => (l.length > 3 ? surnames(l) : andList(l)), OTHER = { fall: 'spring', spring: 'fall' }, likely = (r, s) => seasonChance(r[s].ran, r[s].of);
/** THE ONE ANSWER to "does this semester fit?". when: a term, or 'fall', 'spring', 'either'. prof: the professor hoped for. open: the terms it could move to.
 *  null when it fits or we cannot tell, else {level, short, long, better}. level: 'no', a fact of the posted catalog; 'unlikely', never or rarely in this season while the other one is better;
 *  'prof', the course runs but this professor has taught it only, or mostly and last, in the other season. better: the nearest open term (or the other season, for a season) that has no conflict, or null.
 *  'off', a course that runs every other year, in a year it would skip (offYear in lib/regular.js);
 *  'two', a clinic that may not stand beside another one of that term (clinicPair above);
 *  'year', a yearlong course that cannot start then, or that would have no second term. state: whose plan it is; the second term of a course that started before never conflicts.
 *  It counts the same classes the history shows (lib/regular.js, lib/usual.js), and never speaks against the semester that seasonFor() suggests. */
export function conflict(gid, when, prof, D, open = [], state = get()) {
  const g = D.group.get(gid), term = /^\d/.test(when ?? '') ? when : null, s = term ? seasonOf(term) : when; if (!g || !OTHER[s] || (term && term < D.next) || (g.yl && term && startOf(state, gid, term, D))) return null;
  const r = regularity(g, D), o = OTHER[s], L = term ? termLabel(term) : s,
    all = prof ? teachers({ off: recordOf(g, D) }, D) : [], name = prof && (all.some((x) => x.name !== prof && lastName(x.name) === lastName(prof)) ? prof : lastName(prof));
  const fits = (t) => (D.term.has(t) ? sections(gid, t, D).length > 0 : likely(r, seasonOf(t)) >= WEAK) && !conflict(gid, t, prof, D, [], state);
  const at = (t) => +t.slice(0, 4) * 2 + (seasonOf(t) === 'fall'), far = (t) => Math.abs(at(t) - at(term));
  const answer = (level, short, long) => ({ level, short, long, get better() { // near ties go to the later term
    if (!term && open.length && ![D.next, ...open].some((t) => seasonOf(t) === o)) return null; // no such semester is left
    return term ? open.filter((t) => t !== term && t >= D.next && OTHER[seasonOf(t)] && fits(t)).sort((x, y) => far(x) - far(y) || (x < y ? 1 : -1))[0] ?? null : likely(r, o) >= WEAK && !conflict(gid, o, prof, D, [], state) ? o : null; } });
  const year = () => (!g.yl ? null : !startsIn(g, s) ? answer('year', yearSince(g) ? `Yearlong since ${yearSince(g).slice(-4)}, starts in ${o}` : `Starts in ${o}`, `This ${yearSince(g) ? `has been a yearlong course since ${yearSince(g)}` : 'is a yearlong course'}. It starts in ${o}, and those students go on with it in ${s}, so a start in ${L} may not be possible.`)
    : term && !isHere(state, nextTermCode(term)) ? answer('year', `You are away in ${termLabel(nextTermCode(term))}`, `This course runs over two terms, and you plan to be at another school in ${termLabel(nextTermCode(term))}, its second term.`)
    : term && !hasTerm(state, nextTermCode(term)) ? answer('year', 'Takes two terms', `This is a yearlong course, and your plan has no ${termLabel(nextTermCode(term))} for its second term.`) : null);
  if (term && D.term.has(term)) {
    const l = sections(gid, term, D); if (!l.length) return answer('no', `Not listed in ${L}`, `The catalog does not list this course for ${L}.`);
    const y = year(); if (y) return y;
    if (!prof || l.some((x) => !x.prof.length || x.prof.includes(prof))) return null;
    return answer('no', `${name} is not listed in ${L}`, `The catalog lists this course for ${L} with ${people([...new Set(l.flatMap((x) => x.prof))])}, not with ${prof}.`);
  }
  const y = year(); if (y) return y; const here = r[s].ran, there = r[o].ran, two = term && pairIn(g, term, state, D); if (two) return answer('two', two.short, two.long);
  if (likely(r, s) < WEAK && likely(r, o) > likely(r, s)) return answer('unlikely', here ? (there > 2 ? `Usually in ${o}` : `Rarely in ${s}`) : there > 1 ? `Only in ${o} so far` : `Offered once, in ${o}`, `${regularWords(g, D)}. It may not run in ${L}.`);
  if (term && offYear(g, term, D)) return answer('off', offWords(g, term, D), `${someYears(g, s, D)}. Two times are a pattern, not a promise, but ${L} would be a year it skips.`);
  const mine = all.find((x) => x.name === prof), last = recordOf(g, D).filter((x) => seasonOf(x.t) === s).at(-1)?.t; if (!mine?.[o]) return null;
  if (mine[s] && (seasonChance(mine[s], r[s].of) >= WEAK || mine[o] <= mine[s] || mine.terms.includes(last))) return null; // once in this season is enough when it was the last time, or as often as in the other
  if (whoIn(g, s, D, term ?? D.next + 1)?.people.some((x) => x.names.includes(prof))) return null; // the pages name this person for the season all the same
  const often = (k) => `${mine[k]} of the last ${r[k].of} ${k}s`, late = mine[o] > 1 || mine.last === D.next, others = all.filter((x) => x[s] && x !== mine).sort((x, y) => y[s] - x[s]);
  return answer('prof', `${name} ${mine[s] ? 'mostly teaches' : late ? 'teaches' : 'taught'} it in ${o}`, `${mine[s] ? `${prof} has taught it in ${often(s)} and ${often(o)}` : mine[o] > 1 ? `${prof} has taught it only in ${o}, in ${often(o)}` : mine.last === D.next ? `${prof} is listed for ${termLabel(D.next)} and for no other term` : `${prof} taught it once, in ${termLabel(mine.last)}`}.${others.length ? ` In ${s} it was ${mine[s] ? 'also ' : ''}taught by ${surnames(others.map((x) => x.name))}.` : ''}`);
}
/** For a coming term in which the course is not Likely, and no other semester would be better: {rare, short, long}, else null. rare: thin in both seasons. Otherwise it is Possible here, and short says when it ran:
 *  "Every other spring so far: 2025 and 2027". A Likely one that was left out the last time says that too. */
export function unsureIn(gid, term, D, state = get()) {
  const g = D.group.get(gid); if (!g || !/^\d/.test(term) || D.term.has(term) || term < D.next || !OTHER[seasonOf(term)] || (g.yl && startOf(state, gid, term, D)) || ![null, 'two'].includes(conflict(gid, term, null, D, [], state)?.level ?? null)) return null;
  const r = regularity(g, D), s = seasonOf(term), p = likely(r, s), rare = p < WEAK; const gone = leftOut(g, s, D); return p >= 0.5 && !gone ? null : { rare, short: gone ? `Not offered in ${termLabel([...D.term.keys()].filter((t) => seasonOf(t) === s).sort().at(-1))}` : !rare ? `Possible: ${someYears(g, s, D).replace(/:.*/, '').replace(/^./, (x) => x.toLowerCase())}` : r.fall.ran + r.spring.ran > 1 ? 'Rarely offered' : 'Offered only once', long: `${rare ? regularWords(g, D) : someYears(g, s, D)}. It may not run in ${termLabel(term)}.` };
}
/** Only the rare ones, which the sheet calls Unlikely. */
export const rareIn = (...a) => { const c = unsureIn(...a); return c?.rare ? c : null; };
export const placedIn = (state, terms) => { const m = new Map(); for (const t of terms) for (const e of state.plan[t] ?? []) if (e.g) m.has(e.g) ? m.get(e.g).push(t) : m.set(e.g, [t]); return m; };

// ---- "Want to take": every course without a year, in three groups by semester, first choice on top.
// state.interest says which courses are on it (every mark of an older version but "no"), so an older copy of the site in another tab cannot lose one.
// state.prefs.room holds the order, with what the student noted: [{ g, prof?, u?, tag? } or an own item { custom, kind, u }].
// state.prefs.season holds the semester: { groupId or 'own:' + title: 'fall' | 'spring' | 'either' }. Without one the catalog decides (lib/regular.js).
export const ROOM = 'Want to take', SEASONS = ['fall', 'spring', 'either'], SEASON = { fall: 'Fall', spring: 'Spring', either: 'Either' }, anyOf = (k) => `any ${k === 'either' ? 'fall or spring' : k}`;
export const seasonFor = (g, D) => (D.group.has(g) ? regularity(D.group.get(g), D).season : 'either'); // where a course starts
export const termSeason = (t) => (['fall', 'spring'].includes(seasonOf(t)) ? seasonOf(t) : 'either');
const wantKey = (e, D) => (e.g ? canonical(e.g, D) : 'own:' + e.custom);
export const isSaved = (state, g) => ['must', 'want', 'maybe'].includes(state.interest[g]);
const isObj = (x) => !!x && typeof x === 'object', text = (x) => typeof x === 'string' && x.trim() !== '';
const tidyEntry = (e) => ({ g: text(e.g) ? e.g : null, ...(!text(e.g) && { custom: e.custom.slice(0, 120), ...(KINDS[e.kind] && { kind: e.kind }) }), ...(Number.isFinite(e.u) && { u: e.u }), ...(['saw', 'sp', 'pr', 'exp'].includes(e.tag) && { tag: e.tag }), ...(text(e.prof) && { prof: e.prof.slice(0, 80) }), ...(e.again && { again: 1 }) }); // again: put on the list although it was taken before
function placedAnywhere(state, D) { // Map(group id -> {term} or {term, taken}): what is still ahead comes before what was taken
  const m = new Map();
  for (const t of [...new Set([D.next, ...Object.keys(state.plan).filter((t) => t > D.next)])].sort()) for (const e of effectiveTerm(state, t, D).entries) if (e.g) { const g = canonical(e.g, D); if (!m.has(g)) m.set(g, { term: t }); }
  for (const [g, term] of takenMap(state, D)) if (!m.has(g)) m.set(g, { term, taken: true });
  return m;
}
function roomParts(state, D) { // all: every entry in order. shown: those without a term, whose course we know
  const placed = placedAnywhere(state, D), saved = new Set(Object.keys(state.interest).filter((g) => isSaved(state, g)).map((g) => canonical(g, D))), all = [];
  for (const x of Array.isArray(state.prefs?.room) ? state.prefs.room : []) {
    if (!isObj(x) || !(text(x.g) || text(x.custom))) continue; const e = tidyEntry(x);
    if (e.g) { e.g = canonical(e.g, D); if (!saved.delete(e.g)) continue; } all.push(e);
  }
  const name = (g) => D.group.get(g)?.title ?? g; // not ordered yet: by title, as older versions showed them
  all.push(...[...saved].sort((a, b) => name(a).localeCompare(name(b))).map((g) => ({ g })));
  const kept = new Map(Object.entries(isObj(state.prefs?.season) ? state.prefs.season : {}).filter(([, v]) => SEASONS.includes(v)).map(([k, v]) => [canonical(k, D), v]));
  for (const e of all) e.season = kept.get(wantKey(e, D)) ?? (e.g ? seasonFor(e.g, D) : 'either');
  return { all, shown: all.filter((e) => !e.g || (D.group.has(e.g) && (!placed.has(e.g) || (e.again && placed.get(e.g).taken)))), placed };
}
export const roomOf = (state, D) => roomParts(state, D).shown;
/** The same as { fall, spring, either }. i: the place in roomOf(). */
export const wantOf = (state, D) => { const l = roomOf(state, D).map((e, i) => ({ e, i })); return Object.fromEntries(SEASONS.map((k) => [k, l.filter((x) => x.e.season === k)])); };
/** Puts entry e in a group of the list l: before the group's n-th course, or at its end. Used inside editRoom. */
export function putIn(l, e, season, n) { e.season = season; const next = n == null ? null : l.filter((x) => x.season === season)[n]; l.splice(next ? l.indexOf(next) : l.length, 0, e); }
const saveRoom = (state, l, D) => { // each course with its semester
  const p = (state.prefs ??= {}); if (!l.length) { delete p.room; delete p.season; return; }
  p.season = Object.fromEntries(l.map((e) => [wantKey(e, D), SEASONS.includes(e.season) ? e.season : e.g ? seasonFor(e.g, D) : 'either'])); p.room = l.map(tidyEntry);
};
/** Change the list inside store.update: fn gets the entries on it, in order, and mutates them. An entry's season is its group. */
export function editRoom(state, D, fn) {
  const { all, shown, placed } = roomParts(state, D), l = [...shown]; fn(l);
  for (const e of l) if (e.g && !shown.includes(e) && placed.get(canonical(e.g, D))?.taken) e.again = 1;
  const kept = new Set(l.filter((e) => e.g).map((e) => canonical(e.g, D)));
  for (const g of Object.keys(state.interest)) if (isSaved(state, g) && shown.some((e) => e.g === canonical(g, D)) && !kept.has(canonical(g, D))) delete state.interest[g];
  for (const g of kept) if (!Object.keys(state.interest).some((k) => isSaved(state, k) && canonical(k, D) === g)) state.interest[g] = 'want';
  const out = [...l]; all.forEach((e, i) => { if (!shown.includes(e) && !(e.g && kept.has(e.g))) out.splice(Math.min(i, out.length), 0, e); }); // a course that has a term now keeps its place
  saveRoom(state, out, D);
}
/** A course gets a term: it leaves the list. Returns its entry, or null. Call before it is put in the term. */
export function leaveRoom(state, g, D) {
  const { all } = roomParts(state, D), id = canonical(g, D), i = all.findIndex((e) => e.g === id); if (i < 0) return null;
  const [{ again, season, ...e }] = all.splice(i, 1); for (const k of Object.keys(state.interest)) if (isSaved(state, k) && canonical(k, D) === id) delete state.interest[k];
  saveRoom(state, all, D); return e;
}
// What the student hopes for, in words. A paper or a reading has a supervisor.
export const supervised = (e) => !e.g && !['outside', 'language', 'visit', 'student', 'group'].includes(e.kind) && (['research', 'reading'].includes(e.kind) || ['saw', 'sp'].includes(e.tag) || (!e.kind && /supervis|paper|writing/i.test(e.custom ?? '')));
export const hopeText = (e) => (!e.prof ? '' : supervised(e) ? `Supervisor: ${e.prof}` : `Hoping for ${e.prof}`);
// Where a course is, for lists and filters: null, { term }, { term, taken: true }, or { want: true, season, rank } with rank 1 on top of its group (room: true, its older name, stays).
let where = null; subscribe(() => { where = null; });
export function whereIn(state, D) {
  const { placed, shown } = roomParts(state, D), m = new Map(placed);
  const n = { fall: 0, spring: 0, either: 0 }; for (const e of shown) { const rank = ++n[e.season]; if (e.g) m.set(e.g, { want: true, room: true, season: e.season, rank }); }
  return (g) => m.get(canonical(g, D)) ?? null;
}
/** The same for the student's own saved plan. Cheap to call for every course: worked out once after each change. */
export function whereInPlan(gid) {
  const D = catalog(); if (!D) return null; const s = get();
  if (where?.D !== D || where.s !== s) where = { D, s, at: whereIn(s, D) };
  return where.at(gid);
}

// ---- a clinic's seminar and its fieldwork are taken together, so they move together
const pairs = new WeakMap();
/** The other half of a clinic: the fieldwork of a seminar, or the seminar of a fieldwork. Null when the catalog does not tie the course to exactly one other. */
export function halfOf(gid, D) {
  if (!pairs.has(D)) {
    const m = new Map(), field = (g) => /fieldwork/i.test(g.title), withOf = (g) => { const t = g.off.at(-1)?.t; return [...new Set(g.off.filter((o) => o.t === t).flatMap((o) => (o.pair ?? []).map((c) => D.offering.get(`${t}-${c}`)?.g)))].filter((x) => x && x !== g.id && D.group.has(x)); };
    for (const g of new Set(D.group.values())) { if (!field(g)) continue; const [a, more] = withOf(g), x = !more && D.group.get(a); if (x && !field(x) && withOf(x).length === 1 && withOf(x)[0] === g.id) { m.set(g.id, x); m.set(x.id, g); } }
    pairs.set(D, m);
  }
  return pairs.get(D).get(canonical(gid, D)) ?? null;
}
/** The name of both halves together: "Housing Clinic". */
export const clinicName = (title) => title.replace(/:? *\b(seminar|fieldwork)$/i, '').trim();
/** The catalog names some fieldwork unlike its seminar ("Worker and Immigrant Rights Advocacy: Fieldwork" beside "... Advocacy Clinic: Seminar"). Both halves get the clinic's name, so that they are one clinic wherever names are counted. */
export const asHalf = (title, gid, D) => { const o = gid && /fieldwork$/i.test(title) && halfOf(gid, D); return o ? `${clinicName(o.title)}: Fieldwork` : title; };
/** What to call a course where its other half goes along with it. */
export const fullName = (g, D) => (halfOf(g.id, D) ? clinicName(asHalf(g.title, g.id, D)) : g.title);
/** Units of a course, with those of its other half. */
export const fullUnits = (g, D) => { const l = [g, halfOf(g.id, D)].filter(Boolean).map((x) => x.off.at(-1)), lo = l.reduce((n, o) => n + (o.u ?? 0), 0), hi = l.reduce((n, o) => n + (o.u2 ?? o.u ?? 0), 0); return l.some((o) => o.u == null) ? '' : rangeText(lo, hi); };
/** Units of a yearlong course, both terms in view: "4 units over two terms", "4 units in each of two terms". */
export const yearUnits = (g, D) => (g.yl?.u ? `${rangeText(g.yl.u)} over two terms` : `${fullUnits(g, D)} in each of two terms`);
const sameHalf = (f, s) => f.g !== s.g && f.season === s.season && (!f.tag || f.tag === s.tag) && (!f.prof || f.prof === s.prof);
/** The fieldwork that shares the card of its seminar `e` in the list `l`, or null. It has a card of its own once the student has noted something else about it. */
export const halfWith = (e, l, D) => { const o = e.g && !/fieldwork/i.test(titleOf(e, D)) && halfOf(e.g, D); return (o && l.find((x) => x.g === o.id && sameHalf(x, e))) || null; };
/** Is this the fieldwork that stands on its seminar's card? */
/** How many courses a list shows: a clinic with its fieldwork is one. */
export const courseCount = (l, D) => l.filter((e) => !isTucked(e, l, D)).length;
export const isTucked = (e, l, D) => { const o = e.g && /fieldwork/i.test(titleOf(e, D)) && halfOf(e.g, D); return !!o && l.some((x) => x.g === o.id && sameHalf(e, x)); };
const spots = (s, D) => { const { placed, shown } = roomParts(s, D), m = new Map(); for (const e of shown) if (e.g) m.set(e.g, e.season); for (const [g, x] of placed) if (!m.has(g)) m.set(g, x.taken ? 'taken' : x.term); return (g) => m.get(g) ?? ''; };
/** Wraps a change to the plan: when one half of a clinic is added, moved or taken out, the other half goes along, unless it stands somewhere else by the student's own choice.
 *  editTerm: nextterm.js edit(), for changes that reach a term. */
export const together = (D, fn, editTerm) => bothTerms(D, (s, settle) => {
  const was = spots(s, D); fn(s); settle(); const now = spots(s, D), done = new Set();
  for (const e of roomOf(s, D)) { const l = roomOf(s, D), o = halfWith(e, l, D); if (o && was(o.g) === was(e.g) && l.indexOf(o) !== l.findIndex((x) => x.g === e.g) + 1) editRoom(s, D, (r) => { const [x] = r.splice(r.findIndex((y) => y.g === o.g), 1); r.splice(r.findIndex((y) => y.g === e.g) + 1, 0, x); }); } // ranked together

  for (const g of D.groups) {
    const o = halfOf(g.id, D); if (!o || done.has(o.id)) continue; if (now(g.id) === was(g.id)) continue; done.add(g.id);
    if (was(o.id) !== was(g.id) || now(o.id) !== was(o.id) || [was(g.id), now(g.id)].includes('taken')) continue;
    const from = was(o.id), to = now(g.id), term = (x) => /^\d/.test(x); if ((term(from) || term(to)) && !editTerm) continue;
    if (to === D.next && !sections(o.id, to, D).length) continue;
    const own = term(from) ? { ...effectiveTerm(s, from, D).entries.find((e) => e.g === o.id) } : roomOf(s, D).find((e) => e.g === o.id) ?? {}, { crn, live, again, season, ...kept } = own;
    if (term(from)) editTerm(s, from, D, (l) => { const i = l.findIndex((e) => e.g === o.id); if (i >= 0) l.splice(i, 1); }); else leaveRoom(s, o.id, D);
    if (term(to)) editTerm(s, to, D, (l) => { if (l.some((e) => e.g === o.id)) return; const i = l.findIndex((e) => e.g === g.id); l.splice(i + 1, 0, { ...kept, ...makeEntry(o.id, to, D) }); });
    else if (to) editRoom(s, D, (l) => { const n = l.filter((e) => e.season === to).findIndex((e) => e.g === g.id); putIn(l, { ...kept, g: o.id }, to, n + 1); });
  }
}, editTerm);
/** Wraps a change to the plan: a yearlong course that gets a term also gets the one after it, its two terms move and leave together, and what the student noted in one (the professor, a paper, its part of
 *  the units) holds for the other. An entry with start: 1 is where it is to start, whatever stood there. fn(s, settle): settle() does this at once, for a change that comes in steps. */
export const bothTerms = (D, fn, editTerm) => (s) => {
  const year = D.groups.filter((g) => g.yl), at = (x = s) => { const m = new Map(year.map((g) => [g.id, new Map()])); if (year.length) for (const t of termCodes(x, D)) for (const e of effectiveTerm(x, t, D).entries) if (e.g) m.get(canonical(e.g, D))?.set(t, { ...e }); return m; };
  if (!editTerm || !year.length) return fn(s, () => {});
  const was = at(), stays = new Map(year.map((g) => [g.id, staysOf(s, g.id, D)])), done = new Set(), before = (t) => (seasonOf(t) === 'fall' ? t.slice(0, 4) + '01' : +t.slice(0, 4) - 1 + '03');
  const settle = () => {
    const now = at();
    for (const g of year) {
      if (done.has(g.id)) continue; const a = was.get(g.id), b = now.get(g.id), here = (t) => t >= D.next, out = (t) => editTerm(s, t, D, (l) => { const i = l.findIndex((e) => e.g && canonical(e.g, D) === g.id); if (i >= 0) l.splice(i, 1); });
      const set = (t, v) => editTerm(s, t, D, (l) => { const i = l.findIndex((e) => e.g && canonical(e.g, D) === g.id), { crn, live, from, start, ...e } = { ...v }, x = { ...e, ...makeEntry(g.id, t, D) }; if (i < 0) l.push(x); else l[i] = { ...x, ...(l[i].crn && { crn: l[i].crn }) }; });
      const added = [...b.keys()].filter((t) => !a.has(t)), gone = [...a.keys()].filter((t) => !b.has(t)), told = [...b].find(([, e]) => e.start)?.[0], all = stays.get(g.id);
      const split = (first, second, u, lead = first) => { const T = g.yl.u, other = lead === first ? second : first, n = unitsOf({ g: g.id }, lead, D); if (!T || n.lo === n.hi) return; const k = Math.min(n.hi, Math.max(n.lo, u ?? halfUnits(g, lead))); set(lead, { ...at().get(g.id).get(lead), u: k }); set(other, { ...at().get(g.id).get(other), u: T - k }); };
      if (!added.length && !gone.length && !told) { // only what is noted about it may have changed
        for (const { start, end } of all) {
          if (!end || !here(start)) continue; const lead = [start, end].find((t) => ['prof', 'tag', 'u'].some((k) => a.get(t)[k] !== b.get(t)[k])); if (!lead) continue; const other = lead === start ? end : start, x = b.get(lead), y = { ...b.get(other) };
          for (const k of ['prof', 'tag']) if (x[k] !== a.get(lead)[k] && (k === 'prof' || [x.tag, a.get(lead).tag].some((v) => ['saw', 'sp'].includes(v)))) { if (x[k]) y[k] = x[k]; else delete y[k]; }
          set(other, y); if (x.u !== a.get(lead).u) split(start, end, x.u, lead); done.add(g.id);
        }
        continue;
      }
      done.add(g.id); let start = told ?? added[0];
      if (!start) { for (const t of gone) { const x = all.find((y) => y.start === t || y.end === t), o = x && (x.start === t ? x.end : x.start); if (o && here(o) && b.has(o)) out(o); } continue; } // one of its terms left, so the other does too
      if (!here(start)) continue; const own = b.get(start);
      if (!told) { const second = gone.some((t) => all.some((x) => x.end === t)), p = before(start); if ((second && here(p) && startsIn(g, seasonOf(p)) && hasTerm(s, p) && p !== s.profile.start) || (b.has(p) && !all.some((x) => x.end === p) && startsIn(g, seasonOf(p)))) start = p; } // its second term was moved, or the one that was missing was added
      const end = nextTermCode(start), two = startsIn(g, seasonOf(start)) && hasTerm(s, end);
      for (const t of b.keys()) if (here(t) && t !== start && !(two && t === end)) out(t);
      if (here(start)) set(start, { ...own }); if (!two) continue; const { u, ...rest } = own; set(end, rest); if (here(start)) split(start, end, u); else if (g.yl.u && b.get(start)?.u != null) set(end, { ...rest, u: g.yl.u - b.get(start).u });
    }
  };
  fn(s, settle); settle(); for (const l of Object.values(s.plan)) for (const e of l ?? []) delete e.start;
};

/** Puts a course on "Want to take", at the end of the group for `season`, or of the one the catalog suggests. A course that has a term ahead stays there. Returns Undo. */
export function addToWant(gid, season) {
  const D = catalog(), at = whereInPlan(gid); if (!D?.group.has(gid) || (at?.term && !at.taken)) return () => {}; const g = canonical(gid, D);
  return update('plan', together(D, (s) => editRoom(s, D, (l) => { const i = l.findIndex((e) => e.g === g), e = i < 0 ? { g } : l[i]; if (i >= 0) { if (!season || season === e.season) return; l.splice(i, 1); } putIn(l, e, SEASONS.includes(season) ? season : seasonFor(g, D)); })));
}

// ---- picker order
export const NARROW = /clinic|fieldwork|directed research|externship|project|reading group|rdggrp|forum|colloquium|workshop/i;
// How common a choice it is, 0 to 1: the courses most students take, in most years, come before a seminar of twelve. Seats stand in until enrollment has loaded.
export const standing = (g, D) => {
  const last = [...new Set(g.off.map((o) => o.t))].sort().slice(-4), ns = g.off.filter((o) => last.includes(o.t)).map((o) => sizeOf(o, D)?.n ?? Math.min(o.cap ?? 0, 60) / 2);
  return Math.min(Math.max(0, ...ns), 80) / 80 * 0.7 + last.length / 4 * 0.3 - (NARROW.test(g.title) ? 0.5 : 0);
};
export function rankFor(term, state, D, groups) { // term 'room': any season will do // no groups given: browse, best first; given (search hits): keep offered ones first
  const placed = placedIn(state, Object.keys(state.plan)), first = term === state.profile.start && !isTransfer(state);
  return (groups ?? D.groups).map((g, i) => {
    const p = term === 'room' ? Math.max(g.fc?.fall ?? 0, g.fc?.spring ?? 0) : chanceIn(g.id, term, D), like = +isSaved(state, g.id);
    return { g, p, placed: placed.get(g.id), s: groups ? (p >= WEAK ? 100 : 0) + like * 4 - i : Math.min(p, 0.5) * 2 + like * 2 + standing(g, D) - (placed.has(g.id) ? 3 : 0) };
  }).filter((x) => groups || (x.p > 0.05 && (first || !x.g.off.at(-1)?.req.includes('first')))).sort((a, b) => b.s - a.s || a.g.title.localeCompare(b.g.title));
}
