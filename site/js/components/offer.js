// What each page says about one offering, the rows of a schedule (classTable) and the full dialog (openOffering, in details.js).
import { h, icon, toast, dialog, mountIn, announce } from '../lib/dom.js';
import { meets, units, time, date, DAYS, ENROLL, termLabel, andList, sep, surnames, workWords, yaleDay } from '../lib/format.js';
import { loadDesc, loadAll } from '../lib/data.js';
import { curve } from '../lib/honors.js';
import { loadSizes, lastSize, lastWords, sizeWords } from '../lib/sizes.js';
import { TERM_DATES } from '../lib/dates.js';
import { clashesWith, examIssues, totals, withUnits, waitWords } from '../lib/schedule.js';
import { missingPre, missingPair, repeatOf, sameWords, halvesWith, YEARLONG } from '../lib/relations.js';
import { lineOf, otherHalf, wholeOf } from '../lib/filters.js';

const slugs = new WeakMap(); // D -> Map(name -> prof id)
const slugOf = (D, name) => { let m = slugs.get(D); if (!m) slugs.set(D, (m = new Map(D.profs.map((p) => [p.name, p.id])))); return m.get(name); };
export function profLinks(o, D) {
  if (!o.prof.length) return ['Professor not posted'];
  return o.prof.flatMap((n, i) => { const id = slugOf(D, n); return [sep(i, o.prof.length), id ? h('a', { href: '#/prof/' + encodeURIComponent(id) }, n) : n]; });
}
export const picksIn = (o, D, store) => store.picksOf(o.t).map((c) => D.offering.get(o.t + '-' + c)).filter(Boolean);

