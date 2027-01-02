// Every message of My plan and the degree requirements, read as a student would read them, on about ten days in each of the next four years.
// The catalog of a later year is this one again, a year on. Nobody writes the calendar, the bidding days or the rules of the later years down, so the site must do with the usual ones, as it will if nobody looks after it.
// What is asked of each page: nothing is offered in a term that is over, every number of a rule is the one in the rules file, no sentence has a hole in it, and no two messages say the opposite.
import { draw } from '../future/lib/page.mjs';
import test from 'node:test'; import assert from 'node:assert/strict'; import { readFileSync } from 'node:fs';
import { setClock, seasonOf, termLabel, nextTermCode } from '../../site/js/lib/format.js';
import { indexCore } from '../../site/js/lib/data.js'; import * as store from '../../site/js/lib/store.js'; import { useSizes } from '../../site/js/lib/sizes.js';
import { termOver, useDates } from '../../site/js/lib/dates.js'; import { addOver } from '../../site/js/lib/bids.js'; import { prefill } from '../../site/js/lib/planops.js';
import { audit, dueNow } from '../../site/js/lib/requirements.js'; import { reqsView } from '../../site/js/components/reqs.js'; import { openNeeds, seatNeeds } from '../../site/js/lib/needs.js';
import { RULES } from '../../site/js/lib/degree.js';
import { mount } from '../../site/js/views/plan.js';

const J = (f) => JSON.parse(readFileSync(new URL(`../fixtures/${f}`, import.meta.url), 'utf8')), core = J('core.json'), SIZES = J('enrollment.json').terms;
const FROM = +core.next.slice(0, 4), YEARS = [FROM, FROM + 1, FROM + 2, FROM + 3];
// [day, is the list of the coming fall out?, is that of the next spring out?]: before and after add/drop, exams, the gap in which the planned term is over and no new one is there, the lists, bidding, and the same again in the fall
const DAYS = ['01-08', '02-10', '04-28', '05-28', '06-20', '07-20', '08-28', '10-01', '10-24', '12-12', '12-28'], planned = (y, d) => (d < '06-15' ? `${y}01` : d < '10-15' ? `${y}03` : `${y + 1}01`);

/** The catalog on the day on which `next` is the newest term in it. */
const catalogs = new Map();
function catalog(next, degree) {
  const id = next + JSON.stringify(degree.numbers); if (catalogs.has(id)) return catalogs.get(id); const terms = core.terms.map((t) => ({ ...t })), offerings = core.offerings.map((o) => ({ ...o }));
  for (let t = nextTermCode(core.next); t <= next; t = nextTermCode(t)) { const from = core.terms.findLast((x) => x.code.endsWith(t.slice(4))).code; terms.push({ code: t, label: termLabel(t), season: seasonOf(t), year: +t.slice(0, 4) }); for (const o of core.offerings) if (o.t === from) { const { id: _, ex, ...rest } = o; offerings.push({ ...rest, t, ...(ex && { ex: { k: ex.k, d: ex.d } }) }); } }
  const D = indexCore({ ...core, degree, next, terms, offerings, groups: core.groups.map(({ off, record, offered, ...g }) => g), profs: core.profs.map(({ off, offered, ...p }) => p) }); catalogs.set(id, D); return D;
}

