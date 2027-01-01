// What a list is ordered by when a student looks around: how many take a course, and the subject a professor teaches most.
import test from 'node:test'; import assert from 'node:assert/strict'; import { readFileSync } from 'node:fs';
import { indexCore } from '../../site/js/lib/data.js'; import { useSizes } from '../../site/js/lib/sizes.js'; import { makeSearch, SUBJECTS } from '../../site/js/lib/search.js';
import { studentsAYear } from '../../site/js/lib/longfilters.js'; import { subjectsOf } from '../../site/js/views/profs.js'; import { sayEnrolled } from '../../site/js/components/addplan.js';
const read = (f) => JSON.parse(readFileSync(new URL(`../../site/data/${f}.json`, import.meta.url), 'utf8')), D = indexCore(read('core')), S = makeSearch(D);
test('students a year: everyone in the past classes by the school years, without the coming term and without first-year classes', () => {
  const T = ['202503', '202601', '202603', '202701'].map((code) => ({ code })), o = (t, crn, req = []) => ({ id: `${t}-${crn}`, t, crn, g: 'x', prof: [], req }), X = { next: '202703', terms: [...T, { code: '202703' }], term: new Map(), offering: new Map() };
  useSizes({ 202503: { 1: [60, 0], 2: [20, 0] }, 202601: { 3: [40, 0] }, 202703: { 4: [500, 0] } });
  assert.equal(studentsAYear({ off: [o('202503', '1'), o('202503', '2'), o('202601', '3'), o('202703', '4')] }, X), 60); assert.equal(studentsAYear({ off: [o('202503', '1', ['first'])] }, X), 0); useSizes(null);
});
test('each professor stands under a subject that one of their classes belongs to, and most have one', () => {
  const by = subjectsOf(D, S), now = D.profs.filter((p) => p.off.some((o) => o.t === D.next)), of = S.subjects();
  for (const p of D.profs) if (by[p.id]) { assert.ok(SUBJECTS.includes(by[p.id])); assert.ok(p.off.some((o) => [...of.get(o.g) ?? []].some(([s]) => s === by[p.id])), p.name); }
  const none = now.filter((p) => !by[p.id]); assert.ok(none.length / now.length < 0.25, `${none.length} of ${now.length}`);
});
test('what is like the chosen courses shares a subject with them', () => {
  const id = (t) => D.groups.find((g) => g.title === t).id, near = S.alike([id('Copyright Law')]); assert.ok(near(id('Intellectual Property')) > 0); assert.ok(near(id('Intellectual Property')) > near(id('Federal Income Taxation')));
});
test('a size from the other semester never reads as if the class met in both', () => {
  assert.equal(sayEnrolled('35 in a fall class'), '35 enrolled when taught in fall'); assert.equal(sayEnrolled('35 to 50 in fall classes'), '35 to 50 enrolled when taught in fall'); assert.equal(sayEnrolled('40 in a spring class with Amar'), '40 enrolled in spring with Amar');
});
