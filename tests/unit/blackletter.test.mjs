import test from 'node:test'; import assert from 'node:assert/strict';
import { isBlackLetter, setBlackLetter, balance } from '../../site/js/lib/blackletter.js';
import { blank } from '../../site/js/lib/store.js';
const g = (title, off = {}) => ({ id: title, title, off: [{ ev: 'Paper Required', u: 2, en: 'limited', ...off }] });
const big = { ev: 'Exam Required', u: 3, en: 'open', cap: 100 };

test('curated list and heuristic', () => {
  for (const t of ['Evidence', 'Business Organizations', 'Federal Courts', 'Criminal Procedure: Adjudication']) assert.equal(isBlackLetter(g(t), blank()).v, true, t);
  for (const t of ['Reading Group: Evidence', 'Advanced Antitrust', 'Antitrust and Democracy']) assert.equal(isBlackLetter(g(t), blank()).v, false, t);
  assert.equal(isBlackLetter(g('Education Law', big), blank()).v, true);
  assert.equal(isBlackLetter(g('Financial Accounting', big), blank()).v, false);
});
test('override and balance', () => {
  const s = blank(), store = { update: (_, fn) => fn(s) };
  setBlackLetter(store, 'Evidence', false);
  assert.deepEqual(isBlackLetter(g('Evidence'), s), { v: false, why: 'You set this yourself.', userSet: true });
  setBlackLetter(store, 'Evidence', null); assert.equal(isBlackLetter(g('Evidence'), s).userSet, false);
  const b = balance([{ g: 'e', title: 'Evidence', t: '202701', gm: 1, ev: 'Exam Required', cap: 100, hl: 2 }, { g: 'x', title: 'Art Law', t: '202701', gm: 2, ev: 'Paper Required', cap: 12, hl: 2 }], s);
  assert.deepEqual([b.blackLetter, b.smallNoCap, b.graded, b.exams], [1, 1, 2, 1]);
});
