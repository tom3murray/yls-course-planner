// One course across the years, opened from the long-term list: when it ran, with whom, at what size. On a computer a panel beside the list, on a phone a sheet.
import { h, dialog, mountIn, toast, clearToast, ignoreSecond } from '../lib/dom.js';
import { chance, nextTermCode, seasonOf, surnames, termLabel, units, workWords } from '../lib/format.js';
import { curve } from '../lib/honors.js';
import { loadDesc } from '../lib/data.js';
import { loadSizes, sizesLoaded, sizeOf, lastSize } from '../lib/sizes.js';
import { regularWords, yearWords } from '../lib/regular.js';
import { paperRecord } from '../lib/requirements.js';
import { whoIn } from '../lib/usual.js';
import { historyGrid } from './history.js';
import { openPlan, planned, planWords, whoThen } from './addplan.js';
import * as P from '../lib/planops.js';

const NAMES = { ...P.SEASON, either: 'Fall or spring' };
const most = (l) => { const n = new Map(); for (const x of l) n.set(x, (n.get(x) ?? 0) + 1); return [...n].sort((a, b) => b[1] - a[1])[0]?.[0]; }; // of equals the first, so lists go newest first
/** What the course usually is, in a line or two: "Usually 4 units, exam. At most 40% get Honors." */
export function usualLine(g, D) {
  const l = [...g.off].reverse(), o = l[0], work = most(l.map(workWords)), cap = curve(o, { size: o.t < D.next ? sizeOf(o, D) : null, last: lastSize(o, D) }).short, often = l.length > 1;
  const some = paperRecord(g.id, 'sp', D), u = g.yl ? P.yearUnits(g, D) : P.halfOf(g.id, D) ? P.fullUnits(g, D).replace('–', ' to ') : most(l.filter((x) => x.u != null).map(units)), text = [u?.replace('–', ' to '), work === 'None' ? 'no exam or paper' : work, work === 'Exam' && some.v === 'some' && some.short, cap === 'Credit/fail' && cap].filter(Boolean).map((x) => x[0].toLowerCase() + x.slice(1)).join(', ');
  return [yearWords(g), often ? 'Usually ' + text : text[0].toUpperCase() + text.slice(1), cap !== 'Credit/fail' && cap].filter(Boolean).join('. ') + '.';
}

/** Torts and Regulation beside Torts and Regulation I: the catalog says that the first also satisfies the "Torts and Regulation graduation requirement", which the second is the first-term class for. '' for any other course. */
export function sameNeed(g, D) {
  const need = (x) => /^torts and regulation/i.test(x.title), first = (x) => x.off.at(-1)?.req?.includes('first'); if (!need(g) || first(g)) return '';
  const other = D.groups.find((x) => x !== g && need(x) && first(x)); return other ? `Meets the same requirement as ${other.title.replace(/ I$/, "\u00a0I")}` : '';
}
/** What to expect of the next fall and spring that the catalog does not reach, in one line: "Our estimate: likely in Fall 2027 with Jolls, and in Spring 2028 with Parrillo." '' for a course that was divided, since its parts go on. */
export function aheadLine(g, D) {
  if (D.groups.some((x) => x.was === g.id)) return ''; const a = nextTermCode(D.next), both = [a, nextTermCode(a)]; let said = '';
  const parts = both.filter((t) => (g.fc?.[seasonOf(t)] ?? 0) >= 0.25).map((t) => {
    const s = seasonOf(t), w = whoIn(g, s, D, t), how = chance(g.fc[s]).toLowerCase(), who = w && ['likely', 'unclear'].includes(w.kind) && w.word !== 'Last taught by' ? w.people.map((x) => surnames(x.names)).join(' or ') : '';
    const text = `${how === said ? '' : how + ' '}in ${termLabel(t)}${who && ` with ${who}`}`; said = how; return text;
  });
  return `Our estimate: ${parts.length ? parts.join(', and ') : `probably not offered in ${both.map(termLabel).join(' or ')}`}.`;
}
/** "Add to plan" from a row. A course that runs about as often in fall as in spring asks which, in the message: one press, and no answer leaves it under Either. */
export function addToPlan(g, ctx) {
  const { D } = ctx; ignoreSecond(); const undo = P.addToWant(g.id), at = P.whereInPlan(g.id); if (!at?.want) return;
  const text = `${P.halfOf(g.id, D) ? `${P.fullName(g, D)}, seminar and fieldwork, added` : 'Added'} to ${P.ROOM}`;
  if (at.season !== 'either') return toast(`${text}, ${P.SEASON[at.season]}. ${regularWords(g, D)}.`, { label: 'Undo', onClick: undo, more: { label: 'Change', onClick: () => openPlan(g, ctx) } });
  const pick = (s) => h('button.btn', { type: 'button', 'aria-label': `Take ${P.fullName(g, D)} in ${s}`, onClick: () => { ignoreSecond(); const back = P.addToWant(g.id, s); toast(`${P.ROOM} in ${s}.${whoThen(g, s, D)}`, { label: 'Undo', onClick: back }); } }, P.SEASON[s]);
  toast([`${text}. Which semester? `, h('span.cask', pick('fall'), pick('spring'))], { label: 'Undo', onClick: undo });
}

