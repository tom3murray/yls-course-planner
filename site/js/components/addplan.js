// The one way to put a course in the long-term plan, from the list and from its own page: a press adds it to "Want to take" (lib/planops.js),
// in the semester the catalog suggests. Its sheet shows both semesters side by side, and below them the years.
import { h, icon, toast, dialog, mountIn } from '../lib/dom.js';
import { get as read } from '../lib/store.js';
import { termLabel, seasonOf, lastName, meets } from '../lib/format.js';
import { regularity, regularWords } from '../lib/regular.js';
import { likelyTeacher, likelyWord, recentTeachers } from '../lib/profhist.js';
import { loadSizes, sizesLoaded } from '../lib/sizes.js';
import { sizeRange, taughtByMany } from '../lib/usual.js';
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

/** Who teaches it in a fall or a spring, and how many enroll with them: null when it has not run then, else
 *  {kind: 'listed' | 'many' | 'likely' | 'unclear', word, people: [{names, text, size}]}. Professors with a class of their own are apart, a team is one.
 *  term: a year later than the catalog, for which next semester's listing says nothing. */
export function whoTeaches(g, s, D, term) {
  if (!regularity(g, D)[s].ran) return null;
  const and = (l) => (l.length > 2 ? `${l[0]} and others` : l.join(' and ')), off = g.off.filter((o) => seasonOf(o.t) === s);
  const size = (names) => { const team = (l) => l.filter((o) => names.every((n) => o.prof.includes(n))); return sizeRange(team(off), D) || sizeRange(team(g.off), D) || sizeRange(g.off.filter((o) => o.prof.some((n) => names.includes(n))), D); };
  const one = (names, text = and(names)) => ({ names, text, size: size(names).replace(/^([\d to]+)$/, '$1 enrolled') });
  const listed = !term && seasonOf(D.next) === s ? P.sections(g.id, D.next, D) : [];
  if (listed.length) { const teams = [...new Map(listed.filter((o) => o.prof.length).map((o) => [[...o.prof].sort().join(), o.prof])).values()]; return teams.length > 3 ? { kind: 'many', listed: true, people: [] } : { kind: 'listed', people: teams.map((l) => one(l)) }; }
  if (taughtByMany(g, D)) return { kind: 'many', people: [] };
  const l = likelyTeacher(g, s, D); if (l) return { kind: 'likely', word: likelyWord(l), people: [one(l.names, l.name)] };
  const here = new Set(off.flatMap((o) => o.prof)), all = recentTeachers(g, s, D), then = all.filter((x) => here.has(x.name)), people = (then.length ? then : all).slice(0, 2).map((x) => one([x.name])); return { kind: people.length > 1 ? 'unclear' : 'likely', word: 'Last with', people };
}
/** The same in a few words for a card, one text for each semester: ["Stephen Carter, 116 to 123"], or for Either ["Fall: Kahan, 16 to 34.", "Spring: Carter, 116 to 123"]. */
export function whoLine(g, season, D, term) {
  const say = (s, short) => {
    const w = whoTeaches(g, s, D, term); if (!w) return ''; if (w.kind === 'many') return 'Several professors'; short ||= w.people.length > 1;
    const each = w.people.map((x) => [short ? (x.names.length > 2 ? `${lastName(x.names[0])} and others` : x.names.map(lastName).join(' and ')) : x.text, x.size.replace(/ enrolled.*/, '')].filter(Boolean).join(', '));
    if (w.kind === 'unclear' && season === 'either') { const n = w.people.flatMap((x) => (x.size.match(/^\d+( to \d+)?(?= enrolled)/)?.[0] ?? '').match(/\d+/g) ?? []).map(Number), lo = Math.min(...n), hi = Math.max(...n); return w.people.map((x) => lastName(x.names[0])).join(' or ') + (n.length ? `, ${lo === hi ? lo : `${lo} to ${hi}`}` : ''); } // the sheet has who drew how many
    return w.kind === 'unclear' ? each.join(each.some((x) => x.includes(',')) ? ', or ' : ' or ') : each.join('; ');
  };
  if (season !== 'either') return [say(season) || (term ? '' : `Not offered in ${season} lately`)].filter(Boolean);
  const [f, s] = ['fall', 'spring'].map((k) => say(k, true)); if (f && f === s) return [say('fall')];
  return [f && `Fall: ${f}`, s && `Spring: ${s}`].filter(Boolean).map((x, i, l) => (i < l.length - 1 ? x + '.' : x));
}
/** The one question of the sheet: fall, spring or either, and a year when the student knows it. Each semester says who usually teaches the course then and how many enroll
 *  with them, which is what one chooses by, and its own terms stand under that. on: 'fall', 'spring', 'either' or a term. any(season): no year yet. terms: the terms still open.
 *  secs: the classes listed for next semester. put(term, crn). hope: {name, pick(name)}, to choose a professor by name where there are several. */
