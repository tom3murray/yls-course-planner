// The one way to put a course in the long-term plan, from the list and from its own page: a press adds it to "Want to take" (lib/planops.js),
// in the semester the catalog suggests. Its sheet shows the record and the choice of a semester together.
import { h, icon, toast, dialog, mountIn, ignoreSecond, announce } from '../lib/dom.js';
import { catalog, get as read, plansOf } from '../lib/store.js';
import { chance, nextTermCode, termLabel, seasonOf, lastName, meets } from '../lib/format.js';
import { recordOf, regularWords, someYears } from '../lib/regular.js';
import { nextCatch } from '../lib/catches.js';
import { clinicRule } from '../lib/requirements.js';
import { preNote, sameWords } from '../lib/relations.js';
import { bidsOf, wayShort } from '../lib/bids.js';
import { loadDesc } from '../lib/data.js';
import { lastWords, loadSizes, sizesLoaded } from '../lib/sizes.js';
import { teachers } from '../lib/profhist.js';
import { gradeChoice, gradeRecord, gradeWords } from '../lib/grading.js';
import { comparable, OTHERS, sizeBrief, sizeIn, sizeRange, whoIn, workFor } from '../lib/usual.js';
import { historyWith, schoolYear, yearText } from './history.js';
import * as P from '../lib/planops.js';
import * as N from '../lib/nextterm.js';

/** "Want to take" in a message, as the way there: My plan, with the course in sight. */
let wanted = null; export const wantLink = (gid) => h('a', { href: '#/plan', style: { color: 'inherit' }, onClick: () => { wanted = gid; } }, P.ROOM, plansOf().list.length > 1 && ` (${plansOf().list[plansOf().active].name})`);
export const cameFor = () => { const g = wanted; wanted = null; return g; };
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
  const b = h('button.btn.plan-it' + cls, { type: 'button', onClick: () => (planWords(g.id, ctx) ? openPlan(g, ctx) : addToPlan(g, ctx)) });
  b.refresh = () => { const on = !!planWords(g.id, ctx); mountIn(b, on ? [inPlan === 'In plan' && icon('check'), inPlan] : 'Add to plan'); b.classList.toggle('is-on', on); on ? b.setAttribute('aria-haspopup', 'dialog') : b.removeAttribute('aria-haspopup'); b.setAttribute('aria-label', on ? `${inPlan}: ${g.title}, ${planWords(g.id, ctx)}` : `Add to plan: ${g.title}`); };
  b.refresh(); return b;
};
/** "Add to plan" from a row or the course page. A course that runs about as often in fall as in spring asks which, in the message: one press, and no answer leaves it under Either. */
function addToPlan(g, ctx) {
  const { D } = ctx; ignoreSecond(); const undo = P.addToWant(g.id), at = P.whereInPlan(g.id); if (!at?.want) return;
  const text = [`${P.halfOf(g.id, D) ? `${P.fullName(g, D)}, seminar and fieldwork, added` : 'Added'} to `, wantLink(g.id)];
  if (at.season !== 'either') return toast([...text, ` for any ${at.season}. ${regularWords(g, D)}.`], { label: 'Undo', onClick: undo, more: { label: 'Choose a year', onClick: () => openPlan(g, ctx) } });
  const pick = (s) => h('button.btn', { type: 'button', 'aria-label': `Take ${P.fullName(g, D)} in ${s}`, onClick: () => { ignoreSecond(); const back = P.addToWant(g.id, s); toast([wantLink(g.id), ` for any ${s}.${whoThen(g, s, D)}`], { label: 'Undo', onClick: back, more: { label: 'Choose a year', onClick: () => openPlan(g, ctx) } }); } }, P.SEASON[s]);
  toast([...text, '. Which semester? ', h('span.cask', pick('fall'), pick('spring'))], { label: 'Undo', onClick: undo });
}
/** How to get into a class of next semester now, in a line (wayIn in lib/bids.js). Empty once the student has said that they are in. A class that one must ask for waits for its description. n: how many sentences. */
export function wayLine(o, { D, store }, n = 2, before = '') {
  const el = h('p.small.way', { hidden: true }), put = (html) => { const text = wayShort(o, { D, html, status: bidsOf(store.get(), o.t).status[o.crn] }, n); el.textContent = text && before + text; el.hidden = !text; };
  if (['open', 'limited'].includes(o.en)) put(); else loadDesc(o.t).then((m) => put(m[o.crn]), () => put()); return el;
}
/** Who teaches it in a fall or a spring, and how many enroll with them: lib/usual.js whoIn(), which every page asks. term: a year later than the catalog. */
export const whoTeaches = (g, s, D, term) => whoIn(g, s, D, term);
/** "Every other spring so far: 2025 and 2027", where a plan depends on a semester that the course sometimes skips. '' for a term that is posted or past, and where a warning about the same thing stands beside it. */
export const skips = (g, s, D, term) => ((term && String(term) <= D.next) || ['unlikely', 'no', 'year'].includes(P.conflict(g.id, s, null, D)?.level) || P.rareIn(g.id, String(term ?? ''), D) || (/0[13]$/.test(term) && P.conflict(g.id, String(term), null, D)?.level === 'off') ? '' : someYears(g, s, D));
/** The same in a few words for a card, one text for each thing to say: ["Probably Amar, 30 to 81, or 102 with Smith"], ["Romano, 10 to 26; Sanga, 73"], ["Janger, 18, or Brunstad, 53.", "Ran in spring 2025 and 2026"],
 *  or for Either ["Fall: Kahan or Shechtman, 16 to 42.", "Spring: Carter, 116 to 123"]. A name without a word is in the catalog, except for Either, which weighs two semesters and leaves out "Probably" to stay short. full: first names too, where there is room. */
