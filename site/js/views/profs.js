// Find a professor: one search box, then who teaches next semester and who does not, each by last name. A row says what they teach, how many enrolled the last time, and what else they have taught.
import { h } from '../lib/dom.js';
import { lastName, termLabel } from '../lib/format.js';
import { partOfCourse } from '../lib/filters.js';
import { fullName } from '../lib/planops.js';
import { loadSizes, sizeOf, sizesLoaded } from '../lib/sizes.js';
import { vlist, invalidateRows } from '../components/vlist.js';
import { makeSearch } from '../lib/search.js';
import { whole } from './prof.js';

const view = { q: '' };
/** What a professor teaches, each course once: [{ids, title, part, t, n, at}], ordinary classes first, then the latest. A clinic is one line with its seminar, its fieldwork and the advanced clinic after it.
 *  t: the last term they taught it. n, at: how many enrolled in their own latest class of it (of a clinic, the first one), and when. */
export function coursesOf(p, D) {
  const by = new Map();
  for (const o of p.off) {
    const g = D.group.get(o.g), one = (g && whole(g, D)) ?? { id: o.g, title: o.title }, part = partOfCourse(one.title, [o]), full = g ? fullName(one, D) : o.title, title = part === 1 ? full.replace(/:? *\b(seminar|fieldwork)\b.*$/i, '') : full, more = part === 1 && /^advanced /i.test(title), key = part === 1 ? title.replace(/^advanced /i, '').toLowerCase() : one.id;
    const x = by.get(key) ?? { ids: [], title, part, more, t: '', n: 0, at: '' }; by.set(key, x); x.ids.push(one.id); if (o.t > x.t) x.t = o.t;
    if (x.more && !more) Object.assign(x, { title, more, n: 0, at: '' }); // the first clinic speaks for the advanced one
    const n = more === x.more && sizeOf(o, D)?.n; if (n > 0 && (o.t > x.at || (o.t === x.at && n > x.n))) { x.n = n; x.at = o.t; }
  }
  return [...by.values()].sort((a, b) => a.part - b.part || b.t.localeCompare(a.t) || b.n - a.n || a.title.localeCompare(b.title));
}
const SHOWN = 2, some = (l) => (l.length > SHOWN + 1 ? [l.slice(0, SHOWN), l.length - SHOWN] : [l, 0]); // one more is named, not counted

export async function mount(el, { D }) {
  // Back from a professor the search is still there, marked, so that the next name replaces it. From anywhere else the page starts empty.
  if (!view.kept) view.q = ''; view.kept = false; let idle = false, hits = null;
  if (!sizesLoaded()) await Promise.race([loadSizes(), new Promise((r) => setTimeout(r, 700))]);
  const search = makeSearch(D), last = (p) => lastName(p.name), name = termLabel(D.next), teaches = (p) => p.off.some((o) => o.t === D.next);
  const sorted = [...D.profs].sort((a, b) => last(a).localeCompare(last(b)) || a.name.localeCompare(b.name));
  function row(p) {
    const all = coursesOf(p, D), newest = all.reduce((t, x) => (x.t > t ? x.t : t), ''), found = (l) => (hits ? [...l].sort((a, b) => b.ids.some((i) => hits.has(i)) - a.ids.some((i) => hits.has(i))) : l); // what was searched for stands first
    const on = newest === D.next, main = found(on ? all.filter((x) => x.t === newest) : all), rest = on ? found(all.filter((x) => x.t !== newest)) : [], [l, more] = some(main), [also, others] = some(rest);
    return h('article.prof-row', h('h3', h('a', { href: '#/prof/' + p.id }, p.name)),
      h('ul', l.map((x) => h('li', h('span', x.title), h('span.prof-n', x.n ? [h('b', x.n), h('span.sr-only', ' enrolled'), ` in ${termLabel(x.at)}`] : on ? sizesLoaded() && 'Not known' : termLabel(x.t)))), more > 0 && h('li', h('span.muted', `and ${more} more`))),
      h('p', also.length > 0 && [h('span.prof-also', 'Also taught '), also.map((x) => x.title).join('; ') + (others ? `; and ${others} more` : '')]));
  }
  const list = vlist({ items: [], estimate: matchMedia('(max-width:760px)').matches ? 92 : 46, key: (p) => p.id ?? 'head ' + p.head, empty: 'No name or class matches. Try fewer letters.',
    render: (p) => (p.head ? h('h2.prof-head', p.head, h('span', String(p.n))) : row(p)) });
  const said = h('p.sr-only', { role: 'status' });
  const refresh = () => {
    let found = search.profs(view.q), was = hits; hits = null;
    if (found && !found.length) { hits = new Set((search.groups(view.q) ?? []).map((g) => whole(g, D).id)); found = sorted.filter((p) => p.off.some((o) => hits.has(D.group.get(o.g) ? whole(D.group.get(o.g), D).id : ''))); } // no such name: who teaches it
    if (was || hits) invalidateRows(); const l = found ?? sorted, a = l.filter(teaches), b = l.filter((p) => !teaches(p));
    list.set([...(a.length ? [{ head: `Teaching in ${name}`, n: a.length }, ...a] : []), ...(b.length ? [{ head: `Not teaching in ${name}`, n: b.length }, ...b] : [])]); said.textContent = found ? `${found.length} ${found.length === 1 ? 'professor' : 'professors'}` : '';
  };
  el.append(h('div.page.profs', h('h1', 'Professors'),
    h('input.input', { type: 'search', 'aria-label': 'Search professors', placeholder: 'Name or class', autocomplete: 'off', value: view.q, onPointerdown: (e) => { idle = document.activeElement !== e.currentTarget; }, onClick: (e) => { if (idle) e.currentTarget.select(); idle = false; }, onInput: (e) => { view.q = e.target.value; refresh(); } }),
    said, h('div.prof-cols', { 'aria-hidden': 'true' }, h('span', 'Professor'), h('span', 'Teaches'), h('span', 'Enrolled last time'), h('span', 'Also taught')), list.el));
  refresh(); if (!sizesLoaded()) loadSizes().then((ok) => { if (ok && list.el.isConnected) list.refresh(); });
  return { unmount() { view.kept = location.hash.startsWith('#/prof/'); } };
}