// The course title, plus professor and first meeting when the term has more than one section of it.
export function nameOf(o, D) {
  const many = D.byTerm.get(o.t).filter((x) => x.g === o.g).length > 1; if (!many) return o.title;
  return `${o.title} (${[o.prof.length ? surnames(o.prof) : `section ${o.sec}`, o.m[0] && `${DAYS[o.m[0][0]]} ${time(o.m[0][1])}`].filter(Boolean).join(', ')})`;
}
// Exam or paper for a line of facts. '' when there is neither.
export const workOf = (o) => { const w = workWords(o); return w === 'None' ? '' : w; };
// The Honors cap, for a line of facts. '' when the catalog does not say.
export const limitOf = (o) => curve(o).short;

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
/** The description of one of next term's classes, once they are loaded. */
export const textOf = (o) => texts?.[o.crn];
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
  const add = (x) => { if (!store.picksOf(x.t).includes(x.crn)) store.togglePick(x.t, x.crn); announce(`Added ${x.title}.`); const then = () => sayNext(o, ctx); x.u2 && !chosenUnits(x, store) ? askUnits(x, ctx, '', then) : then(); };
  if (pair.length === 1) return add(pair[0]);
  dialog(`Choose the ${pairWord(pair)}`, (close) => h('div.stack', h('p', `${o.title} is taken together with one of these.`),
    h('ul.offer-pairs', pair.map((x) => h('li', h('div.grow', h('strong', x.title), h('p.muted.small', `${andList(x.prof) || 'Professor not posted'}. ${meets(x.m)}. ${units(x)}`)),
      h('button.btn', { type: 'button', 'aria-label': `Add ${nameOf(x, D)}`, onClick: () => { close(); add(x); } }, 'Add'))))));
}
/** Another section of the same course that is on the schedule. Nobody takes a course twice in a term, so this one would take its place. */
const twinIn = (o, { D, store }) => { const l = picksIn(o, D, store); return l.some((x) => x.id === o.id) ? undefined : l.find((x) => x.g === o.g); };
/** The class whose place o takes when it is added: the one the student wants to replace, or the other section. */
export const swapFor = (o, ctx) => (o.t === ctx.D.next ? ctx.swap ?? twinIn(o, ctx) : undefined);
/** The classes that leave the schedule then: that class and its other half. */
const leaving = (o, ctx) => { const was = swapFor(o, ctx); return was && was.id !== o.id ? [was, ...halvesWith(was, picksIn(o, ctx.D, ctx.store))] : []; };
export function notesOf(o, ctx, all) { // all: also what matters only once a student looks closely
  const { D, store } = ctx;
  if (o.t !== D.next) return [];
  const s = store.get(), gone = leaving(o, ctx), others = picksIn(o, D, store).filter((x) => x.id !== o.id && x !== ctx.swap), mine = others.filter((x) => !gone.includes(x)), twin = others.some((x) => x.g === o.g), c = clashesWith(o, mine.filter((x) => x.g !== o.g)), was = repeatOf(o, s, D), exam = mine.find((x) => x.g !== o.g && examIssues([o, x]).some((e) => e.k === 'overlap')), pre = was || !all ? [] : missingPre(o, s, D);
  return [
    twin && { k: 'twin', text: 'Another section is on your schedule' },
    c.length > 0 && { k: 'clash', text: `Clashes with ${andList(c.map((x) => x.title))}` },
    exam && { k: 'exam', soft: true, text: `Its exam is at the same time as the one for ${exam.title}` },
    s.bids[o.t]?.status?.[o.crn] === 'out' && { k: 'missed', soft: true, text: 'You marked this class “Not in”' },
    was && { k: 'taken', text: sameWords(o.g, s, D) || `You took this in ${termLabel(was)}` },
    pre.length > 0 && { k: 'pre', soft: true, text: preText(o, pre, D) },
    all && o.yl && !D.group.get(o.g)?.yl && { k: 'yl', soft: true, text: YEARLONG },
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
  return h('select.input.unit-pick', { 'aria-label': `Units for ${nameOf(o, ctx.D)}`, ...props, onChange: (e) => setUnits(o, +e.target.value, ctx) }, h('option', { value: '' }, `${o.u} to ${o.u2} units`), unitChoices(o).map((n) => h('option', { value: String(n), selected: n === now }, unitWord(n))));
}
/** What a class that is not open to all needs next, in one line. '' when adding it is enough. phase: phaseFor() in lib/bids.js. own: its own last day to apply, when that is still ahead. */
export function nextFor(o, { id, dates }, how = enrollHow(o), own = null) {
  if (own) return `You can still apply, until ${date(own, { month: 'long', day: 'numeric' })}. The description says how.`;
  if (id === 'done' || !['limited', 'permission', 'clinic'].includes(o.en)) return '';
  const early = id === 'before' || id === 'bidding', add = dates.find((x) => x.id === 'adddrop'), day = (add.approx ? 'about ' : '') + date(add.start, { month: 'long', day: 'numeric' });
  if (o.en === 'limited') return early ? 'Seats are limited, so rank it high when you bid.' : `Bidding is over. Add it on Yale Hub ${id === 'adddrop' ? 'now' : `from ${day}`} if a seat is free.`;
  if (!early) return `Bidding is over. Ask ${o.en === 'clinic' ? 'the clinic' : 'the instructor'} if a place is still free.`;
  const permission = /permission/i.test(how), apply = /application/i.test(how);
  return permission || apply ? `${permission ? `Ask the instructor for permission${apply ? ', with an application,' : ''}` : 'Send the instructor an application'} and rank it when you bid.` : 'Its description on YLS:Courses says how to apply.';
}
/** Asked as soon as a class of 3 to 4 units is added, because the total depends on it. more: what else the class needs. then: what comes after an answer. */
function askUnits(o, ctx, more, then) {
  dialog('How many units?', (close) => { const done = (n) => { close(); if (n) { setUnits(o, n, ctx); announce(`${o.title}: ${unitWord(n)}.`); } then?.(); };
    return h('div.stack', h('p', `You can take ${o.title} for ${o.u} to ${o.u2} units.`), h('div.row', unitChoices(o).map((n) => h('button.btn', { type: 'button', onClick: () => done(n) }, unitWord(n))), h('button.btn.link', { type: 'button', onClick: () => done() }, 'Decide later')), more && h('p.muted', more)); });
}
/** Right after a class is added: how many units when there is a choice, and what it needs next. undo: given when the page may not show that it was added. */
async function sayNext(o, ctx, undo) {
  const { store } = ctx, at = location.hash, text = await import('../lib/bids.js').then((m) => { return nextFor(o, m.phaseFor(o.t, yaleDay()), undefined, m.stillOpen(o, texts?.[o.crn])); }, () => '');
  if (location.hash !== at || !store.picksOf(o.t).includes(o.crn)) return; // the student moved on
  if (o.u2 && o.t === ctx.D.next && !chosenUnits(o, store)) return askUnits(o, ctx, text);
  if (text || undo) toast(text ? `Added. ${text}` : `Added to ${store.schedLabel(o.t)}`, undo && { label: 'Undo', onClick: undo });
}

/** Adds both halves of a clinic, or takes both out. add: a half that is there already stays, and the other joins it. */
export function wholeToggle(x, ctx, add) {
  const { D, store, onChange } = ctx, t = x.t, o = lineOf(x, D), at = location.hash, both = [o, otherHalf(o, D)].map((y) => y.crn), have = store.picksOf(t), on = both.every((c) => have.includes(c)), out = on || !add, name = wholeOf(o, D).title;
  const undo = store.update('schedule', (s) => { const y = (s.sched[t] ??= store.schedOf(t, s)), l = y.list[y.active]; l.picks = out ? l.picks.filter((c) => !both.includes(c)) : [...new Set([...l.picks, ...both])]; });
  if (out) toast(`${name} removed, seminar and fieldwork${ctx.left?.() ?? ''}`, { label: 'Undo', onClick: undo });
  else import('../lib/bids.js').then((m) => nextFor(o, m.phaseFor(t, yaleDay()), undefined, m.stillOpen(o, texts?.[o.crn]))).catch(() => '').then((text) => { if (location.hash === at && store.picksOf(t).includes(o.crn)) toast(`Added, seminar and fieldwork.${text ? ` ${text}` : ''}`, { label: 'Undo', onClick: undo }); });
  onChange?.(o, !out);
}

/** Another section takes the place of the one on the schedule, in one step. */
async function swapSection(o, was, ctx) {
  const { D, store } = ctx, at = location.hash, [{ replace }, m] = await Promise.all([import('../lib/results.js'), import('../lib/bids.js')]); if (location.hash !== at || !picksIn(o, D, store).includes(was)) return;
  const undo = store.update('schedule', (s) => replace(s, D, was, [o, otherHalf(o, D)].filter(Boolean))), next = nextFor(o, m.phaseFor(o.t, yaleDay()), undefined, m.stillOpen(o, texts?.[o.crn])), who = surnames(o.prof) || `section ${o.sec}`;
  toast(`${o.title} is now with ${who}.${next ? ` ${next}` : ''}`, { label: 'Undo', onClick: undo }); ctx.onChange?.(o, true); if (o.u2 && !chosenUnits(o, store)) askUnits(o, ctx);
}

/** ctx.said: say it in words too, where the page may not show that the class was added. ctx.swap: the class whose place it takes, and ctx.swapped what follows then. */
export function toggle(o, ctx) {
  const { D, store, onChange, said } = ctx, had = store.picksOf(o.t).includes(o.crn); if (!had && ctx.swap) return ctx.swapped(o, ctx.swap);
  const twin = !had && swapFor(o, ctx); if (twin) return swapSection(o, twin, ctx);
  if (otherHalf(o, D)) return wholeToggle(o, ctx, !had);
  const name = store.schedLabel(o.t), before = had ? [] : notesOf(o, ctx, true);
  const pair = had ? [] : missingPair(o, [...picksIn(o, D, store), o], D);
  const undo = store.togglePick(o.t, o.crn);
  if (had) toast(`${o.title} removed${ctx.left?.() ?? ''}`, { label: 'Undo', onClick: undo });
  else {
    // What a screen reader hears; on screen the row and the week show it. A toast is used only when there is something to do next.
    const t = totals(withUnits(picksIn(o, D, store), store.get().plan[o.t], store.get().bids[o.t]?.status)), { lo, hi } = t;
    announce([`Added ${o.title} to ${name}, now ${lo === hi ? lo : `${lo} to ${hi}`} units${waitWords(t)}.`, ...before.map((n) => n.text + '.')].join(' '));
    const half = () => toast(`Added. It is taken together with its ${pairWord(pair)}.`, { label: pairAction(pair), onClick: () => addPair(o, pair, ctx) });
    if (pair.length) o.u2 && !chosenUnits(o, store) ? askUnits(o, ctx, '', half) : half();
    else { if (undo.from) toast(`Moved here from ${termLabel(undo.from)} in your plan.`, { label: 'Undo', onClick: undo }); sayNext(o, ctx, said && !undo.from && undo); }
  }
  onChange?.(o, !had);
}
export function paintAdd(btn, o, store, name, long, swap) { // swap: the class whose place it would take (swapFor)
  const on = store.picksOf(o.t).includes(o.crn), n = store.schedLabel(o.t);
  btn.classList.toggle('is-on', on); if (long) btn.classList.toggle('primary', !on);
  if (!on && swap) { const was = swap.g === o.g ? `${surnames(swap.prof) || 'the other'}’s section` : swap.title; btn.textContent = long ? `Swap with ${was}` : 'Swap'; btn.setAttribute('aria-label', long ? `Swap with ${was}: ${name}` : `Swap ${was} for ${name}`); return; }
  const [does, where] = on ? ['Remove', `from ${n}`] : ['Add', `to ${n}`];
  btn.textContent = long ? `${does} ${where}` : does; btn.setAttribute('aria-label', long ? `${does} ${where}: ${name}` : `${does} ${name} ${where}`); // the name starts with the words on the button
}

export const hasExam = (o) => !!(o.ex || o.exu || /^Exam/.test(o.ev ?? ''));
const SHORT = { month: 'short', day: 'numeric' }, FAR = { month: 'long', day: 'numeric' };
export const examWhen = ({ ex: e }) => (!e ? 'Date not posted yet' : e.e ? `${date(e.s, SHORT)} to ${date(e.e, SHORT)}` : `${date(e.s)}${e.at >= 360 ? `, ${time(e.at)}` : ''}`);
/** "Exam Fri, May 7, 9:00 AM", "Exam May 5 to May 19, you choose the day", "Paper". */
export const examLine = (o) => (hasExam(o) ? `Exam${o.ex ? ' ' : ', '}${o.ex ? examWhen(o) : 'date not posted yet'}${o.ex?.e ? ', you choose the day' : ''}${/paper option/i.test(o.ev) ? ', or a paper' : /and paper/i.test(o.ev) ? ', and a paper' : ''}` : workOf(o) || 'No exam or paper');
/** The order of a schedule's rows: exams as they happen, those without a date, then the classes that have none. */
export const byExam = (list) => { const key = (o) => (o.ex ? `0${o.ex.s}${String(o.ex.at ?? 9999).padStart(4, '0')}` : hasExam(o) ? '1' : '2'); return [...list].sort((a, b) => key(a).localeCompare(key(b))); };
/** "Exam period: May 5 to 19", when the schedule has an exam. */
export function examPeriod(list) { const [a, b] = (list.some(hasExam) && TERM_DATES[list[0].t]?.exams) || []; return a ? `Exam period: ${date(a, FAR)} to ${a.slice(0, 7) === b.slice(0, 7) ? +b.slice(8) : date(b, FAR)}` : ''; }

/** The classes of a schedule as they stand in a list: a clinic whose seminar and fieldwork are both there is one. */
export const asLines = (list, D) => list.filter((o) => { const s = lineOf(o, D); return s === o || !list.includes(s); });
// The classes on a schedule, a calm row each: what the week above does not say. step: (o) -> what it still needs, if anything. seat: (o) -> the student's answer to whether they are in.
export function classTable(list, { D, store, tones, onRemove, step, seat, chosen, label = 'My classes' }) { // chosen: [{crn, u}], the units someone else takes them for
  wantSizes(); wantTexts(D); const hit = new Set(examIssues(list).filter((e) => e.k === 'overlap').flatMap((e) => [e.a.id, e.b.id]));
  return h('ul.classes' + (seat ? '.has-seats' : ''), { role: 'list', 'aria-label': label }, asLines(list, D).map((o) => {
    const f = otherHalf(o, D), two = list.includes(f), whole = two ? wholeOf(o, D) : o, todo = step?.(o), open = onRemove ? [o, two && f].filter((x) => x?.u2) : [];
    const how = [two && 'Seminar and fieldwork', ['permission', 'limited'].includes(o.en) && needWords(o), whole.req.includes('nodrop') && 'cannot drop once enrolled'].filter(Boolean).join(', ');
    const said = (...l) => { const whole = l.pop(), us = withUnits(l.filter(Boolean), chosen), sum = (k) => us.reduce((n, x) => n + (x[k] ?? x.u), 0); return units(chosen ? { u: sum('u'), u2: sum('u2') > sum('u') ? sum('u2') : 0 } : whole).replace('–', ' to '); };
    return h('li', h('i.classes-dot.week-t' + tones.get(o.g)),
      h('div.classes-name', h('button.offer-title', { type: 'button', 'data-f': 'o' + o.crn, onClick: () => openOffering(o, { D, store }) }, whole.title), h('p', (andList(o.prof) || 'Professor not posted') + (whole.m.length ? '' : ', no set time'), h('span.classes-crn', `. CRN ${[o, two && f].filter(Boolean).map((x) => x.crn).join(' and ')}`)), how && h('p.classes-how', how[0].toUpperCase() + how.slice(1))),
      h('div.classes-u', open.length ? open.map((x) => unitPick(x, { D, store }, { 'data-f': 'u' + x.crn })) : said(o, two && f, whole)),
      h('div.classes-exam', h('span' + (hit.has(o.id) ? '.is-clash' : ''), examLine(o))),
      h('div.classes-size', h('span', lastWords(o, D) || seats(o)), todo && h('p.classes-do', todo)), seat && h('div.classes-seat', seat(o)), onRemove && h('div.classes-x', h('button.btn.icon-btn', { type: 'button', 'data-f': 'rm' + o.crn, 'aria-label': 'Remove ' + (two ? whole.title : nameOf(o, D)), onClick: () => onRemove(o) }, icon('x'))));
  }));
}

// The details dialog comes with its own file. It is fetched while the browser is idle, so that it opens at once.
const details = () => Promise.all([import('./details.js'), loadAll()]).then(([m]) => m); // it lists the earlier terms too
let wanted = 0; // the class asked for last. The first time the file takes a moment, and by then the student may have pressed another, or left the page
export const openOffering = (o, ctx) => { const my = ++wanted, page = () => location.hash.split('/')[1], at = page(); return details().then((m) => my === wanted && page() === at && m.openOffering(o, ctx)).catch((e) => { console.warn(e); toast('The details did not load. Try again.'); }); };
/** Two classes that cannot both stay: the student keeps one. */
export const openClash = (a, b, ctx) => details().then((m) => m.openClash(a, b, ctx)).catch((e) => { console.warn(e); toast('This did not load. Try again.'); });
