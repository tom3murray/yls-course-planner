// Find a professor: one search box and an alphabetical list.
import { h } from '../lib/dom.js';
import { lastName } from '../lib/format.js';
import { vlist } from '../components/vlist.js';
import { makeSearch } from '../lib/search.js';

const view = { q: '' };

export function mount(el, { D }) {
  const search = makeSearch(D), last = (p) => lastName(p.name);
  // Latest courses first. Two titles are enough to recognize someone.
  const taught = new Map(D.profs.map((p) => [p.id, [...new Set([...p.off].reverse().map((o) => D.group.get(o.g)?.title ?? o.title))].slice(0, 2)]));
  const sorted = [...D.profs].sort((a, b) => last(a).localeCompare(last(b)) || a.name.localeCompare(b.name));
  const list = vlist({
    items: [], estimate: 68, key: (p) => p.id, empty: 'No professor matches. Try fewer letters.',
    render: (p) => h('article.prof-row', h('h2', h('a', { href: '#/prof/' + p.id }, p.name)), h('p', taught.get(p.id).join('; '))),
  });
  const said = h('p.sr-only', { role: 'status' });
  const refresh = () => { const found = search.profs(view.q); list.set(found ?? sorted); said.textContent = found ? `${found.length} ${found.length === 1 ? 'professor' : 'professors'}` : ''; };
  el.append(h('div.page.profs', h('h1', 'Professors'),
    h('input.input', { type: 'search', 'aria-label': 'Search professors', placeholder: 'Search by name', autocomplete: 'off', value: view.q, onInput: (e) => { view.q = e.target.value; refresh(); } }),
    said, list.el));
  refresh();
}
