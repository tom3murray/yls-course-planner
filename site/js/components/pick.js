// The one place to add a course to a term. Opened from a term, or from a degree requirement. A requirement shows only what
// counts for it, and asks for the term too. Loaded when first opened from views/plan.js.
import { h, icon, toast, mountIn } from '../lib/dom.js';
import { termLabel, seasonOf, meets, chance } from '../lib/format.js';
import * as P from '../lib/planops.js';
import { likelyTeacher, likelyWord } from '../lib/profhist.js';
import { resolve, RULES, PAPERS, ONE_OF } from '../lib/requirements.js';
import { clashesWith } from '../lib/schedule.js';
import { byTitle } from '../lib/filters.js';
import { missingPre } from '../lib/relations.js';
import { nameOf, progress, reqsView, courseList } from './reqs.js';

const btn = (cls, text, onClick, props) => h('button.btn' + cls, { type: 'button', onClick, ...props }, text);
const count = (n, one, many = one + 's') => `${n} ${n === 1 ? one : many}`;
const has = (k) => (x) => x.req.includes(k), paper = (u) => (x) => x.paper && x.gm !== 3 && x.kind !== 'outside' && x.hi >= u;
const isGraded = (x) => (x.gm === 1 || x.gm === 2) && x.kind !== 'outside';
// Does a course count for a requirement? The same facts that lib/requirements.js reads.
export const FITS = { crim: (x) => x.crim, torts: (x) => x.torts, pr: (x) => x.req.includes('pr') && x.hi >= RULES.pr, exp: has('exp'), ccc: has('ccc'), saw: paper(RULES.saw), sp: paper(RULES.sp), graded: isGraded, graded2: isGraded, classroom: (x) => x.kind === 'class', afterfirst: () => true };
// The course a requirement is about, by title, comes before others that also happen to count.
const ABOUT = { pr: /professional responsib|ethics|legal profession\b/i, crim: /^(criminal law|torts and)/i, torts: /^torts and/i, ccc: /cross-cultural|\brac(e|ism|ial)\b/i };
const PAPER = { saw: ['Supervised Analytic Writing', `${PAPERS.saw} Ask a professor to agree before you rely on it.`, 'Paper courses of 3 units or more, if the professor agrees to supervise'],
  sp: ['Substantial Paper', `${PAPERS.sp} It can be written for a course. Ask the instructor to agree before you rely on it.`, 'Paper courses'] };

