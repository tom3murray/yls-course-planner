import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { indexCore } from '../../site/js/lib/data.js';
import { makeSearch } from '../../site/js/lib/search.js';
import * as ep from '../../site/js/lib/evalpages.js';

const D = indexCore(JSON.parse(await readFile(new URL('../fixtures/core.json', import.meta.url), 'utf8'))), late = '2099-01-01';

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
test('course pages name each professor once, those of next semester first', () => {
  for (const g of D.groups) {
    const l = ep.pagesOfCourse(g, D, late), now = (o) => g.off.some((x) => x.t === D.next && x.prof.some((n) => o.prof.includes(n)));
    assert.equal(new Set(l.map((o) => o.prof.join('|'))).size, l.length); assert.deepEqual(l.map(now), l.map(now).sort((a, b) => b - a));
  }
});
test('a search by professor leaves only their classes, with a course name too', () => {
  const s = makeSearch(D), all = (q) => ep.findPages(s, q, D, late).flatMap((x) => x.list);
  const o = D.offerings.find((x) => x.title === 'Business Organizations' && ep.hasPage(x, D)), name = o.prof[0].split(' ').at(-1).toLowerCase();
  for (const q of [name, 'business organizations ' + name]) { const l = all(q); assert.ok(l.length); assert.ok(l.every((x) => x.prof.some((n) => n.toLowerCase().includes(name))), q); }
  assert.ok(new Set(all('business organizations').map((x) => x.prof[0])).size > 1); assert.deepEqual(all('zzzzqq'), []);
});
