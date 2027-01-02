// What each page says about one offering, the rows of a schedule (classTable) and the full dialog (openOffering, in details.js).
import { h, icon, toast, dialog, announce, styled, clearToast, ignoreSecond } from '../lib/dom.js';
import { meets, ownLine, units, time, date, days, DAYS, ENROLL, wayWord, termLabel, andList, sep, stop, surnames, workWords, yaleDay, doubtsOf, UNREAD } from '../lib/format.js';
import { loadDesc, loadAll, descNow } from '../lib/data.js';
import { loadSizes, lastSize, roomWords, sizeWords } from '../lib/sizes.js';
import { TERM_DATES, termOver } from '../lib/dates.js';
import { choosesDay, examSays, examIssues, examsOf, hasExam, totals, unitSum, waitWords, withUnits } from '../lib/schedule.js';
import { missingPair, lineOf, otherHalf, wholeOf, howIn } from '../lib/halves.js';
export { howIn };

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
  return `${o.title} (${[o.prof.length ? surnames(o.prof) : `section ${o.sec}`, o.m[0]?.[0] > 0 && `${DAYS[o.m[0][0]]} ${time(o.m[0][1])}`].filter(Boolean).join(', ')})`;
}
// Exam or paper for a line of facts. '' when there is neither.
export const workOf = (o) => { const w = workWords(o); return w === 'None' ? '' : w; };

// ---- actual enrollment of the last time a class ran (lib/sizes.js). Until it arrives, and for a new class, we show seats.
let asked = false;
export function wantSizes() { if (asked || typeof window === 'undefined') return; asked = true; addEventListener('sizes-changed', refreshAll); loadSizes(); }
const seats = (o) => (o.cap ? `${o.cap} seat${o.cap === 1 ? '' : 's'}` : '');
export function sizeText(o, D, word = ' enrolled') { // "73 enrolled in Fall 2025 with Romano"
  const s = lastSize(o, D); return s ? sizeWords(s, word) : seats(o);
}
// ---- how to get into a clinic or project. The catalog gives these no enrollment type, but the description often says.
let fetching = false, C = null; // C: lib/catches.js, which the first screen does without
/** Brings lib/catches.js. Once it is here, the lists of a schedule say how one gets into each class. */
export const withCatches = () => import('../lib/catches.js').then((m) => (C = m));
function wantTexts(D) {
  if (fetching || typeof window === 'undefined' || navigator.connection?.saveData) return; fetching = true;
  const get = () => details().catch(() => {}) && loadDesc(D.next).then(() => { refreshAll(); dispatchEvent(new Event('sizes-changed')); }).catch(() => { fetching = false; });
  window.requestIdleCallback ? requestIdleCallback(get, { timeout: 4000 }) : setTimeout(get, 1500);
}
/** The description of one of next term's classes, once they are loaded. */
export const textOf = (o) => descNow(o.t)?.[o.crn];
/** How to enroll, short enough for a table: "Limited", "Permission and application". */
export function enrollHow(o, html = textOf(o)) {
  if (o.en !== 'clinic') return wayWord(o.en);
  if (html === undefined && !descNow(o.t)) return ENROLL.clinic;
  const t = howIn(html); return /permission/.test(t) ? `Permission${/application/.test(t) ? ' and application' : ''}` : /application/.test(t) ? 'Application' : 'Ask the clinic';
}
/** The other half of a clinic, in one word. */
export const pairWord = (l) => (/fieldwork/i.test(l[0].title) ? 'fieldwork' : 'seminar');
export const pairAction = (l) => `${l.length === 1 ? 'Add' : 'Choose'} ${pairWord(l)}`;
// Adds the other half of a clinic. When several sections would do, the student chooses one.
export function addPair(o, pair, ctx) {
  const { D, store } = ctx;
  const add = (x) => { if (!store.picksOf(x.t).includes(x.crn)) store.togglePick(x.t, x.crn); announce(`Added ${x.title}.`); const then = () => sayNext(o, ctx); x.u2 && !chosenUnits(x, store) ? askUnits(x, ctx, '', then) : then(); };
  if (pair.length === 1) return add(pair[0]);
  dialog(`Choose the ${pairWord(pair)}`, (close) => h('div.stack', h('p', `${o.title} is taken together with one of these.`),
    h('ul.offer-pairs', pair.map((x) => h('li', h('div.grow', h('strong', x.title), h('p.muted.small', `${stop(andList(x.prof) || 'Professor not posted')} ${meets(x.m)}. ${units(x)}`)),
      h('button.btn', { type: 'button', 'aria-label': `Add ${nameOf(x, D)}`, onClick: () => { close(); add(x); } }, 'Add'))))));
}
/** Another section of the same course that is on the schedule. Nobody takes a course twice in a term, so this one would take its place. */
const twinIn = (o, { D, store }) => { const l = picksIn(o, D, store); return l.some((x) => x.id === o.id) ? undefined : l.find((x) => x.g === o.g); };
/** The class whose place o takes when it is added: the one the student wants to replace, or the other section. */
export const swapFor = (o, ctx) => (o.t === ctx.D.next ? ctx.swap ?? twinIn(o, ctx) : undefined);
// Rows keep themselves current: one store subscription refreshes every row still in memory.
const live = new Set(); let subscribed = false;
const refreshAll = () => { for (const r of live) { const el = r.deref(); el ? el.refresh() : live.delete(r); } };
export function track(el, { D, store }) { live.add(new WeakRef(el)); wantSizes(); wantTexts(D); if (!subscribed) { subscribed = true; store.subscribe((_, what) => { if (what !== 'filters' && what !== 'note') refreshAll(); }); } }

