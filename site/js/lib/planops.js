// Pure helpers for the long-term plan board. Nothing here touches the DOM or the store.
// A plan entry is { g: groupId|null, crn?, u?, tag?: 'sp'|'saw'|'pr'|'exp', custom?: title, kind?: a KINDS key, the same words lib/requirements.js uses }.
import { nextTermCode, seasonOf, termLabel, shortName, surnames, andList } from './format.js';
import { get, update, isTransfer, isAway, isVisit, termsOf, canceled, scheduled, sorted, tookIn, catalog, subscribe, JOINT } from './store.js';
import { MISSING, missingIn, stillListing, termOver } from './dates.js';
import { halfUnits, startsIn, usualClass, yearSince } from './regular.js';
import { counted, lately, noneSince, notIn, OTHER, record, recordOf, windowOf, withYears } from './record.js';
import { lastTaught, teachers, teachesHere } from './profhist.js';
import { sizeOf, sizesOld } from './sizes.js';
import { isClinic } from './filters.js';
import { came, firstOf } from './dates.js';
import { addOver } from './bids.js';
import { coursesIn } from './relations.js';
export { canceled, isTransfer, isAway, isVisit, JOINT };
/** A term is over when its exams are (lib/dates.js). Between the day the site moves on and that day it is running: no longer planned, not finished either. */
export const isOver = (t, D) => t < D.next && termOver(t), isRunning = (t, D) => t < D.next && !termOver(t);
/** The site plans a term once most of it is posted, and the rest follows until bidding opens. Until then a missing course is "Not listed yet", which speaks for no move. */
export const filling = (t, D) => t === D.next && stillListing(t), LOST = 'No longer in the catalog', notListed = (t) => MISSING[missingIn(t)] + (missingIn(t) === 'never' ? ` in ${termLabel(t)}` : ''); // in words that stand alone: lib/dates.js decides
/** What a term held that was only planned or waitlisted: My plan asks which of it was taken. */
export const UNCONFIRMED = 'Planned, not confirmed'; // how every other place where the plan is shown says it
export const askedIn = (s, t, D) => (t < D.next && !(s.profile.start && t < s.profile.start) ? sorted(s, t, D).ask : []);

/** The courses that the school assigned in the first term of this class. [] when the catalog of that fall does not tell, and then no page names any. */
export const requiredOf = (start) => firstOf(start)?.set ?? [];
/** For a class of which each student took Criminal Law or Torts: the two, and is it still open which one? */
export const eitherOf = (start) => firstOf(start)?.either ?? [], asksEither = (start, l) => eitherOf(start).length > 0 && !l.some((e) => eitherOf(start).includes(e.g));
/** Every course that was ever assigned, in the years we have. */
export const assignedEver = () => new Set(Object.values(came.first).flatMap((x) => [...x.set, ...(x.either ?? [])]));
// Versions of this site before 2027 filled in the five of Fall 2025 for everyone. Untouched, that list says nothing about Torts. A student who names Torts has it last on the list.
const isTorts = (e) => /^torts/.test(e.g ?? '');
export const wrongFirst = (start, l) => !!start && start < '202503' && !!firstOf(start) && !!l?.some(isTorts) && ((all) => l.every((e) => all.has(e.g) && !e.crn))(assignedEver()) && !requiredOf(start).some((g) => isTorts({ g })) && !(eitherOf(start).length && isTorts(l.at(-1)));
export const isPrefill = (start, l) => !!l && (wrongFirst(start, l) || (l.length === requiredOf(start).length && l.every((e) => requiredOf(start).includes(e.g) && !e.crn)));
export const KINDS = { research: 'Supervised research or writing', reading: 'Supervised reading', student: 'Journal, moot court or other student activity', field: 'Externship fieldwork', outside: 'Course outside the Law School', language: 'Foreign language class', visit: 'Semester at another law school', group: 'Reading group', class: 'Law School class not chosen yet, or not in our list' };
export let LOW = 12, HIGH = 16; // units in a term, for the class of the student at hand (lib/degree.js)
export const setRange = (lo, hi) => { LOW = lo; HIGH = hi; };

/** Units from the other school of a joint degree, as one entry of a term there. They count like other work outside the Law School (Bulletin, Joint Degrees), and nothing else in such a term does. */
export const creditThere = (s, term) => (s.profile.joint ? (s.plan[term] ?? []).filter((e) => e.custom === JOINT && !e.ask) : []);
/** The terms a student spends here. */
export const isHere = (s, term) => !isAway(s, term) && !isVisit(s, term);

