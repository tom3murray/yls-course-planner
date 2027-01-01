// The one way to put a course in the long-term plan, from the list and from its own page: a press adds it to "Want to take" (lib/planops.js),
// in the semester the catalog suggests. Its sheet shows both semesters side by side, and below them the years.
import { h, icon, toast, dialog, mountIn } from '../lib/dom.js';
import { get as read } from '../lib/store.js';
import { termLabel, seasonOf, lastName, meets } from '../lib/format.js';
import { recordOf, regularWords } from '../lib/regular.js';
import { loadSizes, sizesLoaded } from '../lib/sizes.js';
import { whoIn } from '../lib/usual.js';
import { historyGrid, schoolYear, yearText } from './history.js';
import * as P from '../lib/planops.js';
import * as N from '../lib/nextterm.js';

const NOUN = { schedule: (D) => `your ${termLabel(D.next)} schedule` }, IN = { fall: 'in fall', spring: 'in spring', either: 'in fall or spring' };
/** Where a course stands: {terms, room, season}. terms: next semester and after. room: on "Want to take", in the group `season`. */
export function planned(g, { D, store }) {
  const s = store.get(), terms = [...new Set([D.next, ...Object.keys(s.plan).filter((t) => t > D.next)])].filter((t) => N.entriesOf(s, t, D).some((e) => e.g === g)).sort();
  const at = terms.length ? null : store.get === read ? P.whereInPlan(g) : P.whereIn(s, D)(g); return { terms, room: !!at?.want, season: at?.season };
}
/** "In your plan for Fall 2027", or "Want to take in fall". '' when it is not in the plan. */
export function planWords(g, { D, store }) {
  const { terms, room, season } = planned(g, { D, store }), ahead = terms.filter((t) => t > D.next);
  return room ? `${P.ROOM} ${IN[season]}` : [terms[0] === D.next && `On ${NOUN.schedule(D)}`, ahead.length && `${terms[0] === D.next ? 'in' : 'In'} your plan for ${ahead.map(termLabel).join(' and ')}`].filter(Boolean).join(', ');
}
export const planButton = (g, ctx, cls = '', inPlan = 'In plan') => {
  const b = h('button.btn.plan-it' + cls, { type: 'button', onClick: () => (planWords(g.id, ctx) ? openPlan(g, ctx) : addNow(g, ctx)) });
  b.refresh = () => { const on = !!planWords(g.id, ctx); mountIn(b, on ? [inPlan === 'In plan' && icon('check'), inPlan] : 'Add to plan'); b.classList.toggle('is-on', on); on ? b.setAttribute('aria-haspopup', 'dialog') : b.removeAttribute('aria-haspopup'); b.setAttribute('aria-label', on ? `${inPlan}: ${g.title}, ${planWords(g.id, ctx)}` : `Add to plan: ${g.title}`); };
  b.refresh(); return b;
};
function addNow(g, ctx) {
  const { D } = ctx;
  const undo = P.addToWant(g.id), at = P.whereInPlan(g.id); if (!at?.want) return;
  toast(`Added to ${P.ROOM}, ${at.season === 'either' ? 'Fall or spring' : P.SEASON[at.season]}. ${regularWords(g, D)}.`, { label: 'Undo', onClick: undo, more: { label: 'Change', onClick: () => openPlan(g, ctx) } });
}

/** Who teaches it in a fall or a spring, and how many enroll with them: lib/usual.js whoIn(), which every page asks. term: a year later than the catalog. */
export const whoTeaches = (g, s, D, term) => whoIn(g, s, D, term);
/** The same in a few words for a card, one text for each semester: ["Stephen Carter, 116 to 123"], or for Either ["Fall: Kahan, 16 to 34.", "Spring: Carter, 116 to 123"]. */
export function whoLine(g, season, D, term) {
  const say = (s, brief) => {
    const w = whoTeaches(g, s, D, term); if (!w) return ''; const add = (...l) => l.filter(Boolean).join(', '); if (w.kind === 'many') return add('Several professors', w.short); brief ||= w.people.length > 1;
    const name = (x) => (brief ? (x.names.length > 2 ? `${lastName(x.names[0])} and others` : x.names.map(lastName).join(' and ')) : x.text), last = w.word === 'Last with' ? 'Last with ' : '';
    if (w.people.length < 2) return add(w.people.length ? last + name(w.people[0]) : 'Professor not known', w.short);
    if (w.kind === 'unclear' && season === 'either') return add(w.people.map(name).join(' or '), w.short); // the sheet has who drew how many
    const each = w.people.map((x) => add(name(x), x.short)); return w.kind === 'unclear' ? each.join(each.some((x) => x.includes(',')) ? ', or ' : ' or ') : each.join('; ');
  };
  if (season !== 'either') return [say(season) || (term || recordOf(g, D).some((o) => seasonOf(o.t) === season) ? '' : `No ${season} class on record`)].filter(Boolean);
  const [f, s] = ['fall', 'spring'].map((k) => say(k, true)); if (f && f === s) return [say('fall')];
  return [f && `Fall: ${f}`, s && `Spring: ${s}`].filter(Boolean).map((x, i, l) => (i < l.length - 1 ? x + '.' : x));
}
/** The one question of the sheet, and the record that answers it, in one table: who taught the course in each fall and spring and how many enrolled, and under each column its own choices.
 *  on: 'fall', 'spring', 'either' or a term. any(season): no year yet. terms: the terms still open. secs: the classes listed for next semester. put(term, crn).
 *  hope: {name, pick(name)}, to hope for a professor by pressing the name. */
