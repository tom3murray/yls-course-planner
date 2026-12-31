// "Course ideas": the courses that come back, for deciding what to take in law school. Saved courses come first.
import { h, icon } from '../lib/dom.js';
import { planTabs } from '../components/plantabs.js';
import { termLabel, nextTermCode, seasonOf } from '../lib/format.js';
import { interestPicker } from '../components/interest.js';
import { vlist, invalidateRows } from '../components/vlist.js';
import { makeSearch } from '../lib/search.js';
import { isBlackLetter } from '../lib/blackletter.js';
import { teachers } from '../lib/profhist.js';
import { loadSizes, sizeOf } from '../lib/sizes.js';
import { isSaved } from '../lib/planops.js';
import { setInterest } from '../lib/store.js';

// Remembered while the tab stays open, so coming back from a course page keeps your place.
const NONE = { season: '', counts: '', work: '', once: false };
const view = { q: '', open: false, active: null, f: { ...NONE } };
const cache = new WeakMap();
const names = (l) => (l.length < 3 ? l.join(' and ') : `${l.slice(0, -1).join(', ')} and ${l.at(-1)}`);
const last = (p) => p.replace(/,?\s+(Jr\.?|Sr\.?|I{2,3}|IV)$/, '').split(' ').at(-1);

// What a row says about each course, computed once.
function courseIndex(D) {
  if (cache.has(D)) return cache.get(D);
  const codes = D.terms.map((t) => t.code).sort().slice(-8), a = nextTermCode(D.next), ahead = [a, nextTermCode(a)];
  const rows = D.groups.map((g) => {
    const terms = new Set(g.off.map((o) => o.t)), latest = g.off.at(-1), on = codes.filter((c) => terms.has(c)), fall = on.filter((c) => seasonOf(c) === 'fall').length, spring = on.length - fall;
    // Whoever taught it in at least half of its terms. When no one did, the latest professor.
    const led = new Set(g.off.filter((o) => o.prof.length).map((o) => o.t)).size, usual = teachers(g, D).filter((t) => t.times * 2 >= led).map((t) => t.name).slice(0, 3), now = [...g.off].reverse().find((o) => o.prof.length)?.prof.slice(0, 2) ?? [];
    const odds = (t) => g.fc?.[seasonOf(t)] ?? 0, sure = ahead.find((t) => odds(t) >= 0.5), maybe = [...ahead].sort((x, y) => odds(y) - odds(x))[0];
    return { g, latest, n: on.length, first: latest.req.includes('first'), usual, who: usual.length ? names(usual) : now.length ? `Varies, last ${names(now)}` : 'Not posted',
      season: on.length < 2 ? null : fall >= 2 * spring ? 'fall' : spring >= 2 * fall ? 'spring' : 'either',
      soon: terms.has(D.next) ? termLabel(D.next) : sure ? `Likely ${termLabel(sure)}` : odds(maybe) >= 0.25 ? `Maybe ${termLabel(maybe)}` : 'Not expected soon' };
  });
  const index = { rows, byId: new Map(rows.map((r) => [r.g.id, r])) };
  cache.set(D, index); return index;
}
// "73 enrolled in Fall 2025": the latest class of a usual professor, else the latest class of anyone, who is then named.
export function enrolledText(r, D) {
  const past = [...r.g.off].reverse().map((o) => ({ o, n: sizeOf(o, D)?.n })).filter((x) => x.n > 0), x = past.find((y) => y.o.prof.some((p) => r.usual.includes(p))) ?? past[0];
  return x ? `${x.n} enrolled in ${termLabel(x.o.t)}${r.usual.length && x.o.prof.length && !x.o.prof.some((p) => r.usual.includes(p)) ? ` with ${names(x.o.prof.map(last))}` : ''}` : '';
}

// ---- the one filter panel. Each choice: [value, text, test(row, state)].
const counts = (k) => (r) => r.g.off.some((o) => o.req.includes(k)), work = (re) => (r) => re.test(r.latest.ev ?? '');
const CHOICES = [
  ['counts', 'Kind of course', [['', 'Any kind'], ['bl', 'Black letter (estimate)', (r, s) => isBlackLetter(r.g, s).v], ['clinic', 'Clinic', (r) => r.latest.en === 'clinic'], ['exp', 'Counts as experiential', counts('exp')], ['pr', 'Counts for professional responsibility', counts('pr')], ['ccc', 'Counts for cross-cultural competency', counts('ccc')], ['crim', 'Counts for criminal law', counts('crim')]]],
  ['season', 'Usually offered', [['', 'Any term'], ['fall', 'In fall', (r) => r.season === 'fall' || r.season === 'either'], ['spring', 'In spring', (r) => r.season === 'spring' || r.season === 'either']]],
  ['work', 'Exam or paper', [['', 'Either'], ['exam', 'Exam', work(/exam/i)], ['paper', 'Paper', work(/paper/i)]]],
];
// Links such as #/courses/exp come from a degree requirement and open the list with that filter on.
const NEEDS = { exp: { counts: 'exp' }, pr: { counts: 'pr' }, ccc: { counts: 'ccc' }, crim: { counts: 'crim' }, writing: { work: 'paper' } };

