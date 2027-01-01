// Course evaluations: find a class, and open its own page on Yale's site. The ratings themselves are not here (lib/evalpages.js).
// #/evals/<words> opens with a search, for the links on course and professor pages.
import { h, mountIn } from '../lib/dom.js';
import { andList, surnames, termLabel } from '../lib/format.js';
import { lineOf } from '../lib/filters.js';
import { loadEvals } from '../lib/evals.js';
import { findPages, pageFor, pagesOfCourse, posted } from '../lib/evalpages.js';
import { makeSearch } from '../lib/search.js';
import { roomOf } from '../lib/planops.js';
import { lastSize, loadSizes, sizesLoaded } from '../lib/sizes.js';
import { picksOf } from '../lib/store.js';
import { evalsKept, evalsLink, pageLink, ratingWords } from '../components/evals.js';

const SHOWN = 8, view = { q: '' };

export function mount(el, { D, store, params }) {
  view.q = params[0] ?? '';
  const search = makeSearch(D), box = h('div.evals-found'), said = h('p.sr-only', { role: 'status' }); let all = false;
  const named = (o, list) => `${surnames(o.prof) || 'Professor not posted'}, ${termLabel(o.t)}`.concat(list.some((x) => x !== o && x.t === o.t && String(x.prof) === String(o.prof)) ? `, section ${o.sec}` : '');
  const link = (o, _, list) => h('li', pageLink(o, named(o, list)), !posted(o.t) ? h('small', 'May not be posted yet') : ratingWords(o) && h('small', ratingWords(o)));
  const row = (title, list) => h('div.evals-row', h('h3', title), h('ul', { role: 'list' }, list.map(link)));
  // Before a search: the student's own classes of next semester, each with what comes closest to it.
  const mine = () => [...new Set(picksOf(D.next).map((c) => D.offering.get(`${D.next}-${c}`)).filter(Boolean).map((o) => lineOf(o, D)))].map((o) => [o, pageFor(o, D)]);
  // Without any: the courses of their plan, and for a new visitor the largest classes of next semester, so that the page shows at once what it is for.
  function others() {
    const s = store.get(), plan = [...new Set([...Object.entries(s.plan).flatMap(([t, l]) => (t > D.next ? l : [])), ...roomOf(s, D)].map((e) => e.g))].map((g) => D.group.get(g)).filter(Boolean).map((g) => [g.title, pagesOfCourse(g, D).slice(0, 2)]).filter(([, l]) => l.length);
    if (plan.length) return ['For the courses in your plan', plan];
    const size = (o) => lastSize(o, D)?.n ?? 0, seen = new Set(), large = (D.byTerm.get(D.next) ?? []).filter((o) => !o.hid && !o.req.includes('first')).sort((a, b) => size(b) - size(a)).filter((o) => !seen.has(o.g) && seen.add(o.g)).slice(0, 6); // a course by its largest class
    return sizesLoaded() ? [`For the largest ${termLabel(D.next)} classes`, null, large.map((o) => [o, pageFor(o, D)])] : ['', []];
  }
  // The closest page for each class: of its professor, if need be in another course, else of whoever taught it before. A class without any is named.
  const near = (title, all) => { const own = all.map(([o, x]) => [o, x ?? pagesOfCourse(D.group.get(o.g) ?? { off: [] }, D)[0]]), l = own.filter(([, x]) => x), none = own.filter(([, x]) => !x).map(([o]) => o.title); return [h('h2', title), l.map(([o, x]) => h('div.evals-row', h('h3', o.title), h('ul', { role: 'list' }, h('li', pageLink(x), x.g !== o.g ? h('small', `In ${x.title}`) : !x.prof.some((n) => o.prof.includes(n)) && h('small', 'Another professor'))))), none.length > 0 && h('p.muted.small', `None that we know of: ${andList(none)}.`)]; };
  function draw() {
    const q = view.q.trim();
    if (!q && !picksOf(D.next).length) { const [title, l, large] = others(); said.textContent = ''; return mountIn(box, large ? near(title, large) : l.length > 0 && [h('h2', title), l.map(([name, list]) => row(name, list))]); }
    if (!q) {
      const own = mine(); said.textContent = ''; return mountIn(box, own.length > 0 && near(`For your ${termLabel(D.next)} classes`, own));
    }
    const found = findPages(search, q, D), more = found.length - SHOWN;
    said.textContent = found.length ? `${found.length} ${found.length === 1 ? 'course' : 'courses'}` : '';
    mountIn(box, found.length ? (all ? found : found.slice(0, SHOWN)).map((x) => row(x.title, x.list)) : h('p', { role: 'status' }, `No finished class since ${D.terms[0].label} matches.`),
      !all && more > 0 && h('button.btn', { type: 'button', onClick: () => { all = true; draw(); const next = box.querySelectorAll('.evals-row')[SHOWN]; next?.querySelector('a')?.focus(); } }, `Show ${more} more`));
  }
  const input = h('input.input', { type: 'search', 'aria-label': 'Course or professor', placeholder: 'Course or professor', autocomplete: 'off', value: view.q, onInput: () => { view.q = input.value; all = false; draw(); } });
  el.append(h('div.page.evals', h('h1', { tabindex: '-1' }, 'Course evaluations'),
    h('p', 'Each link opens a class’s evaluations on Yale’s site, after you sign in. Clinics and reading groups rarely have any.'),
    input, said, box,
    h('p.muted.small.evals-after', 'If signing in leads elsewhere, press the link again, or ', evalsLink('search Yale’s site'), '.'),
    evalsKept()));
  draw(); if (!sizesLoaded()) loadSizes().then(draw, () => {}); loadEvals().then((ok) => ok && draw()); addEventListener('evals-changed', draw);
  return { unmount() { removeEventListener('evals-changed', draw); } };
}