// ---- a class of 2 to 3 units: how many the student takes it for. Kept in the plan, where the totals read it (withUnits in lib/schedule.js).
const chosenUnits = (o, store) => store.get().plan[o.t]?.find((e) => e.crn === o.crn)?.u;
const unitChoices = (o) => Array.from({ length: Math.floor(o.u2 - o.u) + 1 }, (_, i) => o.u + i), unitWord = (n) => `${n} unit${n === 1 ? '' : 's'}`;
const setUnits = async (o, n, { D, store }) => { const [{ edit }, P] = await Promise.all([import('../lib/nextterm.js'), import('../lib/planops.js')]); store.update('units', P.bothTerms(D, (s) => edit(s, o.t, D, (l) => { const e = l.find((x) => x.crn === o.crn); if (e) n ? (e.u = n) : delete e.u; }), edit)); };
export function unitPick(o, ctx, props) {
  const now = chosenUnits(o, ctx.store);
  return h('select.input.unit-pick', { 'aria-label': `Units for ${nameOf(o, ctx.D)}`, ...props, onChange: (e) => setUnits(o, +e.target.value, ctx) }, h('option', { value: '' }, `${o.u} to ${o.u2} units`), unitChoices(o).map((n) => h('option', { value: String(n), selected: n === now }, unitWord(n))));
}
/** What a class that is not open to all needs next, in one line. '' when adding it is enough. phase: phaseFor() in lib/bids.js. own: its own last day to apply, when that is still ahead. */
export function nextFor(o, { id, add }, how = enrollHow(o), own = null) {
  if (own) return `You can still apply, until ${date(own, { month: 'long', day: 'numeric' })}. The description says how.`;
  if (id === 'done' || !['limited', 'permission', 'clinic'].includes(o.en)) return '';
  const early = id === 'before' || id === 'bidding'; if (id === 'unknown') return o.en === 'limited' ? 'Seats are limited.' : 'Its description says how to apply.';
  if (o.en === 'limited') return early ? 'Seats are limited, so rank it high when you bid.' : `Bidding is over. You can add it ${id === 'adddrop' ? 'now' : add ? `from ${date(add[0], { month: 'long', day: 'numeric' })}` : 'in add/drop'} if a seat is free.`;
  if (!early) return `Bidding is over. Ask ${o.en === 'clinic' ? 'the clinic' : 'the professor'} if a place is still free.`;
  const permission = /permission/i.test(how), apply = /application/i.test(how);
  return permission || apply ? `${permission ? `Ask the professor for permission${apply ? ', with an application,' : ''}` : 'Send the clinic an application'} and rank it when you bid.` : 'Its description says how to apply.';
}
/** Asked as soon as a class of 3 to 4 units is added, because the total depends on it. more: what else the class needs. then: what comes once the window is closed, with an answer or without: a message before it would go as it opens, and its Undo with it. */
function askUnits(o, ctx, more, then) {
  let saved, at = location.hash, box; dialog('How many units?', (close) => { const done = (n) => { if (n) { saved = setUnits(o, n, ctx); announce(`${o.title}: ${unitWord(n)}.`); } close(); };
    return (box = h('div.stack', h('p', `You can take ${o.title} for ${o.u} to ${o.u2} units.`), h('div.row', unitChoices(o).map((n) => h('button.btn', { type: 'button', onClick: () => done(n) }, unitWord(n))), h('button.btn.link', { type: 'button', onClick: () => done() }, 'Decide later')), more && h('p.muted', more))); });
  if (then) box.closest('dialog').addEventListener('close', async () => { await saved; if (location.hash === at && ctx.store.picksOf(o.t).includes(o.crn)) then(); });
}
/** What a class needs next, for the message after it was added. */
const nextText = (o, { D, store }) => Promise.all([import('../lib/bids.js'), withCatches()]).then(([m, c]) => { if (m.phaseFor(o.t, yaleDay()).id === 'done') return m.stageLine(o.t, yaleDay()); const w = c.wayOf(o, { D, state: store.get() }); return w?.k === 'only' ? `${w.text}, so ask the ${o.en === 'clinic' ? 'clinic' : 'professor'} first.` : nextFor(o, m.phaseFor(o.t, yaleDay()), undefined, m.stillOpen(o, textOf(o))); }).catch(() => '');
/** What the schedule holds now, in units. */
const unitsNow = (o, { D, store }) => { const { plan, bids } = store.get(), t = totals(withUnits(picksIn(o, D, store), plan[o.t], bids[o.t]?.status), plan[o.t]); return unitSum(t) + waitWords(t); };
/** Right after a class is added: how many units when there is a choice, and what it needs next. undo: given when the page may not show that it was added. first: what else the change did, said before the rest. One message says it all, because a second one would take its place, and its Undo with it. */
async function sayNext(o, ctx, undo, first) {
  const { store } = ctx, at = location.hash, text = await nextText(o, ctx), back = undo && { label: 'Undo', onClick: undo }, added = () => `Added to ${store.schedLabel(o.t)}, now ${unitsNow(o, ctx)}`;
  if (location.hash !== at || !store.picksOf(o.t).includes(o.crn)) return; // the student moved on
  if (o.u2 && o.t === ctx.D.next && !chosenUnits(o, store)) return askUnits(o, ctx, text, undo && (() => toast(first || added(), back)));
  if (text || undo) toast(first ? [first, text].filter(Boolean).join(' ') : text ? `Added, now ${unitsNow(o, ctx)}. ${text}` : added(), back);
}

