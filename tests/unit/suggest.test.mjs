// The schedule builder against a search of its own (every() below) that knows nothing of the builder and tries every combination, on thousands of small catalogs cut from the real one, and on the whole one.
import { cpu } from '../cpu.mjs';
import test from 'node:test'; import assert from 'node:assert/strict'; import { readFileSync } from 'node:fs';
import { indexCore } from '../../site/js/lib/data.js'; import { blank } from '../../site/js/lib/store.js';
import { examIssues } from '../../site/js/lib/schedule.js'; import { relate } from '../../scripts/relations.mjs';
import { missingPre, siblingOf, subjectOf } from '../../site/js/lib/relations.js'; import { RULES } from '../../site/js/lib/degree.js'; import { openNeeds } from '../../site/js/lib/needs.js';
import { DOMAINS, makeSearch } from '../../site/js/lib/search.js'; import { topicsOf } from '../../site/js/lib/interests.js';
import { build, isFull, meetsLine, needsCrim, openWith, standing } from '../../site/js/lib/suggest.js';

const read = (f) => JSON.parse(readFileSync(new URL('../fixtures/' + f, import.meta.url))), core = read('core.json'), desc = new Map(); for (const t of core.terms) for (const [c, d] of Object.entries(read(`desc-${t.code}.json`))) desc.set(`${t.code}-${c}`, d);
relate(core.groups, core.offerings, desc); const real = indexCore(core), N = real.next, now = real.byTerm.get(N), known = N === '202701', CRIM = 'criminal-law-and-administration', y = +N.slice(0, 4) - (N.endsWith('01') ? 1 : 0);
const student = (year, more = {}) => Object.assign(blank(), { profile: { start: `${y - year + 1}03`, grad: `${y - year + 4}01`, joint: false } }, more), onIt = (crns, more = {}) => ({ sched: { [N]: { active: 0, list: [{ name: 'A', picks: crns }, { name: 'B', picks: [] }, { name: 'C', picks: [] }] } }, ...more });
let seed = 7; const rnd = (k) => (seed = (seed * 48271) % 2147483647) % k, some = (l, k) => { const a = [...l], out = []; while (out.length < k && a.length) out.push(a.splice(rnd(a.length), 1)[0]); return out; };
const catalog = (l) => { const ids = new Set(l.map((o) => o.id)), gs = new Set(l.map((o) => o.g)); return indexCore({ ...core, offerings: structuredClone(core.offerings.filter((o) => ids.has(o.id))), groups: core.groups.filter((g) => gs.has(g.id)).map((g) => ({ ...g, offered: g.offered.filter((x) => ids.has(x)) })), profs: core.profs.map((p) => ({ ...p, offered: p.offered.filter((x) => ids.has(x)) })).filter((p) => p.offered.length) }); };
const of = (D, crns) => crns.map((c) => D.offering.get(`${D.next}-${c}`));

