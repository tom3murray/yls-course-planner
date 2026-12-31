// All names and numbers in these tests are invented.
import test from 'node:test';
import assert from 'node:assert/strict';
import { indexCore } from '../../site/js/lib/data.js';
import * as sz from '../../site/js/lib/sizes.js';
import { honorsWords } from '../../site/js/lib/honors.js';
import { workWords } from '../../site/js/components/history.js';
import { usualEnrollment } from '../../site/js/views/course.js';
import { merge, readRows } from '../../scripts/update-enrollment.mjs';

const off = (crn, t, prof, more) => ({ id: t + '-' + crn, t, crn, sec: '01', g: 'teapots', prof: [prof], gm: 1, hl: 2, ...more });
const offerings = [off('90001', '202503', 'Test Alpha', { cap: 30 }), off('90002', '202601', 'Test Beta'), off('90003', '202603', 'Test Beta'), off('90009', '202701', 'Test Alpha', { cap: 77 })];
const [a, b, c, next] = offerings;
const D = indexCore({ next: '202701', terms: ['202503', '202601', '202603', '202701'].map((code) => ({ code })), offerings, groups: [{ id: 'teapots', title: 'Invented Law of Teapots' }], profs: [{ id: 'test-alpha', name: 'Test Alpha' }, { id: 'test-beta', name: 'Test Beta' }] });

test('sizeOf: public seats first, 0 is a real count, missing and coming are not known', () => {
  sz.useSizes(null); assert.equal(sz.sizesLoaded(), false); assert.deepEqual(sz.sizeOf(a, D), { n: null, cap: 30 }); assert.equal(sz.sizeOf(b, D), null); assert.equal(sz.lastSize(next, D), null);
  sz.useSizes({ 202503: { 90001: [28, 99] }, 202601: { 90002: [0, 40] }, 202701: { 90009: [5, 80] } });
  assert.deepEqual(sz.sizeOf(a, D), { n: 28, cap: 30 }); assert.deepEqual(sz.sizeOf(b, D), { n: 0, cap: 40 }); assert.equal(sz.sizeOf(c, D), null); assert.deepEqual(sz.sizeOf(next, D), { n: null, cap: 77 });
  sz.useSizes({ 202601: { 90002: [12, 0] } }); assert.deepEqual(sz.sizeOf(b, D), { n: 12, cap: null });
});
test('lastSize prefers the same professor, then the newest term', () => {
  sz.useSizes({ 202503: { 90001: [28, 30] }, 202601: { 90002: [41, 50] }, 202603: { 90003: [52, 60] } });
  assert.deepEqual(sz.lastSize(next, D), { n: 28, cap: 30, term: '202503', prof: ['Test Alpha'], sameProf: true });
  assert.deepEqual(sz.lastSize({ ...next, prof: ['Someone New'] }, D), { n: 52, cap: 60, term: '202603', prof: ['Test Beta'], sameProf: false });
  assert.equal(sz.lastSize(a, D), null);
});
test('usual enrollment is given per professor, next term\'s first, and skipped without data', () => {
  const g = D.group.get('teapots');
  sz.useSizes(null); assert.equal(usualEnrollment(g, D), '');
  sz.useSizes({ 202503: { 90001: [28, 30] }, 202601: { 90002: [41, 50] }, 202603: { 90003: [52, 60] } });
  assert.equal(usualEnrollment(g, D), 'Alpha 28 (1 term), Beta 41 to 52 (2 terms)');
});
test('Honors limit and exam words', () => {
  assert.equal(honorsWords({ ...a, t: '202501' }, null), 'None then');
  assert.equal(honorsWords({ ...a, gm: 3 }, null), 'Credit/fail');
  assert.equal(honorsWords({ ...a, hl: 1 }, { n: 9 }), '40%');
  assert.equal(honorsWords(a, null), '40% if over 15 enroll'); assert.equal(honorsWords(a, { n: 16 }), '40%'); assert.equal(honorsWords(a, { n: 15 }), 'Usually none');
  assert.equal(honorsWords(next, null), '40% if over 15 enroll', 'the coming term has no final enrollment, so seats decide');
  assert.equal(honorsWords({ ...a, cap: 12 }, null), 'Usually none'); assert.equal(honorsWords({ ...a, cap: undefined }, null), 'Not stated');
  assert.equal(workWords({ ev: 'Exam with Paper Option' }), 'Exam or paper'); assert.equal(workWords({ ev: '' }), 'Not posted'); assert.equal(workWords({ ev: 'Midterm, Final Exam required' }), 'Exam');
});

// ---- scripts/update-enrollment.mjs
const many = (term, n, students = 10) => Array.from({ length: n }, (_, i) => [term, 90000 + i, students, 20]);
const core = { next: '202701', offerings: [] }, old = merge(many('202601', 40), null, core, '2026-02-01').out;
const says = (rows, re, more = core, day = '2026-11-01') => { const { problems } = merge(rows, old, more, day); assert.ok(problems.some((p) => re.test(p)), `${re} in ${JSON.stringify(problems)}`); };
test('the maintainer tool adds finished terms and keeps the ones the file no longer has', () => {
  const { out, problems } = merge([...many('202603', 30), ...many('202701', 30, 4), ...many('202501', 30, 0)], old, core, '2026-11-01');
  assert.deepEqual(problems, []); assert.deepEqual(Object.keys(out), ['v', 'asOf', 'terms']); assert.deepEqual(Object.keys(out.terms), ['202601', '202603']); assert.deepEqual(out.terms['202603'][90000], [10, 20]);
});
test('the maintainer tool refuses what looks wrong', () => {
  says(many('202601', 5), /only 5 now/); says(many('202601', 40, 2), /students in all/); says(many('202601', 40, 0), /signed in/); says([], /no classes/);
  says([['202603', '90001', -1, 5]], /not readable/); says([['202603', '90001', 5000, 5]], /not readable/); says([['202603', '<b>', 5, 5]], /not readable/);
  says([['202603', '90001', 5, 5], ['202603', '90001', 6, 5]], /twice/); says(many('202601', 40), /older/, core, '2026-01-01');
  says(many('202603', 1), /public catalog/, { next: '202701', offerings: [{ t: '202603', crn: '80001' }, { t: '202603', crn: '80002' }] });
});
test('the maintainer tool reads only four fields of a catalog export', async () => {
  const got = await readRows(Buffer.from(JSON.stringify({ exportedAt: '2026-11-20T10:00:00Z', catalog: [{ TermCode: '202603', CRN: '90001', Enrolled: 5, MaxCapacity: 9, Title: 'secret' }] })));
  assert.deepEqual(got, { rows: [['202603', '90001', 5, 9]], asOf: '2026-11-20' });
});
