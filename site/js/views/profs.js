// Who teaches what. The page opens with the student's own professors and one line for each subject, with the names who teach it next semester. A subject, a class or a name leads to one table: what each teaches, how many enrolled the last time, and what is likely after that.
import { h, mountIn } from '../lib/dom.js';
import { lastName, nextTermCode, termLabel } from '../lib/format.js';
import { partOfCourse } from '../lib/filters.js';
import { effectiveTerm, fullName, offeringOf, termCodes } from '../lib/planops.js';
import { lastSize, lastWords, loadSizes, sizeOf, sizesLoaded, sizesNote, sizesOld, smallGroup } from '../lib/sizes.js';
import { vlist, invalidateRows } from '../components/vlist.js';
import { isTopic, makeSearch, norm, smallSays, SUBJECTS } from '../lib/search.js';
import { backLink } from '../components/back.js';
import { teachesNext, whole } from './prof.js';

const view = { q: '', sort: 'big' };
/** What a professor teaches, each course once: [{ids, title, part, t, n, at}], ordinary classes first, then the latest. A clinic is one line with its seminar, its fieldwork and the advanced clinic after it.
 *  t: the last term they taught it. n, at: how many enrolled in their own latest class of it (of a clinic, the first one), and when. now: those of the ids that they teach next semester. says: the same in words where the class was someone else's. */
