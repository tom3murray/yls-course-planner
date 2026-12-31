// All names and numbers in these tests are invented.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { indexCore } from '../../site/js/lib/data.js';
import * as sz from '../../site/js/lib/sizes.js';
import { honorsWords, honorsStatus } from '../../site/js/lib/honors.js';
import { workWords, lastName } from '../../site/js/lib/format.js';
import { byProfessor, enrollmentRange, sizeText, sizeWith, recentSizes } from '../../site/js/lib/usual.js';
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
  assert.deepEqual(sz.lastSize(next, D), { n: 28, cap: 30, term: '202503', prof: ['Test Alpha'], sameProf: true, was: 'a class with 30 seats', newer: { n: 52, cap: 60, term: '202603', prof: ['Test Beta'], sameProf: false, was: '' } });
  assert.equal(sz.sizeWords(sz.lastSize(next, D), ''), '28 in Fall 2025 with Alpha, in a class with 30 seats');
  assert.deepEqual(sz.lastSize({ ...next, prof: ['Someone New'] }, D), { n: 52, cap: 60, term: '202603', prof: ['Test Beta'], sameProf: false, was: '', newer: null });
  assert.equal(sz.lastSize(a, D), null);
});
test('last time is the newest term of the same professor, whatever the seats were, but never a first-year class when there is another', () => {
  const list = [off('1', '202401', 'Ann Able', { cap: 40 }), off('2', '202601', 'Ann Able', { cap: 15 }), off('3', '202603', 'Bo Bee', { cap: 40 }), off('4', '202603', 'Ann Able', { cap: 90, req: ['first'] }), off('5', '202501', 'Cy Dee', { prof: ['Cy Dee', 'Di Eff', 'Ed Gee'] }), off('9', '202701', 'Ann Able', { cap: 150, req: [] }), off('10', '202701', 'Ed Gee', { sec: '02', req: [] })];
  const X = indexCore({ next: '202701', terms: ['202401', '202501', '202601', '202603', '202701'].map((code) => ({ code })), offerings: list, groups: [{ id: 'teapots' }], profs: [] });
  sz.useSizes({ 202401: { 1: [14, 40] }, 202501: { 5: [9, 0] }, 202601: { 2: [15, 15] }, 202603: { 3: [22, 40], 4: [80, 90] } });
  const s = sz.lastSize(X.offerings[5], X); assert.deepEqual([s.n, s.term, s.was, s.newer.n], [15, '202601', 'a class with 15 seats', 22]);
  assert.equal(sz.lastSize(X.offerings[6], X).n, 22, 'one of a team of three is not the same class again');
  sz.useSizes({ 202601: { 2: [15, 15] }, 202603: { 4: [80, 90] } }); assert.equal(sz.lastSize(X.offerings[5], X).newer, null, 'a first-year class since then does not count');
});
test('a past figure names other teachers, and says what the class was when it was another kind', () => {
  const list = [off('1', '202601', 'Ann Able', { prof: ['Ann Able', 'Bo Scott Morton', 'Cy Dee', 'Di Eff'], cap: 60 }), off('2', '202701', 'Ann Able', { cap: 12 }), off('3', '202601', 'Flo Gee', { g: 'crim', req: ['first'], cap: 16 }), off('4', '202601', 'Flo Gee', { g: 'crim', req: ['first'], cap: 60, sec: 'A' }), off('5', '202603', 'Hal Eye', { g: 'crim', req: [], cap: 40 }), off('6', '202701', 'Flo Gee', { g: 'crim', req: [] })];
  const X = indexCore({ next: '202701', terms: ['202601', '202603', '202701'].map((code) => ({ code })), offerings: list, groups: [{ id: 'teapots' }, { id: 'crim' }], profs: [] }), at = (i) => X.offerings[i];
  sz.useSizes({ 202601: { 1: [26, 60], 3: [16, 16], 4: [51, 60] }, 202603: { 5: [30, 40] } });
  assert.equal(sz.sizeWords(sz.lastSize(at(1), X)), '26 enrolled in Spring 2026 with Able, Scott Morton and 2 others, in a class with 60 seats');
  assert.equal(sz.sizeWords(sz.lastSize(at(5), X), ''), '30 in Fall 2026 with Eye', 'an upper-level class says more than the professor\'s own first-year one');
  sz.useSizes({ 202601: { 1: [26, 60], 3: [16, 16], 4: [51, 60] } }); assert.match(sz.sizeWords(sz.lastSize(at(5), X), ''), /^(16|51) in Spring 2026, in a (first-year small group|required first-year class)$/);
  sz.useSizes({ 202601: { 1: [26, 60], 3: [16, 16], 4: [51, 60] }, 202603: { 5: [30, 40] } });
  const mid = (g) => { const l = recentSizes(g, X).map((x) => x.n).sort((a, b) => a - b); return (l[(l.length - 1) >> 1] + l[l.length >> 1]) / 2; };
  const crim = X.group.get('crim'); assert.equal(mid(crim), 30, 'the size to filter by never mixes required first-year classes with later ones'); assert.equal(enrollmentRange(crim, X), '16 to 51', 'a range leaves nothing out');
  assert.equal(sizeText(crim, X), '16 to 51 enrolled in a class since Spring 2026: 51 in required first-year classes, 30 in upper-level classes, 16 in first-year small groups.');
  at(4).req = at(5).req = ['first']; assert.equal(mid(crim), 40.5, 'nor small groups with lectures'); assert.equal(sizeText(crim, X), '16 to 51 enrolled in a class since Spring 2026: 30 to 51 in large classes, 16 in first-year small groups.');
  assert.deepEqual(['Fiona Scott Morton', 'Scott Shapiro', 'Federica Du Pasquier', 'Akhil Reed Amar', 'Ann Able, Jr.', 'Staff'].map(lastName), ['Scott Morton', 'Shapiro', 'Du Pasquier', 'Amar', 'Able', 'Staff']);
});
test('a half of a divided class starts from the whole one, and a clinic follows its newest team', () => {
  const list = [off('1', '202601', 'Ann Able', { g: 'whole', cap: 8 }), off('2', '202603', 'Ann Able', { g: 'whole', cap: 8 }), off('3', '202701', 'Ann Able', { g: 'half', cap: 8 }), off('4', '202601', 'Di Eff', { g: 'clinic', en: 'clinic', prof: ['Di Eff', 'Bo Bee'] }), off('5', '202603', 'Di Eff', { g: 'clinic', en: 'clinic', prof: ['Di Eff', 'Bo Bee', 'Cy Dee'] }), off('6', '202701', 'Bo Bee', { g: 'clinic', en: 'clinic', prof: ['Ed Gee', 'Bo Bee'] })];
  const X = indexCore({ next: '202701', terms: ['202601', '202603', '202701'].map((code) => ({ code })), offerings: list, groups: [{ id: 'whole' }, { id: 'half', was: 'whole' }, { id: 'clinic' }], profs: [] }), at = (i) => X.offerings[i];
  sz.useSizes({ 202601: { 1: [12, 8], 4: [6, 8] }, 202603: { 2: [14, 8], 5: [8, 15] } });
  assert.equal(sz.sizeWords(sz.lastSize(at(2), X)), '14 enrolled, 8 seats in Fall 2026, in the class before it was split');
  const s = sz.lastSize(at(5), X); assert.deepEqual([s.n, s.term, s.newer], [8, '202603', null]); sz.useSizes(null);
});
test('enrollment is given per professor, next term\'s first, and skipped without data', () => {
  const g = D.group.get('teapots');
  sz.useSizes(null); assert.ok(byProfessor(g, D).every((x) => x.lo === null));
  sz.useSizes({ 202503: { 90001: [28, 30] }, 202601: { 90002: [41, 50] }, 202603: { 90003: [52, 60] } });
  assert.deepEqual(byProfessor(g, D).map((x) => [x.prof.join(), x.lo, x.hi]), [['Test Alpha', 28, 28], ['Test Beta', 41, 52]]); assert.equal(enrollmentRange(g, D), '28 to 52');
  assert.equal(sizeWith(g, ['Test Beta'], D), '41 to 52 enrolled'); assert.equal(sizeWith(g, ['Test Alpha', 'Test Beta'], D), '28 to 52 enrolled'); assert.equal(sizeWith(g, ['Test Alpha'], D), '28 enrolled in Fall 2025'); assert.equal(sizeWith(g, ['Someone New'], D), '');
  sz.useSizes({ 202601: { 90002: [41, 50] } }); assert.equal(enrollmentRange(g, D), '41 enrolled in Spring 2026');
});
test('Honors limit and exam words', () => {
  assert.equal(honorsWords({ ...a, t: '202501' }, null), 'None then');
  assert.equal(honorsWords({ ...a, gm: 3 }, null), 'Credit/fail');
  assert.equal(honorsWords({ ...a, hl: 1 }, { n: 9 }), '40%');
  assert.equal(honorsWords(a, null), '40% if over 15 enroll'); assert.equal(honorsWords(a, { n: 16 }), '40%'); assert.equal(honorsWords(a, { n: 15 }), 'Usually none');
  assert.equal(honorsWords(next, null), '40% if over 15 enroll', 'the coming term has no final enrollment, so seats decide');
  assert.equal(honorsWords({ ...a, cap: 12 }, null), 'Usually none'); assert.equal(honorsWords({ ...a, cap: undefined }, null), 'Usually none'); assert.equal(honorsWords({ ...a, hl: 0, cap: undefined }, null), 'Not stated');
  assert.equal(honorsWords({ ...a, hl: 3 }, { n: 40 }), 'None'); assert.equal(honorsStatus({ ...a, cap: 12 }).long, 'None if 15 or fewer enroll.');
  assert.equal(workWords({ ev: 'Exam with Paper Option' }), 'Exam or paper'); assert.equal(workWords({ ev: '' }), 'None'); assert.equal(workWords({ ev: 'Not Applicable' }), 'None'); assert.equal(workWords({ ev: '', exu: 'Oral Exam' }), 'Exam'); assert.equal(workWords({ ev: 'Midterm, Final Exam required' }), 'Exam');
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
test('who has taught a course: earlier years add terms, never enrollment, and a team is one line', () => {
  sz.useSizes({ [D.terms[0].code]: {} }); const g = D.groups.find((x) => x.off.length && x.off.every((o) => o.prof.length)), old = (t, prof) => ({ id: t + prof, t, g: g.id, prof, req: [], past: true });
  const l = byProfessor(g, D, [old('200103', ['Old One', 'Old Two']), old('200201', ['Old One', 'Old Two']), old('200203', [])]);
  assert.deepEqual(l.at(-2), { prof: ['Old One', 'Old Two'], terms: ['200103', '200201'], sizes: {}, lo: null, hi: null }); assert.deepEqual(l.at(-1), { prof: [], terms: ['200203'], sizes: {}, lo: null, hi: null });
  assert.equal(byProfessor(g, D).at(-1).prof.length > 0, true); sz.useSizes(null);
});
test('on real data every range agrees with the table of past classes, and a professor\'s with theirs', () => {
  const core = indexCore(JSON.parse(readFileSync(new URL('../../site/data/core.json', import.meta.url)))); sz.useSizes(JSON.parse(readFileSync(new URL('../../site/data/enrollment.json', import.meta.url))).terms);
  for (const g of core.groups) {
    const ns = g.off.map((o) => sz.sizeOf(o, core)?.n).filter((n) => n > 0), lo = Math.min(...ns), hi = Math.max(...ns), said = enrollmentRange(g, core), start = lo === hi ? `${lo}` : `${lo} to ${hi}`;
    assert.ok(ns.length ? said === start || said.startsWith(start + ' enrolled in ') : said === '', `${g.id}: ${said}`); assert.ok(sizeText(g, core).startsWith(said), g.id);
    for (const x of byProfessor(g, core)) if (x.prof.length && x.lo) assert.ok(sizeWith(g, x.prof, core).startsWith(x.lo === x.hi ? `${x.lo} ` : `${x.lo} to ${x.hi} `), g.id + x.prof);
  }
  sz.useSizes(null);
});