export function mount(el, { D, store, params = [], go }) {
  const index = courseIndex(D), search = makeSearch(D), phone = matchMedia('(max-width:700px)').matches;
  let items = [];
  if (Object.hasOwn(NEEDS, params[0] ?? '')) { Object.assign(view, { q: '', active: null, f: { ...NONE, ...NEEDS[params[0]] } }); history.replaceState(history.state, '', '#/courses'); }

  const row = (r) => {
    const id = r.g.id;
    const cell = (label, text) => h('p', text && [h('span.clab', label + ': '), text]);
    return h('article.crow' + (view.active === id ? '.is-active' : ''), { 'data-gid': id, tabindex: '-1', 'aria-label': r.g.title, onFocusin: () => mark(id) },
      h('h2', h('a', { href: '#/course/' + encodeURIComponent(id) }, r.g.title)), cell('Usually taught by', r.who), cell('Enrollment', enrolledText(r, D)), cell('Next', r.soon),
      interestPicker(id, { title: r.g.title }));
  };
  const vl = vlist({ items: [], render: row, key: (r) => r.g.id, estimate: phone ? 126 : 61, empty: 'No course matches. Clear the filters or try fewer words.' });
  const count = h('p.count', { role: 'status' }), clear = h('button.btn.link', { type: 'button', onClick: () => { view.f = { ...NONE }; view.q = input.value = ''; drawPanel(); refresh(); input.focus(); } }, 'Clear');
  const used = () => Object.values(view.f).filter(Boolean).length;

  const often = (a, b) => b.n - a.n || (b.latest.cap ?? 0) - (a.latest.cap ?? 0) || a.g.title.localeCompare(b.g.title); // equally regular courses: the bigger class first
  function refresh() {
    const s = store.get(), found = view.q.trim() ? search.groups(view.q) : null, { once, ...f } = view.f;
    // A search looks through everything. Browsing shows courses that come back, without the fixed first-term courses.
    let list = found ? found.map((g) => index.byId.get(g.id)).filter(Boolean) : index.rows.filter((r) => !r.first && (once || r.n >= 2 || isSaved(s, r.g.id)));
    for (const [k, , opts] of CHOICES) { const test = opts.find(([v]) => v === f[k])?.[2]; if (test) list = list.filter((r) => test(r, s)); }
    if (!found) list = [...list].sort((a, b) => isSaved(s, b.g.id) - isSaved(s, a.g.id) || often(a, b));
    items = list; vl.set(list); mark(view.active);
    count.textContent = `${list.length} ${list.length === 1 ? 'course' : 'courses'}`; clear.hidden = !(used() || view.q);
    toggle.lastChild.textContent = used() ? `Filters (${used()})` : 'Filters';
  }

  const input = h('input.input', { type: 'search', placeholder: phone ? 'Search courses' : 'Search courses, such as crim pro or fed courts', 'aria-label': 'Search courses', value: view.q, autocomplete: 'off', onInput: (e) => { view.q = e.target.value; view.active = null; refresh(); } });
  const panel = h('div.cfilters.panel', { id: 'course-filters', role: 'group', 'aria-label': 'Filters', hidden: !view.open });
  const toggle = h('button.btn.cfilter-btn', { type: 'button', 'aria-expanded': String(view.open), 'aria-controls': 'course-filters', onClick: () => { view.open = !view.open; panel.hidden = !view.open; toggle.setAttribute('aria-expanded', String(view.open)); } }, icon('filter'), h('span', 'Filters'));
  const drawPanel = () => panel.replaceChildren(...CHOICES.map(([k, label, opts]) => h('label', h('span', label), h('select.input', { onChange: (e) => { view.f[k] = e.target.value; refresh(); } }, opts.map(([v, t]) => h('option', { value: v, selected: view.f[k] === v }, t))))),
    h('label.ccheck', h('input', { type: 'checkbox', checked: view.f.once, onChange: (e) => { view.f.once = e.target.checked; refresh(); } }), h('span', 'Include courses offered only once')));
  drawPanel();

  el.append(h('div.page.courses', planTabs('ideas'), h('div.cbody', h('div.controls', h('div.search', icon('search'), input), toggle), panel, h('div.cstatus', count, clear), h('div.chead', { 'aria-hidden': 'true' }, ['Course', 'Usually taught by', 'Enrollment', 'Next offered', ''].map((x) => h('span', x))), vl.el)));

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
    else if (e.key === 's') {
      e.preventDefault(); if (at < 0) return goTo(firstVisible());
      setInterest(view.active, isSaved(store.get(), view.active) ? null : 'want');
    } else if (e.key === '/') { e.preventDefault(); input.focus(); input.select(); }
    else if (e.key === 'Enter' && at >= 0 && t.matches?.('.crow, body')) { e.preventDefault(); go('course/' + encodeURIComponent(view.active)); }
  }
  document.addEventListener('keydown', onKey);
  refresh(); loadSizes().then((ok) => { if (ok && el.isConnected) { invalidateRows(); refresh(); } });
  // The router scrolls to the top after mounting, so restore your place just after that.
  const back = view.active ? setTimeout(() => { const i = items.findIndex((r) => r.g.id === view.active); if (i > 0) goTo(i); }, 30) : 0;
  return { unmount() { clearTimeout(back); document.removeEventListener('keydown', onKey); } };
}
