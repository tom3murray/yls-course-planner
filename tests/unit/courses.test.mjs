import test from 'node:test'; import assert from 'node:assert/strict';
import { barLine, ranWords, expectWords, runsWords } from '../../site/js/views/courses.js';
import { enrollHow } from '../../site/js/components/offer.js';
const codes = ['202303', '202401', '202403', '202501', '202503', '202601', '202603', '202701'], long = [...Array.from({ length: 22 }, (_, i) => [`${2001 + i}03`, `${2002 + i}01`]).flat(), ...codes];
test('the schedule bar says where you stand', () => {
  assert.equal(barLine({ lo: 13, hi: 13, count: 4 }, 'Schedule A'), 'Schedule A: 13 units in 4 classes'); assert.equal(barLine({ lo: 1, hi: 1, count: 1 }), '1 unit of at least 12');
  assert.equal(barLine({ lo: 9, hi: 11, count: 3 }, 'Light'), 'Light: 9 to 11 units of at least 12'); assert.equal(barLine({ lo: 0, hi: 0, count: 0 }, 'Schedule A'), 'Schedule A: no classes yet');
});
test('when a course has run: the coming term does not count yet', () => {
  assert.deepEqual(ranWords(new Set(['202303', '202503', '202701']), codes, '202701'), ['Fall 2025', '2 of the last 7 terms']);
  assert.deepEqual(ranWords(new Set(['202701']), codes, '202701'), ['', '']); assert.deepEqual(ranWords(new Set(['202401']), codes, '202701'), ['Spring 2024', 'once']);
  assert.deepEqual(ranWords(new Set(['200503', '200901', '201103']), long, '202701'), ['Fall 2011', '3 terms, from Fall 2005']); assert.deepEqual(ranWords(new Set(['200503', '202503', '202601']), long, '202701'), ['Spring 2026', '2 of the last 8 terms']);
});
test('when to expect a course: a posted class is a fact, the rest is our estimate', () => {
  const D = { next: '202701' }, on = new Set(['202503']);
  assert.deepEqual(expectWords({ fc: { fall: 1 }, off: [{ t: '202603', prof: ['Akhil Reed Amar'] }, { t: '202701', prof: ['Garrett West'] }] }, new Set(['202701']), D), ['Spring 2027', '']); assert.deepEqual(expectWords({ fc: { fall: 0.2, spring: 0.7 } }, on, D), ['Likely Spring 2028', 'our estimate']);
  assert.deepEqual(expectWords({ fc: { fall: 0.3, spring: 0.1 } }, on, D), ['Possible Fall 2027', 'our estimate']); assert.deepEqual(expectWords({}, on, D), ['Not expected soon', 'our estimate']);
  const both = { fc: { fall: 0.8, spring: 0.8 } }; assert.equal(expectWords(both, on, D, 'spring')[0], 'Likely Spring 2028'); assert.deepEqual(expectWords(both, new Set(['202701']), D, 'fall'), ['Spring 2027', 'likely Fall 2027, our estimate']);
});
test('how it has run, plainly', () => {
  const D = { terms: codes.map((code) => ({ code })) }, g = (...t) => ({ off: t.map((x) => ({ t: x })) });
  assert.equal(runsWords(g(...codes), D), 'Fall and spring, every year'); assert.equal(runsWords(g('202303', '202403', '202603'), D), '3 of the last 4 falls'); assert.equal(runsWords(g('202403'), D), 'Once, in Fall 2024');
});
test('how to enroll, short enough for a table', () => {
  assert.equal(enrollHow({ en: 'limited' }), 'Limited'); assert.equal(enrollHow({ en: 'clinic' }, 'Permission of the instructor required. Students should submit a brief statement of interest.'), 'Permission and application');
  assert.equal(enrollHow({ en: 'clinic' }, 'Permission of the instructor required.'), 'Permission'); assert.equal(enrollHow({ en: 'clinic' }, 'A clinic.'), 'See YLS:Courses'); assert.equal(enrollHow({ en: 'clinic' }), 'Clinic / practicum');
});
