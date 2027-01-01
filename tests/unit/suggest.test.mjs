import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { indexCore } from '../../site/js/lib/data.js';
import { blank } from '../../site/js/lib/store.js';
import { conflicts, examIssues } from '../../site/js/lib/schedule.js';
import { useSizes, lastSize } from '../../site/js/lib/sizes.js';
import { relate } from '../../scripts/relations.mjs';
import { missingPre } from '../../site/js/lib/relations.js';
import { buildSchedules, openWith, defaultsFor, standing, openNeeds, sizeClass, aboutWords, goalFor, leadOf, UNITS, CHOICES } from '../../site/js/lib/suggest.js';

const T = '202701';
let crn = 100;
const off = (title, prof, m, x = {}) => ({ t: T, crn: String(++crn), sec: '01', title, g: title.toLowerCase().replace(/[^a-z]+/g, '-'), prof: [prof], u: 4, en: 'open', ev: 'Paper Required', gm: 1, hl: 2, cap: 50, req: [], m, ...x });
function world(list, fc = {}) {
  const offerings = list.map((o) => ({ ...o, id: `${o.t}-${o.crn}` })), groups = new Map(), profs = new Map();
  for (const o of offerings) {
    if (!groups.has(o.g)) groups.set(o.g, { id: o.g, title: o.title, offered: [], fc: fc[o.g] ?? { fall: 0.8, spring: 0.8 } }); groups.get(o.g).offered.push(o.id);
    for (const p of o.prof) { const id = p.toLowerCase(); if (!profs.has(id)) profs.set(id, { id, name: p, offered: [] }); profs.get(id).offered.push(o.id); }
  }
  return indexCore({ next: T, terms: [{ code: '202603', label: 'Fall 2026', season: 'fall', year: 2026 }, { code: T, label: 'Spring 2027', season: 'spring', year: 2027 }], offerings, groups: [...groups.values()], profs: [...profs.values()] });
}
const small = () => world([
  off('Evidence', 'Adams', [[1, 600, 700], [3, 600, 700]]), off('Admin', 'Baker', [[1, 650, 750]]),
  off('Tax', 'Clark', [[2, 600, 700]]), off('Tax', 'Davis', [[4, 600, 700]]),
  off('History', 'Evans', [[2, 800, 900]]), off('Jury', 'Frank', [[4, 800, 900]]), off('Trade', 'Gomez', [[5, 600, 700]]),
]);
const open = { units: [12, 16], exams: null, off: [], size: null, noPerm: false }, wants = (...l) => ({ ...blank(), interest: Object.fromEntries(l.map((g) => [g, 'want'])) });
const run = (D, state, choices = {}, x = {}) => buildSchedules({ D, state, choices: { ...open, ...choices }, ...x });
const os = (D, r) => r.crns.map((c) => D.offering.get(`${D.next}-${c}`)), crnOf = (D, g) => D.byTerm.get(T).find((o) => o.g === g).crn;

