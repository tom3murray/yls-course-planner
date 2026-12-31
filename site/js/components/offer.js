// What each page says about one offering, a table of classes (classTable) and the full dialog (openOffering, in details.js).
import { h, icon, toast, dialog, mountIn, announce } from '../lib/dom.js';
import { meets, units, time, date, DAYS, ENROLL, termLabel, lastName, workWords, yaleDay } from '../lib/format.js';
import { loadDesc, loadAll } from '../lib/data.js';
import { honorsWords } from '../lib/honors.js';
import { loadSizes, lastSize, sizeWords } from '../lib/sizes.js';
import { clashesWith, totals, withUnits } from '../lib/schedule.js';
import { missingPre, missingPair, repeatOf } from '../lib/relations.js';

const slugs = new WeakMap(); // D -> Map(name -> prof id)
const slugOf = (D, name) => { let m = slugs.get(D); if (!m) slugs.set(D, (m = new Map(D.profs.map((p) => [p.name, p.id])))); return m.get(name); };
export function profLinks(o, D) {
  if (!o.prof.length) return ['Professor not posted'];
  return o.prof.flatMap((n, i) => { const id = slugOf(D, n); return [i ? ', ' : null, id ? h('a', { href: '#/prof/' + encodeURIComponent(id) }, n) : n]; });
}
export const picksIn = (o, D, store) => store.picksOf(o.t).map((c) => D.offering.get(o.t + '-' + c)).filter(Boolean);
const andList = (l) => (l.length < 3 ? l.join(' and ') : l.slice(0, -1).join(', ') + ' and ' + l.at(-1));

// The course title, plus professor and first meeting when the term has more than one section of it.
export function nameOf(o, D) {
  const many = D.byTerm.get(o.t).filter((x) => x.g === o.g).length > 1; if (!many) return o.title;
  return `${o.title} (${[o.prof.length ? o.prof.map(lastName).join(' and ') : `section ${o.sec}`, o.m[0] && `${DAYS[o.m[0][0]]} ${time(o.m[0][1])}`].filter(Boolean).join(', ')})`;
}
// Exam or paper for a line of facts. '' when there is neither.
export const workOf = (o) => { const w = workWords(o); return w === 'None' ? '' : w; };
// The Honors limit where nothing else on the line names it. '' when the catalog does not say.
export function limitOf(o) { const w = honorsWords(o); return w === 'Not stated' ? '' : w === 'Credit/fail' ? w : `Honors limit: ${w.replace(/^[A-Z]/, (c) => c.toLowerCase())}`; }

// ---- actual enrollment of the last time a class ran (lib/sizes.js). Until it arrives, and for a new class, we show seats.
let asked = false;
export function wantSizes() { if (asked || typeof window === 'undefined') return; asked = true; addEventListener('sizes-changed', refreshAll); loadSizes(); }
const seats = (o) => (o.cap ? `${o.cap} seat${o.cap === 1 ? '' : 's'}` : '');
export function sizeText(o, D, word = ' enrolled') { // "73 enrolled in Fall 2025 with Romano"
  const s = lastSize(o, D); return s ? sizeWords(s, word) : seats(o);
}
// ---- how to get into a clinic or project. The catalog gives these no enrollment type, but the description often says.
let texts = null, fetching = false;
function wantTexts(D) {
  if (fetching || typeof window === 'undefined' || navigator.connection?.saveData) return; fetching = true;
  const get = () => details().catch(() => {}) && loadDesc(D.next).then((m) => { texts = m; refreshAll(); }).catch(() => { fetching = false; });
  window.requestIdleCallback ? requestIdleCallback(get, { timeout: 4000 }) : setTimeout(get, 1500);
}
export function howIn(html) {
  const t = String(html ?? '').replace(/<[^>]+>|&nbsp;/g, ' ').replace(/\s+/g, ' '), perm = /permission of (the )?instructors?\b(?! (is|are) not)/i.test(t), app = /\b(submit|upload|provide)\b[^.]{0,140}\b(statement|paragraph|resume|résumé|CV)\b/i.test(t);
  return perm ? `Needs the instructor’s permission${app ? ' and an application' : ''}` : app ? 'Needs an application' : 'See YLS:Courses for how to enroll';
}
/** How to enroll, short enough for a table: "Limited", "Permission and application". */
export function enrollHow(o, html = texts?.[o.crn]) {
  if (o.en !== 'clinic') return ENROLL[o.en] ?? '';
  if (html === undefined && !texts) return ENROLL.clinic;
  const t = howIn(html); return /permission/.test(t) ? `Permission${/application/.test(t) ? ' and application' : ''}` : /application/.test(t) ? 'Application' : 'See YLS:Courses';
}
/** What stands between a student and a seat, for the classes on a schedule. '' when the class is open to all, or while a clinic's description is still loading. */
export function needWords(o, html = texts?.[o.crn]) {
  if (o.en === 'permission') return 'Needs permission'; if (o.en === 'limited') return 'Limited enrollment'; if (o.en !== 'clinic' || (html === undefined && !texts)) return '';
  const how = howIn(html); return /^See/.test(how) ? how : how.replace('the instructor’s ', '');
}

