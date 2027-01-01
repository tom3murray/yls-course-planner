import test from 'node:test'; import assert from 'node:assert/strict';
import { barLine, expectWords } from '../../site/js/views/courses.js'; import { runsWords } from '../../site/js/lib/regular.js';
import { enrollHow } from '../../site/js/components/offer.js';
const codes = ['202303', '202401', '202403', '202501', '202503', '202601', '202603', '202701'];
test('the schedule bar says where you stand', () => {
  assert.equal(barLine({ lo: 13, hi: 13, count: 4 }, 'Schedule A'), 'Schedule A: 13 units in 4 classes'); assert.equal(barLine({ lo: 1, hi: 1, count: 1 }), '1 unit of at least 12');
  assert.equal(barLine({ lo: 9, hi: 11, count: 3 }, 'Light'), 'Light: 9 to 11 units of at least 12'); assert.equal(barLine({ lo: 0, hi: 0, count: 0 }, 'Schedule A'), 'Schedule A: no classes yet');
});
test('when to expect a course: a posted class is a fact, the rest is our estimate', () => {
  const D = { next: '202701', terms: codes.map((code) => ({ code })), term: new Map(codes.map((code) => [code, {}])) }, on = new Set(['202503']);
  assert.deepEqual(expectWords({ fc: { fall: 1 }, off: [{ t: '202603', prof: ['Akhil Reed Amar'] }, { t: '202701', prof: ['Garrett West'] }] }, new Set(['202701']), D), ['Spring 2027', '']); assert.deepEqual(expectWords({ fc: { fall: 0.2, spring: 0.7 } }, on, D), ['Likely Spring 2028', 'our estimate']);
  assert.deepEqual(expectWords({ fc: { fall: 0.3, spring: 0.1 } }, on, D), ['Possible Fall 2027', 'our estimate']); assert.deepEqual(expectWords({}, on, D), ['Not expected soon', 'our estimate']);
  const both = { fc: { fall: 0.8, spring: 0.8 } }; assert.equal(expectWords(both, on, D, 'spring')[0], 'Likely Spring 2028'); assert.deepEqual(expectWords(both, new Set(['202701']), D, 'fall'), ['Spring 2027', 'likely Fall 2027, our estimate']);
  const two = (...t) => ({ fc: { fall: 0.05, spring: 0.32 }, off: t.map((x) => ({ t: x, prof: [] })) }); assert.deepEqual(expectWords(two('202501', '202701'), new Set(['202701']), D, 'spring'), ['Spring 2027', 'may skip Spring 2028, our estimate'], 'not possible in the year it would skip'); assert.equal(expectWords(two('202401', '202601'), on, D, 'spring')[0], 'Possible Spring 2028');
});
test('how it has run, plainly', () => {
  const D = { terms: codes.map((code) => ({ code })) }, g = (...t) => ({ off: t.map((x) => ({ t: x })) });
  assert.equal(runsWords(g(...codes), D), 'Every fall and spring'); assert.equal(runsWords(g('202303', '202403', '202603'), D), '3 of 4 falls'); assert.equal(runsWords(g('202403'), D), 'Once, in Fall 2024'); assert.equal(runsWords(g('202501', '202701'), D), 'Spring 2025 and 2027'); assert.equal(runsWords(g('202303', '202403', '202501', '202701'), D), '2 of 4 falls, 2 of 4 springs');
});
test('how to enroll, short enough for a table', () => {
  assert.equal(enrollHow({ en: 'limited' }), 'Limited seats'); assert.equal(enrollHow({ en: 'clinic' }, 'Permission of the instructor required. Students should submit a brief statement of interest.'), 'Permission and application');
  assert.equal(enrollHow({ en: 'clinic' }, 'Permission of the instructor required.'), 'Permission'); assert.equal(enrollHow({ en: 'clinic' }, 'A clinic.'), 'Ask the clinic'); assert.equal(enrollHow({ en: 'clinic' }), 'Clinic');
});