test('a day off picks the other section, and a course that cannot fit is named with the reason', () => {
  const D = small(), r = run(D, wants('tax', 'evidence'), { off: [2] });
  assert.ok(r.length); for (const x of r) for (const o of os(D, x)) assert.ok(o.m.every((m) => m[0] !== 2));
  assert.ok(r.some((x) => os(D, x).some((o) => o.g === 'tax' && o.prof[0] === 'Davis')));
  assert.match(run(D, wants('evidence'), { off: [1] }).out[0].why, /meets on Monday/);
});
test('kept classes stay, two that clash are put to the student, and courses the student clashes with are named', () => {
  const D = small(), r = run(D, wants('admin'), {}, { keep: [crnOf(D, 'evidence')] });
  assert.ok(r.length && r.every((x) => x.crns.includes(crnOf(D, 'evidence')))); assert.deepEqual(r.out, [{ title: 'Admin', why: 'clashes with Evidence' }]);
const two = run(D, blank(), {}, { keep: [crnOf(D, 'evidence'), crnOf(D, 'admin')] }); assert.equal(two.length, 0, 'nothing is dropped for them'); assert.deepEqual([two.clash.a.g, two.clash.b.g, two.clash.both], ['evidence', 'admin', []]);
  const W = world([off('Evidence', 'Adams', [[1, 600, 700]]), off('Crim', 'Bell', [[2, 600, 700]], { en: 'permission' }), off('Crim', 'Kahan', [[1, 650, 750]])]), both = run(W, blank(), {}, { keep: [crnOf(W, 'evidence'), W.byTerm.get(T)[2].crn] }).clash.both; assert.deepEqual(both.map((x) => [x.from.prof[0], x.to.prof[0], x.ask]), [['Kahan', 'Bell', true]], 'another section that lets both stay is offered, and said to need permission');
});
test('when nothing fits, each fix is enough by itself and changes as little as possible', () => {
  const D = small(), choices = { ...open, units: [15, 16], off: [2, 4] }, r = run(D, blank(), choices); assert.equal(r.length, 0);
  assert.ok(r.fixes.length); assert.ok(r.fixes.every((f) => Object.keys(f.patch).length === 1), 'one choice at a time');
  for (const f of r.fixes) assert.ok(run(D, blank(), { ...choices, ...f.patch }).length, f.label);
  const keep = [crnOf(D, 'evidence')], k = run(D, blank(), { off: [1] }, { keep }); assert.equal(k.length, 0); assert.ok(k.fixes.some((f) => f.drop?.[0] === keep[0]) || k.fixes.some((f) => f.patch?.off?.length === 0));
});
test('variable units count as chosen or at the least', () => {
  const D = world([off('Var', 'A', [[1, 600, 700]], { u: 2, u2: 6 }), off('Two', 'B', [[2, 600, 700]]), off('Six', 'C', [[3, 600, 700]]), off('Seven', 'D', [[4, 600, 700]])]), crn = crnOf(D, 'var');
  assert.equal(run(D, blank(), { units: [12, 14] }, { keep: [crn] })[0].units, 14);
  const r = run(D, { ...blank(), sched: { [T]: { active: 0, list: [{ name: 'A', picks: [crn] }] } }, plan: { [T]: [{ g: 'var', crn, u: 6, live: 1 }] } }, { units: [12, 14] }, { keep: [crn] }); assert.ok(r.length && r.every((x) => x.units === 14 && x.crns.length === 3));
});
test('exams on the same or the next day are named, and never overlap', () => {
  const ex = (s, at) => ({ ev: 'Exam Required', ex: { k: 'SE', s, ...(at && { at }) } }), D = world([off('Contracts', 'A', [[1, 600, 700]], ex('2027-05-05', 540)), off('Property', 'B', [[2, 600, 700]], ex('2027-05-05')), off('Remedies', 'C', [[3, 600, 700]], ex('2027-05-06', 540)), off('Antitrust', 'D', [[4, 600, 700]], ex('2027-05-06', 600))]);
  const r = run(D, blank()); assert.ok(r.length); for (const x of r) { assert.ok(!examIssues(os(D, x)).some((e) => e.k === 'overlap')); assert.equal(x.notes.filter((y) => y.exam).length, examIssues(os(D, x)).length); }
  assert.match(r[0].notes.map((x) => x.text).join(' '), /both have exams on/); assert.match(r[0].notes.map((x) => x.text).join(' '), /back-to-back days/);
});

const read = (f) => JSON.parse(readFileSync(new URL('../../site/data/' + f, import.meta.url))), core = read('core.json'), desc = new Map();
for (const t of core.terms) for (const [c, d] of Object.entries(read(`desc-${t.code}.json`))) desc.set(`${t.code}-${c}`, d);
relate(core.groups, core.offerings, desc); const real = indexCore(core), N = real.next; useSizes(read('enrollment.json').terms);
const terms = core.terms.map((t) => t.code).filter((t) => t < N && /0[13]$/.test(t)), y = +N.slice(0, 4) - (N.endsWith('01') ? 1 : 0), student = (year, x = {}) => Object.assign(blank(), { profile: { start: `${y - year + 1}03`, grad: `${y - year + 4}01`, joint: false } }, x);
const exam = (o) => !!(o.ex || o.exu || /^Exam/.test(o.ev ?? ''));
const past = (year, g) => Object.fromEntries(terms.filter((t) => t > `${y - year + 1}03`).map((t, i) => [t, [{ g: g[i % g.length] }]]));