/** Adds both halves of a clinic, or takes both out. add: a half that is there already stays, and the other joins it. */
export function wholeToggle(x, ctx, add) {
  const { D, store, onChange } = ctx, t = x.t, o = lineOf(x, D), at = location.hash, both = [o, otherHalf(o, D)].map((y) => y.crn), have = store.picksOf(t), on = both.every((c) => have.includes(c)), out = on || !add, name = wholeOf(o, D).title;
  const undo = store.update('schedule', (s) => { const y = (s.sched[t] ??= store.schedOf(t, s)), l = y.list[y.active]; l.picks = out ? l.picks.filter((c) => !both.includes(c)) : [...new Set([...l.picks, ...both])]; if (out) store.offSeat(s, t, both); });
  if (out) toast(`${name} removed, seminar and fieldwork${ctx.left?.() ?? ''}`, { label: 'Undo', onClick: undo });
  else nextText(o, ctx).then((text) => { if (location.hash === at && store.picksOf(t).includes(o.crn)) toast(`Added, seminar and fieldwork.${text ? ` ${text}` : ''}`, { label: 'Undo', onClick: undo }); });
  onChange?.(o, !out);
}

/** Another section takes the place of the one on the schedule, in one step. */
async function swapSection(o, was, ctx) {
  const { D, store } = ctx, at = location.hash, [{ replace }, next] = await Promise.all([import('../lib/results.js'), nextText(o, ctx)]); if (location.hash !== at || !picksIn(o, D, store).includes(was)) return;
  const undo = store.update('schedule', (s) => replace(s, D, was, [o, otherHalf(o, D)].filter(Boolean))), who = surnames(o.prof) || `section ${o.sec}`;
  const now = `${o.title} is now with ${who}`, say = () => toast(`${now}.${next ? ` ${next}` : ''}`, { label: 'Undo', onClick: undo, what: now }); ctx.onChange?.(o, true); o.u2 && !chosenUnits(o, store) ? askUnits(o, ctx, '', say) : say();
}

