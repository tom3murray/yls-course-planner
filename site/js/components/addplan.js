// The one way to put a course in the long-term plan, from the list and from its own page: a press adds it to "Want to take" (lib/planops.js),
// in the semester the catalog suggests. Its sheet shows both semesters side by side, and below them the years.
import { h, icon, toast, dialog, mountIn } from '../lib/dom.js';
import { get as read } from '../lib/store.js';
import { termLabel, chance, seasonOf } from '../lib/format.js';
import { regularity } from '../lib/regular.js';
import { likelyTeacher, likelyWord, recentTeachers } from '../lib/profhist.js';
import { loadSizes, sizesLoaded } from '../lib/sizes.js';
import { sizeRange, sizeWith, taughtByMany } from '../lib/usual.js';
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
  const undo = P.addToWant(g.id), at = P.whereInPlan(g.id); if (!at?.want) return;
  toast(`Added to ${at.season === 'either' ? 'Fall or spring' : P.SEASON[at.season]} in ${P.ROOM}.`, { label: 'Undo', onClick: undo, more: { label: 'Change', onClick: () => openPlan(g, ctx) } });
}

/** Fall and Spring side by side, each with who usually teaches the course then and how many enroll with them, and Either. pick(season). */
export function seasonChoice(g, D, on, pick) {
  const r = regularity(g, D), many = taughtByMany(g, D), and = (l) => (l.length > 2 ? `${l[0]} and others` : l.join(' and '));
  const size = (names, s) => sizeRange(g.off.filter((o) => seasonOf(o.t) === s && o.prof.some((n) => names.includes(n))), D).replace(/^([\d to]+)$/, '$1 enrolled') || sizeWith(g, names, D);
  const side = (s) => {
    const listed = seasonOf(D.next) === s ? P.sections(g.id, D.next, D) : [], ran = r[s];
    if (!ran.ran) return [h('span', `Has not been offered in ${s} since ${termLabel(D.terms.find((t) => seasonOf(t.code) === s)?.code ?? D.terms[0].code)}.`)];
    const often = h('span.muted', ran.ran === ran.of ? `Offered every ${s}` : `Offered ${ran.ran} of the last ${ran.of} ${s}s`), who = (word, names, text) => [h('span', word, h('b', text ?? and(names))), size(names, s) && h('span', size(names, s))];
    if (listed.length) { const names = [...new Set(listed.flatMap((o) => o.prof))]; return [...(!names.length ? [h('span', `Listed for ${termLabel(D.next)}`)] : names.length > 3 ? [h('span', `Listed for ${termLabel(D.next)} with several professors`)] : who(`${termLabel(D.next)}: `, names)), often]; }
    if (many) return [h('span', 'Several professors, each with their own class'), often];
    const l = likelyTeacher(g, s, D); if (l) return [...who(`${likelyWord(l)} `, l.names, l.name), often];
    const past = recentTeachers(g, s, D).slice(0, 2); return [...past.map((x) => h('span', h('b', x.name), size([x.name], s) && `, ${size([x.name], s)}`)), past.length > 1 && h('span', 'It is not clear who is next'), often];
  };
  const b = (s, kids) => h('button.btn.plan-season', { type: 'button', 'aria-pressed': String(on === s), 'data-k': s, onClick: () => pick(s) }, h('strong', P.SEASON[s]), ' ', kids);
  return h('div.plan-seasons', { role: 'group', 'aria-label': 'Semester' }, b('fall', side('fall')), b('spring', side('spring')), b('either'), h('p.muted.small', 'Who teaches next is our estimate from past terms, unless a term is named. Enrollment is from past classes.'));
}

