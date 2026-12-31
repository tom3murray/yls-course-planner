// Every course offered in the recent terms, for quick triage into must / want / maybe / not for me.
import { h, mountIn, icon, toast } from '../lib/dom.js';
import { termLabel, nextTermCode, seasonOf } from '../lib/format.js';
import { interestPicker, LEVELS } from '../components/interest.js';
import { vlist } from '../components/vlist.js';
import { makeSearch } from '../lib/search.js';
import { honorsStatus } from '../lib/honors.js';
import { isBlackLetter } from '../lib/blackletter.js';
import { setInterest } from '../lib/store.js';

// Remembered while the tab stays open, so coming back from a course page keeps your place.
const view = { q: '', on: new Set(), level: null, sort: 'recurs', first: false, active: null };
const cache = new WeakMap();

// Facts and patterns for every course, computed once.
export function courseIndex(D) {
  if (cache.has(D)) return cache.get(D);
  const codes = D.terms.map((t) => t.code).sort().slice(-8), recent = new Set(codes.slice(-4));
  const slots = { fall: codes.filter((c) => seasonOf(c) === 'fall').length, spring: codes.filter((c) => seasonOf(c) === 'spring').length };
  const rows = D.groups.map((g) => {
    const terms = new Set(g.off.map((o) => o.t)), latest = g.off.at(-1);
    let fall = 0, spring = 0; for (const c of codes) if (terms.has(c)) seasonOf(c) === 'fall' ? fall++ : spring++;
    const profs = [...new Set([...g.off].reverse().flatMap((o) => o.prof))].slice(0, 3);
    return {
      g, terms, latest, fall, spring, n: fall + spring, profs,
      recent: codes.some((c) => recent.has(c) && terms.has(c)), listed: terms.has(D.next),
      usual: fall + spring < 2 ? null : fall >= 2 * spring ? 'fall' : spring >= 2 * fall ? 'spring' : 'either',
      exp: g.off.some((o) => o.req.includes('exp')), pr: g.off.some((o) => o.req.includes('pr')),
      clinic: latest.en === 'clinic', nocap: honorsStatus(latest).k === 'maybe', first: latest.req.includes('first'),
      pattern: pattern([...terms].filter((c) => codes.includes(c)), fall, spring, slots, codes.length),
    };
  });
  const index = { codes, rows, byId: new Map(rows.map((r) => [r.g.id, r])) };
  cache.set(D, index); return index;
}
function pattern(terms, fall, spring, slots, all) {
  const n = fall + spring;
  if (!n) return 'Not offered recently';
  if (n === 1) return 'Once, ' + termLabel(terms[0]);
  if (n === all) return 'Every term';
  if (fall >= 3 && spring >= 3) return 'Most terms';
  for (const [a, b, k, word] of [[spring, fall, 'spring', 'spring'], [fall, spring, 'fall', 'fall']]) {
    if (!b) return a === slots[k] ? `Every ${word}` : a >= 3 ? `Most ${word}s` : `Twice, both in ${word}`;
    if (a >= 3 && b <= 1) return `Most ${word}s`;
  }
  return `${n} times, fall and spring`;
}

export function termStrip(codes, terms) {
  const yes = codes.filter((c) => terms.has(c)).map(termLabel);
  const label = `Offered in ${yes.length} of the last ${codes.length} terms: ${yes.join(', ') || 'none'}.`;
  return h('span.strip', { role: 'img', 'aria-label': label, title: label },
    codes.map((c) => h('span.slot' + (terms.has(c) ? '.on' : ''), { 'aria-hidden': 'true' }, (seasonOf(c) === 'fall' ? 'F' : 'S') + c.slice(2, 4))));
}
// One plain sentence for the next fall and spring together. Always an estimate.
export function outlook(g, coming) {
  const at = (min, max = 2) => coming.filter((t) => g.fc[t.season] >= min && g.fc[t.season] < max).map((t) => t.season).sort();
  const likely = at(0.5), maybe = at(0.25, 0.5);
  if (likely.length) return `Likely again in ${likely.join(' and ')} (estimate)`;
  return maybe.length ? `Possibly again in ${maybe.join(' and ')} (estimate)` : 'Unlikely to return soon (estimate)';
}
export function comingTerms(D) { // the next unlisted fall and spring
  const a = nextTermCode(D.next), b = nextTermCode(a);
  return [a, b].map((code) => ({ code, season: seasonOf(code), label: termLabel(code) }));
}

const FILTERS = (D) => [
  ['recent', 'Offered in last 4 terms', (r) => r.recent],
  ['listed', 'Listed ' + D.nextTerm.label, (r) => r.listed],
  ['recurs', 'Offered 3+ times', (r) => r.n >= 3],
  ['fall', 'Usually fall', (r) => r.usual === 'fall'],
  ['spring', 'Usually spring', (r) => r.usual === 'spring'],
  ['either', 'Either season', (r) => r.usual === 'either'],
  ['bl', 'Black letter (estimate)', (r, s) => isBlackLetter(r.g, s).v],
  ['exp', 'Experiential', (r) => r.exp],
  ['pr', 'Professional responsibility', (r) => r.pr],
  ['clinic', 'Clinic', (r) => r.clinic],
  ['nocap', 'Usually no Honors cap', (r) => r.nocap],
  ['unset', 'Not rated yet', (r, s) => !s.interest[r.g.id]],
];

