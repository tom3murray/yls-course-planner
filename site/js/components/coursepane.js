// One course across the years, opened from the long-term list: when it ran, with whom, at what size. On a computer a panel beside the list, on a phone a sheet.
import { h, dialog, linkIn, mountIn, toast, clearToast } from '../lib/dom.js';
import { wayWord, surnames, termLabel, units, workWords } from '../lib/format.js';
import { curve, noLimit, limitMoved, LIMIT_NEWS } from '../lib/honors.js';
import { gradeRecord } from '../lib/grading.js';
import { loadDesc, onNewList } from '../lib/data.js';
import { textsOf, timeLine } from '../lib/clinics.js';
import { descText } from '../lib/desc.js';
import { loadSizes, sizesLoaded, sizeOf, lastSize } from '../lib/sizes.js';
import { yearWords } from '../lib/regular.js';
import { paperRecord } from '../lib/requirements.js';
import { stageLine, SEATS } from '../lib/bids.js';
import { entryKind } from '../lib/catches.js';
import { historyGrid } from './history.js';
import { countsLine } from './reqs.js';
import { honorsTerm } from './term.js';
import { openPlan, planned, planWords, wantLink, wayLine } from './addplan.js';
import { YEARLONG, needWords, preNote } from '../lib/relations.js';
import { get as read } from '../lib/store.js';
import * as P from '../lib/planops.js';

