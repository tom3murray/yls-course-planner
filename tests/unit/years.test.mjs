import test from 'node:test'; import assert from 'node:assert/strict';
import { termWords } from '../../site/js/components/years.js';
test('the marks of the time line in words: long runs of years are shortened, falls and springs apart', () => {
  assert.equal(termWords(['200103', '200303', '200403', '200503', '201201', '202403', '202503']), 'Fall 2001, 2003 to 2005, 2024, 2025. Spring 2012');
  assert.equal(termWords(['202701']), 'Spring 2027');
});