export function mount(el, { D, store, go }) {
  const index = courseIndex(D), search = makeSearch(D), filters = FILTERS(D), coming = comingTerms(D);
  const phone = matchMedia('(max-width:700px)').matches, estimate = phone ? 250 : 120;
  let items = [];

  const row = (r) => {
    const id = r.g.id, bl = isBlackLetter(r.g, store.get()).v;
    return h('article.crow' + (view.active === id ? '.is-active' : ''), { 'data-gid': id, tabindex: '-1', 'aria-label': r.g.title, onFocusin: () => mark(id), onClick: () => mark(id) },
      h('div.cmain',
        h('h2', h('a', { href: '#/course/' + encodeURIComponent(id) }, r.g.title)),
        h('p.cprofs', h('strong', r.pattern), r.profs.length ? ' · ' + r.profs.join(', ') : ''),
        h('div.cmeta', termStrip(index.codes, r.terms),
          r.listed && h('span.tag.ok', 'Listed ' + D.nextTerm.label),
          h('span.tag.guess', { title: 'Our estimate, not a listing' }, outlook(r.g, coming)),
          bl && h('span.tag.guess', 'Black letter (estimate)'),
          r.clinic && h('span.tag', 'Clinic'), r.exp && !r.clinic && h('span.tag', 'Experiential'), r.pr && h('span.tag', 'Prof. responsibility'),
          r.nocap && h('span.tag', 'Usually no Honors cap'))),
      interestPicker(id, { store }));
  };

  const vl = vlist({ items: [], render: row, key: (r) => r.g.id, estimate, empty: 'No courses match. Clear a filter or change your search.' });
  const count = h('p.count', { role: 'status' });
  const progress = h('div.progress');
  const clear = h('button.btn.link', { type: 'button', onClick: () => { view.q = input.value = ''; view.on.clear(); view.level = null; refresh(); paint(); } }, 'Clear search and filters');

  function refresh() {
    const s = store.get(), ranked = view.q.trim() ? search.groups(view.q) : null;
    let list = ranked ? ranked.map((g) => index.byId.get(g.id)).filter(Boolean) : index.rows.filter((r) => view.first || !r.first);
    for (const [k, , test] of filters) if (view.on.has(k)) list = list.filter((r) => test(r, s));
    if (view.level) list = list.filter((r) => s.interest[r.g.id] === view.level);
    if (!ranked) {
      const title = (a, b) => a.g.title.localeCompare(b.g.title);
      const by = {
        recurs: (a, b) => b.n - a.n || title(a, b),
        title,
        next: (a, b) => b.listed - a.listed || b.g.fc[coming[0].season] - a.g.fc[coming[0].season] || b.g.fc[coming[1].season] - a.g.fc[coming[1].season] || title(a, b),
      }[view.sort];
      list = [...list].sort(by);
    }
    items = list; vl.set(list); mark(view.active);
    count.textContent = `${list.length} ${list.length === 1 ? 'course' : 'courses'}${ranked ? ', best match first' : ''}`;
    clear.hidden = !(view.q || view.on.size || view.level);
    sortSel.disabled = !!ranked;
  }
  // Counts only. The list stays put while you rate courses, so rows never jump under your finger.
  let last = null;
  function paint() {
    const s = store.get(), pool = index.rows.filter((r) => view.first || !r.first), n = {};
    let done = 0; for (const r of pool) { const v = s.interest[r.g.id]; if (v) { done++; n[v] = (n[v] ?? 0) + 1; } }
    if (last != null && done > last && [1, 10, 25, 50, 100, 200].includes(done)) toast(done === 1 ? 'Saved. The planner will use your ratings.' : `${done} courses rated. Nice work.`);
    last = done;
    const focused = progress.contains(document.activeElement) ? document.activeElement.dataset.v : null;
    mountIn(progress,
      h('strong', `${done} of ${pool.length} rated`),
      h('progress', { max: pool.length, value: done, 'aria-label': 'Courses rated' }),
      done > 0 && h('span.levels', { role: 'group', 'aria-label': 'Show only one rating' }, LEVELS.filter(([v]) => n[v] || view.level === v).map(([v, label]) => h('button.btn.chip', { type: 'button', 'data-v': v, 'aria-pressed': String(view.level === v), onClick: () => { view.level = view.level === v ? null : v; refresh(); paint(); } }, `${label}: ${n[v] ?? 0}`))));
    if (focused) progress.querySelector(`[data-v="${focused}"]`)?.focus();
  }

  const input = h('input.input', { type: 'search', placeholder: phone ? 'Search courses' : 'Search courses, such as crim pro or fed courts', 'aria-label': 'Search courses', value: view.q, autocomplete: 'off', onInput: (e) => { view.q = e.target.value; view.active = null; refresh(); } });
  const sortSel = h('select.input', { 'aria-label': 'Sort by', onChange: (e) => { view.sort = e.target.value; refresh(); } },
    [['recurs', 'Sort: how often it recurs'], ['title', 'Sort: title'], ['next', 'Sort: next chance to take it']].map(([v, t]) => h('option', { value: v, selected: view.sort === v }, t)));
  const TOP = ['listed', 'bl', 'nocap'];
  const chip = ([k, text]) => h('button.btn.chip', { type: 'button', 'data-f': k, 'aria-pressed': String(view.on.has(k)), onClick: (e) => { view.on.has(k) ? view.on.delete(k) : view.on.add(k); e.currentTarget.setAttribute('aria-pressed', String(view.on.has(k))); label(); refresh(); } }, text);
  const summary = h('summary.btn.chip');
  const label = () => { const n = [...view.on].filter((k) => !TOP.includes(k)).length; summary.textContent = n ? `More filters (${n} on)` : 'More filters'; };
  const chips = h('div.chips',
    TOP.map((k) => chip(filters.find((f) => f[0] === k))),
    h('details.filters', summary, h('div.chips', filters.filter(([k]) => !TOP.includes(k)).map(chip),
      h('label.firstterm', h('input', { type: 'checkbox', checked: view.first, onChange: (e) => { view.first = e.target.checked; refresh(); paint(); } }), 'Show first-term required courses'))));
  clear.addEventListener('click', () => { for (const b of chips.querySelectorAll('.chip[data-f]')) b.setAttribute('aria-pressed', 'false'); label(); });
  label();
  const shortcuts = h('details.shortcuts', h('summary', 'Shortcuts'), h('p.small.muted', h('kbd', 'j'), ' ', h('kbd', 'k'), ' or arrows move. ', h('kbd', '1'), ' must, ', h('kbd', '2'), ' want, ', h('kbd', '3'), ' maybe, ', h('kbd', '4'), ' not for me, then on to the next. ', h('kbd', '0'), ' clears. ', h('kbd', 'Enter'), ' opens. ', h('kbd', '/'), ' searches.'));

  el.append(h('div.page.courses',
    h('h1', 'All courses'),
    h('p.muted.lead', 'Rate courses Must, Want, Maybe or Not for me, and the planner suggests your favorites first.'),
    progress,
    h('div.controls', h('div.search', icon('search'), input), sortSel),
    chips,
    h('div.row.status', count, clear, shortcuts),
    vl.el));

  function mark(id) {
    view.active = id;
    for (const n of vl.el.querySelectorAll('.crow')) n.classList.toggle('is-active', n.dataset.gid === id);
  }
  const find = (id) => [...vl.el.querySelectorAll('.crow')].find((n) => n.dataset.gid === id);
  function goTo(i) {
    const r = items[i]; if (!r) return;
    mark(r.g.id);
    const show = (n) => { n.classList.add('is-active'); n.focus({ preventScroll: true }); n.scrollIntoView({ block: 'nearest' }); };
    let n = find(r.g.id);
    if (!n) { vl.scrollToKey?.(r.g.id, { block: 'nearest' }); n = find(r.g.id); } // not drawn yet
    if (n) show(n);
  }
  const firstVisible = () => { const n = [...vl.el.querySelectorAll('.crow')].find((x) => x.getBoundingClientRect().top >= 60); return Math.max(0, items.findIndex((r) => r.g.id === n?.dataset.gid)); };

  function onKey(e) {
    if (e.ctrlKey || e.metaKey || e.altKey || e.defaultPrevented || document.querySelector('dialog[open]')) return;
    const t = e.target;
    if (t.matches?.('input, select, textarea')) {
      if (t === input && (e.key === 'ArrowDown' || e.key === 'Enter') && items.length) { e.preventDefault(); goTo(0); }
      return;
    }
    const at = items.findIndex((r) => r.g.id === view.active);
    const down = e.key === 'j' || e.key === 'ArrowDown', up = e.key === 'k' || e.key === 'ArrowUp';
    if (down || up) { e.preventDefault(); goTo(at < 0 ? firstVisible() : Math.min(items.length - 1, Math.max(0, at + (down ? 1 : -1)))); }
    else if (/^[0-4]$/.test(e.key)) {
      e.preventDefault();
      if (at < 0) return goTo(firstVisible());
      setInterest(view.active, e.key === '0' ? null : LEVELS[e.key - 1][0]);
      if (e.key !== '0') goTo(Math.min(items.length - 1, at + 1));
    } else if (e.key === '/') { e.preventDefault(); input.focus(); input.select(); }
    else if (e.key === 'Enter' && at >= 0 && t.matches?.('.crow, body')) { e.preventDefault(); go('course/' + encodeURIComponent(view.active)); }
  }
  document.addEventListener('keydown', onKey);
  const off = store.subscribe(paint);
  refresh(); paint();
  // The router scrolls to the top after mounting, so restore your place just after that.
  const back = view.active ? setTimeout(() => { const i = items.findIndex((r) => r.g.id === view.active); if (i > 0) goTo(i); }, 30) : 0;
  return { unmount() { off(); clearTimeout(back); document.removeEventListener('keydown', onKey); } };
}