// ---- written from the rules of a term, not from the builder
const meet = (a, b) => a.m.some(([d, f, t]) => b.m.some(([e, g, u]) => d === e && f < u && g < t)), hit = (a, b) => a.g === b.g || meet(a, b) || examIssues([a, b]).some((x) => x.k === 'overlap');
const keeps = (o, w) => o.m.every(([d, f, t]) => !(w.off ?? []).includes(d) && !(w.from && f < w.from) && !(w.until && t > w.until));
/** named: numbers of the classes in a domain the student chose, where a workshop, or a class one cannot drop, is fine too. */
const addable = (D, state, w, named = []) => (o) => ['open', w.closed ? 'open' : 'limited'].includes(o.en) && !o.hid && !o.yl && !o.pair?.length && o.u >= 2 && o.m.length > 0 && o.m.every((m) => m[0]) && !['first', 'rg', !named.includes(o.crn) && 'nodrop'].some((k) => o.req.includes(k)) && !/reading group|directed re|supervised|fieldwork|workshop|independent|externship/i.test(named.includes(o.crn) ? o.title.replace(/workshop/i, '') : o.title) && !missingPre(o, state, D).length && keeps(o, w);
/** Every set of classes beside the kept ones that makes a term. f(set) true stops it. */
function every(D, kept, l, work, f) {
  const base = kept.reduce((k, o) => k + o.u, work), go = (i, set, units) => { if (set.length && units >= RULES.min && f(set)) return true; for (let j = i; j < l.length; j++) { const o = l[j]; if (units + o.u > RULES.max || [...kept, ...set].some((x) => hit(x, o)) || set.some((x) => subjectOf(x.g, D) === subjectOf(o.g, D))) continue; if (go(j + 1, [...set, o], units + o.u)) return true; } return false; }; return base <= RULES.max && go(0, [], base);
}
const wish = () => ({ off: some([1, 2, 3, 4, 5], [0, 0, 1, 1, 2, 3][rnd(6)]), from: [null, null, 600, 660, 780][rnd(5)], until: [null, null, 1080, 960, 780][rnd(5)], closed: rnd(3) === 0 });
/** One random student with a catalog, wishes and kept classes: what both searches get. */
function chance(from, k) {
  const D = k ? catalog(some(from, k)) : real, w = wish(), work = [0, 0, 0, 2, 3][rnd(5)], state = { ...blank(), plan: work ? { [N]: [{ g: null, custom: 'Journal', kind: 'student', u: work }] } : {} }, ok = addable(D, state, w), fit = D.byTerm.get(N).filter(ok), kept = []; for (const o of some(fit, [0, 0, 1, 2][rnd(4)])) if (!kept.some((x) => hit(x, o))) kept.push(o);
  return { D, w, work, kept, state: Object.assign(state, onIt(kept.map((o) => o.crn))), l: fit.filter((o) => !siblingOf(o.g, kept.map((x) => x.g), D)) };
}
const usable = now.filter((o) => ['open', 'limited'].includes(o.en) && o.m.length);
function check({ D, w, work, kept, state }, r, at) { // what every schedule must be
  const os = of(D, r.crns), added = os.filter((o) => !kept.some((k) => k.crn === o.crn)); assert.ok(os.every(Boolean) && added.length, at); assert.ok(kept.every((k) => r.crns.includes(k.crn)), `${at} keeps the classes`); assert.ok(added.every(addable(D, state, w)), `${at} ${added.map((o) => o.title)}`); assert.ok(os.every((o) => keeps(o, w)), `${at} keeps the wishes`);
  assert.ok(!os.some((a, i) => os.slice(i + 1).some((b) => hit(a, b))), `${at} no clash`); const u = os.reduce((k, o) => k + o.u, work); assert.equal(r.units, u, at); assert.ok(u >= RULES.min && u <= RULES.max, `${at} ${u} units`); assert.deepEqual(r.days, [1, 2, 3, 4, 5].filter((d) => !os.some((o) => o.m.some((m) => m[0] === d))), at);
}

test('600 random wishes: there is a schedule exactly when trying everything finds one, and it keeps every wish', () => {
  let yes = 0, no = 0; for (let i = 0; i < 600; i++) {
    const x = chance(usable, i % 4 ? 6 + rnd(12) : 0), { r, fixes } = build({ D: x.D, state: x.state, wishes: x.w, keep: x.kept.map((o) => o.crn) }), there = every(x.D, x.kept, x.l, x.work, () => true), at = `${i} ${JSON.stringify(x.w)}`; assert.equal(!!r, there, at); r ? yes++ : no++;
    if (r) check(x, r, at); else for (const f of fixes) { const drop = f.drop ?? [], w = { ...x.w, ...f.patch }, kept = x.kept.filter((o) => !drop.includes(o.crn)), y = { ...x, w, kept }, z = build({ D: x.D, state: x.state, wishes: w, keep: kept.map((o) => o.crn), skip: x.kept.filter((o) => f.label.startsWith('Do not') && drop.includes(o.crn)).map((o) => o.g) }); assert.ok(z.r, `${at} ${f.label}`); check(y, z.r, `${at} ${f.label}`); }
  } assert.ok(yes > 150 && no > 100, `${yes} ${no}`);
});
test('"Show another" goes through every set of courses once, and ends only when none is left', () => {
  let n = 0; for (let i = 0; i < 60; i++) {
    const x = chance(usable, 9), all = new Set(), key = (l) => [...new Set(l.map((o) => o.g))].sort().join(); every(x.D, x.kept, x.l, x.work, (s) => { all.add(key([...x.kept, ...s])); return all.size > 60; }); if (all.size > 60) continue;
    const seen = [], got = new Set(); for (;;) { const { r } = build({ D: x.D, state: x.state, wishes: x.w, keep: x.kept.map((o) => o.crn), seen }); if (!r) break; seen.push(r); const k = key(of(x.D, r.crns)); assert.ok(!got.has(k), 'the same one twice'); got.add(k); } assert.deepEqual([...got].sort(), [...all].sort()); n += got.size;
  } assert.ok(n > 60, `${n}`);
});
test('a saved schedule is not offered', () => { const s = student(1), a = build({ D: real, state: s }).r, b = build({ D: real, state: s, never: [a.crns] }).r; assert.notDeepEqual(b.courses, a.courses); });
test('"No class here is in Tax" is said exactly when trying everything finds none', () => {
  const S = makeSearch(real); let gone = 0, there = 0; for (let i = 0; i < 120; i++) {
    const x = chance(usable, i % 3 ? 10 + rnd(10) : 0), key = some(DOMAINS, 1)[0][0], [t] = topicsOf([key], { D: real, S }), topics = [{ ...t, crns: t.crns.filter((c) => x.D.offering.has(`${N}-${c}`)) }], { r } = build({ D: x.D, state: x.state, wishes: x.w, keep: x.kept.map((o) => o.crn), topics }); if (!r) continue; const l = x.D.byTerm.get(N).filter(addable(x.D, x.state, x.w, topics[0].crns)).filter((o) => !siblingOf(o.g, x.kept.map((k) => k.g), x.D));
    const fits = every(x.D, x.kept, l, x.work, (s) => s.some((o) => topics[0].crns.includes(o.crn))), its = of(x.D, r.crns).some((o) => topics[0].crns.includes(o.crn) && !x.kept.some((k) => k.crn === o.crn)); assert.equal(its, fits, `${i} ${key}`); assert.equal(r.none.length, fits ? 0 : 1); assert.equal(r.notes.includes(`No class here is in ${t.word}.`), !fits); fits ? there++ : gone++;
  } assert.ok(gone > 10 && there > 10, `${gone} ${there}`);
});

