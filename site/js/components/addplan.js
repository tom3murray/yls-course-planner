// The one way to put a course in the long-term plan, from the list and from its own page: a press adds it to "Want to take" (lib/planops.js),
// in the semester the catalog suggests. Its sheet shows the record and the choice of a semester together.
import { h, icon, toast, dialog, mountIn } from '../lib/dom.js';
import { get as read } from '../lib/store.js';
import { chance, termLabel, seasonOf, lastName, meets } from '../lib/format.js';
import { recordOf, regularWords, someYears } from '../lib/regular.js';
import { loadSizes, sizesLoaded } from '../lib/sizes.js';
import { teachers } from '../lib/profhist.js';
import { comparable, sizeRange, whoIn } from '../lib/usual.js';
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
/** "Offered 2 of the last 4 springs", where a plan depends on a semester that the course sometimes skips. '' for a term that is posted or past, and where a warning about the same thing stands beside it. */
export const skips = (g, s, D, term) => ((term && String(term) <= D.next) || ['unlikely', 'no'].includes(P.conflict(g.id, s, null, D)?.level) || P.rareIn(g.id, String(term ?? ''), D) ? '' : someYears(g, s, D));
/** The same in a few words for a card, one text for each thing to say: ["Probably Amar, 30 to 81, others 102"], ["Romano, 10 to 26; Sanga, 73"], ["10 to 91, depends on professor.", "Offered 2 of the last 4 springs"],
 *  or for Either ["Fall: Kahan or Shechtman, 16 to 42.", "Spring: Carter, 116 to 123"]. A name without a word is in the catalog, except for Either, which weighs two semesters and leaves out "Probably" to stay short. full: first names too, where there is room. */
export function whoLine(g, season, D, term, full) {
  const add = (...l) => l.filter(Boolean).join(', '), say = (s, brief) => {
    const w = whoTeaches(g, s, D, term); if (!w) return ''; if (w.kind === 'many') return add('Several professors', w.short);
    const last = (x) => (x.names.length > 2 ? `${lastName(x.names[0])} and others` : x.names.map(lastName).join(' and ')), l = w.people;
    if (l.length < 2) return add(!l.length ? 'Professor not known' : w.word && !(brief && w.word === 'Probably') ? `${brief ? w.word.toLowerCase() : w.word} ${full ? l[0].text : last(l[0])}` : brief ? last(l[0]) : l[0].text, w.short);
    const each = l.map((x) => add(last(x), x.short)); if (w.kind === 'listed') return each.join('; ');
    if (!w.varies) return add(l.map(last).join(' or '), w.short);
    return !brief && sizeRange(l.flatMap((x) => x.off), D) === sizeRange(comparable(g, s, D), D) ? each.join(', or ') : w.short; // two people who are not the whole story are in the record, and the range is the answer
  };
  const text = (l) => l.filter(Boolean).map((x, i, all) => (i < all.length - 1 ? x + '.' : x));
  if (season !== 'either') return text([say(season) || (term || recordOf(g, D).some((o) => seasonOf(o.t) === season) ? '' : `No ${season} class on record`), skips(g, season, D, term)]);
  const [f, s] = ['fall', 'spring'].map((k) => say(k, true)); if (f && f === s) return [say('fall')];
  return text([f && `Fall: ${f}`, s && `Spring: ${s}`]);
}
/** The sheet's two halves, always in sight together: the record (who taught the course in each fall and spring, how many enrolled), and the choice that hangs on it.
 *  on: 'fall', 'spring', 'either' or a term. any(season): no year yet. terms: the terms still open. secs: the classes listed for next semester. put(term, crn).
 *  hope: {name, pick(name)}, the professor hoped for. note: a line under the choices. What speaks against a semester stands once, over its column; its choices carry the sign. */
