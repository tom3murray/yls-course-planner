// Bidding, waitlist and add/drop logic. Pure functions, safe in Node tests.
import { ENROLL, inMap, seasonOf, yaleDay, date, termLabel, nextTermCode } from './format.js';
import { denies, sure, spares } from './denies.js';
import { get } from './store.js';
import { TERM_DATES, came, lastDay } from './dates.js';
import { coursesIn, missingPre } from './relations.js';

const iso = (t) => (typeof t === 'string' ? t.slice(0, 10) : yaleDay(t));
/** The official days of a term, each [first, last], as Yale's pages gave them: {bid, add}. What we do not know is missing, and then no page says at which stage we are. */
export const datesFor = (term) => ({ bid: came.enroll[term]?.bidding, add: came.enroll[term]?.adddrop });
/** id: 'before', 'bidding', 'results' (bidding is over and add/drop not open yet), 'adddrop', 'done', or 'unknown'. Only from official dates, and from the end of the term. */
export function phaseFor(term, today = new Date()) {
  const { bid, add } = datesFor(term), t = iso(today);
  return { bid, add, id: (add ? t > add[1] : t > lastDay(term)) ? 'done' : add && t >= add[0] ? 'adddrop' : !bid ? 'unknown' : t < bid[0] ? 'before' : t <= bid[1] ? 'bidding' : 'results' };
}
// ---- the stage we are in, in words. All of it follows the dates above, so a new term needs no new text.
export const SEATS = 'https://courses.law.yale.edu/'; // shows a student's own seats, and free ones, after they sign in. We cannot see either
const FAR = { month: 'long', day: 'numeric' }, dayOf = (x) => date(x, FAR), spanOf = ([a, b]) => `${dayOf(a)} to ${a.slice(0, 7) === b.slice(0, 7) ? +b.slice(8) : dayOf(b)}`;
const usualOf = (term, k) => { const x = came.usual[seasonOf(term)]?.[k], y = +term.slice(0, 4) - (term.endsWith('01') && k === 'bidding' ? 1 : 0); return x && x.map((d) => `${y}-${d}`); };
/** When it usually is, never to the day: "in January", "from late June to early July". '' when we have no year to go by. */
function usually(term, k) {
  const x = usualOf(term, k); if (!x) return ''; const month = (d) => date(d, { month: 'long' }), part = (d) => `${+d.slice(8) < 11 ? 'early' : +d.slice(8) < 21 ? 'mid' : 'late'} ${month(d)}`, [a, b] = x.map(part);
  return ` usually ${a === b ? `in ${a}` : month(x[0]) === month(x[1]) ? `in ${month(x[0])}` : `from ${a} to ${b}`}`;
}
/** The first day of bidding, or the usual one: only to know when a list has become old, never to say that bidding has begun. */
export const bidStart = (term) => (datesFor(term).bid ?? usualOf(term, 'bidding'))?.[0];
const LOOK = 'See YLS:Courses for the dates.', isEarly = (id) => id === 'before' || id === 'bidding', isOver = (id) => ['results', 'adddrop', 'done'].includes(id);
const usualLine = (term, k) => { const u = usually(term, k); return u ? `${k === 'bidding' ? 'Bidding' : 'Add/drop'} is${u}. ${LOOK}` : `YLS:Courses has the dates of ${k === 'bidding' ? 'bidding' : 'add/drop'}.`; };
const after = (term, k, today) => { const d = usualOf(term, k)?.[1]; return !!d && Date.parse(today) > Date.parse(d) + 14 * 864e5; }; // the days move by a week or two each year
/** THE ONE ANSWER to "can nothing be added to this term any more?", for every page that counts room in it or offers it: by the last day of add/drop, or without one two weeks after the usual day. */
export const addOver = (term, today = yaleDay()) => phaseFor(term, today).id === 'done' || (!datesFor(term).add && after(term, 'adddrop', today));
/** For a term whose stage we do not know: what is usual, and where the dates are. */
const unsure = (term, today, add) => {
  if (add) return `${after(term, 'bidding', today) ? '' : `${usualLine(term, 'bidding')} `}You can add classes with free seats from ${spanOf(add)}.`; // add/drop is never the first step
  const begun = today >= (TERM_DATES[term]?.start ?? '9');
  return after(term, 'adddrop', today) ? `Add/drop is usually over by now. ${LOOK}` : usualLine(term, begun || after(term, 'bidding', today) ? 'adddrop' : 'bidding');
};
/** Where enrollment for a term stands and what a student can still do, in one or two short sentences. For any page where classes are chosen. */
export function stageLine(term, today = yaleDay()) {
  const { id, bid, add } = phaseFor(term, today);
  return id === 'before' ? `Bidding runs ${spanOf(bid)}.` : id === 'bidding' ? `Bidding is open. Submit your list by ${dayOf(bid[1])}.` : id === 'results' ? (add ? `You can add classes with free seats from ${spanOf(add)}. Bidding is over.` : `Bidding is over. ${usualLine(term, 'adddrop')}`)
    : id === 'adddrop' ? `You can add classes with free seats until ${dayOf(add[1])}. Bidding is over.` : id === 'done' ? (add ? `Add/drop ended ${dayOf(add[1])}${add[1].slice(0, 4) === today.slice(0, 4) ? '' : `, ${add[1].slice(0, 4)}`}.` : 'Add/drop has ended.') : unsure(term, today, add);
}
export const plain = (html) => String(html ?? '').replace(/<[^>]+>|&nbsp;/g, ' ').replace(/\s+/g, ' ');
const dues = new Map(); // read once for each description, as a list asks at every letter typed
/** The last day to apply when a description names its own ("by 5:00 pm on Monday, January 11th"), or null. A few classes are added late and take students after bidding. */
export const ownDeadline = (html, term) => { const k = term + html; if (!dues.has(k)) dues.set(k, readDeadline(html, term)); return dues.get(k); };
function readDeadline(html, term) {
  for (const s of plain(html).split(/(?<=[.!?:])\s+(?=[A-Z])/)) {
    const m = /\b(submit|submitted|apply|add themselves to the wait(?:ing )?list)\b.*?\b(?:by|no later than)\b[^.]{0,40}?(?:\b[ap]\.m\.[^.]{0,20}?)?\b(January|February|March|April|May|June|July|August|September|October|November|December) (\d{1,2})(?:st|nd|rd|th)?\b(?:,? (20\d\d)\b)?/.exec(s); if (!m || denies(s) || !/interested|applica|statement|wait(ing )?list|students must apply/i.test(s)) continue;
    const month = new Date(`${m[2]} 1, 2000`).getMonth() + 1, year = +term.slice(0, 4) - (term.endsWith('01') && month > 6 ? 1 : 0);
    const day = `${year}-${String(month).padStart(2, '0')}-${m[3].padStart(2, '0')}`, named = /\b((?:Mon|Tues|Wednes|Thurs|Fri|Satur|Sun)day),? $/.exec(s.slice(0, m.index + m[0].lastIndexOf(m[2])))?.[1];
    if ((m[4] && +m[4] !== year) || (named && named !== date(day, { weekday: 'long' }))) continue; // the description was written for another year
    return day;
  }
  return null;
}
/** That day, while it is still ahead. */
export const stillOpen = (o, html, today = yaleDay()) => { const d = ownDeadline(html, o.t); return d && d >= today ? d : null; };
const ONLY_BEFORE = /\b(?:have (?:already )?completed|who completed|continuing|returning|prerequisite)\b/i, FOR_NEW = /\bnew (?:students|applicants)\b|\b(?:preference|priority) (?:is |will be )?given to [^.]*\bprevious(?:ly)?\b/i; // a preference for those who were in it shuts nobody out
/** When a clinic that is closed now normally takes new students again: the next term whose season it ran in lately, and for a yearlong clinic the season it starts in. null when our record shows none. */
function nextChance(o, D) {
  const g = D?.group?.get(o.g), ran = [...(D?.group?.get(g?.was)?.off ?? []), ...(g?.off ?? [])].map((x) => x.t), a = nextTermCode(o.t);
  return [a, nextTermCode(a)].find((t) => (!g?.yl?.from || g.yl.from === seasonOf(t)) && [1, 2].some((k) => ran.includes(t.slice(0, 4) - k + t.slice(4)))) ?? null;
}
// What a description says about who gets in and when: first: chosen before bidding. only: for those who were in the clinic before. asks: someone chooses. applied: they wanted something in writing.
const SHUT = /\bno new (?:students|applica)|\bnot (?:be )?(?:accept|admit|tak)(?:ing)? (?:any )?(?:new |additional )?(?:students|applicants|applications)\b|\b(?:full|closed to new students)\b(?= (?:for|this|in) )/i, ASIDE = /\b(?:outside(?: of)?|not (?:\w+ ){0,2}(?:part of|through|by|use)) (?:the )?(?:[\w-]+ ){0,3}bidding\b|\bnot (?:be )?(?:listed|available|included) (?:for|in) (?:the )?bidding\b/i;
/** What its description says against bidding for it this term, or ''. A sentence about another season says nothing of this one. */
const shutIn = (text, t) => { const now = t ? seasonOf(t) : '', s = text.split(/(?<=[.!?])\s+(?=[A-Z])/).find((x) => (SHUT.test(x) || ASIDE.test(x)) && (!/\b(?:fall|spring)\b/i.test(x) || new RegExp(`\\b${now}\\b`, 'i').test(x))); return !s ? '' : SHUT.test(s) ? 'The description says that it takes no new students. Read it first.' : 'The description says that students are chosen outside bidding. Read it first.'; };
const gates = new WeakMap(); // read once for each description
export function gate(o, html) {
  const had = gates.get(o); if (had && had.html === html) return had;
  const text = plain(html), yes = sure(text), clinic = o.en === 'clinic', r = { html, text, clinic, asks: clinic ? !/permission of (the )?instructors? (is|are) not/i.test(text) : o.en === 'permission', applied: /(close|last day) of the bidding period/i.test(yes) || !!detectMaterials(text), first: clinic && /before limited.enrollment course bidding/i.test(yes), shut: shutIn(text, o.t),
    only: clinic && (/^Advanced\b/.test(o.title) && ONLY_BEFORE.test(yes) && !FOR_NEW.test(text) || /open only to students who were enrolled in/i.test(yes)) };
  gates.set(o, r); return r;
}
/** Whom to ask for a place, by name. We hold no addresses. */
export const askWho = (o) => { const p = o.prof ?? []; return !p.length ? (o.en === 'clinic' ? 'the clinic' : 'the professor') : p.length < 3 ? p.join(' or ') : `${p[0]}, ${p[1]} or another of its professors`; };
/** Does the description count coming to the first class when a place opens for someone on the waitlist? */
export const firstClass = (html) => plain(html).split(/(?<=[.!?:])\s+(?=[A-Z])/).some((s) => !spares(s, 'attend|come|go|count') && /\bwait[- ]?(?:list|ing list)/i.test(s) && /\bfirst[- ](?:day|class)\b/i.test(s));
/** True once bidding is known to be over: from then on a class of this kind is a question to the clinic or the instructor, and no longer an application. */
export const askNow = (term, today = yaleDay()) => isOver(phaseFor(term, today).id);
/** Did the student take the first half of a yearlong course, or the clinic that an advanced one goes on from, in an earlier term? */
export function wasIn(o, D, state = get()) {
  const g = D?.group?.get(o.g), same = (x) => (D.group.get(x)?.id ?? x) === g.id; if (!g || !state) return false;
  return coursesIn(state, D).some((x) => x.t < o.t && same(x.g)) || (!!g.base && !missingPre({ ...o, g: g.id }, state, D).some((x) => x.id === (D.group.get(g.base)?.id ?? g.base)));
}
/** wayIn in a few words, for a row of a list: "Bidding over, ask the clinic". '' for a class nobody has to ask for, and null while bidding is not known to be over: then the kind of class says how. html may be missing. */
export function wayTag(o, html, today = yaleDay(), { D, state } = {}) {
  if (!['clinic', 'permission'].includes(o.en)) return ''; const open = stillOpen(o, html, today), { clinic, asks, applied, first, only } = gate(o, html), { id } = phaseFor(o.t, today), over = isOver(id);
  if (open) return `Apply by ${date(open, FAR)}`; if (only && !wasIn(o, D, state)) return 'Only if you were in the clinic before'; if (first) return `Students ${over ? 'were' : 'are'} chosen before bidding`;
  if (!over) return null; if (!asks) return '';
  return `Bidding over${id === 'done' ? '' : `, ask the ${clinic ? 'clinic' : 'professor'}`}`;
}
/** How to get into one class of the coming term at this stage, in plain sentences. html: its description, which for a clinic says most of it. '' while nothing can be said. */
export function wayIn(o, { D, html, state, status = state?.bids?.[o.t]?.status?.[o.crn], today = yaleDay() } = {}) {
  if (status === 'in') return '';
  const { id, bid, add } = phaseFor(o.t, today), early = isEarly(id), over = isOver(id), open = stillOpen(o, html, today), { clinic, asks, applied, first, only, shut } = gate(o, html), who = askWho(o);
  if (status === 'wait' && id !== 'done') return `You are on the waitlist. Answer any offer you get.${firstClass(html) ? ' Go to the first class, because it counts for the waitlist.' : ''}`;
  const from = o.yl && D?.group?.get(o.g)?.yl?.from; if (from && from !== seasonOf(o.t)) return wasIn(o, D, state) ? `You took the first half in ${from}, and this is the second.` : `Only if you took it in ${from}. This is its second half.`; // the second term of a yearlong course
  if (!inMap(ENROLL, o.en)) return `${o.en === 'Not stated' || !o.en ? 'How to enroll is not stated here.' : `The catalog says “${o.en}”.`} Look at YLS:Courses.`; // no known way in, so no advice that could be wrong
  if (shut && id !== 'done' && !wasIn(o, D, state)) return shut;
  if (open) return `You can still apply, until ${date(open, FAR)}. The description says how.`;
  if (first) { const n = /at least (\w+) months in advance/i.exec(gate(o, html).text)?.[1]; return `Students ${over ? 'were' : 'are'} chosen before bidding. ${n ? `Places are arranged at least ${n} months ahead, so ask the clinic early.` : `Ask the clinic when it ${over ? 'next ' : ''}takes applications.`}`; }
  if (only && !wasIn(o, D, state)) return `Only if you were in the clinic before.${early ? ` Bidding runs ${spanOf(bid)}.` : !over || id === 'done' ? '' : ` Bidding is over, so ask ${who} if you can still join.`}`;
  if (!over) {
    if (clinic && o.hid && /fieldwork/i.test(o.title)) return 'You apply to the seminar, and the fieldwork comes with it.';
    if (!early) return `${unsure(o.t, today, add)}${asks ? ' The description says how to apply.' : o.en === 'open' ? '' : ' Seats are limited.'}`;
    const when = id === 'before' ? `Bidding runs ${spanOf(bid)}.` : `Bidding is open until ${dayOf(bid[1])}.`;
    return `${when} ${!asks ? (o.en === 'open' ? 'Put this class on your list.' : 'Put this class on your list. Seats are limited.') : applied ? `Put it on your list and send what the description asks for. ${clinic ? 'The clinic' : 'The professor'} chooses.` : `Put it on your list. ${clinic ? 'The description says how the clinic chooses.' : 'The professor chooses.'}`}`;
  }
  const next = clinic && asks && nextChance(o, D), at = next && datesFor(next).bid, when = next && (at ? ` ${spanOf(at)}` : usually(next, 'bidding')), later = !clinic || !asks || !D?.group?.get(o.g) ? '' : next ? ` The next chance is normally bidding for ${termLabel(next)}${when && ','}${when}.` : ' Ask the clinic when it next takes students.';
  if (id === 'done') return `${stageLine(o.t, today)}${later}`;
  const then = id === 'adddrop' ? dayOf(add[1]) : add && `from ${spanOf(add)}`, by = add ? '' : ` ${usualLine(o.t, 'adddrop')}`;
  if (asks) return `Bidding is over. Ask ${who} if a place is still free${clinic ? `.${later}` : `, then add it${id === 'adddrop' ? ` by ${then}` : add ? ` ${then}` : ' in add/drop'}.${by}`}`;
  return `Bidding is over. You can add this class ${id === 'adddrop' ? `until ${then}` : then ?? 'in add/drop'} if a seat is free${o.wl ? ', or join its waitlist' : ''}.${by || ' YLS:Courses shows free seats after you sign in.'}`;
}
/** The same in its first n sentences, for a place with little room. Where free seats show is left to the class details. */
export const wayShort = (o, ctx, n = 2) => wayIn(o, ctx).split(/(?<=\.) /).filter((x) => !/^YLS:Courses/.test(x)).slice(0, n).join(' ');
/** What a class on the schedule still needs from the student, in a few words. '' when nothing. status: the student's own answer (In, Waitlisted, Not in). how: enrollHow(o). html: its description. */
export function seatStep(o, id, status, how = '', html) {
  if (id === 'results' || id === 'adddrop') {
    const open = !status && stillOpen(o, html); if (open) return `Apply by ${date(open, FAR)}`;
    if (status) return status === 'wait' && firstClass(html) ? 'Go to the first class. It counts for the waitlist' : '';
    const { asks, first, only } = gate(o, html); return first || only ? wayTag(o, html) : asks && ['clinic', 'permission'].includes(o.en) ? 'Ask if a place is still free' : '';
  }
  if (id === 'done' || status === 'in' || !['limited', 'permission', 'clinic'].includes(o.en)) return ''; if (id === 'unknown') return o.en === 'limited' ? '' : 'See how to apply';
  const apply = /application/i.test(how); return o.en === 'limited' ? 'Bid for it' : /permission/i.test(how) ? `Ask for permission${apply ? ' and apply' : ''}` : apply ? 'Send an application' : 'See how to apply';
}
export const bidsOf = (state, term) => ({ order: {}, done: {}, status: {}, skip: {}, ...state.bids?.[term] });
const WANTS = [['statement', /statement|short paragraph|brief paragraph|paragraph (about|of|explaining)/i], ['resume or CV', /r[eé]sum[eé]|\bC\.?V\b\.?/i], ['application', /submit (an? )?application|application materials|\binterview\b/i], ['writing sample', /writing sample/i], ['transcript', /transcript/i]];
// Looks for extra materials in a description. Returns {needs:[...], quote} or null. A detection, not a listing.
export function detectMaterials(text) {
  const t = String(text ?? '').split(/(?<=[.!?])\s+/).filter((s) => !spares(s)).join(' ');
  const i = t.search(/Course Application( Information)?\s*:/i);
  const part = i >= 0 ? t.slice(i).split(/Late Drop Policy|Note:/i)[0] : t.split(/(?<=[.!?])\s+/).filter((s) => /\b(submit|send|upload|email)\b/i.test(s)).join(' ');
  const hits = WANTS.map(([k, re]) => [k, part.match(re)]).filter((x) => x[1]);
  if (!hits.length) return null;
  const at = Math.min(...hits.map((x) => x[1].index));
  const quote = part.slice(at).split(/[.;](\s|$)|,\s/)[0].split(/\s+/).slice(0, 8).join(' ');
  return { needs: hits.map((x) => x[0]), quote };
}
const ITEM = '(?:CV|r[eé]sum[eé]s?|statements?|paragraph|writing sample|transcript)\\b', ITEMS = new RegExp(ITEM, 'gi');
const ASKS = new RegExp(`\\b(?:submit|upload|provide)\\s+(?:in a single document )?((?=(?:an?|one|their|your|at least|short|brief|statements)\\b).*?${ITEM}.*)$`, 'i'), KIND = { c: 'r', p: 's' }; // a CV is a resume, and a paragraph a statement
/** What a class asks applicants for, in the words of its description: "a CV and a brief statement of interest". '' when it does not say. When it was due, and what a statement is to explain, are left to the description. */
export function asksFor(html) {
  const had = new Set(), out = [];
  for (const s of plain(html).replace(/\bC\.\s?V\.?/g, 'CV').split(/(?<=[.!?:])\s+(?=[A-Z])/)) {
    if (spares(s) || /^If\b|\balso send\b|graduate and professional/i.test(s)) continue;
    const t = ASKS.exec(s.replace(/\(\d\) /g, ''))?.[1].replace(/ (?:explaining|describing|indicating|including|demonstrating|sharing|that explains)\b.*?(?=, as well as|$)/, '').replace(/ either (?=an? )/, ' ').replace(' (not more)', ''); if (!t) continue;
    const all = [...t.matchAll(ITEMS)], last = all.at(-1), end = last.index + last[0].length, kinds = all.map((x) => x[0][0].toLowerCase()).map((k) => KIND[k] ?? k); if (kinds.every((k) => had.has(k))) continue; for (const k of kinds) had.add(k);
    const more = /^(?: of (?:interest|no more than \d+ words|\d+ words))?(?: \([^)]*\b(?:pages?|words|maximum)\b[^)]*\))?(?: or an? [^,.;]*? experience)?/.exec(t.slice(end))[0]; // what still says what kind it is
    out.push((t.slice(0, end) + more).replace(/\b(?:their|your) (?:resumes|CVs)\b/gi, 'a resume').replace(/\b(?:their|your) /g, 'a ').replace('a copy of a resume', 'a resume'));
  }
  return out.join(', and ');
}
