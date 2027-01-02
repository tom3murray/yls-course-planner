// Read-only view of a classmate's schedule or plan, from a link: #/s/<payload>
import { h, icon, linkIn, mountIn, toast, dialog } from '../lib/dom.js';
import { sayAll, andList, brief, date, stop, surnames, termLabel, timeRange, twoNames, DAYS_LONG } from '../lib/format.js';
import * as P from '../lib/planops.js';
import { worksOfTerm } from '../lib/usual.js';
import { loadSizes, sizesLoaded, sizesNote } from '../lib/sizes.js';
import { cardLine } from '../components/addplan.js';
import { audit } from '../lib/requirements.js';
import { countsAs, shownNotes } from '../lib/plannotes.js';
import { reqsSheet } from '../components/reqssheet.js';
import { loadDesc } from '../lib/data.js';
import { edit, entriesOf, settle } from '../lib/nextterm.js';
import { otherHalf, wholeOf } from '../lib/filters.js';
import { decodeShare, inReach } from '../lib/share.js';
import { nameAll } from '../lib/lacks.js';
import { tidily } from '../lib/copied.js';
import { keepFriend } from '../lib/friend.js';
import { AGAIN, blank, renamed } from '../lib/store.js';
import { addPlan } from '../lib/plans.js';
import { schoolYear, yearText } from '../components/history.js';
import { lineOf, reqsPanel, reqsView, courseList, nameOf } from '../components/reqs.js';
import { aim, coming, creditFail } from '../lib/rules.js';
import { totals, clashPairs, examDays, unitLine, withUnits } from '../lib/schedule.js';
import { week, tones, nicks } from '../components/week.js';
import { workLine } from '../lib/exams.js';
import { termOver, wasOver } from '../lib/dates.js';
import { stageLine, SEATS } from '../lib/bids.js';
import { PLAN_ONLY } from '../lib/waiting.js';
import { openOffering, classTable, asLines, byExam, examPeriod, withCatches, nameOf as classOf, paintAdd, swapFor, toggle, wholeToggle } from '../components/offer.js';
import { miniWeek } from '../components/suggest.js';
import { noteUndo } from '../lib/planundo.js';

// Weekday gaps of an hour or more, 8:30 AM to 6:30 PM, when neither list has class.
function freeTime(list) {
  return [1, 2, 3, 4, 5].map((d) => {
    const busy = list.flatMap((o) => o.m.filter((m) => m[0] === d)).sort((a, b) => a[1] - b[1]);
    const gaps = []; let at = 510;
    for (const [, a, b] of busy) { if (a - at >= 60) gaps.push([at, Math.min(a, 1110)]); at = Math.max(at, b); }
    if (1110 - at >= 60) gaps.push([at, 1110]);
    return [d, gaps.filter(([a, b]) => b - a >= 60)];
  });
}
// Someone who has never used the site: say what this is before anything else.
const isNew = (store) => { const s = store.get(); return !s.profile.start && !Object.values(s.plan).some((l) => l.length) && !Object.values(s.sched).some((x) => x.list.some((l) => l.picks.length)); };
const SITE = 'YLS Course Planner is a free, unofficial site, run by students, for planning Yale Law School classes.';
const whose = (n) => `${n}’s`;
const copyWords = (by) => h('span', ` A copy of these classes is yours to change, and ${by ? whose(by) : 'the one you were sent'} stays as it is.`); // gone once it is copied
const YOURS = 'Is this yours, from another device? To bring everything, press Share there and choose “My other device”.';
const asOf = (data) => data.on && `As shared on ${date(data.on, { month: 'long', day: 'numeric', year: 'numeric' })}.`; // a link made before January 2027 does not say when
const printBtn = () => h('button.btn.shared-print', { type: 'button', onClick: () => print() }, 'Print');
/** On top of every page that shows a link: its maker chose the names on it, so nothing there speaks for the school or for us. */
const madeBy = () => h('p.shared-made', { role: 'note' }, 'Someone made this link. Its names and text are theirs, not Yale’s or this site’s.');
const unitText = (t) => (t.lo === t.hi ? String(t.lo) : `${t.lo} to ${t.hi}`);

