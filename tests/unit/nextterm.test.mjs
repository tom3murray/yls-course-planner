// When the site moves on to the following semester: once most of it is posted, never during add/drop, and never back.
import test from 'node:test'; import assert from 'node:assert/strict'; import { chooseNext } from '../../scripts/nextterm.mjs';
const T = (term, n) => ({ term, label: term, n }), past = [T('202501', 180), T('202503', 160), T('202601', 185), T('202603', 165)], CAL = { 202701: { end: '2027-04-26', adddrop: ['2027-01-14', '2027-01-26'] }, 202703: { end: '2027-11-30', adddrop: ['2027-08-24', '2027-09-03'] } };
const at = (day, l, was = '202701', cal = CAL) => chooseNext([...past, T('202701', 179), ...l], cal, was, day);
test('an ordinary year: fall is posted in June, spring in October', () => {
  assert.equal(at('2027-05-30', []).next, '202701'); assert.equal(at('2027-06-02', [T('202703', 158)]).next, '202703');
  const fall = [T('202703', 158)]; assert.equal(at('2027-10-10', [...fall, T('202801', 40)], '202703').next, '202703'); assert.deepEqual(at('2027-10-10', [...fall, T('202801', 40)], '202703').posting, [{ code: '202801', label: '202801', count: 40 }]);
  assert.equal(at('2027-10-15', [...fall, T('202801', 170)], '202703').next, '202801');
});
test('never while classes can still be added or dropped', () => {
  const r = at('2027-09-01', [T('202703', 158), T('202801', 170)], '202703'); assert.equal(r.next, '202703'); assert.deepEqual(r.posting, [{ code: '202801', label: '202801', count: 170, from: '2027-09-03' }]); assert.ok(!r.use.includes('202801'));
  assert.equal(at('2027-09-04', [T('202703', 158), T('202801', 170)], '202703').next, '202801'); assert.equal(at('2031-09-01', [T('202703', 158), T('202801', 170)], '202703', {}).next, '202801', 'long ago, without a calendar');
});
test('never back, and no flicker while a term is being posted or taken down', () => {
  let was = '202701'; const seen = []; for (const n of [0, 12, 70, 99, 60, 110, 90, 20, 0, 150]) { was = at('2027-04-10', n ? [T('202703', n)] : [], was).next; seen.push(was); }
  assert.deepEqual(seen, ['202701', '202701', '202701', '202701', '202701', '202703', '202703', '202703', '202701', '202703']); // gone altogether is gone; the reader keeps its stored copy long before that (judge.mjs)
});
test('a small term counts once the one before it is over', () => { assert.equal(at('2027-04-20', [T('202703', 80)]).next, '202701'); assert.equal(at('2027-05-01', [T('202703', 80)]).next, '202703'); });
test('two terms posted together never skip one, and a term that is missing is not jumped over', () => {
  const both = at('2027-07-10', [T('202703', 158), T('202801', 170)]); assert.equal(both.next, '202703'); assert.deepEqual(both.posting.map((t) => [t.code, t.from]), [['202801', '2027-09-03']]);
  assert.equal(at('2027-07-10', [T('202801', 170)]).next, '202701'); assert.equal(at('2027-07-10', [T('202801', 170)]).posting[0].code, '202801');
  const three = at('2027-10-15', [T('202703', 158), T('202801', 170), T('202803', 160)], '202703'); assert.equal(three.next, '202801'); assert.deepEqual(three.posting.map((t) => [t.code, t.from]), [['202803', '2028-01-31']]);
  assert.equal(at('2027-10-15', [T('202703', 158), T('202801', 170), T('202803', 160)], '202803').next, '202803', 'never back');
});
test('a term of half the usual size is planned before its bidding starts', () => {
  const E = { 202601: { bidding: ['2025-10-23', '2025-10-30'] } }, go = (day, e) => chooseNext([...past, T('202701', 179), T('202703', 158), T('202801', 85)], CAL, '202703', day, e).next;
  assert.equal(go('2027-10-01', E), '202703'); assert.equal(go('2027-10-09', E), '202801'); assert.equal(go('2027-10-09', { ...E, 202801: { bidding: ['2027-11-04', '2027-11-11'] } }), '202703', 'the official day wins'); assert.equal(go('2027-10-09', {}), '202703');
});
test('summer is announced, never planned', () => { const r = at('2027-05-01', [T('202702', 60)]); assert.equal(r.next, '202701'); assert.equal(r.posting[0].code, '202702'); });
test('a fresh copy, which knows nothing of before, decides the same', () => assert.equal(at('2027-10-15', [T('202703', 158), T('202801', 170)], null).next, '202801'));