export function whoLine(g, season, D, term, full) {
  const add = (...l) => l.filter(Boolean).join(', '), say = (s, brief) => {
    const w = whoTeaches(g, s, D, term); if (!w) return ''; if (w.kind === 'many') return add('Several professors', w.short);
    const last = (x) => (x.names.length > 2 ? `${lastName(x.names[0])} and others` : x.names.map(lastName).join(' and ')), l = w.people;
    if (l.length < 2) return add(!l.length ? 'Professor not known' : w.word && !(brief && w.word === 'Probably') ? `${brief ? w.word.toLowerCase() : w.word} ${full ? l[0].text : last(l[0])}` : brief ? last(l[0]) : l[0].text, w.short);
    const each = l.map((x) => add(last(x), x.short)); if (w.kind === 'listed') return each.join('; ');
    if (!w.each) return add(l.map(last).join(' or '), w.short);
    return brief ? add(l.map(last).join(' or '), sizeBrief(w.short)) : each.join(', or ') + (w.short.match(OTHERS)?.[0] ?? '');
  };
  // Without a term, next semester's own professors come first. Where a later year probably has others, the line names its term.
  const who = (w) => w?.people.flatMap((x) => x.names).sort().join(), name = (s) => { const w = !term && whoTeaches(g, s, D); return w?.kind === 'listed' && who(w) !== who(whoTeaches(g, s, D, D.next + 1)) ? termLabel(D.next) : ''; };
  const text = (l) => l.filter(Boolean).map((x, i, all) => (i < all.length - 1 ? x + '.' : x));
  if (season !== 'either') return text([(name(season) && `${name(season)}: `) + say(season) || (term || recordOf(g, D).some((o) => seasonOf(o.t) === season) ? '' : `No ${season} class on record`), skips(g, season, D, term)]);
  const [f, s] = ['fall', 'spring'].map((k) => say(k, true)); if (f && f === s) return [say('fall')];
  return text([f && `${name('fall') || 'Fall'}: ${f}`, s && `${name('spring') || 'Spring'}: ${s}`]);
}
/** "Probably Amar, 30 to 81, or 102 with Smith" -> "Probably Amar, 30 to 81 enrolled, or 102 with Smith": the first number on a line says what it counts. */
export const sayEnrolled = (t) => (/enroll/.test(t = t.replace(/ in (?:a )?(fall|spring) class(?:es)?(?= with)/g, ' enrolled in $1').replace(/ in (?:a )?(fall|spring) class(?:es)?/g, ' enrolled when taught in $1')) ? t : t.replace(/(^|, |: )(\d+(?: to \d+)?)(?=$|[,.;]| with )/, '$1$2 enrolled'));
/** What makes a term only possible, in the words of its card ("Every other spring so far: 2025 and 2027"). Empty where a warning says more, and for the second term of a yearlong course. */
export const mayNot = (g, term, D) => { const c = P.unsureIn(g.id, term, D); return c && !c.rare ? c.short : ''; };
/** Said after a course moved to a year or a semester: that it may not run then, or else who will probably teach it, and whom and what size the student gave up: " Jolls, 46 to 73 enrolled, instead of Parrillo, 82 to 109.".
 *  '' for next semester, which is in the catalog, for Either, and for another year of the same semester, where nothing changes. from: where it was. */