export function whenChoice(g, D, { on, terms, secs = [], crn, any, put, hope }) {
  const r = regularity(g, D), next = termLabel(D.next);
  const say = (s) => {
    const ran = r[s], w = whoTeaches(g, s, D);
    if (!w) return [h('span', `Has not been offered in ${s} since ${termLabel(D.terms.find((t) => seasonOf(t.code) === s)?.code ?? D.terms[0].code)}.`)];
    const often = h('span.muted', ran.ran === ran.of ? `Offered every ${s}` : `Offered ${ran.ran} of the last ${ran.of} ${s}s`), mine = (x) => x.names.length === 1 && hope?.name === x.names[0],
      row = (x) => h('span', hope && x.names.length === 1 ? h('button.btn.plan-name', { type: 'button', 'aria-pressed': String(mine(x)), 'data-k': `hope ${s} ${x.names[0]}`, onClick: () => hope.pick(mine(x) ? '' : x.names[0]) }, x.text) : h('b', x.text), x.size && `, ${x.size}`, mine(x) && h('span.muted', ' (hoping for)'));
    if (w.kind === 'many') return [h('span', w.listed ? `Listed for ${next} with several professors` : 'Several professors, each with their own class'), often];
    if (w.people.length === 1) { const [x] = w.people; return [h('span', w.kind === 'listed' ? `${next}: ` : `${w.word} `, h('b', x.text)), x.size && h('span', x.size), often]; }
    if (w.kind === 'listed') return [h('span', w.people.length ? `${next}, separate classes:` : `Listed for ${next}`), ...w.people.map(row), often];
    return [...w.people.map(row), h('span', 'It is not clear who is next'), often];
  };
  const one = (k, text, is, onClick, small) => h('button.btn', { type: 'button', 'aria-pressed': String(is), 'data-k': k, onClick }, h('span', text, small && h('span.small', small)), icon('check'));
  const names = (o) => (o.prof.length ? (o.prof.length > 2 ? `${lastName(o.prof[0])} and others` : o.prof.map(lastName).join(' and ')) : `Section ${o.sec}`);
  const listed = () => (!terms.includes(D.next) || !secs.length ? [] : secs.length > 1 && secs.length <= 4 ? secs.map((o) => one(D.next + o.crn, next, on === D.next && crn === o.crn, () => put(D.next, o.crn), names(o))) : [one(D.next, next, on === D.next, () => put(D.next, secs.length === 1 ? secs[0].crn : undefined), secs.length > 1 && `${secs.length} sections`)]);
  const side = (s) => h('div.plan-season', { role: 'group', 'aria-label': P.SEASON[s] }, h('strong', P.SEASON[s]), h('div.plan-who', say(s)), h('div.plan-terms', one(s, `Any ${s}`, on === s, () => any(s)), seasonOf(D.next) === s && listed(), terms.filter((t) => t > D.next && seasonOf(t) === s).map((t) => one(t, termLabel(t), on === t, () => put(t)))));
  return h('div.plan-seasons', side('fall'), side('spring'), one('either', 'Fall or spring, decide later', on === 'either', () => any('either')), h('p.muted.small', 'Who teaches next is our estimate from past terms, unless a term is named. Enrollment is from past classes.'));
}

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
  const done = (text, fn) => { const undo = store.update('plan', fn); undos.length = 0; close(); toast(text, { label: 'Undo', onClick: undo }); };
  const noted = (s) => { const { crn, live, ...own } = Object.entries(s.plan).flatMap(([k, l]) => (k >= D.next ? l : [])).find((e) => e.g === g.id) ?? {}; return own; }; // what the student noted about it moves along
  const put = (t, crn) => done(t === D.next ? `${g.title} added to ${NOUN.schedule(D)}.` : `${g.title} added to ${termLabel(t)}.`, (s) => {
    const own = noted(s), was = without(s); if (was) Object.assign(own, was); N.edit(s, t, D, (l) => { l.push({ ...own, ...P.makeEntry(g.id, t, D), ...(crn && { crn }) }); });
  });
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
      h('div', h('button.btn', { type: 'button', onClick: () => { moving = true; draw(); body.querySelector('.plan-terms button')?.focus(); } }, 'Move to another term')), foot);
    mountIn(body, whenChoice(g, D, { on: at.room ? at.season : at.terms[0], terms: s.profile.start ? open.filter((t) => !next || t !== D.next) : [], secs: P.sections(g.id, D.next, D), crn: now?.crn, any: want, put, hope: at.room && extra?.hope?.(draw) }),
      !s.profile.start && h('p.muted', 'To pick a year, ', h('button.btn.link', { type: 'button', onClick: dates }, 'choose your class'), '.'),
      s.profile.start && !open.some((t) => t > D.next || P.sections(g.id, t, D).length) && h('p', 'No term is left for it in your plan. ', h('button.btn.link', { type: 'button', onClick: dates }, 'Change my dates')),
      extra?.low?.(draw),
      foot);
    if (key) body.querySelector(`[data-k="${CSS.escape(key)}"]`)?.focus();
  }
  try { draw(); close = dialog(g.title, body, { wide: false }); } finally { opening = false; }
  const dlg = body.closest('dialog'); dlg.classList.add('plan-dlg'); (body.querySelector('[aria-pressed=true]:not(.plan-name)') ?? body.querySelector('button')).focus();
  if (!sizesLoaded()) loadSizes().then((ok) => { if (ok && body.isConnected) draw(); });
  const off = store.subscribe((_, what) => { if (what === 'other tab') draw(); });
  dlg.addEventListener('close', () => { off(); if (!undos.length) return; const at = planned(g.id, { D, store }); toast(at.room ? `${g.title}: ${P.SEASON[at.season]} in ${P.ROOM}.` : `Saved your changes to ${g.title}.`, { label: 'Undo', onClick: () => { for (const u of undos.reverse()) u(); } }); });
}