export async function mount(el, { D, store, params }) {
  let data = await decodeShare(params[0]);
  if (data?.kind === 'newer') return void mountIn(el, h('div.page.shared', h('h1', 'This link is from a newer version of this site'), h('p', 'This page is still the older one. Reload it to open the link.'), h('button.btn.primary', { type: 'button', onClick: () => location.reload() }, 'Reload')));
  if (!data || data.kind === 'backup') {
    mountIn(el, h('div.page.shared', h('h1', 'This link could not be opened'), h('p', 'It may have been cut off when it was copied. Ask your classmate to send it again, or plan your own schedule.'), h('a.btn.primary', { href: '#/' }, 'Open my schedule')));
    return;
  }
  for (const t in data.plan) if (!inReach(t, D.next)) delete data.plan[t]; if (data.grad && !inReach(data.grad, D.next)) data.grad = null;
  await nameAll(D, [...Object.values(data.plan ?? {}).flat(), ...(data.room ?? [])].map((e) => !e.custom && e.g).concat(Object.values(data.ids ?? {})), data.kind === 'schedule' ? [data.term] : Object.keys(data.plan)); // with the classes of the terms that the course list no longer goes back to
  for (const t in data.plan) if (t >= D.next) data.plan[t] = data.plan[t].map(({ ask, ...e }) => e); // this page has an older course list, on which that term is still ahead
  if (data.plan) { const to = (g) => D.group.get(g)?.id, now = (n) => D.named.get(n); for (const t in data.plan) data.plan[t] = renamed(data.plan[t], to, now); if (data.room) data.room = renamed(data.room, to, now); }
  return data.kind === 'schedule' ? schedule(el, { D, store, data, link: params[0], mark: params[1] === 'preview' }) : plan(el, { D, store, data, mark: params[1] === 'preview' });
}

// "See what they see" opens one's own link with /preview at its end: the page as someone new to the site sees it. Its buttons are there to be looked at, so they do nothing. The mark says nothing to anyone else.
const stranger = (store) => { const s = { ...blank(), notes: store.get().notes }; return { ...store, get: () => s, picksOf: (t, i) => store.picksOf(t, i, s), schedOf: (t) => store.schedOf(t, s), schedLabel: (t, i) => store.schedLabel(t, i, s) }; };
const previewLine = (what, href) => h('p.shared-preview.no-print', { role: 'note' }, h('strong', 'Preview. '), `This is what someone new to the site sees. ${what} `, h('a', { href }, href === '#/' ? 'Back to my schedule' : 'Back to my plan'));
const lookOnly = (root) => root.querySelectorAll('.shared-add,.shared-copy').forEach((b) => { b.disabled = true; });

