// "Courses": one page, two views. next: the classes of the coming term, to add to the schedule. long: every course in
// the years we cover, to save or add to the plan. Each view keeps its own search and filters while the page stays open.
import { h, icon, announce, mountIn, dialog, toast } from '../lib/dom.js';
import { andList, DAYS, meets, units, termLabel, lastName, surnames, nextTermCode, seasonOf, sep, chance } from '../lib/format.js';
import { makeSearch, smallSays, subjectOf, norm, DOMAINS } from '../lib/search.js';
import { timesControl, timeWords } from '../components/times.js';
import { counts as countsAs, NONE, COUNTS, SIZES, bucket, PARTS, PART, partOfCourse, otherHalf, lineOf, wholeOf, waysIn, askedFor, keeps, byTitle, bySize, countFilters, keepsFree, offOf, EARLIEST, LATEST } from '../lib/filters.js';
import { toAddress, fromAddress, afterLink } from '../lib/address.js';
import { LONG, MANY, longFilters, studentsAYear, countsFor, inSeason, seasonFor, whenOf, typicalSize, workNow, lastMet, metFree } from '../lib/longfilters.js';
import { missed, offYear, recordOf, regularity, regularWords, runsWords, unitSpan } from '../lib/regular.js';
import { curve } from '../lib/honors.js';
import { gradeWords } from '../lib/grading.js';
import { n, totals, withUnits, unitLine, clashesWith, conflicts } from '../lib/schedule.js';
import { recentSizes, sizeRange, whoIn, sizeBrief, OTHERS } from '../lib/usual.js';
import { loadSizes, sizesLoaded, sizesNote, sizesOld, lastSize, recentSize, sizeOf, sizeWords } from '../lib/sizes.js';
import { profId } from '../lib/profhist.js';
import { HIGH, standing, whereInPlan, halfOf, fullName, fullUnits, yearUnits } from '../lib/planops.js';
import { wayTag, askNow } from '../lib/bids.js';
import { vlist, invalidateRows } from '../components/vlist.js';
import { onlyIf, planButton, planWords, sayEnrolled } from '../components/addplan.js';
import { KIND_LINE, ownMatches, UNDECIDED } from '../lib/own.js';
import { openCourse, follow, markOpen, asksFirst, sameNeed } from '../components/coursepane.js';
import { ticks } from '../components/ticks.js';
import { loadDesc } from '../lib/data.js';

const has = (o, k) => (o.req ?? []).includes(k);

// Fieldwork, directed research and the like go with another class or are arranged with a professor, so they come after the classes one chooses from (as in lib/filters.js).
/** "Schedule A: 9 units of at least 12". No name when there is only one schedule. */
export const barLine = (t, name) => (name ? name + ': ' : '') + unitLine(t).join('').replace(/^N/, name ? 'n' : 'N');

// Names, each a link to the professor's page.
const profLinks = ({ prof }, D) => (!prof.length ? 'Professor not posted' : prof.map((p, i) => { const id = profId(p, D); return [sep(i, prof.length), D.prof.has(id) ? h('a', { href: '#/prof/' + encodeURIComponent(id) }, p) : p]; }));

// ---- all years: what each course says about itself, worked out once
const cache = new WeakMap();
/** When to expect it. A posted class is a fact, and the row names its professors; anything else is our estimate, and says so. season: 'fall' or 'spring' when the student asked for those terms. */
export function expectWords(g, terms, D, season) {
  const a = nextTermCode(D.next), ahead = [a, nextTermCode(a)], skips = ahead.find((t) => g.off?.length > 1 && offYear(g, t, D)), odds = (t) => (t === skips ? 0 : g.fc?.[seasonOf(t)] ?? 0), likely = ahead.filter((t) => odds(t) >= 0.5), asked = ahead.find((t) => seasonOf(t) === season && odds(t) >= 0.25), best = asked ?? likely[0] ?? (odds(ahead[1]) > odds(a) ? ahead[1] : a);
  if (terms.has(D.next)) return [termLabel(D.next), asked ? `${chance(odds(asked)).toLowerCase()} ${termLabel(asked)}, our estimate` : skips ? `may skip ${termLabel(skips)}, our estimate` : ''];
  return odds(best) >= 0.25 ? [`${chance(odds(best))} ${termLabel(best)}`, 'our estimate'] : [skips ? `May skip ${termLabel(skips)}` : 'Not expected soon', 'our estimate'];
}
function courseIndex(D) {
  if (cache.has(D)) return cache.get(D);
  const recent = D.terms.map((t) => t.code).sort(), last = recent.slice(-8);
  const rows = D.groups.map((g) => {
    const terms = new Set(g.off.map((o) => o.t)), latest = g.off.at(-1), on = last.filter((c) => terms.has(c));
    return { key: g.id, g, terms, latest, n: on.length, first: has(latest, 'first'),
      part: partOfCourse(g.title, g.off) };
  });
  // A clinic is one line: its fieldwork is found under its seminar, and goes into the plan with it.
  const byId = new Map(rows.map((r) => [r.key, r])), under = (r) => /fieldwork/i.test(r.g.title) && halfOf(r.key, D); for (const r of rows) if (under(r)) byId.set(r.key, byId.get(under(r).id));
  const index = { rows: rows.filter((r) => !under(r)), codes: recent, search: makeSearch(D), byId };
  cache.set(D, index); return index;
}
// Links such as #/courses/exp come from a degree requirement and open the list with that filter on.
const NEEDS = { ...Object.fromEntries(Object.keys(COUNTS).map((k) => [k, { req: [k] }])), writing: { work: ['paper'] } };
const ethics = (r) => !r.part && /ethics|professional responsib|legal profession\b/i.test(r.g.title);

// Saturday only when a class meets then.
const freeDays = (all) => (all.some((o) => o.m.some((m) => m[0] > 5)) ? [1, 2, 3, 4, 5, 6, 7] : [1, 2, 3, 4, 5]);

const DOMAIN = ['dom', 'Domain type', 'set', DOMAINS, 'Any domain'];
/** The days and the hours are one control and three filters. tail: said after the words of a chip. */
const timeGroups = (all, legend, tail = '') => [['off', legend, 'times', freeDays(all).map((d) => [d, DAYS[d], timeWords.off(d) + tail])], ['from', '', 'part', EARLIEST.map((m) => [m, '', timeWords.from(m) + tail])], ['until', '', 'part', LATEST.map((m) => [m, '', timeWords.until(m) + tail])]];
/** A course that was searched for by its whole name and does not run next term: "property" in a spring, which finds only its neighbors. */
export function notNow(q, D) {
  const clean = (t) => norm(t).replace(/ law$/, ''), t = clean(q), g = t && [...D.group.values()].find((x) => clean(x.title) === t); if (!g || !g.off.length || g.off.some((o) => o.t === D.next)) return null;
  const often = regularWords(g, D); return { title: g.title, text: `Not offered in ${termLabel(D.next)}${often ? `. ${often}` : ''}`, href: `#/course/${encodeURIComponent(g.id)}` };
}

// Remembered while the page stays open, for each view on its own. came: the link that brought the student here, {set, before, hash}, until they come back another way.
const kept = { came: {}, q: { next: '', long: '' }, next: { ...NONE }, long: { ...LONG }, sort: { next: 'big', long: 'common' }, clash: null, open: { next: false, long: false }, active: { next: null, long: null } };
// A new or different schedule starts with the whole list of next term's classes: an old search would hide what the student came to add.
let watched = false, moved = false, wrote = ''; // moved: since the list was last open. wrote: the address it last gave itself
function watch(store, term) {
  if (watched) return; watched = true; const which = () => store.schedOf(term).active + '/' + store.shownScheds(term).length; let was = which(); // the count: deleting one moves the others up
  store.subscribe(() => { const now = which(); if (now !== was) { was = now; moved = true; } });
}
function startFresh() { kept.q.next = ''; kept.next = { ...NONE }; kept.sort.next = 'big'; kept.clash = kept.active.next = kept.came.next = null; kept.open.next = false; }

