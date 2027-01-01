// Bidding, waitlist and add/drop logic. Pure functions, safe in Node tests.
import { clashesWith } from './schedule.js';
import * as planops from './planops.js';
import { seasonOf, yaleDay, date, termLabel, nextTermCode } from './format.js';
import { get, picksOf } from './store.js';
import { coursesIn, missingPre } from './relations.js';

export const CATS = [
  { id: 'limited', label: 'Limited seats', help: 'By default, filled by rank, then to final-year students first. A course description can set different rules.' },
  { id: 'permission', label: 'Professor’s permission', help: 'The professor chooses. They may use your rank as a factor and may ask for extra materials.' },
  { id: 'clinic', label: 'Clinics', help: 'If the clinic asks for materials, it chooses and may use your rank. Otherwise seats go by rank, then to final-year students first.' },
  { id: 'open', label: 'Open to anyone', help: 'These may still have a cap. They are filled after permission and clinic results.' },
];
const S27 = 'https://law.yale.edu/sites/default/files/Groups/Departments/Registrar/course-selection-spring-2027.pdf';
const BULLETIN = 'https://law.yale.edu/study-law-yale/academic-calendar-resources/2026-2027-academic-calendar';
const F26 = 'Office of the Registrar, Course Selection slides, Fall 2026';
const d = (term, id, label, start, end, source, approx) => ({ term, id, label, start, ...(end && { end }), ...(approx && { approx }), source });
export const KEY_DATES = [
  d('202603', 'bidding', 'Submit ranked selections', '2026-06-25', '2026-07-09', F26),
  d('202603', 'review', 'Faculty review and lotteries', '2026-07-13', '2026-07-17', F26, true),
  d('202603', 'results', 'Results and waitlist offers', '2026-07-27', null, F26, true),
  d('202603', 'confirm', 'Confirm clinics that cannot be dropped', '2026-08-07', null, F26, true),
  d('202603', 'adddrop', 'Add/drop period, on Yale Hub', '2026-08-24', '2026-09-03', BULLETIN),
  d('202701', 'bidding', 'Submit ranked selections', '2026-10-22', '2026-10-29', S27),
  d('202701', 'review', 'Faculty review and lotteries', '2026-11-09', '2026-11-20', S27, true),
  d('202701', 'results', 'Results and waitlist offers', '2026-11-23', null, S27, true),
  d('202701', 'confirm', 'Confirm classes that cannot be dropped', '2026-12-07', null, S27),
  d('202701', 'classes', 'Classes begin', '2027-01-19', null, S27),
  d('202701', 'adddrop', 'Add/drop period, on Yale Hub', '2027-01-14', '2027-01-26', BULLETIN),
];
export function datesFor(term) {
  const known = KEY_DATES.filter((x) => x.term === term);
  if (known.length) return known;
  const y = +term.slice(0, 4), src = 'Usual timing in past cycles';
  const rows = term.endsWith('03')
    ? [['bidding', 'Submit ranked selections', `${y}-06-25`, `${y}-07-09`], ['results', 'Results and waitlist offers', `${y}-07-27`], ['confirm', 'Confirm classes that cannot be dropped', `${y}-08-07`], ['adddrop', 'Add/drop period, on Yale Hub', `${y}-08-24`, `${y}-09-03`]]
    : [['bidding', 'Submit ranked selections', `${y - 1}-10-22`, `${y - 1}-10-29`], ['results', 'Results and waitlist offers', `${y - 1}-11-23`], ['confirm', 'Confirm classes that cannot be dropped', `${y - 1}-12-07`], ['adddrop', 'Add/drop period, on Yale Hub', `${y}-01-14`, `${y}-01-26`]];
  return rows.map(([id, label, start, end]) => d(term, id, label, start, end, src, true));
}
const iso = (t) => (typeof t === 'string' ? t.slice(0, 10) : yaleDay(t));
const PHASE = { before: 'Bidding has not opened yet', bidding: 'Bidding is open', review: 'Bidding has closed and results are pending', results: 'Results are out: waitlists and confirmations', adddrop: 'It is the add/drop period', done: 'Add/drop has ended' };
export function phaseFor(term, today = new Date()) {
  const dates = datesFor(term), t = iso(today), at = (id) => dates.find((x) => x.id === id);
  const bid = at('bidding'), res = at('results'), add = at('adddrop');
  const id = t < bid.start ? 'before' : t <= bid.end ? 'bidding' : t < res.start ? 'review' : t < add.start ? 'results' : t <= add.end ? 'adddrop' : 'done';
  return { id, label: PHASE[id], estimate: dates.every((x) => x.source === 'Usual timing in past cycles'), dates };
}
// ---- the stage we are in, in words. All of it follows the dates above, so a new term needs no new text.
export const SEATS = 'https://courses.law.yale.edu/'; // shows a student's own seats, and free ones, after they sign in. We cannot see either
const FAR = { month: 'long', day: 'numeric' }, about = (x) => (x.approx ? 'about ' : ''), dayOf = (x, iso = x.start) => about(x) + date(iso, FAR);
const spanOf = (x) => `${about(x)}${date(x.start, FAR)} to ${x.start.slice(0, 7) === x.end.slice(0, 7) ? +x.end.slice(8) : date(x.end, FAR)}`;
const stageOf = (term, today) => { const { id, dates } = phaseFor(term, today), at = (k) => dates.find((x) => x.id === k); return { id, bid: at('bidding'), add: at('adddrop'), results: at('results'), early: id === 'before' || id === 'bidding' }; };
/** Where enrollment for a term stands and what a student can still do, in one or two short sentences. For any page where classes are chosen. */
export function stageLine(term, today = yaleDay()) {
  const { id, bid, add, results } = stageOf(term, today);
  return { before: `Bidding runs ${spanOf(bid)}.`, bidding: `Bidding is open. Submit your list by ${dayOf(bid, bid.end)}.`,
    review: `Bidding is over, and results come out ${results.approx ? '' : 'on '}${dayOf(results)}. You can add classes with free seats from ${spanOf(add)}.`,
    results: `You can add classes with free seats from ${spanOf(add)}. Bidding is over.`, adddrop: `You can add classes with free seats until ${dayOf(add, add.end)}. Bidding is over.`,
    done: `Add/drop ended ${dayOf(add, add.end)}.` }[id];
}
const plain = (html) => String(html ?? '').replace(/<[^>]+>|&nbsp;/g, ' ').replace(/\s+/g, ' ');
const dues = new Map(); // read once for each description, as a list asks at every letter typed
/** The last day to apply when a description names its own ("by 5:00 pm on Monday, January 11th"), or null. A few classes are added late and take students after bidding. */
export const ownDeadline = (html, term) => { const k = term + html; if (!dues.has(k)) dues.set(k, readDeadline(html, term)); return dues.get(k); };
function readDeadline(html, term) {
  for (const s of plain(html).split(/(?<=[.!?:])\s+(?=[A-Z])/)) {
    const m = /\b(submit|submitted|apply|add themselves to the wait(?:ing )?list)\b.*?\b(?:by|no later than)\b[^.]{0,40}?(?:\b[ap]\.m\.[^.]{0,20}?)?\b(January|February|March|April|May|June|July|August|September|October|November|December) (\d{1,2})(?:st|nd|rd|th)?\b/.exec(s); if (!m || !/interested|applica|statement|wait(ing )?list|students must apply/i.test(s)) continue;
    const month = new Date(`${m[2]} 1, 2000`).getMonth() + 1, year = +term.slice(0, 4) - (term.endsWith('01') && month > 6 ? 1 : 0);
    return `${year}-${String(month).padStart(2, '0')}-${m[3].padStart(2, '0')}`;
  }
  return null;
}
/** That day, while it is still ahead. */
export const stillOpen = (o, html, today = yaleDay()) => { const d = ownDeadline(html, o.t); return d && d >= today ? d : null; };
const ONLY_BEFORE = /\b(?:have (?:already )?completed|who completed|continuing|returning|prerequisite)\b/i, FOR_NEW = /\bnew (?:students|applicants)\b/i;
/** When a clinic that is closed now normally takes new students again: the next term whose season it ran in lately, and for a yearlong clinic the season it starts in. null when our record shows none. */
function nextChance(o, D) {
  const g = D?.group?.get(o.g), ran = [...(D?.group?.get(g?.was)?.off ?? []), ...(g?.off ?? [])].map((x) => x.t), a = nextTermCode(o.t);
  return [a, nextTermCode(a)].find((t) => (!g?.yl?.from || g.yl.from === seasonOf(t)) && [1, 2].some((k) => ran.includes(t.slice(0, 4) - k + t.slice(4)))) ?? null;
}
// What a description says about who gets in and when: first: chosen before bidding. only: for those who were in the clinic before. asks: someone chooses. applied: they wanted something in writing.
const gates = new WeakMap(); // read once for each description
function gate(o, html) {
  const had = gates.get(o); if (had && had.html === html) return had;
  const text = plain(html), clinic = o.en === 'clinic', r = { html, text, clinic, asks: clinic ? !/permission of (the )?instructors? (is|are) not/i.test(text) : o.en === 'permission', applied: /(close|last day) of the bidding period/i.test(text) || !!detectMaterials(text), first: clinic && /before limited.enrollment course bidding/i.test(text),
    only: clinic && (/^Advanced\b/.test(o.title) && ONLY_BEFORE.test(text) && !FOR_NEW.test(text) || /open only to students who were enrolled in/i.test(text)) };
  gates.set(o, r); return r;
}
/** Who may take a clinic and how much time it takes, as far as its description says: "Open only to JD students. Not posted: any limit by year, hours a week". '' for one that goes on from another, whose way in says it, and for a class that is no clinic. */
export function clinicSays(o, html) {
  const text = plain(html); if (o.en !== 'clinic' || !text.trim() || gate(o, html).only || /^Advanced\b/.test(o.title) || /open only to (?:students|those)[^.]* (?:completed|were)/i.test(text)) return '';
  const jd = text.replace(/J\.\s?D\.?/g, 'JD').replace(/LL\.?M\.?/g, 'LLM'), m = /open (only )?to (JD (?:and|or) LLM|JD) students/i.exec(jd), year = /\b(?:first|second|third)[- ]year\b|\b[123]Ls?\b/i.test(jd), hours = /at least (\d+) to (\d+) hours outside of class[^.]*each week/i.exec(jd), live = /clinic|fieldwork|practicum|externship/i.test(o.title);
  const not = [!year && 'any limit by year', !hours && live && 'hours a week'].filter(Boolean);
  return [m && `Open ${m[1] ?? ''}to ${m[2]} students`, hours && `At least ${hours[1]} to ${hours[2]} hours a week outside class`, not.length && `Not posted: ${not.join(', ')}`].filter(Boolean).join('. ');
}
/** Whom to ask for a place, by name. We hold no addresses. */
export const askWho = (o) => { const p = o.prof ?? []; return !p.length ? (o.en === 'clinic' ? 'the clinic' : 'the professor') : p.length < 3 ? p.join(' or ') : `${p[0]}, ${p[1]} or another of its professors`; };
/** Does the description count coming to the first class when a place opens for someone on the waitlist? */
export const firstClass = (html) => plain(html).split(/(?<=[.!?:])\s+(?=[A-Z])/).some((s) => /\bwait[- ]?(?:list|ing list)/i.test(s) && /\bfirst[- ](?:day|class)\b/i.test(s));
/** Once results are out: what to do now, for each way bidding can have ended. [[who, what]], where "YLS:Courses" and "the Registrar" are links on the page. [] at any other time. */
export function situations(term, { notice = '', today = yaleDay() } = {}) {
  const { id, add } = stageOf(term, today); if (id !== 'results' && id !== 'adddrop') return [];
  const confirm = datesFor(term).find((x) => x.id === 'confirm'), next = nextTermCode(term), again = datesFor(next).find((x) => x.id === 'bidding'), now = id === 'results';
  return [
    ['If you got classes', `YLS:Courses shows them after you sign in. Put those on your schedule here first.${today <= confirm.start ? ` Confirm any marked “cannot be dropped” by ${dayOf(confirm)}.` : ''}`],
    ['If you are on a waitlist', `Answer any offer you get.${/wait/i.test(notice) ? ` YLS:Courses says: “${notice}”` : ''}`],
    ['If you did not bid, or need more', 'Add any class with a free seat on Yale Hub. YLS:Courses shows free seats after you sign in. This site cannot.'],
    ['If you want a clinic', `Ask its professors now if a place is still free, and the Registrar if you can add it ${now ? `from ${spanOf(add)}. Some clinics settle their students before then` : `until ${dayOf(add, add.end)}`}. First-year students can begin clinics in spring. The next time to apply is normally bidding for ${termLabel(next)}, ${spanOf(again)}.`],
    ['If you want to drop a class', `${now ? `Before ${dayOf(add)}, email registrar.law@yale.edu. From then on, drop it` : 'Drop it'} on Yale Hub. The last day is ${dayOf(add, add.end)}. Tell the professor and the Registrar too, unless the class is open to anyone. You cannot drop one marked “cannot be dropped”.`],
  ];
}
/** True once bidding is over: from then on a class of this kind is a question to the clinic or the instructor, and no longer an application. */
export const askNow = (term, today = yaleDay()) => !stageOf(term, today).early;
/** Did the student take the first half of a yearlong course, or the clinic that an advanced one goes on from, in an earlier term? */
export function wasIn(o, D, state = get()) {
  const g = D?.group?.get(o.g), same = (x) => (D.group.get(x)?.id ?? x) === g.id; if (!g || !state) return false;
  return coursesIn(state, D).some((x) => x.t < o.t && same(x.g)) || (!!g.base && !missingPre({ ...o, g: g.id }, state, D).some((x) => x.id === (D.group.get(g.base)?.id ?? g.base)));
}
/** wayIn in a few words, for a row of a list: "Bidding over, ask the clinic". '' for a class nobody has to ask for, and null while bidding is still ahead: then the kind of class says how. html may be missing. */
export function wayTag(o, html, today = yaleDay(), { D, state } = {}) {
  if (!['clinic', 'permission'].includes(o.en)) return ''; const open = stillOpen(o, html, today), { clinic, asks, applied, first, only } = gate(o, html), { id, early } = stageOf(o.t, today);
  if (open) return `Apply by ${date(open, FAR)}`; if (only && !wasIn(o, D, state)) return 'Only if you were in the clinic before'; if (first) return `Students ${early ? 'are' : 'were'} chosen before bidding`;
  if (early) return null; if (!asks) return '';
  return `Bidding over${id === 'done' ? '' : `, ask the ${clinic ? 'clinic' : 'professor'}`}`;
}
/** How to get into one class of the coming term at this stage, in plain sentences. html: its description, which for a clinic says most of it. '' while nothing can be said. */
export function wayIn(o, { D, html, state, status = state?.bids?.[o.t]?.status?.[o.crn], today = yaleDay() } = {}) {
  if (status === 'in') return '';
  const { id, bid, add, results, early } = stageOf(o.t, today), open = stillOpen(o, html, today), { clinic, asks, applied, first, only } = gate(o, html), who = askWho(o);
  if (status === 'wait' && id !== 'done') return `You are on the waitlist. Answer any offer you get.${firstClass(html) ? ' Go to the first class, because it counts for the waitlist.' : ''}`;
  const from = o.yl && D?.group?.get(o.g)?.yl?.from; if (from && from !== seasonOf(o.t)) return wasIn(o, D, state) ? `You took the first half in ${from}, and this is the second.` : `Only if you took it in ${from}. This is its second half.`; // the second term of a yearlong course
  if (open) return `You can still apply, until ${date(open, FAR)}. The description says how.`;
  if (first) return `Students ${early ? 'are' : 'were'} chosen before bidding. Ask the clinic when it ${early ? '' : 'next '}takes applications.`;
  if (only && !wasIn(o, D, state)) return `Only if you were in the clinic before.${early ? ` Bidding runs ${spanOf(bid)}.` : id === 'done' ? '' : ` Bidding is over, so ask ${who} if you can still join.`}`;
  if (early) {
    if (clinic && o.hid && /fieldwork/i.test(o.title)) return 'You apply to the seminar, and the fieldwork comes with it.';
    const when = id === 'before' ? `Bidding runs ${spanOf(bid)}.` : `Bidding is open until ${dayOf(bid, bid.end)}.`;
    return `${when} ${!asks ? (o.en === 'open' ? 'Put this class on your list.' : 'Seats go mostly by the rank you give a class.') : applied ? `Put it on your list and send what the description asks for. ${clinic ? 'The clinic' : 'The professor'} chooses.` : `Put it on your list. ${clinic ? 'The description says how the clinic chooses.' : 'The professor chooses.'}`}`;
  }
  const over = id === 'review' ? `Bidding is over, and results come out ${results.approx ? '' : 'on '}${dayOf(results)}.` : 'Bidding is over.';
  const next = clinic && asks && nextChance(o, D), again = next && datesFor(next).find((x) => x.id === 'bidding'), later = !clinic || !asks || !D?.group?.get(o.g) ? '' : again ? ` The next chance is normally bidding for ${termLabel(next)}, ${spanOf(again)}.` : ' Ask the clinic when it next takes students.';
  if (id === 'done') return `Add/drop ended ${dayOf(add, add.end)}.${later}`;
  if (asks) return `${over} Ask ${who} if a place is still free${clinic ? `.${later}` : `, then add it ${id === 'adddrop' ? `by ${dayOf(add, add.end)}` : `from ${spanOf(add)}`}.`}`;
  return `${over} You can add this class ${id === 'adddrop' ? `until ${dayOf(add, add.end)}` : `from ${spanOf(add)}`} if a seat is free${o.wl ? ', or join its waitlist' : ''}. YLS:Courses shows free seats after you sign in.`;
}
/** The same in its first n sentences, for a place with little room. Where free seats show is left to the class details. */
export const wayShort = (o, ctx, n = 2) => wayIn(o, ctx).split(/(?<=\.) /).filter((x) => !/^YLS:Courses/.test(x)).slice(0, n).join(' ');
/** What a class on the schedule still needs from the student, in a few words. '' when nothing. status: the student's own answer (In, Waitlisted, Not in). how: enrollHow(o). html: its description. */
export function seatStep(o, id, status, how = '', html) {
  if (id === 'results' || id === 'adddrop') {
    if (status) return status === 'wait' && firstClass(html) ? 'Go to the first class. It counts for the waitlist' : '';
    const { asks, first, only } = gate(o, html); return first || only ? wayTag(o, html) : asks && ['clinic', 'permission'].includes(o.en) ? 'Ask if a place is still free' : '';
  }
  if (id === 'done' || id === 'review' || status === 'in' || !['limited', 'permission', 'clinic'].includes(o.en)) return '';
  const apply = /application/i.test(how); return o.en === 'limited' ? 'Rank it when you bid' : /permission/i.test(how) ? `Ask for permission${apply ? ' and apply' : ''}` : apply ? 'Send an application' : 'See how to apply';
}
export const bidsOf = (state, term) => ({ order: {}, done: {}, status: {}, skip: {}, ...state.bids?.[term] });
const RANK = { must: 0, want: 0, maybe: 0 };
const takenBy = (state, D) => planops.takenMap?.(state, D) ?? new Map();
// Scheduled, planned or ranked sections that are no longer in the catalog.
export function cancelled(D, state, term) {
  const here = new Set((D.byTerm.get(term) ?? []).map((o) => String(o.crn)));
  return [...new Set([...picksOf(term, undefined, state), ...Object.keys(bidsOf(state, term).status)].map(String))].filter((c) => !here.has(c));
}
// Picks from the active schedule, then courses marked must or want (first listed section).
export function candidates(D, state, term) {
  const all = (D.byTerm.get(term) ?? []).filter((o) => !o.hid), byCrn = new Map((D.byTerm.get(term) ?? []).map((o) => [o.crn, o]));
  const out = picksOf(term, undefined, state).map((c) => byCrn.get(String(c))).filter(Boolean);
  const have = new Set([...out.map((o) => o.g), ...takenBy(state, D).keys()]);
  for (const [g] of Object.entries(state.interest).filter(([, v]) => v in RANK).sort((a, b) => RANK[a[1]] - RANK[b[1]])) {
    const o = all.find((x) => x.g === g);
    if (o && !have.has(g)) { out.push(o); have.add(g); }
  }
  // Courses the student added from a replacement list and then marked stay listed.
  for (const c of Object.keys(bidsOf(state, term).status)) { const o = byCrn.get(c); if (o && !out.includes(o)) out.push(o); }
  return out;
}
export function bidPlan(list, bids) {
  return CATS.map((c) => {
    const order = bids.order[c.id] ?? [], pos = (o) => { const i = order.indexOf(o.crn); return i < 0 ? Infinity : i; };
    return { ...c, items: list.filter((o) => (o.en in { limited: 1, permission: 1, clinic: 1 } ? o.en : 'open') === c.id && !bids.skip[o.crn]).map((o, i) => [o, i]).sort((a, b) => pos(a[0]) - pos(b[0]) || a[1] - b[1]).map((x) => x[0]) };
  });
}
export const move = (arr, from, to) => { const a = [...arr]; if (from < 0 || to < 0 || to >= a.length) return a; a.splice(to, 0, ...a.splice(from, 1)); return a; };
const interestScore = { must: 30, want: 30, maybe: 30 };
// Courses that could stand in for `target`: no time clash with `keep`, not already listed.
export function alternatives({ D, state, term, target, keep, listed, after = false, max = 3 }) {
  const taken = new Set(listed.map((o) => o.crn)), groups = new Set([...keep.map((o) => o.g), ...takenBy(state, D).keys()]);
  const seen = new Set(); // one section per course
  return (D.byTerm.get(term) ?? [])
    .filter((o) => !o.hid && !taken.has(o.crn) && !groups.has(o.g) && state.interest[o.g] !== 'no' && (after ? o.en === 'open' || o.wl : o.en === 'open' || o.en === 'limited') && !clashesWith(o, keep).length)
    .map((o) => ({ o, s: (o.g === target.g ? 100 : 0) + (interestScore[state.interest[o.g]] ?? 0) + (o.u === target.u ? 3 : 0) + (clashesWith(o, [target]).length ? 2 : 0) - (o.req.includes('first') ? 20 : 0) }))
    .sort((a, b) => b.s - a.s || a.o.title.localeCompare(b.o.title)).filter((x) => !seen.has(x.o.g) && seen.add(x.o.g)).slice(0, max).map((x) => x.o);
}
const WANTS = [['statement', /statement|short paragraph|brief paragraph|paragraph (about|of|explaining)/i], ['resume or CV', /r[eé]sum[eé]|\bC\.?V\b\.?/i], ['application', /submit (an? )?application|application materials|\binterview\b/i], ['writing sample', /writing sample/i], ['transcript', /transcript/i]];
// Looks for extra materials in a description. Returns {needs:[...], quote} or null. A detection, not a listing.
export function detectMaterials(text) {
  const t = String(text ?? '');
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
    if (/^If\b|\balso send\b|graduate and professional/i.test(s)) continue;
    const t = ASKS.exec(s.replace(/\(\d\) /g, ''))?.[1].replace(/ (?:explaining|describing|indicating|including|demonstrating|sharing|that explains)\b.*?(?=, as well as|$)/, '').replace(/ either (?=an? )/, ' ').replace(' (not more)', ''); if (!t) continue;
    const all = [...t.matchAll(ITEMS)], last = all.at(-1), end = last.index + last[0].length, kinds = all.map((x) => x[0][0].toLowerCase()).map((k) => KIND[k] ?? k); if (kinds.every((k) => had.has(k))) continue; for (const k of kinds) had.add(k);
    const more = /^(?: of (?:interest|no more than \d+ words|\d+ words))?(?: \([^)]*\b(?:pages?|words|maximum)\b[^)]*\))?(?: or an? [^,.;]*? experience)?/.exec(t.slice(end))[0]; // what still says what kind it is
    out.push((t.slice(0, end) + more).replace(/\b(?:their|your) (?:resumes|CVs)\b/gi, 'a resume').replace(/\b(?:their|your) /g, 'a ').replace('a copy of a resume', 'a resume'));
  }
  return out.join(', and ');
}
export function listText(plan, termName) {
  const out = [`My YLS course selections, ${termName}`];
  for (const c of plan) if (c.items.length) out.push('', c.label, ...c.items.map((o, i) => `${i + 1}. ${o.title} (${o.prof.join(', ') || 'professor not posted'}), section ${o.sec}, CRN ${o.crn}`));
  return out.join('\n');
}
