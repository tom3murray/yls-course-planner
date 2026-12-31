import test from 'node:test'; import assert from 'node:assert/strict';
import { NONE, cleanFilters, keeps, sortOffers, activeFilters, unitRule } from '../../site/js/views/next.js';
const o = (x) => ({ id: x.crn, t: '202701', sec: '01', g: x.crn, title: 'T' + x.crn, prof: ['Ann Lee'], u: 3, en: 'open', ev: 'Exam Required', gm: 1, hl: 2, cap: 100, req: [], m: [[1, 600, 700]], ...x });
const f = (x) => ({ ...NONE, ...x });
test('defaults hide first-term and "no" courses unless picked', () => {
  const a = o({ crn: '1', req: ['first'] }), b = o({ crn: '2' });
  assert.equal(keeps(a, NONE), false); assert.equal(keeps(a, f({ first: true })), true); assert.equal(keeps(a, NONE, { picks: [a] }), true);
  assert.equal(keeps(b, NONE, { interest: { 2: 'no' } }), false); assert.equal(keeps(b, f({ no: true }), { interest: { 2: 'no' } }), true);
});
test('days, time window and fit', () => {
  const a = o({ crn: '1', m: [[1, 600, 700], [3, 600, 700]] }), none = o({ crn: '2', m: [] }), b = o({ crn: '3', m: [[1, 650, 750]] });
  assert.equal(keeps(a, f({ days: [1] })), false); assert.equal(keeps(a, f({ days: [1, 3] })), true); assert.equal(keeps(none, f({ days: [1] })), false);
  assert.equal(keeps(a, f({ from: 660 })), false); assert.equal(keeps(a, f({ from: 600, to: 700 })), true); assert.equal(keeps(a, f({ to: 690 })), false);
  assert.equal(keeps(b, f({ fit: true }), { picks: [a] }), false); assert.equal(keeps(a, f({ fit: true }), { picks: [a] }), true); assert.equal(keeps(none, f({ fit: true }), { picks: [a] }), true);
});
test('units, work and Honors cap', () => {
  const v = o({ crn: '1', u: 2, u2: 4 }); assert.equal(keeps(v, f({ units: [3] })), true); assert.equal(keeps(v, f({ units: [5] })), false); assert.equal(keeps(o({ crn: '2', u: 0.5 }), f({ units: [1] })), true);
  const opt = o({ crn: '3', ev: 'Exam with Paper Option' }), both = o({ crn: '4', ev: 'Exam and Paper Required' }), p = o({ crn: '5', ev: 'Paper Required', cap: 12 });
  assert.deepEqual([opt, both, p].map((x) => keeps(x, f({ work: 'exam' }))), [true, true, false]); assert.deepEqual([opt, both, p].map((x) => keeps(x, f({ work: 'noexam' }))), [true, false, true]);
  assert.equal(keeps(p, f({ nocap: true })), true); assert.equal(keeps(opt, f({ nocap: true })), false);
});
test('sorting', () => {
  const l = [o({ crn: '1', title: 'B', u: 2, prof: ['Zed Abel'] }), o({ crn: '2', title: 'A', m: [], prof: ['Al Young'] }), o({ crn: '3', title: 'C', u: 2, m: [[1, 500, 600]], prof: ['Bo Cole Jr.'] })], s = (k, i) => sortOffers(l, k, i).map((x) => x.title).join('');
  assert.equal(s('title'), 'ABC'); assert.equal(s('time'), 'CBA'); assert.equal(s('units'), 'ABC'); assert.equal(s('prof'), 'BCA'); assert.equal(s('interest', { 3: 'must' }), 'CAB');
});
test('chips remove exactly their filter; bad saved prefs are ignored', () => {
  const x = f({ en: ['open', 'clinic'], days: [3, 1] }), a = activeFilters(x); assert.deepEqual(a.map((y) => y.label), ['Only Mon, Wed', 'Open', 'Clinic / practicum']); assert.deepEqual(a[1].off, { en: ['clinic'] });
  assert.deepEqual(cleanFilters({ days: 'x', q: 5, fit: true, junk: 1 }), f({ fit: true }));
});
test('12 to 16 unit rule', () => {
  const r = (lo, hi) => unitRule({ lo, hi, count: 1 }); assert.match(r(10, 11).text, /at least 1 unit /); assert.equal(r(17, 18).ok, false); assert.equal(r(13, 15).ok, true); assert.match(r(11, 13).text, /higher/); assert.match(r(15, 17).text, /lower/);
});