let opening = false; // a double click must not open it twice
/** extra: { undos, low(redraw) }, what My plan adds to the sheet. */
export function openPlan(g, { D, store, extra }) {
  if (opening) return; opening = true;
  const S = () => store.get(), body = h('div.stack.plan-edit'), undos = extra?.undos ?? []; let close;
  const without = (s, keep) => { // takes it out of every term but one, and from the courses without a term
    const was = P.leaveRoom(s, g.id, D);
    for (const t of planned(g.id, { D, store: { get: () => s } }).terms) if (t !== keep) N.edit(s, t, D, (l) => { l.splice(0, l.length, ...l.filter((e) => e.g !== g.id)); });
    return was;
  };
  const done = (text, fn) => { const undo = store.update('plan', fn); undos.length = 0; close(); toast(text, { label: 'Undo', onClick: undo }); };
  const noted = (s) => { const { crn, live, ...own } = Object.entries(s.plan).flatMap(([k, l]) => (k >= D.next ? l : [])).find((e) => e.g === g.id) ?? {}; return own; }; // what the student noted about it moves along
  const put = (t, crn) => done(t === D.next ? `${g.title} added to ${NOUN.schedule(D)}.` : `${g.title} added to ${termLabel(t)}.`, (s) => {
    const own = noted(s), was = without(s); if (was) Object.assign(own, was); N.edit(s, t, D, (l) => { l.push({ ...own, ...P.makeEntry(g.id, t, D), ...(crn && { crn }) }); });
  });
  const want = (season) => { // its place in the group stays when nothing changes
    const at = planned(g.id, { D, store }); if (at.room && at.season === season) return;
    undos.push(at.room ? P.addToWant(g.id, season) : store.update('plan', (s) => { const own = { ...noted(s), g: g.id }; without(s); P.editRoom(s, D, (l) => P.putIn(l, own, season, 0)); })); draw();
  };
  const choice = (text, small, on, onClick) => h('button.btn', { type: 'button', 'aria-pressed': String(on), onClick }, h('span', text, small && h('span.small', small)));
  const dates = async () => { const m = await import('./dates.js'); close(); m.openDates({ D, store, onDone: () => openPlan(g, { D, store, extra }) }); };
  function draw() {
    const key = document.activeElement?.dataset?.k, s = S(), at = planned(g.id, { D, store }), season = at.room ? at.season : at.terms.length ? P.termSeason(at.terms[0]) : null;
    const open = store.termsOf().filter((t) => t >= D.next && !P.isAway(s, t) && !(t === s.profile.start && !P.isTransfer(s))), fits = (t) => !season || season === 'either' || seasonOf(t) === season || at.terms.includes(t);
    const secs = open.includes(D.next) && fits(D.next) ? P.sections(g.id, D.next, D) : [], fc = open.filter((t) => t > D.next && fits(t)), now = N.entriesOf(s, D.next, D).find((e) => e.g === g.id), some = secs.length <= 4 ? secs : [], any = secs.length + fc.length > 0;
    mountIn(body, seasonChoice(g, D, season, want), 
      h('div', h('h3', 'Pick the year'), !s.profile.start ? h('p.muted', 'This needs your class year. ', h('button.btn.link', { type: 'button', onClick: dates }, 'Choose your class')) : [
        !any && h('p', `No ${season && season !== 'either' ? season + ' ' : ''}term is left for it in your plan. `, h('button.btn.link', { type: 'button', onClick: dates }, 'Change my dates')),
        any && h('div.plan-when', choice('Decide later', '', at.room, () => { if (at.terms.length) want(season); close(); }),
          some.map((o) => choice(termLabel(D.next), o.prof.length ? `With ${o.prof.length > 2 ? `${o.prof[0]} and others` : o.prof.join(' and ')}` : `Section ${o.sec}`, now?.crn === o.crn, () => put(D.next, o.crn))),
          secs.length > some.length && choice(termLabel(D.next), `${secs.length} sections`, !!now, () => put(D.next)),
          fc.map((t) => choice(termLabel(t), `${chance(P.chanceIn(g.id, t, D))} (estimate)`, at.terms.includes(t), () => put(t))))]),
      extra?.low?.(draw),
      h('div.plan-edit-foot', (at.terms.length > 0 || at.room) && h('button.btn', { type: 'button', onClick: () => done(at.terms[0] === D.next ? `${g.title} removed from ${NOUN.schedule(D)}.` : `${g.title} removed.`, (x) => without(x)) }, at.terms[0] === D.next ? 'Remove from my schedule and plan' : 'Remove from plan'), h('span.grow'), h('button.btn.primary', { type: 'button', onClick: () => close() }, 'Done')));
    if (key) body.querySelector(`[data-k="${CSS.escape(key)}"]`)?.focus();
  }
  try { draw(); close = dialog(g.title, body, { wide: false }); } finally { opening = false; }
  const dlg = body.closest('dialog'); dlg.classList.add('plan-dlg'); (body.querySelector('[aria-pressed=true]') ?? body.querySelector('button')).focus();
  if (!sizesLoaded()) loadSizes().then((ok) => { if (ok && body.isConnected) draw(); });
  const off = store.subscribe((_, what) => { if (what === 'other tab') draw(); });
  dlg.addEventListener('close', () => { off(); if (!undos.length) return; const at = planned(g.id, { D, store }); toast(at.room ? `${g.title}: ${P.SEASON[at.season]} in ${P.ROOM}.` : `Saved your changes to ${g.title}.`, { label: 'Undo', onClick: () => { for (const u of undos.reverse()) u(); } }); });
}
