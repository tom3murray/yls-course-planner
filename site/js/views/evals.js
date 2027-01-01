// Course evaluations: find a class, and open its own page on Yale's site. The ratings themselves are not here (lib/evalpages.js).
// #/evals/<words> opens with a search, for the links on course and professor pages.
import { h, mountIn } from '../lib/dom.js';
import { andList, surnames, termLabel } from '../lib/format.js';
import { lineOf } from '../lib/filters.js';
import { loadEvals } from '../lib/evals.js';
import { findPages, pageFor, posted } from '../lib/evalpages.js';
import { makeSearch } from '../lib/search.js';
import { picksOf } from '../lib/store.js';
import { evalsLink, evalsPanel, pageLink, ratingWords } from '../components/evals.js';

const SHOWN = 8, view = { q: '' };

export function mount(el, { D, params }) {
  view.q = params[0] ?? '';
  const search = makeSearch(D), box = h('div.evals-found'), said = h('p.sr-only', { role: 'status' }); let all = false;
  const named = (o, list) => `${surnames(o.prof) || 'Professor not posted'}, ${termLabel(o.t)}`.concat(list.some((x) => x !== o && x.t === o.t && String(x.prof) === String(o.prof)) ? `, section ${o.sec}` : '');
  const link = (o, _, list) => h('li', pageLink(o, named(o, list)), !posted(o.t) ? h('small', 'May not be posted yet') : ratingWords(o) && h('small', ratingWords(o)));
  const row = (title, list) => h('div.evals-row', h('h3', title), h('ul', { role: 'list' }, list.map(link)));
  // Before a search: the student's own classes of next semester, each with what comes closest to it.
  const mine = () => [...new Set(picksOf(D.next).map((c) => D.offering.get(`${D.next}-${c}`)).filter(Boolean).map((o) => lineOf(o, D)))].map((o) => [o, pageFor(o, D)]);
  function draw() {
    const q = view.q.trim();
    if (!q) {
      const own = mine(), l = own.filter(([, x]) => x), none = own.filter(([, x]) => !x).map(([o]) => o.title); said.textContent = '';
      return mountIn(box, own.length > 0 && [h('h2', `For your ${termLabel(D.next)} classes`), l.map(([o, x]) => h('div.evals-row', h('h3', o.title), h('ul', { role: 'list' }, h('li', pageLink(x), x.g !== o.g && h('small', `In ${x.title}`))))), none.length > 0 && h('p.muted.small', `We know of no past evaluations for ${andList(none)}.`)]);
    }
    const found = findPages(search, q, D), more = found.length - SHOWN;
    said.textContent = found.length ? `${found.length} ${found.length === 1 ? 'course' : 'courses'}` : '';
    mountIn(box, found.length ? (all ? found : found.slice(0, SHOWN)).map((x) => row(x.title, x.list)) : h('p', { role: 'status' }, `No finished class since ${D.terms[0].label} matches. Clinics and reading groups are left out, because they rarely have evaluations.`),
      !all && more > 0 && h('button.btn', { type: 'button', onClick: () => { all = true; draw(); const next = box.querySelectorAll('.evals-row')[SHOWN]; next?.querySelector('a')?.focus(); } }, `Show ${more} more`));
  }
  const input = h('input.input', { type: 'search', 'aria-label': 'Course or professor', placeholder: 'Course or professor', autocomplete: 'off', value: view.q, onInput: () => { view.q = input.value; all = false; draw(); } });
  el.append(h('div.page.evals', h('h1', 'Course evaluations'),
    h('p', 'Students rate each class and comment on the teaching and the workload. Only Yale’s site shows this, after you sign in. Find a class, and its link opens its page there.'),
    input, said, box,
    h('p.muted.small.evals-after', 'If signing in leaves you on another page, come back and press the link again, or ', evalsLink('search on Yale’s site'), '.'),
    evalsPanel()));
  draw(); loadEvals().then((ok) => ok && draw()); addEventListener('evals-changed', draw);
  return { unmount() { removeEventListener('evals-changed', draw); } };
}