test('300 random choices: every suggestion obeys every choice, has no clash, meets the unit limits and is clearly different', () => {
  let seed = 7, found = 0, none = 0; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647, any = (l) => l[Math.floor(rnd() * l.length)], all = real.byTerm.get(N), groups = [...new Set(all.map((o) => o.g))];
  for (let i = 0; i < 300; i++) {
    const c = { units: any(UNITS), from: any([null, null, 540, 600, 720]), until: any([null, null, null, 840, 960, 1080]), papers: rnd() < 0.25, closed: rnd() < 0.5, exams: any([0, 1, 2, 3, null]), off: [1, 2, 3, 4, 5].filter(() => rnd() < 0.2), size: any([null, null, 'large', 'small', 'both']), noPerm: rnd() < 0.6 }, year = any([0, 1, 2, 3]);
    const state = year ? student(year, { plan: rnd() < 0.5 ? past(year, ['criminal-law-and-administration', 'evidence', 'administrative-law', 'federal-courts']) : {} }) : blank(); for (let k = Math.floor(rnd() * 5); k > 0; k--) state.interest[any(groups)] = 'want';
    const keep = []; for (let k = any([0, 0, 0, 1, 2]); k > 0; k--) { const o = any(all); if (!conflicts([...keep, o]).length && !keep.some((x) => x.g === o.g)) keep.push(o); }
    const topics = rnd() < 0.5 ? [] : [0, 1].map((k) => ({ word: 't' + k, crns: [any(all).crn, any(all).crn] }));
    const r = buildSchedules({ D: real, state, choices: c, topics, keep: keep.map((o) => o.crn) }), say = JSON.stringify({ i, c, year, keep: keep.map((o) => o.title) }); r.length ? found++ : none++;
    for (const x of r) { // with a limit on exams, a paper may take the place of an exam, and then the schedule says so
      const write = x.notes.some((n) => /choose the paper, not the exam/.test(n.text)), sat = (o) => exam(o) && !(write && /paper option/i.test(o.ev)); assert.ok(!write || c.exams != null || c.papers, 'only when exams are limited or papers wanted');
      const l = os(real, x), units = l.reduce((k, o) => k + o.u, 0), added = l.filter((o) => !keep.includes(o));
      assert.equal(units, x.units, say); assert.ok(units >= c.units[0] && units <= c.units[1], say); assert.equal(conflicts(l).length, 0, say); assert.equal(new Set(l.map((o) => o.g)).size, l.length, say); assert.ok(keep.every((o) => l.includes(o)), say); assert.ok(added.length, say);
      assert.equal(l.filter((o) => exam(o) && !/paper option/i.test(o.ev)).length, x.exams, say); assert.equal(l.filter((o) => exam(o) && /paper option/i.test(o.ev)).length, x.either, say); assert.ok(c.exams == null || l.filter(sat).length <= c.exams, say); assert.ok(l.every((o) => o.m.every((m) => !c.off.includes(m[0]) && m[1] >= (c.from ?? 0) && m[2] <= (c.until ?? 1e4))), say); if (c.papers) assert.ok(l.filter((o) => /paper (required|option)/i.test(o.ev)).length > x.exams && x.written > x.exams, say);
      if (c.noPerm) assert.ok(added.every((o) => o.en === 'open' || (o.en === 'limited' && !c.closed)), say); for (const o of added.filter((o) => o.en !== 'open')) assert.ok(x.notes.some((n) => /permission|application|limited seats|cannot drop|bidding over|apply by|only if|chosen before/.test(n.text)), say);
      topics.forEach((t, k) => { if (x.top & (1 << k)) assert.ok(l.some((o) => t.crns.includes(o.crn)) && x.line.includes(`“${t.word}”`), say); });
      if (c.size === 'both') assert.deepEqual([...new Set(l.filter((o) => o.gm !== 3).map((o) => sizeClass(o, real)).filter(Boolean))].sort(), ['large', 'small'], say);
      for (const o of c.size && c.size !== 'both' ? added.filter((o) => o.gm !== 3) : []) { const last = lastSize(o, real)?.n; assert.ok(c.size === 'large' ? last >= 30 && !(o.cap < 30) : o.cap <= 15 || last <= 15, `${o.title} ${say}`); }
      assert.ok(x.label && typeof x.line === 'string', say); assert.equal(x.notes.filter((n) => n.exam).length, examIssues(l.filter((o) => !(write && /paper option/i.test(o.ev)))).length, say);
    }
    r.forEach((a, k) => r.slice(k + 1).forEach((b) => { // what was asked for by name may be in all of them, and nothing else twice
      assert.ok(a.open.filter((g) => b.open.includes(g)).length <= 1, 'near copies ' + say); if (!topics.length) assert.deepEqual(a.open, a.chosen); assert.ok(a.chosen.filter((g) => !b.chosen.includes(g)).length >= Math.min(2, a.chosen.length, b.chosen.length), 'one class apart ' + say); })); assert.equal(new Set(r.map((x) => x.label)).size, r.length, say);
    if (!r.length) for (const f of r.fixes) assert.ok(buildSchedules({ D: real, state, choices: { ...c, ...f.patch }, keep: keep.map((o) => o.crn).filter((x) => !f.drop?.includes(x)), skip: f.drop ? keep.filter((o) => f.drop.includes(o.crn)).map((o) => o.g) : [] }).length, `${f.label} is not enough: ${say}`);
    if (!r.length) assert.ok(r.fixes.length, 'no way out: ' + say);
    for (const t of r.length ? topics : []) assert.ok(r.some((x) => x.line.includes(`“${t.word}”`)) || r.missed.some((m) => m.word === t.word), 'an interest is met or said not to be: ' + say);
  }
  assert.ok(found > 100 && none > 5, `${found} found, ${none} without`);
});
test('fast enough to follow every press', () => {
  const s = student(3), ms = Array.from({ length: 6 }, () => { const t = performance.now(); buildSchedules({ D: real, state: s }); return performance.now() - t; }); assert.ok(Math.min(...ms) < 150, `${ms}`); // the best of six, because the machine may be busy
});
test('good first answers: three schedules for a 1L, 2L and 3L, with what they still need', () => {
  for (const year of [1, 2, 3]) { const state = student(year, { plan: past(year, ['evidence', 'criminal-law-and-administration', 'administrative-law']) }), o = openWith({ D: real, state }), r = buildSchedules({ D: real, state, choices: o.choices }); assert.equal(r.length, 3, 'year ' + year); if (year > 1) assert.ok(r.some((x) => x.covers), 'year ' + year); }
  if (!N.endsWith('01')) return;
  const s = student(1), r = buildSchedules({ D: real, state: s, choices: defaultsFor(s, real) }); assert.ok(standing(s, real).second);
  for (const x of r) { const o = os(real, x).find((y) => y.g === 'criminal-law-and-administration'); assert.ok(o); assert.equal(o.en, 'open'); assert.ok(os(real, x).reduce((k, y) => k + (y.gm !== 3 ? y.u : 0), 0) >= 9); }
  assert.match(buildSchedules({ D: real, state: s, skip: ['criminal-law-and-administration'] }).crim.why, /chose not to keep/); assert.ok(r.every((x) => real.offering.get(`${N}-${x.crns[0]}`).req.includes('crim')), 'it comes first'); assert.equal(r.crim, null);
  const kahan = real.byTerm.get(N).find((o) => o.g === 'criminal-law-and-administration' && o.en === 'open'), choices = { off: [kahan.m[0][0]], closed: true }, no = buildSchedules({ D: real, state: s, choices }); assert.ok(no.length); assert.match(no.crim.why, /^meets on/); assert.ok(no.crim.fixes.length); const f = no.crim.fixes[0], yes = buildSchedules({ D: real, state: s, choices: { ...choices, ...f.patch } }); assert.ok(yes.some((x) => x.crns.includes(kahan.crn)), 'the change that is offered brings it in');
  assert.ok(standing(student(2), real).unknown, 'an empty record is said to be unknown'); assert.ok(!standing(student(2), real).needs.some((x) => x.key === 'crim'));
});
test('added courses are never ones the student could not or should not just add', () => {
  const s = student(3, { plan: past(3, ['evidence', 'international-taxation']) });
  for (const x of buildSchedules({ D: real, state: s })) for (const o of os(real, x)) { assert.ok(['open', 'limited'].includes(o.en) && !o.yl && !o.req.includes('nodrop') && !o.req.includes('rg'), o.title); assert.equal(missingPre(o, s, real).length, 0, o.title); assert.ok(!['evidence', 'us-international-taxation'].includes(o.g)); }
});
test('a clinic on the list brings its other half and turns the permission choice off', () => {
  const g = real.byTerm.get(N).find((o) => o.en === 'clinic' && o.pair?.length === 1 && o.m.length && !/^advanced/i.test(o.title) && o.m.every((m) => m[0] < 6)); if (!g) return;
  const s = student(3); s.interest[g.g] = 'want'; const c = defaultsFor(s, real); assert.equal(c.noPerm, false);
  const r = buildSchedules({ D: real, state: s, choices: { ...c, units: [12, 16], exams: null } }).filter((x) => x.crns.includes(g.crn)); assert.ok(r.length); for (const x of r) assert.ok(x.crns.includes(g.pair[0]));
});
test('a full schedule opens with alternatives, one with space keeps its classes', () => {
  const s = student(2), full = os(real, buildSchedules({ D: real, state: s, choices: { units: [15, 16], exams: null } })[0]).map((o) => o.crn), o = openWith({ D: real, state: s, keep: full }); assert.ok(o.fresh);
  assert.deepEqual(openWith({ D: real, state: s, keep: full.slice(0, 1) }), { keep: full.slice(0, 1), choices: defaultsFor(s, real), fresh: false });
  assert.deepEqual(openWith({ D: real, state: s, own: { off: [5] } }).choices.off, [5]);
  const d = real.offering.get(`${N}-${full[0]}`).m[0][0], kept = openWith({ D: real, state: s, keep: full.slice(0, 1), own: { off: [d] } }); assert.deepEqual(kept.keep, full.slice(0, 1), 'a wish never drops a class'); assert.deepEqual({ ...kept.choices, off: [] }, CHOICES, 'and no wish changes by itself');
});

