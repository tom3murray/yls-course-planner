// All names and scores in these tests are invented.
import test from 'node:test';
import assert from 'node:assert/strict';
import { indexCore } from '../../site/js/lib/data.js';
import * as ev from '../../site/js/lib/evals.js';

const off = (crn, t) => ({ id: t + '-' + crn, t, crn, g: 'teapots', prof: ['Test Alpha'] });
const offerings = [off('90001', '202603'), off('90002', '202603'), off('90009', '202701')];
const D = indexCore({ next: '202701', terms: [{ code: '202603' }, { code: '202701' }], offerings,
  groups: [{ id: 'teapots', title: 'Invented Law of Teapots', offered: offerings.map((o) => o.id) }],
  profs: [{ id: 'test-alpha', name: 'Test Alpha', offered: offerings.map((o) => o.id) }] });
// What an earlier version of this site stored in a student's browser.
const rows = [['90001', '202603', 4, 80, 4, 2, 10], ['90002', '202603', 5, 100, 5, 4, 30], ['80001', '201003', 3, 60, 3, null, 0]].map(([crn, term, rating, rec, value, work, n]) => ({ crn, term, rating, rec, value, work, n, title: 'Invented Law of Teapots', instr: 'Alpha, Test' }));

test('ratings a student loaded before still show, with their averages, and can be deleted', async () => {
  ev.useData(D, rows); assert.deepEqual(ev.evalsInfo(), { total: 3, matched: 2, older: 1 });
  assert.deepEqual(ev.evalFor(offerings[0]), { rating: 4, rec: 80, work: 2, value: 4, n: 10 });
  assert.equal(ev.evalFor(offerings[2]), null);
  const a = ev.evalForProfCourse('test-alpha', 'teapots');
  assert.equal(a.n, 40); assert.equal(a.work, 3.5); assert.equal(a.rating, (40 + 150 + 3) / 41);
  assert.equal(ev.evalForProf('test-alpha').n, 40);
  await ev.removeEvals();
  assert.equal(ev.evalsLoaded(), false); assert.equal(ev.evalsInfo(), null); assert.equal(ev.evalFor(offerings[0]), null);
});
