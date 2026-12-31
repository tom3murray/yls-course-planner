// "Courses": one page, two views. next: the classes of the coming term, to add to the schedule. long: every course in
// the years we cover, to save or add to the plan. Each view keeps its own search and filters while the page stays open.
import { h, icon, announce, mountIn, dialog } from '../lib/dom.js';
import { DAYS, DAYS_LONG, ENROLL, meets, units, termLabel, lastName, nextTermCode, seasonOf } from '../lib/format.js';
import { makeSearch } from '../lib/search.js';
import { NONE, COUNTS, askedFor, keeps, addOn as addOnClass, byTitle, bySize, countFilters } from '../lib/filters.js';
import { honorsWords } from '../lib/honors.js';
import { totals, withUnits } from '../lib/schedule.js';
import { isBlackLetter } from '../lib/blackletter.js';
import { usualTeachers, lastTeachers, nextTeachers, enrollmentRange } from '../lib/usual.js';
import { loadSizes, sizesLoaded, lastSize, sizeWords } from '../lib/sizes.js';
import { profId } from '../lib/profhist.js';
import { NARROW, standing } from '../lib/planops.js';
import { loadPast, pastLoaded, spanWords } from '../lib/past.js';
import { vlist, invalidateRows } from '../components/vlist.js';
import { planButton, planWords } from '../components/addplan.js';

const n = (x, w) => `${x} ${w}${x === 1 ? '' : /(sh|ch|s)$/.test(w) ? 'es' : 's'}`;
const has = (o, k) => (o.req ?? []).includes(k); // years taken from printed bulletins do not say what a class counts for

// Fieldwork, directed research and the like go with another class or are arranged with a professor, so they come after the classes one chooses from (as in lib/filters.js).
const addOn = (title) => /fieldwork|directed (research|reading)|supervised|independent (writing|study|research)/i.test(title);
export function barLine({ lo, hi, count }, name) { // "Schedule A, 13 units, 4 classes". No name when there is only one schedule
  const s = name ? name + ', ' : '';
  return count ? `${s}${lo === hi ? n(lo, 'unit') : `${lo} to ${hi} units`}, ${n(count, 'class')}` : name ? `${s}no classes yet` : 'No classes yet';
}

// Names, each a link to the professor's page.
const profLinks = ({ prof }, D) => (!prof.length ? 'Professor not posted' : prof.map((p, i) => { const id = profId(p, D); return [i ? ', ' : '', D.prof.has(id) ? h('a', { href: '#/prof/' + encodeURIComponent(id) }, p) : p]; }));