export const preText = (o, l, D) => `Usually needs ${(D.group.get(o.g)?.preAny ? l.map((g) => g.title).join(' or ') : andList(l.map((g) => g.title)))} first`;
/** The other half of a clinic, in one word. */
export const pairWord = (l) => (/fieldwork/i.test(l[0].title) ? 'fieldwork' : 'seminar');
export const pairAction = (l) => `${l.length === 1 ? 'Add' : 'Choose'} ${pairWord(l)}`;
// Adds the other half of a clinic. When several sections would do, the student chooses one.
export function addPair(o, pair, ctx) {
  const { D, store } = ctx;
  const add = (x) => { if (!store.picksOf(x.t).includes(x.crn)) store.togglePick(x.t, x.crn); announce(`Added ${x.title}.`); sayNext(o, ctx); };
  if (pair.length === 1) return add(pair[0]);
  dialog(`Choose the ${pairWord(pair)}`, (close) => h('div.stack', h('p', `${o.title} is taken together with one of these.`),
    h('ul.offer-pairs', pair.map((x) => h('li', h('div.grow', h('strong', x.title), h('p.muted.small', `${x.prof.join(', ') || 'Professor not posted'}. ${meets(x.m)}. ${units(x)}`)),
      h('button.btn', { type: 'button', 'aria-label': `Add ${nameOf(x, D)}`, onClick: () => { close(); add(x); } }, 'Add'))))));
}
export function notesOf(o, { D, store }, all) { // all: also what matters only once a student looks closely
  if (o.t !== D.next) return [];
  const s = store.get(), mine = picksIn(o, D, store).filter((x) => x.id !== o.id), c = clashesWith(o, mine), twin = mine.some((x) => x.g === o.g), was = repeatOf(o, s, D), pre = was || !all ? [] : missingPre(o, s, D);
  return [
    twin && { k: 'twin', text: 'Another section is on your schedule' },
    !twin && c.length > 0 && { k: 'clash', text: `Clashes with ${andList(c.map((x) => x.title))}` },
    was && { k: 'taken', text: `You took this in ${termLabel(was)}` },
    pre.length > 0 && { k: 'pre', soft: true, text: preText(o, pre, D) },
    all && o.req.includes('nodrop') && { k: 'nodrop', soft: true, text: 'You cannot drop this class once you enroll' },
  ].filter(Boolean);
}

// Rows keep themselves current: one store subscription refreshes every row still in memory.
const live = new Set(); let subscribed = false;
const refreshAll = () => { for (const r of live) { const el = r.deref(); el ? el.refresh() : live.delete(r); } };
export function track(el, { D, store }) { live.add(new WeakRef(el)); wantSizes(); wantTexts(D); if (!subscribed) { subscribed = true; store.subscribe((_, what) => { if (what !== 'filters' && what !== 'note') refreshAll(); }); } }

