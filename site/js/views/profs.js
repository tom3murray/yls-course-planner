// Find a professor: one search box and one choice of a subject. Then who teaches next semester, under the subject they teach most, and who does not, each by last name. A row says what they teach, how many enrolled the last time, and what else they have taught.
import { h } from '../lib/dom.js';
import { lastName, termLabel } from '../lib/format.js';
import { partOfCourse } from '../lib/filters.js';
import { fullName } from '../lib/planops.js';
import { loadSizes, sizeOf, sizesLoaded } from '../lib/sizes.js';
import { vlist, invalidateRows } from '../components/vlist.js';
import { isTopic, makeSearch, SUBJECTS } from '../lib/search.js';
import { interestedIn } from '../components/interest.js';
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
/** The subject a professor teaches most: {id: subject}, '' for none. A class of next semester counts three times one of the past. S: the search, whose words decide what belongs to a subject. */
export function subjectsOf(D, S) {
  const of = S.subjects();
  return Object.fromEntries(D.profs.map((p) => {
    const sum = new Map(); for (const [g, t] of new Map(p.off.map((o) => [o.g, o.t]))) for (const [s, w] of of.get(g) ?? []) sum.set(s, (sum.get(s) ?? 0) + w * (t === D.next ? 3 : 1)); // the last time they taught each course
    return [p.id, [...sum].sort((a, b) => b[1] - a[1])[0]?.[0] ?? ''];
  }));
}
const SHOWN = 2, some = (l) => (l.length > SHOWN + 1 ? [l.slice(0, SHOWN), l.length - SHOWN] : [l, 0]); // one more is named, not counted

export async function mount(el, { D }) {
  // Back from a professor the search is still there, marked, so that the next name replaces it. From anywhere else the page starts empty.
  if (!view.kept) view.q = ''; view.kept = false; let idle = false, hits = null, subjects = null;
  if (!sizesLoaded()) await Promise.race([loadSizes(), new Promise((r) => setTimeout(r, 700))]);
  const search = makeSearch(D), last = (p) => lastName(p.name), name = termLabel(D.next), teaches = (p) => p.off.some((o) => o.t === D.next);
  const sorted = [...D.profs].sort((a, b) => last(a).localeCompare(last(b)) || a.name.localeCompare(b.name));
  function row(p) {
    const all = coursesOf(p, D), newest = all.reduce((t, x) => (x.t > t ? x.t : t), ''), found = (l) => (hits ? [...l].sort((a, b) => b.ids.some((i) => hits.has(i)) - a.ids.some((i) => hits.has(i))) : l); // what was searched for stands first
    const on = newest === D.next, main = found(on ? all.filter((x) => x.t === newest) : all), rest = on ? found(all.filter((x) => x.t !== newest)) : [], [l, more] = some(main), [also, others] = some(rest);
    return h('article.prof-row', h('h3', h('a', { href: '#/prof/' + p.id }, p.name), !on && h('small', `Not in ${name}`)),
      h('ul', l.map((x) => h('li', h('span', x.title), h('span.prof-n', x.n ? [h('b', x.n), h('span.sr-only', ' enrolled'), ` in ${termLabel(x.at)}`] : on ? sizesLoaded() && 'Not known' : termLabel(x.t)))), more > 0 && h('li', h('span.muted', `and ${more} more`))),
      h('p', also.length > 0 && [h('span.prof-also', 'Also taught '), also.map((x) => x.title).join('; ') + (others ? `; and ${others} more` : '')]));
  }
  const list = vlist({ items: [], estimate: matchMedia('(max-width:760px)').matches ? 92 : 46, key: (p) => p.id ?? 'head ' + p.head, empty: 'No name or class matches. Try fewer letters.',
    render: (p) => (p.head ? h('h2.prof-head', { 'aria-label': [p.head, p.n, p.sub].filter(Boolean).join(', ') }, p.head, h('span', String(p.n)), p.sub && h('small', p.sub)) : row(p)) });
  const said = h('p.sr-only', { role: 'status' });
  const refresh = () => {
    interest.show(view.q); let found = isTopic(view.q) ? [] : search.profs(view.q), was = hits; hits = null; // a subject is never a name begun
    if (found && !found.length) { hits = new Set((search.groups(view.q) ?? []).map((g) => whole(g, D).id)); found = sorted.filter((p) => p.off.some((o) => hits.has(D.group.get(o.g) ? whole(D.group.get(o.g), D).id : ''))); } // no such name: who teaches it
    if (was || hits) invalidateRows(); const l = found ?? sorted, a = l.filter(teaches), b = l.filter((p) => !teaches(p));
    const by = !found && (subjects ??= subjectsOf(D, search)), parts = by && [...SUBJECTS, ''].map((s) => [s || 'Other subjects', a.filter((p) => by[p.id] === s)]).filter(([, l]) => l.length);
    list.set([...(by ? parts.flatMap(([s, l], i) => [{ head: s, n: l.length, sub: !i && `Teaching in ${name}` }, ...l]) : a.length ? [{ head: `Teaching in ${name}`, n: a.length }, ...a] : []), ...(b.length ? [{ head: `Not teaching in ${name}`, n: b.length, sub: `Classes since ${D.terms[0].label}` }, ...b] : [])]); said.textContent = found ? `${found.length} ${found.length === 1 ? 'professor' : 'professors'}` : '';
  };
  const input = h('input.input', { type: 'search', 'aria-label': 'Search professors', placeholder: 'Name or class', autocomplete: 'off', value: view.q, onPointerdown: (e) => { idle = document.activeElement !== e.currentTarget; }, onClick: (e) => { if (idle) e.currentTarget.select(); idle = false; }, onInput: (e) => { view.q = e.target.value; refresh(); } });
  const interest = interestedIn((v) => { input.value = view.q = v; scrollTo(0, 0); refresh(); });
  el.append(h('div.page.profs', h('header.cheadline', h('h1', 'Professors'), interest.el), input,
    said, h('div.prof-cols', { 'aria-hidden': 'true' }, h('span', 'Professor'), h('span', 'Classes'), h('span', 'Enrolled last time'), h('span', `Also taught since ${D.terms[0].label}`)), list.el));
  refresh(); if (!sizesLoaded()) loadSizes().then((ok) => { if (ok && list.el.isConnected) list.refresh(); });
  return { unmount() { view.kept = location.hash.startsWith('#/prof/'); } };
}