export function whenChoice(g, D, { on, terms, secs = [], crn, any, put, hope }) {
  const next = termLabel(D.next);
  const one = (k, text, is, onClick, small, warn) => h('button.btn', { type: 'button', 'aria-pressed': String(is), 'data-k': k, onClick }, h('span', text, small && h('span.small', small), warn && h('span.small.is-conflict', warn)), icon('check'));
  const names = (o) => (o.prof.length ? (o.prof.length > 2 ? `${lastName(o.prof[0])} and others` : o.prof.map(lastName).join(' and ')) : `Section ${o.sec}`);
  const listed = () => (!secs.length ? [] : secs.length > 1 && secs.length <= 4 ? secs.map((o) => one(D.next + o.crn, next, on === D.next && crn === o.crn, () => put(D.next, o.crn), names(o))) : [one(D.next, next, on === D.next, () => put(D.next, secs.length === 1 ? secs[0].crn : undefined), secs.length > 1 && `${secs.length} sections`)]);
  const years = new Map(); // one row for each school year ahead
  for (const t of [...terms].sort()) { const s = seasonOf(t), b = t === D.next ? listed() : s === 'fall' || s === 'spring' ? [one(t, termLabel(t), on === t, () => put(t), '', P.conflict(g.id, t, hope?.name, D)?.short)] : []; if (b.length) { const y = schoolYear(t), r = years.get(y) ?? {}; r[s] = b; years.set(y, r); } }
  const after = h('tbody.hg-pick', h('tr', h('th.hg-ask', { scope: 'rowgroup', colspan: 3 }, 'When do you want to take it?')),
    h('tr', h('th', { scope: 'row' }, 'Any year'), ['fall', 'spring'].map((s) => h('td', one(s, `Any ${s}`, on === s, () => any(s), '', P.conflict(g.id, s, hope?.name, D)?.short)))),
    h('tr', h('td'), h('td', { colspan: 2 }, one('either', 'Fall or spring, decide later', on === 'either', () => any('either')))),
    [...years].map(([y, r]) => h('tr', h('th', { scope: 'row' }, yearText(y)), h('td', r.fall), h('td', r.spring))));
  return [hopeLine(hope), historyGrid(g, D, { hope, after }), recordLink(g)];
}
/** What to do with the names in the table, or whom the student hopes for. */
const hopeLine = (hope) => hope && h('p.muted.small', hope.name ? ['Hoping for ', h('b', hope.name), '. ', h('button.btn.link.hg-clear', { type: 'button', 'data-k': 'no hope', onClick: () => hope.pick('') }, 'No preference')] : 'Press a name to hope for that professor.');
/** The way to everything else about its past classes, unless that page is already below the sheet. */
export const recordLink = (g) => { const to = '#/course/' + encodeURIComponent(g.id); return location.hash.split('?')[0] !== to && h('p.small', h('a', { href: to }, 'Meeting times, exams and papers of every class')); };

