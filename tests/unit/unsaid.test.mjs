// What the catalog did not say, or said in new words, is never told as "no": no "no exam", no "open enrollment", no "1 paper".
import test from 'node:test'; import assert from 'node:assert/strict';
import { workWords, meets, units, ENROLL } from '../../site/js/lib/format.js'; import { workFor, worksOfTerm } from '../../site/js/lib/usual.js'; import { wayIn } from '../../site/js/lib/bids.js'; import { entryWord } from '../../site/js/lib/catches.js'; import { freshnessOf, indexCore } from '../../site/js/lib/data.js';
const T = '202701', cls = (x) => ({ t: T, crn: '1', g: 'g', title: 'G', prof: ['P'], u: 3, en: 'open', ev: 'Exam Required', req: [], m: [], gm: 1, hl: 0, ...x });
const world = (x) => indexCore({ next: T, terms: [{ code: T, label: 'Spring 2027' }], profs: [], offerings: [cls(x)], groups: [{ id: 'g', title: 'G' }] });
test('work that is not stated is neither an exam nor a paper', () => {
  assert.equal(workWords({ ev: 'Not stated' }), 'Exam or paper not stated'); assert.equal(workWords({ ev: 'Not stated', ex: ['2027-05-06'] }), 'Exam'); assert.equal(workWords({ ev: 'Oral assessment' }), 'Oral assessment');
  for (const ev of ['Not stated', 'Oral assessment']) { const D = world({ ev }), w = workFor(D.group.get('g'), D, { term: T }); assert.deepEqual([w.lo, w.hi], [0, 0]); assert.equal(w.text, workWords({ ev }).toLowerCase()); assert.equal(worksOfTerm([{ g: 'g' }], T, D), ''); }
});
test('a way in that is not stated gives no advice that could be wrong', () => {
  for (const en of ['Not stated', 'Registration by lottery']) { const D = world({ en }), o = D.offering.get(T + '-1'), text = wayIn(o, { D, today: '2026-11-01' }); assert.match(text, /YLS:Courses/); assert.doesNotMatch(text, /rank|add this class|on your list/i); assert.notEqual(entryWord(o), ENROLL.open); }
});
test('units and times that could not be read', () => { assert.match(units({ u: null }), /not stated/i); assert.match(meets([[0, 0, 0]]), /not clear/i); assert.doesNotMatch(meets([[0, 0, 0]]), /\d/); });
test('what is not known or missing in the coming term is said in one line on the pages', () => {
  const f = (x) => freshnessOf({ checkedAt: '2027-01-01T00:00:00Z', ...x }, Date.parse('2027-01-01T10:00:00Z')).kept; assert.equal(f({}), null);
  assert.equal(f({ unsaid: ['exam or paper'], left: 1 }), 'Not known for this term: exam or paper. One class of this term could not be read and is missing here.'); assert.match(f({ left: 3 }), /^3 classes .* are missing here\.$/);
});