export async function mount(el, { D, store, params = [], go, view = /^#\/next/.test(location.hash) ? 'next' : 'long' }) {
  const next = view === 'next', offer = next ? import('../components/offer.js') : {}; // only next semester has classes to open and add
  const { openOffering, openClash, nameOf, paintAdd, picksIn, toggle, wholeToggle, track, workOf, enrollHow, swapFor: placeFor, textOf } = await offer, { catchesOf, notesOf, wayOf, cannotTake } = next ? await import('../lib/catches.js') : {};
  const term = D.next, late = next && askNow(term), name = termLabel(term), all = D.byTerm.get(term), ctx = { D, store, term, onChange: (o, on) => on && flash(o.id), get said() { return !kept.q.next.trim(); }, get swap() { return next ? swapping() : null; }, swapped }, phone = matchMedia('(max-width:760px)').matches;
  const lines = next ? all.filter((o) => lineOf(o, D) === o) : [], hitsFor = (q) => { const l = search.offerings(term, q); return l && [...new Set(l.map((o) => lineOf(o, D)))]; }; // a clinic with its fieldwork is one line
  const index = next ? null : courseIndex(D); const search = next ? makeSearch(D) : null;
  const empty = next ? NONE : LONG, key = next ? '#/next' : '#/courses', inAddress = { q: '', ...empty, sort: next ? 'big' : 'common' }, aged = sizesOld(D), /* nothing goes by class sizes of long ago: no order and no filter */ SORTS = (next ? [['big', aged ? 'By kind, then name' : 'Largest classes first'], ['small', 'Smallest classes first'], ['name', 'Name']] : [['common', aged ? 'Most often offered first' : 'Most taken first'], ['big', 'Largest classes first'], ['fall', 'Largest in fall first'], ['spring', 'Largest in spring first'], ['name', 'Name']]).filter(([v]) => !aged || !['small', 'fall', 'spring', next ? '' : 'big'].includes(v)), sizeOpts = SIZES.map(([v, t]) => [v, t, `${t} students`]);
  // ---- the filters: [key, legend, kind, choices, words when none is chosen]. A choice is [value, words on the button, words on its chip]. Kind 'set': any number of the choices.
  const GROUPS = next ? [
    // What does most stands first, as buttons with their numbers: what fits, when, how large, exam or paper. The rest are lists.
    ['fit', 'Fits my schedule', 'check'],
    ['plan', 'In my plan', 'check'],
    ['nocap', 'Usually no limit on Honors', 'check'],
    DOMAIN, ...timeGroups(all, 'Days and times'),
    ['size', 'Class size', 'two', sizeOpts],
    ['work', 'Exam, paper or credit/fail', 'two', [['exam', 'Exam'], ['noexam', 'Paper'], ['cf', 'Credit/fail']]],
    ['req', 'Counts toward', 'set', Object.entries(COUNTS), 'Any requirement'],
    ['en', 'How to enroll', 'set', [['open', 'Open to anyone'], ['limited', 'Limited seats'], ...(late ? [['permission', 'Only if you ask']] : [['permission', 'Needs the professor’s permission'], ['application', 'Application']])], 'Any way'], // once bidding is over nobody can apply any more, and one asks for every such class
    ['units', 'Units', 'set', [[1, '1 unit'], [2, '2 units'], [3, '3 units'], [4, '4 or more units']], 'Any number'],
  ] : [
    // In the order the owner chooses by. How regularly stands beside when, both answers in plain view.
    DOMAIN,
    ...timeGroups([], 'Past days and times', ', last time'),
    ['when', 'When to expect it', 'two', [['fall', 'Fall'], ['spring', 'Spring'], ['next', `Listed for ${name}`]]],
    ['reg', 'Offered', 'two', [['yes', 'Regularly', 'Only if offered regularly'], ['rare', 'Not regularly', 'Not offered regularly']]],
    ['kind', 'Only black letter (core legal rules)', 'one', [['bl', 'Black letter (our estimate)']]],
    ['size', 'Usual class size', 'two', sizeOpts],
    ['work', 'Exam, paper or credit/fail', 'two', [['exam', 'Exam'], ['paper', 'Paper'], ['cf', 'Credit/fail']]],
    ['req', 'Counts toward', 'set', Object.entries(COUNTS), 'Any requirement'],
    ['plan', 'My plan', 'set', [['in', 'In my plan'], ['taken', 'Taken'], ['out', 'Not in my plan']], 'All courses'],
    ['units', 'Units', 'set', [[1, '1 unit'], [2, '2 units'], [3, '3 units'], [4, '4 or more units']], 'Any number'],
  ].filter((g) => !aged || g[0] !== 'size');
  // What the list shows at first: a link that asks for one thing (#/next/pr), else the filters in the address, else those of the last visit.
  const swapFor = (crn) => all.find((o) => o.crn === crn), swapping = () => { const o = F.at && swapFor(F.at); return o && picks().includes(o) ? o : null; }; // "Find another class at this time": what is chosen here takes the place of that class
  async function swapped(o, was) { // the week then shows what came of it
    const { replace } = await import('../lib/results.js'), undo = store.update('schedule', (s) => replace(s, D, was, [o, otherHalf(o, D)].filter(Boolean))); kept.next = { ...F, at: '' };
    addEventListener('hashchange', () => toast(`${was.title} swapped for ${o.title}`, { label: 'Undo', onClick: undo }), { once: true }); go(''); // a message does not outlive the page it was sent from
  }
  const want = next ? askedFor(params[0]) : Object.hasOwn(NEEDS, params[0] ?? '') ? NEEDS[params[0]] : null;
  const fresh = next && (moved || params[0] === 'all'); /* My plan opens the whole list, not the last search */ if (next) { watch(store, term); moved = false; if (fresh) startFresh(); }
  // A filter that a link set has done its work once the student comes back by the tab. Back, or a reload, still shows it.
  const came = kept.came[view], over = came && !want && !fromAddress(location.hash, inAddress, () => true), now = { ...kept[view], q: kept.q[view] }, own = came ? afterLink(now, came.set, came.before) : now;
  if (over) { const { q, ...f } = own; kept.q[view] = q; kept[view] = next ? own : f; }
  if (want) kept.came[view] = { set: { ...empty, q: '', ...want }, before: own }; else if (over || came?.hash !== location.hash) kept.came[view] = null;
  const linked = want ? { ...inAddress, ...want } : fresh && location.hash === wrote ? null : fromAddress(late ? location.hash.replace(/\ben=([a-z.]*)\bapplication\b/, 'en=$1permission') : location.hash, inAddress, (k, v) => (k === 'part' ? Object.hasOwn(PART, v) : k === 'at' ? next && !!swapFor(v) : k === 'sort' ? SORTS.some(([x]) => x === v) : k === 'when' && v === 'rare' || GROUPS.find((g) => g[0] === k)?.[3]?.some(([x]) => x === v)));
  if (linked) { const { q, sort: by, ...f } = linked; kept.q[view] = q; kept[view] = next ? { ...f, q } : f; if (!want) kept.sort[view] = by; kept.active[view] = null; }
  if (!sizesLoaded()) await Promise.race([loadSizes(), new Promise((r) => setTimeout(r, 700))]); // the order needs them, and must not change under a hand
  if (aged) { kept[view] = { ...kept[view], size: [] }; if (!SORTS.some(([v]) => v === kept.sort[view])) kept.sort[view] = SORTS[0][0]; }
  let F = kept[view], items = [], alive = true, sayT, asked = false; // asked: the student changed something, so the new count is worth saying
  const picks = () => picksIn({ t: term }, D, store);
  // Keeps the address in step. While a dialog is open the history entry is the dialog's own, so this waits until it is closed.
  let later; const address = () => {
    clearTimeout(later); if (!alive || location.hash.split('/')[1] !== key.slice(2)) return; if (history.state?.dlg) { later = setTimeout(address, 100); return; }
    const text = toAddress({ ...F, q: kept.q[view], sort: kept.sort[view] }, inAddress), to = key + (text && '/' + text);
    if (kept.came[view]) kept.came[view].hash = to;
    if (location.hash !== to) try { history.replaceState(history.state, '', to); } catch { later = setTimeout(address, 1000); } if (next) wrote = to; // a browser may refuse many changes in a row
  };
  function set(patch) {
    asked = true;
    if (patch.reg) patch.when = F.when.filter((v) => v !== 'rare'); else if (patch.when?.includes('rare')) patch.reg = false; // one or the other
    const { q = kept.q[view], ...f } = patch; kept.q[view] = q; F = kept[view] = { ...F, ...f, ...(next && { q }) }; // the class filters read the words too
    if (!next && ['when', 'req', 'size', 'off', 'from', 'until'].some((k) => k in f)) invalidateRows(); // a row answers what was asked for
    resort();
    if (next && 'at' in patch) for (const r of drawnRows.values()) r.refresh(); // Swap or Add
    paint(); if ('q' in patch) { clearTimeout(later); later = setTimeout(address, 400); } else address();
  }
  const FOOT = next ? { en: 'Open to anyone does not mean that a seat is free.' } : {};
  const resort = () => { if (next) { mineFirst = new Set(mine()); kept.clash = clash = clashing(); } }; // a new list: my own classes stand on top of it
  const syncs = [], lists = [], flip = (l, v) => (l.includes(v) ? l.filter((x) => x !== v) : [...l, v]);
  // "Regularly" and "Not regularly" stand side by side, and only one of them can be on: the first is `reg`, the second a value of `when` (lib/longfilters.js).
  const isOn = (k, v) => (k !== 'reg' ? F[k].includes(v) : v === 'yes' ? F.reg : F.when.includes('rare')), flipped = (k, v) => (k !== 'reg' ? { [k]: flip(F[k], v) } : v === 'yes' ? { reg: !F.reg } : { when: flip(F.when, v) });
  // How many classes each choice has by itself, with the other filters as they are.
  let told = null; const countsOf = (k, opts) => { if (!next) return (told ??= filters().tally(inPart([...new Set([...base, ...found.rows])]), F, !!kept.q.long.trim()))[k]; const l = inPart([...new Set([...(hitsFor(F.q) ?? lines), ...found.rows])]); return Object.fromEntries(opts.map(([v]) => [v, fits(l, { ...F, [k]: v === true ? v : k === 'work' ? [...F.work.filter((x) => (x === 'cf') !== (v === 'cf')), v] : [v] }).length])); };
  function control([k, legend, how, opts, any]) {
    if (how === 'part') return null; // the hours stand in the control of the days
    if (how === 'times') { const t = timesControl({ id: 'f', legend, days: opts.map(([v]) => v), value: () => F, onChange: set, note: !next && 'Days and hours are from the last time each course met, and can change.' }); syncs.push(t.sync); return t.el; }
    if (how === 'check' || how === 'one') {
      const v = how === 'check' || opts[0][0], c = h('input', { type: 'checkbox', onChange: () => set({ [k]: how === 'check' ? c.checked : c.checked ? [v] : [] }) }), num = h('span.cnum');
      syncs.push(() => { c.checked = how === 'check' ? F[k] : F[k].length > 0; if (!panel.hidden) num.textContent = countsOf(k, [[v]])[v] ?? 0; }); return h('label.ccheck', c, h('span', legend, ' ', num));
    }
    if (how === 'set') { const t = ticks({ key: k, legend, opts, any, value: () => F[k], counts: () => countsOf(k, opts), onChange: (l) => set({ [k]: l }), foot: FOOT[k] && h('p.cabout', FOOT[k]) }); syncs.push(t.sync); lists.push(t); return t.el; }
    const two = how === 'two', nums = two && opts.map(() => h('span.cnum')); if (two) syncs.push(() => { if (panel.hidden) return; const c = countsOf(k, opts); opts.forEach(([v], i) => { nums[i].textContent = c[v] ?? 0; bs[i].classList.toggle('is-none', !c[v]); }); });
    const bs = opts.map(([v, text, long], i) => {
      const b = h('button', { type: 'button', 'aria-label': !two && long && `${text}, ${long}`, onClick: () => set(flipped(k, v)) }, h('span', text), two && [' ', nums[i]]);
      syncs.push(() => b.setAttribute('aria-pressed', String(isOn(k, v)))); return b;
    });
    return h(`fieldset.is-${how}`, h('legend', legend), h('div.copts', bs));
  }
  // "Find another class at this time" brought the student here: the panel says so too, as it narrows the list.
  function atCheck() { const c = h('input', { type: 'checkbox', checked: true, onChange: () => { set({ at: '' }); panel.querySelector('.ccheck:not([hidden]) input').focus(); } }), t = h('span'), el = h('label.ccheck.is-at', c, t); syncs.push(() => { const o = swapFor(F.at); el.hidden = !o; c.checked = !!o; t.textContent = o ? `At the time of ${o.title}` : ''; }); return el; }
  const input = h('input.input', { type: 'search', placeholder: next ? (phone ? 'Class, topic, name' : 'Class, topic or professor') : phone ? 'Course, topic, name' : 'Course, topic or professor', 'aria-label': next ? 'Search classes' : 'Search courses', value: kept.q[view], autocomplete: 'off', onInput: () => { kept.active[view] = null; set({ q: input.value }); } });
  const panel = h('div.cfilters.panel.is-grid', { id: 'course-filters', role: 'group', 'aria-label': 'Filters', hidden: !kept.open[view] }, ((isCheck, l) => { const box = h('div.cchecks', next && atCheck(), l.filter(isCheck).map(control)), rest = l.filter((g) => !isCheck(g)).map(control); return next ? [box, rest] : [rest, box]; })((g) => /check|one/.test(g[2]), GROUPS), h('button.btn.primary.cdone', { type: 'button', onClick: () => { if (sheet) return sheet(); toggleBtn.click(); toggleBtn.focus({ preventScroll: true }); scrollTo(0, 0); } }));
  const toggleBtn = h('button.btn.cfilter-btn', { type: 'button', 'aria-expanded': String(kept.open[view]), 'aria-controls': 'course-filters', onClick: () => { if (matchMedia('(max-width:760px)').matches) return asSheet(); kept.open[view] = !kept.open[view]; panel.hidden = !kept.open[view]; toggleBtn.setAttribute('aria-expanded', String(kept.open[view])); syncs.forEach((f) => f()); } }, 'Filters');
  let sheet = null; // on a phone the filters open in a sheet, so that the list stays where it is
  function asSheet() {
    kept.open[view] = panel.hidden = false; syncs.forEach((f) => f()); sheet = dialog('Filters', panel); const was = F; toggleBtn.setAttribute('aria-expanded', 'true');
    panel.closest('dialog').addEventListener('close', () => { sheet = null; lists.forEach((l) => l.close()); panel.hidden = true; toggleBtn.setAttribute('aria-expanded', 'false'); el.querySelector('.controls')?.after(panel); if (F !== was) scrollTo(0, 0); });
  }
  const reset = () => { input.value = ''; set({ ...empty, part: F.part, q: '' }); // the kind of course is where the student is, and not a filter
    input.focus({ preventScroll: true }); };
  const order = h('select', { onChange: () => { kept.sort[view] = order.value; resort(); paint(); address(); } }, SORTS.map(([v, t]) => h('option', { value: v }, t))), sort = h('label.csort', 'Order', order);
  order.value = kept.sort[view];
  const count = h('p.count.sr-only'), chips = h('span.cchips'), clear = h('button.btn.link', { type: 'button', onClick: reset }, 'Clear all'), none = h('div.cnone', { hidden: true });
  // Each filter that is on, by name. Pressing one takes it off.
  function drawChips() {
    const on = GROUPS.flatMap(([k, legend, how, opts]) => (how === 'check' ? (F[k] ? [[k, legend, false]] : []) : opts.filter(([v]) => isOn(k, v)).map(([v, t, long]) => [k, long ?? t, v, true]))); // [key, words, value when off]
    if (next && swapFor(F.at)) on.unshift(['at', `At the same time as ${swapFor(F.at).title}`, '']);
    mountIn(chips, on.map(([k, text, off, many]) => h('button.btn.cchip', { type: 'button', 'aria-label': `Remove filter: ${text}`, onClick: () => { set(many ? flipped(k, off) : { [k]: off }); (chips.querySelector('button') ?? toggleBtn).focus(); } }, text, icon('x'))));
    clear.hidden = on.length < 2; toggleBtn.lastChild.textContent = on.length ? `Filters (${on.length})` : 'Filters';
  }

  // ---- one row. The words in .cw read well on a phone and to a screen reader; on a wide screen the column heading says them.
  // .sr-only: the column heading again, for a screen reader, which goes through a row without seeing the top of the list.
  const w = (t) => h('span.cw', t), sr = (t) => h('span.sr-only', t), cell = (cls, ...v) => h('div.' + cls, ...v);
  const opens = (fn) => (e) => { if (!e.target.closest('a,button') && !String(getSelection())) fn(e); };
  // In the place of the button, for a course already taken. Taking it again starts from its details, where the button is.
  function tookIt() { const when = h('span'), el = h('span.ctaken', { hidden: true }, 'Taken', h('small', sr(' in '), when)); el.say = (btn, t) => { btn.hidden = !!t; el.hidden = !t; when.textContent = t ? termLabel(t) : ''; }; return el; }
  function classRow(o) {
    const btn = h('button.btn.cadd', { type: 'button', onClick: () => (otherHalf(o, D) && !swapping() ? wholeToggle(o, ctx, true) : toggle(o, ctx)) }), note = h('p.cnote'), plan = h('p.c-plan'), took = tookIt(), onIt = sr(''), size = cell('c-size'), facts = h('p.c-facts'), why = h('p.cwhy'), wk = workOf(o), line = wholeOf(o, D), f = line.half, name = f ? line.title : nameOf(o, D), what = [units(line).replace('–', ' to '), f && 'seminar and fieldwork', o.yl && 'yearlong', wk ? wk.toLowerCase() : !f && 'no exam or paper listed'].filter(Boolean).join(', '), times = line.m.length ? meets(line.m).split('; ') : [];
    const row = h('article.crow', { 'data-id': o.id, tabindex: '-1', 'aria-label': name, onClick: opens(() => openOffering(o, ctx)) },
      cell('c-title', h('h2', { 'aria-level': '3' }, h('button.offer-title', { type: 'button', onClick: () => openOffering(o, ctx) }, line.title), onIt), h('p.c-prof', phone && o.prof.length > 3 ? [profLinks({ prof: o.prof.slice(0, 2) }, D).map((x, i) => (i ? [', ', x[1]] : x)), ` and ${o.prof.length - 2} others`] : profLinks(o, D)), why, plan, note),
      cell('c-when' + (times.length > 1 ? '.is-two' : ''), times.length ? times.map((x) => { const [, d, t] = /^(.*?) (\d.*)$/.exec(x); return h('span', h('span', d), ' ', h('span', t)); }) : 'No set time', h('small', what)),
      // Seats, and everything else that does not decide, are in the details. On a phone these facts are one line (css/views/courses.css).
      size, facts, btn, took);
    row.say = (x) => mountIn(why, x);
    row.refresh = () => {
      const has = (x) => store.picksOf(term).includes(x.crn), some = f && has(o) !== has(f), on = has(o) && !some, notes = [some && { k: 'half', text: `Only its ${has(o) ? 'seminar' : 'fieldwork'} is on your schedule` }, ...notesOf(o, ctx)].filter((x) => x && !x.full), was = !on && whereInPlan(o.g), list = was?.taken ? notes.filter((x) => x.k !== 'taken') : notes, last = lastSize(o, D); took.say(btn, was?.taken && was.term); // a class taken before can still be added, from its details
      paintAdd(btn, some && has(o) ? f : o, store, name, false, some ? ctx.swap : placeFor(o, ctx)); plan.textContent = on ? '' : inPlan(o) && whereInPlan(o.g).term !== term ? 'In my plan' : needed && !picks().some((x) => x.g === o.g) && countsAs(o, 'crim') ? 'Required for your degree' : ''; row.classList.toggle('is-in', on); row.setAttribute('aria-label', name + (on ? ', on my schedule' : '')); onIt.textContent = on ? ', on my schedule' : ''; const two = list[0]?.k === 'twin' && list.find((x) => x.k === 'clash'), head = two || list[0]; note.textContent = [two && `${list[0].text}, and this one c${two.text.slice(1)}`, ...(two ? list.slice(2) : list).map((x) => x.text)].filter(Boolean).join('. '); note.classList.toggle('is-soft', !!head?.soft); note.classList.toggle('is-ink', ['taken', 'twin', 'half'].includes(head?.k));
      const said = wayOf(o, { D, state: store.get() }), tag = late || ['only', 'closed'].includes(said?.k), way = !said || said.k === 'limited' ? '' : said.text, lim = o.en === 'limited' ? `Limited${o.cap ? `, ${n(o.cap, 'seat')}` : ''}` : '', drop = line.req.includes('nodrop') && 'cannot be dropped', entry = (low) => { const a = way || lim, t = low ? a && a[0].toLowerCase() + a.slice(1) : a || (drop && drop[0].toUpperCase() + drop.slice(1)); return a ? [tag ? h('b.c-way', t) : t, drop && `, ${drop}`] : low ? drop : t; }, cap = curve(o, { last }).short; // open to anyone is the usual way, so only another one is worth a word
      // The students last time, and never the seats of that year: the seats here are this term's.
      const past = last && sizeWords({ ...last, cap: null, newer: null, was: /seats/.test(last.was) ? `a ${last.cap < o.cap ? 'smaller' : 'larger'} class` : last.was }, '');
      mountIn(size, past ? [sr('Enrolled last time: '), past] : sizesLoaded() && !aged && h('span.muted', 'No past enrollment'), cap && h('small', cap), (way || lim || drop) && h('small', entry()));
      mountIn(facts, h('span', [past ? `${past.replace(' in ', ' enrolled in ')}` : sizesLoaded() && !aged && 'No past enrollment', cap].filter(Boolean).join('. ')), h('span', what, (way || lim || drop) && [', ', entry(true)]));
    };
    row.refresh(); track(row, ctx); return row;
  }
  // ---- long view: its button opens the terms of the plan (components/addplan.js)
  function taughtWords(g) { // why a search for a professor found this course, unless the row names them already
    const t = index.search.taughtIn(g, found.who); if (!t || t >= term) return '';
    return `${lastName(g.off.find((o) => o.t === t && o.prof.some((p) => found.who.includes(p))).prof.find((p) => found.who.includes(p)))} taught this in ${termLabel(t)}`;
  }
  // The semesters that were asked for: 'fall', 'spring', or '' for both or neither.
  const askedSeason = () => { const l = [...new Set(whenOf(F).map((v) => seasonFor(v, D)))]; return l.length === 1 ? l[0] : ''; };
  // With a size asked for: does this semester regularly have it? null when nothing was asked.
  const fitsSize = (g, s) => { const n = F.size.length ? typicalSize(g, s, D) : null; return n == null ? null : F.size.includes(bucket(n)); };
  const suits = (g, s) => (!F.size.length || fitsSize(g, s)) && (!offOf(F).length || metFree(inSeason(g, s), offOf(F)) === 2);
  /** When it met the last time, in the semester of `half`: the class that lets the course pass the filter, if one does. */
  const metWords = (half) => { const l = lastMet(half), o = l.find((x) => x.m.length && keepsFree(x, offOf(F))) ?? l[0]; return `${o.t === term ? 'Meets' : 'Met'} ${o.m.length ? meets(o.m) : 'at no set time'} in ${termLabel(o.t)}`; };
  /** What a row says of the size: {long, brief}, brief for a phone, under the heading "Enrolled". Where the usual numbers would not show why the size filter let it pass, the size that did comes first. */
  function sizeSaid(g, s, x) {
    if (fitsSize(g, s) && !(x.off.length && x.off.every((o) => { const y = sizeOf(o, D)?.n; return !(y > 0) || F.size.includes(bucket(y)); }))) {
      const t = typicalSize(g, s, D), r = sizeRange(recentSizes(inSeason(g, s), D).map((y) => y.o), D).replace(/ enrolled.*/, ''); return { long: `typically ${t} enrolled${r === String(t) ? '' : `, from ${r}`}`, brief: `typically ${t}` };
    }
    const t = sayEnrolled(x.size.replace(OTHERS, '')); // the sizes of professors the row does not name stand in the record
    return { long: (x.off.filter((o) => seasonOf(o.t) === s && sizeOf(o, D)?.n > 0).length > 1 ? t.replace(/^\d+ enrolled$/, '$& each time') : t).replace(/^([\d to]+) enrolled(?= with .*, \d)/, '$1') || (sizesOld(D) ? '' : 'enrollment not known'), brief: sizeBrief(x.short ?? '').replace(/ in (?:a )?(fall|spring) class(?:es)?$/, ' in $1') || (sizesOld(D) ? '' : 'Not known') };
  }
  // Fall and Spring stand side by side, because a student picks the semester by who teaches it and how many enroll.
  function sideCell(g, s) {
    const half = inSeason(g, s), other = s === 'fall' ? 'spring' : 'fall', name = s === 'fall' ? 'Fall' : 'Spring', one = askedSeason() || (suits(g, s) && !suits(g, other) ? s : suits(g, other) && !suits(g, s) ? other : ''), cls = 'c-side' + (one && one !== s ? '.is-other' : one ? '.is-asked' : ''); if (!half.off.length) { const old = recordOf(g, D).findLast((o) => seasonOf(o.t) === s); return cell(cls + '.is-not', w(name + ': '), h('span', old ? [surnames(old.prof), 'before it was split'].filter(Boolean).join(', ').replace(/^b/, 'B') : 'Not offered')); }
    const x = whoIn(g, s, D), l = x.people.map((y) => y.names), names = l.flat(), size = sizeSaid(g, s, x), link = (prof) => (phone ? prof.map((p, i) => [sep(i, prof.length), p]) : profLinks({ prof }, D)); // the same answer as in My plan and on the course page. On a phone the whole row opens the record, so a name in it is no link of its own
    const who = x.kind === 'many' ? 'Several professors' : !names.length ? (x.listed ? 'Professor not posted' : 'Professor not known') : [x.word && (/^(Prob|Usu)/.test(x.word) && onlyIf(g, seasonOf(nextTermCode(term)) === s ? nextTermCode(term) : nextTermCode(nextTermCode(term)), D) ? 'If it runs, ' : x.word + ' '), l.length > 1 && l.every((y) => y.length === 1) ? l.map((y, i) => [i ? ' or ' : '', link(y)]) : names.length > 2 ? [link([names.find((y) => found.who.includes(y)) ?? names[0]]), ' and others'] : [link(names)], x.listed && half.off.some((o) => o.t < term && o.prof.length && !o.prof.some((p) => names.includes(p))) && ` in ${term.slice(0, 4)}`]; // next spring's professor is not every spring's. of a team the one who was searched for
    return cell(cls, w(name + ': '), h('span', who), size.long && h('span.cw.c-comma', ', '), h('small.c-long', size.long), h('small.c-brief', size.brief, /^\D*\d/.test(size.brief) && sr(' enrolled')), offOf(F).length > 0 && h('small.c-met', metWords(half)));
  }
  function courseRow(r) {
    const { g } = r, btn = planButton(g, ctx, '.cadd'), id = g.id, one = askedSeason(), half = inSeason(g, one), shownAs = half.off.length ? half : g, latest = shownAs.off.at(-1), [when, est] = expectWords(g, r.terms, D, one), soon = (one || F.when.includes('rare') || /may skip/i.test(when + est)) && (r.terms.has(term) ? est : `${when[0].toLowerCase()}${when.slice(1)}, ${est}`); // our estimate answers the semester that was asked for. Otherwise the record speaks for itself
    const some = F.req.filter((k) => countsFor(shownAs, k) === 'sometimes').map((k) => COUNTS[k]), took = tookIt(), since = found.who.length ? taughtWords(g) : '', seen = [h('p.cwhy', since || whys.get(r)), h('p.cwhy', sameNeed(g, D) || asksFirst(g, D)), some.length > 0 && h('p.cwhy', `Only sometimes counts toward ${some.join(' and ')}. It did in ${termLabel(latest.t)}.`)];
    const row = h('article.crow' + (regularity(g, D).regular ? '' : '.is-rare') + (missed(g, D) ? '.is-missed' : ''), { 'data-gid': id, tabindex: '-1', 'aria-label': fullName(g, D), onClick: opens((e) => openCourse(g, ctx, e.detail > 0)) },
      cell('c-title', h('h2', { 'aria-level': '3' }, h('a', { href: '#/course/' + encodeURIComponent(id), 'aria-haspopup': 'dialog', onClick: (e) => { if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return; e.preventDefault(); openCourse(g, ctx, e.detail > 0); } }, fullName(g, D))), latest.u != null && h('p.muted', [halfOf(id, D) ? `${fullUnits(g, D)}, seminar and fieldwork` : g.yl ? yearUnits(g, D) : units(unitSpan(shownAs, D) ?? latest), workNow(shownAs), gradeWords(id, D, { season: one })].filter(Boolean).join(', ')), seen),
      sideCell(g, 'fall'), sideCell(g, 'spring'),
      cell('c-soon', w('Offered: '), runsWords(g, D), soon && [w(', '), h('small', soon)]),
      h('div.cacts', btn, took));
    // The button's place says where the course stands, so a row never changes its height.
    row.refresh = () => { btn.refresh(); markOpen(row, id); const at = placeOf(id); took.say(btn, at?.taken && !planWords(id, ctx) && at.term); };
    row.refresh(); return row;
  }
  const drawnRows = new Map(), vl = vlist({ items: [], key: (r) => (next ? r.id : r.key) ?? 'head ' + r.head, estimate: phone ? (next ? 104 : 140) : 74,
    render: (r) => { if (r.head) return h('h2.cpart', r.head, r.n && h('span.cnum', ' ' + r.n), r.sub && h('small', r.sub)); if (!next) return courseRow(r); let x = drawnRows.get(r.id); if (!x) { drawnRows.set(r.id, (x = classRow(r))); x.classList.toggle('is-top', atTop(r.id)); x.say(whys.get(r) ?? ''); } return x; } });
  if (fresh || over) vl.el.vlist.restore = () => (scrollTo(0, 0), 0); // and from its top, not from the old place

  // ---- what the list holds
  // First clinics before the advanced ones, which are open only to those who did the first. Reading groups, then workshops, then research, as the button names them.
  const further = (r) => (r.part === 1 ? +/^advanced/i.test(r.g.title) : r.part === 2 ? (/^reading group/i.test(r.g.title) ? 0 : /directed (research|reading)|supervised|independent/i.test(r.g.title) ? 2 : 1) : 0);
  // Where someone undecided begins: of the ordinary classes that come back, the ones that many students take, then the others, then those one cannot count on. Another order, or a requirement, asks for a list of its own.
  const TIERS = [null, { head: 'Most taken', sub: `${MANY} or more students a year` }, { head: 'More classes offered regularly' }, { head: 'Not offered regularly' }];
  const tierOf = (r) => (r.part || F.req.length || kept.sort.long !== 'common' ? 0 : !regularity(r.g, D).regular ? 3 : r.w >= MANY ? 1 : 2);
  const often = (a, b) => b.w - a.w || +b.terms.has(term) - +a.terms.has(term) || b.n - a.n || b.terms.size - a.terms.size || a.g.title.localeCompare(b.g.title); // what most students take, in most years, comes first
  // The enrollment to compare by: the last time, if that was the same kind of class.
  const usualSize = (o) => { const s = recentSize(o, D); return s && !s.was ? s.n : null; };
  // Ordinary classes, then those that clash with the schedule, then clinics, reading groups and workshops, then fieldwork and directed research. What is on
  // the schedule is above them all. Both are sorted anew when the student opens the page or changes the list, never at the press of Add: no row may move
  // under a finger. The row itself always says at once that it is on the schedule, or what it clashes with.
  // By name the list is one alphabet, where a class is looked up: a clash does not move it.
  const mine = () => [...new Set(picks().map((o) => lineOf(o, D).id))]; let mineFirst = new Set(next ? mine() : []); const bySizes = () => kept.sort.next !== 'name' && (sizesLoaded() || aged);
  const atTop = (id) => mineFirst.has(id) && !kept.q.next.trim(); // in a search nothing is pinned
  const clashing = () => { const l = picks(); return new Set(l.length ? lines.filter((o) => clashesWith(wholeOf(o, D), l.filter((x) => x !== otherHalf(o, D) && x.g !== o.g)).length).map((o) => o.id) : []); };
  let clash = null; if (next) { const now = clashing(); clash = kept.clash = kept.clash ? new Set([...kept.clash].filter((id) => now.has(id))) : now; }
  const kinds = new Map(), kindOf = (o) => { if (!kinds.has(o)) kinds.set(o, partOfCourse(o.title, [o])); return kinds.get(o); };
  const partOf = (o) => (atTop(o.id) ? -1 : advanced(o) && kept.sort.next !== 'name' ? (F.part ? 9 : 2.5) : bySizes() && !F.part && kindOf(o) ? 1 + kindOf(o) : kept.sort.next !== 'name' && !swapping() && clash.has(o.id) ? 1 : 0);
  const planned = (o) => { const mine = picks().filter((x) => x.g === o.g); return mine.length ? mine.some((x) => x.crn === o.crn) : inPlan(o); }; // once a section is on the schedule, the others are not in the plan
  const inPlan = (o) => { const at = whereInPlan(o.g); return !!at && !at.taken; };
  // How to get into a clinic stands in its description only, which its row and details go by. ways: null while that is not known.
  let needed = false; const learnNeed = () => { if (next && store.get().profile?.start) import('../lib/requirements.js').then(({ audit }) => { const was = needed; needed = audit(store.get(), D).items.some((i) => i.id === 'crim' && i.status === 'short'); if (alive && was !== needed) for (const r of drawnRows.values()) r.refresh(); }, () => {}); }; // the one course every student has to take, for who has not
  let descs = null, asking = false; const ways = (o, anyone) => (!anyone && wayOf(o, { D, state: store.get() })?.k === 'only' ? [] : late && o.en === 'clinic' ? [descs && wayTag(o, descs[o.crn]) === '' ? 'limited' : 'permission'] : waysIn(o, o.en === 'clinic' && descs ? enrollHow(o, descs[o.crn] ?? '') : ''));
  const shut = new Map(), barred = (o) => { if (!shut.has(o.crn)) shut.set(o.crn, cannotTake(o, { D, state: store.get() })); return shut.get(o.crn); };
  const needDescs = () => { if (!descs && !asking) { asking = true; loadDesc(term).then((m) => { descs = m; if (alive) paint(); }, () => { asking = false; }); } };
  const full = new Map(), unfit = (o) => { if (!full.has(o.crn)) full.set(o.crn, catchesOf(o, { D, state: store.get() }).find((c) => ['units', 'exam'].includes(c.k))?.k); return full.get(o.crn); }; // why it does not fit, other than by its hours
  const fits = (l, f, out = barred) => { if (countFilters(f)) needDescs(); /* who may take a clinic stands there too */ const mine = picks(), c = { size: usualSize, swap: swapFor(f.at), planned, ways: (o) => ways(o, !out), barred: out, over: unfit, last: (o) => lastSize(o, D), domains: (o) => search.domains(o.g) }; return l.filter((o) => { const x = wholeOf(o, D); return keeps(x, f, { ...c, picks: x.half ? mine.filter((p) => p !== x.half) : mine }); }); };
  // Clinics that do not say how to get in: the filter "How to enroll" cannot judge them, so they are shown apart.
  const unsaid = (f) => (f.en.some((v) => v !== 'open') && descs ? fits((hitsFor(f.q) ?? inOrder(lines)).filter((o) => !ways(o) && !barred(o)), { ...f, en: [] }) : []);
  // First the clinics anyone may choose, then those for students who took the first one.
  const advanced = (o) => +(next && kindOf(o) === 1 && /^advanced/i.test(o.title) && !!D.group.get(o.g)?.base), LATER = 'Advanced clinics, for students who took the first one';
  const inOrder = (l) => (bySizes() ? bySize(l, usualSize, kept.sort.next === 'small') : byTitle(l)).sort((a, b) => partOf(a) - partOf(b));
  function classes(f) { const hits = hitsFor(f.q), l = fits(hits ?? lines, f); return hits && !subjectOf(f.q) ? l.sort((a, b) => advanced(a) - advanced(b)) : inOrder(l); } // a whole subject is looked around in, in the order of the list
  const wheres = new Map(), placeOf = (g) => { if (!D.group.has(g)) return null; if (!wheres.has(g)) wheres.set(g, whereInPlan(g)); return wheres.get(g); };
  let sieve = null, base = []; // base: the courses the filters choose from
  // The kinds of course, in plain sight above the list: most students would not guess that clinics stand below the other classes.
  const kindAt = (x) => (next ? kindOf(x) : x.part), inPart = (l) => (F.part ? l.filter((x) => kindAt(x) === PART[F.part]) : l);
  const tabs = ['', ...Object.keys(PART)].map((v, i) => { const num = h('span.cnum'), b = h('button', { type: 'button', onClick: () => set({ part: v }) }, h('span', i ? PARTS[i - 1] : 'All'), ' ', num); b.show = (l) => { num.textContent = (v ? l.filter((x) => kindAt(x) === PART[v]).length : l.length) + (waiting() ? '+' : ''); b.setAttribute('aria-pressed', String(F.part === v)); }; return b; });
  const filters = () => (sieve ??= longFilters({ D, state: store.get(), where: placeOf, domains: (g) => index.search.domains(g.id) }));
  const topIn = (g, s) => Math.max(0, ...(whoIn(g, s, D)?.off ?? []).filter((o) => seasonOf(o.t) === s).map((o) => sizeOf(o, D)?.n ?? 0)); // the largest class of the professors the row names
  function courses(f, q) { // -> {yes, maybe}
    const hits = index.search.groups(q); base = hits ? [...new Set(hits.map((g) => index.byId.get(g.id)).filter(Boolean))] : index.rows;
    for (const r of index.rows) r.w ??= aged ? 0 : sizesLoaded() ? studentsAYear(r.g, D) : standing(r.g, D); // until the enrollment is there, seats and terms decide
    const out = filters().pick(base, f, !!hits); if (hits) { if (subjectOf(q)) out.yes.sort((a, b) => further(a) - further(b) || often(a, b)); return out; } // a whole subject is looked around in, so what most students take comes first
    // For a requirement, courses about it come before those that also happen to count: legal ethics before a clinic.
    const one = askedSeason(), fit = (r) => (f.req.includes('pr') && ethics(r) ? 2 : 0) + (f.req.some((k) => has(inSeason(r.g, one).off.at(-1) ?? r.latest, k)) ? 1 : 0), named = kept.sort.long === 'name', big = ['big', 'fall', 'spring'].includes(kept.sort.long), side = big && kept.sort.long !== 'big' && kept.sort.long, most = new Map(big ? index.rows.map((r) => [r, r.gone ? 0 : side ? topIn(r.g, side) : Math.max(0, ...recentSizes(inSeason(r.g, one), D).map((x) => x.n))]) : []);
    for (const r of [...out.yes, ...out.maybe]) r.tier = tierOf(r);
    const by = (l) => l.sort((a, b) => a.part - b.part || a.tier - b.tier || (kept.sort.long === 'common' && further(a) - further(b)) || (named ? a.g.title.localeCompare(b.g.title) : big ? most.get(b) - most.get(a) || often(a, b) : fit(b) - fit(a) || often(a, b))); return { yes: by(out.yes), maybe: by(out.maybe) };
  }
  const heads = (list) => { // while browsing, a heading where the kind of course changes
    const of = next ? (o) => { const p = partOf(o); return p < 0 ? '' : p === 2.5 || p === 9 ? LATER : p === 1 ? 'Clash with my schedule' : p ? !F.part && PARTS[p - 1] : bySizes() && !aged && !F.at && usualSize(o) == null ? 'No past enrollment, or not comparable' : ''; } : (r) => (r.tier ? TIERS[r.tier].head : F.part || !r.part ? '' : PARTS[r.part]);
    const out = []; let at = ''; for (const x of list) { const t = of(x); if (t !== at) { at = t; if (t) out.push(x.tier ? { ...TIERS[x.tier], head: x.tier === 2 && !list.some((y) => y.tier === 1) ? 'Classes offered regularly' : t, n: list.filter((y) => y.tier === x.tier).length } : { head: t }); } out.push(x); } return out; // my own classes are on top, marked by their rows and not by a heading
  };
  // What a search found beyond titles. who: the professors it names. also: classes whose description has the words, read only when few titles do, a moment after the typing stops.
  const whys = new Map(); // row -> why a search found it, where its title does not show that: words of its description, or a few of ours
  // Is the count still growing? The descriptions are being read, or a class size was asked for before the enrollment arrived. Every number then ends in a plus, and nothing is said aloud.
  let noSizes = false; const waiting = () => found.also === 'reading' || (F.size.length > 0 && !sizesLoaded() && !noSizes);
  const found = { who: [], q: '', also: null, rows: [] }, people = h('div.cpeople', { hidden: true }), S = () => (next ? search : index.search); let readT, answered = '';
  function drawPeople(q) {
    const who = q.trim() ? S().people(q) : [], was = found.who.join(); found.who = who; if (was !== who.join() && !next) invalidateRows();
    const l = who.map((p) => D.prof.get(profId(p, D))).filter(Boolean), own = l.length ? [] : ownMatches(q).filter((x) => x.kind !== 'away' && (!next || x.title !== UNDECIDED)), gone = next && !l.length && !own.length ? notNow(q, D) : null; // electives not chosen yet are for later terms
    people.hidden = !l.length && !own.length && !gone; if (gone && gone.title !== answered) announce(`${gone.title}. ${gone.text}`); answered = gone?.title ?? (own.some((x) => x.kind === 'away') ? 'away' : '');
    mountIn(people, gone && h('a.cperson', { href: gone.href }, h('strong', gone.title), h('span', gone.text)), own.map((x) => h('button.cperson', { type: 'button', 'aria-haspopup': 'dialog', onClick: () => addOwn(x) }, h('strong', `Add ${x.title[0].toLowerCase()}${x.title.slice(1)}`), h('span', KIND_LINE(x.kind)))), l.map((p) => { const k = new Set(p.off.filter((o) => o.t === term).map((o) => o.g)).size; return h('a.cperson', { href: '#/prof/' + encodeURIComponent(p.id) }, h('strong', p.name), h('span', k ? `Teaches ${n(k, 'class')} in ${name}. See all` : `Not teaching in ${name}. See past classes`)); }));
  }
  // Supervised research, a journal, a course elsewhere: no list has them, so the search offers the form that My plan uses.
  async function addOwn(x) {
    if (x.kind === 'away') return (await import('../components/dates.js')).openDates({ D, store, preset: { leave: '' } });
    const [{ openOwn }, P, N, { audit }] = await Promise.all([import('../components/own.js'), import('../lib/planops.js'), import('../lib/nextterm.js'), import('../lib/requirements.js')]);
    openOwn(next ? term : 'room', x, { D, store, places: store.termsOf().filter((t) => !P.isAway(store.get(), t)), opens: (id) => audit(store.get(), D).items.some((i) => i.id === id && i.status === 'short'),
      open: (title, body) => { const close = dialog(title, body); [...document.querySelectorAll('dialog')].at(-1).classList.add('plan-dlg'); return close; },
      add: (all) => { const undo = store.update('plan', P.together(D, (s) => { for (const [entry, to] of all) to === 'room' ? P.editRoom(s, D, (l) => P.putIn(l, entry, 'either')) : N.edit(s, to, D, (l) => { l.push({ ...entry }); }); }, N.edit)); toast(`Added ${all[0][0].custom} to ${all.map(([, to]) => (to === 'room' ? P.ROOM : termLabel(to))).join(' and ')}.`, { label: 'Undo', onClick: undo }); } });
  }
  const tell = (r, x) => { const q3 = x.quote(); whys.set(r, q3 ? [q3[0], h('strong', q3[1]), q3[2]] : ''); }; // the words of its description that it was found by
  function described(list, q) { // -> the rows to add under the ones found by title
    if (found.q !== q) { found.q = q; found.also = null; found.rows = []; if (whys.size && !next) invalidateRows(); whys.clear(); clearTimeout(readT);
      if (q.trim() && S().wantsDesc(q, next && term) && !navigator.connection?.saveData) { found.also = 'reading'; readT = setTimeout(() => S().searchDesc(next ? [term] : D.terms.map((t) => t.code), q).catch(() => []).then((l) => { if (alive && found.q === q) { found.also = l; asked = true; paint(); } }), 300); } }
    if (!Array.isArray(found.also)) return [];
    const have = new Set(list.map((x) => (next ? x.id : x.key))), rowFor = (o) => (next ? lineOf(o, D) : index.byId.get(o.g)), from = new Map(); for (const x of found.also) { const r = rowFor(x.o); if (r && !from.has(r)) from.set(r, x); } found.rows = [...from.keys()];
    const close = S().loose(q, next && term); for (const x of found.also.all ?? []) { const r = rowFor(x.o); if (r && !whys.has(r) && close.has(next ? r : r.g)) tell(r, x); } // one mention says why it is close
    const rows = (next ? fits([...from.keys()], F) : filters().pick([...from.keys()], F, true).yes).filter((r) => !have.has(next ? r.id : r.key));
    for (const r of rows) if (!whys.has(r)) tell(r, from.get(r)); return rows;
  }
  // A search: what matches, then what is only close to it, then the advanced clinics. In a whole subject the courses one cannot count on stand apart, as in the list without a search.
  const sorted = (l, far, q) => {
    const whole = !next && subjectOf(q), rare = whole ? l.filter((x) => !regularity(x.g, D).regular) : [], later = l.filter(advanced), first = l.filter((x) => !advanced(x) && !rare.includes(x)), part = (head, l) => (l.length ? [{ head }, ...l] : []);
    return [...first.filter((x) => !far(x)), ...part(`Related to “${q.trim()}”`, first.filter(far)), ...part(LATER, later), ...part(TIERS[3].head, rare)];
  };
  function paint() {
    const q = kept.q[view]; shut.clear(); full.clear(); drawPeople(q); const every = next ? { yes: classes(F), maybe: unsaid(F) } : courses(F, q), had = whys.size, more = described([...every.yes, ...every.maybe], q); if (q.trim()) { const why = S().why(q); for (const x of every.yes) { const t = why((next ? x : x.g).title); if (t && !whys.has(x)) whys.set(x, t); } } if (next) for (const [id, row] of drawnRows) row.say(whys.get(D.offering.get(id)) ?? ''); else if (whys.size !== had) invalidateRows(); tabs.forEach((b) => b.show([...every.yes, ...more]));
    const close = q.trim() ? S().loose(q, next && term) : new Set(), far = (x) => close.has(next ? x : x.g), yes = inPart(every.yes), maybe = inPart(every.maybe), extra = inPart(more), others = q.trim() && F.part ? [...every.yes, ...more].filter((x) => !yes.includes(x) && !extra.includes(x)) : [], list = [...yes, ...extra], total = inPart(next ? classes({ ...NONE }) : index.rows.filter((r) => !r.first)).length, w1 = F.part === 'clinic' ? 'clinic' : next ? 'class' : 'course';
    const rows = [...(!q.trim() ? heads(yes) : sorted(yes, far, q)), ...(others.length ? [{ head: `Other ${next ? 'classes' : 'courses'} that match` }, ...others] : []), ...(extra.length ? [{ head: 'Mentioned in the description' }, ...extra] : []), ...(maybe.length ? [{ head: next ? 'These do not say how to enroll' : 'These might match, but our record does not say' }, ...maybe] : [])];
    items = rows.filter((x) => !x.head); vl.set(rows); for (const [id, row] of drawnRows) row.classList.toggle('is-top', atTop(id)); mark(kept.active[view]); sort.hidden = !!q.trim(); if (next) [...order.options].forEach((x, i) => { x.textContent = mineFirst.size ? `My classes, then ${{ big: aged ? 'by kind' : 'largest', small: 'smallest', name: 'by name' }[x.value]}` : SORTS[i][1]; }); /* the words are true of the first row too */ vl.el.hidden = head.hidden = listName.hidden = !rows.length;
    count.textContent = list.length === total || q.trim() && list.length > total ? n(list.length, w1) : `${list.length} of ${n(total, w1)}`; if (others.length) count.textContent += `, and ${n(others.length, next ? 'other class' : 'other course')}`; // a search also finds what is not of the kind that was chosen
    { const k = list.length || others.length, t = n(k, list.length ? w1 : next ? 'class' : 'course'); // the number on the button of the kind that is chosen
       panel.lastChild.textContent = 'Show ' + (waiting() ? t.replace(k, k + '+') : t); } told = null; syncs.forEach((f) => f()); drawChips(); clearTimeout(sayT); if (asked && !waiting()) { sayT = setTimeout(() => { asked = false; announce(count.textContent); }, 600); }
    if (thin) { // few classes at one time of the week: those that fit anywhere else are one press away
      const few = swapFor(F.at) && !q.trim() && list.length < 8, rest = few ? classes({ ...NONE, fit: true }).length : 0; thin.hidden = !rest;
      if (rest) mountIn(thin, `${list.length ? `Only ${n(list.length, 'class')} ${list.length === 1 ? 'fits' : 'fit'}` : 'No class fits'} at this time. `, h('a', { href: '#/next/fit' }, `See all ${n(rest, 'class')} that fit my schedule`));
    }
    if (next) { // a filter leaves out what this student cannot take, and says so
      const l = countFilters(F) && !F.at ? inPart(fits(hitsFor(q) ?? lines, F, null)).filter((o) => !list.includes(o) && !maybe.includes(o) && barred(o)) : [], took = l.filter((o) => wayOf(o, { D, state: store.get() })?.k !== 'only').length, only = l.length - took;
      // "Fits my schedule" keeps to the most units too, which its name does not show. Where nothing is left, every reason is named.
      const gone = F.fit && !F.at ? inPart(fits(hitsFor(q) ?? lines, { ...F, fit: false })).filter((o) => !list.includes(o) && !maybe.includes(o)) : [], meet = gone.length ? clashing() : null, clashes = gone.filter((o) => meet.has(o.id)), over = (k) => gone.filter((o) => !clashes.includes(o) && unfit(o) === k).length, units_ = over('units'), exam = !list.length && over('exam'), met = !list.length && clashes.length;
      const why = [[units_, `would take you over ${HIGH} units`], [met, `${met === 1 ? 'clashes' : 'clash'} with your schedule`], [exam, `${exam === 1 ? 'has its exam' : 'have their exams'} at the time of another`], [only, `only for students who were in ${only === 1 ? 'it' : 'them'} before`], [took, 'you took']].filter(([k]) => k);
      left.hidden = !why.length; if (why.length) left.textContent = `Not shown: ${andList(why.map(([k, t], i) => `${i ? k : n(k, 'class')} ${/^(you|only)/.test(t) ? t : `that ${t}`}`))}.`;
    }
    none.hidden = rows.length > 0 || !!thin && !thin.hidden || !!q.trim() && !!answered && found.also !== 'reading' && !countFilters(F); if (none.hidden) return;
    const on = countFilters(F), free = q.trim() && on ? (next ? classes({ ...NONE, q }) : courses(LONG, q).yes).length : 0, quoted = `“${q.trim()}”`;
    if (found.also === 'reading') return mountIn(none, h('p.muted', 'No title matches. Reading the course descriptions.'));
    mountIn(none, h('p', next && !on && smallSays(q) || (q.trim() ? `Nothing${next ? ` in ${name}` : ''} matches ${quoted}${on ? ' with these filters' : ''}${Array.isArray(found.also) ? ' in a title or a description' : ''}.` : `No ${w1} passes every filter.`)),
      free > 0 ? h('button.btn', { type: 'button', onClick: () => { set({ ...empty, part: F.part, q }); input.focus({ preventScroll: true }); } }, `Show ${free === 1 ? 'the 1 match' : `all ${free} matches`}`) : null,
      h('div.row', h('button.btn', { type: 'button', onClick: reset }, !q.trim() ? 'Clear filters' : on ? 'Clear search and filters' : 'Clear search'),
        next && q.trim() && h('a.btn', { href: '#/courses', onClick: () => { kept.q.long = q; kept.long = { ...LONG }; } }, 'Search all years')));
  }

  // ---- the page
  const thin = next && h('p.cthin', { hidden: true }), left = next && h('p.cleft.muted', { hidden: true });
  const listName = h('h2.sr-only', { id: 'course-list' }, next ? 'List of classes' : 'List of courses'); vl.el.setAttribute('aria-labelledby', 'course-list');
  const cols = next ? ['Class', 'When, units, exam or paper', 'Enrolled last time, Honors', ''] : ['Course', 'Fall', 'Spring', `Offered since ${termLabel(index.codes[0])}`, ''];
  const head = h('div.chead', { 'aria-hidden': 'true' }, cols.map((x) => h('span', x))), where = h('span'), fix = h('span'), bar = next && h('div.cbar.no-print', { role: 'region', 'aria-label': 'My schedule' }, h('div', where, fix), h('a.btn.primary', { href: '#/' }, 'View schedule'));
  function drawBar() { if (!bar) return; where.textContent = barLine(totals(withUnits(picks(), store.get().plan[term], store.get().bids[term]?.status), store.get().plan[term]), store.shownScheds(term).length > 1 && store.schedLabel(term));
    const two = conflicts(picks()).find(([a, b]) => a.g !== b.g); mountIn(fix, two && h('button.btn.link', { type: 'button', 'aria-label': `Clash: choose one, ${two[0].title} or ${two[1].title}`, onClick: () => openClash(...two, { D, store, term }) }, 'Clash: choose one')); }
  function flash(id) { for (const x of [where, rowsIn().find((r) => idIn(r) === id)?.querySelector('.cadd')]) if (x) { x.classList.remove('is-hit'); void x.offsetWidth; x.classList.add('is-hit'); } } // says that it worked
  el.append(h('div.page.courses' + (next ? '.is-next' : '.is-long') + (aged ? '.no-sizes' : ''),
    h('header.cheadline', h('h1', { tabindex: '-1' }, next ? `${name} classes` : 'All YLS courses')),
    h('div.controls', h('div.search', icon('search'), input), toggleBtn), panel, h('div.cstatus', h('div.ckinds', { role: 'group', 'aria-label': 'Kind of course' }, tabs), count, chips, clear, sort, !next && h('a.cprofs', { href: '#/profs' }, 'Professors')), aged && h('p.csizes.muted.small', sizesNote(D)), people, head, listName, vl.el, none, thin, left, next && h('p.cfresh.muted.small', `${D.freshness.text}.`), bar));

  // ---- the keyboard, while the list or the search has the focus
  const idOf = (x) => (next ? x.id : x.key), idIn = (e) => e.dataset.id ?? e.dataset.gid, rowsIn = () => [...vl.el.querySelectorAll('.crow')];
  function mark(id) { kept.active[view] = id; for (const r of rowsIn()) r.classList.toggle('is-active', idIn(r) === id); }
  vl.el.addEventListener('focusin', (e) => { const r = e.target.closest('.crow'); if (r) mark(idIn(r)); });
  function goTo(i) {
    const x = items[i]; if (!x) return; const id = idOf(x); mark(id); const find = () => rowsIn().find((r) => idIn(r) === id);
    if (!find()) vl.scrollToKey(id, { block: 'nearest' });
    const r = find(); if (r) { r.classList.add('is-active'); r.focus({ preventScroll: true }); r.scrollIntoView({ block: 'nearest' }); }
    if (!next) follow(x.g);
  }
  ctx.step = (by, id) => goTo(Math.min(items.length - 1, Math.max(0, items.findIndex((x) => idOf(x) === id) + by))); // the arrow keys, pressed in the pane beside the list
  function onKey(e) {
    if (e.ctrlKey || e.metaKey || e.altKey || e.defaultPrevented) return; const t = e.target, id = kept.active[view];
    if (t === input) { if ((e.key === 'ArrowDown' || e.key === 'Enter') && items.length) { e.preventDefault(); goTo(0); } return; }
    const at = items.findIndex((x) => idOf(x) === id), down = e.key === 'j' || e.key === 'ArrowDown', up = e.key === 'k' || e.key === 'ArrowUp';
    if (down || up) { e.preventDefault(); goTo(Math.min(items.length - 1, Math.max(0, at + (down ? 1 : -1)))); }
    else if (e.key === '/') { e.preventDefault(); input.focus(); input.select(); }
    else if (e.key === 'Enter' && at >= 0 && t.matches('.crow')) { e.preventDefault(); address(); next ? openOffering(items[at], ctx) : openCourse(items[at].g, ctx); }
  }
  for (const x of [input, vl.el]) x.addEventListener('keydown', onKey);

  paint(); drawBar(); address(); learnNeed();
  // Before a link leads away, the address gets the last words typed. The tab one is on goes to the top and keeps the filters.
  const onClick = (e) => { address(); if (e.target.closest?.('a')?.getAttribute('href') === key && location.hash !== key && !(e.metaKey || e.ctrlKey || e.shiftKey || e.button)) { e.preventDefault(); scrollTo(0, 0); } };
  addEventListener('click', onClick, true);
  // A class that was added stays where it is until the list is opened or changed again. Rows above it may get a line about a clash, or lose one: the pressed row keeps its place on the screen all the same.
  let pressed = null; const onPress = (e) => {
    const row = e.target.closest('.cadd')?.closest('.crow'); if (!row) return; if (e.detail > 1 && pressed?.row === row && e.timeStamp - pressed.at < 600) { e.preventDefault(); return e.stopPropagation(); } // the second half of a double click would take the class off again
    pressed = { row, y: row.getBoundingClientRect().top, at: e.timeStamp };
  };
  if (next) vl.el.addEventListener('click', onPress, true);
  const hold = () => { const { row, y } = pressed ?? {}; if (row?.isConnected && performance.now() - pressed.at < 1000) scrollBy(0, row.getBoundingClientRect().top - y); };
  const unsub = store.subscribe((_, what) => {
    if (what === 'filters' || what === 'note') return; drawBar(); shut.clear(); full.clear(); wheres.clear(); sieve?.forget();
    if (next) { learnNeed(); /undo|import|other tab/.test(what) ? paint() : queueMicrotask(hold); } else { told = null; for (const r of rowsIn()) r.refresh(); syncs.forEach((f) => f()); } // the list itself stays, also when a course no longer passes: it must not jump away under the hand
  });
  if (!sizesLoaded()) loadSizes().then((ok) => { if (!alive) return; if (!ok) { noSizes = true; return F.size.length && paint(); } sieve = null; for (const r of index?.rows ?? []) delete r.w; invalidateRows(); if (!F.size.length && (scrollY > 80 || vl.el.contains(document.activeElement))) next || vl.refresh(); else paint(); }); // the order never changes under someone who is reading the list
  return { unmount() { alive = false; if (next && scrollY < 200) kept.clash = null; unsub(); clearTimeout(sayT); clearTimeout(later); removeEventListener('click', onClick, true); } };
}
