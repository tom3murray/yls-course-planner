import test from 'node:test'; import assert from 'node:assert/strict';
import { termWords, sizeList } from '../../site/js/components/years.js';
import { patternText } from '../../site/js/views/course.js'; import { sizeText } from '../../site/js/lib/usual.js'; import { useSizes } from '../../site/js/lib/sizes.js';
test('the marks of the time line in words: long runs of years are shortened, falls and springs apart', () => {
  assert.equal(termWords(['200103', '200303', '200403', '200503', '201201', '202403', '202503']), 'Fall 2001, 2003 to 2005, 2024, 2025. Spring 2012');
  assert.equal(termWords(['202701']), 'Spring 2027');
});
test('class size on a course page: by professor when that is what decides it, one range otherwise', () => {
  const o = (t, prof) => ({ id: t + prof, t, crn: t + prof[0], g: 'x', prof: [prof], req: [], sec: '01' }), g = { id: 'x', off: [o('202503', 'Ann Big'), o('202601', 'Bo Small'), o('202603', 'Ann Big')] };
  const D = { next: '202701', terms: ['202503', '202601', '202603', '202701'].map((code) => ({ code })), profs: [], group: new Map([['x', g]]) }, put = (a, b, c) => useSizes({ 202503: { '202503A': [a, 0] }, 202601: { '202601B': [b, 0] }, 202603: { '202603A': [c, 0] } });
  put(110, 20, 121); assert.equal(sizeText(g, D), '20 to 121 enrolled in a class since Fall 2025: 110 to 121 with Big, 20 with Small.');
  put(30, 28, 35); assert.equal(sizeText(g, D), '28 to 35 enrolled in a class since Fall 2025.');
  useSizes({}); assert.equal(sizeText(g, D), ''); useSizes(null);
  assert.equal(patternText(g, D), 'Offered in 3 of the last 4 terms.'); assert.equal(patternText({ off: [{ t: '202701' }] }, D), 'Offered in Spring 2027, for the first time in 4 terms.');
  assert.equal(sizeList({ 202503: [110], 202601: [20, 22] }), 'Enrolled: 110 in Fall 2025, 20 and 22 in Spring 2026.');
});