test('each schedule says what it meets of the degree, its sizes, and nothing of a student we do not know', () => {
  const D = world([off('Clinic A', 'Adams', [[1, 600, 700]], { u: 3, req: ['exp'] }), off('Tax', 'Clark', [[2, 600, 700]]), off('History', 'Evans', [[3, 800, 900]]), off('Jury', 'Frank', [[4, 800, 900]])]);
  const state = { ...blank(), profile: { ...blank().profile, start: '202603', grad: '202901' } }, r = run(D, state, {}, { keep: [crnOf(D, 'clinic-a')] });
  assert.ok(r.length); for (const x of r) { assert.match(x.line, /3 of 6 experiential \(hands-on\) units \(Clinic A\)\./, 'and which class does it'); }
  assert.deepEqual(openNeeds({ ...state, profile: { ...state.profile, start: '202701', grad: '202803', transfer: true } }, D).map((x) => x.key).filter(Boolean), ['exp', 'writing'], 'only what a class of this term can meet'); assert.deepEqual(openNeeds(blank(), D).map((x) => Object.keys(x)), [['before', 'ask']], 'a student we do not know is only asked for the year');
});

test('a schedule that is saved, or was shown before, is not offered again', () => {
  const s = student(1), key = (r) => [...r.crns].sort().join(), a = buildSchedules({ D: real, state: s }), b = buildSchedules({ D: real, state: s, never: [a[0].crns, [...a[1].crns].reverse()] }); assert.ok(b.length); for (const x of b) assert.ok(![a[0], a[1]].some((y) => key(x) === key(y)));
});
test('an interest leads the schedules, and one that needs permission is named and never added', () => {
  const s = student(1), crns = (f) => real.byTerm.get(N).filter(f).map((o) => o.crn), open = real.byTerm.get(N).find((o) => o.en === 'open' && o.u >= 3 && o.m.length && !o.req.length && !conflicts([o, ...real.byTerm.get(N).filter((x) => x.req.includes('crim') && x.en === 'open')]).some((p) => p.includes(o)) && !missingPre(o, s, real).length); if (!open) return;
  const r = buildSchedules({ D: real, state: s, topics: [{ word: 'this', crns: [open.crn] }, { word: 'clinics', crns: crns((o) => o.en === 'clinic' && o.u >= 2 && !o.hid) }] }); assert.ok(r.every((x) => x.crns.includes(open.crn)));
  assert.deepEqual(r.missed.map((m) => [m.word, m.why]), [['clinics', 'needs an application']]); assert.ok(r.asks.every(({ o }) => o.en !== 'open'));
});