export function coursesOf(p, D) {
  const by = new Map();
  for (const o of p.off) {
    const g = D.group.get(o.g), one = (g && whole(g, D)) ?? { id: o.g, title: o.title }, part = partOfCourse(one.title, [o]), full = g ? fullName(one, D) : o.title, title = part === 1 ? full.replace(/:? *\b(seminar|fieldwork)\b.*$/i, '') : full, more = part === 1 && /^advanced /i.test(title), key = part === 1 ? title.replace(/^advanced /i, '').toLowerCase() : one.id;
    const x = by.get(key) ?? { ids: [], now: [], title, part, more, t: '', n: 0, at: '' }; by.set(key, x); x.ids.push(one.id); if (o.t === D.next) { x.now.push(one.id); x.as = more && x.as !== '' ? title : ''; } // as: only the advanced clinic runs next semester
    if (more && sizeOf(o, D)?.n > 0 && o.t > (x.adv?.at ?? '')) x.adv = { n: sizeOf(o, D).n, at: o.t }; if (o.t > x.t) x.t = o.t;
    if (x.more && !more) Object.assign(x, { title, more, n: 0, at: '' }); // the first clinic speaks for the advanced one
    const n = more === x.more && sizeOf(o, D)?.n; if (n > 0 && (o.t > x.at || (o.t === x.at && n > x.n))) { x.n = n; x.at = o.t; }
  }
  for (const x of by.values()) if (!x.n && x.t === D.next) { // never taught by them before: how many the class had with someone else, in the words of every other page
    const o = p.off.find((y) => y.t === D.next && x.ids.includes(D.group.get(y.g) ? whole(D.group.get(y.g), D).id : y.g)), s = o && lastSize(o, D); if (s) Object.assign(x, { n: s.n, at: s.term, says: lastWords(o, D).replace(/^\d+ enrolled/, '') });
  }
  for (const x of by.values()) if (x.as) Object.assign(x, { title: x.as, n: x.adv?.n ?? 0, at: x.adv?.at ?? '' });
  return [...by.values()].sort((a, b) => a.part - b.part || b.t.localeCompare(a.t) || b.n - a.n || a.title.localeCompare(b.title));
}
/** The courses a subject or a search stands for, by the search of Courses: {ids, near}. near: those only close to it, which Courses has under "Related to". A clinic counts under its one name. */
export function about(q, D, S) {
  const id = (g) => whole(g, D).id, close = S.loose(q), all = S.groups(q) ?? [], sure = new Set(all.filter((g) => !close.has(g)).map(id)), ids = new Set(all.map(id));
  return { ids, near: new Set(sure.size ? [...ids].filter((x) => !sure.has(x)) : []) };
}
/** Who teaches these courses, and when: {now, near, before}, each [{p, main, rest}]. now: in next semester. near: then too, but only what is close to it. before: only earlier. main: what they teach of it, rest: everything else. Without a topic every course counts. What runs next semester is judged by what it is then: an advanced clinic on lawsuits in some past year does not make this year's clinic one. */
export function whoTeaches(topic, D, profs = D.profs) {
  const out = { now: [], near: [], before: [] }, idsOf = (x) => (x.now.length ? x.now : x.ids), has = (x, l) => idsOf(x).some((i) => l.has(i)), sure = (x) => !topic || idsOf(x).some((i) => topic.ids.has(i) && !topic.near.has(i));
  for (const p of profs) {
    const all = coursesOf(p, D), of = all.filter((x) => !topic || has(x, topic.ids)).sort((a, b) => sure(b) - sure(a)), on = of.filter((x) => x.t === D.next), main = on.length ? on : of;
    if (main.length) out[!on.length ? 'before' : sure(on[0]) ? 'now' : 'near'].push({ p, main, rest: all.filter((x) => !main.includes(x)) });
  }
  return out;
}
/** Who taught a first-year small group, the latest first: [{p, main, rest}]. main: only their small groups, with the size of those. */
export function smallGroups(ids, D) {
  return D.profs.map((p) => { const main = coursesOf({ ...p, off: p.off.filter((o) => ids.has(o.g) && smallGroup(o, D)) }, D); return { p, main, rest: coursesOf(p, D).filter((x) => !main.some((y) => y.title === x.title)) }; })
    .filter((x) => x.main.length).sort((a, b) => b.main[0].t.localeCompare(a.main[0].t) || byName(a, b));
}
const most = (x) => Math.max(0, ...x.main.map((y) => y.n)), least = (x) => Math.min(...x.main.map((y) => y.n || Infinity)), last = (p) => lastName(p.name), byName = (a, b) => last(a.p).localeCompare(last(b.p)) || a.p.name.localeCompare(b.p.name);
/** Whose classes have no known size stands last. */
export const ORDER = { big: (a, b) => most(b) - most(a) || byName(a, b), small: (a, b) => (least(a) === least(b) ? 0 : least(a) - least(b)) || byName(a, b), name: byName };
/** What their own page expects of this professor in the two semesters after next, all of it and in the same words: [{t, title, chance, tail, id}]. The surest first, then what fewer students can plan on: a first-year course, the second half of a yearlong one, an advanced clinic, one of several teachers. */
export const expected = (p, D) => [nextTermCode(D.next), nextTermCode(nextTermCode(D.next))].flatMap((t) => teachesNext(p, t, D).map((c) => ({ t, title: c.title, chance: c.chance, tail: c.or ? `with ${c.or}` : c.who && !/^With /.test(c.who) ? c.who.replace(/^(One|Maybe)/, (w) => w.toLowerCase()) : '', id: whole(D.group.get(c.g), D).id, rank: +(c.chance !== 'Likely') * 2 + +!!(c.first || c.from || /^One of several/.test(c.who) || /^advanced .*(clinic|project|fieldwork)/i.test(c.title)) })))
  .sort((a, b) => a.rank - b.rank || a.t.localeCompare(b.t));
/** The student's own professors: of the classes on the schedule, then those hoped for in the plan, then of classes taken, the latest first. Where the plan does not say which section it was, nobody is guessed. */
export function myProfs(state, D) {
  const names = [], terms = [...new Set([D.next, ...termCodes(state, D)])], of = (t) => effectiveTerm(state, t, D).entries.filter((e) => e.g);
  const held = (t) => of(t).flatMap((e) => offeringOf(e, t, D)?.prof ?? (e.prof ? [e.prof] : []));
  names.push(...held(D.next), ...terms.filter((t) => t > D.next).sort().flatMap((t) => of(t).map((e) => e.prof)), ...(state.prefs?.room ?? []).map((e) => e.prof), ...terms.filter((t) => t < D.next).sort().reverse().flatMap(held));
  return [...new Set(names)].map((n) => n && D.profs.find((p) => p.name === n)).filter(Boolean);
}
const SHOWN = 2, MINE = 3, NAMES = 4, slug = (s) => norm(s).replace(/ /g, '-'), some = (l) => (l.length > SHOWN + 1 ? [l.slice(0, SHOWN), l.length - SHOWN] : [l, 0]); // one more is named, not counted