export const whoThen = (g, when, D, from) => {
  const may = /^\d/.test(when) && when > D.next && mayNot(g, when, D); if (g.yl) return may ? ` ${may}.` : ''; /* both semesters, wherever it starts */ const at = (x) => (/^\d/.test(x) ? seasonOf(x) : x), season = /^\d/.test(when) && when <= D.next ? '' : at(when), was = at(from ?? ''), line = (s) => (['fall', 'spring'].includes(s) ? (whoLine(g, s, D, D.next + 1)[0] ?? '').replace(/\.$/, '').replace(OTHERS, '') : '');
  if (was === season && /^\d/.test(from ?? '')) return ''; if (may) return ` ${may}.`;
  const bare = (x) => x.replace(/^(Probably|Usually|Last taught by|Maybe) /, '').replace(/^Several/, 'several'), t = line(season), l = was === season ? '' : bare(line(was)), old = /up to|depending/.test(l) ? `${sizeBrief(l)} in ${was}` : /^No |^Professor not|;/.test(l) ? '' : l; if (!t) return '';
  return ` ${sayEnrolled(t)}${old && old !== bare(t) ? `, instead of ${old}` : ''}.`;
};
/** The one line under a course in My plan and in a shared plan: who, and how many enroll. e: the entry. term: its term, or 'room' for "Want to take". Next semester: its class, with the number of the last time, as on the schedule.
 *  Later: the professor hoped for or expected, with the range of whoIn(). Then exam or paper (workFor in lib/usual.js); bare: without it, where it stands beside the line. only: next semester is the last one. first: wraps the first names, which a narrow card keeps for paper; without it names are whole. */
