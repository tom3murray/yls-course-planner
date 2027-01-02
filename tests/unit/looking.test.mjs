// What a list is ordered by when a student looks around: how many take a course, and who teaches a subject.
import test from 'node:test'; import assert from 'node:assert/strict'; import { readFileSync } from 'node:fs';
import { indexCore } from '../../site/js/lib/data.js'; import { sizesOld, useSizes } from '../../site/js/lib/sizes.js'; import { makeSearch, SUBJECTS } from '../../site/js/lib/search.js';
import { studentsAYear } from '../../site/js/lib/longfilters.js'; import { halfOf } from '../../site/js/lib/planops.js'; import { about, whoTeaches } from '../../site/js/views/profs.js';
const read = (f) => JSON.parse(readFileSync(new URL(`../fixtures/${f}.json`, import.meta.url), 'utf8')), D = indexCore(read('core')), S = makeSearch(D);
test('students a year: everyone in the past classes by the school years, without the coming term and without first-year classes', () => {
  const T = ['202503', '202601', '202603', '202701'].map((code) => ({ code })), o = (t, crn, req = []) => ({ id: `${t}-${crn}`, t, crn, g: 'x', prof: [], req }), X = { next: '202703', terms: [...T, { code: '202703' }], term: new Map(), offering: new Map() };
  useSizes({ 202503: { 1: [60, 0], 2: [20, 0] }, 202601: { 3: [40, 0] }, 202701: { 9: [5, 0] }, 202703: { 4: [500, 0] } });
  assert.equal(studentsAYear({ off: [o('202503', '1'), o('202503', '2'), o('202601', '3'), o('202703', '4')] }, X), 100, '80 in the one fall with numbers, 40 in one of two springs. The fall without numbers says nothing'); assert.equal(studentsAYear({ off: [o('202503', '1', ['first'])] }, X), 0); useSizes(null);
});
test('each subject has professors next semester by the classes Courses finds for it, and most professors stand under one', () => {
  const now = D.profs.filter((p) => p.off.some((o) => o.t === D.next)), of = S.subjects(), under = new Set();
  for (const s of SUBJECTS) { const w = whoTeaches(about(s, D, S), D); assert.ok(w.now.length, s); for (const { p } of [...w.now, ...w.near]) { under.add(p.id); assert.ok(p.off.some((o) => o.t === D.next && [o.g, halfOf(o.g, D)?.id].some((g) => (of.get(g) ?? []).some(([x]) => x === s))), `${s}: ${p.name}`); } }
  const none = now.filter((p) => !under.has(p.id)); assert.ok(none.length / now.length < 0.25, `${none.length} of ${now.length}`);
});
test('what is like the chosen courses shares a subject with them', () => {
  const id = (t) => D.groups.find((g) => g.title === t).id, near = S.alike([id('Copyright Law')]); assert.ok(near(id('Intellectual Property')) > 0); assert.ok(near(id('Intellectual Property')) > near(id('Federal Income Taxation')));
});
test('a term without numbers pulls no course down, whether all of it or only this course lacks them', () => {
  const codes = ['202303', '202401', '202403', '202501', '202503', '202601', '202603', '202701'], X = { next: '202703', terms: [...codes, '202703'].map((code) => ({ code })) }, o = (t) => ({ t, crn: '1', g: 'x', prof: [], req: [] }), falls = { off: codes.filter((t) => t.endsWith('03')).map(o) }, rows = (n) => ({ 1: [n, 0], 2: [9, 0] });
  const all = Object.fromEntries(codes.map((t) => [t, rows(60)])), { 202603: _, ...gone } = all; try {
    for (const t of [all, gone, { ...all, 202603: {} }, { ...all, 202603: { 1: [null, 80], 2: [null, 0] } }, { ...all, 202603: { 2: [9, 0] } }]) { useSizes(t); assert.equal(studentsAYear(falls, X), 60); }
    useSizes({}); assert.equal(studentsAYear(falls, X), 0); assert.equal(sizesOld(X), true, 'nothing to order by'); useSizes({ 202601: {}, 202603: {} }); assert.equal(sizesOld(X), true);
  } finally { useSizes(null); }
});