// The students. units: how many they take in a term. ahead: they also plan two courses for each later term.
const STUDENTS = [
  { name: 'one who graduated', start: '202303', grad: '202601', units: 14 }, { name: 'a 3L', start: '202403', grad: '202701', units: 14, ahead: true }, { name: 'a 3L who took too little', start: '202403', grad: '202701', units: 10 },
  { name: 'a 2L', start: '202503', grad: '202801', units: 14, ahead: true }, { name: 'a 2L who took too little', start: '202503', grad: '202801', units: 9 }, { name: 'a 2L who enters nothing', start: '202503', grad: '202801', units: 0 },
  { name: 'a 1L', start: '202603', grad: '202901', units: 15, ahead: true }, { name: 'a student who leaves a year out', start: '202503', grad: '202901', units: 14, away: ['202703', '202801'] }, { name: 'one who comes next year', start: '202703', grad: '203001', units: 13 }, { name: 'one who never said the year', units: 13 },
];
const canTake = (o, had) => !o.hid && !o.yl && !o.req.includes('first') && o.en === 'open' && o.m?.length && !had.has(o.g);
function visit(s, who, D, seed) { // what the student does on the site that day: choose the classes of the planned term, and some later ones
  const t = D.next, had = new Set(Object.values(s.plan).flat().map((e) => e.g)), here = !who.start || (t > who.start && t <= who.grad && !who.away?.includes(t)); if (!who.units || !here) return;
  if (!addOver(t) && !(s.sched[t]?.list[0].picks.length)) { const l = []; let u = 0, k = seed % 7; for (const o of D.byTerm.get(t)) if (canTake(o, had) && o.u + u <= who.units && k++ % 7 === 0) { l.push(o.crn); had.add(o.g); u += o.u; } s.sched[t] = { active: 0, list: [{ name: 'A', picks: l }] }; }
  if (who.ahead) for (let x = nextTermCode(t), k = seed; x <= who.grad; x = nextTermCode(x)) if (!s.plan[x]?.length) s.plan[x] = D.groups.filter((g) => !had.has(g.id) && !g.yl).filter(() => k++ % 97 === 0).slice(0, 2).map((g) => (had.add(g.id), { g: g.id }));
}
function begin(who) { // the terms that were over before the walk begins
  const s = store.blank(), D = catalog(core.next, core.degree); if (!who.start) return s; Object.assign(s.profile, { start: who.start, grad: who.grad, ...(who.away && { away: who.away }) }); if (who.start < core.next) s.plan[who.start] = prefill(D, who.start, {});
  const had = new Set(); if (who.units) for (let t = nextTermCode(who.start), n = 0; t < core.next && t <= who.grad; t = nextTermCode(t), n++) { let u = 0, k = n; s.plan[t] = []; for (const o of D.byTerm.get(t)) if (canTake(o, had) && o.u + u <= who.units && k++ % 5 === 0) { s.plan[t].push({ g: o.g, crn: o.crn }); had.add(o.g); u += o.u; } } return s;
}