// The coming term of the frozen catalog is Spring 2027, whatever the site lists today.
const frozen = indexCore(JSON.parse(readFileSync(new URL('../fixtures/core.json', import.meta.url)))), F = frozen.next, one = (re, prof = '') => frozen.byTerm.get(F).find((o) => re.test(o.title) && o.prof.join().includes(prof)), titles = (r) => r.crns.map((k) => frozen.offering.get(`${F}-${k}`));
test('a full schedule gets a plan B: every class is missing from one, each says from which, and none is a small change of another', () => {
  const s = student(1), mine = [one(/^Criminal Law and/, 'Kahan'), one(/^Business Organizations/, 'Sanga'), one(/^Professional Responsibility/, 'Katz'), one(/^Administrative Law$/)], crns = mine.map((o) => o.crn);
  const o = openWith({ D: frozen, state: s, keep: crns }); assert.ok(o.fresh); assert.deepEqual(o.keep, [mine[0].crn], 'only what is required stays in all');
  const r = buildSchedules({ D: frozen, state: s, choices: o.choices, keep: o.keep, backup: crns.slice(1), never: [crns] }); assert.equal(r.length, 3);
  for (const k of crns.slice(1)) assert.ok(r.some((x) => !x.crns.includes(k)), 'each class has an answer'); assert.ok(!r[2].crns.some((k) => crns.slice(1).includes(k)), 'and one needs none of them');
  for (const x of r) { assert.ok(x.crns.includes(crns[0])); assert.match(x.label, /^If you (do not get|get only) /); assert.doesNotMatch(x.line, /New:/, 'the list under it marks the classes one has'); assert.ok(x.without.every((y) => !x.crns.includes(y.crn) && (x === r[2] || x.label.includes(y.title.split(': ')[0]))), x.label); assert.equal(conflicts(titles(x)).length, 0); }
  const next = buildSchedules({ D: frozen, state: s, choices: o.choices, keep: o.keep, backup: crns.slice(1), never: [crns, ...r.map((x) => x.crns)], seen: r, shown: r.flatMap((x) => x.chosen) });
  for (const a of next) for (const b of r) assert.ok(a.open.filter((g) => b.open.includes(g)).length <= 1, 'others are really others');
  const all = buildSchedules({ D: frozen, state: s, keep: crns.slice(0, 3), backup: [crns[3]] }); assert.ok(all.length > 1); for (const x of all) { assert.ok(crns.slice(0, 3).every((k) => x.crns.includes(k)) && !x.crns.includes(crns[3])); } assert.equal(new Set(all.map((x) => x.label)).size, all.length);
});
test('a class a backup leaves out because of a wish is named', () => {
  const s = student(2), mine = [one(/^Federal Courts/), one(/^Federal Income Tax/), one(/^Professional Responsibility/, 'Katz'), one(/^Aggregate/)], friday = mine[3]; assert.ok(friday.m.every((m) => m[0] === 5));
  const r = buildSchedules({ D: frozen, state: s, choices: { off: [5] }, backup: mine.map((o) => o.crn) }); assert.ok(r.length); for (const x of r) { assert.ok(!x.crns.includes(friday.crn)); assert.ok(/Aggregate|get none/.test(x.label) || x.notes.some((y) => /leaves out Aggregate.*Friday/.test(y.text)), x.label); }
});
test('classes that are not open to everyone are all used when asked for, or said not to fit', () => {
  const s = student(1), word = { word: 'corporate law', crns: frozen.byTerm.get(F).filter((o) => /corporate/i.test(o.title)).map((o) => o.crn) }, first = buildSchedules({ D: frozen, state: s, choices: { closed: true }, topics: [word] }); assert.ok(first.asks.length > 1);
  const use = first.asks.map((y) => y.o.crn), r = buildSchedules({ D: frozen, state: s, choices: { closed: true }, topics: [word], use }); assert.equal(r.unused.length, 0);
  for (const k of use) assert.ok(r.some((x) => x.crns.includes(k)), frozen.offering.get(`${F}-${k}`).title); for (const x of r) { assert.equal(conflicts(titles(x)).length, 0); assert.ok(titles(x).some((o) => o.req.includes('crim')), 'and Criminal Law stays'); assert.match(x.label, /^With /); assert.ok(titles(x).filter((o) => o.en !== 'open').every((o) => x.notes.some((y) => y.text.includes(o.title.split(': ')[0]))), 'what it needs is said'); }
});
test('an interest of several words is read in the descriptions, and a goal has the classes older students name', () => {
  const list = [{ crn: '1', title: 'State Rights' }, { crn: '2', title: 'Tax' }, { crn: '3', title: 'Interest Rates' }], text = { 1: 'Two public interest lawyers teach impact litigation. Litigation in state courts, and how litigators work.', 2: 'Tax policy in the public interest.', 3: 'Interest rates and public litigation, litigation, litigation.' };
  assert.deepEqual(aboutWords('public interest litigation', list, text), ['1']); assert.deepEqual(aboutWords('tax law', list, text), [], 'one word is for the search');
  const g = goalFor('Clerkship', frozen); assert.match(frozen.offering.get(`${F}-${g.crns[0]}`).title, /^Federal Courts/); assert.equal(goalFor('climate', frozen), null);
  const s = student(2, { plan: past(2, ['criminal-law-and-administration', 'evidence']) }), r = buildSchedules({ D: frozen, state: s, topics: [{ word: 'clerkship', ...g }] }); assert.ok(r.length === 3 && r.every((x) => x.top)); assert.match(r[0].line, /Often advised before a clerkship/);
});
test('no schedule asks for more than seven hours of class on one day, and a 1L is not given a fifth class', () => {
  for (const year of [1, 2, 3]) for (const x of buildSchedules({ D: frozen, state: student(year, { plan: past(year, ['evidence', 'criminal-law-and-administration', 'administrative-law']) }) })) { const l = titles(x); assert.ok(l.length < (year < 2 ? 5 : 6), x.label); for (const d of [1, 2, 3, 4, 5]) assert.ok(l.flatMap((o) => o.m).filter((m) => m[0] === d).reduce((k, m) => k + m[2] - m[1], 0) <= 420, JSON.stringify(l.map((o) => [o.title, o.m]))); }
});
// Round 47: what the student heard, and the order of backups.
const C47 = { crim: one(/^Criminal Law and/, 'Kahan'), admin: one(/^Administrative Law$/), ev: one(/^Evidence$/), romano: one(/^Business Organizations/, 'Romano'), sanga: one(/^Business Organizations/, 'Sanga'), intl: one(/^International Law$/), ai: one(/^Regulating Artificial/), tax: one(/^Federal Income Tax/) };
const heard = (l, status = {}) => { const s = student(1); s.sched[F] = { active: 0, list: [{ name: 'A', picks: l.map((o) => o.crn) }, { name: 'B', picks: [] }, { name: 'C', picks: [] }] }; s.bids = { [F]: { status: Object.fromEntries(Object.entries(status).map(([k, v]) => [C47[k].crn, v])) } }; return s; };
const plansFor = (l, status, more = {}) => { const state = heard(l, status), crns = l.map((o) => o.crn), o = openWith({ D: frozen, state, keep: crns, closed: true, ...more }); return { o, r: buildSchedules({ D: frozen, state, choices: o.choices, keep: o.keep, backup: crns.filter((k) => !o.keep.includes(k)), never: [crns] }) }; };
test('a class the student is in stays in every backup, a waitlisted one is the first doubt, and one they did not get never comes', () => {
  const { crim, admin, ev, romano, sanga, intl } = C47, { o, r } = plansFor([crim, admin, ev], { crim: 'in', admin: 'in', ev: 'wait', romano: 'out', sanga: 'out' }); assert.deepEqual([...o.keep].sort(), [crim.crn, admin.crn].sort()); assert.ok(r.length);
  for (const x of r) { assert.ok(x.crns.includes(crim.crn) && x.crns.includes(admin.crn)); assert.ok(![ev, romano, sanga].some((y) => x.crns.includes(y.crn))); assert.match(x.label, /^If you do not get Evidence/); assert.equal(x.name, 'Without Evidence'); }
  const four = plansFor([intl, crim, admin, ev], { ev: 'wait' }, { kept: { [ev.crn]: true, [admin.crn]: true } }); assert.ok(four.o.keep.includes(admin.crn), 'what was kept before is remembered'); assert.ok(!four.o.keep.includes(ev.crn), 'but not a waitlisted class'); assert.match(four.r[0].label, /^If you do not get Evidence$/);
  assert.ok(!plansFor([intl, crim, admin], { crim: 'wait' }).o.keep.includes(crim.crn), 'Criminal Law on a waitlist is no sure thing');
});
test('the class most likely to be missed has the first backup, alone, and another section of a course comes first', () => {
  const { crim, tax, intl, ai, romano, sanga, admin } = C47; for (const l of [[tax, intl, ai, crim], [ai, crim, intl, tax]]) assert.equal(plansFor(l).r[0].label, `If you do not get ${ai.title}`);
  const state = heard([crim, admin, romano]), ask = { D: frozen, state, choices: { closed: true }, keep: [crim.crn, admin.crn], backup: [romano.crn], never: [] }, r = buildSchedules(ask); assert.deepEqual([...r[0].crns].sort(), [crim, admin, sanga].map((o) => o.crn).sort(), 'the same schedule with the other section'); assert.ok(r.length > 1 && !r[1].crns.includes(sanga.crn));
  state.bids[F].status[sanga.crn] = 'out'; for (const x of buildSchedules(ask)) assert.ok(!x.crns.includes(sanga.crn));
});
test('backups open on something that fits whenever another answer would have one, and say that a wish was loosened', () => {
  const { crim, admin, romano, intl, ai } = C47; let eased = 0; for (const own of [{ exams: 0 }, { exams: 1, off: [3, 4, 5] }, { from: 720, off: [1, 2] }, { off: [1, 2, 3] }, { until: 840 }, { size: 'small', exams: 1 }]) {
    const { o, r } = plansFor([crim, admin, romano], {}, { own }); if (!o.beyond) continue; eased++; assert.ok(r.length, JSON.stringify(own)); assert.ok(leadOf(r, { D: frozen, state: heard([crim, admin, romano]), c: o.choices, held: [], beyond: o.beyond }).then[0].startsWith('Nothing fits all your earlier answers')); }
  assert.ok(eased > 1, `${eased} eased`); const all = plansFor([crim, admin, intl, ai], {}, { kept: Object.fromEntries([crim, admin, intl, ai].map((o) => [o.crn, true])) }); assert.ok(all.r.length && all.o.keep.length < 4, 'keeping everything leaves nothing to back up');
});

