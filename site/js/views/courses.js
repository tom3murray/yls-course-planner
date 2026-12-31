// "Courses": one page, two views. next: the classes of the coming term, to add to the schedule. long: every course in
// the years we cover, to save or add to the plan. Each view keeps its own search and filters while the page stays open.
import { h, icon, announce, mountIn, dialog } from '../lib/dom.js';
import { DAYS, DAYS_LONG, ENROLL, meets, units, termLabel, lastName, nextTermCode, seasonOf, sep } from '../lib/format.js';
import { makeSearch } from '../lib/search.js';
import { NONE, COUNTS, askedFor, keeps, addOn as addOnClass, byTitle, bySize, countFilters, toAddress, fromAddress } from '../lib/filters.js';
import { LONG, longFilters } from '../lib/longfilters.js';
import { honorsWords } from '../lib/honors.js';
import { n, totals, withUnits, unitLine, clashesWith } from '../lib/schedule.js';
import { usualTeachers, lastTeachers, nextTeachers, enrollmentRange } from '../lib/usual.js';
import { loadSizes, sizesLoaded, lastSize, sizeWords } from '../lib/sizes.js';
import { profId } from '../lib/profhist.js';
import { NARROW, standing, whereInPlan } from '../lib/planops.js';
import { loadPast, pastLoaded, spanWords } from '../lib/past.js';
import { vlist, invalidateRows } from '../components/vlist.js';
import { planButton, planWords } from '../components/addplan.js';

const has = (o, k) => (o.req ?? []).includes(k); // years taken from printed bulletins do not say what a class counts for

// Fieldwork, directed research and the like go with another class or are arranged with a professor, so they come after the classes one chooses from (as in lib/filters.js).
const addOn = (title) => /fieldwork|directed (research|reading)|supervised|independent (writing|study|research)/i.test(title);
/** "Schedule A: 9 units of at least 12". No name when there is only one schedule. */
export const barLine = (t, name) => (name ? name + ': ' : '') + unitLine(t).join('').replace(/^N/, name ? 'n' : 'N');

// Names, each a link to the professor's page.
const profLinks = ({ prof }, D) => (!prof.length ? 'Professor not posted' : prof.map((p, i) => { const id = profId(p, D); return [sep(i, prof.length), D.prof.has(id) ? h('a', { href: '#/prof/' + encodeURIComponent(id) }, p) : p]; }));

// ---- all years: what each course says about itself, worked out once
const RECENT = 8, cache = new WeakMap();
/** When a course has run, in two short lines: ["Spring 2026", "5 of the last 8 terms"]. The coming term does not count yet. codes: every term we cover, oldest first. */
export function ranWords(terms, codes, next) {
  const on = [...terms].filter((t) => t < next).sort(), last = codes.filter((t) => t < next).slice(-RECENT), recent = on.filter((t) => last.includes(t)).length;
  if (!on.length) return ['', ''];
  return [termLabel(on.at(-1)), on.length === 1 ? 'once' : recent ? `${recent} of the last ${last.length} terms` : `${on.length} terms, from ${termLabel(on[0])}`];
}
/** When to expect it. A posted class is a fact, and the row names its professors; anything else is our estimate, and says so. season: 'fall' or 'spring' when the student asked for those terms. */
export function expectWords(g, terms, D, season) {
  const a = nextTermCode(D.next), ahead = [a, nextTermCode(a)], odds = (t) => g.fc?.[seasonOf(t)] ?? 0, likely = ahead.filter((t) => odds(t) >= 0.5), asked = likely.find((t) => seasonOf(t) === season), sure = asked ?? likely[0], maybe = odds(ahead[1]) > odds(a) ? ahead[1] : a;
  if (terms.has(D.next)) return [termLabel(D.next), asked ? `likely ${termLabel(asked)}, our estimate` : ''];
  return sure ? [`Likely ${termLabel(sure)}`, 'our estimate'] : odds(maybe) >= 0.25 ? [`Maybe ${termLabel(maybe)}`, 'our estimate'] : ['Not expected soon', 'our estimate'];
}
// P: the years from the printed bulletins (lib/past.js), once loaded. They add terms, former professors to search for, and the courses
// that no longer run. Everything else a row says comes from the catalog.
function courseIndex(D, P) {
  if (cache.has(P ?? D)) return cache.get(P ?? D);
  const recent = D.terms.map((t) => t.code).sort(), codes = [...(P?.terms ?? []), ...recent].sort(), last = recent.slice(-RECENT);
  const rows = D.groups.map((g) => {
    const terms = new Set([...(P?.group.get(g.id)?.off ?? []), ...g.off].map((o) => o.t)), latest = g.off.at(-1), on = last.filter((c) => terms.has(c));
    return { key: g.id, g, terms, latest, n: on.length, first: has(latest, 'first'), saysWork: [...g.off].reverse().find((o) => o.ev) ?? latest,
      part: addOn(g.title) ? 2 : NARROW.test(g.title) || g.off.some((o) => o.en === 'clinic' || (has(o, 'exp') && has(o, 'nodrop'))) ? 1 : 0 };
  });
  for (const g of P?.group.values() ?? []) if (g.gone) {
    rows.push({ key: g.id, g, terms: new Set(g.off.map((o) => o.t)), latest: g.off.at(-1), n: 0, first: false, gone: true, part: 3, saysWork: [...g.off].reverse().find((o) => o.ev) ?? g.off.at(-1) });
  }
  const search = makeSearch(P ? { ...D, groups: rows.map(({ g, gone }) => (gone ? { ...g, offered: [] } : { ...g, off: [...(P.group.get(g.id)?.off ?? []), ...g.off] })) } : D);
  const index = { rows, codes, search, byId: new Map(rows.map((r) => [r.key, r])) };
  cache.set(P ?? D, index); return index;
}
// Links such as #/courses/exp come from a degree requirement and open the list with that filter on.
const NEEDS = { exp: { req: 'exp' }, pr: { req: 'pr' }, ccc: { req: 'ccc' }, crim: { req: 'crim' }, writing: { work: 'paper' } };
const ethics = (r) => !r.part && /ethics|professional responsib|legal profession\b/i.test(r.g.title);
const PARTS = ['', 'Clinics, reading groups and workshops', 'Fieldwork and directed research', 'Not listed in recent years'];