export function cardLine(e, term, D, opt = {}) {
  const line = whoCard(e, term, D, opt); if (!e.g || !line) return line; const where = term === 'room' ? { season: opt.only ? P.termSeason(D.next) : e.season, prof: e.prof } : { term, prof: e.prof, crn: e.crn };
  const grade = gradeRecord(e.g, D, where), work = workFor(D.group.get(e.g), D, where).text, more = [!opt.bare && (work === 'exam' && ['saw', 'sp'].includes(e.tag) ? 'exam and your paper' : work), { cf: 'credit/fail', some: 'maybe credit/fail' }[grade.v]].map((x) => (x === 'maybe credit/fail' && / with /.test(grade.short) ? gradeWords(e.g, D, where) : x)).filter(Boolean).map((x) => `, ${x}`).join(''); // credit/fail is worth a word, graded is the usual kind, and the window says on what it depends
  return !more ? line : Array.isArray(line) ? [[...line[0], more]] : line + more;
}
/** Is the course itself only possible in this coming term, or may it skip it? Then its professor is not called probable, in My plan and in the list: "If it runs, Torres". */
export const onlyIf = (g, term, D) => !g.yl && !!(P.unsureIn(g.id, term, D) || P.conflict(g.id, term, null, D)?.level === 'off');
function whoCard(e, term, D, { only, first } = {}) {
  const g = D.group.get(e.g), room = term === 'room', season = !room ? seasonOf(term) : only ? P.termSeason(D.next) : e.season, and = (l, full) => (l.length > 2 ? `${lastName(l[0])} and others` : l.map(full ? String : lastName).join(' and ')), line = (...l) => l.filter(Boolean).join(', ');
  if (!e.g) return P.supervised(e) && (room || term >= D.next) ? P.hopeText(e) || 'Supervisor not chosen' : ''; if (!g || (!room && term < D.next)) return '';
  if (term === D.next || (room && only)) { const o = P.offeringOf(e, D.next, D); if (o) return line(and(o.prof, !first), lastWords(o, D)); if (!room) return ''; }
  if (e.prof) { const k = e.prof.lastIndexOf(lastName(e.prof)), rest = sayEnrolled(line(e.prof.slice(k), sizeBrief(sizeIn(g, [e.prof], season, D).short))); return first ? [['Hoping for ', first(e.prof.slice(0, k)), rest]] : `Hoping for ${e.prof.slice(0, k)}${rest}`; }
  const people = (w) => (w.kind === 'many' ? 'Several professors' : !w.people.length ? 'Professor not known' : `${w.word ? w.word + ' ' : ''}${w.people.map((x) => and(x.names)).join(' or ')}`), size = (w) => sizeBrief(w.short), sized = (w) => (w.each ? w.people.map((x) => line(and(x.names), x.short)).join(', or ') : line(people(w), size(w))); // each name has its own
  const expected = (s) => {
    if (s !== 'either') {
      const w = whoIn(g, s, D, room ? null : term); if (!w) return ''; const later = room && w.kind === 'listed' && whoIn(g, s, D, D.next + 1), who = (x) => x.people.flatMap((y) => y.names).sort().join(); // next semester's professor may not be the one of a later year
      return (later && who(later) !== who(w) ? `${termLabel(D.next)}: ` : '') + sayEnrolled(sized(w));
    }
    const [f, sp] = ['fall', 'spring'].map((k) => whoIn(g, k, D)); if (!f || !sp) return f || sp ? expected(f ? 'fall' : 'spring') : '';
    const [a, b] = [f, sp].map((w, i) => (/ class/.test(w.short) ? sizeRange(comparable(g, ['fall', 'spring'][i], D), D).replace(/ enrolled.*/, '') : size(w))), who = people(f); if (who === people(sp) && f.people.length && !f.each) return sayEnrolled(line(who, a && b && a !== b ? `${a} enrolled in fall, ${b} in spring` : a || b));
    return a && b ? (a === b ? `${a} enrolled` : `${a} enrolled in fall, ${b} in spring`) : sayEnrolled(line(who, a || b));
  };
  // The course itself is only possible that year, so its professor is not called probable: "If it runs, Torres, 9 to 10 enrolled".
  const t = expected(season), may = !room && onlyIf(g, term, D);
  return !may || !t || /^(Last taught|Professor not|No )/.test(t) ? t : `If it runs, ${t.replace(/^(Probably|Usually) /, '').replace(/^Several/, 'several')}`;
}
/** c: what speaks against the place a course was just moved to. was: what spoke against the one it came from. Where nothing did, the way out is the way back, and Undo says so: "Back to Spring 2028". */
export const homeward = (c, was, name) => (c && !was ? { level: c.level, short: c.short, long: c.long, better: null, back: `Back to ${name}` } : c);
const SAYS = { Likely: 'Likely offered', Possible: 'Possibly offered', Unlikely: 'Unlikely to be offered' };
/** A removed course in words: a yearlong one leaves with both of its terms. state: before it was removed. from: the schedule's name, when it was on next semester's. "Removed X from my schedule, and its second term, Fall 2027, from your plan." */
export function removedText(name, gid, term, D, from, state = read()) {
  const x = P.staysOf(state, gid, D).find((y) => y.end && y.start >= D.next && [y.start, y.end].includes(term)); if (!x) return `Removed ${name}${from ? ` from ${from}` : ''}.`;
  return x.start === D.next ? `Removed ${name} from ${from || 'my schedule'}, and its second term, ${termLabel(x.end)}, from your plan.` : `Removed ${name}, both terms.`;
}
/** A clash of the semester and what speaks against next semester's class, as one. A class for those who began already says it for both. */
export const withNext = (c, n) => (!n ? c : !c || (c.level === 'year' && n.closed) ? n : { ...n, level: c.level, short: `${c.short}. ${n.short}`, long: `${c.long} ${n.long}`, better: c.better });
/** What speaks against a semester or a term, in the one wording of the sheet, before and after it is chosen: {short, better, bad}, or null. Where the course itself may not run, it says "Unlikely". */
export function doubt(g, when, prof, D, open, state = read(), crn) {
  const n = crn !== null && P.sections(g.id, D.next, D).length > 0 && (when === D.next || open?.includes(D.next)) && nextCatch(g.id, { D, state, crn }); if (n?.closed) open = open?.filter((t) => t !== D.next); // never offered as the better term
  if (when === D.next && n) return withNext(doubt(g, when, prof, D, open, state, null), n);
  const c = P.conflict(g.id, when, prof, D, open, state), low = (t) => 'Unlikely: ' + t[0].toLowerCase() + t.slice(1); if (c) return { level: c.level, short: c.level === 'unlikely' ? low(c.short) : c.short, get better() { return c.better; } };
  if (when === 'either') { const l = ['fall', 'spring'].map((s) => doubt(g, s, prof, D, open, state)); return l.every((x) => x && x.level !== 'prof') ? l.find((x) => x.level === 'rare') ?? l[0] : null; } // either is as unlikely as both
  const r = P.rareIn(g.id, /^\d/.test(when) ? when : when === 'fall' ? '209903' : '210001', D, state); return r ? { level: 'rare', short: low(r.short), better: null } : null; // a season without a year is judged like any later year
}
/** The sheet's one table: the choice of a semester on top, and under it, in the same two columns, who taught the course and how many enrolled.
 *  on: 'fall', 'spring', 'either' or a term. any(season): no year yet. terms: the terms still open. secs: the classes listed for next semester. put(term, crn).
 *  years: a row after them, for a student whose years we do not know. hope: {name, pick(name)}, the professor hoped for. now: the class chosen for next semester, in the place of hope. note: a line under the choices. */