export function whenChoice(g, D, { on, terms, secs = [], crn, any, put, hope, note }) {
  const next = termLabel(D.next), against = { fall: P.conflict(g.id, 'fall', hope?.name, D), spring: P.conflict(g.id, 'spring', hope?.name, D) };
  const one = (k, text, is, onClick, small, c) => h('button.btn', { type: 'button', 'aria-pressed': String(is), 'data-k': k, class: c ? 'is-conflict' : '', onClick }, h('span', text, small && h('span.small', small)), c ? [icon('warn'), h('span.sr-only', c.short)] : icon('check'));
  const names = (o) => (o.prof.length ? (o.prof.length > 2 ? `${lastName(o.prof[0])} and others` : o.prof.map(lastName).join(' and ')) : `Section ${o.sec}`), not = P.conflict(g.id, D.next, hope?.name, D);
  const listed = () => (!secs.length ? [] : secs.length <= 4 ? secs.map((o) => one(secs.length > 1 ? D.next + o.crn : D.next, next, on === D.next && (secs.length < 2 || crn === o.crn), () => put(D.next, o.crn), names(o), secs.length < 2 && not)) : [one(D.next, next, on === D.next, () => put(D.next), `${secs.length} sections`, not)]);
  const years = new Map(); // one row for each school year ahead
  for (const t of [...terms].sort()) { const s = seasonOf(t), b = t === D.next ? listed() : s === 'fall' || s === 'spring' ? [one(t, termLabel(t), on === t, () => put(t), '', P.conflict(g.id, t, hope?.name, D))] : []; if (b.length) { const y = schoolYear(t), r = years.get(y) ?? {}; r[s] = b; years.set(y, r); } }
  const expect = (s) => { const c = against[s], who = whoLine(g, s, D, D.next + 1, true).join(' '); return h('td', c ? h('span.is-conflict', icon('warn'), c.short) : h('b', chance(g.fc?.[s] ?? 0)), who && c?.level !== 'unlikely' && h('span.hg-n', who)); };
  const choice = h('div.hg-choice', h('h3', 'When do you want to take it?'), h('table.hg.hg-pick', h('caption.sr-only', 'When do you want to take it?'), h('colgroup', h('col'), h('col'), h('col')),
    h('thead', h('tr', h('th', { scope: 'col' }, h('span.sr-only', 'School year')), h('th', { scope: 'col' }, 'Fall'), h('th', { scope: 'col' }, 'Spring'))),
    h('tbody', h('tr.hg-expect', h('th', { scope: 'row' }, 'Our estimate'), expect('fall'), expect('spring')),
      h('tr', h('th', { scope: 'row' }, 'Any year'), h('td', { colspan: 2 }, h('div.hg-any', one('fall', 'Any fall', on === 'fall', () => any('fall'), '', against.fall), one('spring', 'Any spring', on === 'spring', () => any('spring'), '', against.spring), one('either', 'Either', on === 'either', () => any('either'))))),
      [...years].map(([y, r]) => h('tr', h('th', { scope: 'row' }, yearText(y)), h('td', r.fall), h('td', r.spring))))), note, hope && hopeFor(g, D, hope));
  return h('div.hg-both', h('div.hg-past', historyGrid(g, D, { hope: hope?.name }), recordLink(g)), choice);
}
/** Whom the student hopes for, with the semesters each professor has taught it. */
function hopeFor(g, D, { name = '', pick }) {
  const l = teachers(g, D), n = (k, s) => k > 0 && (k > 1 ? `${k} ${s}s` : `1 ${s}`), said = (x) => [n(x.fall, 'fall'), n(x.spring, 'spring')].filter(Boolean).join(', ');
  return h('label.hg-hope', h('span', 'Professor'), h('select.input', { 'aria-label': 'Professor you hope for', 'data-k': 'hope', onChange: (e) => pick(e.target.value) }, h('option', { value: '' }, 'No preference'),
    name && !l.some((x) => x.name === name) && h('option', { value: name, selected: true }, name), l.map((x) => h('option', { value: x.name, selected: x.name === name }, `${x.name} (${said(x)})`))));
}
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
    mountIn(body, whenChoice(g, D, { on: at.room ? at.season : at.terms[0], terms: s.profile.start ? open.filter((t) => !next || t !== D.next) : [], secs: P.sections(g.id, D.next, D), crn: now?.crn, any: want, put, hope: at.room && extra?.hope?.(draw),
      note: !s.profile.start ? h('p.muted', 'To pick a year, ', h('button.btn.link', { type: 'button', onClick: dates }, 'choose your class'), '.')
        : !open.some((t) => t > D.next || P.sections(g.id, t, D).length) && h('p', 'No term is left for it in your plan. ', h('button.btn.link', { type: 'button', onClick: dates }, 'Change my dates')) }),
      extra?.low?.(draw),
      foot);
    if (key) body.querySelector(`[data-k="${CSS.escape(key)}"]`)?.focus({ preventScroll: true });
  }
  try { draw(); close = dialog(g.title, body, { wide: false }); } finally { opening = false; }
  const dlg = body.closest('dialog'); dlg.classList.add('plan-dlg'); (body.querySelector('.hg-pick [aria-pressed=true]') ?? body.querySelector('.hg-pick button, .plan-edit-foot button')).focus({ preventScroll: true });
  if (!sizesLoaded()) loadSizes().then((ok) => { if (ok && body.isConnected) draw(); });
  const off = store.subscribe((_, what) => { if (what === 'other tab') draw(); });
  dlg.addEventListener('close', () => { off(); if (!undos.length) return; const at = planned(g.id, { D, store }); toast(at.room ? `${g.title}: ${P.SEASON[at.season]} in ${P.ROOM}.` : `Saved your changes to ${g.title}.`, { label: 'Undo', onClick: () => { for (const u of undos.reverse()) u(); } }); });
}