// ---- what may not be on a page
const HOLE = /undefined|NaN|\bnull\b|\[object|\(\s*\)|\[\s*\]|(?<!\.)\.\.(?!\.)|,\s*[,.]|\s[.,;:](\s|$)|\b(?!year|take)[a-z]+: *$/, PAST = /\b(took|taken|was|were|finished|over|lost|enrolled|listed)\b|to see where you stand/i, TODO = /\b(add|take|choose|make|finish|register|move|bid|room|fit|need|needs|needed|due|must|see|if you get in|at least)\b/i;
// A number in the words of a rule, and the rule it must be.
const NUMBERS = [[/\bof (\d+) units (?:taken|still|\.|$)/g, (r) => [r.units]], [/\bof (\d+) units in regular/g, (r) => [r.classroom]], [/units, (\d+) needed/g, (r) => [r.units]], [/at least (\d+) needed/g, (r) => [r.graded, r.graded2, r.classroom, r.afterFirst]], [/maximum of (\d+)/g, (r) => [r.max]], [/minimum of (\d+)/g, (r) => [r.min]], [/(\d+)-unit limit/g, (r) => [r.max]], [/^(?:A|a)t least (\d+) units$/g, (r) => [r.min]], [/\b(?:Under|under) (\d+)(?: units)?/g, (r) => [r.min]], [/(\d+) to \d+ units in each term/g, (r) => [r.min]], [/\d+ to (\d+) units in each term/g, (r) => [r.max]],
  [/(?:At|at) least (\d+) units (?:must be graded|in regular)/g, (r) => [r.graded, r.classroom]], [/at least (\d+) graded units/gi, (r) => [r.graded, r.graded2]], [/At most (\d+) units of supervised/g, (r) => [r.research]], [/At most (\d+) units of reading/g, (r) => [r.groups]], [/At most (\d+) units of journals/g, (r) => [r.student]], [/At most (\d+) units outside/g, (r) => [r.outside]], [/One ethics course, (\d+) units/g, (r) => [r.pr]], [/One graded paper, (\d+) units/g, (r) => [r.saw]], [/One more paper, (\d+) units/g, (r) => [r.sp]], [/of (\d+) units after|units, (\d+) must come after|first term, (\d+) must be graded/g, (r) => [r.graded, r.afterFirst]]];
const sentences = (t) => t.split(/(?<=[.?!])\s+(?=[A-Z])/);
function faults(s, D, { el, lines }) {
  const out = [], over = new Set(Array.from({ length: 24 }, (_, i) => [`${2022 + (i >> 1)}${i % 2 ? '03' : '01'}`]).flat().filter((t) => termOver(t)).map(termLabel)), bad = (k, t) => out.push(`${k}: ${t}`);
  const v = reqsView(s, D), a = audit(s, D), own = a.items.flatMap((i) => [i.title, i.text, i.step, i.unsure].filter(Boolean)), needs = openNeeds(s, D).map((x) => x.before + (x.text ?? '') + (x.ask ?? '')).join(''), seats = seatNeeds(s, D), due = dueNow(s, D), all = [...lines, ...own, needs, seats, due.text, v.sum, a.headline?.text, ...a.terms.flatMap((t) => t.warnings.map((w) => w.text ?? w))].filter(Boolean);
  for (const t of all) {
    if (HOLE.test(t)) bad('a hole', t);
    for (const x of sentences(t)) { const o = [...x.matchAll(/(Spring|Fall) (20\d\d)/g)].map((m) => m[0]).filter((l) => over.has(l)); if (o.length && TODO.test(x) && !PAST.test(x)) bad('asks for a term that is over', x); }
    for (const [re, rule] of NUMBERS) for (const m of t.matchAll(re)) { const n = +(m[1] ?? m[2] ?? m[3]); if (!rule(RULES).includes(n)) bad(`a number that no rule has, ${n}`, t); }
  }
  // no two messages say the opposite
  const short = a.items.filter((i) => i.status === 'short'), shown = lines.join('\n'), full = /more than fits|no room|cannot fit|does not fit/i.test(a.headline?.text ?? '') || /cannot fit|more than fits/i.test(v.sum), word = all.join('\n');
  if (/^(Everything|All )/.test(v.sum) && v.left.length) bad('done, and something is missing', `${v.sum} / ${v.left.map((i) => i.title)}`);
  if (/still needed/.test(v.sum) && /^Nothing blocks/.test(a.headline?.text)) bad('done, and something is missing', `${v.sum} / ${a.headline.text}`);
  if (/Nothing blocks graduation/.test(needs) && short.length) bad('nothing is missing, and something is', `${needs} / ${short.map((i) => i.title)}`);
  if (full && /there is room (?!for only)/i.test(word)) bad('room and no room', `${a.headline?.text} / ${v.sum}`);
  if (/there is room (?!for only)/i.test(word) && !(v.units && v.headline && store.termsOf(s).some((t) => t >= D.next && !addOver(t)))) bad('room in no term', a.headline?.text ?? v.sum);
  for (const [id, name] of Object.entries({ crim: /Criminal Law/, torts: /\bTorts\b/, pr: /professional responsibility/, ccc: /cross-cultural/, exp: /experiential/ })) if (s.profile.start && /still need/.test(needs) && name.test(needs) && !/no longer|second term/.test(needs) && a.items.some((i) => i.id === id) && !short.some((i) => i.id === id)) bad('needed on one page and done on another', `${needs} / ${id}`);
  const u = a.items[0], n = u.have + u.planned; if (s.profile.start && !shown.includes(n > u.need ? `${n} units, ${u.need} needed` : `${u.hi > n ? `${n}–${u.hi}` : n} of ${u.need} units`) && !shown.includes(`${n}–${u.hi} units`)) bad('the total is not the one that is counted', `${n} of ${u.need}`);
  for (const t of a.terms) { const at = el.querySelector(`[data-term="${t.code}"]`)?.querySelector('.plan-sum'); if (at && (termOver(t.code) ? /least|take/i : addOver(t.code) ? /^(at least|take)/i : /^$/).test(at.textContent || ' ')) bad('asks for units of a term that takes no more', `${termLabel(t.code)}: ${at.textContent}`); }
  return out;
}
/** Walks the four years. degree: the rules file. -> {bad: [], pages, messages} */
function walk(degree, years = YEARS) {
  const all = STUDENTS.map((who) => ({ who, s: begin(who) })), bad = new Map(), said = new Set(); let pages = 0, last = ''; useSizes(SIZES);
  for (const y of years) for (const d of DAYS) {
    const day = `${y}-${d}`; setClock(0, true); setClock(Date.parse(`${day}T17:00:00Z`), true); const D = catalog(planned(y, d), degree); useDates(D);
    const fresh = D.next !== last; last = D.next; all.forEach((x, i) => { store.replaceAll(x.s); store.useCatalog(D); const look = (page) => { pages++; for (const t of page.lines) said.add(t); for (const f of faults(store.get(), D, page)) { const k = f.replace(/\d+/g, '#'); if (!bad.has(k)) bad.set(k, `${day}, ${x.who.name}: ${f}`); } };
      if (fresh) look(draw(mount, { D, store })); store.update('plan', (s) => visit(s, x.who, D, i * 3 + y)); look(draw(mount, { D, store })); x.s = structuredClone(store.get()); });
  }
  return { bad: [...bad.values()], pages, messages: said };
}

test('four years of My plan: no message offers what is over, has a hole, or contradicts another', () => {
  const { bad, pages, messages } = walk(core.degree); assert.ok(pages > 500 && messages.size > 500, `${pages} pages, ${messages.size} messages`); if (process.env.SAY) console.log([...messages].sort().join('\n')); /* SAY=1: read them all */ assert.deepEqual(bad.slice(0, 40), []);
});
test('when Yale changes its numbers, every message has the new ones', () => {
  const numbers = structuredClone(core.degree.numbers), set = { units: 88, afterFirst: 71, min: 11, max: 18, graded: 53, graded2: 10, classroom: 67, exp: 7, pr: 3, saw: 4, sp: 3, research: 14, groups: 5, student: 7, outside: 13 }; for (const [k, v] of Object.entries(set)) numbers[k] = [['', v]];
  assert.deepEqual(walk({ ...core.degree, numbers }, [FROM]).bad.slice(0, 40), []);
});
test('a limit that next semester breaks is said in its term, once, as in every later term', () => {
  const D = catalog(core.next, core.degree), s = store.blank(), own = (custom, kind, u, prof) => ({ custom, kind, u, prof }), at = setClock; Object.assign(s.profile, { start: '202503', grad: '202801' }); s.plan[D.next] = [own('Work with Amar', 'research', 4, 'Amar'), own('Work with Koh', 'research', 3, 'Koh'), own('History', 'outside', 3), own('Art', 'outside', 3)];
  at(Date.parse('2027-01-08T17:00:00Z'), true); store.replaceAll(s); const l = draw(mount, { D, store, params: [], go() {} }).lines; for (const re of [/^At most 6 units of supervised research and reading are allowed in a term/, /^Ordinarily only one course outside the Law School is allowed/]) assert.equal(l.filter((x) => re.test(typeof x === 'string' ? x : x.text)).length, 1, String(re));
});