// Remembered while the page stays open, for each view on its own.
const kept = { q: { next: '', long: '' }, next: { ...NONE }, long: { ...LONG }, sort: { next: 'big', long: 'common' }, clash: null, open: { next: false, long: false }, active: { next: null, long: null } };
// A new or different schedule starts with the whole list of next term's classes: an old search would hide what the student came to add.
let watched = false, moved = false, wrote = ''; // moved: since the list was last open. wrote: the address it last gave itself
function watch(store, term) {
  if (watched) return; watched = true; const which = () => store.schedOf(term).active + '/' + store.shownScheds(term).length; let was = which(); // the count: deleting one moves the others up
  store.subscribe(() => { const now = which(); if (now !== was) { was = now; moved = true; } });
}
function startFresh() { kept.q.next = ''; kept.next = { ...NONE }; kept.sort.next = 'big'; kept.clash = kept.active.next = null; kept.open.next = false; }

export async function mount(el, { D, store, params = [], go, view = /^#\/next/.test(location.hash) ? 'next' : 'long' }) {
  const next = view === 'next', offer = next ? import('../components/offer.js') : {}; // only next semester has classes to open and add
  const { openOffering, nameOf, notesOf, paintAdd, picksIn, toggle, track, workOf, enrollHow } = await offer;
  const term = D.next, name = termLabel(term), all = D.byTerm.get(term), ctx = { D, store, term, onChange: (o, on) => on && flash(o.id), get said() { return !kept.q.next.trim(); } }, phone = matchMedia('(max-width:760px)').matches;
  let index = next ? null : courseIndex(D, pastLoaded()); const search = next ? makeSearch(D) : null;
  const empty = next ? NONE : LONG, key = next ? '#/next' : '#/courses', inAddress = { q: '', ...empty, sort: next ? 'big' : 'common' }, SORTS = next ? [['big', 'Largest classes first'], ['small', 'Smallest classes first'], ['name', 'Name']] : [['common', 'Most taken first'], ['name', 'Name']];
  const sinceTerms = () => [['', 'Any year'], ...index.codes.filter((c) => seasonOf(c) === 'fall').reverse().map((c) => [c, termLabel(c), `Offered since ${termLabel(c)}`])];
  // ---- the filters: [key, legend, kind, choices]. A choice is [value, words on the button, words on its chip].
  const GROUPS = next ? [
    // In the order a student asks. Each choice says what it means, so there is nothing to explain below.
    ['off', 'No class on', 'many', (all.some((o) => o.m.some((m) => m[0] > 5)) ? [1, 2, 3, 4, 5, 6, 7] : [1, 2, 3, 4, 5]).map((d) => [d, DAYS[d], `No class on ${DAYS_LONG[d]}`])],
    ['units', 'Units', 'set', [['', 'Any number'], [1, '1 unit'], [2, '2 units'], [3, '3 units'], [4, '4 or more units']]],
    ['work', 'Exam or paper', 'pick', [['', 'Either'], ['exam', 'Exam'], ['noexam', 'Paper']]],
    ['small', 'Class size', 'flag', [['', 'Any size'], ['1', '15 or fewer students']]],
    ['nocap', 'Honors limit', 'flag', [['', 'Any'], ['1', 'Usually no limit', 'Usually no Honors limit']]],
    ['req', 'Counts toward', 'set', [['', 'Any requirement'], ...Object.entries(COUNTS)]],
    ['en', 'How to enroll', 'set', [['', 'Any way'], ['open', 'Open to anyone'], ['limited', 'Limited, by bid rank'], ['permission', 'Instructor’s permission'], ['clinic', 'Clinic']]],
    ['fit', 'Fits my schedule', 'check'],
  ] : [
    // What I need, then what the course is like: a row of four each on a computer.
    ['plan', 'My plan', 'pick', [['', 'All courses'], ['in', 'In my plan'], ['room', 'If there’s room'], ['out', 'Not in my plan']]],
    ['req', 'Counts toward', 'pick', [['', 'Any requirement'], ...Object.entries(COUNTS)]],
    ['when', 'When to expect it', 'pick', [['', 'Any term'], ['next', name, `Runs in ${name}`], ['fall', 'Likely in later falls'], ['spring', 'Likely in later springs']]],
    ['kind', 'Kind of course', 'pick', [['', 'Any kind'], ['bl', 'Black letter', 'Black letter (estimate)'], ['clinic', 'Clinic or practicum'], ['rg', 'Reading group']]],
    ['size', 'Usual class size', 'pick', [['', 'Any size'], ...[['small', '15 or fewer'], ['mid', '16 to 40'], ['large', '41 to 80'], ['huge', 'Over 80']].map(([v, t]) => [v, t, `${t} students`])]],
    ['units', 'Units', 'pick', [['', 'Any number'], ['1', '1 unit'], ['2', '2 units'], ['3', '3 units'], ['4', '4 or more', '4 or more units']]],
    ['work', 'Exam or paper', 'pick', [['', 'Either'], ['exam', 'Exam'], ['paper', 'Paper']]],
    ['since', 'Offered since', 'pick', sinceTerms()],
  ];
  // What the list shows at first: a link that asks for one thing (#/next/pr), else the filters in the address, else those of the last visit.
  const swapFor = (crn) => all.find((o) => o.crn === crn);
  const want = next ? askedFor(params[0]) : Object.hasOwn(NEEDS, params[0] ?? '') ? NEEDS[params[0]] : null;
  const fresh = next && moved; if (next) { watch(store, term); moved = false; if (fresh) startFresh(); }
  const linked = want ? { ...inAddress, ...want } : fresh && location.hash === wrote ? null : fromAddress(location.hash, inAddress, (k, v) => (k === 'at' ? next && !!swapFor(v) : k === 'sort' ? SORTS.some(([x]) => x === v) : k === 'since' ? /^20\d\d03$/.test(v) : GROUPS.find((g) => g[0] === k)?.[3].some(([x]) => x && x === v)));
  if (linked) { const { q, sort: by, ...f } = linked; kept.q[view] = q; kept[view] = next ? { ...f, q } : f; if (!want) kept.sort[view] = by; kept.active[view] = null; }
  if (!sizesLoaded()) await Promise.race([loadSizes(), new Promise((r) => setTimeout(r, 700))]); // the order needs them, and must not change under a hand
  let F = kept[view], items = [], alive = true, sayT, asked = false; // asked: the student changed something, so the new count is worth saying
  const picks = () => picksIn({ t: term }, D, store);
  // Keeps the address in step. While a dialog is open the history entry is the dialog's own, so this waits until it is closed.
  let later; const address = () => {
    clearTimeout(later); if (!alive || location.hash.split('/')[1] !== key.slice(2)) return; if (history.state?.dlg) { later = setTimeout(address, 100); return; }
    const text = toAddress({ ...F, q: kept.q[view], sort: kept.sort[view] }, inAddress), to = key + (text && '/' + text);
    if (location.hash !== to) try { history.replaceState(history.state, '', to); } catch { later = setTimeout(address, 1000); } if (next) wrote = to; // a browser may refuse many changes in a row
  };
  function set(patch) {
    asked = true; if (next) kept.clash = clash = clashing();
    const { q = kept.q[view], ...f } = patch; kept.q[view] = q; F = kept[view] = { ...F, ...f, ...(next && { q }) }; // the class filters read the words too
    if (!next && 'when' in f) invalidateRows(); // a row names the term that was asked for
    paint(); if ('q' in patch) { clearTimeout(later); later = setTimeout(address, 400); } else address();
  }
  const optionsOf = (opts) => opts.map(([v, t]) => h('option', { value: v }, t));
  const syncs = [], flip = (l, v) => (l.includes(v) ? l.filter((x) => x !== v) : [...l, v]);
  function control([k, legend, how, opts]) {
    if (how === 'check') { const c = h('input', { type: 'checkbox', onChange: () => set({ [k]: c.checked }) }); syncs.push(() => { c.checked = F[k]; }); return h('label.ccheck', c, legend); }
    if (how === 'set' || how === 'flag') { // one choice at a time. An address may ask for several, and then the field names them
      const now = () => (how === 'flag' ? (F[k] ? '1' : '') : F[k].length > 1 ? 'more' : String(F[k][0] ?? '')), more = h('option', { value: 'more' }), s = h('select.input', { 'data-filter': k, onChange: () => set({ [k]: how === 'flag' ? !!s.value : opts.filter(([v]) => v && String(v) === s.value).map(([v]) => v) }) }, optionsOf(opts));
      syncs.push(() => { more.remove(); if (now() === 'more') { more.textContent = opts.filter(([v]) => F[k].includes(v)).map(([, t]) => t).join(' or '); s.append(more); } s.value = now(); }); return h('label.cpick', h('span', legend), s);
    }
    if (how === 'pick') { const s = h('select.input', { 'data-filter': k, onChange: () => set({ [k]: s.value }) }, optionsOf(opts)); syncs.push(() => { s.value = F[k]; }); return h('label.cpick', h('span', legend), s); }
    return h('fieldset', h('legend', legend), h('div.copts', opts.map(([v, text, long]) => {
      const on = () => (how === 'many' ? F[k].includes(v) : F[k] === v), b = h('button', { type: 'button', 'aria-label': long && (long.startsWith(text) ? long : `${text}, ${long}`), onClick: () => set({ [k]: how === 'many' ? flip(F[k], v) : on() ? '' : v }) }, text);
      syncs.push(() => b.setAttribute('aria-pressed', String(on()))); return b;
    })));
  }
  const input = h('input.input', { type: 'search', placeholder: next ? 'Class or professor' : 'Course or professor', 'aria-label': next ? 'Search classes' : 'Search courses', value: kept.q[view], autocomplete: 'off', onInput: () => { kept.active[view] = null; set({ q: input.value }); } });
  const panel = h('div.cfilters.panel.is-grid', { id: 'course-filters', role: 'group', 'aria-label': 'Filters', hidden: !kept.open[view] }, GROUPS.map(control), !next && h('p.cabout', `Before ${termLabel(D.terms[0].code)} the record has no class sizes or requirements, and often no exam or paper, so courses that might match come last. Later terms and black letter are our estimates.`), h('button.btn.primary.cdone', { type: 'button', onClick: () => { if (sheet) return sheet(); toggleBtn.click(); toggleBtn.focus({ preventScroll: true }); scrollTo(0, 0); } }));
  const toggleBtn = h('button.btn.cfilter-btn', { type: 'button', 'aria-expanded': String(kept.open[view]), 'aria-controls': 'course-filters', onClick: () => { if (matchMedia('(max-width:760px)').matches) return asSheet(); kept.open[view] = !kept.open[view]; panel.hidden = !kept.open[view]; drawTally(); toggleBtn.setAttribute('aria-expanded', String(kept.open[view])); } }, 'Filters');
  let sheet = null; // on a phone the filters open in a sheet, so that the list stays where it is
  function asSheet() {
    kept.open[view] = panel.hidden = false; drawTally(); sheet = dialog('Filters', panel); const was = F; toggleBtn.setAttribute('aria-expanded', 'true');
    panel.closest('dialog').addEventListener('close', () => { sheet = null; panel.hidden = true; toggleBtn.setAttribute('aria-expanded', 'false'); el.querySelector('.controls')?.after(panel); if (F !== was) scrollTo(0, 0); });
  }
  const reset = () => { input.value = ''; set({ ...empty, q: '' }); input.focus({ preventScroll: true }); };
  const order = h('select', { onChange: () => { kept.sort[view] = order.value; if (next) kept.clash = clash = clashing(); paint(); address(); } }, SORTS.map(([v, t]) => h('option', { value: v }, t))), sort = h('label.csort', 'Order', order);
  order.value = kept.sort[view];
  const count = h('p.count'), chips = h('span.cchips'), clear = h('button.btn.link', { type: 'button', onClick: reset }, 'Clear all'), none = h('div.cnone', { hidden: true });
  // Each filter that is on, by name. Pressing one takes it off.
  function drawChips() {
    const on = GROUPS.flatMap(([k, legend, how, opts]) => (how === 'check' || how === 'flag' ? (F[k] ? [[k, opts?.[1][2] ?? opts?.[1][1] ?? legend, false]] : []) : opts.filter(([v]) => v && [F[k]].flat().includes(v)).map(([v, t, long]) => [k, long ?? t, how === 'pick' ? '' : v, how !== 'pick']))); // [key, words, value when off]
    if (next && swapFor(F.at)) on.unshift(['at', `At the same time as ${swapFor(F.at).title}`, '']);
    mountIn(chips, on.map(([k, text, off, many]) => h('button.btn.cchip', { type: 'button', 'aria-label': `Remove filter: ${text}`, onClick: () => { set({ [k]: many ? flip(F[k], off) : off }); (chips.querySelector('button') ?? toggleBtn).focus(); } }, text, icon('x'))));
    clear.hidden = on.length < 2; toggleBtn.lastChild.textContent = on.length ? `Filters (${on.length})` : 'Filters';
  }

  // ---- one row. The words in .cw read well on a phone and to a screen reader; on a wide screen the column heading says them.
  // .sr-only: the column heading again, for a screen reader, which goes through a row without seeing the top of the list.
  const w = (t) => h('span.cw', t), sr = (t) => h('span.sr-only', t), cell = (cls, ...v) => h('div.' + cls, ...v);
  const opens = (fn) => (e) => { if (!e.target.closest('a,button') && !String(getSelection())) fn(); };
  function classRow(o) {
    const limit = honorsWords(o), btn = h('button.btn.cadd', { type: 'button', onClick: () => toggle(o, ctx) }), note = h('p.cnote'), onIt = sr(''), size = cell('c-size'), facts = h('p.c-facts'), wk = workOf(o), seats = o.cap ? `${n(o.cap, 'seat')} now` : '', times = o.m.length ? meets(o.m).split('; ') : [];
    const row = h('article.crow', { 'data-id': o.id, tabindex: '-1', 'aria-label': nameOf(o, D), onClick: opens(() => openOffering(o, ctx)) },
      cell('c-title', h('h2', { 'aria-level': '3' }, h('button.offer-title', { type: 'button', onClick: () => openOffering(o, ctx) }, o.title), onIt), h('p.c-prof', profLinks(o, D)), note),
      cell('c-when' + (times.length > 1 ? '.is-two' : ''), times.length ? times.map((x) => { const [, d, t] = /^(.*?) (\d.*)$/.exec(x); return h('span', h('span', d), ' ', h('span', t)); }) : 'No set time', h('small', units(o).replace('–', ' to '))),
      // On a wide screen each fact has its own column. On a phone the ones that decide are one line, and the rest is in the details (css/views/courses.css).
      size, cell(wk ? 'c-work' : 'c-work.muted', sr('Exam or paper: '), wk || 'None'), cell(/^40/.test(limit) ? 'c-limit' : 'c-limit.muted', limit === 'Not stated' ? '' : [sr('Honors limit: '), limit]), facts, btn);
    row.refresh = () => {
      const on = store.picksOf(term).includes(o.crn), list = notesOf(o, ctx), last = lastSize(o, D);
      paintAdd(btn, o, store, nameOf(o, D)); row.classList.toggle('is-in', on); row.setAttribute('aria-label', nameOf(o, D) + (on ? ', on my schedule' : '')); onIt.textContent = on ? ', on my schedule' : ''; note.textContent = list[0]?.text ?? ''; note.classList.toggle('is-soft', !!list[0]?.soft); note.classList.toggle('is-ink', ['taken', 'twin'].includes(list[0]?.k));
      const way = o.en === 'open' ? '' : enrollHow(o).replace(/^See .*/, ''); // open to anyone is the usual way, so only another one is worth a word
      // The students last time, and never the seats of that year: the seats here are this term's.
      const past = last && sizeWords({ ...last, cap: null, was: /seats/.test(last.was) ? `a ${last.cap < o.cap ? 'smaller' : 'larger'} class` : last.was }, '');
      mountIn(size, past && [sr('Enrolled last time: '), past], (way || seats) && h('small', [way, seats].filter(Boolean).join(', ')));
      facts.textContent = [units(o).replace('–', ' to '), wk.toLowerCase(), limit === '40%' ? '40% Honors limit' : /^40/.test(limit) && 'Honors 40% if over 15', past || seats].filter(Boolean).join(', ');
    };
    row.refresh(); track(row, ctx); return row;
  }
  // ---- long view: its button opens the terms of the plan (components/addplan.js)
  function goneRow({ g, terms }) { // only when it ran and who taught it: it cannot be planned
    const [ran, often] = ranWords(terms, index.codes, term), usual = usualTeachers(g, D), names = usual?.list.map((t) => t.name) ?? lastTeachers(g, D), row = h('article.crow', { 'data-gid': g.id, tabindex: '-1', 'aria-label': g.title, onClick: opens(() => go('course/' + encodeURIComponent(g.id))) },
      cell('c-title', h('h2', { 'aria-level': '3' }, h('a', { href: '#/course/' + encodeURIComponent(g.id) }, g.title)), g.off.at(-1).u != null && h('p.muted', units(g.off.at(-1))), h('p.cwhy', found.who.length ? taughtWords(g) : '')),
      cell('c-who', names.length > 0 && [usual ? (terms.size > 1 ? 'Usually ' : '') : 'Varied, last ', profLinks({ prof: names }, D)]), cell('c-size'), cell('c-line', `Not listed since ${ran}`),
      cell('c-ran', 'Last listed ', ran, w(', '), h('small', often)), cell('c-soon.muted', 'Not listed since then'), h('div.cacts'));
    row.refresh = () => {}; return row;
  }
  function taughtWords(g) { // why a search for a professor found this course, unless the row names them already
    const t = index.search.taughtIn(g, found.who); if (!t || t >= term) return '';
    return `${lastName(g.off.find((o) => o.t === t && o.prof.some((p) => found.who.includes(p))).prof.find((p) => found.who.includes(p)))} taught this in ${termLabel(t)}`;
  }
  const phoneLine = (size, then) => { // "16 to 123 enrolled, runs Spring 2027"
    const l = [size && (/enrolled/.test(size) ? size : size + ' enrolled'), then].filter(Boolean).join(', '); return l && l[0].toUpperCase() + l.slice(1);
  };
  function courseRow(r) {
    if (r.gone) return goneRow(r);
    const { g } = r, btn = planButton(g, ctx, '.cadd'), id = g.id, usual = usualTeachers(g, D), now = usual ? usual.list.map((t) => t.name) : lastTeachers(g, D), [ran, often] = ranWords(r.terms, index.codes, term), [when, est] = expectWords(g, r.terms, D, F.when), size = enrollmentRange(g, D);
    const note = h('p.cnote.is-soft'), here = r.terms.has(term), lead = here ? nextTeachers(g, D) : [], also = here && usual && !now.some((n) => lead.includes(n)) ? now : [], since = found.who.length ? taughtWords(g) : '', seen = h('p.cwhy', since);
    const row = h('article.crow', { 'data-gid': id, tabindex: '-1', 'aria-label': g.title, onClick: opens(() => go('course/' + encodeURIComponent(id))) },
      cell('c-title', h('h2', { 'aria-level': '3' }, h('a', { href: '#/course/' + encodeURIComponent(id) }, g.title)), r.latest.u != null && h('p.muted', units(r.latest)), seen, note),
      cell('c-who', here ? [lead.length > 0 && sr('Taught by '), profLinks({ prof: lead.slice(0, 3) }, D), lead.length > 3 && ` and ${n(lead.length - 3, 'other')}`, h('small', w(' '), `in ${when}`, also.length > 0 && [', usually ', profLinks({ prof: also }, D)])] : now.length > 0 && [usual ? (r.terms.size > 1 ? 'Usually ' : '') : 'Varies, last ', profLinks({ prof: now }, D)]),
      cell('c-size', size, size && !/enrolled/.test(size) && w(' enrolled')),
      cell('c-ran', ran && [w('Last ran '), ran, w(', '), h('small', often)]),
      cell('c-line', phoneLine(size, here ? `runs ${when}${est && ', ' + est.replace(', our estimate', ' (estimate)')}` : /^Not/.test(when) ? ran && `last ran ${ran}` : `${when[0].toLowerCase()}${when.slice(1)} (estimate)`)),
      cell('c-soon', here && w('Runs in '), when, est && [w(', '), h('small', est)]),
      h('div.cacts', btn));
    row.refresh = () => { btn.refresh(); note.textContent = planWords(id, ctx); };
    row.refresh(); return row;
  }
  const drawnRows = new Map(), vl = vlist({ items: [], key: (r) => (next ? r.id : r.key) ?? 'head ' + r.head, estimate: phone ? (next ? 104 : 190) : 74,
    render: (r) => { if (r.head) return h('h2.cpart', r.head); if (!next) return courseRow(r); let x = drawnRows.get(r.id); if (!x) drawnRows.set(r.id, (x = classRow(r))); return x; } });
  if (fresh) vl.el.vlist.restore = () => (scrollTo(0, 0), 0); // and from its top, not from the old place

  // ---- what the list holds
  const often = (a, b) => b.w - a.w || b.n - a.n || b.terms.size - a.terms.size || a.g.title.localeCompare(b.g.title); // what most students take, in most years, comes first
  // The enrollment to compare by: the last time, if that was the same kind of class.
  const usualSize = (o) => { const s = lastSize(o, D); return s && !s.was ? s.n : null; };
  // Ordinary classes, then those that clash with the schedule, then clinics, reading groups and workshops, then fieldwork and directed research. What was on
  // the schedule when the page opened is above them all. The clashes are sorted anew when the student changes the list or comes back to its top, never
  // while adding or after a look at the schedule: the list must keep its place. The row itself always says what it clashes with.
  // By name the list is one alphabet, where a class is looked up: a clash does not move it.
  let mineFirst = new Set(next ? picks().map((o) => o.id) : []); const bySizes = () => kept.sort.next !== 'name' && sizesLoaded();
  const clashing = () => { const l = picks(); return new Set(l.length ? all.filter((o) => clashesWith(o, l).length).map((o) => o.id) : []); };
  let clash = null; if (next) { const now = clashing(); clash = kept.clash = kept.clash ? new Set([...kept.clash].filter((id) => now.has(id))) : now; }
  const partOf = (o) => (mineFirst.has(o.id) ? -1 : addOnClass(o) ? 3 : bySizes() && (o.en === 'clinic' || NARROW.test(o.title)) ? 2 : kept.sort.next !== 'name' && clash.has(o.id) ? 1 : 0);
  const fits = (l, f) => { const c = { picks: picks(), size: usualSize, swap: swapFor(f.at) }; return l.filter((o) => keeps(o, f, c)); };
  function classes(f) {
    const hits = search.offerings(term, f.q), l = fits(hits ?? all, f); if (hits) return l;
    return (bySizes() ? bySize(l, usualSize, kept.sort.next === 'small') : byTitle(l)).sort((a, b) => partOf(a) - partOf(b));
  }
  const wheres = new Map(), placeOf = (g) => { if (!D.group.has(g)) return null; if (!wheres.has(g)) wheres.set(g, whereInPlan(g)); return wheres.get(g); };
  let sieve = null, base = []; // base: the courses the filters choose from
  const filters = () => (sieve ??= longFilters({ D, state: store.get(), falls: index.codes.filter((c) => seasonOf(c) === 'fall'), where: placeOf }));
  function courses(f, q) { // -> {yes, maybe}
    const hits = index.search.groups(q); base = hits ? hits.map((g) => index.byId.get(g.id)).filter(Boolean) : index.rows;
    const out = filters().pick(base, f, !!hits); if (hits) return out;
    // For a requirement, courses about it come before those that also happen to count: legal ethics before a clinic.
    const fit = (r) => (f.req === 'pr' && ethics(r) ? 2 : 0) + (f.req && has(r.latest, f.req) ? 1 : 0), named = kept.sort.long === 'name', rank = (r) => (f.plan === 'room' ? placeOf(r.key).rank : 0);
    for (const r of index.rows) r.w ??= r.gone ? 0 : standing(r.g, D) + 0.3 * Math.max(r.terms.has(term) ? 1 : 0, r.g.fc?.fall ?? 0, r.g.fc?.spring ?? 0); // for a plan, a course also has to come back
    const by = (l) => l.sort((a, b) => a.part - b.part || (named ? a.g.title.localeCompare(b.g.title) : rank(a) - rank(b) || fit(b) - fit(a) || often(a, b))); return { yes: by(out.yes), maybe: by(out.maybe) };
  }
  function drawTally() { // how many courses each choice would leave, beside it
    if (next || panel.hidden) return; const t = filters().tally(base, F, !!kept.q.long.trim());
    for (const [k,,, opts] of GROUPS) for (const [i, x] of [...panel.querySelector(`[data-filter=${k}]`).options].entries()) if (x.value) x.textContent = x.value === F[k] ? opts[i][1] : `${opts[i][1]} (${t[k][x.value] ?? 0})`;
  }
  const heads = (list) => { // while browsing, a heading where the kind of course changes
    const of = next ? (o) => { const p = partOf(o); return p < 0 ? '' : p === 1 ? 'Clash with my schedule' : p ? PARTS[p - 1] : bySizes() && usualSize(o) == null ? 'Classes with no past enrollment to compare' : ''; } : (r) => PARTS[r.part];
    const out = []; let at = ''; for (const x of list) { const t = of(x); if (t !== at) { at = t; if (t) out.push({ head: t }); } out.push(x); } return out; // my own classes are on top, marked by their rows and not by a heading
  };
  // What a search found beyond titles. who: the professors it names. also: classes whose description has the words, read only when few titles do, a moment after the typing stops.
  const found = { who: [], q: '', also: null }, people = h('div.cpeople', { hidden: true }), S = () => (next ? search : index.search); let readT;
  function drawPeople(q) {
    const who = q.trim() ? S().people(q) : [], was = found.who.join(); found.who = who; if (was !== who.join() && !next) invalidateRows();
    const l = who.map((p) => D.prof.get(profId(p, D))).filter(Boolean); people.hidden = !l.length;
    mountIn(people, l.map((p) => { const k = new Set(p.off.filter((o) => o.t === term).map((o) => o.g)).size; return h('a.cperson', { href: '#/prof/' + encodeURIComponent(p.id) }, h('strong', p.name), h('span', k ? `Teaches ${n(k, 'class')} in ${name}. See all` : `Not teaching in ${name}. See past classes`)); }));
  }
  function described(list, q) { // -> the rows to add under the ones found by title
    if (found.q !== q) { found.q = q; found.also = null; clearTimeout(readT);
      if (S().wantsDesc(q, next && term) && !navigator.connection?.saveData) { found.also = 'reading'; readT = setTimeout(() => S().searchDesc(next ? [term] : D.terms.map((t) => t.code), q).catch(() => []).then((l) => { if (alive && found.q === q) { found.also = l; asked = true; paint(); } }), 300); } }
    if (!Array.isArray(found.also)) return [];
    const have = new Set(list.map((x) => (next ? x.id : x.key))); if (next) return fits(found.also, F).filter((o) => !have.has(o.id));
    return filters().pick([...new Set(found.also.map((o) => index.byId.get(o.g)).filter(Boolean))], F, true).yes.filter((r) => !have.has(r.key));
  }
  function paint() {
    const q = kept.q[view]; drawPeople(q); const { yes, maybe } = next ? { yes: classes(F), maybe: [] } : courses(F, q), extra = q.trim() ? described([...yes, ...maybe], q) : [], list = [...yes, ...extra], total = next ? classes({ ...NONE }).length : index.rows.filter((r) => !r.first).length, w1 = next ? 'class' : 'course';
    const rows = [...(q.trim() ? yes : heads(yes)), ...(extra.length ? [{ head: 'Mentioned in the description' }, ...extra] : []), ...(maybe.length ? [{ head: 'These might match, but our record does not say' }, ...maybe] : [])];
    items = rows.filter((x) => !x.head); vl.set(rows); mark(kept.active[view]); sort.hidden = !!q.trim(); vl.el.hidden = head.hidden = listName.hidden = !rows.length;
    count.textContent = list.length === total || q.trim() && list.length > total ? n(list.length, w1) : `${list.length} of ${n(total, w1)}`;
    panel.lastChild.textContent = `Show ${n(list.length, w1)}`; syncs.forEach((f) => f()); drawChips(); drawTally(); if (asked) { clearTimeout(sayT); sayT = setTimeout(() => { asked = false; announce(count.textContent); }, 600); }
    none.hidden = rows.length > 0; if (rows.length) return;
    const on = countFilters(F), free = q.trim() && on ? (next ? classes({ ...NONE, q }) : courses(LONG, q).yes).length : 0, quoted = `“${q.trim()}”`;
    if (found.also === 'reading') return mountIn(none, h('p.muted', 'No title matches. Reading the course descriptions.'));
    mountIn(none, h('p', q.trim() ? `Nothing${next ? ` in ${name}` : ''} matches ${quoted}${on ? ' with these filters' : ''}${Array.isArray(found.also) ? ' in a title or a description' : ''}.` : `No ${w1} passes every filter.`),
      free > 0 ? h('button.btn', { type: 'button', onClick: () => { set({ ...empty, q }); input.focus({ preventScroll: true }); } }, `Show ${free === 1 ? 'the 1 match' : `all ${free} matches`}`) : null,
      h('div.row', h('button.btn', { type: 'button', onClick: reset }, !q.trim() ? 'Clear filters' : on ? 'Clear search and filters' : 'Clear search'),
        next && q.trim() && h('a.btn', { href: '#/courses', onClick: () => { kept.q.long = q; kept.long = { ...LONG }; } }, 'Search all years')));
  }

  // ---- the page
  const listName = h('h2.sr-only', { id: 'course-list' }, next ? 'List of classes' : 'List of courses'); vl.el.setAttribute('aria-labelledby', 'course-list');
  const cols = next ? ['Class', 'Days, times and units', 'Enrolled last time', 'Exam or paper', 'Honors limit', ''] : ['Course', 'Taught by', 'Enrollment', 'Last ran', 'When to expect it', ''];
  const head = h('div.chead', { 'aria-hidden': 'true' }, cols.map((x) => h('span', x))), where = h('span'), bar = next && h('div.cbar.no-print', { role: 'region', 'aria-label': 'My schedule' }, where, h('a.btn.primary', { href: '#/' }, 'View schedule'));
  function drawBar() { if (!bar) return; where.textContent = barLine(totals(withUnits(picks(), store.get().plan[term])), store.shownScheds(term).length > 1 && store.schedLabel(term)); }
  function flash(id) { for (const x of [where, rowsIn().find((r) => idIn(r) === id)?.querySelector('.cadd')]) if (x) { x.classList.remove('is-hit'); void x.offsetWidth; x.classList.add('is-hit'); } } // says that it worked
  const { text, note } = D.freshness, line = h('p.muted');
  const foot = h('p.muted.small.cfoot', { hidden: true });
  const sayLine = (failed) => { // the years we cover; where the oldest come from is said at the end of the list
    line.textContent = next ? note ?? '' : pastLoaded() || failed ? spanWords(index.codes) : ''; foot.hidden = next || !(pastLoaded() || failed);
    foot.textContent = failed ? `The years before ${termLabel(D.terms[0].code)} did not load.` : `The years before ${termLabel(D.terms[0].code)} come from Yale’s printed bulletins, which list what was planned.`;
  }; sayLine();
  el.append(h('div.page.courses' + (next ? '.is-next' : '.is-long'),
    h('header.cheadline', h('h1', { tabindex: '-1' }, next ? `${name} classes` : 'All YLS courses'), line),
    h('div.controls', h('div.search', icon('search'), input), toggleBtn), panel, h('div.cstatus', count, chips, clear, sort), people, head, listName, vl.el, none, foot, next && !note && h('p.cfresh.muted.small', `${text}.`), bar));

  // ---- the keyboard, while the list or the search has the focus
  const idOf = (x) => (next ? x.id : x.key), idIn = (e) => e.dataset.id ?? e.dataset.gid, rowsIn = () => [...vl.el.querySelectorAll('.crow')];
  function mark(id) { kept.active[view] = id; for (const r of rowsIn()) r.classList.toggle('is-active', idIn(r) === id); }
  vl.el.addEventListener('focusin', (e) => { const r = e.target.closest('.crow'); if (r) mark(idIn(r)); });
  function goTo(i) {
    const x = items[i]; if (!x) return; const id = idOf(x); mark(id); const find = () => rowsIn().find((r) => idIn(r) === id);
    if (!find()) vl.scrollToKey(id, { block: 'nearest' });
    const r = find(); if (r) { r.classList.add('is-active'); r.focus({ preventScroll: true }); r.scrollIntoView({ block: 'nearest' }); }
  }
  function onKey(e) {
    if (e.ctrlKey || e.metaKey || e.altKey || e.defaultPrevented) return; const t = e.target, id = kept.active[view];
    if (t === input) { if ((e.key === 'ArrowDown' || e.key === 'Enter') && items.length) { e.preventDefault(); goTo(0); } return; }
    const at = items.findIndex((x) => idOf(x) === id), down = e.key === 'j' || e.key === 'ArrowDown', up = e.key === 'k' || e.key === 'ArrowUp';
    if (down || up) { e.preventDefault(); goTo(Math.min(items.length - 1, Math.max(0, at + (down ? 1 : -1)))); }
    else if (e.key === '/') { e.preventDefault(); input.focus(); input.select(); }
    else if (e.key === 'Enter' && at >= 0 && t.matches('.crow')) { e.preventDefault(); address(); next ? openOffering(items[at], ctx) : go('course/' + encodeURIComponent(id)); }
  }
  for (const x of [input, vl.el]) x.addEventListener('keydown', onKey);

  paint(); drawBar(); address();
  // Before a link leads away, the address gets the last words typed. The tab one is on goes to the top and keeps the filters.
  const onClick = (e) => { address(); if (e.target.closest?.('a')?.getAttribute('href') === key && location.hash !== key && !(e.metaKey || e.ctrlKey || e.shiftKey || e.button)) { e.preventDefault(); scrollTo(0, 0); } };
  addEventListener('click', onClick, true);
  // A class that was added goes to the top at once, and one that was removed goes back. The place on the page and the focus stay.
  let shifted = 0; const twice = (e) => { if (e.detail && e.target.closest('.cadd') && performance.now() - shifted < 400) { e.preventDefault(); e.stopPropagation(); } }; // the second half of a double click would land on the next class
  if (next) vl.el.addEventListener('click', twice, true);
  function regroup() {
    const now = picks().map((o) => o.id); if (now.length === mineFirst.size && now.every((id) => mineFirst.has(id))) return F.fit && paint();
    const went = new Set([...now, ...mineFirst].filter((id) => !(now.includes(id) && mineFirst.has(id)))), hold = rowsIn().find((r) => r.getBoundingClientRect().top > 0 && !went.has(idIn(r))), y = hold?.getBoundingClientRect().top, row = document.activeElement?.closest?.('.crow'), at = row && vl.el.contains(row) ? items.findIndex((x) => x.id === idIn(row)) : -1, id = items[at]?.id, below = at < 0 ? null : (items.slice(at + 1).find((x) => x.id && !went.has(x.id)) ?? items.slice(0, at).reverse().find((x) => x.id && !went.has(x.id)))?.id, still = clashing(), was = scrollY;
    mineFirst = new Set(now); kept.clash = clash = new Set([...clash].filter((x) => still.has(x))); if (at >= 0 && !kept.q.next.trim()) document.activeElement.blur(); paint(); if (kept.q.next.trim()) return; // a row that moves to the top must not take the page along
    shifted = performance.now(); const same = hold && rowsIn().find((r) => idIn(r) === idIn(hold)); if (same && (was > 0 || scrollY > 0)) scrollBy(0, same.getBoundingClientRect().top - y); // what is being read stays where it is
    if (at >= 0 && items[at]?.id === id) rowsIn().find((x) => idIn(x) === id)?.querySelector('.cadd')?.focus({ preventScroll: true }); else if (at >= 0) { const r = rowsIn().find((x) => idIn(x) === below); if (r) { r.focus({ preventScroll: true }); mark(below); } }
  }
  const unsub = store.subscribe((_, what) => {
    if (what === 'filters' || what === 'note') return; drawBar(); wheres.clear(); sieve?.forget();
    if (next) what === 'schedule' ? regroup() : paint(); else { for (const r of rowsIn()) r.refresh(); drawTally(); } // the list itself stays, also when a course no longer passes: it must not jump away under the hand
  });
  if (!next && !pastLoaded()) loadPast(D).then((P) => {
    if (!alive) return; if (!P) return sayLine(true);
    index = courseIndex(D, P); sieve = null; const since = panel.querySelector('[data-filter=since]'), opts = sinceTerms(); GROUPS.find(([k]) => k === 'since')[3] = opts;
    since.replaceChildren(...optionsOf(opts)); sayLine(); invalidateRows(); paint();
  });
  if (!sizesLoaded()) loadSizes().then((ok) => { if (!ok || !alive) return; sieve = null; for (const r of index?.rows ?? []) delete r.w; invalidateRows(); if (scrollY > 80 || vl.el.contains(document.activeElement)) next || vl.refresh(); else paint(); }); // the order never changes under someone who is reading the list
  return { unmount() { alive = false; if (next && scrollY < 200) kept.clash = null; unsub(); clearTimeout(sayT); clearTimeout(later); removeEventListener('click', onClick, true); } };
}
