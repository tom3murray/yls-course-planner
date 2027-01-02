// "My plan": what the degree still needs, beside every term from start to graduation.
// Finished terms are records of what the student took. Next semester is a summary of the schedule page (lib/nextterm.js) and is edited there. Later terms are planned here.
import { h, icon, toast, clearToast, dialog, mountIn, announce, undoable, undoLast } from '../lib/dom.js';
import { andList, termLabel, seasonOf, meets, stop, twoNames } from '../lib/format.js';
import * as P from '../lib/planops.js';
import { waitText } from '../lib/waiting.js';
import * as N from '../lib/nextterm.js';
import { termOver, yearAsk } from '../lib/dates.js';
import { addOver } from '../lib/bids.js';
import { hopeable } from '../lib/profhist.js';
import { loadDesc } from '../lib/data.js';
import { loadSizes, sizesLoaded, sizesNote } from '../lib/sizes.js';
import { paperOf } from '../lib/exams.js';
import { lostLine, lostTitle } from '../lib/schedule.js';
import { worksOfTerm } from '../lib/usual.js';
import { keptLine, tidily } from '../lib/copied.js';
import { catchesOf, nextCatch } from '../lib/catches.js';
import { missingPre, preNote, preText, sameWords } from '../lib/relations.js';
import { asksGrade, audit, ONE_OF, RULES, paperRecord, repeats, resolve, tagFor, tooFew, VISIT_IF, visitRule } from '../lib/requirements.js';
import { dragOn } from '../components/plandrag.js';
import { cameFor, cardLine, classNow, homeward, openPlan, recordLink, removedText, saidAfter, sheetFoot, spanWords, standing, whenChoice, whoThen, withNext } from '../components/addplan.js';
import { historyGrid } from '../components/history.js';
import { countsFor, dependsOn, lineOf, reopened, reqsPanel, reqsView, nameOf, courseList } from '../components/reqs.js';
import { aim, coming, creditFail, loadsOf, offLoad, overfull } from '../lib/rules.js';
import { doubtWords } from '../lib/degree.js';
import { askPaper, COUNTS_SHORT, countsAs, metTogether, oneNote, notLately, REPEATS } from '../lib/plannotes.js';
import { reqsSheet } from '../components/reqssheet.js';
import { takeAlong, cameBack } from '../components/planback.js';
import { gradeField } from '../components/own.js';
import { menu } from '../components/menu.js';
import { before as held } from '../components/turn.js';
import { keepUndo } from '../lib/planundo.js';
import * as V from '../lib/plans.js';

// Loaded when first needed, to keep the first visit light.
const dates = () => import('../components/dates.js'), openDates = (x) => dates().then((m) => m.openDates(x));
const pageHead = (...rest) => h('header.plan-top', h('h1', { tabindex: '-1' }, 'My plan'), rest);
const btn = (cls, text, onClick, props) => h('button.btn' + cls, { type: 'button', onClick, ...props }, text);
const count = (n, one, many = one + 's') => `${n} ${n === 1 ? one : many}`;
const UNITS = ['load', 'graded', 'classroom', 'research', 'groups', 'student', 'outside', 'language'];
const NEXT_REQ = ['exp', 'pr', 'ccc', 'crim']; // what the filter "Counts toward" of next semester's Courses knows
const COUNTS = { get saw() { return `Supervised Analytic Writing (graded, ${RULES.saw} units, closely supervised)`; }, get sp() { return `Substantial Paper (a second paper, ${RULES.sp} units)`; }, pr: 'Professional responsibility (ethics)', exp: 'Experiential units' };