export function whenChoice(g, D, { on, span = [], transfer, terms, secs = [], crn, any, put, years: later, hope, now, note }) {
  const now_ = read(), fresh = g.yl ? P.withoutIt(now_, g.id, D) : now_; // each choice is a start, so what the plan holds now does not count
  const no = (when, sec) => doubt(g, when, hope?.name, D, undefined, fresh, sec), one = (k, text, is, onClick, small, c = no(k)) => h('button.hg-opt', { type: 'button', 'aria-pressed': String(is), 'data-k': k, class: c ? 'is-conflict' : '', onClick }, h('i', { 'aria-hidden': 'true' }), h('span', text, small && h('span.small', small), c && (is || k.startsWith(D.next) ? h('span.small.hg-why', c.short) : h('span.sr-only', `. ${c.short}`))), c && icon('warn'));
  const names = (o) => (o.prof.length > 2 ? `With ${lastName(o.prof[0])} and others` : o.prof.length ? `With ${o.prof.map(lastName).join(' and ')}` : `Section ${o.sec}`), whose = (o) => names(o) + (o.prof.length && secs.some((x) => x !== o && names(x) === names(o)) ? `, section ${o.sec}` : ''), graded = (o) => [whose(o), gradeChoice(g.id, D, { term: D.next, crn: o.crn })].filter(Boolean).join(', '), next = termLabel(D.next);
  const listed = () => (!secs.length ? null : secs.length <= 4 ? secs.map((o) => one(secs.length > 1 ? D.next + o.crn : D.next, next, on === D.next && (secs.length < 2 || crn === o.crn), () => put(D.next, o.crn), graded(o), no(D.next, o.crn))) : one(D.next, next, on === D.next, () => put(D.next), `${secs.length} sections`));
  const cls = (y) => P.yearsOf(span, transfer).find((x) => schoolYear(x.terms[0]) === y)?.label, years = new Map(); // one row for each school year ahead
  for (const t of [...terms].sort()) { const s = seasonOf(t), b = t === D.next ? listed() : one(t, termLabel(t), on === t, () => put(t), P.spanLabel(g.id, t, D) !== termLabel(t) && `and ${termLabel(nextTermCode(t))}`); if (b) { const y = schoolYear(t), r = years.get(y) ?? {}; r[s] = b; years.set(y, r); } }
  const expect = (s) => { const c = no(s), who = (whoLine(g, s, D, D.next + 1, true)[0] ?? '').replace(/\.$/, '').replace(OTHERS, ''), some = !c && (g.fc?.[s] ?? 0) < 0.5 && skips(g, s, D, D.next + 1); return h('td', c?.level !== 'prof' && !c ? [h('b', SAYS[chance(g.fc?.[s] ?? 0)]), some && h('span.hg-n', some)] : h('span.is-conflict', icon('warn'), c.short), who && who !== some && c?.level !== 'unlikely' && h('span.hg-n', sayEnrolled([who, workFor(g, D, { season: s, prof: hope?.name }).text, gradeChoice(g.id, D, { season: s, prof: hope?.name })].filter(Boolean).join(', ')))); };
  const row = (th, ...td) => h('tr', h('th', { scope: 'row' }, th), td), wide = (...x) => h('td', { colspan: 2 }, x), season = (k, text) => one(k, text, on === k, () => any(k));
  return h('div.hg-both', historyWith(g, D, { hope: hope?.name, parts: [['What to expect', h('tr.hg-expect', h('th', { scope: 'row' }, 'Our estimate'), expect('fall'), expect('spring'))], ['When do you want to take it?', h('tr', h('th', { scope: 'rowgroup', rowspan: 2 }, 'Any year'), h('td', season('fall', 'Any fall')), h('td', season('spring', 'Any spring'))), h('tr', wide(season('either', 'Either'))),
    [...years].map(([y, r]) => row([h('span.hg-y', yearText(y)), cls(y) && h('span.hg-yr', cls(y))], h('td', r.fall), h('td', r.spring))), later, g.off.at(-1)?.yl && h('tr', h('td', { colspan: 3 }, h('p.small', 'Yearlong: you enroll for two terms in a row.'))), note && h('tr', h('td', { colspan: 3 }, note))], (hope || now) && [hope ? 'Which professor do you hope for?' : 'Your class', h('tr.hg-hope', h('td', { colspan: 3 }, hope ? hopeFor(g, D, hope) : now))]] }), recordLink(g));
}
/** Whom the student hopes for, with the semesters each professor has taught it. */
function hopeFor(g, D, { name = '', pick }) {
  const l = teachers(g, D), n = (k, s) => k > 0 && (k > 1 ? `${k} ${s}s` : `1 ${s}`), mixed = gradeRecord(g.id, D).v === 'some', said = (x) => [n(x.fall, 'fall'), n(x.spring, 'spring'), mixed && gradeWords(g.id, D, { season: 'either', prof: x.name })].filter(Boolean).join(', ');
  return h('select.input', { 'aria-label': 'Professor you hope for', 'data-k': 'hope', onChange: (e) => pick(e.target.value) }, h('option', { value: '' }, 'No preference'),
    name && !l.some((x) => x.name === name) && h('option', { value: name, selected: true }, name), l.map((x) => h('option', { value: x.name, selected: x.name === name }, `${x.name} (${said(x)})`)));
}
/** The way to its description and everything else about its classes, unless that page is already below the sheet. */
export const recordLink = (g) => { const to = '#/course/' + encodeURIComponent(g.id); return location.hash.split('?')[0] !== to && h('p.small', h('a', { href: to }, 'Description and past times')); };