// ---- terms and years
export const addTerms = (code, n) => { let c = code; for (let i = 0; i < n; i++) c = nextTermCode(c); return c; };
const fallOf = (code) => (seasonOf(code) === 'fall' ? code : +code.slice(0, 4) - 1 + '03'); // the fall that opens this school year
export function classChoices(next) { // who is in which year in the school year of `next`. For a student who is asked, that is yearAsk().fall (lib/dates.js)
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
export function prefill(D, start, plan = {}) { // plan: of Criminal Law and Torts, whichever a later term holds, the first term held the other
  const l = requiredOf(start).map((g) => ({ g })), [crim, torts] = eitherOf(start), later = crim ? Object.entries(plan).flatMap(([t, x]) => (t > start ? x : [])).filter((e) => e.g) : [];
  if (later.some((e) => e.g === crim)) l.push({ g: torts }); else if (later.some(isTorts)) l.push({ g: crim });
  return l.filter((e) => D.group.has(e.g));
}
export const sections = (g, term, D) => { const x = D.group.get(g); return x ? x.off.filter((o) => o.t === term) : []; };
export const offeringOf = (e, term, D) => { if (!e.g) return null; const s = sections(e.g, term, D); return (e.crn && s.find((o) => o.crn === e.crn)) || (e.crn && gone(e, term, D)) || (s.length === 1 ? s[0] : null); };
// A class of a term that the list no longer has, once its page has loaded the older ones (lib/past.js): the same course alone, so that a finished term keeps its units and grading for good.
const gone = (e, term, D) => { const o = term < D.next && (D.offering.get(`${term}-${e.crn}`) ?? D.past?.off.find((x) => x.t === term && x.crn === e.crn)); return o && canonical(o.g, D) === canonical(e.g, D) ? o : null; };
// The listing an entry stands for: the chosen section, else that term's own listing, else the course's latest one.
export const listingOf = (e, term, D) => (e.g ? offeringOf(e, term, D) ?? sections(e.g, term, D)[0] ?? D.group.get(e.g)?.off.at(-1) ?? null : null);
// The only unit math in the site. v is what we count; max is higher while a variable-unit course (or a choice of sections) is still open.
export function unitsOf(e, term, D) { // {v, lo, hi, max}
  if (!e.g) { const v = Math.max(0, Number(e.u) || 0); return { v, lo: 0, hi: 8, max: v }; }
  const g = D.group.get(e.g), total = g?.yl?.u; if (total && !/^\d/.test(term)) return { v: total, lo: total, hi: total, max: total }; // on the list: both terms of a yearlong course together
  const all = sections(e.g, term, D); if (!all.length && g && term === D.next && missingIn(term) !== 'yet') return { v: 0, lo: 0, hi: 0, max: 0 }; // next semester's list stands and this course is not in it, so it adds nothing, here as on the Schedule page
  const told = all.filter((o) => o.u != null), s = told.length ? told : all, one = offeringOf(e, term, D), his = e.prof ? s.filter((o) => o.prof.includes(e.prof)) : [], from = one ? [one] : his.length ? his : s.length ? s : [usualClass(g, D, e.prof) ?? listingOf(e, term, D)];
  const lo = Math.min(...from.map((o) => { const x = o ?? D.old?.get(e.g); return x ? x.u ?? 0 : 3; })), /* a class whose units the catalog does not state counts as none, as on the Schedule page, and both say so */ hi = Math.max(lo, ...from.map((o) => o?.u2 ?? o?.u ?? lo)), set = e.u != null && Number.isFinite(+e.u), fit = (n) => Math.min(hi, Math.max(lo, n)), half = !set && term > D.next && lo !== hi ? halfUnits(g, term) : null, v = set ? fit(+e.u) : half ? fit(half) : lo;
  return { v, lo, hi, max: set || half ? v : hi };
}
/** Said on the card of such a class. */
export const NO_UNITS = 'Its units are not stated, so none are counted', noUnits = (e, term, D) => offeringOf(e, term, D)?.u === null;
export const rangeText = (lo, hi = lo) => lo == null ? 'units not stated' : `${lo === hi ? lo : `${lo}–${hi}`} ${lo === 1 && hi === 1 ? 'unit' : 'units'}`; // "8–9 units", the one way we write a range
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
/** Does a running total stand for the finished terms, so that nobody has to list them? Not for a transfer, whose earlier units are those of the first law school. */
export const hasTotal = (s) => !isTransfer(s) && !!s.profile.credit?.units;
/** Is this term inside that total? It goes through the term before credit.asOf. */
export const inTotal = (s, t, D) => hasTotal(s) && t < (s.profile.credit.asOf ?? D.next);
/** Terms here that are over, or closed for add/drop, by the list or by the calendar (the list may have stopped), and hold nothing or a question that is still open, while no total stands for them: nobody can say then what is missing. The first term is known, except a transfer's. */
export const notEntered = (s, D) => (!s.profile.start ? [] : termsOf(s).filter((t) => (t < D.next || addOver(t)) && !inTotal(s, t, D) && !isAway(s, t) && (isTransfer(s) || t !== s.profile.start) && (!effectiveTerm(s, t, D).entries.length || askedIn(s, t, D).length)));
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

// ---- may two clinics stand in one term?
const SHORT = ['Not allowed', 'May not be allowed', 'Not advised'], LONG = ['The catalog says that students may not take these two in the same term.', 'A clinic in this term may not be started with another one. Ask it whether that holds here.', 'One of these clinics strongly advises new students not to start another in the same term.'];
/** THE ONE ANSWER to "can this clinic be taken with what else that term holds?", from the catalog's own words (group.no and group.solo, scripts/relations.mjs): null, or {short: "Not allowed in the same term as Legal Assistance: Reentry Clinic", long, soft}.
 *  others: the courses of that term, by id. soft: the catalog does not forbid it outright. A yearlong one is asked for each of its terms (term + 1: it has begun). The second half of one that starts in the other season is never a start. */
export function clinicPair(gid, term, others, state, D, began) {
  const a = D.group.get(gid); if (!a?.off?.length || !isClinic(a.off.at(-1)) || !others.length) return null;
  const stemOf = (g) => clinicName(g.title.replace(/^advanced /i, '')).split(':')[0], had = coursesIn(state, D).filter((x) => x.t < term).map((x) => D.group.get(x.g)).filter(Boolean), isNew = (g) => !/^advanced /i.test(g.title) && !(g.yl?.from && g.yl.from !== seasonOf(term)) && !had.some((x) => x === g || halfOf(g.id, D) === x);
  const tied = (x, y) => x.off.some((o) => o.pair?.some((c) => D.offering.get(`${o.t}-${c}`)?.g === y.id)); // seminar and fieldwork under two names, which the catalog itself ties together
  let worst = null; for (const b of new Set(others.map((x) => D.group.get(x)))) {
    if (!b?.off?.length || !isClinic(b.off.at(-1)) || stemOf(a) === stemOf(b) || b.base === a.id || a.base === b.id || tied(a, b) || tied(b, a)) continue; // its own halves, its advanced part and its evidence class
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
const people = (l) => (l.length > 3 ? surnames(l) : andList(l));
/** THE ONE ANSWER to "does this semester fit?". when: a term, or 'fall', 'spring', 'either'. prof: the professor hoped for. open: the terms it could move to.
 *  null when nothing speaks against it, else {level, short, long, better}. level: 'no', a fact of the posted catalog, which always comes before the record; 'season', the course has not run in this season lately or ever (lib/record.js);
 *  'prof', this professor has not taught it in this season in the last four, or nothing at all here in the last four terms; 'two', a clinic that may not stand beside another one of that term (clinicPair above);
 *  'year', a yearlong course that cannot start then, or that would have no second term. state: whose plan it is; the second term of a course that started before never conflicts.
 *  better: the nearest open term (or the other season, for a season) that has no conflict, or null. */
export function conflict(gid, when, prof, D, open = [], state = get()) {
  const g = D.group.get(gid), term = /^\d/.test(when ?? '') ? when : null, s = term ? seasonOf(term) : when; if (!g || !OTHER[s] || (term && term < D.next) || (g.yl && term && (!D.term.has(term) || sections(gid, term, D).length) && startOf(state, gid, term, D))) return null;
  const r = record(g, D), o = OTHER[s], L = term ? termLabel(term) : s,
    all = prof ? teachers({ off: recordOf(g, D) }, D) : [], name = prof && shortName(prof);
  const fits = (t) => (D.term.has(t) ? sections(gid, t, D).length > 0 : lately(r[seasonOf(t)])) && !conflict(gid, t, prof, D, [], state);
  const at = (t) => +t.slice(0, 4) * 2 + (seasonOf(t) === 'fall'), far = (t) => Math.abs(at(t) - at(term));
  const answer = (level, short, long) => ({ level, short, long, get better() { // near ties go to the later term
    if (!term && open.length && ![D.next, ...open].some((t) => seasonOf(t) === o)) return null; // no such semester is left
    return term ? open.filter((t) => t !== term && t >= D.next && OTHER[seasonOf(t)] && fits(t)).sort((x, y) => far(x) - far(y) || (x < y ? 1 : -1))[0] ?? null : lately(r[o]) && !conflict(gid, o, prof, D, [], state) ? o : null; } });
  const year = () => (!g.yl ? null : !startsIn(g, s) ? answer('year', yearSince(g) ? `Yearlong since ${yearSince(g).slice(-4)}, starts in ${o}` : `Starts in ${o}`, `This ${yearSince(g) ? `has been a yearlong course since ${yearSince(g)}` : 'is a yearlong course'}. It starts in ${o}, and those students go on with it in ${s}, so a start in ${L} may not be possible.`)
    : term && !isHere(state, nextTermCode(term)) ? answer('year', `You are away in ${termLabel(nextTermCode(term))}`, `This course runs over two terms, and you plan to be at another school in ${termLabel(nextTermCode(term))}, its second term.`)
    : term && !hasTerm(state, nextTermCode(term)) ? answer('year', 'Takes two terms', `This is a yearlong course, and your plan has no ${termLabel(nextTermCode(term))} for its second term.`) : null);
  if (term && D.term.has(term)) {
    const l = sections(gid, term, D); if (!l.length) { const how = missingIn(term), short = notListed(term); return how === 'yet' ? { level: 'no', short, long: `The catalog does not list this course for ${L} yet. YLS is still adding classes.`, better: null } : answer('no', short, how === 'sofar' ? `The catalog does not list this course for ${L} so far. YLS can still add classes until add/drop ends.` : `This course did not run in ${L}.`); }
    const y = year(); if (y) return y;
    if (!prof || l.some((x) => !x.prof.length || x.prof.includes(prof))) return null;
    return answer('no', `${name} is not listed in ${L}`, `The catalog lists this course for ${L} with ${people([...new Set(l.flatMap((x) => x.prof))])}, not with ${prof}.`);
  }
  const y = year(); if (y) return y; const two = term && pairIn(g, term, state, D); if (two) return answer('two', two.short, two.long);
  const untried = !r[s].of && r[o].ran > 0; // no such term since the course began: nothing speaks against it
  if (!untried && !lately(r[s])) return answer('season', notIn(r[s]), `${withYears(r[s])}.${r[o].ran && r[s].level !== 'new' ? ` ${withYears(r[o])}.` : ''}`);
  if (!prof) return null; if (lastTaught(prof, D) && !teachesHere(prof, D)) return answer('prof', `${name} has not taught at YLS lately`, `The last class that ${prof} taught at YLS was in ${termLabel(lastTaught(prof, D))}.`);
  const mine = all.find((x) => x.name === prof)?.terms ?? [], within = (k) => windowOf(k, D).filter((t) => mine.includes(t)); if (untried || mine.some((t) => seasonOf(t) === s && t >= (windowOf(s, D)[0] ?? ''))) return null; // also in the term that is being listed
  const there = within(o), others = [...new Set(recordOf(g, D).filter((x) => r[s].terms.includes(x.t)).reverse().flatMap((x) => x.prof))].filter((n) => teachesHere(n, D));
  return answer('prof', `${name} has not taught it in a ${s} lately`, `${there.length ? `${prof} taught it in ${andList(there.map(termLabel))}` : mine.length ? `The catalog last lists ${prof} with it in ${termLabel(mine.at(-1))}` : `Our record has no class of this course with ${prof}`}.${others.length ? ` In ${s} it was taught by ${surnames(others)}.` : ''}`);
}
/** For a coming term that is not posted: the plain fact where the record of this season is thin, and nothing else speaks against it: {short, long}, else null. "Ran 2 of the last 4 falls", or "First listed here in Fall 2026". */
export function unsureIn(gid, term, D, state = get()) {
  const g = D.group.get(gid), s = seasonOf(String(term)); if (!g || !/^\d{4}0[13]$/.test(term) || D.term.has(term) || term < D.next || (g.yl && startOf(state, gid, term, D)) || ![null, 'two'].includes(conflict(gid, term, null, D, [], state)?.level ?? null)) return null;
  const x = record(g, D), r = x[s]; if (!r.of && x[OTHER[s]].ran && !D.freshness?.old) return { short: noneSince(x, s, D), long: `This course was first listed here in ${termLabel(x[OTHER[s]].first || x.last)}, and ${/on record/.test(noneSince(x, s, D)) ? `our record has no ${s}` : `there has been no ${s}`} since. ${termLabel(term)} is not ${D.posting?.some((p) => p.code === term) ? 'fully ' : ''}posted yet.` };
  return ['some', 'new'].includes(r.level) ? { short: counted(r), long: `${withYears(r)}.${D.freshness?.old ? '' /* nobody knows what was posted since our list was read */ : ` ${termLabel(term)} is not ${D.posting?.some((p) => p.code === term) ? 'fully ' : ''}posted yet.`}` } : null;
}
export const placedIn = (state, terms) => { const m = new Map(); for (const t of terms) for (const e of state.plan[t] ?? []) if (e.g) m.has(e.g) ? m.get(e.g).push(t) : m.set(e.g, [t]); return m; };

// ---- "Want to take": every course without a year, in three groups by semester, first choice on top.
// state.interest says which courses are on it (every mark of an older version but "no"), so an older copy of the site in another tab cannot lose one.
// state.prefs.room holds the order, with what the student noted: [{ g, prof?, u?, tag? } or an own item { custom, kind, u }].
// state.prefs.season holds the semester: { groupId or 'own:' + title: 'fall' | 'spring' | 'either' }. Without one the catalog decides (lib/record.js).
export const ROOM = 'Want to take', SEASONS = ['fall', 'spring', 'either'], SEASON = { fall: 'Fall', spring: 'Spring', either: 'Either' }, anyOf = (k) => `any ${k === 'either' ? 'fall or spring' : k}`;
export const seasonFor = (g, D) => (D.group.has(g) ? record(D.group.get(g), D).season : 'either'); // where a course starts
export const termSeason = (t) => (['fall', 'spring'].includes(seasonOf(t)) ? seasonOf(t) : 'either');
const wantKey = (e, D) => (e.g ? canonical(e.g, D) : 'own:' + e.custom);
export const isSaved = (state, g) => ['must', 'want', 'maybe'].includes(state.interest[g]);
const isObj = (x) => !!x && typeof x === 'object', text = (x) => typeof x === 'string' && x.trim() !== '';
const tidyEntry = (e) => ({ g: text(e.g) ? e.g : null, ...(!text(e.g) && { custom: e.custom.slice(0, 120), ...(KINDS[e.kind] && { kind: e.kind }) }), ...(Number.isFinite(e.u) && { u: e.u }), ...(['saw', 'sp', 'pr', 'exp'].includes(e.tag) && { tag: e.tag }), ...(text(e.prof) && { prof: e.prof.slice(0, 80) }), ...(['g', 'cf'].includes(e.gr) && { gr: e.gr }), ...(e.again && { again: 1 }) }); // again: put on the list although it was taken before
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
export const clinicName = (title) => title.replace(/(\s*:|\s+[-–—])?\s*\b(seminar|fieldwork)$/i, '').trim() || title;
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

export const NARROW = /clinic|fieldwork|directed research|externship|project|reading group|rdggrp|forum|colloquium|workshop/i;
// How common a choice it is, 0 to 1: the courses most students take, in most years, come before a seminar of twelve. Seats stand in until enrollment has loaded.
export const standing = (g, D) => {
  const last = [...new Set(g.off.map((o) => o.t))].sort().slice(-4), ns = g.off.filter((o) => last.includes(o.t)).map((o) => (sizesOld(D) ? null : sizeOf(o, D)?.n) ?? Math.min(o.cap ?? 0, 60) / 2);
  return Math.min(Math.max(0, ...ns), 80) / 80 * 0.7 + last.length / 4 * 0.3 - (NARROW.test(g.title) ? 0.5 : 0);
};