// x: {term} from a term or from the list "If there's room" (term ROOM), or {need: requirement id}. ctx comes from views/plan.js.
export function openPick(x, { D, store, search, open, list, ROOM, whole, later, nextOpen, dropIn, change, openCustom, sayHits, say, schedName, move, mark }) {
  const need = x.need, placeName = (t) => (t === ROOM ? P.ROOM : termLabel(t)), view = () => reqsView(store.get(), D), itemOf = (v = view()) => [...v.rows, ...v.totals, ...v.settled].find((i) => i.id === need), item = need && itemOf();
  const fits = item?.fit ? (x) => x.torts || (item.fit === 'either' && x.crim) : FITS[need] ?? (() => true), asPaper = PAPER[need], open_ = [...(nextOpen ? [D.next] : []), ...later], soonEnough = item?.by ? open_.filter((t) => t <= item.by) : open_, when = soonEnough.length ? soonEnough : open_; // by: a course after that term would not count
  const firstDraft = () => { // the soonest term with room; a paper goes in the last term before its deadline
    const { pen } = view();
    const by = asPaper && pen && when.filter((t) => t < pen).at(-1); return by || when.find((t) => P.totalUnits(list(t), t, D) < P.LOW) || when[0];
  };
  let term = x.term ?? firstDraft(), shown = 30, hits = [], close;
  const terms = h('div.plan-when', { role: 'group', 'aria-label': 'Term' }), have = h('div'), counted = h('div.stack'), intro = h('div.stack'), head = h('p.muted.small'), ul = h('ul.plan-pick'), more = h('div'), total = h('strong', { role: 'status' });
  const q = h('input.input', { type: 'search', placeholder: 'Course or professor', 'aria-label': 'Search courses', autocomplete: 'off', autofocus: !need, onInput: () => { shown = 30; draw(); sayHits(q, hits.length); },
    onKeydown: (e) => { if (e.key !== 'Enter') return; e.preventDefault(); if (q.value.trim() && hits.length) { ul.querySelector('button:not([aria-disabled])')?.click(); q.value = ''; draw(); q.focus(); } } });
  const refresh = () => {
    const l = list(term), here = term === ROOM ? (l.length ? `${count(l.length, 'course')} on this list` : 'Nothing on this list yet') : `${termLabel(term)} has ${l.length ? P.rangeText(P.totalUnits(l, term, D), P.maxUnits(l, term, D)) : 'no courses yet'}`;
    if (need) { const i = itemOf() ?? item; mountIn(intro, h('p', i.help || (asPaper ? asPaper[1] : i.status === 'short' ? i.step ?? i.text : i.text), !i.help && i.sub && ` ${i.sub}.`), mark(need, i, () => { draw(); intro.querySelector('button')?.focus(); })); mountIn(counted, courseList(i, (c, to) => { move(c, to); draw(); ready(); (counted.querySelector('button') ?? close_())?.focus(); })); }
    say(total, need ? `${nameOf(item)}: ${progress(itemOf() ?? item).toLowerCase()}. ${here}.` : `${here}.`);
  };
  const close_ = () => counted.closest('dialog')?.querySelector('.dialog-head button');
  const add = (e) => store.update('plan', dropIn(term, e)), extra = asPaper ? { tag: need } : {};
  // One line of the list. entry: what to add; facts: the small print.
  function line({ title, facts, tag, entry, done }) {
    const li = h('li'), into = term === D.next ? schedName() : placeName(term);
    const paint = () => {
      const on = done();
      mountIn(li, h('div.grow', h('strong', title), ' ', tag && h('span.tag', tag), h('span.muted.small', facts)), btn(on ? '.plan-added' : '', on ? [icon('check'), 'Added'] : 'Add', () => {
        if (done()) return; const undo = add({ ...entry, ...extra }); paint(); refresh(); li.querySelector('.plan-added')?.focus();
        const gone = lost(entry); if (gone) li.after(gone);
        toast(`Added ${title} to ${into}.`, { label: 'Undo', onClick: () => { undo(); draw(); } });
      }, { 'aria-disabled': on ? 'true' : null, 'aria-label': `${on ? 'Added' : 'Add'} ${title}` }));
    };
    paint(); return li;
  }
  function lost(entry) { // a clinic has two halves, and is worth little with one
    const o = entry.g && P.partners(entry, term, D, list(term))[0]; if (!o) return null;
    return line({ title: o.title, tag: 'Goes with it', entry: term === D.next ? { g: o.g, crn: o.crn } : P.makeEntry(o.g, term, D), done: inTerm(o.g), facts: P.rangeText(o.u, o.u2 ?? o.u) });
  }
  const inTerm = (g) => () => list(term).some((e) => e.g === g);
  function course({ g, p, placed }) { // a later term: what past terms suggest
    if (term === ROOM) { const u = P.unitsOf({ g: g.id }, term, D), at = ['fall', 'spring'].filter((k) => (g.fc?.[k] ?? 0) >= 0.5); return line({ title: g.title, entry: { g: g.id }, done: inTerm(g.id), facts: [P.rangeText(u.lo, u.hi), at.length ? `likely in ${at.join(' and ')}` : 'not offered often'].join(', ') }); }
    const season = seasonOf(term), who = likelyTeacher(g, season, D), u = P.unitsOf({ g: g.id }, term, D), off = placed?.filter((t) => t !== term) ?? [];
    return line({ title: g.title, tag: off.length ? 'In ' + off.map(termLabel).join(', ') : !top.has(g.id) && P.whereIn(store.get(), D)(g.id)?.room && P.ROOM, entry: P.makeEntry(g.id, term, D), done: inTerm(g.id),
      facts: [P.rangeText(u.lo, u.hi), `${chance(p).toLowerCase()} in ${season}`, who && `${likelyWord(who).toLowerCase()} ${who.name}`].filter(Boolean).join(', ') });
  }
  function section(o) { // next semester: real classes, which go on the schedule
    const mine = list(term).map((e) => P.offeringOf(e, term, D)).filter((y) => y && y.g !== o.g), hit = clashesWith(o, mine)[0];
    return line({ title: o.title, entry: { g: o.g, crn: o.crn }, done: inTerm(o.g), facts: [`${o.prof.length > 3 ? `${o.prof[0]} and ${o.prof.length - 1} others` : o.prof.join(', ') || 'Professor not posted'}, ${P.rangeText(o.u, o.u2 ?? o.u)}, ${meets(o.m)}`, hit && h('span.plan-flag', `Overlaps ${hit.title}`)] });
  }
  function ready() { // papers: what the student already has may count, and a paper needs no course
    if (!asPaper) return; const jobs = view().rows, taken = (t, i) => ['pr', 'exp'].find((k) => jobs.find((r) => r.id === k)?.courses?.some((c) => c.on && c.term === t && c.i === i)); const mine = Object.entries(whole().plan).flatMap(([t, l]) => l.map((e, i) => ({ t, i, e, r: resolve(e, t, D) }))).filter(({ e, r }) => e.g && !e.tag && fits(r)).sort((a, b) => (a.t < b.t ? -1 : 1));
    mountIn(have, mine.length > 0 && [h('h3', 'Already in your plan'), h('ul.plan-pick.plan-have', mine.map(({ t, i, r }) => h('li', h('div.grow', h('strong', r.title), h('span.muted.small', `${termLabel(t)}, ${count(r.u, 'unit')}, has a paper${taken(t, i) ? `. It counts for ${ONE_OF[taken(t, i)]} now, and can meet only one` : ''}`)), btn('', 'Count it', () => {
      const undo = change(t, i, (e) => { e.tag = need; }); close(); toast(`${r.title} counts as your ${asPaper[0]}.`, { label: 'Undo', onClick: undo }); }, { 'aria-label': `Count ${r.title}` }))))]);
  }
  // While browsing. For a requirement: courses that are about it, then ordinary ones by how regular and large they are, then clinics
  // and the like (for ethics, everything experiential). What needs an earlier course comes last in its part.
  function sorted(l, soon) {
    const all = whole(), about = ABOUT[need], g = (v) => (soon ? D.group.get(v.g) : v.g), o = (v) => (soon ? v : v.g.off.at(-1));
    const rank = (v) => { const x = o(v), narrow = x.en === 'clinic' || P.NARROW.test(x.title) || x.req.includes('nodrop') || (need === 'pr' && x.req.includes('exp')); return [need ? (narrow ? 2 : about?.test(x.title) || (need === 'pr' && x.req.includes('nybar')) ? 0 : 1) : soon ? x.req.filter((r) => r !== 'nybar').length : 0, soon ? 0 : +(missingPre({ ...x, t: term }, all, D).length > 0), need && soon ? -P.standing(g(v), D) : 0]; };
    return l.map((v) => [rank(v), v]).sort(([a], [b]) => a[0] - b[0] || a[1] - b[1] || a[2] - b[2]).map(([, v]) => v);
  }
  let top = new Map(); // courses on the list that could go in this term, offered first while it has space
  function draw() {
    const text = q.value.trim(), soon = term === D.next;
    if (need && when.length > 1) mountIn(terms, when.map((t) => btn('', termLabel(t), () => { term = t; shown = 30; draw(); terms.children[when.indexOf(t)].focus(); }, { 'aria-pressed': String(t === term) })));
    if (soon) { const o = text ? search.offerings(term, text) ?? [] : byTitle(D.byTerm.get(term)); hits = o.filter((y) => D.group.has(y.g) && !y.req.includes('first') && fits(resolve({ g: y.g, crn: y.crn }, term, D))); }
    else hits = P.rankFor(term, whole(), D, (text && search.groups(text)) || undefined).filter(({ g }) => !need || fits(resolve({ g: g.id }, term, D)));
    if (term === ROOM) { const at = P.whereIn(store.get(), D); hits = hits.filter(({ g }) => { const w = at(g.id); return !w || w.room || w.taken; }); }
    if (!text) hits = sorted(hits, soon);
    const gid = (v) => (soon ? v.g : v.g.id), offer = !text && term !== ROOM && P.totalUnits(list(term), term, D) < P.HIGH ? P.roomOf(store.get(), D).filter((e) => e.g && hits.some((v) => gid(v) === e.g && (soon || v.p >= P.WEAK))).slice(0, 3) : [];
    top = new Map(offer.map((e, i) => [e.g, i])); const first = hits.filter((v) => top.has(gid(v))).sort((a, b) => top.get(gid(a)) - top.get(gid(b))); hits = [...first, ...hits.filter((v) => !top.has(gid(v)))];
    say(head, term === ROOM ? 'New courses go to the end of your list. When they run is our estimate from past terms.' : soon ? `${count(hits.length, 'class', 'classes')} in ${termLabel(term)}. Adding one puts it on ${schedName()}.` : `The ${termLabel(term)} list is not out yet. Chances and professors are our estimates from past terms.`);
    const own = asPaper && !text && line({ title: 'A paper without a course', facts: `Supervised research, ${count(RULES[need], 'unit')}`, entry: { g: null, custom: asPaper[0], kind: 'research', u: RULES[need] }, done: () => list(term).some((e) => !e.g && e.tag === need) });
    ul.replaceChildren(...(own ? [own, h('li.plan-sep', h('h3', asPaper[2]))] : []), ...hits.slice(0, shown).map(soon ? section : course));
    if (first.length) { const at = own ? 2 : 0; if (hits.length > first.length) ul.children[at + first.length].before(h('li.plan-sep', h('h3', 'Other courses'))); ul.children[at]?.before(h('li.plan-sep', h('h3', P.ROOM))); }
    if (!hits.length) ul.append(h('li.plan-none', text ? 'No course matches. Try fewer letters.' : `No course that counts is expected in ${termLabel(term)}. Try another term.`));
    mountIn(more, hits.length > shown && btn('', 'Show more', () => { const was = ul.children.length; shown += 60; draw(); (ul.children[was]?.querySelector('button') ?? close_())?.focus(); }), !need && btn('.link', 'Add something not listed', () => { close(); openCustom(term); }));
    q.hidden = need && !text && hits.length < 9; refresh();
  }
  draw(); ready();
  close = open(need ? nameOf(item) : 'Add to ' + placeName(term), h('div.stack', need && intro, need && counted, have, need && when.length > 1 && h('div.stack', h('h3', 'When will you take it?'), terms), q, head, ul, more,
    h('div.plan-pickfoot', total, h('span.grow'), btn('.primary', 'Done', () => close()))), { wide: true });
}
