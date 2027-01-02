import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises'; import { readFileSync } from 'node:fs';
import { indexCore } from '../../site/js/lib/data.js';
import { sizeOf, useSizes } from '../../site/js/lib/sizes.js';
import * as ep from '../../site/js/lib/evalpages.js';

const D = indexCore(JSON.parse(await readFile(new URL('../fixtures/core.json', import.meta.url), 'utf8'))), late = '2028-01-01' /* all posted, and none five years old */;

test('a link is the page of one class', () => assert.equal(ep.evalPage({ crn: '123', t: '202503' }), 'https://oce.law.yale.edu/CourseEvaluations_review.aspx?crn=123&termCode=202503'));
test('a term counts as posted only some weeks after it ends', () => {
  assert.equal(ep.posted('202603', '2027-01-31'), false); assert.equal(ep.posted('202603', '2027-02-01'), true);
  assert.equal(ep.posted('202601', '2026-06-30'), false); assert.equal(ep.posted('202601', '2026-07-01'), true);
});
test('for every class: a finished class of one of its professors, in the same course when there is one', () => {
  for (const o of D.offerings.filter((x) => x.t === D.next)) {
    const x = ep.pageFor(o, D, late); if (!x) continue;
    assert.ok(x.t < D.next && ep.hasPage(x, D) && x.prof.some((n) => o.prof.includes(n)), o.title);
    if (x.g !== o.g) assert.ok(!D.group.get(o.g).off.some((y) => ep.hasPage(y, D) && y.prof.some((n) => o.prof.includes(n))), o.title);
  }
});
test('no link leads to a class with under five students, for which Yale shows none', () => {
  useSizes(JSON.parse(readFileSync(new URL('../fixtures/enrollment.json', import.meta.url), 'utf8')).terms);
  try { const small = D.offerings.filter((o) => sizeOf(o, D)?.n < 5 && !ep.rarely(o)), all = [...D.groups.flatMap((g) => ep.pagesOfCourse(g, D, late)), ...D.profs.flatMap((p) => ep.pagesOfProf(p, D, late)), ...D.offerings.flatMap((o) => ep.pagesFor(o, D, late).map((p) => p.x))]; assert.ok(small.length > 20 && all.length > 400); assert.deepEqual(all.filter((o) => small.includes(o)).map((o) => o.id), []); } finally { useSizes(null); }
  const o = { t: '202503', crn: '1', title: 'Evidence', req: [] }; for (const [n, has] of [[0, false], [4, false], [5, true]]) { useSizes({ 202503: { 1: [n, 0] } }); assert.equal(ep.hasPage(o, D), has, String(n)); } useSizes(null); assert.ok(ep.hasPage(o, D), 'a size nobody knows');
});
test('course pages name each professor once, those of next semester first', () => {
  for (const g of D.groups) {
    const l = ep.pagesOfCourse(g, D, late), now = (o) => g.off.some((x) => x.t === D.next && x.prof.some((n) => o.prof.includes(n)));
    assert.equal(new Set(l.map((o) => o.prof.join('|'))).size, l.length); assert.deepEqual(l.map(now), l.map(now).sort((a, b) => b - a));
  }
});
test('a class has a page whenever anyone taught the course, its own professor first', () => {
  for (const o of D.offerings.filter((x) => x.t === D.next)) {
    const l = ep.pagesFor(o, D, late), same = (x) => x.g === o.g && x.prof.some((n) => o.prof.includes(n)), g = D.group.get(o.g);
    if (ep.pagesOfCourse(g, D, late).length) assert.ok(l.length, o.title);
    assert.ok(l.slice(1).every((p) => !same(p.x)), o.title); assert.equal(new Set(l.map((p) => p.x.id)).size, l.length);
  }
});
test('of one professor’s classes: the latest, unless it was much smaller than another or a first-year small group', () => {
  const g = 'evidence', mk = (t, crn, req = []) => ({ id: `${t}-${crn}`, t, crn, g, req, prof: ['A'] }), off = [mk('202601', '1'), mk('202503', '2', ['first']), mk('202501', '3', ['first']), mk('202401', '4')], d = { next: '202701', group: new Map([[g, { off }]]) };
  const pick = (n, list = off) => { useSizes(Object.fromEntries(off.map((o, i) => [o.t, { [o.crn]: [n[i], 0] }]))); try { return ep.telling(list, d).crn; } finally { useSizes(null); } };
  assert.equal(pick([40, 16, 60, 70]), '1'); assert.equal(pick([8, 16, 60, 30]), '3', 'a class of 8 says little beside one of 60'); assert.equal(pick([5, 16, 50, 20], off.slice(1, 2)), '2', 'a small group when there is nothing else');
  assert.equal(pick([0, 16, 40, 17], [off[1], off[3]]), '4', 'not the small group while a full class had as many'); assert.equal(ep.telling([], d), null); assert.equal(ep.telling(off, d).crn, '1', 'the latest while enrollment is on its way');
});
