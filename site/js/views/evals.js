// Course evaluations: find a class, and open its own page on Yale's site. The ratings themselves are not here (lib/evalpages.js).
// #/evals/<words> opens with a search, for the links on course and professor pages.
import { h, mountIn } from '../lib/dom.js';
import { andList, surnames, termLabel } from '../lib/format.js';
import { lineOf, wholeOf } from '../lib/filters.js';
import { evalsLoaded, loadEvals } from '../lib/evals.js';
import { findPages, gapOf, onlyRare, pagesFor, posted } from '../lib/evalpages.js';
import { makeSearch, smallSays } from '../lib/search.js';
import { ROOM, fullName, roomOf } from '../lib/planops.js';
import { lastSize, loadSizes, sizeOf, sizesLoaded, smallGroup } from '../lib/sizes.js';
import { picksOf, schedOf } from '../lib/store.js';
import { evalsKept, evalsLink, pageLink, ratingWords } from '../components/evals.js';

const SHOWN = 8, EACH = 3, view = { q: '' };

export function mount(el, { D, store, params }) {
  view.q = params[0] ?? '';
  const search = makeSearch(D), next = termLabel(D.next), box = h('div.evals-found'), said = h('p.sr-only', { role: 'status' }), none = h('span', 'No ratings are shown here. '); let all = false;
  // One link: who and when, and under it how large the class was.
  const link = (x, text, where, now, first) => { const n = sizeOf(x, D)?.n, l = [where, !smallSays(view.q) && smallGroup(x, D) && 'small group', n > 0 && `${n} enrolled`, now, !posted(x.t) && 'may not be posted yet'].filter(Boolean).join(', '), r = ratingWords(x); return h('li', pageLink(x, text), (l || first) && h('small', first && [h('strong', 'Read first'), l && ', '], first ? l : l.replace(/^./, (c) => c.toUpperCase())), r && h('small', r)); };
  const row = (title, who, links) => h('div.evals-row', h('div', h('h3', title), who && h('p.muted', who)), h('ul', { role: 'list' }, links));

  // Before a search: what the student is deciding about, each course once. o: a class of next semester, or {g, title, prof} of a course in the plan, with the professor hoped for.
  function lists() {
    const s = store.get(), seen = new Set(), once = (l) => l.filter((o) => { const k = [o.g, o.name ?? o.title], had = k.some((x) => seen.has(x)); k.forEach((x) => seen.add(x)); return !had; }); // the two halves of a clinic share its name
    const classes = (crns) => once(crns.map((c) => D.offering.get(`${D.next}-${c}`)).filter(Boolean).map((o) => { const l = lineOf(o, D), w = wholeOf(l, D); return { ...l, name: w.half ? w.title : l.title }; }));
    const courses = (l) => once(l.filter((e) => D.group.has(e.g)).map((e) => ({ g: e.g, title: D.group.get(e.g).title, name: fullName(D.group.get(e.g), D), prof: [e.prof ?? []].flat() })));
    const mine = [[`For your ${next} classes`, classes(picksOf(D.next))], ['For your other versions', classes(schedOf(D.next).list.flatMap((v) => v.picks))],
      ['For the courses in your plan', courses(Object.keys(s.plan).filter((t) => t > D.next).sort().flatMap((t) => s.plan[t]))], [`For your list “${ROOM}”`, courses(roomOf(s, D))]].filter(([, l]) => l.length);
    if (mine.length || !sizesLoaded()) return mine;
    const size = (o) => lastSize(o, D)?.n ?? 0; // a new visitor sees at once what the page is for
    return [[`For the largest ${next} classes`, once((D.byTerm.get(D.next) ?? []).filter((o) => !o.hid && !o.req.includes('first')).sort((a, b) => size(b) - size(a))).slice(0, 6)]];
  }
  // Who teaches it, and that a name among the links is not theirs because they have none in this course.
  const who = (o) => { const gap = gapOf(o, D), names = o.prof.length > 3 ? surnames(o.prof) : andList(o.prof); return gap === 'none' ? `${names}: none for this course since ${D.terms[0].label}` : gap ? `${names}: ${termLabel(gap)} may not be posted yet` : names; };
  function group([title, l]) {
    const found = l.map((o) => [o, pagesFor(o, D)]), without = found.filter(([, p]) => !p.length).map(([o]) => o.name ?? o.title);
    const now = (x) => x.prof.some((n) => D.group.get(x.g).off.some((y) => y.t === D.next && !y.hid && y.prof.includes(n)));
    return [h('h2', title), found.filter(([, p]) => p.length).map(([o, p]) => row(o.name ?? o.title, who(o), [
      p.slice(0, EACH).map(({ x, other, elsewhere }) => link(x, undefined, elsewhere && `In ${x.title}`, other && now(x) && `also teaches it in ${next}`, o.prof.length > 0 && !other && !elsewhere)),
      p.length > EACH && h('li', h('a', { href: '#/evals/' + encodeURIComponent(o.title), 'aria-label': `More classes: evaluations of ${o.title}` }, 'More classes'))])),
      without.length > 0 && h('p.muted.small', `None that we know of: ${andList(without)}.`)];
  }
  function draw() {
    const q = view.q.trim(); none.hidden = evalsLoaded();
    if (!q) { said.textContent = ''; return mountIn(box, lists().map(group)); }
    const found = findPages(search, q, D), more = found.length - SHOWN;
    const named = (o, list) => `${surnames(o.prof) || 'Professor not posted'}, ${termLabel(o.t)}`.concat(list.some((x) => x !== o && x.t === o.t && String(x.prof) === String(o.prof)) ? `, section ${o.sec}` : '');
    said.textContent = found.length ? `${found.length} ${found.length === 1 ? 'course' : 'courses'}` : '';
    mountIn(box, found.length ? (all ? found : found.slice(0, SHOWN)).map((x) => row(x.title, smallSays(q) && 'First-year small groups', x.list.map((o) => link(o, named(o, x.list), undefined, x.now.has(o.id) && `teaches it in ${next}`)))) : h('p', { role: 'status' }, search && onlyRare(search, q, D) ? 'None that we know of: only clinics, reading groups or supervised work match.' : `No finished class since ${D.terms[0].label} matches.`),
      !all && more > 0 && h('button.btn', { type: 'button', onClick: () => { all = true; draw(); const first = box.querySelectorAll('.evals-row')[SHOWN]; first?.querySelector('a')?.focus(); } }, `Show ${more} more`));
  }
  const input = h('input.input', { type: 'search', 'aria-label': 'Course or professor', placeholder: 'Course or professor', autocomplete: 'off', value: view.q, onInput: () => { view.q = input.value; all = false; draw(); } });
  el.append(h('div.page.evals', h('h1', { tabindex: '-1' }, 'Course evaluations'),
    h('p', none, 'Each link opens what students said about that class, on Yale’s site, after you sign in.'),
    input, said, box,
    h('p.muted.small.evals-after', 'Clinics and reading groups rarely have any. If signing in leads elsewhere, press the link again, or ', evalsLink('search Yale’s site'), '.'),
    evalsKept()));
  draw(); if (!sizesLoaded()) loadSizes().then(draw, () => {}); loadEvals().then((ok) => ok && draw()); addEventListener('evals-changed', draw);
  return { unmount() { removeEventListener('evals-changed', draw); } };
}