test('units of a journal or of research with a professor count toward the limits, and it says so', () => {
  const s = student(2, { plan: { [N]: [{ g: null, custom: 'Supervised research', kind: 'research', u: 4 }] } }), { r } = build({ D: real, state: s }), u = of(real, r.crns).reduce((k, o) => k + o.u, 0);
  assert.equal(r.units, u + 4); assert.ok(r.units <= RULES.max); assert.match(r.notes[0], /^Counts 4 units of Supervised research from My plan\.$/); assert.equal(isFull([], s, real), false); s.plan[N][0].u = RULES.max; const x = build({ D: real, state: s }); assert.equal(x.r, null); assert.match(x.lead, /^You already have 16 units, so nothing fits/);
});
test('Criminal Law is found by its id, whatever the catalog marks', () => {
  const D = indexCore({ ...core, offerings: core.offerings.map((o) => ({ ...o, req: o.req.filter((k) => k !== 'crim') })) }), s = student(1), { r } = build({ D, state: s }); assert.ok(of(D, r.crns).some((o) => o.g === CRIM)); assert.equal(needsCrim(r, { D, state: s }), false); assert.equal(needsCrim({ crns: [] }, { D, state: s }), true);
  const id = indexCore({ ...core, offerings: core.offerings.map((o) => (o.g === CRIM && o.t === N ? { ...o, g: 'evidence' } : o)) }); assert.ok(of(id, build({ D: id, state: s }).r.crns).some((o) => o.req.includes('crim')), 'and by the mark when no class has the id');
});
test('the last term says what is still missing to graduate, by the count of the Schedule page, and meets what it can', () => {
  const s = student(3, { profile: { ...student(3).profile, credit: { units: 70, asOf: N, crim: 1 } } }); assert.equal(standing(s, real).ahead, 1); const { r } = build({ D: real, state: s }), line = openNeeds({ ...s, ...onIt(r.crns) }, real).map((x) => x.before + (x.text ?? '')).join('').trim();
  assert.match(line, /^To graduate this term you still need /); assert.ok(r.notes.includes(line)); const earlier = build({ D: real, state: student(2) }).r; assert.ok(!earlier.notes.some((t) => /To graduate this term/.test(t)));
  const keys = r.meets.map((m) => m.key); assert.ok(keys.includes('pr') && keys.includes('ccc'), keys.join());
});
test('a 1L gets Criminal Law, nine graded units, about four classes and no day that is too long; a 2L and a 3L something too', () => {
  const s = student(1), seen = []; assert.ok(standing(s, real).second); for (let i = 0; i < 6; i++) { const { r } = build({ D: real, state: s, seen }), os = of(real, r.crns); seen.push(r); assert.ok(os.some((o) => o.g === CRIM)); assert.ok(os.filter((o) => o.gm === 1 || o.gm === 2).reduce((k, o) => k + o.u, 0) >= RULES.graded2); assert.ok(os.length <= 5); assert.ok(r.units <= 15);
    for (const d of [1, 2, 3, 4, 5]) assert.ok(os.flatMap((o) => o.m).filter((m) => m[0] === d).reduce((k, m) => k + m[2] - m[1], 0) <= 420, 'seven hours at most'); }
  for (const year of [2, 3]) assert.ok(build({ D: real, state: student(year) }).r); assert.ok(standing(student(2), real).unknown, 'an empty record is said to be unknown'); assert.ok(!standing(student(2), real).needs.some((x) => x.key === 'crim'));
});
test('a class that needs an earlier one, permission or an application is never added by itself', () => {
  for (const year of [1, 2, 3]) for (const seen = []; seen.length < 12;) { const s = student(year), { r } = build({ D: real, state: s, seen }); seen.push(r); for (const o of of(real, r.crns)) { assert.ok(!['permission', 'clinic'].includes(o.en) && !o.hid && !o.yl, o.title); assert.deepEqual(missingPre(o, s, real), [], o.title); } }
});
test('what the student planned comes first, a clinic with its other half, and a class one must ask for is counted as not sure', { skip: !known }, () => {
  const c = now.find((o) => o.en === 'clinic' && o.pair?.length === 1 && !o.hid && !/advanced|fieldwork/i.test(o.title) && !real.group.get(o.g).yl && o.m.length && !missingPre(o, student(2), real).length), s = student(2, { interest: { [c.g]: 'want' } }), { r } = build({ D: real, state: s }); assert.ok(r.crns.includes(c.crn) && r.crns.includes(c.pair[0]), c.title); assert.ok(r.sure < r.units); assert.ok(r.notes.some((t) => /^Only \d+ units if you do not get /.test(t)));
  assert.ok(!build({ D: real, state: s, wishes: { closed: true } }).r.crns.includes(c.crn), 'not once bidding is over');
});
test('a waitlisted class may not come: the schedule stands without it where it can, and says so', { skip: !known }, () => {
  const il = now.find((o) => o.title === 'International Law'), s = student(2, { ...onIt([il.crn]), bids: { [N]: { status: { [il.crn]: 'wait' } } } }), { r } = build({ D: real, state: s, keep: [il.crn] }); assert.ok(r.sure >= RULES.min, `${r.sure}`); assert.ok(r.notes.includes(`Only ${r.sure} units if you do not get International Law.`));
});
test('two kept classes that clash are put to the student, and a kept class against a wish is named', () => {
  const [a, b] = usable.flatMap((x) => usable.filter((z) => z.g !== x.g && meet(x, z)).slice(0, 1).map((z) => [x, z]))[0], x = build({ D: real, state: blank(), keep: [a.crn, b.crn] }); assert.deepEqual([x.r, x.clash.a.crn, x.clash.b.crn], [null, a.crn, b.crn]);
  const ev = now.find((o) => o.title === 'Evidence'), off = [ev.m[0][0]], z = build({ D: real, state: blank(), keep: [ev.crn], wishes: { off } }); assert.equal(z.r, null); assert.match(z.why[0], /^Evidence meets on /); assert.ok(z.fixes.some((f) => f.drop) && z.fixes.some((f) => f.patch));
});
test('left out by hand: "nothing fits" offers them back only when that is enough', () => {
  const l = [CRIM, 'evidence', 'administrative-law', 'international-law'], D = catalog(now.filter((o) => l.includes(o.g))), all = D.groups.map((g) => g.id), x = build({ D, state: blank(), skip: all, left: all }); assert.equal(x.r, null); const can = !!build({ D, state: blank() }).r; assert.equal(x.fixes.some((f) => f.allow), can); assert.ok(can);
  assert.ok(!build({ D, state: blank(), wishes: { off: [1, 2, 3, 4, 5] }, skip: ['evidence'], left: ['evidence'] }).fixes.some((f) => f.allow));
});
test('the builder opens with the classes one has, and with other ways to build a term that is full', () => {
  const a = build({ D: real, state: student(1) }).r, full = student(1, onIt(a.crns)), x = openWith({ D: real, state: full, keep: a.crns, never: [a.crns] }); assert.ok(x.full); assert.ok(x.keep.length < a.crns.length); assert.ok(of(real, x.keep).every((o) => o.g === CRIM));
  const one = [a.crns[0]], y = openWith({ D: real, state: student(1, onIt(one)), keep: one }); assert.deepEqual(y, { keep: one, full: false }); const sure = { ...full, bids: { [N]: { status: { [a.crns.at(-1)]: 'in' } } } }; assert.ok(openWith({ D: real, state: sure, keep: a.crns, never: [a.crns] }).keep.includes(a.crns.at(-1)), 'a class they are in stays');
});
test('what it meets of the degree names each class once', () => {
  assert.equal(meetsLine([{ key: 'pr', text: 'professional responsibility', by: ['Human Rights'] }, { key: 'ccc', text: 'cross-cultural competency', by: ['Human Rights'] }, { key: 'exp', text: '3 of 6 experiential (hands-on) units', by: ['Negotiating'] }]), 'Meets professional responsibility and cross-cultural competency (Human Rights) and 3 of 6 experiential (hands-on) units (Negotiating).'); assert.equal(meetsLine([]), '');
  assert.deepEqual(build({ D: real, state: blank() }).r.meets, [], 'nothing of a student we do not know');
});
test('fast enough to follow every press', () => { const s = student(1), S = makeSearch(real), topics = topicsOf(DOMAINS.slice(0, 3).map(([k]) => k), { D: real, S }), t = cpu(); for (let i = 0; i < 10; i++) build({ D: real, state: s, topics, wishes: { off: [5] } }); const ms = (cpu() - t) / 10; assert.ok(ms < 400, `${ms} ms`); });