const most = (l) => { const n = new Map(); for (const x of l) n.set(x, (n.get(x) ?? 0) + 1); return [...n].sort((a, b) => b[1] - a[1])[0]?.[0]; }; // of equals the first, so lists go newest first
/** What is usual of some classes, newest first: the value of more than half of them, and not of half. Where nothing is, now: what all classes of the latest term have. skip: what a class that does not say counts as. */
function usually(l, of, skip) {
  const all = l.filter((x) => of(x) != null && of(x) !== skip), v = most(all.map(of)), t = l.filter((x) => x.t === l[0].t), one = new Set(t.map(of)).size === 1 ? of(t[0]) : null;
  if (skip != null && (l.length - all.length) * 2 > l.length) return { v: skip }; return v != null && all.filter((x) => of(x) === v).length * 2 > all.length ? { v } : { v: null, now: one };
}
/** "open enrollment", and the seats of a class. */
export const enrollWords = (en) => ({ clinic: '', first: 'assigned by the school' }[en] ?? (en ? wayWord(en).toLowerCase() : '')), seatsOf = (o, D) => sizeOf(o, D)?.cap ?? null;
/** The way into a class that needs no asking, for a line of its facts: a first-term class is listed as open, but the school assigns it. '' where a line of its own says it. */
export const wayFact = (o) => (['first', 'open', 'limited'].includes(entryKind(o)) ? enrollWords(entryKind(o)) : '');
/** The units of these classes: what more than half of them had, else all that they had: "3 or 4 units", "1 to 3 units". */
function spanOf(l) {
  const a = l.filter((x) => x.u != null), v = usually(a, units).v; if (v || !a.length) return v; const lo = Math.min(...a.map((x) => x.u)), hi = Math.max(...a.map((x) => x.u2 ?? x.u)); return `${lo} ${hi - lo === 1 && !a.some((x) => x.u2) ? 'or' : 'to'} ${hi} units`;
}
/** What is true of a course, of which these are classes: their curve().short where they agree, else what holds for each of them. '' when none says. l: [{o, short}]. */
export function curveOf(l) {
  const say = l.filter((x) => x.short && x.short !== 'Credit/fail'), all = [...new Set(say.map((x) => x.short))], free = all.filter(noLimit);
  const past = free.length > 0 && free.length === all.length && !l.some((x) => x.now) && say.every(({ o }) => o.hl !== 3) && l.some((x) => x.n > 15); // none next semester, and it had more than 15 before the limit began: a small class since then promises nothing
  if (all.length < 2 && !past) return all[0] ?? ''; if (free.length === all.length && !past) return 'Usually no limit on Honors';
  const over = 'At most 40% get Honors if over 15 enroll'; if (!free.length && !all.includes(over)) return all.find((x) => /^Probably/.test(x));
  return say.some(({ o }) => o.hl === 1 || o.hl === 3) ? 'The limit on Honors depends on the class' : over;
}
/** What the course usually is, in a line or two: "Usually 4 units, exam. At most 40% get Honors." full: with how one enrolls and the seats, for the course page, whose past classes then say only what was different. */
export const usualLine = (g, D) => usualOf(g, D).text;
const low = (x) => x[0].toLowerCase() + x.slice(1), saysWork = (w) => (w === 'None' ? 'no exam or paper listed' : w);
export function usualOf(g, D, full) { // -> {text, units, work, en, seats, honors, mixed}. mixed: not every class of it is graded, so each past class says what it was
  const ran = [...new Set(g.off.map((o) => o.t))].slice(-4), l = g.off.filter((o) => ran.includes(o.t)).reverse(), /* the classes of the last four terms it ran: older ones say little about the next */ grade = gradeRecord(g.id, D), W0 = usually(l, workWords, 'None'), W = W0.v === 'None' && workWords(l[0]) !== 'None' ? { v: null, now: workWords(l[0]) } : W0, work = W.v, held = grade.short || curveOf(l.map((x) => ({ o: x, n: sizeOf(x, D)?.n, now: x.t === D.next, short: curve(x, { size: x.t < D.next ? sizeOf(x, D) : null, last: lastSize(x, D) }).short }))) || curve(l[0]).short, cap = !grade.short && held && limitMoved() && l[0].hl !== 3 ? LIMIT_NEWS : held, often = ran.length > 1, E = usually(l, entryKind), en = E.v, latest = [saysWork(W.now), full && enrollWords(E.now)].filter(Boolean).map(low), common = full && usually(l, (x) => seatsOf(x, D)).v, seats = common && l.some((x) => x.t === l[0].t && seatsOf(x, D) === common) ? common : null; // seats that no class of the latest term has are no longer usual
  const some = paperRecord(g.id, 'sp', D), u = g.yl ? P.yearUnits(g, D) : P.halfOf(g.id, D) ? P.fullUnits(g, D).replace('–', ' to ') + ', seminar and fieldwork together' : spanOf(l), text = [u?.replace('–', ' to '), saysWork(work) ?? (W.now ? '' : 'exam or paper depends on the class'), work === 'Exam' && some.v === 'some' && l.some((x) => !['Exam', 'None'].includes(workWords(x))) && some.short /* where every class has an exam, a paper comes on top of it */, grade.short, full && enrollWords(en), full && seats && `${seats} seats`].filter(Boolean).map(low).join(', ');
  return { units: u?.replace('–', ' to ') ?? '', work, en, seats, honors: cap, mixed: !!grade.short, text: [yearWords(g), often ? 'Usually ' + text : text[0].toUpperCase() + text.slice(1), latest.length && `In ${termLabel(l[0].t)}: ${latest.join(', ')}`, !grade.short && cap].filter(Boolean).join('. ') + '.' };
}

/** How to get into a class, and whether one can get out again, for the pane and the course page: "Needs the professor’s permission. You cannot drop it once you enroll." '' when nothing is special.
 *  how: what a clinic's description says of it (howIn in components/offer.js). */
export const rulesLine = (o, g, D, how = '') => { const l = [o.en === 'permission' ? 'Needs the professor’s permission' : o.en === 'clinic' && how, o.req.includes('nodrop') && 'No-drop class. Its description says from when', o.yl && !g.yl && YEARLONG, sameNeed(g, D)].filter(Boolean); return l.length ? l.join('. ') + '.' : ''; };
/** Torts and Regulation beside Torts and Regulation I: needWords() in lib/relations.js. */
export const sameNeed = (g, D) => needWords(g, read(), D);
/** What a course asks to have been taken before, whatever the term: preNote() in lib/relations.js. An advanced clinic says it in its name. */
export const asksFirst = (g, D) => (g.base ? '' : preNote({ g: g.id, t: '999903' }, read(), D));
// A double click: its second half lands on whatever stands there once the pane has opened, be it a button. It does nothing, and selects no text.
let opened = -1e4; const second = (e) => { if (e.detail > 1 && performance.now() - opened < 600) { e.preventDefault(); e.stopImmediatePropagation(); } };
for (const k of ['mousedown', 'click', 'dblclick']) globalThis.addEventListener?.(k, second, true);