// ---- a class of 2 to 3 units: how many the student takes it for. Kept in the plan, where the totals read it (withUnits in lib/schedule.js).
const chosenUnits = (o, store) => store.get().plan[o.t]?.find((e) => e.crn === o.crn)?.u;
const unitChoices = (o) => Array.from({ length: Math.floor(o.u2 - o.u) + 1 }, (_, i) => o.u + i), unitWord = (n) => `${n} unit${n === 1 ? '' : 's'}`;
const setUnits = async (o, n, { D, store }) => { const { edit } = await import('../lib/nextterm.js'); store.update('units', (s) => edit(s, o.t, D, (l) => { const e = l.find((x) => x.crn === o.crn); if (e) n ? (e.u = n) : delete e.u; })); };
export function unitPick(o, ctx, props) {
  const now = chosenUnits(o, ctx.store);
  return h('select.input.unit-pick', { 'aria-label': `Units for ${nameOf(o, ctx.D)}`, ...props, onChange: (e) => setUnits(o, +e.target.value, ctx) }, h('option', { value: '' }, `${o.u} to ${o.u2}`), unitChoices(o).map((n) => h('option', { value: String(n), selected: n === now }, String(n))));
}
/** What a class that is not open to all needs next, in one line. '' when adding it is enough. phase: phaseFor() in lib/bids.js. */
export function nextFor(o, { id, dates }, how = enrollHow(o)) {
  if (id === 'done' || !['limited', 'permission', 'clinic'].includes(o.en)) return '';
  const early = id === 'before' || id === 'bidding', add = dates.find((x) => x.id === 'adddrop'), day = (add.approx ? 'about ' : '') + date(add.start, { month: 'long', day: 'numeric' });
  if (o.en === 'limited') return early ? 'Seats are limited, so rank it high when you bid.' : `Seats are limited. Unless you have one, look for an open seat on Yale Hub ${id === 'adddrop' ? 'now' : `from ${day}`}.`;
  const permission = /permission/i.test(how), apply = /application/i.test(how), when = early ? 'and rank it when you bid' : id === 'adddrop' ? 'now' : `before ${day}`;
  return permission || apply ? `${permission ? `Ask the instructor for permission${apply ? ', with an application,' : ''}` : 'Send the instructor an application'} ${when}.` : 'Its description on YLS:Courses says how to apply.';
}
/** Right after a class is added: what it needs next, and how many units when there is a choice. undo: given when the page may not show that it was added. */
async function sayNext(o, ctx, undo) {
  const { store } = ctx, at = location.hash, next = await import('../lib/bids.js').then((m) => nextFor(o, m.phaseFor(o.t, yaleDay())), () => '');
  if (location.hash !== at || !store.picksOf(o.t).includes(o.crn)) return; // the student moved on
  const range = o.u2 && o.t === ctx.D.next && !chosenUnits(o, store) && `It counts for ${o.u} to ${o.u2} units.`, text = [next, range].filter(Boolean).join(' ');
  if (text || undo) toast(text ? `Added. ${text}` : `Added to ${store.schedLabel(o.t)}`, !range ? undo && { label: 'Undo', onClick: undo } : { label: 'Choose units', onClick: () => dialog('How many units?', (close) => h('div.stack', h('p', `You can take ${o.title} for ${o.u} to ${o.u2} units. You can change this later under My classes.`),
    h('div.row', unitChoices(o).map((n) => h('button.btn', { type: 'button', onClick: () => { close(); setUnits(o, n, ctx); announce(`${o.title}: ${unitWord(n)}.`); } }, unitWord(n)))))) });
}

/** ctx.said: say it in words too, where the page may not show that the class was added. */
export function toggle(o, ctx) {
  const { D, store, onChange, said } = ctx, had = store.picksOf(o.t).includes(o.crn), name = store.schedLabel(o.t), before = had ? [] : notesOf(o, ctx, true);
  const pair = had ? [] : missingPair(o, [...picksIn(o, D, store), o], D);
  const undo = store.togglePick(o.t, o.crn);
  if (had) toast(`${o.title} removed`, { label: 'Undo', onClick: undo });
  else {
    // What a screen reader hears; on screen the row and the week show it. A toast is used only when there is something to do next.
    const { lo, hi } = totals(withUnits(picksIn(o, D, store), store.get().plan[o.t]));
    announce([`Added ${o.title} to ${name}, now ${lo === hi ? lo : `${lo} to ${hi}`} units.`, ...before.map((n) => n.text + '.')].join(' '));
    if (pair.length) toast(`Added. It is taken together with its ${pairWord(pair)}.`, { label: pairAction(pair), onClick: () => addPair(o, pair, ctx) });
    else sayNext(o, ctx, said && undo);
  }
  onChange?.(o, !had);
}
export function paintAdd(btn, o, store, name, long) {
  const on = store.picksOf(o.t).includes(o.crn), n = store.schedLabel(o.t);
  btn.classList.toggle('is-on', on); if (long) btn.classList.toggle('primary', !on);
  const [does, where] = on ? ['Remove', `from ${n}`] : ['Add', `to ${n}`];
  btn.textContent = long ? `${does} ${where}` : does; btn.setAttribute('aria-label', long ? `${does} ${where}: ${name}` : `${does} ${name} ${where}`); // the name starts with the words on the button
}