/** The classes of a schedule link: those that this catalog has, and the others by name where the link says it. A number that now belongs to another course is not the class that was sent. */
export function classesOf({ term, crns, ids = {} }, D) {
  const at = (c) => { const o = D.offering.get(`${term}-${c}`); return o && (!ids[c] || P.canonical(ids[c], D) === o.g) ? o : null; }, lost = crns.filter((c) => !at(c));
  return { list: crns.map(at).filter(Boolean), lost, names: lost.filter((c) => ids[c]).map((c) => P.titleOf({ g: ids[c] }, D)) };
}
/** What the sender chose for a class (units, the paper), under the number that it has now. */
export const chosenNow = (data, D) => { const now = (c) => D.offering.get(`${data.term}-${c}`)?.crn ?? c; return { ...data, ...(data.paper && { paper: data.paper.map(now) }), ...(data.units && { units: Object.fromEntries(Object.entries(data.units).map(([c, u]) => [now(c), u])) }) }; };
function schedule(el, { D, store: own_, data, link, mark }) {
  const { term, crns } = data, L = termLabel(term), over = term < D.next || termOver(term), ended = termOver(term); // over: the term is no longer planned. Its record is what the student took, so nothing is copied into it
  const { list, lost, names } = classesOf(data, D);
  data = chosenNow(data, D);
  const key = (c) => [...c].sort().join(), this_ = key(list.map((o) => o.crn)), preview = mark && own_.schedOf(term).list.some((x) => key(x.picks) === this_), store = preview ? stranger(own_) : own_;
  const gone = lost.length, still = names.length === gone ? `${andList(names)} ${gone === 1 ? 'is' : 'are'} no longer in the catalog.` : `${gone} ${gone === 1 ? 'class in this link is' : 'classes in this link are'} no longer in the catalog.`;
  if (!list.length) { // the whole semester may have left the site, or this page may be older than the link
    const listed = D.term.has(term), ahead = !listed && !over; mountIn(el, h('div.page.shared', madeBy(), h('h1', listed ? 'These classes are not in the catalog' : `${data.by ? whose(data.by) : 'Shared'} ${L} schedule`), data.on && h('p', asOf(data)),
      h('p', ahead ? `This page does not have the classes of ${L} yet. Reload it to see whether they are out.` : listed ? `The link lists classes for ${L} that the planner does not have. They may have been cancelled.` : `${L} is over.${names.length ? '' : ` The link has ${gone} ${gone === 1 ? 'class' : 'classes'}, without their names.`}`),
      names.length > 0 && h('ul', names.map((x) => h('li', x))), h('div.row', ahead && h('button.btn.primary', { type: 'button', onClick: () => location.reload() }, 'Reload'), h('a.btn', { href: '#/' }, 'Open my schedule')))); return; }
  const chosen = Object.entries(data.units ?? {}).map(([crn, u]) => ({ crn, u })), t = totals(withUnits(list, chosen)), [total, aside] = unitLine(t), rows = asLines(byExam(list), D), when = [list.length > 0 && workLine(list, true, data.paper), examPeriod(list, data.paper), ...examDays(list, data.paper).filter((x) => !/same time/.test(x))].filter(Boolean).join('. '), wide = matchMedia('(min-width:1000px)');
  // What is wrong with it, in the words of the owner's own page: two classes that clash in class, in the exam or in both.
  const clashes = clashPairs(list, (o) => brief(o.title), data.paper).map((x) => x.text);
  const wk = week({ offerings: list, onPick: (o) => openOffering(o, { D, store: own_, look: preview }) });
  const fit = () => wk.set({ fill: wide.matches ? innerHeight - wk.el.getBoundingClientRect().top - scrollY - 150 : 0 });
  // Each class has the button that it has in Courses, and says before the press what speaks against it. Nobody has to take all of them.
  const table = h('div'), ctx = { D, store }, open = term === D.next && !over, before = new Set(store.picksOf(term)); let says = null, taken = false; // says: lib/catches.js. taken: a class was added here during this visit. before: what the reader had on coming here. It is theirs, and this page never takes it away
  const adder = (o, li) => {
    const f = otherHalf(o, D), name = f ? wholeOf(o, D).title : classOf(o, D), note = h('p.shared-note'), yours = h('span.shared-yours', 'Yours too'), btn = h('button.btn.shared-add', { type: 'button', 'data-f': 'add' + o.crn, onClick: () => { taken = true; f && !swapFor(o, ctx) ? wholeToggle(o, ctx, true) : toggle(o, ctx); } });
    li.append(h('div.shared-adds', yours, btn)); li.querySelector('.classes-name').append(note);
    return () => { const has = (x) => store.picksOf(term).includes(x.crn), half = f && has(o) !== has(f), own = has(o) && !half && before.has(o.crn); yours.hidden = !own; btn.hidden = own; paintAdd(btn, half && has(o) ? f : o, store, name, false, swapFor(o, ctx)); const l = (says?.notesOf(o, ctx) ?? []).filter((x) => !x.full && !['pair', 'noexp'].includes(x.k)); note.textContent = sayAll(l.map((x) => x.text)); note.classList.toggle('is-clash', l.some((x) => x.k === 'clash')); };
  };
  let paints = []; const paint = () => paints.forEach((f) => f());
  const drawTable = () => { const at = table.contains(document.activeElement) && document.activeElement.dataset.f; mountIn(table, classTable(byExam(list), { D, store, tones: tones(list), chosen, paper: data.paper, look: preview, label: 'Classes', step: (o) => data.paper?.includes(o.crn) && h('span.is-advice', 'Takes the paper, not the exam') })); const li = table.querySelectorAll('li'); paints = open && !twin ? rows.map((o, i) => adder(o, li[i])) : []; paint(); if (preview) lookOnly(table); if (at) table.querySelector(`[data-f="${at}"]`)?.focus({ preventScroll: true }); };
  const head = h('div.next-acts'), bare = !store.schedOf(term).list.some((x) => x.picks.length);
  const lines = (l) => asLines(l, D).map((o) => (l.some((y) => y !== o && otherHalf(o, D) === y) ? wholeOf(o, D) : o)); // a clinic with its fieldwork is one class
  const same = () => { const mark = store.get().bids[term]?.status ?? {}, all = key(list.map((o) => o.crn).filter((c) => mark[c] !== 'out')); return store.schedOf(term).list.findIndex((x) => x.picks.length && key(x.picks) === all); };
  const twin = same() >= 0; // the reader has just these classes: their own link, or a copy of it
  function drawActs() { // once it is among the student's own schedules, the way there takes the place of the copy
    const own = store.schedOf(term).list.some((x) => x.picks.length), vs = rival() >= 0 && h('button.btn', { type: 'button', onClick: compare }, 'Compare'), at = same(), had = head.contains(document.activeElement), some = taken && list.some((o) => store.picksOf(term).includes(o.crn));
    mountIn(head, over ? h('a.btn', { href: '#/' }, 'Open my schedule') : at >= 0 || some ? [vs, h('a.btn.primary', { href: '#/', onClick: () => { if (at >= 0 && store.schedOf(term).active !== at) store.update('schedule', (s) => { if (s.sched[term]) s.sched[term].active = at; }); } }, 'Open my schedule')]
      : [printBtn(), vs, h('button.btn.shared-copy', { type: 'button', onClick: choose }, own && store.schedOf(term).list.some((x) => !x.picks.length) ? 'Copy as a new schedule' : 'Copy all to my schedule')]);
    if (preview) lookOnly(head); if (had) (head.querySelector('.primary') ?? head.lastChild).focus();
  }
  // The student's schedule to compare with: the one in use, or another one when that is empty or is this very schedule.
  const rival = () => { const x = store.schedOf(term); return [x.active, 0, 1, 2].find((i) => x.list[i]?.picks.some((c) => D.offering.has(term + '-' + c)) && key(x.list[i].picks) !== this_) ?? -1; };
  function compare() {
    const vs = rival(), all = store.picksOf(term, vs).map((c) => D.offering.get(term + '-' + c)).filter(Boolean), mine = lines(all), theirs = lines(list), entries = store.get().plan[term], who = data.by ? whose(data.by) : 'Theirs';
    const has = (l) => new Set(l.map((o) => o.g)), a = has(mine), b = has(theirs), both = mine.filter((o, i) => b.has(o.g) && mine.findIndex((y) => y.g === o.g) === i), apart = (o) => !both.length || !mine.some((y) => y.g === o.g && theirs.some((z) => z.crn === y.crn));
    const first = (l, other) => [...l].sort((p, q) => other.has(q.g) - other.has(p.g) || p.title.localeCompare(q.title)); // what both have comes first, in one order, so it has one color in both weeks
    const sections = (o) => o.prof.length && ![...mine, ...theirs].some((y) => y.g === o.g && y.crn !== o.crn && surnames(y.prof) === surnames(o.prof)), called = nicks([...mine, ...theirs]), side = (title, l, other, t) => { l = first(l, other); const color = tones(l);
      return h('section', h('h3', title), h('p.small.muted', `${unitText(t)} ${t.hi === 1 ? 'unit' : 'units'}`), miniWeek(l, { times: true }), h('ul', l.map((o) => h('li', h('i.classes-dot.week-t' + color.get(o.g)), h('span', other.has(o.g) ? h('strong', called.get(o)) : called.get(o), other.has(o.g) && ' ', other.has(o.g) && h('span.shared-both', !apart(o) ? 'Both' : sections(o) ? `Both, ${surnames(o.prof)}’s section` : 'Both, other section')))))); };
    dialog('Compare with my schedule', h('div.stack.shared-cmp',
      h('p.shared-same', both.length ? ['You share ', h('strong', andList(both.map((o) => o.title))), '.'] : 'You have no class in common.'),
      h('div.shared-two', side(who, theirs, a, t), side(store.schedLabel(term, vs).replace(/^my schedule$/, 'Mine'), mine, b, totals(withUnits(all, entries), entries))),
      h('h3', 'When you are both free'),
      h('dl.shared-free', freeTime([...list, ...all]).flatMap(([d, gaps]) => [h('dt', DAYS_LONG[d]), h('dd', gaps.length ? gaps.map(([a, b]) => timeRange(a, b)).join(', ') : 'No shared time')])),
      h('p.muted.small', 'Between 8:30 AM and 6:30 PM, an hour or more.')), { wide: true });
  }
  function copy(i) {
    const was = store.schedOf(term).list[i].picks.length === 0; // nothing of theirs gave way
    const undo = store.update('schedule', (s) => { const x = (s.sched[term] ??= store.schedOf(term, s)), old = x.list[i].picks; put(s, x.list[i], term, list.map((o) => o.crn)); store.offSeat(s, term, old); if (data.paper) x.list[i].paper = [...data.paper]; x.active = i; if (chosen.length) edit(s, term, D, (l) => { for (const e of l) { const c = e.u == null && chosen.find((y) => y.crn === e.crn); if (c) e.u = c.u; } }); });
    const kept = store.schedOf(term).list.some((x, k) => k !== i && x.picks.length);
    toast(kept ? `Copied to ${store.schedLabel(term, i)}.${was ? ' It is now open. Your own has not changed.' : ''}` : 'Copied to your schedule.', { label: 'Undo', onClick: undo });
  }
  function choose() { // an empty schedule is used without asking
    const l = store.schedOf(term).list, i = l.findIndex((x) => !x.picks.length); if (i >= 0) return copy(i);
    dialog('Which schedule should it replace?', (close) => h('div.stack', h('p', 'All your schedules have classes. The one you choose is replaced, and you can undo that.'), l.map((x, k) => h('button.btn', { type: 'button', onClick: () => { close(); copy(k); } }, `${store.schedLabel(term, k)}, ${((n) => `${n} ${n === 1 ? 'class' : 'classes'}`)(totals(x.picks.map((c) => D.offering.get(term + '-' + c)).filter(Boolean)).count)}`))));
  }
  mountIn(el, h('div.page.shared.next', { 'data-term': term },
    preview && previewLine('These are your own classes, so its buttons are off.', '#/'), madeBy(),
    h('header.next-head', h('div.next-title', h('h1', `${data.by ? whose(data.by) : 'Shared'} ${L} schedule`), h('p.next-sum', h('strong', total), aside.replace(/\. Choose units.*/, ''), data.on && ['. ', asOf(data)]), !over && h('p.shared-seats', PLAN_ONLY, open && !twin && h('span.no-print', ' ', linkIn(stageLine(term).replace(/ Bidding is over\.$/, ''), 'YLS:Courses', SEATS)))),
      head),
    isNew(store) && h('p.shared-what.no-print', SITE),
    twin && !over && h('p.shared-what.no-print', 'These are the classes of your own schedule.'),
    over && h('p.muted', { style: { marginBottom: '16px' } }, `${L} ${ended ? 'is over' : 'classes are under way'}, so this schedule can be read but not copied.`),
    (gone > 0 || clashes.length > 0) && h('ul.next-issues', gone > 0 && h('li', icon('warn'), h('p', still)), clashes.map((c) => h('li', icon('warn'), h('p', c)))),
    wk.el, h('section.next-mine', h('header', h('h2', 'Classes'), when && h('p.muted.small', when)), table), isNew(store) && h('p.muted.no-print', YOURS)));
  if (term === D.next && same() < 0 && !preview) keepFriend({ term, by: data.by, link });
  drawTable(); withCatches().then((m) => { says = m; drawTable(); }, () => {}); drawActs(); const off = preview ? () => {} : store.subscribe(() => { drawActs(); paint(); });
  fit(); addEventListener('resize', fit); addEventListener('sizes-changed', drawTable); document.fonts?.ready.then(() => el.isConnected && fit());
  return { unmount() { off(); removeEventListener('resize', fit); removeEventListener('sizes-changed', drawTable); } };
}

