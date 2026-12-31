import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { clashesWith, conflicts, examIssues, examList, totals, freeDays, gaps } from '../../site/js/lib/schedule.js';

const o = (id, m = [], extra = {}) => ({ id, t: '202701', title: id, g: id, u: 3, m, ...extra });
const ex = (k, s, at, more = {}) => ({ ex: { k, d: k, s, ...(at ? { at } : {}), ...more } });

test('meetings that touch do not clash; overlapping ones do', () => {
  const a = o('a', [[1, 600, 720]]), b = o('b', [[1, 720, 780]]), c = o('c', [[1, 719, 800]]), d = o('d', [[2, 600, 720]]), y = o('y');
  assert.deepEqual(clashesWith(a, [a, b, d, y]), []);
  assert.deepEqual(clashesWith(a, [c]), [c]);
  assert.deepEqual(conflicts([a, b, c, d, y]).map(([x, z]) => x.id + z.id), ['ac', 'bc']);
});
test('sections in different terms never clash', () => {
  assert.equal(conflicts([o('a', [[1, 600, 720]]), o('b', [[1, 600, 720]], { t: '202603' })]).length, 0);
});
test('exam overlap, same day and back to back', () => {
  const a = o('a', [], ex('SE', '2027-05-03', 540)), b = o('b', [], ex('BS', '2027-05-03', 660, { h: 3 }));
  const c = o('c', [], ex('US', '2027-05-03', 840)), d = o('d', [], ex('SD', '2027-05-04', 1));
  const kinds = examIssues([a, b, c, d]).map((i) => i.k + ':' + i.a.id + i.b.id);
  assert.deepEqual(kinds, ['overlap:ab', 'sameday:ac', 'backtoback:ad', 'sameday:bc', 'backtoback:bd', 'backtoback:cd']);
});
test('self-scheduled windows never raise issues and lists sort by date', () => {
  const w = ['SS', 'RS', 'SB', 'SU'].map((k) => o(k, [], ex(k, '2027-05-03', 0, { e: '2027-05-14' })));
  const s = o('s', [], ex('SE', '2027-05-03', 540));
  assert.equal(examIssues([...w, s]).length, 0);
  assert.deepEqual(examList([o('late', [], ex('OR', '2027-05-09')), s, o('none')]).map((x) => x.o.id), ['s', 'late']);
});
test('totals, free days and gaps', () => {
  const list = [o('a', [[1, 600, 660], [3, 600, 660]], { u: 2, u2: 4, gm: 1, ev: 'Exam Required' }), o('b', [[1, 720, 780], [6, 600, 660]], { gm: 3, ev: 'Paper Required' })];
  const t = totals(list);
  assert.deepEqual([t.lo, t.hi, t.count, t.graded, t.exams, t.papers, [...t.days].sort()], [5, 7, 2, 1, 1, 1, [1, 3, 6]]);
  assert.deepEqual(freeDays(list), [2, 4, 5]);
  assert.deepEqual(gaps(list), [{ day: 1, start: 660, end: 720, minutes: 60 }]);
});
test('every exam kind in the data is handled', () => {
  const core = JSON.parse(readFileSync(new URL('../../site/data/core.json', import.meta.url)));
  const known = new Set(['SE', 'BS', 'US', 'SR', 'SS', 'RS', 'SB', 'SU', 'SD', 'OR']);
  assert.deepEqual([...new Set(core.offerings.filter((x) => x.ex && !known.has(x.ex.k)).map((x) => x.ex.k))], []);
});