// A double click: its second half lands on whatever stands there once the pane has opened, be it a button. It does nothing, and selects no text.
let opened = -1e4; const second = (e) => { if (e.detail > 1 && performance.now() - opened < 600) { e.preventDefault(); e.stopImmediatePropagation(); } };
for (const k of ['mousedown', 'click', 'dblclick']) globalThis.addEventListener?.(k, second, true);

let howIn = () => ''; const texts = new Map(); // term -> its course descriptions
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
  const add = () => { opened = performance.now(); const undo = P.addToWant(g.id), at = planned(g.id, ctx); toast(`${P.halfOf(g.id, D) ? 'Seminar and fieldwork added' : 'Added'} to ${P.ROOM}, ${NAMES[at.season]}.`, { label: 'Undo', onClick: undo }); el.querySelector(`[data-k="${at.season}"]`)?.focus(); };
  const put = (season) => { clearToast(); P.addToWant(g.id, season); }; // no message: the row of semesters shows it, and one more press takes it back
  const btn = (cls, text, onClick, props) => h('button.btn' + cls, { type: 'button', onClick, ...props }, text);
  el.paint = () => {
    const key = el.contains(document.activeElement) && document.activeElement.dataset.k, s = store.get(), { terms, room, season } = planned(g.id, ctx), was = P.whereInPlan(g.id), ahead = terms.find((t) => t > D.next);
    const prof = (room ? s.prefs.room?.find((e) => e.g === g.id) : s.plan[ahead]?.find((e) => e.g === g.id))?.prof, c = (room || ahead) && P.conflict(g.id, room ? season : ahead, prof, D);
    mountIn(el, room ? h('div.pane-when', h('span', `${P.ROOM} in`), h('div.seg', { role: 'group', 'aria-label': `Semester for ${g.title}` }, P.SEASONS.map((x) => h('button', { type: 'button', 'data-k': x, 'aria-pressed': String(x === season), onClick: () => x !== season && put(x) }, P.SEASON[x]))))
      : h('p.course-planned', terms.length ? `${planWords(g.id, ctx)}.` : was?.taken ? `Taken in ${termLabel(was.term)}.` : ''),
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
  let now = g, foot, grid, line;
  // How to get in, and whether one can get out: for a clinic that decides more than who teaches it. Its description says how, and is read once the pane is open.
  const rulesOf = (x) => { const o = x.off.at(-1), way = o.en === 'clinic' ? (texts.get(o.t) ? howIn(texts.get(o.t)[o.crn]) : '') : o.en === 'permission' ? 'Needs the instructor’s permission' : '', l = [P.halfOf(x.id, D) && 'The seminar and the fieldwork are taken together', way, o.req.includes('nodrop') && 'You cannot drop it once you enroll', sameNeed(x, D)].filter(Boolean); return l.length > 0 && h('p', l.join('. ') + '.'); };
  const learn = (x) => { const o = x.off.at(-1); if (o.en === 'clinic' && !texts.has(o.t)) Promise.all([loadDesc(o.t), import('./offer.js')]).then(([m, x2]) => { howIn = x2.howIn; texts.set(o.t, m); if (body.isConnected) draw(); }).catch(() => {}); };
  const draw = () => { mountIn(grid, historyGrid(now, D)); mountIn(line, h('p', usualLine(now, D)), rulesOf(now), h('p', aheadLine(now, D))); };
  const fill = () => { grid = h('div'); line = h('div.pane-facts'); learn(now); foot = footOf(now, ctx, h('a.btn.link', { href: '#/course/' + encodeURIComponent(now.id) }, 'Full record and description')); mountIn(body, grid, line, foot); draw(); };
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