/** Their classes on a schedule of the student's own. One that the student did not get is not chosen again by this: it waits there too. */
const put = (s, slot, t, crns) => { const out = (c) => s.bids[t]?.status?.[c] === 'out', l = [...new Set([...(slot.out ?? []), ...crns.filter(out)])]; slot.picks = crns.filter((c) => !out(c)); if (l.length) slot.out = l; };

/** Had the site moved on from this term when the link was made? Then it says what its owner took. Otherwise it was only a plan, and counts for nothing now. */
const knew = (data, t) => (t === data.start && !data.profile?.transfer) || (data.next ? t < data.next : wasOver(t, data.on ?? '2026-12-31'));
/** A student with the plan of a link, for the same checklist and counts that its owner sees. {theirs, room} */
export function readPlan(data, D) {
  const next = D.next, theirs = Object.assign(blank(), { unsaid: true }); Object.assign(theirs.profile, { start: data.start, grad: data.grad }, data.profile); theirs.plan = Object.fromEntries(Object.entries(data.plan).map(([t, l]) => [t, t < next && !knew(data, t) ? l.map((e) => ({ ...e, ask: 1 })) : l])); for (const t of Object.keys(data.plan)) if (t < next) theirs.sched[t] = { active: 0, done: 1, list: [{ name: 'A', picks: [] }] }; { const l = (data.plan[next] ?? []).map((e) => P.offeringOf(e, next, D)?.crn).filter(Boolean); if (l.length) theirs.sched[next] = { active: 0, list: [{ name: 'A', picks: l }] }; } // their classes of next semester, so that a clash is said here too
  const room = (data.room ?? []).filter((e) => !e.g || D.group.has(e.g)).map((e) => ({ ...e, season: e.season ?? (e.g ? P.seasonFor(e.g, D) : 'either') })); // a link from before the groups names no semester
  for (const e of room) if (e.g) theirs.interest[e.g] = 'want'; Object.assign(theirs.prefs, { room, season: Object.fromEntries(room.filter((e) => e.g).map((e) => [e.g, e.season])) }); // the checklist says what is on the list, as the owner's does
  return { theirs, room };
}
function plan(el, { D, store: own_, data, mark }) {
  const terms = Object.keys(data.plan).sort(), next = D.next, open = terms.filter((t) => t >= next && !termOver(t) && data.plan[t].some((e) => e.custom !== P.JOINT && e.kind !== 'visit')); // their finished terms are their record, never the student's
  const { theirs, room } = readPlan(data, D);
  const see = (id) => { const i = lineOf(reqsView(theirs, D), id); dialog(nameOf(i), h('div.stack', h('p', id === 'graded' ? creditFail(i).long : i.text), courseList(i)), { wide: i.courses?.length > 0 }); [...document.querySelectorAll('dialog')].at(-1).classList.add('plan-dlg'); };
  const live = data.start && !((t) => P.isOver(t, D) || termOver(t))(data.grad ?? terms.at(-1) ?? data.start); // once its last term is over, nothing in it is "still needed"
  const reqs = live && reqsPanel({ D, store: { get: () => theirs }, onOpen: see, all: !matchMedia('(max-width:760px)').matches, reader: true });
  const any = open.length > 0 || room.length > 0, sent = (t) => JSON.stringify((t ?? []).map((e) => e.g ?? e.custom).sort()), preview = mark && [...new Set([...terms, next, ...Object.keys(own_.get().plan)])].every((t) => sent(data.plan[t]) === sent([...entriesOf(own_.get(), t, D), ...P.askedIn(own_.get(), t, D)])), store = preview ? stranger(own_) : own_; // the sender's own plan
  const has = (l, e) => l.some((m) => (e.g ? m.g === e.g : m.custom === e.custom));
  // Their list "Want to take" goes to the end of the student's own groups, without what already has a place there. Returns how many joined it.
  const second = (e, t) => !!e.g && !!P.startOf(theirs, e.g, t, D); // the second term of a yearlong course is no second course
  const placed = (s) => { const at = P.whereIn(s, D); return (e) => !!e.g && !AGAIN.test(D.group.get(e.g)?.title ?? '') && !!at(e.g)?.term; }; // it stands in some term of the student's own plan
  const copyRoom = (s) => { let n = 0; if (room.length) P.editRoom(s, D, (l) => { const at = P.whereIn(s, D); for (const e of room) if (!has(l, e) && !(e.g && at(e.g))) { l.push({ ...e }); if (!P.isTucked(e, room, D)) n++; } }); return n; };
  const listed = (n) => (n ? ` ${n} ${n === 1 ? 'course' : 'courses'} joined your list “${P.ROOM}”.` : '');
  const own = () => Object.values(store.get().plan).some((l) => l.length) || store.picksOf(next).length > 0;
  // A schedule the reader has already for next semester stays as it is. Their classes of it go into an empty one beside it, as in intoNew.
  const crns = (open.includes(next) ? data.plan[next] : []).map((e) => P.offeringOf(e, next, D)?.crn).filter(Boolean), slots = () => store.schedOf(next).list, apart = () => store.picksOf(next).length > 0 && crns.length > 0, have = () => slots().some((x) => crns.every((c) => x.picks.includes(c) || x.out?.includes(c)));
  const slot = () => slots().findIndex((x, i) => !x.picks.length && i !== store.schedOf(next).active), copied = (to) => (to >= 0 ? ` ${termLabel(next)} is in ${store.schedLabel(next, to)}.` : '');
  const fill = (s, to) => { if (to >= 0) { const x = (s.sched[next] ??= store.schedOf(next, s)); put(s, x.list[to], next, crns); } };
  // What a copy would bring: how many courses, how many of them next semester, how many for the list, and whether their next semester needs a schedule of its own.
  const brings = () => { const s = store.get(), at = P.whereIn(s, D), there = placed(s), aside = apart(), count = (t) => { const l = entriesOf(s, t, D); return data.plan[t].filter((e, i, all) => !has(l, e) && !there(e) && !P.isTucked(e, all, D) && !second(e, t)).length; };
    return { all: open.filter((t) => t !== next || !aside).reduce((n, t) => n + count(t), 0), soon: open.includes(next) && !aside ? count(next) : 0, listed: room.filter((e) => !P.isTucked(e, room, D) && !has(P.roomOf(s, D), e) && !(e.g && at(e.g))).length, beside: aside && !have() }; };
  const canCopy = any && !(own() && ((x) => !x.all && !x.listed && !x.beside)(brings())); // nothing to copy: one's own plan, or one that was copied before
  const tells = copyWords(data.by), fresh = isNew(store), view = h('a.btn', { href: '#/plan' }), copyBtn = canCopy && h('button.btn.primary.shared-copy', { type: 'button', onClick: () => (mine ? where() : intoMine()) }, 'Copy into my plan'), drawActs = (on) => { if (copyBtn) copyBtn.hidden = on; tells.hidden = on; view.classList.toggle('primary', on); view.textContent = fresh && canCopy && !on ? 'Start my own' : 'Open my plan'; }, show = () => { drawActs(true); view.focus(); }, back = () => { drawActs(false); copyBtn.focus(); }; // once it is copied, the way there takes the place of the button
  const intoMine = () => {
    let added = 0, listed_ = 0; const aside = apart(), to = aside && !have() ? slot() : -1;
    const undo = store.update('plan', (s) => {
      const at = placed(s); for (const t of open) if (t !== next || !aside) edit(s, t, D, (mine) => { for (const e of data.plan[t]) if (!has(mine, e) && !at(e)) { mine.push({ ...e }); if (!P.isTucked(e, data.plan[t], D) && !second(e, t)) added++; } });
      listed_ = copyRoom(s); fill(s, to);
    });
    const did = `${added ? `Added ${added} ${added === 1 ? 'course' : 'courses'} to your plan.` : ''}${listed(listed_)}${copied(to)}`.trim();
    toast(did || 'Your plan already has all of these.', did ? { label: 'Undo', onClick: () => { undo(); back(); } } : undefined); show(); if (did) noteUndo('Copied the shared plan', undo);
  };
  // A version of its own gets their later terms and their "Want to take". Finished terms and next semester belong to the student and are the same in every version.
  const intoNew = () => {
    const to = crns.length && !have() ? slot() : -1;
    tidily((s) => settle(s, D)); // as My plan does when it opens: a class planned for next semester would be lost on the way back to this version
    const undo = addPlan(data.name || (data.by ? `${whose(data.by)} plan` : 'Shared plan'), (s, setWant) => {
      for (const t of Object.keys(s.plan)) if (t > next) delete s.plan[t];
      for (const t of open) if (t > next) s.plan[t] = structuredClone(data.plan[t]);
      fill(s, to); setWant(); copyRoom(s);
    });
    if (!undo) return toast('No room for another plan. Delete one first.'); const { name } = store.plansOf().list.at(-1);
    toast(`Saved as ${name}.${copied(to)}`, { label: 'Undo', onClick: () => { undo(); back(); } }); show();
  };
  const where = () => { // asked only of someone who has courses already: how many arrive, and what becomes of their own
    const { all, soon, listed, beside } = brings(), many = (n) => `${n} ${n === 1 ? 'course' : 'courses'}`, to = slot();
    dialog('Copy into my plan', (close) => h('div.stack',
    h('p', [all && `${many(all)} you do not have yet will be added${soon ? `, ${soon === all ? '' : `${soon} of them `}to your ${termLabel(next)} schedule` : ''}.`, listed && `${many(listed)} will join your list “${P.ROOM}”.`, beside && (to >= 0 ? `Their ${termLabel(next)} classes go into Schedule ${slots()[to].name}, and your own schedule stays as it is.` : `Their ${termLabel(next)} classes are not copied, because you have three schedules already.`), 'Nothing of yours is removed.'].filter(Boolean).join(' ')),
    h('div.row', h('button.btn.primary', { type: 'button', onClick: () => { close(); intoMine(); } }, 'Add to my plan'), store.get().profile.start && open.some((t) => t > next) && h('button.btn', { type: 'button', onClick: () => { close(); intoNew(); } }, 'Keep it as a second plan')))); };
  const every = data.start ? [...new Set([...P.termCodes(theirs, D), ...terms])].sort() : terms; // a term with nothing in it is said to be empty, never left out
  const mine = canCopy && own(); drawActs(false);
  const years = P.yearsOf(every, data.profile?.transfer);
  const unitsIn = (t) => { const l = data.plan[t].filter((e) => !e.ask); return l.length ? P.rangeText(P.totalUnits(l, t, D), P.maxUnits(l, t, D)) : 'Nothing confirmed'; };
  // A course as on the card of My plan: its name and units, who and how many, and what speaks against the semester. A clinic is one course, its seminar with its fieldwork.
  const row = (e, t, l) => { if (t === 'room' || t >= next ? P.isTucked(e, l, D) : false) return null; const half = (t === 'room' || t >= next) && P.halfWith(e, l, D), u = [e, half].filter(Boolean).map((x) => P.unitsOf(x, t, D)), sum = (k) => u.reduce((n, x) => n + x[k], 0), past = t < next ? P.offeringOf(e, t, D)?.prof ?? [] : [], from = e.g && t !== 'room' && t >= next && P.startOf(theirs, e.g, t, D);
    const says = from ? `Second term, from ${termLabel(from)}` : [cardLine(e, t, D), (!e.g || !cardLine(e, t, D)) && countsAs(e)].filter(Boolean).map((x, i, l) => (l.length > 1 && !i ? stop(x) : x)).join(' '), [n, word] = P.rangeText(sum('v'), sum('max')).split(' ');
    return h('li', h('div.shared-line', h('span', h('strong', half ? P.clinicName(P.titleOf(e, D)) : P.titleOf(e, D)), past.length > 0 && h('span.muted.small', ` ${twoNames(past)}`)), ' ', h('span.shared-u', n, h('span.sr-only', ` ${word}`))),
      e.ask && h('span.plan-flag', P.UNCONFIRMED, ' '), says && h('span.shared-says', says, ' '), shownNotes(e, t, theirs, D).map((x) => (x.clash ? h('span.plan-clash', icon('warn'), h('span', h('span.sr-only', `Check the ${x.units ? 'units' : 'semester'}: `), x.text)) : h('span.plan-flag', x.text)))); };
  // What My plan says of a whole term: under 12 units, over 16, and a rule it breaks. A course that repeats says so itself.
  const first = (t) => t === data.start && !data.profile?.transfer, there = (t) => P.isAway(theirs, t), thin = (t, l) => t >= next && !there(t) && !first(t) && P.maxUnits(l, t, D) < P.LOW, rules = () => { const a = data.start && audit(theirs, D); goal = a ? aim(a.blank.length ? null : a.items[0], coming(theirs, D, a.terms)).text : `at least ${P.LOW}`; return new Map(a ? a.terms.map((x) => [x.code, x.warnings]) : []); }; let goal = ''; let warned = new Map();
  const termSays = (t, l) => { return [...(t > next ? (warned.get(t) ?? []).map((w) => w.text ?? w).filter((w) => !/\d-unit (minimum|maximum)|first term is normally|No courses entered|already have/.test(w)) : [])].filter(Boolean); };
  const column = (t) => { const l = data.plan[t] ?? [], cls = '.is-' + ({ '02': 'summer', '03': 'fall' }[t.slice(4)] ?? 'spring');
    if (!l.length) return h('section.panel.is-none' + cls, h('header', h('h3', termLabel(t)), h('span.small.muted', there(t) ? (theirs.profile.joint ? 'At the other school' : 'Away') : t < next ? 'Not entered' : 'Nothing planned yet')));
    return h('section.panel' + cls + (t < next ? '.is-past' : ''), h('header', h('h3', termLabel(t)), h('span.small', `${unitsIn(t)}${thin(t, l) ? ` of ${t > next ? goal : `at least ${P.LOW}`}` : t >= next && !first(t) && P.totalUnits(l, t, D) > P.HIGH ? `, over the maximum of ${P.HIGH}` : ''}${there(t) ? (theirs.profile.joint ? ' from the other school' : ', away') : t !== next || first(t) ? '' : worksOfTerm(l, t, D).replace(/^./, ', $&')}${t < next && !knew(data, t) ? ', planned when this was shared' : ''}`)), h('ul', l.map((e) => row(e, t, l))), termSays(t, l).map((w) => h('p.shared-warn', icon('warn'), h('span', w))));
  };
  const board = h('div.shared-terms'), sheet = h('div'), draw = () => { warned = rules(); mountIn(board, h('div.shared-board', { style: { '--n': String(Math.min(4, years.length)) } }, years.map((y) => h('section.shared-year', h('header', h('h2', data.start ? y.label : yearText(schoolYear(y.terms[0])))), y.terms.map(column)))),
      room.length > 0 && h('section.panel.shared-room', h('header', h('h2', P.ROOM)), h('p.small.muted', 'No year yet, so not counted. First choice on top.'),
      h('div.shared-wants', P.SEASONS.map((k) => [k, room.filter((e) => e.season === k)]).filter(([, l]) => l.length).map(([k, l]) => h('div', h('h3', P.anyOf(k).replace('a', 'A')), h('ol', { role: 'list' }, l.map((e) => row(e, 'room', l)))))))); mountIn(sheet, live && reqsSheet(theirs, D)); };
  draw(); const again = () => { if (el.contains(board)) { draw(); if (reqs) reqs.refresh(); } }; if (!sizesLoaded()) loadSizes().then((ok) => ok && again()).catch(() => {}); loadDesc(next).then(again, () => {}); // how one gets into a clinic is in its description
  mountIn(el, h('div.page.shared',
    preview && previewLine('This is your own plan, so its copy button is off.', '#/plan'), madeBy(),
    h('h1', data.by ? `${whose(data.by)} law school plan` : 'Shared law school plan'),
    h('p', data.name && `“${data.name}”. `, data.start && `${termLabel(data.start)} to ${termLabel(data.grad ?? terms.at(-1) ?? data.start)}. `, data.profile?.transfer && 'Transfer student. ', data.profile?.joint && 'Joint degree. ', asOf(data) || 'A copy to read, as it was when it was shared.'),
    fresh && h('p.shared-what.no-print', SITE, canCopy && tells),
    h('div.row.shared-actions.no-print', copyBtn, view, printBtn()),
    !canCopy && h('p.small.muted.no-print', any ? 'Your plan already has all of these.' : 'These terms have begun, so this plan can be read but not copied.'),
    h('div.shared-plan', reqs && reqs.el, board), sheet,
    sizesNote(D) && h('p.small.muted', sizesNote(D)),
    ((l) => l.length > 0 && h('p.small.muted', `Also on their list, but no longer in the catalog: ${andList(l.map((e) => P.titleOf(e, D)))}.`))((data.room ?? []).filter((e) => e.g && !D.group.has(e.g))),
    terms.some((t) => !D.term.has(t) && t > next) && h('p.small.muted.no-print', 'Later terms are plans, not promises.'), fresh && h('p.muted.no-print', YOURS))); if (preview) lookOnly(el);
  return { space: 'long' };
}