/** The class chosen for next semester, in the sheet: who teaches it, when it meets, and how to get in now. */
export const classNow = (o, more) => h('div.hg-now', h('strong', o ? o.prof.join(', ') || 'Professor not posted' : 'No section chosen yet'), o?.m?.length > 0 && h('span.small', meets(o.m)), more, o && wayLine(o, { D: catalog(), store: { get: read } }));
export const sheetFoot = (remove, undos, close) => h('div.plan-edit-foot', remove, h('span.grow.plan-saved', undos.length > 0 && [icon('check'), 'Saved']), h('button.btn.primary', { type: 'button', onClick: close }, 'Done'));
let opening = false; // a double click must not open it twice
/** Where a course will stand, with both terms of a yearlong one: "Spring 2027, on my schedule, and Fall 2027". x: one of P.staysOf(), or {start} alone. */
export const spanWords = ({ start, end }, D, sched) => (start === D.next ? `${termLabel(start)}, on ${sched}${end ? `, and ${termLabel(end)}` : ''}` : [start, end].filter(Boolean).map(termLabel).join(' and '));
/** Where the course stands now and what speaks against it, for the message after the sheet has closed: {text, c}. */
export function standing(g, { D, store }, open) {
  const s = store.get(), at = planned(g.id, { D, store }), t = at.terms[0], prof = (at.room ? s.prefs.room : s.plan[t])?.find((e) => e.g === g.id)?.prof, c = (at.room || t) ? doubt(g, at.room ? at.season : t, prof, D, open) : null;
  const where = at.room ? `${P.ROOM}, ${P.anyOf(at.season)}` : t ? spanWords(P.staysOf(s, g.id, D).find((x) => x.start === t) ?? { start: t }, D, 'your schedule') : 'not in your plan';
  return { text: `${P.fullName(g, D)}: ${where}.${c ? ` ${c.short}.` : ''}`, c };
}
/** Said once, when the sheet has closed after a change. Undo takes back all that was done in it, and also the move to the better semester offered here. go(better) makes that move and adds its undo to undos. */
export function saidAfter(g, ctx, open, undos, go) {
  const { text, c } = standing(g, ctx, open());
  toast(`${text} ${ctx.also?.(c) ?? ''}`.trim(), { label: 'Undo', undos: [...undos], undone: () => standing(g, ctx, open()).text, onClick: () => { for (const u of undos.splice(0).reverse()) u(); }, ...(c?.better && { more: { label: `Move to ${P.SEASON[c.better] ?? termLabel(c.better)}`, onClick: () => { go(c.better); saidAfter(g, ctx, open, undos, go); } } }) });
}
/** extra: { undos, low(redraw), closed() }, what My plan adds to the sheet. */
export function openPlan(g, { D, store, extra }) {
  let reqs = null, had = null; if (store.get().profile.start) import('./reqs.js').then((m) => { if (!undos.length) { reqs = m; had = m.reqsView(store.get(), D).items; } }).catch(() => {}); // what the change breaks is said on every page
  const spot = () => { const a = planned(g.id, { D, store }); return a.room ? a.season : a.terms[0]; }, began = spot(), ctx = { D, store, also: (c) => (had && reqs.reopened(had, reqs.reqsView(store.get(), D).items)) || (!c && began && spot() && !hoped() ? whoThen(g, spot(), D, began) : '') };
  if (opening) return; opening = true;
  const title = P.fullName(g, D); // a clinic goes with its fieldwork
  const S = () => store.get(), body = h('div.stack.plan-edit'), undos = extra?.undos ?? []; let close;
  const without = (s, keep) => { // takes it out of every term but one, and from the courses without a term
    const was = P.leaveRoom(s, g.id, D);
    for (const t of planned(g.id, { D, store: { get: () => s } }).terms) if (t !== keep) N.edit(s, t, D, (l) => { l.splice(0, l.length, ...l.filter((e) => e.g !== g.id)); });
    return was;
  };
  // Every term it can go to: the one being listed when this course is in it, and each later one until graduation. Without a class year we know only the first.
  const openTerms = (s = S()) => (s.profile.start ? store.termsOf() : [D.next]).filter((t) => (t > D.next || (t === D.next && P.sections(g.id, t, D).length)) && P.isHere(s, t) && (t !== s.profile.start || P.isTransfer(s)));
    const noted = (s) => { const { crn, live, from, ...own } = Object.entries(s.plan).flatMap(([k, l]) => (k >= D.next ? l : [])).find((e) => e.g === g.id) ?? {}; return own; }; // what the student noted about it moves along
  // A choice applies at once and the sheet stays open, so that it can be compared with the next one. What was done is said when it closes, with an Undo for all of it.
  const done = (undo) => { undos.push(undo); draw(); announce(`Saved. ${standing(g, ctx, openTerms()).text}`); };
  const put = (t, crn) => {
    const at = planned(g.id, { D, store }).terms; if (at.length === 1 && at[0] === t && (!crn || N.entriesOf(S(), t, D).some((e) => e.g === g.id && e.crn === crn))) return; // it is there already
    done(store.update('plan', P.together(D, (s) => {
      const own = noted(s), was = without(s); if (was) Object.assign(own, was); N.edit(s, t, D, (l) => { l.push({ ...own, ...P.makeEntry(g.id, t, D), ...(crn && { crn }), start: 1 }); });
    }, N.edit)));
  };
  const want = (season) => { // no year yet. Its place in the group stays when nothing changes
    const at = planned(g.id, { D, store }); if (at.room && at.season === season) return;
    done(at.room ? P.addToWant(g.id, season) : store.update('plan', P.together(D, (s) => { const own = { ...noted(s), g: g.id }; without(s); P.editRoom(s, D, (l) => P.putIn(l, own, season, 0)); }, N.edit)));
  };
  const dates = async () => (await import('./dates.js')).openDates({ D, store, onDone: answered });
  const answered = () => { draw(); (body.querySelector(`.hg-pick [data-k="${openTerms().find((t) => t > D.next)}"]`) ?? body.querySelector('.hg-pick button'))?.focus({ preventScroll: true }); };
  let span = null; // the answer just given, which can be changed right here
  // Asked once, where the years would stand, and the answer puts them there.
  const askYear = () => {
    const pick = async (i) => { const m = await import('./dates.js'), x = m.classCards(D)[i], undo = m.saveDates({ D, store }, { start: x.start, grad: x.grad }); ignoreSecond(); span = { text: `Your plan: ${termLabel(x.start)} to ${termLabel(x.grad)}. `, undo }; answered(); announce(span.text); }; // said in the sheet, because a message would cover what comes next
    const b = (text, onClick, label) => h('button.btn', { type: 'button', 'data-k': text, 'aria-label': label, onClick }, text);
    return h('tr', h('th', { scope: 'row' }, 'Your year now'), h('td', { colspan: 2 }, h('p.hg-ask', 'What year of law school are you in now?'), h('div.hg-any', { role: 'group', 'aria-label': 'What year of law school are you in now?' }, P.classChoices(D.next).map((x, i) => b(x.label, () => pick(i))), b('Other', dates, 'Other: transfer, joint degree or not started yet'))));
  };
  const hoped = () => noted(S()).prof ?? S().prefs.room?.find((e) => e.g === g.id)?.prof;
  // The professor hoped for, wherever the sheet is opened.
  const hopeIn = (at) => teachers(g, D).length > 0 && ({ name: hoped(), pick: (v) => {
    const set = (l) => { const e = l.find((x) => x.g === g.id); if (e) v ? (e.prof = v) : delete e.prof; }; undos.push(store.update('plan', (x) => (at.room ? P.editRoom(x, D, set) : N.edit(x, at.terms[0], D, set)))); draw(); } });
  function draw() {
    const key = document.activeElement?.dataset?.k, s = S(), at = planned(g.id, { D, store });
    const open = openTerms(s), now = N.entriesOf(s, D.next, D).find((e) => e.g === g.id);
    const next = at.terms[0] === D.next, o = next && P.offeringOf(now, D.next, D), remove = () => { const text = removedText(title, g.id, at.terms[0], D, next && NOUN.schedule(D), s), undo = store.update('plan', P.together(D, (x) => { without(x); }, N.edit)); undos.length = 0; close(); toast(text, { label: 'Undo', onClick: undo }); };
    const rule = clinicRule([g.id, P.halfOf(g.id, D)?.id].filter(Boolean), at.terms[0], s, D);
    const first = !open.includes(D.next) && !extra?.low && !g.base && preNote({ g: g.id, t: at.terms[0] ?? '999903' }, s, D); // My plan says it in the list under the choice, and a course that runs next semester in that choice
    mountIn(body, rule && h('p.small', `${rule}.`), first && h('p.small', `${first}.`), !extra?.low && sameWords(g.id, s, D) && h('p.small', icon('warn'), ` ${sameWords(g.id, s, D)}.`), whenChoice(g, D, { span: store.termsOf(), transfer: P.isTransfer(s), on: at.room ? at.season : at.terms[0], terms: open, years: !s.profile.start && askYear(), secs: P.sections(g.id, D.next, D), crn: now?.crn ?? o?.crn, any: want, put, now: next && classNow(o), hope: (at.room || at.terms[0] > D.next) && hopeIn(at),
      note: span && s.profile.start ? h('p.small', span.text, h('button.btn.link', { type: 'button', onClick: () => { const { undo } = span; span = null; undo(); draw(); body.querySelector('.hg-ask+div button')?.focus({ preventScroll: true }); } }, 'Change')) : s.profile.start && !open.length && h('p', 'No term is left for it in your plan. ', h('button.btn.link', { type: 'button', onClick: dates }, 'Change my dates')) }),
      extra?.low?.(draw),
      sheetFoot((at.terms.length > 0 || at.room) && h('button.btn', { type: 'button', onClick: remove }, next ? `Remove from my schedule${at.terms.length > 1 ? ' and plan' : ''}` : 'Remove from plan'), undos, () => close()));
    if (key) body.querySelector(`[data-k="${CSS.escape(key)}"]`)?.focus({ preventScroll: true });
  }
  try { draw(); close = dialog(title, body, { wide: false }); } finally { opening = false; }
  const dlg = body.closest('dialog'); dlg.classList.add('plan-dlg'); (body.querySelector('.hg-pick [aria-pressed=true]') ?? body.querySelector('.hg-pick button, .plan-edit-foot button')).focus({ preventScroll: true });
  if (!sizesLoaded()) loadSizes().then((ok) => { if (ok && body.isConnected) draw(); });
  const off = store.subscribe((_, what) => { if (/^(other tab|undo)/.test(what)) draw(); });
  dlg.addEventListener('close', () => { off(); extra?.closed?.(); if (undos.length) saidAfter(g, ctx, openTerms, undos, (to) => (/^\d/.test(to) ? put(to) : want(to))); });
}