// ---- all years: what each course says about itself, worked out once
const RECENT = 8, cache = new WeakMap();
/** When a course has run, in two short lines: ["Spring 2026", "5 of the last 8 terms"]. The coming term does not count yet. codes: every term we cover, oldest first. */
export function ranWords(terms, codes, next) {
  const on = [...terms].filter((t) => t < next).sort(), last = codes.filter((t) => t < next).slice(-RECENT), recent = on.filter((t) => last.includes(t)).length;
  if (!on.length) return ['', ''];
  return [termLabel(on.at(-1)), on.length === 1 ? 'once' : recent ? `${recent} of the last ${last.length} terms` : `${on.length} terms, from ${termLabel(on[0])}`];
}
/** When to expect it. A posted class is a fact, and the row names its professors; anything else is our estimate, and says so. */
export function expectWords(g, terms, D) {
  if (terms.has(D.next)) return [termLabel(D.next), ''];
  const a = nextTermCode(D.next), ahead = [a, nextTermCode(a)], odds = (t) => g.fc?.[seasonOf(t)] ?? 0, sure = ahead.find((t) => odds(t) >= 0.5), maybe = odds(ahead[1]) > odds(a) ? ahead[1] : a;
  return sure ? [`Likely ${termLabel(sure)}`, 'our estimate'] : odds(maybe) >= 0.25 ? [`Maybe ${termLabel(maybe)}`, 'our estimate'] : ['Not expected soon', 'our estimate'];
}
// P: the years from the printed bulletins (lib/past.js), once loaded. They add terms, former professors to search for, and the courses
// that no longer run. Everything else a row says comes from the catalog.
function courseIndex(D, P) {
  if (cache.has(P ?? D)) return cache.get(P ?? D);
  const recent = D.terms.map((t) => t.code).sort(), codes = [...(P?.terms ?? []), ...recent].sort(), last = recent.slice(-RECENT);
  const rows = D.groups.map((g) => {
    const terms = new Set([...(P?.group.get(g.id)?.off ?? []), ...g.off].map((o) => o.t)), latest = g.off.at(-1), on = last.filter((c) => terms.has(c)), half = (k) => { const all = last.filter((c) => seasonOf(c) === k); return all.length > 0 && on.filter((c) => seasonOf(c) === k).length * 2 >= all.length; };
    return { key: g.id, g, terms, latest, n: on.length, first: has(latest, 'first'), saysWork: [...g.off].reverse().find((o) => o.ev) ?? latest,
      part: addOn(g.title) ? 2 : NARROW.test(g.title) || g.off.some((o) => o.en === 'clinic' || (has(o, 'exp') && has(o, 'nodrop'))) ? 1 : 0,
      fall: half('fall'), spring: half('spring') }; // in at least half of the recent falls, or springs
  });
  for (const g of P?.group.values() ?? []) if (g.gone) {
    rows.push({ key: g.id, g, terms: new Set(g.off.map((o) => o.t)), latest: g.off.at(-1), n: 0, first: false, gone: true, part: 3, saysWork: [...g.off].reverse().find((o) => o.ev) ?? g.off.at(-1) });
  }
  const search = makeSearch(P ? { ...D, groups: rows.map(({ g, gone }) => (gone ? { ...g, offered: [] } : { ...g, off: [...(P.group.get(g.id)?.off ?? []), ...g.off] })) } : D);
  const index = { rows, codes, search, byId: new Map(rows.map((r) => [r.key, r])) };
  cache.set(P ?? D, index); return index;
}
const LONG = { when: '', kind: '', work: '', since: '' };
const kind = (k) => (r) => r.g.off.some((o) => has(o, k)), work = (re) => (r) => re.test(r.saysWork.ev ?? '');
const TESTS = {
  kind: { bl: (r, s) => isBlackLetter(r.g, s).v, clinic: (r) => (r.gone ? /\bclinic\b/i.test(r.g.title) : r.latest.en === 'clinic'), exp: kind('exp'), pr: kind('pr'), ccc: kind('ccc'), crim: kind('crim') },
  when: { next: (r, s, t) => r.terms.has(t), other: (r, s, t) => !r.terms.has(t), fall: (r) => r.fall, spring: (r) => r.spring },
  work: { exam: work(/exam/i), paper: work(/paper/i) },
};
// Links such as #/courses/exp come from a degree requirement and open the list with that filter on.
const NEEDS = { exp: { kind: 'exp' }, pr: { kind: 'pr' }, ccc: { kind: 'ccc' }, crim: { kind: 'crim' }, writing: { work: 'paper' } };
const ethics = (r) => !r.part && /ethics|professional responsib|legal profession\b/i.test(r.g.title);
const PARTS = ['', 'Clinics, reading groups and workshops', 'Fieldwork and directed research', 'No longer offered'];

// Remembered while the page stays open, for each view on its own.
const kept = { q: { next: '', long: '' }, next: { ...NONE }, long: { ...LONG }, sort: 'big', open: { next: false, long: false }, active: { next: null, long: null } };