// The classes on a schedule, in one table. On a phone each class becomes a small card (css/views/next.css).
export function classTable(list, { D, store, tones, onRemove, label = 'My classes' }) {
  wantSizes(); wantTexts(D); const td = (name, ...v) => h('td', { role: 'cell', 'data-label': name }, ...v), dash = () => h('span.muted', 'Not stated');
  const needs = (o) => { const el = h('span.classes-how'); el.refresh = () => { el.textContent = needWords(o); }; el.refresh(); if (o.en === 'clinic') track(el, { D, store }); return el; }; // a clinic's description arrives later
  const head = ['Class', 'Professor', 'Meets', 'Units', 'Exam or paper', 'Honors limit', 'Enrolled'];
  return h('table.classes', { role: 'table', 'aria-label': label },
    h('thead', { role: 'rowgroup' }, h('tr', { role: 'row' }, head.map((x) => h('th', { role: 'columnheader', scope: 'col' }, x)), onRemove && h('th.classes-x', { role: 'columnheader', scope: 'col' }, h('span.sr-only', 'Remove')))),
    h('tbody', { role: 'rowgroup' }, list.map((o) => { const l = honorsWords(o);
      return h('tr', { role: 'row' },
        h('th', { role: 'rowheader', scope: 'row' }, tones && h('i.classes-dot.week-t' + tones.get(o.g)), h('button.offer-title', { type: 'button', 'data-f': 'o' + o.crn, onClick: () => openOffering(o, { D, store }) }, o.title), o.t === D.next && o.en !== 'open' && needs(o)),
        td('Professor', o.prof.join(', ') || 'Not posted'), td('Meets', o.m.length ? meets(o.m).split('; ').map((x) => { const [, d, t] = /^(.*?) (\d.*)$/.exec(x); return h('span.classes-when', h('span', d), ' ', h('span', t)); }) : 'No set time'), td('Units', !o.u2 ? String(o.u) : onRemove ? unitPick(o, { D, store }, { 'data-f': 'u' + o.crn }) : `${o.u} to ${o.u2}`), td('Exam or paper', workOf(o) || h('span.muted', 'None')), td('Honors limit', l === 'Not stated' ? dash() : l),
        td('Enrolled', sizeText(o, D, '') || dash()),
        onRemove && h('td.classes-x', { role: 'cell' }, h('button.btn.icon-btn', { type: 'button', 'data-f': 'rm' + o.crn, 'aria-label': 'Remove ' + nameOf(o, D), onClick: () => onRemove(o) }, icon('x'))));
    })));
}
export const hasExam = (o) => !!(o.ex || o.exu || /^Exam/.test(o.ev ?? ''));
const SHORT = { month: 'short', day: 'numeric' };
export const examWhen = ({ ex: e }) => (!e ? 'Date not posted yet' : e.e ? `${date(e.s, SHORT)} to ${date(e.e, SHORT)}` : `${date(e.s)}${e.at >= 360 ? `, ${time(e.at)}` : ''}`);

// The details dialog comes with its own file. It is fetched while the browser is idle, so that it opens at once.
const details = () => Promise.all([import('./details.js'), loadAll()]).then(([m]) => m); // it lists the earlier terms too
export const openOffering = (o, ctx) => details().then((m) => m.openOffering(o, ctx)).catch((e) => { console.warn(e); toast('The details did not load. Check your connection and try again.'); });