let opening = false; // a double click must not open it twice
/** extra: { undos, low(redraw), hope(redraw) }, what My plan adds to the sheet. */
export function openPlan(g, { D, store, extra }) {
  if (opening) return; opening = true;
  const S = () => store.get(), body = h('div.stack.plan-edit'), undos = extra?.undos ?? []; let close, moving = false;
  const without = (s, keep) => { // takes it out of every term but one, and from the courses without a term
    const was = P.leaveRoom(s, g.id, D);
    for (const t of planned(g.id, { D, store: { get: () => s } }).terms) if (t !== keep) N.edit(s, t, D, (l) => { l.splice(0, l.length, ...l.filter((e) => e.g !== g.id)); });
    return was;
  };
  const done = (text, fn, c) => { const undo = store.update('plan', fn); undos.length = 0; close(); toast(c ? `${text} ${c.short}.` : text, { label: 'Undo', onClick: undo, ...(c?.better && { more: { label: `Move to ${termLabel(c.better)}`, onClick: () => { undo(); put(c.better); } } }) }); };
  const noted = (s) => { const { crn, live, ...own } = Object.entries(s.plan).flatMap(([k, l]) => (k >= D.next ? l : [])).find((e) => e.g === g.id) ?? {}; return own; }; // what the student noted about it moves along
  const put = (t, crn) => done(t === D.next ? `${g.title} added to ${NOUN.schedule(D)}.` : `${g.title} added to ${termLabel(t)}.`, (s) => {
    const own = noted(s), was = without(s); if (was) Object.assign(own, was); N.edit(s, t, D, (l) => { l.push({ ...own, ...P.makeEntry(g.id, t, D), ...(crn && { crn }) }); });
  }, P.conflict(g.id, t, (S().prefs.room?.find((e) => e.g === g.id) ?? noted(S())).prof, D, store.termsOf().filter((x) => x > D.next && !P.isAway(S(), x) && (x !== S().profile.start || P.isTransfer(S())))));
  const want = (season) => { // no year yet. Its place in the group stays when nothing changes
    const at = planned(g.id, { D, store }); if (at.room && at.season === season) return close();
    const undo = at.room ? P.addToWant(g.id, season) : store.update('plan', (s) => { const own = { ...noted(s), g: g.id }; without(s); P.editRoom(s, D, (l) => P.putIn(l, own, season, 0)); });
    undos.length = 0; close(); toast(`${g.title}: ${P.ROOM}, ${season === 'either' ? 'Fall or spring' : P.SEASON[season]}.`, { label: 'Undo', onClick: undo });
  };
  const dates = async () => { const m = await import('./dates.js'); close(); m.openDates({ D, store, onDone: () => openPlan(g, { D, store, extra }) }); };
  function draw() {
    const key = document.activeElement?.dataset?.k, s = S(), at = planned(g.id, { D, store });
    const open = store.termsOf().filter((t) => t >= D.next && !P.isAway(s, t) && !(t === s.profile.start && !P.isTransfer(s))), now = N.entriesOf(s, D.next, D).find((e) => e.g === g.id);
    const next = at.terms[0] === D.next, o = next && P.offeringOf(now, D.next, D), foot = h('div.plan-edit-foot', (at.terms.length > 0 || at.room) && h('button.btn', { type: 'button', onClick: () => done(next ? `${g.title} removed from ${NOUN.schedule(D)}.` : `${g.title} removed.`, (x) => without(x)) }, next ? `Remove from my schedule${at.terms.length > 1 ? ' and plan' : ''}` : 'Remove from plan'), h('span.grow'), h('button.btn.primary', { type: 'button', onClick: () => close() }, 'Done'));
    if (next && !moving) return mountIn(body, h('p', h('span.muted', `On ${NOUN.schedule(D)}`), h('br'), h('strong', o ? o.prof.join(', ') || 'Professor not posted' : 'No section chosen yet'), o?.m?.length > 0 && [h('br'), meets(o.m)]),
      historyGrid(g, D, { on: D.next, crn: o?.crn, mark: 'On your schedule' }), recordLink(g),
      h('div', h('button.btn', { type: 'button', onClick: () => { moving = true; draw(); body.querySelector('.hg-pick button')?.focus(); } }, 'Move to another term')), foot);
    mountIn(body, ...whenChoice(g, D, { on: at.room ? at.season : at.terms[0], terms: s.profile.start ? open.filter((t) => !next || t !== D.next) : [], secs: P.sections(g.id, D.next, D), crn: now?.crn, any: want, put, hope: at.room && extra?.hope?.(draw) }),
      !s.profile.start && h('p.muted', 'To pick a year, ', h('button.btn.link', { type: 'button', onClick: dates }, 'choose your class'), '.'),
      s.profile.start && !open.some((t) => t > D.next || P.sections(g.id, t, D).length) && h('p', 'No term is left for it in your plan. ', h('button.btn.link', { type: 'button', onClick: dates }, 'Change my dates')),
      extra?.low?.(draw),
      foot);
    if (key) body.querySelector(`[data-k="${CSS.escape(key)}"]`)?.focus();
  }
  try { draw(); close = dialog(g.title, body, { wide: false }); } finally { opening = false; }
  const dlg = body.closest('dialog'); dlg.classList.add('plan-dlg'); (body.querySelector('.hg-pick [aria-pressed=true]') ?? body.querySelector('.hg-pick button, .plan-edit-foot button')).focus({ preventScroll: true });
  if (!sizesLoaded()) loadSizes().then((ok) => { if (ok && body.isConnected) draw(); });
  const off = store.subscribe((_, what) => { if (what === 'other tab') draw(); });
  dlg.addEventListener('close', () => { off(); if (!undos.length) return; const at = planned(g.id, { D, store }); toast(at.room ? `${g.title}: ${P.SEASON[at.season]} in ${P.ROOM}.` : `Saved your changes to ${g.title}.`, { label: 'Undo', onClick: () => { for (const u of undos.reverse()) u(); } }); });
}
