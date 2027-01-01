// Find a professor: one search box and an alphabetical list.
import { h } from '../lib/dom.js';
import { lastName, termLabel } from '../lib/format.js';
import { fullName } from '../lib/planops.js';
import { vlist } from '../components/vlist.js';
import { makeSearch } from '../lib/search.js';

const view = { q: '' };

export function mount(el, { D }) {
  // Back from a professor the search is still there, marked, so that the next name replaces it. From anywhere else the page starts empty.
  if (!view.kept) view.q = ''; view.kept = false; let idle = false;
  const search = makeSearch(D), last = (p) => lastName(p.name);
  // The latest term and what they taught in it. Two titles are enough to recognize someone.
  const taught = new Map(D.profs.map((p) => { const t = p.off.map((o) => o.t).sort().at(-1); return [p.id, `${termLabel(t)}: ${[...new Set(p.off.filter((o) => o.t === t).map((o) => { const g = D.group.get(o.g); return g ? fullName(g, D) : o.title; }))].slice(0, 2).join('; ')}`]; }));
  const sorted = [...D.profs].sort((a, b) => last(a).localeCompare(last(b)) || a.name.localeCompare(b.name));
  const list = vlist({
    items: [], estimate: matchMedia('(max-width:760px)').matches ? 92 : 46, key: (p) => p.id, empty: 'No professor matches. Try fewer letters.',
    render: (p) => h('article.prof-row', h('h2', h('a', { href: '#/prof/' + p.id }, p.name)), h('p', taught.get(p.id))),
  });
  const said = h('p.sr-only', { role: 'status' });
  const refresh = () => { const found = search.profs(view.q); list.set(found ?? sorted); said.textContent = found ? `${found.length} ${found.length === 1 ? 'professor' : 'professors'}` : ''; };
  el.append(h('div.page.profs', h('h1', 'Professors'),
    h('input.input', { type: 'search', 'aria-label': 'Search professors', placeholder: 'Search by name', autocomplete: 'off', value: view.q, onPointerdown: (e) => { idle = document.activeElement !== e.currentTarget; }, onClick: (e) => { if (idle) e.currentTarget.select(); idle = false; }, onInput: (e) => { view.q = e.target.value; refresh(); } }),
    said, list.el));
  refresh();
  return { unmount() { view.kept = location.hash.startsWith('#/prof/'); } };
}
