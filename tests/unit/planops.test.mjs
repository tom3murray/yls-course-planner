import test from 'node:test'; import assert from 'node:assert/strict';
import { indexCore } from '../../site/js/lib/data.js'; import { blank } from '../../site/js/lib/store.js'; import * as P from '../../site/js/lib/planops.js';
const T = (code) => ({ code, label: code, season: code.endsWith('03') ? 'fall' : 'spring', year: +code.slice(0, 4) });
const O = (t, crn, g, x = {}) => ({ id: t + '-' + crn, t, crn, g, title: g, prof: ['A B'], u: 3, req: [], m: [], ...x });
const off = [O('202603', '1', 'constitutional-law-i', { u: 4, req: ['first'] }), O('202603', '2', 'fallonly'), O('202701', '3', 'springy', { u: 2, u2: 4 }), O('202701', '4', 'biz'), O('202701', '5', 'biz', { u: 4 })];
const G = (id, fall, spring) => ({ id, title: id, offered: off.filter((o) => o.g === id).map((o) => o.id), fc: { fall, spring } });
const D = indexCore({ next: '202701', terms: [T('202603'), T('202701')], offerings: off, groups: [G('constitutional-law-i', .8, .03), G('fallonly', .8, .03), G('springy', .03, .8), G('biz', .8, .8)], profs: [] });
const terms = ['202603', '202701', '202703', '202801', '202803', '202901'];
const state = (x) => ({ ...blank(), profile: { start: '202603', grad: '202901', joint: false }, ...x });

test('class years come from the next term', () => {
  assert.deepEqual(P.classChoices('202701').map((c) => [c.label, c.start, c.grad]), [['1L', '202603', '202901'], ['2L', '202503', '202801'], ['3L', '202403', '202701']]);
  assert.equal(P.classChoices('202703')[0].start, '202703');
  assert.deepEqual(P.yearsOf(terms).map((y) => [y.label, y.terms.length]), [['1L', 2], ['2L', 2], ['3L', 2]]);
  assert.equal(P.yearsOf(terms.slice(2), true)[0].label, '2L');
});
test('posted terms use the listing, later terms an estimate', () => {
  assert.equal(P.status({ g: 'springy' }, '202701', terms, D).k, 'listed');
  const n = P.status({ g: 'fallonly' }, '202701', terms, D); assert.equal(n.k, 'notlisted'); assert.equal(n.to, '202703');
  const e = P.status({ g: 'springy' }, '202703', terms, D); assert.equal(e.k, 'estimate'); assert.equal(e.to, '202801'); assert.match(e.warn, /spring, not fall/);
  assert.equal(P.status({ g: 'biz' }, '202703', terms, D).ok, true);
});
test('units respect the range and the chosen section', () => {
  assert.equal(P.unitsOf({ g: 'springy' }, '202701', D).v, 2); assert.equal(P.unitsOf({ g: 'springy', u: 9 }, '202701', D).v, 4);
  assert.equal(P.unitsOf({ g: 'biz', crn: '5' }, '202701', D).v, 4); assert.equal(P.unitsOf({ g: null, custom: 'x', u: 3 }, '202703', D).v, 3);
});
test('moving drops the old section and picks a lone new one', () => {
  const s = state({ plan: { 202701: [{ g: 'springy', crn: '3', tag: 'sp' }], 202703: [{ g: 'biz' }] } });
  P.move(s, '202701', 0, '202801', D); assert.deepEqual(s.plan['202801'], [{ g: 'springy', tag: 'sp' }]);
  P.move(s, '202801', 0, '202701', D); assert.deepEqual(s.plan['202701'], [{ g: 'springy', tag: 'sp', crn: '3' }]);
});
test('sync with the schedule works both ways and keeps own items', () => {
  const mine = [{ g: 'biz', tag: 'sp' }, { g: null, custom: 'Journal', u: 1 }, { g: 'fallonly' }];
  const d = P.syncDiff(mine, ['3', '5'], '202701', D); assert.equal(d.same, false); assert.equal(d.unchosen.length, 2);
  const p = P.planFromSchedule(mine, ['3', '5'], '202701', D); assert.deepEqual(p, [{ g: 'springy', crn: '3' }, { g: 'biz', tag: 'sp', crn: '5' }, { g: null, custom: 'Journal', u: 1 }]);
  assert.equal(P.syncDiff(p, ['5', '3'], '202701', D).same, true); assert.deepEqual(P.scheduleFromPlan(p, '202701', D), ['3', '5']);
});
test('shelf suggests a good term and skips placed courses', () => {
  const s = state({ interest: { springy: 'must', fallonly: 'want', biz: 'maybe' }, plan: { 202703: [{ g: 'fallonly' }] } });
  const r = P.shelf(s, terms, D); assert.deepEqual(r.map((x) => x.g), ['springy']); assert.equal(r[0].best.t, '202701');
  assert.equal(P.bestTerm('fallonly', s, terms, D).t, '202703');
});
test('picker ranks interest and season, hides first-term courses and "no"', () => {
  const r = P.rankFor('202703', state({ interest: { biz: 'must' } }), D).map((x) => x.g.id); assert.equal(r[0], 'biz'); assert.ok(!r.includes('constitutional-law-i')); assert.ok(!r.includes('springy'));
});
test('unit warnings', () => {
  const s = state({}); assert.equal(P.termWarnings([{ g: 'biz' }], '202703', s, D).length, 1); assert.equal(P.termWarnings([], '202703', s, D).length, 0);
  assert.match(P.termWarnings([{ g: null, custom: 'x', u: 17 }], '202703', s, D)[0], /over/); assert.equal(P.termWarnings([{ g: null, custom: 'x', u: 17 }], '202603', s, D).length, 0);
});

test('units prefer the listing of that term, and a choice of sections gives a range', () => {
  const o = [O('202603', '1', 'g', { u: 3 }), O('202701', '2', 'g', { u: 4 }), O('202701', '3', 'g', { u: 5 })], E = indexCore({ next: '202701', terms: [T('202603'), T('202701')], offerings: o, profs: [], groups: [{ id: 'g', title: 'g', offered: o.map((x) => x.id) }] });
  assert.equal(P.unitsOf({ g: 'g' }, '202603', E).v, 3); const u = P.unitsOf({ g: 'g' }, '202701', E); assert.deepEqual([u.v, u.max], [4, 5]); const s = state({ plan: { 202701: [{ g: 'g' }, { g: null, custom: 'x', u: 4 }] } }); assert.equal(P.termUnits(s, '202701', E).text, '8–9 units'); assert.equal(P.rangeText(1), '1 unit');
});