export async function mount(el, { D, store, params }) {
  // Back to this page finds its search again. Opened anew, as from the Menu, it starts empty.
  const at = history.state?.vk; if (!at || view.at !== at) Object.assign(view, { at, q: '', sort: params[0] === 'all' ? 'name' : 'big' }); let idle = false, topic = null;
  if (!sizesLoaded()) await Promise.race([loadSizes(), new Promise((r) => setTimeout(r, 700))]);
  const aged = sizesOld(D), search = makeSearch(D), name = termLabel(D.next), own = myProfs(store.get(), D), subject = SUBJECTS.find((s) => slug(s) === params[0]), mine = params[0] === 'mine' && own.length > 0, every = params[0] === 'all', one = subject || mine || every;
  function row({ p, main, rest }) {
    const on = main[0].t === D.next, teaches = on || rest.some((x) => x.t === D.next), [l, more] = some(main), hit = (x) => !!topic?.ids.has(x.id), [first_, rest_] = some([...expected(p, D)].sort((a, b) => hit(b) - hit(a))), soon = first_.sort((a, b) => a.t.localeCompare(b.t)), [also, others] = some(rest);
    return h('article.prof-row', h('h3', h('a', { href: '#/prof/' + encodeURIComponent(p.id) }, p.name), !on && h('small', teaches ? `Other classes in ${name}` : `Not in ${name}`)),
      h('ul', l.map((x) => h('li', h('span', x.title), h('span.prof-n', x.n ? [h('b', x.n), h('span.sr-only', ' enrolled'), x.says ?? ` in ${termLabel(x.at)}`] : on ? sizesLoaded() && !aged && 'Not known' : termLabel(x.t)))), more > 0 && h('li', h('span.muted', `and ${more} more`))),
      h('div.prof-later', soon.length ? [soon.map((x) => h('p', h('b', termLabel(x.t)), `: ${x.title}${x.tail ? `, ${x.tail}` : ''}, ${x.chance.toLowerCase()}`)), rest_ > 0 && h('p', `and ${rest_} more`)] : also.length > 0 && h('p', `Taught before: ${also.map((x) => x.title).join('; ')}${others ? `; and ${others} more` : ''}`)));
  }
  const cols = () => h('div.prof-cols', { 'aria-hidden': 'true' }, h('span', 'Professor'), h('span', 'Classes'), h('span', 'Enrolled last time'), h('span', 'After that, our estimate'));
  const list = vlist({ items: [], estimate: matchMedia('(max-width:760px)').matches ? 92 : 62, key: (x) => x.p?.id ?? 'head ' + x.head, empty: 'No name or class matches. Try fewer letters.',
    render: (x) => (x.head ? h('h2.prof-head', { 'aria-label': [x.head, x.n, x.sub].filter(Boolean).join(', ') }, x.head, h('span', String(x.n)), x.sub && h('small', x.sub)) : row(x)) });
  // ---- the table of a subject, of a search or of everyone
  const order = h('select', { onChange: () => { view.sort = order.value; draw(); } }, [['big', 'Largest classes first'], ['small', 'Smallest classes first'], ['name', 'By last name']].map(([v, t]) => h('option', { value: v }, t))), sort = h('label.csort', 'Order', order), table = h('div.prof-table', h('div.prof-order', sort), cols(), list.el);
  const said = h('p.sr-only', { role: 'status' }); let shown = { now: [], near: [], before: [] }, plain = false, small = '';
  function draw() { // plain: a name was searched for, and the best match comes first
    const by = (l) => (plain ? l : [...l].sort(ORDER[aged ? 'name' : view.sort])), { now, near, before } = shown, n = now.length + near.length + before.length; order.value = view.sort; sort.parentElement.hidden = plain || aged || n < 3; invalidateRows();
    list.set([...(now.length ? [{ head: `Teaching in ${name}`, n: now.length }, ...by(now)] : []), ...(near.length ? [{ head: `Related classes in ${name}`, n: near.length }, ...by(near)] : []), ...(before.length ? [{ head: small ? 'Taught a first-year small group' : topic ? 'Taught before' : `Not teaching in ${name}`, n: before.length, sub: small || `Classes since ${D.terms[0].label}` }, ...by(before)] : [])]);
  }
  // ---- the page as it opens
  let front = null; const home = h('div.prof-home');
  function drawHome() {
    const here = D.profs.filter((p) => p.off.some((o) => o.t === D.next)), twice = new Map(); for (const p of D.profs) twice.set(last(p), (twice.get(last(p)) ?? 0) + 1); const call = (p) => (twice.get(last(p)) > 1 ? p.name : last(p));
    const who = ({ now, near }) => { // one name for each class first, so that a clinic with five teachers is not the whole answer
      const l = [now, near].flatMap((x) => { const seen = new Set(), sorted = [...x].sort((a, b) => a.main[0].part - b.main[0].part || ORDER[aged ? 'name' : 'big'](a, b)), fresh = sorted.filter((y) => { const g = y.main[0].ids[0], was = seen.has(g); seen.add(g); return !was; }); return [...fresh, ...sorted.filter((y) => !fresh.includes(y))]; }), s = l.slice(0, l.length > NAMES + 1 ? NAMES : l.length).map((y) => call(y.p));
      return `${s.join(', ')}${l.length > s.length ? ` and ${l.length - s.length} more` : ''}`;
    };
    const first = own.slice(0, MINE).flatMap((p) => { const { now, before } = whoTeaches(null, D, [p]); return [...now, ...before]; });
    mountIn(home, first.length > 0 && h('section', { 'aria-label': 'My professors' }, h('h2.prof-head', 'My professors', own.length > MINE && h('a', { href: '#/profs/mine' }, `See all ${own.length}`)), cols(), first.map(row)),
      h('h2.prof-head', { id: 'by-subject' }, `Teaching in ${name}`), h('ul.prof-index', { 'aria-labelledby': 'by-subject' }, SUBJECTS.map((s) => [s, who(whoTeaches(about(s, D, search), D, here))]).filter(([, l]) => l).map(([s, l]) => h('li', h('a', { href: '#/profs/' + slug(s) }, h('strong', s), h('span', l)))), h('li', h('a', { href: '#/profs/all' }, h('strong', 'Everyone'), h('span', `All ${D.profs.length} professors since ${D.terms[0].label}`)))));
    front = true;
  }
  const refresh = () => {
    const q = view.q.trim(); home.hidden = !!one || !!q; table.hidden = !home.hidden; said.textContent = ''; topic = null; plain = false; small = '';
    if (!one && !q) { if (!front) drawHome(); return; }
    if (subject) shown = whoTeaches(topic = about(subject, D, search), D);
    else if (one) shown = whoTeaches(null, D, mine ? own : D.profs);
    else {
      small = smallSays(q); const found = small || isTopic(q) ? [] : search.profs(q) ?? []; // a subject is never a name begun
      if (small) { plain = true; shown = { now: [], near: [], before: smallGroups(about(q, D, search).ids, D) }; } else if (found.length) { plain = true; shown = whoTeaches(null, D, found); } else shown = whoTeaches(topic = about(q, D, search), D); // no such name: who teaches it
    }
    draw(); const n = shown.now.length + shown.near.length + shown.before.length; if (!one) said.textContent = `${n} ${n === 1 ? 'professor' : 'professors'}`;
  };
  const input = h('input.input', { type: 'search', 'aria-label': 'Search professors', placeholder: 'Name or class', autocomplete: 'off', value: one ? '' : view.q, onPointerdown: (e) => { idle = document.activeElement !== e.currentTarget; }, onClick: (e) => { if (idle) e.currentTarget.select(); idle = false; }, onInput: (e) => { view.q = e.target.value; refresh(); } });
  el.append(h('div.page.profs', one && backLink('#/profs', 'Professors'), h('h1', subject || (mine ? 'My professors' : every ? 'All professors' : 'Professors')), !one && input, aged && h('p.muted.small', sizesNote(D)), said, home, table));
  refresh(); if (!sizesLoaded()) loadSizes().then((ok) => { if (ok && el.isConnected) { front = false; refresh(); } });
}
