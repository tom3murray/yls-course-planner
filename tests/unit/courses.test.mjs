import test from 'node:test'; import assert from 'node:assert/strict';
import { barLine } from '../../site/js/views/courses.js';
import { enrollHow } from '../../site/js/components/offer.js';
test('the schedule bar says where you stand', () => {
  assert.equal(barLine({ lo: 13, hi: 13, count: 4 }, 'Schedule A'), 'Schedule A: 13 units in 4 classes'); assert.equal(barLine({ lo: 1, hi: 1, count: 1 }), '1 unit of at least 12');
  assert.equal(barLine({ lo: 9, hi: 11, count: 3 }, 'Light'), 'Light: 9 to 11 units of at least 12'); assert.equal(barLine({ lo: 0, hi: 0, count: 0 }, 'Schedule A'), 'Schedule A: no classes yet');
});
test('how to enroll, short enough for a table', () => {
  assert.equal(enrollHow({ en: 'limited' }), 'Limited seats'); assert.equal(enrollHow({ en: 'clinic' }, 'Permission of the instructor required. Students should submit a brief statement of interest.'), 'Permission and application');
  assert.equal(enrollHow({ en: 'clinic' }, 'Permission of the instructor required.'), 'Permission'); assert.equal(enrollHow({ en: 'clinic' }, 'A clinic.'), 'Ask the clinic'); assert.equal(enrollHow({ en: 'clinic' }), 'Clinic');
});