let howIn = () => ''; const texts = new Map(); // term -> its course descriptions
onNewList(() => () => texts.clear());
let pane = null; // the one that stands beside the list: {id, show(g)}. On a phone the sheet covers the list, and there is none
/** Is it this course that stands beside the list? */
export const isBeside = (id) => pane?.id === id;
/** The list moved to another course by the keyboard: an open pane goes along. */
export const follow = (g) => { if (pane && pane.id !== g.id) pane.show(g); };
const rowOf = (id) => document.querySelector(`.crow[data-gid="${CSS.escape(id)}"]`);
const markRow = () => { for (const r of document.querySelectorAll('.crow[data-gid]')) markOpen(r, r.dataset.gid); };
export const markOpen = (row, id) => { const on = isBeside(id); row.classList.toggle('is-open', on); on ? row.setAttribute('aria-current', 'true') : row.removeAttribute('aria-current'); };

/** Where the course stands in the plan, and what one press can do about it. */
function footOf(g, ctx, full) {
  const { D, store } = ctx, el = h('div.offer-foot');
  const add = () => { opened = performance.now(); const undo = P.addToWant(g.id), at = planned(g.id, ctx); toast([`${P.halfOf(g.id, D) ? 'Seminar and fieldwork added' : 'Added'} to `, wantLink(g.id), ` for any ${at.season === 'either' ? 'fall or spring' : at.season}.`], { label: 'Undo', onClick: undo }); el.querySelector(`[data-k="${at.season}"]`)?.focus(); };
  const put = (season) => { clearToast(); P.addToWant(g.id, season); }; // no message: the row of semesters shows it, and one more press takes it back
  const btn = (cls, text, onClick, props) => h('button.btn' + cls, { type: 'button', onClick, ...props }, text);
  el.paint = () => {
    const key = el.contains(document.activeElement) && document.activeElement.dataset.k, s = store.get(), { terms, room, season } = planned(g.id, ctx), was = P.whereInPlan(g.id), ahead = terms.find((t) => t > D.next);
    const prof = (room ? s.prefs.room?.find((e) => e.g === g.id) : s.plan[ahead]?.find((e) => e.g === g.id))?.prof, c = (room || ahead) && P.conflict(g.id, room ? season : ahead, prof, D);
    mountIn(el, room ? h('div.pane-when', h('span', `${P.ROOM} in`), h('div.seg', { role: 'group', 'aria-label': `Semester for ${g.title}` }, P.SEASONS.map((x) => h('button', { type: 'button', 'data-k': x, 'aria-pressed': String(x === season), onClick: () => x !== season && put(x) }, P.SEASON[x]))))
      : h('p.course-planned', terms.length ? `${planWords(g.id, ctx)}.` : was?.taken ? `${P.isRunning(was.term, D) ? 'Taking it' : 'Taken'} in ${termLabel(was.term)}.` : ''),
    c && h('p.pane-clash', `${c.short}.`),
    !room && !terms.length && was?.taken ? null : room || terms.length ? btn('', room ? 'Choose a year' : 'Change my plan', () => openPlan(g, ctx), { 'data-k': 'plan', 'aria-haspopup': 'dialog', 'aria-label': `${room ? 'Choose a year' : 'Change my plan'}: ${g.title}` }) : btn('.primary', 'Add to plan', add, { 'data-k': 'plan', 'aria-label': `Add to plan: ${g.title}` }), full);
    if (key) el.querySelector(`[data-k="${key}"]`)?.focus();
  };
  el.paint(); return el;
}