test('a class on a waitlist may not come: the first schedule has 12 units without it and says so, whenever that is possible', () => {
  let n = 0; for (const year of [1, 2, 3]) for (const o of real.byTerm.get(N).filter((x) => x.en === 'open' && x.u >= 3 && x.u < 5 && x.m.length && !x.yl && !x.hid && !x.u2 && !x.req.includes('first')).slice(0, 12)) for (const c of [{}, { exams: 2 }]) {
    const s = student(year); s.sched[N] = { active: 0, list: [{ name: 'A', picks: [o.crn] }, { name: 'B', picks: [] }, { name: 'C', picks: [] }] }; s.bids = { [N]: { status: { [o.crn]: 'wait' } } }; const r = buildSchedules({ D: real, state: s, keep: [o.crn], choices: { closed: true, ...c } }); if (!r.length) continue;
    const at = `${year}, ${o.title}, ${JSON.stringify(c)}`, sure = (x) => os(real, x).filter((y) => y !== o).reduce((k, y) => k + y.u, 0); n++; assert.ok(sure(r[0]) >= 12 || !r.some((x) => sure(x) >= 12), at);
    for (const x of r) { assert.equal(x.sure, sure(x), at); assert.equal(x.notes.some((y) => /^Without .* and you need at least 12\.$/.test(y.text)), sure(x) < 12, at); } if (r[0].pick && sure(r[0]) >= 12) assert.match(r[0].pick, new RegExp(`^${sure(r[0])} units even without `), at); assert.ok(sure(r[0]) >= 12, at);
  } assert.ok(n > 40, n);
});
test('a class that usually needs an earlier one is not offered to a student without it, also when it is on the subject they named', () => {
  for (const year of [1, 2, 3]) { const crns = real.byTerm.get(N).filter((o) => real.group.get(o.g).pre || real.group.get(o.g).know).map((o) => o.crn), s = student(year), r = buildSchedules({ D: real, state: s, choices: { closed: false, noPerm: false }, topics: [{ word: 'these', crns }] }); for (const x of r) for (const o of os(real, x)) assert.equal(missingPre(o, s, real).length, 0, o.title); }
});