// A phone may close the page with a field still open: what was typed there is kept as the page goes away.
for (const k of ['visibilitychange', 'pagehide']) globalThis.addEventListener?.(k, () => { const el = document.activeElement; if (document.visibilityState === 'hidden' && el?.value?.trim() && el.matches('.plan-edit input[data-k]:not([type=radio])')) el.dispatchEvent(new Event('change')); }, true);
export function mount(el, { D, store }) {
  const page = h('div.page.plan'); el.append(page);
  let search = null; const loadSearch = async () => (search ??= (await import('../lib/search.js')).makeSearch(D)); setTimeout(() => loadSearch().catch(() => {}), 300);
  let closeDlg = null, reqs = null, wordOpen = false, past = null; // past: on a phone, are the finished terms shown? null: nothing in them waits for an answer, so they stand behind one line
   const opened = new Set(), offered = new Set(); // finished terms opened on a phone
  // A term is a code such as 202703. ROOM is "Want to take", the courses without a year, which is edited like one.
  const ROOM = 'room', placeName = (t) => (t === ROOM ? P.ROOM : termLabel(t)), S = () => store.get(), terms = () => store.termsOf(), list = (t) => (t === ROOM ? P.roomOf(S(), D) : N.entriesOf(S(), t, D)), whole = () => N.whole(S(), terms(), D);
  const live = { ...store, get: whole }; // for parts that read state.plan: next semester filled in from the schedule
  // more: who will teach it now. What the change opened again is said in its place, because it matters more.
  const needs = () => (S().profile.start ? reqsView(S(), D).items : []), loads = () => loadsOf([...(nextHere() ? [D.next] : []), ...later()].map((t) => [t, list(t)]), D), act = (msg, fn, c, go, more = '', undone) => { const was = msg != null ? needs() : null, full = was && loads(), early = was && noFirst(), undo = store.update('plan', P.together(D, fn, N.edit)); if (was) { const x = [reopened(was, needs()), offLoad(full, loads()), before(early)].filter(Boolean).join(' '); if (msg || x) told([msg?.call ? msg() : msg, x || more.trim()].filter(Boolean).join(' '), undo, c, go, undone); } return undo; };
  // Courses that now stand before the one they usually need: "Federal Criminal Law usually needs Criminal Law and Administration first."
  const noFirst = () => { const all = whole(); return new Map(later().flatMap((t) => (all.plan[t] ?? []).filter((e) => e.g && D.group.has(e.g)).flatMap((e) => { const as = { ...P.listingOf(e, t, D), t }, l = missingPre(as, all, D); return l.length && !D.group.get(e.g).know ? [[e.g, `${P.fullName(D.group.get(e.g), D)} ${preText(as, l, D).replace(/^U/, 'u')}.`]] : []; }))); };
  const before = (was) => [...noFirst()].filter(([g]) => !was.has(g)).map(([, x]) => x)[0] ?? '';
  // Does this term, or this group of "Want to take", fit the course and the professor hoped for? (lib/planops.js)
  const clash = (e, term, season = e.season, state) => (!e.g || (term !== ROOM && firstTerm(term)) ? null : P.conflict(e.g, term !== ROOM ? term : lastOne() ? D.next : season, e.prof, D, ahead(e).filter((t) => !list(t).some((x) => x.g === e.g) && !(t === D.next && nextCatch(e.g, { D })?.closed)), state));
  // ---- a move, worked out before it is made: a yearlong course starts one term earlier when its second card is the one that moves, and what the catalog says of next semester's class is said before the drop too
  const shift = (from, i, to, season, at) => (s) => { const e = list(from)[i]; edit(s, from, (l) => { l.splice(i, 1); }); const { crn, live: _, again, from: ___, season: __, ...rest } = e; if (to === ROOM) rest.season = season; dropIn(to, e.g && to !== ROOM ? { ...rest, ...P.makeEntry(e.g, to, D) } : rest, at)(s); };
  const stayIn = (e, t, s = S()) => (e.g && t !== ROOM && P.staysOf(s, e.g, D).find((x) => x.start === t || x.end === t)) || { start: t, end: null };
  const startAt = (from, i, to) => { const e = list(from)[i]; if (to === ROOM || !D.group.get(e?.g)?.yl) return to; const s = structuredClone(S()); P.together(D, shift(from, i, to), N.edit)(s); return stayIn(e, to, s).start; };
  const spanOf = (x) => (x.start === ROOM ? P.ROOM : spanWords(x, D, schedName()));
  const against = (from, i, to, season) => { // what speaks against the place it would go to
    const e = list(from)[i]; if (to === ROOM || !e.g) return clash(e, to, season); const t = startAt(from, i, to), yl = D.group.get(e.g)?.yl, s = S(), alone = yl ? P.withoutIt(s, e.g, D) : s;
    return withNext(clash(e, t, season, alone), t === D.next && leaves(t) && P.sections(e.g, t, D).length > 0 && nextCatch(e.g, { D }));
  };
  // One term would hold more than the rules allow: said before the drop too
  const tooFull = (from, i, to) => { const e = list(from)[i]; if (to === ROOM || to < D.next || (e.g && D.group.get(e.g)?.yl)) return null; const half = P.halfWith(e, list(from), D), text = overfull([...list(to), { ...e, crn: undefined }, ...(half ? [{ ...half, crn: undefined }] : [])].reduce((n, x) => n + P.unitsOf(x, to, D).v, 0)); return text && { units: true, short: text }; };
  // What was done, and when the semester does not fit, that too, with the better one a press away. go(better) runs after the undo, so its own Undo goes back to the start.
  const told = (msg, undo, c, go, undone) => toast(c ? `${msg} ${c.short}.` : msg, { label: c?.back ?? 'Undo', undo: true, undone, onClick: undo, ...(c?.better && go && { more: { label: `Move to ${P.SEASON[c.better] ?? termLabel(c.better)}`, onClick: () => { undo(); go(c.better); } } }) });
  const flagged = (c) => h('span.plan-clash', icon('warn'), h('span', h('span.sr-only', `Check the ${c.units ? 'units' : 'semester'}: `), c.short));
  const open = (title, body, opt) => { closeDlg = dialog(title, body, opt); [...document.querySelectorAll('dialog')].at(-1).classList.add('plan-dlg'); return closeDlg; };
  const focusKey = (k, still) => { const x = k && [...page.querySelectorAll('[data-f]')].find((e) => e.dataset.f === k); x?.focus({ preventScroll: true }); if (x && !still) x.scrollIntoView({ block: 'nearest' }); return !!x; };
  const free = () => terms().filter((t) => P.isHere(S(), t)), firstTerm = (t) => t === S().profile.start && !P.isTransfer(S()); // the school assigns the first term
  const later = () => free().filter((t) => t > D.next && !firstTerm(t) && !addOver(t)), ahead = (e) => [...(nextOpen() && (!e.g || P.sections(e.g, D.next, D).length) ? [D.next] : []), ...later()], targets = (from, e) => (from !== ROOM && from < D.next ? free().filter((t) => t < D.next) : ahead(e)).filter((t) => t !== from); // ahead: next semester when the course is listed for it, and every later term
  const lastOne = () => !!S().profile.start && !later().length; // next semester is the last one: nothing is left to choose between
  const leaves = (term) => term === ROOM || (term >= D.next && !firstTerm(term)); // its courses can be moved, also to the list
  const NEXT = termLabel(D.next), schedName = () => store.schedLabel(D.next), toSchedule = (text, props) => h('a', { href: '#/', onClick: takeAlong, ...props }, text);

  // ---- changes to the board
  const edit = (s, term, fn) => (term === ROOM ? P.editRoom(s, D, fn) : N.edit(s, term, D, fn));
  const dropIn = (term, entry, at) => (s) => {
    if (term === ROOM) return P.editRoom(s, D, (l) => { let { crn, live, ...e } = entry; const i = e.g ? l.findIndex((x) => x.g === e.g) : -1; if (i >= 0) { if (at == null) return; const [{ season, again, ...noted }] = l.splice(i, 1); e = { ...noted, ...e }; } P.putIn(l, e, e.season ?? (e.g ? P.seasonFor(e.g, D) : 'either'), at); });
    const { g, ...own } = (entry.g && P.leaveRoom(s, entry.g, D)) || {}; // it has a term now, and keeps what the student noted
    N.edit(s, term, D, (l) => { const x = entry.g && l.find((y) => y.g === entry.g); if (!x) l.push({ ...own, ...entry }); else if (D.group.get(x.g)?.yl) x.start = 1; }); // a yearlong course dropped on its own second term starts there
  };
  const change = (term, i, fn) => store.update('plan', term === ROOM ? (s) => edit(s, term, (l) => fn(l[i])) : P.together(D, (s) => edit(s, term, (l) => fn(l[i])), N.edit)); // both terms of a yearlong course
  const WANT = (k) => `${P.ROOM}, ${P.anyOf(k)}`;
  const nameFor = (term, e) => { const o = e.g && P.halfOf(e.g, D); return o && list(term).some((x) => x.g === o.id && x.season === e.season) ? P.clinicName(P.titleOf(e, D)) : P.titleOf(e, D); }; // both halves of a clinic go together
  function moveTo(from, i, to, place, season, quiet) { // quiet: from the window of the course, which stays open and speaks for itself when it closes. Returns the undo
    // season, place: which group, and where in it. A course that had a term starts at the top, since the student had chosen it already
    const e = list(from)[i]; if (!e) return; const was = stayIn(e, from), start = startAt(from, i, to); season ??= P.termSeason(was.start); if (!quiet && start === D.next && was.start !== start && e.g && P.sections(e.g, start, D).length > 1) return void setTimeout(() => openCard(from, i)); // which class? Its window asks, and until then it stays where it is
    if (was.end && start === was.start && to !== ROOM) return void (quiet || toast(`${nameFor(from, e)} stays in ${spanOf(was)}.`)); // its second card, put where that term already stands
    const t = nameFor(from, e), c = against(from, i, to, season), had = clash(e, was.start), dup = to !== ROOM && e.g && !D.group.get(e.g)?.yl && list(to).some((x) => x.g === e.g), at = to === ROOM ? realPlace(place ?? 0, season) : null;
    const undo = act(quiet ? null : dup ? `${termLabel(to)} already had ${t}, so this copy was removed.` : () => `Moved ${t} to ${to === ROOM ? WANT(season) : spanOf(stayIn(e, to))}.`, shift(from, i, to, season, at), dup ? null : homeward(c, had, placeName(was.start)), (b) => (to === ROOM ? moveTo(from, i, ROOM, place, b) : moveTo(from, i, b)), dup || !e.g || e.prof || c || !D.group.has(e.g) ? '' : whoThen(D.group.get(e.g), to === ROOM ? season : start, D, from === ROOM ? e.season : was.start), () => `${t} is back in ${spanOf(was)}.`);
    if (!quiet) focusKey(`${to}|${e.g ? list(to).findIndex((x) => x.g === e.g) : list(to).findIndex((x) => x.custom === e.custom)}`, dropping); return undo;
  }
  let dropping = false; // a drop leaves the page where it is
  const groupOf = (e) => list(ROOM).filter((x, _, l) => x.season === e.season && !P.isTucked(x, l, D)), placeIn = (i) => { const e = list(ROOM)[i], l = groupOf(e); return [l.findIndex((x) => (e.g ? x.g === e.g : x.custom === e.custom)), l.length]; };
  const realPlace = (n, season, but) => { const l = list(ROOM).filter((x) => x.season === season && x !== but), seen = l.filter((x) => !P.isTucked(x, list(ROOM), D) && !(but && P.halfWith(but, [x], D))); return n == null ? n : seen[n] ? l.indexOf(seen[n]) : l.length; }; // the n-th card of a group, as a place in the list, where a clinic is two courses on one card
  function rank(i, n, season = list(ROOM)[i]?.season) { // a new place in "Want to take": the n-th of a group. Returns { undo, i: where it is in the list now }
    const e = list(ROOM)[i]; if (!e) return null; const is = (x) => (e.g ? x.g === e.g : x.custom === e.custom);
    const at_ = realPlace(n, season, e), undo = store.update('plan', P.together(D, (s) => P.editRoom(s, D, (l) => { const [x] = l.splice(i, 1); P.putIn(l, x, season, at_); }))), at = list(ROOM).findIndex(is), [k, of] = placeIn(at);
    announce(`${nameFor(ROOM, e)} is now ${k + 1} of ${of} for ${P.anyOf(season)}.`); return { undo, i: at };
  }
  function removeAt(term, i) {
    const { g } = list(term)[i]; act(removedText(nameFor(term, list(term)[i]), g, term, D, term === D.next && schedName()), (s) => { if (g) P.leaveRoom(s, g, D); if (term !== ROOM || !g) edit(s, term, (l) => { l.splice(i, 1); }); });
    focusKey(`${term}|${i}`) || focusKey(`${term}|${i - 1}`) || focusKey(`${term}|add`) || page.querySelector('h1').focus();
  }

  // ---- first visit: one question
  async function setup() {
    mountIn(page, pageHead()); const { classCards, saveDates } = await dates(); if (S().profile.start) return; const had = page.contains(document.activeElement);
    let transfer = false; const years = h('div.plan-years'), kept = Object.values(S().plan).reduce((n, l) => n + l.filter((e) => !P.isTucked(e, l, D)).length, 0);
    const draw = () => mountIn(years, classCards(transfer).map((x) => btn('', [h('strong', x.label), h('span.muted.small', x.off ? 'Transfers join as 2Ls' : x.text)], () => {
      if (transfer) return openDates({ D, store, preset: { transfer, start: x.start, grad: x.grad } }); // their earlier units are the next question
      saveDates({ D, store }, { start: x.start, grad: x.grad }); announce(`Your plan runs from ${termLabel(x.start)} to ${termLabel(x.grad)}.`); page.querySelector('h1').focus();
    }, { disabled: x.off })));
    draw();
    mountIn(page, pageHead(), h('section.plan-ask', h('h2', yearAsk().text), h('p.muted', `${kept ? `The ${count(kept, 'course')} in your plan ${kept === 1 ? 'is' : 'are'} saved. ` : ''}Then you see every term through graduation, and what your degree still needs.`),
      h('label.plan-transfer', h('input', { type: 'checkbox', onChange: (e) => { transfer = e.target.checked; draw(); } }), 'I transferred to YLS from another law school'), years,
      h('p', btn('.link', 'Plan for a joint degree', () => openDates({ D, store, preset: { joint: true } }))), h('p', btn('.link', 'I started in another year', () => openDates({ D, store, preset: { leave: '' } })))), waiting()); if (had) page.querySelector('h1').focus({ preventScroll: true });
  }

  const waiting = () => list(ROOM).length > 0 && room(whole());

  // ---- what to say about a course: only what the student can act on, most pressing first. [{text, long, to}]
  function notes(e, term, all) {
    const few = term !== ROOM && !firstTerm(term) && tooFew(e, term, all, D), less = few ? [{ text: few, long: `${few}.`, clash: { short: few, units: true }, say: true }] : []; // where the units are chosen
    if (e.kind === 'visit' && (term === ROOM || term >= D.next)) return [{ text: VISIT_IF, long: visitRule() }]; if (!e.g || (term !== ROOM && firstTerm(term))) return less;
    if (term < D.next && !e.crn && D.group.has(e.g) && D.term.has(term) && !P.sections(e.g, term, D).length) return [{ text: P.notListed(term), long: `${P.notListed(term)}. Remove it if you did not take it.` }, ...less]; // planned once, and never taken
    if (term === D.next && P.canceled(e, term, D)) return [{ text: P.LOST, long: 'The class on your schedule is no longer in the YLS catalog.' }, ...less];
    const o = term === D.next && P.offeringOf(e, term, D), says = o ? catchesOf(o, { D, state: S() }).map((x) => ({ ...x, long: `${x.text}.` })) : [], only = o?.yl && says.find((x) => x.k === 'only'); let c = clash(e, term); if (c && only) c = { ...c, short: only.text }; // a class of next semester is said as on every other page
    const fit = c ? [{ text: c.short, long: c.long, to: c.better, clash: c }] : []; if (term === ROOM && lastOne() && P.sections(e.g, D.next, D).length) { const n = withNext(c, nextCatch(e.g, { D })); return n ? [{ text: n.short, long: n.long, clash: n }] : []; } if (term === ROOM) { const r = !c && !lastOne() && notLately(e, D, S()); return r ? [{ text: r.short, long: '' }] : fit; } if (c?.level === 'no') return fit;
    const half = P.partners(e, term, D, list(term))[0]; // a clinic is both halves
    if (half) return [{ text: P.needsHalf(half), long: P.isFieldwork(e, term, D) ? `Clinic fieldwork counts as experiential only with its seminar in the same term. Add ${half.title}, or this stays out of your experiential units.` : `This seminar is taken together with its fieldwork, ${half.title}, whose units are not in your plan yet.`, add: half }, ...fit];
    if (!D.group.has(e.g)) return [{ text: P.LOST, long: 'This course is no longer in our copy of the catalog.' }];
    if (term === D.next && !e.crn) return [{ text: 'Choose a section', long: `This course is not on your ${NEXT} schedule until you choose a section there.` }]; if (P.noUnits(e, term, D)) less.push({ text: P.NO_UNITS, long: `${P.NO_UNITS}. See YLS:Courses.` });
    const as = { ...P.listingOf(e, term, D), t: term }, out = [...fit, ...less];
    const more = P.lacksTerm(S(), e.g, term, D); if (more) out.push({ text: `Yearlong. Add ${termLabel(more)}`, long: `This is a yearlong course, and ${termLabel(more)} is its second term.`, add: D.group.get(e.g), at: more });
    let said; if (e.tag && term >= D.next) { const w = paperRecord(e.g, e.tag, D, { term, prof: e.prof, crn: e.crn }); if (['saw', 'sp'].includes(e.tag) && ['no', 'some'].includes(w.v)) out.push((said = { text: w.short, long: w.long })); }
    const rep = repeats(as, all, D); if (rep) out.push({ text: REPEATS(rep), long: `${sameWords(e.g, all, D) || `You already have this course in ${termLabel(rep)}`}. The units of a repeat may not count, so we leave them out of your total. Ask the registrar.` });
    const on = dependsOn(e, term, S(), D), asks = on?.k === 'in' && !(P.isFieldwork(e, term, D) && !P.partners(e, term, D, list(term)).length) ? on.text && { text: on.text, long: '', clash: on.late && { short: on.text } } : !said && !few && term >= D.next && ['saw', 'sp'].includes(e.tag) ? { text: askPaper(e.tag), long: '' } : null; if (term <= D.next) return [...out, ...says.filter((x) => ['clash', 'two'].includes(x.k)).map((x) => ({ ...x, clash: { short: x.text } })), ...says.filter((x) => x.k === 'differs'), c && only ? null : asks, ...says.filter((x) => ['pre', 'exam', 'noexp', 'unk'].includes(x.k))].filter(Boolean);
    const rare = !c && P.unsureIn(e.g, term, D); if (rare) out.push({ text: rare.short, long: rare.long, rare });
    const pre = preNote(as, all, D); if (pre) out.push({ text: pre, long: `${pre}.`, clash: { short: pre }, say: true });
    const met = metTogether(e, term, list(term), D); if (met) out.push({ text: met.short, long: met.long, clash: met, say: true });
    return [...out, asks].filter(Boolean);
  }
  function who(e, term) { // the professor of a real class
    if (!e.g) return P.KINDS[e.kind] ?? ''; return P.offeringOf(e, term, D)?.prof.join(', ') ?? '';
  }
  const part = (o) => (o.title.includes(':') ? o.title.split(':').pop().trim() : '');
  const secText = (o) => [o.prof.join(', ') || `Section ${o.sec}, professor not posted`, part(o), o.m?.length && meets(o.m)].filter(Boolean).join(' · ');

  // One short line: who last taught it then, and how many enrolled, the same as in a shared plan. Everything else about its past is a press away, in its window. term: a term, or the list.
  const whoOf = (e, term) => {
    const began = e.g && term !== ROOM && term >= D.next && P.startOf(S(), e.g, term, D);
    return began ? `Second term, from ${termLabel(began)}` : cardLine(e, term, D, { only: lastOne(), first: (x) => h('span.plan-print', x) });
  };
  function card(e, i, term, all) {
    const half = (term === ROOM || term >= D.next) && P.halfWith(e, term === ROOM ? list(ROOM) : all.plan[term] ?? [], D), hu = half ? P.unitsOf(half, term, D) : { v: 0, max: 0 }; // a clinic is one card, its seminar and its fieldwork
    const ns = notes(e, term, all), flags = oneNote(ns), prof = term < D.next ? P.offeringOf(e, term, D)?.prof ?? [] : [], room = term === ROOM, sub = [whoOf(e, term), (!e.g || !whoOf(e, term)) && countsAs(e)].filter(Boolean).flatMap((x, k, l) => (l.length < 2 ? [x] : k ? [' ', x] : typeof x === 'string' ? [stop(x)] : [x, '.'])), u = P.unitsOf(e, term, D), open_ = e.g && u.lo !== u.hi, t = half ? P.clinicName(P.titleOf(e, D)) : P.titleOf(e, D), show = () => openCard(term, i);
    const moves = leaves(term) && (!lastOne() || targets(term, e).length > 0); // on a phone a word says what a press does; with a mouse the dots do
    return h('li' + (open_ && !room ? '.has-units' : ''), h('div.plan-card', { role: 'button', tabindex: '0', 'aria-haspopup': 'dialog', 'data-f': `${term}|${i}`, 'data-drag': leaves(term), onClick: show, onKeydown: (ev) => { if (ev.key === 'Enter' || ev.key === ' ') { ev.preventDefault(); show(); } } },
    h('span.plan-line', h('span', h('strong', t), prof.length > 0 && [' ', h('span.plan-prof', twoNames(prof))]), ' ', h('span.plan-u' + (room || !open_ ? '' : '.plan-print'), P.noUnits(e, term, D) && !half ? ['?', h('span.sr-only', ' units, not stated')] : [P.rangeText(u.v + hu.v, u.max + hu.max).split(' ')[0], h('span.sr-only', u.max + hu.max === 1 ? ' unit' : ' units')])),
    sub.length > 0 && h('span.plan-sub', sub, ' '), flags.map((n) => (n.clash ? flagged(n.clash) : h('span.plan-flag', n.text))), moves && h('span.plan-move.no-print', lastOne() ? 'Add' : 'Move'), leaves(term) && h('span.plan-grip', { 'aria-hidden': 'true' })),
    open_ && !room && h('select.plan-units-now' + (u.v === u.max ? '' : '.is-open'), { 'aria-label': `Units for ${t}`, 'data-f': `${term}|${i}|u`, onChange: (ev) => { const v = ev.target.value; act('', dropUnits(term, i, v)); } }, unitOptions(e, u, 'Choose ')));
  }

  const dropUnits = (term, i, v) => (s) => N.edit(s, term, D, (l) => { v ? (l[i].u = +v) : delete l[i].u; });
  const unitOptions = (e, u, word) => [h('option', { value: '' }, word + (word === 'Choose ' ? `${u.lo}–${u.hi}` : P.rangeText(u.lo, u.hi))), Array.from({ length: Math.floor(u.hi - u.lo) + 1 }, (_, k) => u.lo + k).map((n) => h('option', { value: String(n), selected: e.u === n }, count(n, 'unit')))];

  // ---- the one place to edit a course
  let evalBadge = () => null; // the student's own evaluations, if any, loaded with the first card
  function openCard(term, i) {
    let first = list(term)[i]; if (!first) return; const toStart = (e) => { const t = e.g && term !== ROOM && P.startOf(S(), e.g, term, D); if (t >= D.next) { term = t; i = list(t).findIndex((x) => x.g === e.g); } }; toStart(first); first = list(term)[i]; // both terms of a yearlong course have one window
    if (term === ROOM && D.group.has(first.g)) return openWant(first.g); let mine = first; const title = term >= D.next ? nameFor(term, first) : P.titleOf(first, D), g = D.group.get(first.g), body = h('div.stack.plan-edit'); let close, undos = [], more = false; const had = needs(), full = loads(), began = term;
    const is = (e) => !!e && e.g === mine.g && e.custom === mine.custom, find = () => { const l = list(term); if (!is(l[i])) i = l.findIndex(is); if (i < 0 && g) { const t = [ROOM, ...terms()].find((x) => leaves(x) && list(x).some(is)); if (t) { term = t; i = list(t).findIndex(is); } } if (i >= 0) toStart(mine); return i >= 0; }; // moved here, by its Undo or in another tab, or taken away
    const now = () => list(term)[i], keep = (fn) => { if (!find()) return close(); undos.push(change(term, i, fn)); mine = now() ?? mine; }, save = (fn) => { keep(fn); draw(); }; // a typed field only keeps: drawn again as it loses the focus, the button being pressed would be gone
    const saved = (undo) => { undos.push(undo); draw(); announce(`Saved. ${standing(g, { D, store }, ahead(mine)).text}`); };
    const hop = (to, season, crn) => { const undo = moveTo(term, i, to, 0, season, true); if (!undo) return; if (crn && find() && now().crn !== crn) { undos.push(undo); saved(change(term, i, (x) => { x.crn = crn; })); } else saved(undo); }; // another semester: the window goes along
    const place = () => { undos = []; close(); }; // what comes next has an Undo of its own, and a message about the edits would hide it
    function draw() {
      if (!find()) return close?.(); const e = now(), room = term === ROOM;
      const secs = g ? P.sections(first.g, term, D) : [], ahead = term > D.next && !room, o = P.offeringOf(e, term, D), last = P.listingOf(e, term, D), u = P.unitsOf(e, term, D), next = term === D.next, chooses = g && leaves(term), ns = notes(e, term, whole()).filter((n) => n.long && (!chooses || n.say || !(n.clash || n.rare))), key = document.activeElement?.dataset?.k;
      const past = g ? hopeable(g, D) : [];
      const why = { exp: last && !last.req.includes('exp') && !last.unk?.includes('exp') && 'The catalog does not list this course as experiential.', pr: last && !last.req.includes('pr') && !last.unk?.includes('pr') && 'The catalog does not list this course for professional responsibility.', sp: 'It counts only if the professor agrees, so ask first.', saw: 'It counts only if a professor agrees to supervise and approve it, so ask first.' }[tagFor(e)], uses = Object.entries(COUNTS).filter(([k]) => tagFor({ ...e, tag: k }));
      const canHope = g && !secs.length && (ahead || room) && (past.length > 0 || !!e.prof), setHope = (v) => save((x) => { v ? (x.prof = v) : delete x.prof; });
      const to = [...targets(term, e), ...(!room && leaves(term) ? [ROOM] : [])];
      const notices = ns.map((n) => h('div.plan-note', h('p', n.long), n.to && btn('', `Move to ${termLabel(n.to)}`, () => { place(); moveTo(term, i, n.to); }), n.at ? btn('', `Add ${termLabel(n.at)}`, () => { place(); act(`Added ${n.add.title} to ${termLabel(n.at)}.`, dropIn(n.at, P.makeEntry(n.add.id, n.at, D))); }) : n.add && btn('', `Add ${n.add.title}`, () => { place(); act(`Added ${n.add.title} to ${termLabel(term)}.`, dropIn(term, term === D.next ? { g: n.add.g, crn: n.add.crn } : P.makeEntry(n.add.g, term, D))); }))); // in the sheet with the choice of a semester they stand under it, so that a choice never moves the others
      const when = [
        room && !e.g && seasonButtons(e.season, (k) => { const x = rank(i, null, k); if (x) { undos.push(x.undo); i = x.i; draw(); } }), room && !e.g && upDown(() => i, (x) => { undos.push(x.undo); i = x.i; draw(); }),
        g && !chooses && [historyGrid(g, D, { on: term, crn: e.crn ?? o?.crn, mark: next ? 'On your schedule' : P.isRunning(term, D) ? 'You are taking it' : 'You took it' }), recordLink(g)],
        chooses ? whenChoice(g, D, { span: store.termsOf(), transfer: P.isTransfer(S()), hope: canHope && { name: e.prof, pick: setHope }, now: next && classNow(o, o && evalBadge(o)), note: notices.length > 0 && notices, on: room ? e.season : term, crn: e.crn ?? o?.crn, terms: [...to, term].filter((t) => t !== ROOM), secs: P.sections(first.g, D.next, D),
          any: (k) => (room ? e.season !== k && saved(P.addToWant(e.g, k)) : hop(ROOM, k)), put: (t, crn) => { if (t !== term) return hop(t, undefined, crn); if (crn && crn !== (e.crn ?? o?.crn)) save((x) => { x.crn = crn; }); } })
          : to.length > 0 && h('div', h('h3', room ? 'Pick the year' : 'Move to'), termChoices(e.g, to, (t) => { place(); moveTo(term, i, t); })),
      ];
      const fields = !(room && g) && h('div.plan-pair',
        !e.g ? h('label', 'Units', h('input.input', { type: 'number', min: 0, max: 16, step: 0.5, value: String(u.v), 'data-k': 'u', onChange: (ev) => { const v = Math.min(16, Math.max(0, +ev.target.value || 0)); ev.target.value = v; keep((x) => { x.u = v; }); } }))
          : u.lo !== u.hi && h('label', 'Units', h('select.input', { 'data-k': 'u', onChange: (ev) => save((x) => { ev.target.value ? (x.u = +ev.target.value) : delete x.u; }) }, unitOptions(e, u, 'Not decided: '))),
        !room && uses.length > 0 && h('label', 'Counts for', h('select.input', { 'data-k': 'tag', onChange: (ev) => { const v = ev.target.value; save((x) => { v ? (x.tag = v) : delete x.tag; }); } }, h('option', { value: '' }, 'Best fit for my degree'), uses.map(([k, t]) => h('option', { value: k, selected: e.tag === k }, t)))));
      const grading = (asksGrade(e) || e.gr) && tagFor(e) !== 'saw' && !/intensive semester/i.test(e.custom) && gradeField(e.gr, (v) => save((x) => { v ? (x.gr = v) : delete x.gr; }), { 'data-k': 'gr' });
      const half = g && P.halfWith(e, list(term), D), set = [!room && (e.tag ? COUNTS_SHORT[e.tag] : g && countsFor([e, half].filter(Boolean).map((x) => resolve(x, term, D)), reqsView(S(), D).items, D)), e.u != null && u.lo !== u.hi && P.rangeText(u.v)].filter(Boolean).join(', '); // what the student has chosen shows while the options are closed
      mountIn(body,
        !chooses && notices,
        g && secs.length > 1 && !next && h('fieldset.plan-secs', h('legend', 'Professor and section'), secs.map((s) => h('label', h('input', { type: 'radio', name: 'plan-sec', 'data-k': 's' + s.crn, checked: s.crn === e.crn, onChange: () => save((x) => { x.crn = s.crn; }) }), h('span', h('strong', s.prof.join(', ') || `Section ${s.sec}, professor not posted`), h('span.muted.small', [part(s), meets(s.m)].filter(Boolean).join(' · ')), evalBadge(s))))),
        g && o && !chooses && (next || secs.length === 1) && h('p', h('strong', o.prof.join(', ') || 'Professor not posted'), h('br'), h('span.muted', meets(o.m)), evalBadge(o) && [' ', evalBadge(o)]),
        !e.g && h('label', 'Title', h('input.input', { value: e.custom ?? '', maxlength: 120, 'data-k': 'title', onChange: (ev) => { const v = ev.target.value.trim(); if (v) keep((x) => { x.custom = v; }); } })),
        P.supervised(e) && h('label', 'Supervisor', h('input.input', { value: e.prof ?? '', maxlength: 80, autocomplete: 'off', 'data-k': 'sup', onChange: (ev) => { const v = ev.target.value.trim(); keep((x) => { v ? (x.prof = v) : delete x.prof; }); } })),
        ...when.flat(),
        g ? !room && h('details.plan-more', { open: more, onToggle: (ev) => { more = ev.currentTarget.open; } }, h('summary', { 'data-k': 'more' }, h('span', 'Options', set && h('span.muted.small', set)), icon('down')), h('div.stack', fields, why && !room && h('p.muted.small', why))) : [fields, grading, why && !room && h('p.muted.small', why)],
        sheetFoot(btn('', next && e.crn ? `Remove from ${schedName()}` : 'Remove', () => { place(); removeAt(term, i); }), undos, () => close()));
      if (key) body.querySelector(`[data-k="${CSS.escape(key)}"]`)?.focus({ preventScroll: true });
    }
    draw(); close = open(title, h('div', (!g || !leaves(term)) && h('p.muted', term === ROOM ? P.ROOM : termLabel(term)), body));
    if (g && !sizesLoaded()) loadSizes().then((ok) => { if (ok && body.isConnected) draw(); });
    body.querySelector('.hg-pick [aria-pressed=true]')?.focus({ preventScroll: true });
    import('../components/evals.js').then((m) => { if (evalBadge !== m.evalBadge) { evalBadge = m.evalBadge; if (body.isConnected) draw(); } }).catch(() => {});
    const off = store.subscribe((_, what) => { if (/^(other tab|undo)/.test(what)) draw(); });
    body.closest('dialog').addEventListener('close', () => { off(); const card_ = find() && `${term}|${i}`; if (card_) focusKey(card_); if (undos.length && g && leaves(term)) return saidAfter(g, { D, store, also: (c) => [reopened(had, needs()), offLoad(full, loads())].filter(Boolean).join(' ') || (!c && find() && !now().prof ? whoThen(g, term === ROOM ? now().season : term, D, began) : '') }, () => ahead(mine), undos, (b) => { if (find()) undos.push(/^\d/.test(b) ? moveTo(term, i, b, 0, undefined, true) : moveTo(term, i, ROOM, 0, b, true)); }); if (undos.length) toast(`${title} saved.`, { label: 'Undo', undos: [...undos], onClick: () => { for (const u of undos.reverse()) u(); } }); });
  }
  const seasonButtons = (on, pick) => h('div.plan-when', { role: 'group', 'aria-label': 'Semester' }, P.SEASONS.map((k) => btn('', P.SEASON[k], () => pick(k), { 'aria-pressed': String(on === k), 'data-k': k })));
  function upDown(at, moved) { // the order within a group, by button
    const [n, of] = placeIn(at()); if (of < 2) return null;
    return h('div.row', ['up', 'down'].map((k) => { const to = n + (k === 'up' ? -1 : 1), off = to < 0 || to >= of; return btn('', `Move ${k}`, () => { const x = !off && rank(at(), to); if (x) moved(x); }, { 'data-k': k, 'aria-disabled': off ? 'true' : null }); }), h('span.muted.small', `${n + 1} of ${of} for ${P.anyOf(list(ROOM)[at()].season)}`));
  }
  function openWant(gid) { // the sheet every page shows for such a course, with its order and the professor hoped for
    const g = D.group.get(gid), at = () => list(ROOM).findIndex((e) => e.g === gid); const undos = []; let more = false;
    const closed = () => { const t = [ROOM, ...terms()].find((x) => list(x).some((e) => e.g === gid)); if (t) focusKey(`${t}|${list(t).findIndex((e) => e.g === gid)}`); }; // the focus goes along with the card
    openPlan(g, { D, store, extra: { undos, closed,
      low: (redraw) => { const order = at() >= 0 && upDown(at, (x) => { undos.push(x.undo); more = true; redraw(); }); return order && h('details.plan-more', { open: more, onToggle: (ev) => { more = ev.currentTarget.open; } }, h('summary', { 'data-k': 'more' }, 'Options', icon('down')), h('div.stack', order)); } } });
  }
  function termChoices(g, from, pick) { // one button per term, with what the record says of the course there
    return h('div.plan-when', from.map((t) => { const n = g && t === D.next ? P.sections(g, t, D) : []; return btn('', h('span', placeName(t), n.length > 0 && h('span.small', n.length > 1 ? `${n.length} sections` : n[0].prof.length ? `With ${n[0].prof.join(' and ')}` : 'Listed')), () => pick(t)); }));
  }

  // ---- adding
  const say = (el, text) => { if (el.textContent !== text) el.textContent = text; }; // a live region speaks only when its words change
  let hitsT; const sayHits = (q, n) => { clearTimeout(hitsT); hitsT = setTimeout(() => { if (q.isConnected) announce(typeof n === 'string' ? n : n ? count(n, 'course') : 'No course matches'); }, 600); };
  const nextHere = () => free().includes(D.next) && !firstTerm(D.next), nextOpen = () => nextHere() && !addOver(D.next); // open: a course can still be added to it
  const move = (c, to) => { act(`${c.title} now counts for ${ONE_OF[to]}.`, (s) => N.edit(s, c.term, D, (l) => { const e = P.titleOf(l[c.i] ?? {}, D) === c.title ? l[c.i] : l.find((x) => P.titleOf(x, D) === c.title); if (e) e.tag = to; })); };
  const mark = (id, i, then) => { // a requirement met in a way that no course shows
    if (!['crim', 'pr', 'saw', 'sp', 'ccc'].includes(id)) return null; const on = !!S().profile.credit?.[id]; if (!on && (id !== 'ccc' || (i.status !== 'short' && !i.check))) return null;
    return h('p', btn('', on ? 'I have not done this after all' : 'Mark as done: a clinic or approved program counted', () => { act(on ? `${nameOf(i)} is no longer marked as done.` : `${nameOf(i)} is marked as done.`, (s) => { const c = (s.profile.credit ??= {}); on ? delete c[id] : (c[id] = true); }); then?.(); }, { 'data-mark': id }));
  };
  const nextPast = (term) => free().find((t) => t > term && t < D.next && D.term.has(t));
  async function openPicker(x) { // {term} or {need: a requirement id}. note: why a finished term is opened
    await loadSearch(); const { term } = x;
    if (term < D.next && D.term.has(term)) return (await import('../components/took.js')).openTook(term, { D, store, search, open, list, who, say, sayHits, missing, addFirst, firstText, openCustom, secText, note: x.note, dates: () => openDates({ D, store }), reopen: () => openPicker(x), after: nextPast(term) && { term: nextPast(term), go: () => openPicker({ term: nextPast(term) }) } });
    (await import('../components/pick.js')).openPick(x, { D, store, search, open, list, ROOM, whole, later: x.need || term > D.next ? later() : free(), nextOpen: nextOpen(), dropIn, change, openCustom, sayHits, say, schedName, move, mark, reopen: openPicker, openCard });
  }
  const lacking = (n) => `#/next/${n > 0 && n < 4 ? `units=${n}` : 'all'}`; // the last semester lacks a unit or two: the classes that have as many
  function firstPaper(i, shut) { // the first paper comes too late, or may fall through: move it, or write the other one first
    if (i.passed) return h('p', 'That date has passed. Ask the registrar before you register for more classes.');
    const { lead } = i, other = ['saw', 'sp'].find((k) => reqsView(S(), D).items.some((x) => x.id === k && x.status === 'short')), go = (text, fn, first) => btn(first ? '.primary' : '', text, () => { shut(); fn(); });
    return h('div.row', other && go('Choose an earlier paper', () => openPicker({ need: other }), true), lead?.i != null && i.status === 'short' && go(`Move ${lead.title}`, () => openCard(lead.term, lead.i), !other), !other && i.status !== 'short' && go('Find a surer course', () => openPicker({ need: ['saw', 'sp'].find((k) => list(lead.term)[lead.i]?.tag === k) ?? 'saw' }), true));
  }
  async function openNeed(id) { // from the checklist: what counts, or how it is already met
    const item = () => { return lineOf(reqsView(S(), D), id); }, [{ FITS }, { explain }, CF] = await Promise.all([import('../components/pick.js'), import('../components/term.js'), import('../lib/creditfail.js')]), can = () => FITS[id] && !item()?.missed && !item()?.untagged && (later().length || nextOpen()), was = item(), loose = was.unsure === 'Choose a section' && was.courses?.find((c) => c.on && dependsOn(list(c.term)[c.i], c.term, S(), D)?.k === 'section'); if (loose) return openCard(loose.term, loose.i); // the line says to choose a section, so that is what opens
    if (was.id === 'graded2' && was.status === 'short' && was.over) return openPicker({ term: was.term, note: `Every student takes at least ${was.need} graded units in the second term, and you have listed ${was.have}. Is a class missing?` });
    if (was.status === 'short' && can() && !later().length && NEXT_REQ.includes(id) && !was.fit) return takeAlong(), void (location.hash = `#/next/${id}`); // the last semester: real classes, with their times
    const rule = UNITS.includes(id); // a rule on units is explained first, and its courses come on demand
    if (!rule && was.status === 'short' && can() && !later().length && ['afterfirst', 'classroom', 'graded'].includes(id)) return takeAlong(), void (location.hash = lacking(was.need - was.have - was.planned));
    if (!rule && was.status === 'short' && can()) return openPicker({ need: id, now: nextOpen() && reqsView(S(), D).now?.term && ['graded2', 'crim', 'torts'].includes(id) }); // a rule of the second term: next semester's classes
    const body = h('div.stack'); let close;
    const draw = () => { const i = item(); if (!i) return; const open_ = (c) => c.i != null && !rule && !P.isAway(S(), c.term) && leaves(c.term) && c.term >= D.next && (() => { close(); openCard(c.term, c.i); }), few = id === 'graded' ? i.free < 0 : i.risk != null || i.look === 'short'; mountIn(body, id === 'graded' && h('p', CF.meaning()), id === 'graded' && h('p.small.muted', 'The request is among the ', h('a', { href: CF.FORMS, target: '_blank', rel: 'noopener' }, 'registrar’s forms'), '.'), h('p', id === 'graded' ? doubtWords(S().profile.start) + creditFail(i).long : explain(i.help || (i.status === 'short' ? i.step ?? i.text : i.text))), id === 'graded' && i.free > 0 && i.status !== 'done' && h('p', h('a.btn', { href: '#/courses/work=cf', onClick: () => close() }, 'See credit/fail courses')), mark(id, i), courseList(i, (c, to) => { move(c, to); body.closest('dialog').querySelector('.dialog-head button').focus(); }, open_), id === 'graded' && i.unknown && h('p', btn('.primary', 'Add them', () => { close(); openDates({ D, store }); })),
      (!rule || few) && (i.status === 'short' || i.word === 'May count' || (i.unsure && !i.ask)) && can() && h('p', btn(i.status !== 'short' ? '' : '.primary', i.status !== 'short' ? 'Find a surer course' : 'Find a course', () => { close(); openPicker({ need: id }); })), id === 'writingdeadline' && i.status !== 'done' && !i.sure && firstPaper(i, () => close()), id === 'terms' && btn('', 'Change my dates', () => { close(); openDates({ D, store }); })); };
    draw(); close = open(nameOf(was), body); const off = store.subscribe(draw); body.closest('dialog').addEventListener('close', off);
  }
  const missing = (term) => (firstTerm(term) ? P.requiredOf(term).filter((g) => D.group.has(g) && !list(term).some((e) => e.g === g)) : []);
  const either = (term) => firstTerm(term) && P.asksEither(term, list(term)) && [h('p.muted.small.plan-low', 'Which one did you take that term?'), h('div.row.plan-either.no-print', P.eitherOf(term).map((g, i) => btn('', i === 0 ? 'Criminal Law' : 'Torts', () => act(`Added to ${termLabel(term)}.`, (s) => N.edit(s, term, D, (l) => { l.push({ g }); })), { 'data-f': `${term}|${g}` })))];
  const addFirst = (term) => (clearToast(), store.update('plan', (s) => N.edit(s, term, D, (l) => l.unshift(...missing(term).map((g) => P.makeEntry(g, term, D))))));
  const firstText = (term) => { const n = missing(term).length; return n === P.requiredOf(term).length ? `Add the ${['', 'one', 'two', 'three', 'four', 'five', 'six', 'seven'][n] ?? n} required ${n === 1 ? 'class' : 'classes'}` : `Add ${n} required ${n === 1 ? 'class' : 'classes'}`; };
  const needOpen = (id) => reqsView(S(), D).items.find((i) => i.id === id)?.status === 'short';
  async function openCustom(term, preset = { kind: 'research' }) { // work that is not a class in the catalog
    if (preset.kind === 'away') return openDates({ D, store, preset: { leave: term } });
    (await import('../components/own.js')).openOwn(term, preset, { D, store, open, places: free(), opens: needOpen, add: (l) => act(`Added ${l[0][0].custom} to ${l.map(([, to]) => placeName(to)).join(' and ')}.`, (s) => { for (const [entry, to] of l) dropIn(to, entry)(s); }) });
  }

  // ---- terms
  // What a term that has begun held beyond its record: asked once, one press each (lib/store.js, sorted). Until then it counts for nothing.
  const asks = (term) => P.askedIn(S(), term, D).filter((e) => !P.isAway(S(), term) || e.custom === P.JOINT), takes = (term, n) => (P.isRunning(term, D) ? (n > 1 ? 'Which are you taking?' : 'Are you taking it?') : n > 1 ? 'Which did you take?' : 'Did you take it?');
  function asking(term) {
    const l = asks(term), rows = l.filter((e) => !P.isTucked(e, l, D)), name = termLabel(term); if (!rows.length) return null;
    const u = (e) => P.unitsOf(e, term, D), paper = h('ul.plan-cards.plan-print', rows.map((e) => { const all = [e, P.halfWith(e, l, D)].filter(Boolean); return h('li', h('div.plan-card', h('span.plan-line', h('strong', all[1] ? P.clinicName(P.titleOf(e, D)) : P.titleOf(e, D)), ' ', h('span.plan-u', P.rangeText(all.reduce((n, x) => n + u(x).v, 0), all.reduce((n, x) => n + u(x).max, 0)).split(' ')[0])), ' ', h('span.plan-flag', P.UNCONFIRMED))); })); // on paper nobody can answer, so it says what is known
    const x = S().sched[term], on = (i) => { const has = new Set(x.list[i].picks.map((c) => D.offering.get(`${term}-${c}`)?.g ?? x.g?.[c]).map((g) => P.canonical(g, D))); return (e) => !!e.g && has.has(P.canonical(e.g, D)); };
    const ran = (e) => !P.canceled(e, term, D) && !(e.g && D.term.has(term) && !P.sections(e.g, term, D).length); // what did not run is never taken by a press for all
    const in_ = (i, e) => x.list[i].picks.includes(e.crn); // each schedule with its own section of a course
    const ways = (x?.list ?? []).map((_, i) => i).filter((i) => x.list[i].picks.length).sort((a, b) => (b === x.active) - (a === x.active)).map((i) => ({ i, mine: l.filter(on(i)).filter((e) => in_(i, e) || !l.some((y) => y !== e && y.g === e.g && in_(i, y))).map((e) => { const { u, ...own } = e, crn = e.crn && !in_(i, e) && x.list[i].picks.find((c) => P.canonical(D.offering.get(`${term}-${c}`)?.g ?? x.g?.[c], D) === P.canonical(e.g, D)); return crn ? { ...own, crn } : e; }) })).filter((w, k, a) => w.mine.length && w.mine.every(ran) && a.findIndex((y) => y.mine.length === w.mine.length && y.mine.every((e) => w.mine.includes(e))) === k), some = ways.flatMap((w) => w.mine), each = ways.length > 1; // several schedules that differ: one press says which it was
    const all = (w) => () => { const yes = w ? w.mine : l, undo = act(null, (s) => { N.answer(s, term, D, yes, true); if (w) N.answer(s, term, D, some.filter((e) => !yes.some((y) => y === e || (e.g && y.g === e.g))), false); }), k = yes.filter((e) => !P.isTucked(e, yes, D)).length; toast(`${count(k, 'course')} ${k === 1 ? 'is' : 'are'} in your ${name} classes.`, { label: 'Undo', undo: true, onClick: undo }); focusKey(`${term}|add`) || page.querySelector('h1').focus(); };
    return [paper, h('div.plan-asked.no-print', h('p', `You planned ${rows.length > 1 ? 'these' : 'this'} for ${name}. ${takes(term, rows.length)} ${rows.length > 1 ? 'They count' : 'It counts'} once you answer.`), each ? h('div.row', ways.map((w) => { const t = `All of ${store.schedLabel(term, w.i)}`; return btn('', t, all(w), { 'data-f': `${term}|askall${w.i}`, 'aria-label': `${t}, in ${name}` }); })) : rows.length > 2 && l.every(ran) && btn('', 'All of them', all(), { 'data-f': `${term}|askall`, 'aria-label': `All of them, in ${name}` }), h('ul', rows.map((e, i) => {
      const half = P.halfWith(e, l, D), both = [e, half].filter(Boolean), t = half ? P.clinicName(P.titleOf(e, D)) : P.titleOf(e, D), wait = e.crn && S().bids[term]?.status?.[e.crn] === 'wait', none = e.g && D.term.has(term) && !P.sections(e.g, term, D).length, lost = P.canceled(e, term, D);
      const say = (yes) => () => { const undo = act(null, (s) => N.answer(s, term, D, both, yes)), keep = !yes && e.g && D.group.has(e.g) && later().length > 0 && !list(ROOM).some((x) => x.g === e.g);
        toast(yes ? `${t} is in your ${name} classes.` : `${t} is off your plan for ${name}.`, { label: 'Undo', undo: true, onClick: undo, ...(keep && { more: { label: `Keep in ${P.ROOM}`, onClick: () => P.addToWant(e.g) } }) }); focusKey(`${term}|ask${i}`) || focusKey(`${term}|ask0`) || focusKey(`${term}|add`) || page.querySelector('h1').focus(); };
      return h('li', h('span', t, (wait || none || lost) && h('span.muted.small', wait ? 'Waitlisted' : lost ? P.LOST : P.notListed(term))), btn('', 'Yes', say(true), { 'data-f': `${term}|ask${i}`, 'aria-label': `Yes, ${t}` }), btn('', 'No', say(false), { 'aria-label': `No, not ${t}` })); })))];
  }
  // A class on next semester's schedule that has left the catalog has no card, so it is named, in the words of the Schedule page. news: what the server lists now, and the titles of what was canceled, asked for once there is such a class.
  let news = null; const lostPicks = () => (P.isHere(S(), D.next) ? store.picksOf(D.next).filter((c) => !D.offering.has(`${D.next}-${c}`)) : []), lostOnes = (l) => lostPicks().filter((c) => !l.some((e) => e.crn === c)).map((c) => lostLine(c, news?.titles.get(c) ?? lostTitle(c, D.next, S(), D), news?.fresh));
  const askLost = () => { if (lostPicks().length) Promise.all([import('../lib/uptodate.js').then((m) => m.newest(D.next)).catch(() => null), import('../lib/changes.js').then((m) => m.loadChanges()).catch(() => [])]).then(([fresh, l]) => { news = { fresh, titles: new Map(l.filter((e) => e.t === D.next && e.crn && e.title).map((e) => [String(e.crn), e.title])) }; if (page.isConnected) render(); }); };
  function column(term, all, warns, step, { paper, rest, goal = aim(null, []) } = {}) { // step: the term whose button is the filled one, because it comes first. paper: the date by which a paper must be done to register for it. goal: the units an open term should reach. rest: the units missing in such terms are all that the plan lacks
    const l = all.plan[term] ?? [], ph = P.phase(term, D), name = termLabel(term), first = firstTerm(term), lo = P.totalUnits(l, term, D), hi = P.maxUnits(l, term, D), head = (...x) => h('header', h('h3', name), x);
    const away_ = (what) => btn('.link.plan-add.no-print', 'Change', () => openDates({ D, store, preset: { leave: '' } }), { 'data-f': term + '|away', 'aria-label': `Change ${name}, ${what}` });
    if (P.isAway(S(), term)) { const own = P.creditThere(S(), term), u = P.totalUnits(own, term, D), most = RULES.outside - terms().reduce((n, t) => n + (t === term ? 0 : P.totalUnits(P.creditThere(S(), t), t, D)), 0), kept = (S().plan[term] ?? []).filter((e) => e.custom !== P.JOINT), marked = term < D.next && S().sched[term] ? store.picksOf(term).filter((c) => S().bids[term]?.status?.[c] === 'in' && !kept.some((e) => e.crn === c)).map((c) => ({ g: D.offering.get(`${term}-${c}`)?.g, crn: c })).filter((e) => e.g && !kept.some((x) => !x.crn && x.g === e.g)) : [], saved = P.courseCount([...kept, ...marked], D); // marked: on its schedule and confirmed, while this version is away
      const set = (v) => act('', (s) => { if (term < D.next) { const x = (s.sched[term] ??= store.schedOf(term, s)); if (!x.done) x.done = x.away = 1; } /* as finish() in lib/store.js */ for (const p of [s.plan, ...(term < D.next ? s.plans.list.map((x) => x.plan).filter((x) => x && x !== s.plan) : [])]) { const l = (p[term] ?? []).filter((e) => e.custom !== P.JOINT); if (v) l.push({ g: null, custom: P.JOINT, kind: 'outside', u: v }); l.length ? (p[term] = l) : delete p[term]; } }); // a term that is over was spent the same way in every version
      return h('section.plan-term.away' + (seasonOf(term) === 'spring' ? '.spring' : ''), { 'aria-label': name, 'data-open': true, 'data-empty': true }, head(h('span.plan-sum', S().profile.joint ? `At your other school${u ? `, ${P.rangeText(u)}` : ''}` : 'Away')), saved > 0 && h('p.muted.small.plan-low', `${count(saved, 'course')} saved here ${saved === 1 ? 'does' : 'do'} not count.`),
        S().profile.joint && Math.max(most, u) > 0 && h('label.plan-there.no-print', h('span', `Units for your J.D., ${RULES.outside} at most`), h('select.input', { 'data-f': term + '|there', onChange: (ev) => set(+ev.target.value) }, Array.from({ length: Math.max(most, u) + 1 }, (_, n) => h('option', { value: n, selected: n === u }, n ? String(n) : 'None yet')))), asking(term), away_('a term away')); }
    const open_ = asking(term), now = P.isRunning(term, D), shut = ph !== 'taken' && addOver(term), done = shut && termOver(term); // shut: nothing can be added to a term we still plan. done: it is over as well, and our list is behind. Neither is asked to hold more, only to be right. running: the site plans the next term already, and this one is not over
    const want = ph === 'future' ? goal : aim(null, []), need = !first && l.length > 0 && hi < P.LOW, // next semester is held to the rule, as on its schedule
      over = ph !== 'taken' && !first && lo > P.HIGH, low = ph === 'taken' && need;
    const msgs = [...(ph === 'next' ? lostOnes(l) : []), ...warns.map((w) => w.text ?? w).filter((w) => !/\d-unit (minimum|maximum)|first term is normally|No courses entered|already have/.test(w) && !(ph !== 'future' && /second term needs/.test(w)))].filter(Boolean); // each course says so itself when it repeats, and what the second term needs stands first among the requirements
    const ask = either(term); if (ph === 'taken' && (now || open_ || lo !== hi || (ask && l.length)) && !offered.has(term)) { offered.add(term); opened.add(term); } // a choice of units is waiting there
    const adds = shut ? (done ? 'Add what I took' : l.length ? 'Add a class I am taking' : 'Add what I am taking') : 'Add a course', props = (label) => ({ 'data-f': term + '|add', 'aria-label': `${label} ${name}` });
    return h('section.plan-term.' + ph + (seasonOf(term) === 'spring' ? '.spring' : ''), { 'data-term': term, 'data-empty': !l.length, 'data-open': ph !== 'taken' || opened.has(term), 'aria-label': name },
      head(h('span.plan-sum' + (over || (rest && need && !done) ? '.is-over' : need && ph !== 'taken' && !done ? '.is-low' : ''), !l.length && ph !== 'taken' && !first && !shut && `${goal.text.replace(/^a/, 'A').replace(/^\d/, 'Take $&')} units`, l.length > 0 && [P.rangeText(lo, hi), now && ', taking now', need && ph !== 'taken' && !done && ` of ${want.text}`, ph === 'next' && waitText(S(), D, { lo, hi }), over && `, over the maximum of ${P.HIGH}`, ph === 'next' && !first && !done && worksOfTerm(l, term, D, paperOf(S(), term)).replace(/^./, ', $&')])),
      ph === 'taken' && l.length > 0 && btn('.link.plan-peek.no-print', opened.has(term) ? 'Hide courses' : `Show ${count(P.courseCount(l, D), 'course')}`, () => { opened.has(term) ? opened.delete(term) : opened.add(term); render(); }, { 'data-f': term + '|peek', 'aria-expanded': String(opened.has(term)) }),
      l.length > 0 && h('ul.plan-cards', l.map((e, i) => (term >= D.next && P.isTucked(e, l, D) ? null : card(e, i, term, all)))),
      l.length > 0 && ask, open_,
      low && !open_ && h('p.muted.small.plan-low', `Under ${RULES.min} units. Is anything missing?`),
      paper && h('p.muted.small.plan-low', `To register for this term, finish one of your two papers by ${paper}.`),
      ph !== 'taken' && first && !l.length ? h('p.muted.small.plan-low', 'YLS chooses your classes for this term.') : ph === 'next' && !P.isVisit(S(), term) ? [l.length ? h('p.plan-go.no-print', h('a.plan-add', { href: lastOne() && need && !shut ? lacking(want.lo - hi) : '#/next/all', onClick: takeAlong, ...props(adds + (shut ? ' in' : ' to')) }, adds), toSchedule(`See ${schedName()}`, { 'data-f': term + '|see' })) : toSchedule(shut ? adds : `Make your ${NEXT} schedule`, { ...(shut && { href: '#/next/all' }), class: 'btn no-print plan-start' + (step === term ? ' primary' : ''), 'data-f': term + '|add' }), !done && btn('.link.plan-add.no-print', 'Add research or other work', () => openCustom(term), { 'data-f': term + '|own', 'aria-label': `Add research or other work to ${name}` })]
        : ph === 'taken' ? [missing(term).length > 0 && btn('.plan-took-btn.no-print', firstText(term), () => { addFirst(term); }, { 'data-f': term + '|first' }), !(first && l.length && !missing(term).length) && h('p.plan-go.no-print', now && l.length > 0 && held(S(), D).includes(term) && h('a', { href: '#/term/' + term }, 'See schedule'), btn((l.length || open_ ? '.link.plan-add' : '.plan-took-btn' + (step === term ? '.primary' : '')), l.length ? 'Edit' : open_ ? 'Add another class' : now ? 'Add what I am taking' : 'Add what I took', () => openPicker({ term }), props(now ? (l.length ? 'Edit what I am taking in' : 'Add what I am taking in') : l.length ? 'Edit what I took in' : 'Add what I took in')))]
          : P.isVisit(S(), term) ? away_('a term at another law school') : !first && btn('.link.plan-add.no-print', adds, () => openPicker({ term }), props(adds + (shut ? ' in' : ' to'))),
      msgs.length > 0 && h('footer', msgs.map((w) => h('p', icon('warn'), h('span', w)))));
  }

  // ---- "Want to take": courses without a year, by semester, first choice on top. They count toward nothing until they have a term.
  function room(all) {
    const l = list(ROOM), by = P.wantOf(S(), D); if (!l.length && !later().length) return null;
    const only = lastOne(); // one term is left: no semester and no year to choose, and a course goes on that term or nowhere
    const add = !only && btn('.link.plan-add.no-print', 'Add a course', () => openPicker({ term: ROOM }), { 'data-f': ROOM + '|add', 'aria-label': 'Add a course to ' + P.ROOM }), cards = (l_) => h('ol.plan-cards', { role: 'list' }, l_.map(({ e, i }) => (P.isTucked(e, l, D) ? null : card(e, i, ROOM, all))));
    return h('section.plan-room' + (l.length ? '' : '.no-print'), { 'aria-label': P.ROOM, 'data-empty': !l.length }, h('header', h('h2', { tabindex: '-1' }, P.ROOM), !only && h('p', l.length ? 'No year yet, so not counted. First choice on top.' : 'Courses without a year.'), add),
      only ? h('div.plan-want', cards(l.map((e, i) => ({ e, i }))))
        : l.length > 0 && h('div.plan-wants', P.SEASONS.map((k) => h('section.plan-want', { 'data-season': k, 'aria-label': `${P.ROOM}: ${P.SEASON[k]}`, 'data-empty': !by[k].length }, h('h3', P.anyOf(k).replace('a', 'A')), by[k].length ? cards(by[k]) : h('p.plan-nil', 'Nothing here yet')))));
  }

  // ---- dragging: between terms, and in, on and out of the list (components/plandrag.js)
  const clear = () => { page.querySelectorAll('.over,.drop-before,.drop-after').forEach((x) => x.classList.remove('over', 'drop-before', 'drop-after')); };
  const still = (where, fn) => () => { // the page may grow or shrink above the place of the drop; that place stays where it is on screen
    const y = page.querySelector(where)?.getBoundingClientRect().top; page.style.minHeight = page.offsetHeight + 'px'; dropping = true; try { fn(); } finally { dropping = false; } const now = page.querySelector(where)?.getBoundingClientRect().top; if (y != null && now != null && Math.abs(now - y) > 1) scrollBy({ top: now - y, behavior: 'instant' }); };
  const bar = (x) => { // on a phone the terms are off screen: while a course is held, they wait at the top edge
    if (!matchMedia('(max-width:760px)').matches) return null; const to = [...targets(x.term, x.e), ...(x.term === ROOM ? [] : [ROOM])];
    const say = new Map(to.map((t) => [t, t !== ROOM && (against(x.term, x.i, t) ?? tooFull(x.term, x.i, t))])), by = new Map(); for (const [t, c] of say) if (c) by.set(c.short, [...(by.get(c.short) ?? []), t]);
    const why = [...by].map(([short, l]) => (by.size > 1 || l.includes(D.next) ? `${andList(l.map(termLabel))}: ` : '') + short); // each reason once, with its terms
    const el = h('div.plan-bar', { 'aria-hidden': 'true' }, to.map((t) => h('span', { 'data-to': t }, t === ROOM ? P.ROOM : placeName(t).split(' ').map((x) => h('b', x)), say.get(t) && icon('warn'))), why.length > 0 && h('p', icon('warn'), why.join('. '))); page.append(el); return el;
  };
  const sayWhy = (x) => { // before the drop, each place where the course or its professor does not fit says why
    const hints = [], put = (el, c) => { if (!el || !c) return; const k = flagged(c); k.classList.add('plan-hint'); k.setAttribute('aria-hidden', 'true'); el.append(k); hints.push(k); };
    for (const t of targets(x.term, x.e)) put(page.querySelector(`[data-term="${t}"]`), against(x.term, x.i, t) ?? tooFull(x.term, x.i, t));
    for (const el of page.querySelectorAll('.plan-want')) if (x.term !== ROOM || el.dataset.season !== x.e.season) put(el, clash(x.e, ROOM, el.dataset.season));
    return () => hints.forEach((k) => k.remove());
  };
  const undrag = dragOn(page, { clear, bar, mark: sayWhy, pick: (el) => { const [term, i] = el.dataset.f.split('|'), e = list(term)[+i]; return e && !(term === D.next && firstTerm(term)) ? { term, i: +i, e } : null; },
    aim: (x, el, y) => {
      const own = x.term === ROOM, season = own ? x.e.season : null, cell = el?.closest('.plan-bar');
      if (cell) { const c = el.closest('[data-to]'), t = c?.dataset.to; return c ? { show: () => c.classList.add('over'), drop: still(own ? '.plan-room' : `[data-term="${x.term}"]`, () => moveTo(x.term, x.i, t)) } : null; }
      const col = el?.closest('.plan-term'), box = el?.closest('.plan-want');
      if (col) { const t = col.dataset.term; return targets(x.term, x.e).includes(t) ? { el: col, show: () => col.classList.add('over'), drop: still(`[data-term="${t}"]`, () => moveTo(x.term, x.i, t)) } : null; }
      if (!box) { const all = el?.closest('.plan-room'); return all && !own && !all.querySelector('.plan-want') ? { show: () => all.classList.add('over'), drop: still('.plan-room', () => moveTo(x.term, x.i, ROOM)) } : null; } // nothing on it yet
      const to = box.dataset.season; if (!to) return own ? null : { el: box, show: () => box.classList.add('over'), drop: still('.plan-room', () => moveTo(x.term, x.i, ROOM)) }; // the last semester has one group
      const li = [...box.querySelectorAll('.plan-cards>li')], n = li.findIndex((k) => { const r = k.getBoundingClientRect(); return y < r.top + r.height / 2; }), at = n < 0 ? li.length : n, was = own && to === season ? placeIn(x.i)[0] : -1;
      if (was >= 0 && (at === was || at === was + 1)) return null;
      return { el: box, show: () => { box.classList.add('over'); at < li.length ? li[at].classList.add('drop-before') : li.at(-1)?.classList.add('drop-after'); }, drop: still(`.plan-want[data-season=${to}]`, () => {
        if (!own) return moveTo(x.term, x.i, ROOM, at, to); const r = rank(x.i, was >= 0 && at > was ? at - 1 : at, to); if (!r) return;
        focusKey(`${ROOM}|${r.i}`, true); was >= 0 ? told(`Moved ${nameFor(ROOM, x.e)}.`, r.undo) : told(`Moved ${P.titleOf(x.e, D)} to ${P.anyOf(to)}.`, r.undo, clash(x.e, ROOM, to), (b) => { const y = rank(x.i, null, b); if (y) told(`Moved ${P.titleOf(x.e, D)} to ${P.anyOf(b)}.`, y.undo); }); }) };
    } });

  // ---- versions of the plan, for a "what if". Nothing about them shows until there are two.
  const versions = () => store.plansOf().list, nowName = () => { const p = store.plansOf(); return p.list[p.active].name; };
  function another() { const was = nowName(), undo = V.addPlan(); page.querySelector('h1').focus(); toast(`Started ${nowName()}, a copy. ${was} stays as it is.`, { label: 'Undo', onClick: undo }); }
  function rename() {
    const was = nowName(); let inp;
    dialog('Rename this plan', (close) => h('form.stack', { onSubmit: (e) => { e.preventDefault(); const i = versions().findIndex((x) => x.name === was), undo = V.renamePlan(i, inp.value); close(); /* another tab may have changed the list */ if (i >= 0 && versions()[i].name !== was) toast(`${was} is now ${versions()[i].name}.`, { label: 'Undo', onClick: undo }); } },
      h('label', { for: 'plan-name' }, 'Name'), inp = h('input.input', { id: 'plan-name', maxlength: 40, autocomplete: 'off', value: was }), h('div.row', h('button.btn.primary', { type: 'submit' }, 'Save name')))); inp.select();
  }
  function remove() { const was = nowName(), undo = V.removePlan(store.plansOf().active); page.querySelector('h1').focus(); toast(`${was} deleted.`, { label: 'Undo', onClick: undo }); }
  const switcher = () => { const p = store.plansOf(); return p.list.length > 1 && h('div.plan-versions.no-print', h('div.next-tabs', { role: 'group', 'aria-label': 'My plans' }, p.list.map((x, i) => h('button', { type: 'button', 'aria-pressed': String(i === p.active), 'data-f': 'top|v' + i, title: x.name, onClick: () => { if (i === p.active) return; clearToast(); V.setActivePlan(i); announce(`Showing ${x.name}.`); } }, x.name))), btn('', 'Compare', async () => (await import('../components/compareplans.js')).openComparePlans({ D, onUse(i) { clearToast(); V.setActivePlan(i); announce(`Showing ${nowName()}.`); } }), { 'data-f': 'top|compare' })); };
  const print_ = ['Print', () => print()], share = async () => (await import('../components/share.js')).openShare({ D, store: live, kind: 'plan' });
  const more = menu('More', () => { const many = versions().length > 1, phone = matchMedia('(max-width:760px)').matches;
    return [later().length > 0 && versions().length < store.MAX_PLANS && ['Try another version', another], phone && ['Share plan', share], print_, many && ['Rename', rename], many && [`Delete ${nowName()}`, remove, 'next-clear']].filter(Boolean); });

  // The last change can be taken back here for as long as the site stays open (lib/planundo.js). Its place is always kept, so that nothing moves when it shows.
  const undoer = btn('.plan-undo', 'Undo', () => { undoLast(); if (!undoable()) page.querySelector('h1').focus({ preventScroll: true }); }, { 'data-f': 'top|undo' });
  const offerUndo = () => { const what = undoable(); undoer.classList.toggle('is-off', !what); undoer.title = what; undoer.setAttribute('aria-label', what ? `Undo: ${what}` : 'Undo'); }; offerUndo(); addEventListener('undo-noted', offerUndo);
  function render() {
    if (!dropping) { page.style.minHeight = page.offsetHeight + 'px'; requestAnimationFrame(() => requestAnimationFrame(() => { if (!dropping) page.style.minHeight = ''; })); } // while it is drawn again the page keeps its height, or the browser would scroll up by itself
    const st = S(), phone = matchMedia('(max-width:760px)').matches; if (!st.profile.start) { reqs = null; return setup(); }
    const ts = terms(), had = page.contains(document.activeElement), key = document.activeElement?.dataset?.f, all = whole(), years = P.yearsOf(ts, P.isTransfer(st));
    let rows = new Map(), word = null, goal, more_ = () => ({}); try { const a = audit(st, D); word = a.blank.length ? null : a.headline; rows = new Map(a.terms.map((t) => [t.code, t.warnings])); const wd = a.items.find((i) => i.id === 'writingdeadline'), u = a.items[0], lack = a.terms.reduce((n, t) => n + (t.away || t.code < D.next || addOver(t.code) || firstTerm(t.code) ? 0 : Math.max(0, P.LOW - t.hi)), 0); goal = aim(a.blank.length ? null : u, coming(st, D, a.terms)); more_ = (t) => ({ goal, paper: wd?.status !== 'done' && wd?.pen === t && t >= D.next && !wd.passed && wd.due, rest: u.need - u.have - u.planned <= lack }); } catch (e) { console.error(e); }
    reqs ? reqs.refresh() : (reqs = reqsPanel({ D, store, onOpen: openNeed }));
    const gone = ts.filter((t) => t < D.next && !P.isAway(st, t)), bare = gone.filter((t) => !list(t).length && !asks(t).length), ended = gone.filter((t) => P.isOver(t, D)), step = bare[0] ?? (nextOpen() && !list(D.next).length ? D.next : null); // what to do first: say what was taken, then choose next semester
    if (bare.length || ended.some((t) => asks(t).length || either(t) || missing(t).length || P.totalUnits(list(t), t, D) !== P.maxUnits(list(t), t, D))) past ??= true; const fold = phone && ended.length > 1 && !past;
    const lost = Object.entries(st.plan).flatMap(([t, l]) => (ts.includes(t) ? [] : l.filter((e) => !P.isTucked(e, l, D)).map((e) => `${P.halfWith(e, l, D) ? P.clinicName(P.titleOf(e, D)) : P.titleOf(e, D)} (${termLabel(t)})`))); // a clinic with its fieldwork is one
    const head = pageHead(h('p.muted', `${termLabel(ts[0])} to ${termLabel(ts.at(-1))} `, btn('.link.no-print', later().length ? 'Change my year or a term away' : 'Change my year', () => openDates({ D, store }), { 'data-f': 'top|dates' })),
      h('div.plan-actions.no-print', undoer, !phone && btn('', 'Share plan', share, { 'data-f': 'top|share' }), more.el)); if (versions().length > 1) head.querySelector('h1').dataset.name = nowName(); // on paper
    mountIn(page, head, switcher(),
    lost.length > 0 && h('p.plan-lost', `${lost.length < 4 ? andList(lost) + (lost.length > 1 ? ' are' : ' is') : count(lost.length, 'course') + ' are'} saved in terms outside your dates. `, btn('.link', 'Change my dates', () => openDates({ D, store }), { 'data-f': 'top|lost' })),
    word && h('p.plan-word', { 'data-tone': word.tone }, word.tone !== 'ok' && icon('warn'), h('div', word.lead ?? word.text, word.more && h('details', { open: wordOpen, onToggle: (e) => { wordOpen = e.currentTarget.open; } }, h('summary', { 'data-f': 'top|word' }, 'More about this'), word.more))),
    h('div.plan-main', reqs.el, h('div.plan-terms', h('div.plan-board', { style: { '--n': String(Math.min(4, years.length)) } }, fold && h('button.btn.link.plan-past.no-print', { type: 'button', 'data-f': 'top|past', onClick: () => { past = true; render(); page.querySelector('.plan-board h2').focus(); } }, `Show ${count(ended.length, 'finished term')}`, icon('down')), years.map((y) => h('section.plan-year' + (fold && y.terms.every((t) => P.isOver(t, D)) ? '.is-folded' : ''), h('h2', { tabindex: '-1' }, y.label), y.terms.map((t) => { const x = column(t, all, rows.get(t) ?? [], step, more_(t)); if (fold && P.isOver(t, D)) x.classList.add('is-folded'); return x; })))), room(all), sizesNote(D) && h('p.muted.small', sizesNote(D)), h('p.plan-kept.no-print', keptLine())), reqsSheet(st, D)));
    if (had && !document.querySelector('dialog[open]')) (named(key) ?? page.querySelector('h1')).focus({ preventScroll: true }); // what was pressed may be gone, such as Delete this plan
  }
  const named = (k) => k && [...page.querySelectorAll('[data-f]')].find((e) => e.dataset.f === k);
  function tidy() { // bring next semester and its schedule together; true when something changed (which draws the page)
    const s = S(), before = JSON.stringify([s.plan[D.next], s.sched[D.next]]), copy = structuredClone({ plan: { [D.next]: s.plan[D.next] }, sched: s.sched, profile: s.profile }); if (!copy.plan[D.next]) delete copy.plan[D.next];
    N.settle(copy, D); if (JSON.stringify([copy.plan[D.next], copy.sched[D.next]]) === before) return false;
    tidily((x) => N.settle(x, D)); return true;
  }
  { const { start } = S().profile, boards = (s) => [s.plan, ...s.plans.list.map((x) => x.plan)].filter((p) => P.wrongFirst(start, p?.[start])); // fills in the first term, and puts right what an older version filled in
    if (start && !P.isTransfer(S()) && ((start !== D.next && !S().plan[start] && P.requiredOf(start).length) || boards(S()).length)) tidily((s) => { if (P.requiredOf(start).length) s.plan[start] ??= P.prefill(D, start, s.plan); for (const p of boards(s)) p[start] = P.prefill(D, start, p); }); }
  if (!sizesLoaded()) loadSizes().then((ok) => { if (ok && page.isConnected && page.querySelector('[data-drag]')) render(); }).catch(() => {});
  loadDesc(D.next).then(() => page.isConnected && render(), () => {}); // how one gets into a clinic is in its description
  tidy(); render(); askLost(); const off = store.subscribe((_, what) => { if (what === 'other tab' || !tidy()) render(); }); // a tab that only hears of a change saves nothing: an Undo over there must find what it left
  const unkeep = keepUndo(D), came = cameFor(); if (came) setTimeout(() => { const i = list(ROOM).findIndex((e) => e.g === came), x = named(`${ROOM}|${i}`) ?? page.querySelector('.plan-room h2'); if (!x) return; x.scrollIntoView({ block: 'center' }); x.focus({ preventScroll: true }); }, 80); // from a message that names the list
  if (cameBack()) setTimeout(() => { if (page.isConnected) { const x = named(D.next + '|add'); x?.focus({ preventScroll: true }); x?.closest('.plan-term').scrollIntoView({ block: 'nearest' }); } }, 80); // from the schedule, back to the term one left
  return { unmount() { off(); removeEventListener('undo-noted', offerUndo); unkeep(); more.off(); undrag(); closeDlg?.(); }, refresh: render };
}