/** ctx.said: say it in words too, where the page may not show that the class was added. ctx.swap: the class whose place it takes, and ctx.swapped what follows then. */
export function toggle(o, ctx) {
  const { D, store, onChange, said } = ctx, was = structuredClone(store.get()), { start } = was.profile, had = store.picksOf(o.t).includes(o.crn); if (!had && ctx.swap) return ctx.swapped(o, ctx.swap);
  clearToast(); // what it says is about the change before this one, and so is its Undo
  const twin = !had && swapFor(o, ctx); if (twin) return swapSection(o, twin, ctx);
  if (otherHalf(o, D)) return wholeToggle(o, ctx, !had);
  const name = store.schedLabel(o.t), before = had ? null : withCatches().then((m) => m.notesOf(o, ctx, true).filter((x) => x.k !== 'pair'), () => []);
  const pair = had ? [] : missingPair(o, [...picksIn(o, D, store), o], D);
  const undo = store.togglePick(o.t, o.crn); ignoreSecond(350); if (store.picksOf(o.t).includes(o.crn) === had) return; // refused: this page is out of date
  if (had) toast(`${o.title} removed${ctx.left?.() ?? ''}`, { label: 'Undo', onClick: undo });
  else {
    // What a screen reader hears; on screen the row and the week show it. A toast is used only when there is something to do next.
    const sum = unitsNow(o, ctx), at = location.hash, moved = undo.from && `Moved here from ${termLabel(undo.from)} in your plan.`;
    before.then((l) => announce([`Added ${o.title} to ${name}, now ${sum}.`, ...l.map((n) => n.text + '.')].join(' ')));
    const over = start && o.gm !== 1 ? import('./reqs.js').then(({ reopened, reqsView }) => reopened(reqsView(was, D).items, reqsView(store.get(), D).items)).catch(() => '') : ''; // too many credit/fail units: said when it happens
    Promise.resolve(over).then((open) => {
      if (location.hash !== at || !store.picksOf(o.t).includes(o.crn)) return; const first = [moved, open].filter(Boolean).join(' ');
      if (!pair.length) return sayNext(o, ctx, (said || undo.also || first) && undo, first);
      const go = { label: pairAction(pair), onClick: () => addPair(o, pair, ctx) }, half = () => toast([moved || 'Added.', `It is taken together with its ${pairWord(pair)}.`, open].filter(Boolean).join(' '), first ? { label: 'Undo', onClick: undo, more: go } : go);
      o.u2 && !chosenUnits(o, store) ? askUnits(o, ctx, '', half) : half();
    });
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

export { hasExam };
const SHORT = { month: 'short', day: 'numeric' };
/** One exam, {ex}, in words: its day, or its days. An hour only where the day is fixed. */
export const examWhen = ({ ex: e, exn, exo, t }) => (!e ? (exn ? 'We have no date. Check YLS:Courses' : t && termOver(t) ? 'Date not listed' : 'Date not posted yet') : exo ? `${examWhen({ ex: e })} (as of ${date(exo, SHORT)}, so check YLS:Courses)` : e.e ? days(e.s, e.e, SHORT) : `${date(e.s)}${e.at >= 360 && !choosesDay({ ex: e }) ? `, ${time(e.at)}` : ''}`);
/** "Exam Fri, May 7, 9:00 AM", "Exam May 5 to May 19, you choose the day", "Paper". how(o): what else to say of each exam. */
export const examLine = (o, { how = () => '' } = {}) => (hasExam(o) ? `Exam${o.ex ? ' ' : ', '}${o.ex ? examWhen(o) : o.exn ? 'but we have no date, so check YLS:Courses' : o.t && termOver(o.t) ? 'date not listed' : 'date not posted yet'}${examSays(o)}${how(o)}${examsOf(o).slice(0, -1).map((ex) => `, and an earlier one ${examWhen({ ex })}${examSays({ ex })}${how({ ex })}`).join('')}${/paper option/i.test(o.ev) ? ', or a paper' : /and paper/i.test(o.ev) ? ', and a paper' : /and short/i.test(o.ev) ? ', and short papers' : ''}` : workOf(o) || 'No exam or paper listed');
/** The order of a schedule's rows: exams as they happen, those without a date, then the classes that have none. */
export const byExam = (list) => { const key = (o) => (o.ex ? `0${o.ex.s}${String(o.ex.at ?? 9999).padStart(4, '0')}` : hasExam(o) ? '1' : '2'); return [...list].sort((a, b) => key(a).localeCompare(key(b))); };
/** "Exam period: May 5 to 19", when the schedule has an exam. */
export function examPeriod(list, write = []) { const [a, b] = (list.some((o) => hasExam(o) && !write.includes(o.crn)) && TERM_DATES[list[0].t]?.exams) || []; return a ? `Exam period: ${days(a, b)}` : ''; }

/** The classes of a schedule as they stand in a list: a clinic whose seminar and fieldwork are both there is one. */
export const asLines = (list, D) => list.filter((o) => { const s = lineOf(o, D); return s === o || !list.includes(s); });
// The classes on a schedule, a calm row each: what the week above does not say. step: (o) -> what it still needs, if anything. seat: (o) -> the student's answer to whether they are in.
export function classTable(list, { D, store, tones, onRemove, step, seat, chosen, look, paper, label = 'My classes' }) { // chosen: [{crn, u}], the units someone else takes them for. paper: the classes where the student writes the paper, not the exam
  wantSizes(); wantTexts(D); const hit = new Set(examIssues(list, paper).filter((e) => e.k === 'overlap').flatMap((e) => [e.a.id, e.b.id]));
  return h('ul.classes' + (seat ? '.has-seats' : ''), { role: 'list', 'aria-label': label }, asLines(list, D).map((o) => {
    const f = otherHalf(o, D), two = list.includes(f), whole = two ? wholeOf(o, D) : o, todo = step?.(o), open = onRemove ? [o, two && f].filter((x) => x?.u2) : [];
    const how = [...((o.t >= D.next && C?.rowSays(o, store.get(), D, onRemove)) || []), whole.gm === 3 && 'credit/fail', C?.noExp(o) && 'does not count as experiential', whole.req.includes('nodrop') && 'cannot be dropped'].filter(Boolean).join(', ');
    const walk = onRemove && C?.rowWalk(o, store.get(), D);
    const doubt = [...new Set([o, two && f].filter(Boolean).flatMap(doubtsOf))], unread = [o, two && f].some((x) => x?.unk?.length) && UNREAD;
    const said = (...l) => { const whole = l.pop(), us = withUnits(l.filter(Boolean), chosen), known = us.every((x) => x.u != null), sum = (k) => us.reduce((n, x) => n + (x[k] ?? x.u), 0); return units(chosen && known ? { u: sum('u'), u2: sum('u2') > sum('u') ? sum('u2') : 0 } : known ? whole : { u: null }).replace('–', ' to '); };
    return h('li', h('i.classes-dot.week-t' + tones.get(o.g)),
      h('div.classes-name', h('button.offer-title', { type: 'button', 'data-f': 'o' + o.crn, onClick: () => openOffering(o, { D, store, look }) }, whole.title), h('p', ((who) => (whole.m.length ? `${stop(who)} ` : `${who}, no set time `))(andList(o.prof) || 'Professor not posted'), whole.m.length > 0 && meets(whole.m).split('; ').map((x, i, l) => [h('span.classes-when', x + (i < l.length - 1 ? ';' : ''), i === l.length - 1 && h('span.classes-crn', '.')), ' ']), h('span.classes-crn', `CRN ${[o, two && f].filter(Boolean).map((x) => x.crn).join(' and ')}`)), o.own && h('p.classes-how', ownLine(o)), (two || how || walk) && h('p.classes-how', [two && 'Seminar and fieldwork', how && how[0].toUpperCase() + how.slice(1), walk].filter(Boolean).join('. ')), doubt.length > 0 && h('p.classes-how', doubt.join('. ') + '.'), unread && h('p.classes-how', unread)),
      h('div.classes-u', open.length ? open.map((x) => unitPick(x, { D, store }, { 'data-f': 'u' + x.crn })) : said(o, two && f, whole)),
      h('div.classes-exam', h('span' + (hit.has(o.id) ? '.is-clash' : ''), examLine(o).replace(/(\w+)( \d+ to )\1 /, '$1$2'))), // "May 5 to 19"
      h('div.classes-size', h('span', roomWords(o, D) || seats(o)), todo && h('p.classes-do', todo)), seat && h('div.classes-seat', seat(o)), onRemove && h('div.classes-x', h('button.btn.icon-btn', { type: 'button', 'data-f': 'rm' + o.crn, 'aria-label': 'Remove ' + (two ? whole.title : nameOf(o, D)), onClick: () => onRemove(o) }, icon('x'))));
  }));
}

// The details dialog comes with its own file. It is fetched while the browser is idle, so that it opens at once.
const details = () => Promise.all([import('./details.js'), loadAll(), styled()]).then(([m]) => m); // it lists the earlier terms too
let wanted = 0; // the class asked for last. The first time the file takes a moment, and by then the student may have pressed another, or left the page
export const openOffering = (o, ctx) => { const my = ++wanted, page = () => location.hash.split('/')[1], at = page(); return details().then((m) => my === wanted && page() === at && m.openOffering(o, ctx)).catch((e) => { console.warn(e); toast('The details did not load. Check your connection, then reload the page.'); }); };
/** Two classes that cannot both stay: the student keeps one. */
export const openClash = (a, b, ctx) => details().then((m) => m.openClash(a, b, ctx)).catch((e) => { console.warn(e); toast('This did not load. Check your connection, then reload the page.'); });