export async function mount(el, { D, store, params = [], go, view = /^#\/next/.test(location.hash) ? 'next' : 'long' }) {
  const next = view === 'next', offer = next ? import('../components/offer.js') : {}; // only next semester has classes to open and add
  if (next && !sizesLoaded()) await Promise.race([loadSizes(), new Promise((r) => setTimeout(r, 700))]); // the order needs them
  const { openOffering, nameOf, notesOf, paintAdd, picksIn, toggle, track, workOf, enrollHow } = await offer;
  const term = D.next, name = termLabel(term), all = D.byTerm.get(term), ctx = { D, store, term, onChange: (o, on) => on && flash(o.id) }, phone = matchMedia('(max-width:760px)').matches;
  let index = next ? null : courseIndex(D, pastLoaded()); const search = next ? makeSearch(D) : null;
  const empty = next ? NONE : LONG, key = next ? '#/next' : '#/courses';
  const want = next ? askedFor(params[0]) : Object.hasOwn(NEEDS, params[0] ?? '') ? NEEDS[params[0]] : null;
  if (want) { kept.q[view] = ''; kept[view] = { ...empty, ...want }; kept.active[view] = null; }
  let F = kept[view], items = [], alive = true, sayT, asked = false; // asked: the student changed something, so the new count is worth saying
  const picks = () => picksIn({ t: term }, D, store);

  const sinceTerms = () => [['', 'Any year'], ...index.codes.filter((c) => seasonOf(c) === 'fall').reverse().map((c) => [c, termLabel(c), `Taught since ${termLabel(c)}`])];
  // ---- the filters: [key, legend, kind, choices]. A choice is [value, words on the button, words on its chip].
  const GROUPS = next ? [
    ['fit', 'Fits my schedule', 'check'], ['small', '15 or fewer students', 'check'], ['nocap', 'Usually no Honors limit', 'check'],
    ['work', 'Exam or paper', 'one', [['exam', 'Exam'], ['noexam', 'Paper']]],
    ['units', 'Units', 'many', [[1, '1', '1 unit'], [2, '2', '2 units'], [3, '3', '3 units'], [4, '4+', '4 or more units']]],
    ['days', 'Meets only on', 'many', (all.some((o) => o.m.some((m) => m[0] > 5)) ? [1, 2, 3, 4, 5, 6, 7] : [1, 2, 3, 4, 5]).map((d) => [d, DAYS[d], DAYS_LONG[d]])],
    ['req', 'Counts toward', 'many', Object.entries(COUNTS)],
    ['en', 'How to enroll', 'many', Object.entries({ ...ENROLL, clinic: 'Clinic' })],
  ] : [
    ['when', 'When', 'pick', [['', 'Any time'], ['next', 'Next semester'], ['other', 'Not next semester'], ['fall', 'Usually in fall'], ['spring', 'Usually in spring']]],
    ['kind', 'Kind of course', 'pick', [['', 'Any kind'], ['bl', 'Black letter (estimate)'], ['clinic', 'Clinic'], ['exp', 'Counts as experiential'], ['pr', 'Counts for professional responsibility'], ['ccc', 'Counts for cross-cultural competency'], ['crim', 'Counts for criminal law']]],
    ['since', 'Taught since', 'pick', sinceTerms()],
    ['work', 'Exam or paper', 'pick', [['', 'Either'], ['exam', 'Exam'], ['paper', 'Paper']]],
  ];
  function set(patch) {
    asked = true;
    const { q = kept.q[view], ...f } = patch; kept.q[view] = q; F = kept[view] = { ...F, ...f, ...(next && { q }) }; // the class filters read the words too
    paint();
  }
  const syncs = [], flip = (l, v) => (l.includes(v) ? l.filter((x) => x !== v) : [...l, v]);
  function control([k, legend, how, opts]) {
    if (how === 'check') { const c = h('input', { type: 'checkbox', onChange: () => set({ [k]: c.checked }) }); syncs.push(() => { c.checked = F[k]; }); return h('label.ccheck', c, legend); }
    if (how === 'pick') { const s = h('select.input', { 'data-filter': k, onChange: () => set({ [k]: s.value }) }, opts.map(([v, t]) => h('option', { value: v }, t))); syncs.push(() => { s.value = F[k]; }); return h('label.cpick', h('span', legend), s); }
    return h('fieldset', h('legend', legend), h('div.copts', opts.map(([v, text, long]) => {
      const on = () => (how === 'many' ? F[k].includes(v) : F[k] === v), b = h('button', { type: 'button', 'aria-label': long && (long.startsWith(text) ? long : `${text}, ${long}`), onClick: () => set({ [k]: how === 'many' ? flip(F[k], v) : on() ? '' : v }) }, text);
      syncs.push(() => b.setAttribute('aria-pressed', String(on()))); return b;
    })));
  }
  const input = h('input.input', { type: 'search', placeholder: next ? 'Class or professor' : 'Course or professor', 'aria-label': next ? 'Search classes' : 'Search courses', value: kept.q[view], autocomplete: 'off', onInput: () => { kept.active[view] = null; set({ q: input.value }); } });
  const panel = h('div.cfilters.panel', { id: 'course-filters', role: 'group', 'aria-label': 'Filters', hidden: !kept.open[view] }, h('div.cchecks', GROUPS.filter((g) => g[2] === 'check').map(control)), GROUPS.filter((g) => g[2] !== 'check').map(control), next && h('p.cabout', '15 or fewer students: last time, or because there are only that many seats. Open: anyone can ask for a seat. Limited: seats mostly go by bid rank. Permission: the instructor chooses.'), h('button.btn.primary.cdone', { type: 'button', onClick: () => { if (sheet) return sheet(); toggleBtn.click(); toggleBtn.focus({ preventScroll: true }); scrollTo(0, 0); } }));
  const toggleBtn = h('button.btn.cfilter-btn', { type: 'button', 'aria-expanded': String(kept.open[view]), 'aria-controls': 'course-filters', onClick: () => { if (matchMedia('(max-width:760px)').matches) return asSheet(); kept.open[view] = !kept.open[view]; panel.hidden = !kept.open[view]; toggleBtn.setAttribute('aria-expanded', String(kept.open[view])); } }, icon('filter'), h('span', 'Filters'));
  let sheet = null; // on a phone the filters open in a sheet, so that the list stays where it is
  function asSheet() {
    kept.open[view] = panel.hidden = false; sheet = dialog('Filters', panel); const was = F; toggleBtn.setAttribute('aria-expanded', 'true');
    panel.closest('dialog').addEventListener('close', () => { sheet = null; panel.hidden = true; toggleBtn.setAttribute('aria-expanded', 'false'); el.querySelector('.controls')?.after(panel); if (F !== was) scrollTo(0, 0); });
  }
  const reset = () => { input.value = ''; set({ ...empty, q: '' }); input.focus({ preventScroll: true }); };
  const order = next && h('select', { onChange: () => { kept.sort = order.value; paint(); } }, [['big', 'Largest classes first'], ['small', 'Smallest classes first'], ['name', 'Name']].map(([v, t]) => h('option', { value: v }, t))), sort = next && h('label.csort', 'Order', order);
  if (next) order.value = kept.sort;
  const count = h('p.count'), chips = h('span.cchips'), clear = h('button.btn.link', { type: 'button', onClick: reset }, 'Clear all'), none = h('div.cnone', { hidden: true });
  // Each filter that is on, by name. Pressing one takes it off.
  function drawChips() {
    const on = GROUPS.flatMap(([k, legend, how, opts]) => (how === 'check' ? (F[k] ? [[k, legend, false]] : []) : opts.filter(([v]) => v && [F[k]].flat().includes(v)).map(([v, t, long]) => [k, long ?? t, how === 'many' ? v : '', how === 'many']))); // [key, words, value when off]
    mountIn(chips, on.map(([k, text, off, many]) => h('button.btn.cchip', { type: 'button', 'aria-label': `Remove filter: ${text}`, onClick: () => { set({ [k]: many ? flip(F[k], off) : off }); (chips.querySelector('button') ?? toggleBtn).focus(); } }, text, icon('x'))));
    clear.hidden = on.length < 2; toggleBtn.lastChild.textContent = on.length ? `Filters (${on.length})` : 'Filters';
  }

  // ---- one row. The words in .cw read well on a phone and to a screen reader; on a wide screen the column heading says them.
  // .sr-only: the column heading again, for a screen reader, which goes through a row without seeing the top of the list.
  const w = (t) => h('span.cw', t), sr = (t) => h('span.sr-only', t), cell = (cls, ...v) => h('div.' + cls, ...v);
  const opens = (fn) => (e) => { if (!e.target.closest('a,button') && !String(getSelection())) fn(); };
  function classRow(o) {
    const limit = honorsWords(o), btn = h('button.btn.cadd', { type: 'button', onClick: () => toggle(o, ctx) }), note = h('p.cnote'), how = cell('c-how'), size = cell('c-size'), facts = h('p.c-facts'), wk = workOf(o), seats = o.cap ? `${n(o.cap, 'seat')} this ${termLabel(term).split(' ')[0].toLowerCase()}` : '', times = o.m.length ? meets(o.m).split('; ') : [];
    const row = h('article.crow', { 'data-id': o.id, tabindex: '-1', 'aria-label': nameOf(o, D), onClick: opens(() => openOffering(o, ctx)) },
      cell('c-title', h('h2', { 'aria-level': '3' }, h('button.offer-title', { type: 'button', onClick: () => openOffering(o, ctx) }, o.title)), h('p.c-prof', profLinks(o, D)), note),
      cell('c-when' + (times.length > 1 ? '.is-two' : ''), times.length ? times.map((x) => { const [, d, t] = /^(.*?) (\d.*)$/.exec(x); return h('span', h('span', d), ' ', h('span', t)); }) : 'No set time'),
      // On a wide screen each fact has its own column. On a phone the ones that decide are one line, and the rest is in the details (css/views/courses.css).
      cell('c-units', o.u2 ? `${o.u} to ${o.u2}` : String(o.u), sr(' units')), size, cell(wk ? 'c-work' : 'c-work.muted', sr('Exam or paper: '), wk || 'None'), how, cell(/^40/.test(limit) ? 'c-limit' : 'c-limit.muted', limit === 'Not stated' ? '' : [sr('Honors limit: '), limit]), facts, btn);
    row.refresh = () => {
      const on = store.picksOf(term).includes(o.crn), list = notesOf(o, ctx), last = lastSize(o, D);
      paintAdd(btn, o, store, nameOf(o, D)); row.classList.toggle('is-in', on); note.textContent = list[0]?.text ?? ''; note.classList.toggle('is-soft', !!list[0]?.soft); note.classList.toggle('is-ink', ['taken', 'twin'].includes(list[0]?.k));
      const way = enrollHow(o); mountIn(how, sr('Enrollment: '), way);
      // The students last time, and never the seats of that year: the seats here are this term's.
      const past = last && sizeWords({ ...last, cap: null, was: /seats/.test(last.was) ? `a ${last.cap < o.cap ? 'smaller' : 'larger'} class` : last.was }, '');
      mountIn(size, past && [sr('Enrolled last time: '), past], seats && h('small', seats));
      facts.textContent = [units(o).replace('–', ' to '), wk.toLowerCase(), limit === '40%' ? '40% Honors limit' : /^40/.test(limit) && 'Honors 40% if over 15', past || seats].filter(Boolean).join(', ');
    };
    row.refresh(); track(row, ctx); return row;
  }
  // ---- long view: its button opens the terms of the plan (components/addplan.js)
  function goneRow({ g, terms }) { // only when it ran and who taught it: it cannot be planned
    const [ran, often] = ranWords(terms, index.codes, term), usual = usualTeachers(g, D), names = usual?.list.map((t) => t.name) ?? lastTeachers(g, D), row = h('article.crow', { 'data-gid': g.id, tabindex: '-1', 'aria-label': g.title, onClick: opens(() => go('course/' + encodeURIComponent(g.id))) },
      cell('c-title', h('h2', { 'aria-level': '3' }, h('a', { href: '#/course/' + encodeURIComponent(g.id) }, g.title)), g.off.at(-1).u != null && h('p.muted', units(g.off.at(-1))), h('p.cwhy', found.who.length ? taughtWords(g) : '')),
      cell('c-who', names.length > 0 && [usual ? (terms.size > 1 ? 'Usually ' : '') : 'Varied, last ', profLinks({ prof: names }, D)]), cell('c-size'), cell('c-line', `Last listed ${ran}. No longer offered`),
      cell('c-ran', 'Last listed ', ran, w(', '), h('small', often)), cell('c-soon.muted', 'No longer offered'), h('div.cacts'));
    row.refresh = () => {}; return row;
  }
  function taughtWords(g) { // why a search for a professor found this course, unless the row names them already
    const t = index.search.taughtIn(g, found.who); if (!t || t >= term) return '';
    return `${lastName(g.off.find((o) => o.t === t && o.prof.some((p) => found.who.includes(p))).prof.find((p) => found.who.includes(p)))} taught this in ${termLabel(t)}`;
  }
  const phoneLine = (size, then) => { // "34 to 121 enrolled, runs Spring 2027"
    const many = size.replace('Usually ', ''), l = [many && (/enrolled/.test(many) ? many : many + ' enrolled'), then].filter(Boolean).join(', '); return l && l[0].toUpperCase() + l.slice(1);
  };
  function courseRow(r) {
    if (r.gone) return goneRow(r);
    const { g } = r, btn = planButton(g, ctx, '.cadd'), id = g.id, usual = usualTeachers(g, D), now = usual ? usual.list.map((t) => t.name) : lastTeachers(g, D), [ran, often] = ranWords(r.terms, index.codes, term), [when, est] = expectWords(g, r.terms, D), size = enrollmentRange(g, D);
    const note = h('p.cnote.is-soft'), here = r.terms.has(term), lead = here ? nextTeachers(g, D) : [], also = here && usual && !now.some((n) => lead.includes(n)) ? now : [], since = found.who.length ? taughtWords(g) : '', seen = h('p.cwhy', since);
    const row = h('article.crow', { 'data-gid': id, tabindex: '-1', 'aria-label': g.title, onClick: opens(() => go('course/' + encodeURIComponent(id))) },
      cell('c-title', h('h2', { 'aria-level': '3' }, h('a', { href: '#/course/' + encodeURIComponent(id) }, g.title)), r.latest.u != null && h('p.muted', units(r.latest)), seen, note),
      cell('c-who', here ? [lead.length > 0 && sr('Taught by '), profLinks({ prof: lead.slice(0, 3) }, D), lead.length > 3 && ` and ${n(lead.length - 3, 'other')}`, h('small', w(' '), `in ${when}`, also.length > 0 && [', usually ', profLinks({ prof: also }, D)])] : now.length > 0 && [usual ? (r.terms.size > 1 ? 'Usually ' : '') : 'Varies, last ', profLinks({ prof: now }, D)]),
      cell('c-size', size, size && !/enrolled/.test(size) && w(' enrolled')),
      cell('c-ran', ran && [w('Last ran '), ran, w(', '), h('small', often)]),
      cell('c-line', phoneLine(size, here ? `runs ${when}` : /^Not/.test(when) ? ran && `last ran ${ran}` : `${when[0].toLowerCase()}${when.slice(1)} (estimate)`)),
      cell('c-soon', here && w('Runs in '), when, est && [w(', '), h('small', est)]),
      h('div.cacts', btn));
    row.refresh = () => { btn.refresh(); note.textContent = planWords(id, ctx); };
    row.refresh(); return row;
  }
  const drawnRows = new Map(), vl = vlist({ items: [], key: (r) => (next ? r.id : r.key) ?? 'head ' + r.head, estimate: phone ? (next ? 104 : 190) : 74,
    render: (r) => { if (r.head) return h('h2.cpart', r.head); if (!next) return courseRow(r); let x = drawnRows.get(r.id); if (!x) drawnRows.set(r.id, (x = classRow(r))); return x; } });

  // ---- what the list holds
  const often = (a, b) => b.w - a.w || b.n - a.n || b.terms.size - a.terms.size || a.g.title.localeCompare(b.g.title); // what most students take, in most years, comes first
  // The enrollment to compare by: the last time, if that was the same kind of class.
  const usualSize = (o) => { const s = lastSize(o, D); return s && !s.was ? s.n : null; };
  // Ordinary classes, then clinics, reading groups and workshops, then fieldwork and directed research. What was on the schedule when the page opened is above them all.
  const mineFirst = new Set(next ? picks().map((o) => o.id) : []), bySizes = () => kept.sort !== 'name' && sizesLoaded();
  const partOf = (o) => (mineFirst.has(o.id) ? -1 : addOnClass(o) ? 2 : bySizes() && (o.en === 'clinic' || NARROW.test(o.title)) ? 1 : 0);
  const fits = (l, f) => { const c = { picks: picks(), size: usualSize }; return l.filter((o) => keeps(o, f, c)); };
  function classes(f) {
    const hits = search.offerings(term, f.q), l = fits(hits ?? all, f); if (hits) return l;
    return (bySizes() ? bySize(l, usualSize, kept.sort === 'small') : byTitle(l)).sort((a, b) => partOf(a) - partOf(b));
  }
  const passes = (l, f) => { const s = store.get(); for (const [k, t] of Object.entries(TESTS)) if (f[k]) l = l.filter((r) => t[f[k]](r, s, term)); return f.since ? l.filter((r) => r.latest.t >= f.since) : l; };
  function courses(f, q) {
    const hits = index.search.groups(q), l = passes(hits ? hits.map((g) => index.byId.get(g.id)).filter(Boolean) : index.rows.filter((r) => !r.first), f); if (hits) return l;
    // For a requirement, courses about it come before those that also happen to count: legal ethics before a clinic.
    const fit = (r) => (f.kind === 'pr' && ethics(r) ? 2 : 0) + (f.kind && has(r.latest, f.kind) ? 1 : 0);
    for (const r of l) r.w = r.gone ? 0 : standing(r.g, D);
    return l.sort((a, b) => a.part - b.part || fit(b) - fit(a) || often(a, b));
  }
  const heads = (list) => { // while browsing, a heading where the kind of course changes
    const of = next ? (o) => { const p = partOf(o); return p < 0 ? 'On my schedule' : p ? PARTS[p] : bySizes() && usualSize(o) == null ? 'Classes with no past enrollment to compare' : mineFirst.size ? 'Other classes' : ''; } : (r) => PARTS[r.part];
    const out = []; let at = ''; for (const x of list) { const t = of(x); if (t !== at) { at = t; out.push({ head: t }); } out.push(x); } return out;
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
    return passes([...new Set(found.also.map((o) => index.byId.get(o.g)).filter(Boolean))], F).filter((r) => !have.has(r.key));
  }
  function paint() {
    const q = kept.q[view]; drawPeople(q); const byTitles = next ? classes(F) : courses(F, q), extra = q.trim() ? described(byTitles, q) : [], list = [...byTitles, ...extra], total = next ? classes({ ...NONE }).length : index.rows.filter((r) => !r.first).length, w1 = next ? 'class' : 'course';
    items = list; vl.set(!q.trim() ? heads(list) : extra.length ? [...byTitles, { head: 'Mentioned in the description' }, ...extra] : list); mark(kept.active[view]); if (sort) sort.hidden = !!q.trim(); vl.el.hidden = head.hidden = listName.hidden = !list.length;
    count.textContent = list.length === total || q.trim() && list.length > total ? n(list.length, w1) : `${list.length} of ${n(total, w1)}`;
    panel.lastChild.textContent = `Show ${n(list.length, w1)}`; syncs.forEach((f) => f()); drawChips(); if (asked) { clearTimeout(sayT); sayT = setTimeout(() => { asked = false; announce(count.textContent); }, 600); }
    none.hidden = list.length > 0; if (list.length) return;
    const on = countFilters(F), free = q.trim() && on ? (next ? classes({ ...NONE, q }) : courses(LONG, q)).length : 0, quoted = `“${q.trim()}”`;
    if (found.also === 'reading') return mountIn(none, h('p.muted', 'No title matches. Reading the course descriptions.'));
    mountIn(none, h('p', q.trim() ? `Nothing${next ? ` in ${name}` : ''} matches ${quoted}${on ? ' with these filters' : ''}${Array.isArray(found.also) ? ' in a title or a description' : ''}.` : `No ${w1} passes every filter.`),
      free > 0 ? h('button.btn', { type: 'button', onClick: () => set({ ...empty, q }) }, `Show ${free === 1 ? 'the 1 match' : `all ${free} matches`}`) : null,
      h('div.row', h('button.btn', { type: 'button', onClick: reset }, !q.trim() ? 'Clear filters' : on ? 'Clear search and filters' : 'Clear search'),
        next && q.trim() && h('a.btn', { href: '#/courses', onClick: () => { kept.q.long = q; kept.long = { ...LONG }; } }, 'Search all years')));
  }

  // ---- the page
  const listName = h('h2.sr-only', { id: 'course-list' }, next ? 'List of classes' : 'List of courses'); vl.el.setAttribute('aria-labelledby', 'course-list');
  const cols = next ? ['Class', 'Days and times', 'Units', 'Enrolled last time', 'Exam or paper', 'How to enroll', 'Honors limit', ''] : ['Course', 'Taught by', 'Enrollment', 'Last ran', 'When to expect it', ''];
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
    else if (e.key === 'Enter' && at >= 0 && t.matches('.crow')) { e.preventDefault(); next ? openOffering(items[at], ctx) : go('course/' + encodeURIComponent(id)); }
  }
  for (const x of [input, vl.el]) x.addEventListener('keydown', onKey);

  paint(); drawBar(); if (want) { history.replaceState(history.state, '', key); } // a link that asks for something is a filter like any other: it can be changed or cleared, so the address must not bring it back
  const unsub = store.subscribe((_, what) => {
    if (what === 'filters' || what === 'note') return; drawBar();
    if (next) { if (F.fit || what !== 'schedule') paint(); } else for (const r of rowsIn()) r.refresh();
  });
  if (!next && !pastLoaded()) loadPast(D).then((P) => {
    if (!alive) return; if (!P) return sayLine(true);
    index = courseIndex(D, P); const since = panel.querySelector('[data-filter=since]'), opts = sinceTerms(); GROUPS.find(([k]) => k === 'since')[3] = opts;
    since.replaceChildren(...opts.map(([v, t]) => h('option', { value: v }, t))); sayLine(); invalidateRows(); paint();
  });
  if (!sizesLoaded()) loadSizes().then((ok) => { if (ok && alive && !(next && scrollY > 80)) { invalidateRows(); paint(); } }); // never moves the list under someone who is reading it
  return { unmount() { alive = false; unsub(); clearTimeout(sayT); } };
}
