import test from 'node:test'; import assert from 'node:assert/strict';
import { LONG, longFilters, bucket } from '../../site/js/lib/longfilters.js';
import { useSizes } from '../../site/js/lib/sizes.js';
const D = { next: '202701', group: new Map() }, O = (t, crn, g, x) => ({ id: `${t}-${crn}`, t, crn, g, title: g, prof: [], u: 3, req: [], m: [], en: 'open', ev: '', cap: 60, ...x });
const row = (id, off, x = {}) => { const g = { id, title: x.title ?? id, off, fc: x.fc }; if (!x.gone) D.group.set(id, g); return { key: id, g, latest: off.at(-1), saysWork: off.findLast((o) => o.ev) ?? off.at(-1), terms: new Set(off.map((o) => o.t)), ...x }; };
const rows = [
  row('big', [O('202503', '1', 'big', { ev: 'Exam Required', u: 4 }), O('202701', '2', 'big', { ev: 'Exam Required', u: 4 })], { fc: { fall: 0.8, spring: 0.8 } }),
  row('mid', [O('202503', '3', 'mid', { ev: 'Exam with Paper Option', req: ['pr'], u: 2, u2: 3 })], { fc: { fall: 0.6, spring: 0.1 } }),
  row('new', [O('202701', '4', 'new', { ev: 'Paper Required' })]), row('tiny', [O('202701', '5', 'tiny', { cap: 12, u: 1 })], { title: 'Reading Group: Tiny' }),
  row('first', [O('202603', '6', 'first', { req: ['first'] })], { first: true }),
  row('old', [{ t: '200503', g: 'old', title: 'Old Clinic', prof: [], req: [], ev: undefined, past: true }], { gone: true, title: 'Old Clinic' }),
];
useSizes({ 202503: { 1: [90, 100], 3: [40, 60] }, 202603: { 6: [70, 70] } });
const plan = { big: { term: '202703' }, mid: { room: true, rank: 1 }, first: { term: '202603', taken: true } }, F = longFilters({ D, state: {}, falls: ['200503', '202303', '202503'], where: (g) => plan[g] ?? null });
const ids = (f, all) => { const { yes, maybe } = F.pick(rows, { ...LONG, ...f }, all); return [yes, maybe].map((l) => l.map((r) => r.key).join(' ')); };
test.after(() => useSizes(null));
test('size groups', () => assert.deepEqual([1, 15, 16, 40, 41, 80, 81].map(bucket), ['small', 'small', 'mid', 'mid', 'large', 'large', 'huge']));
test('no filter: every course but the assigned first-term ones, which a search finds', () => { assert.deepEqual(ids({}), ['big mid new tiny old', '']); assert.deepEqual(ids({}, true), ['big mid new tiny first old', '']); });
test('my plan: in it (also taken), if there is room, not in it', () => { assert.deepEqual(ids({ plan: 'in' }), ['big first', '']); assert.deepEqual(ids({ plan: 'room' }), ['mid', '']); assert.deepEqual(ids({ plan: 'out' }), ['new tiny old', '']); });
test('what the record does not say is kept apart, never hidden', () => {
  assert.deepEqual(ids({ size: 'huge' }), ['big', 'new old']); assert.deepEqual(ids({ size: 'small' }), ['tiny', 'new old']); assert.deepEqual(ids({ work: 'paper' }), ['mid new', 'old']);
  assert.deepEqual(ids({ req: 'pr' }), ['mid', 'old']); assert.deepEqual(ids({ units: '4' }), ['big', 'old']); assert.deepEqual(ids({ size: 'huge', when: 'next' }), ['big', 'new'], 'what another filter rules out stays out');
});
test('when, kind, units and offered since', () => {
  assert.deepEqual(ids({ when: 'next' })[0], 'big new tiny'); assert.deepEqual(ids({ when: 'fall' }), ['big mid', '']); assert.deepEqual(ids({ when: 'spring' }), ['big', '']);
  assert.equal(ids({ kind: 'rg' })[0], 'tiny'); assert.equal(ids({ kind: 'clinic' })[0], 'old'); assert.equal(ids({ units: '3' })[0], 'mid new'); assert.equal(ids({ since: '202503' })[0], 'big mid new tiny');
});
test('the number beside a choice is what the choice gives', () => {
  for (const f of [{}, { plan: 'in' }, { size: 'huge' }, { work: 'paper', when: 'next' }]) for (const all of [false, true]) {
    const n = F.tally(rows, { ...LONG, ...f }, all); for (const [k, v] of Object.entries({ plan: 'in', req: 'pr', when: 'fall', kind: 'clinic', size: 'small', units: '3', work: 'paper', since: '202303' })) assert.equal(n[k][v] ?? 0, F.pick(rows, { ...LONG, ...f, [k]: v }, all).yes.length, `${JSON.stringify(f)} ${k}`);
  }
});