/** stay: the row was pressed with a pointer, so the focus stays in the list, where the arrow keys go on. ctx.step(±1): goes to the next row of the list. */
export function openCourse(g, ctx, stay) {
  opened = performance.now();
  if (pane) { if (pane.id !== g.id) pane.show(g); if (!stay) pane.focus(); return pane.close; }
  const { D, store } = ctx, body = h('div.offer-full.course-pane'), from = document.activeElement;
  let now = g, foot, grid, line, about;
  // For a clinic, how to get in decides more than who teaches it. Its description says how, and is read once the pane is open.
  const rulesOf = (x) => { const o = x.off.at(-1), m = texts.get(o.t), first = asksFirst(x, D), text = [first && `${first}.`, rulesLine(o, x, D, m && howIn(m[o.crn])), m && timeLine(textsOf(o, m, D))].filter(Boolean).join(' '); return text && h('p', text); };
  const learn = (x) => { const o = x.off.at(-1); if (!texts.get(o.t)) Promise.all([loadDesc(o.t), import('./offer.js')]).then(([m, x2]) => { howIn = x2.howIn; texts.set(o.t, m); }).catch(() => { texts.set(o.t, null); }).then(() => { if (body.isConnected) draw(); }); };
  // Under the record, what it is about, in the first words of its latest description: three lines, whose room is kept while they load. The course page has all of it. Where others taught it too, it says whose class this is.
  const aboutOf = (x) => { const o = x.off.at(-1), m = texts.get(o.t); if (m === undefined) return about.classList.add('is-loading'); about.classList.remove('is-loading'); const t = descText(m?.[o.crn] ?? m?.[P.halfOf(x.id, D)?.off.find((y) => y.t === o.t)?.crn]); about.hidden = !t; mountIn(about, t && x.off.some((y) => surnames(y.prof) !== surnames(o.prof)) && o.prof.length > 0 && h('strong', `${surnames(o.prof)}: `), t.slice(0, 400)); };
  const draw = () => { aboutOf(now); mountIn(grid, historyGrid(now, D)); mountIn(line, h('p', honorsTerm([usualLine(now, D), countsLine(now, D)].filter(Boolean).join(' '))), rulesOf(now), nowLine(now)); };
  // Listed for next semester: whether one can still get in, before the years after it.
  const nowLine = (x) => { const l = x.off.filter((o) => o.t === D.next), at = `${termLabel(D.next)}: `; return l.length === 1 ? wayLine(l[0], ctx, 2, at) : l.length > 0 && h('p.way', at, linkIn(stageLine(D.next), 'YLS:Courses', SEATS)); };
  const fill = () => { about = h('p.pane-about'); grid = h('div'); line = h('div.pane-facts'); learn(now); foot = footOf(now, ctx, h('a.btn.link', { href: '#/course/' + encodeURIComponent(now.id) }, 'Full record and description')); mountIn(body, grid, line, about, foot); draw(); };
  fill();
  const close = dialog(P.fullName(g, D), body, { side: true, key: 'course ' + g.id }), d = body.closest('dialog'); if (!d) return close; // it was open already
  if (d.matches('.side')) {
    pane = { id: g.id, close, focus: () => d.querySelector('.dialog-head button').focus(), show(x) { now = x; pane.id = x.id; d.querySelector('.dialog-head h2').textContent = P.fullName(x, D); d.setAttribute('aria-label', P.fullName(x, D)); fill(); d.scrollTop = 0; markRow(); } };
    markRow(); if (stay) rowOf(g.id)?.focus({ preventScroll: true });
    d.addEventListener('keydown', (e) => { const by = { ArrowDown: 1, ArrowUp: -1 }[e.key]; if (!by || !ctx.step || e.ctrlKey || e.metaKey || e.altKey || e.shiftKey) return; e.preventDefault(); ctx.step(by, now.id); });
  }
  const off = store.subscribe((_, what) => { if (what !== 'note') foot.paint(); }); addEventListener('sizes-changed', draw); if (!sizesLoaded()) loadSizes();
  d.addEventListener('close', () => {
    const beside = !!pane; pane = null; markRow(); off(); removeEventListener('sizes-changed', draw);
    const row = rowOf(now.id), at = document.activeElement; if (beside && row && !row.contains(at) && (at === document.body || at.closest('.crow'))) (row.contains(from) ? from : row).focus({ preventScroll: true }); // back to the row that was open last. The browser itself goes back to the first one
  });
  return close;
}
