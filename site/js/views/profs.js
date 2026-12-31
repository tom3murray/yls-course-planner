// Searchable list of instructors. Follow/avoid is stored in prefs.profs = { slug: 'like' | 'avoid' }.
import { h } from '../lib/dom.js';
import { vlist } from '../components/vlist.js';
import { makeSearch } from '../lib/search.js';
import { termLabel } from '../lib/format.js';

const view = { q: '', next: false, mine: false, followed: false };

export function followButtons(id, name, store) {
  const el = h('div.prof-follow', { role: 'group', 'aria-label': `Preference for ${name}` });
  const btn = (v, label, on) => h('button.btn', { type: 'button', 'data-v': v, 'aria-label': `${label} ${name}`, onClick: () => store.update('professor preference', (s) => {
    const m = (s.prefs.profs ??= {}); m[id] === v ? delete m[id] : (m[id] = v);
  }) }, h('span', label));
  el.append(btn('like', 'Follow'), btn('avoid', 'Avoid'));
  el.sync = () => {
    const cur = store.get().prefs.profs?.[id];
    for (const b of el.children) {
      const on = cur === b.dataset.v; b.setAttribute('aria-pressed', on);
      const word = b.dataset.v === 'like' ? (on ? 'Following' : 'Follow') : (on ? 'Avoiding' : 'Avoid');
      b.firstChild.textContent = word; b.setAttribute('aria-label', `${word} ${name}`);
    }
  };
  el.sync(); return el;
}

export function mount(el, { D, store }) {
  const search = makeSearch(D), nextLabel = termLabel(D.next), span = D.terms.length;
  const info = new Map(D.profs.map((p) => [p.id, {
    courses: [...new Map([...p.off].sort((a, b) => b.t.localeCompare(a.t)).map((o) => [o.g, o.title])).entries()],
    active: new Set(p.off.map((o) => o.t)).size,
    next: p.off.some((o) => o.t === D.next),
  }]));
  const sorted = [...D.profs].sort((a, b) => a.name.split(' ').at(-1).localeCompare(b.name.split(' ').at(-1)) || a.name.localeCompare(b.name));

  const list = vlist({
    items: [], estimate: 132, key: (p) => p.id, empty: 'No instructor matches. Clear the search or turn off a filter.',
    render: (p) => {
      const x = info.get(p.id), titles = x.courses.map((c) => c[1]);
      return h('article.prof-row',
        h('div.prof-main',
          h('h2', h('a', { href: '#/prof/' + p.id }, p.name)),
          h('p.prof-courses', titles.slice(0, 2).join('; ') + (titles.length > 2 ? `; and ${titles.length - 2} more` : '')),
          h('div.row.small',
            x.next ? h('span.tag.ok', `Teaching ${nextLabel}`) : h('span.tag', `No ${nextLabel} listing`),
            h('span.muted', `Active in ${x.active} of ${span} terms`))),
        followButtons(p.id, p.name, store));
    },
  });
  const count = h('p.muted.small', { role: 'status' });
  const refresh = () => {
    const s = store.get(), mine = new Set(Object.entries(s.interest).filter(([, v]) => v !== 'no').map(([g]) => g));
    const items = (search.profs(view.q) ?? sorted).filter((p) =>
      (!view.next || info.get(p.id).next) && (!view.mine || info.get(p.id).courses.some(([g]) => mine.has(g))) && (!view.followed || s.prefs.profs?.[p.id]));
    count.textContent = `${items.length} of ${D.profs.length} instructors` + (view.mine && !mine.size ? '. Your list is empty. Mark courses as must, want, or maybe first.' : '');
    list.set(items);
  };
  const toggle = (key, label) => h('button.btn', { type: 'button', 'aria-pressed': String(view[key]), onClick: (e) => { view[key] = !view[key]; e.currentTarget.setAttribute('aria-pressed', view[key]); refresh(); } }, label);
  el.append(h('div.page.profs',
    h('h1', 'Professors'),
    h('p.muted', `Everyone listed as teaching in the ${span} terms of the YLS catalog on this site, ${termLabel(D.terms[0].code)} to ${nextLabel}.`),
    h('input.input', { type: 'search', 'aria-label': 'Search instructors', placeholder: 'Search by instructor name', value: view.q, onInput: (e) => { view.q = e.target.value; refresh(); } }),
    h('div.row.profs-filters', toggle('next', `Teaching ${nextLabel}`), toggle('mine', 'Has taught a course on my list'), toggle('followed', 'Followed or avoided')),
    count, list.el));
  refresh();
  const off = store.subscribe(() => {
    if (view.followed || view.mine) refresh();
    else for (const b of el.querySelectorAll('.prof-follow')) b.sync();
  });
  return { unmount: off };
}
