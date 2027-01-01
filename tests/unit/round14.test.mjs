// Small findings of first-time testers, each where one page contradicted another or a search ended nowhere.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { makeSearch, smallSays } from '../../site/js/lib/search.js';
import { indexCore } from '../../site/js/lib/data.js';
import { useSizes, smallGroup } from '../../site/js/lib/sizes.js';
import { smallGroups, about } from '../../site/js/views/profs.js';
import { findPages } from '../../site/js/lib/evalpages.js';
import { unitSpan } from '../../site/js/lib/regular.js';
import { workNow, worksOf } from '../../site/js/lib/longfilters.js';
import { workWords } from '../../site/js/lib/format.js';
import { paperRecord, paperIn } from '../../site/js/lib/requirements.js';
import { keeps, NONE } from '../../site/js/lib/filters.js';

const json = async (x) => JSON.parse(await readFile(new URL(x, import.meta.url)));
const D = indexCore(await json('../fixtures/core.json')), S = makeSearch(D); useSizes((await json('../../site/data/enrollment.json')).terms);

test('"small group" finds the first-year small groups in every search, and says what they are where there are none', () => {
  for (const q of ['small group', 'small groups', 'Small Group', '1L small group', 'first-year small groups', 'small section']) {
    const l = S.groups(q).map((g) => g.title);
    for (const t of ['Contracts I', 'Constitutional Law I', 'Procedure I', 'Torts and Regulation I']) assert.ok(l.includes(t), `${q}: ${t}`);
    assert.ok(S.groups(q).every((g) => g.off.some((o) => smallGroup(o, D))), q);
    assert.match(smallSays(q), /first-year classes/); assert.equal(S.wantsDesc(q), false, 'a discussion in small groups is no small group');
  }
  assert.deepEqual(S.groups('contracts small group').map((g) => g.title), ['Contracts I']);
  assert.match(S.why('small group')('Contracts I'), /^First-year small groups, last in Fall \d{4}$/);
  for (const q of ['small', 'reading group', 'contracts', 'group dynamics', '']) assert.equal(smallSays(q), '', q);
});
test('what is said of small groups is true of each one in the record', () => {
  const l = D.offerings.filter((o) => smallGroup(o, D)); assert.ok(l.length > 40);
  assert.ok(l.every((o) => o.t.endsWith('03')), 'only in fall');
  for (const o of D.offerings) if (/: Group \d/.test(o.title)) assert.ok(smallGroup(o, D), `${o.t} ${o.title}`);
});
test('Professors lists who taught a small group, the latest first, and nobody who only lectured', () => {
  const l = smallGroups(about('small group', D, S).ids, D), names = l.map((x) => x.p.name);
  for (const n of ['Anne Alstott', 'Ian Ayres', 'Yair Listokin', 'Sarath Sanga']) assert.ok(names.includes(n), n);
  for (const n of ['Amy Chua', 'Stephen Carter', 'Harold Hongju Koh']) assert.ok(!names.includes(n), n);
  assert.ok(l.every((x) => x.main.every((y) => y.n <= 22)), 'the size is that of the small group'); assert.ok(l.every((x, i) => !i || x.main[0].t <= l[i - 1].main[0].t));
});
test('the evaluations of small groups are those of small groups', () => {
  const l = findPages(S, 'small group', D, '2027-01-01').flatMap((x) => x.list); assert.ok(l.length > 20); assert.ok(l.every((o) => smallGroup(o, D)));
});
test('"contracts I" is no search for every word with an i', () => assert.deepEqual(S.groups('contracts I').filter((g) => !S.loose('contracts I').has(g)).map((g) => g.title), ['Contracts I']));
test('the units of a course over the years include those of its classes next semester', () => {
  for (const g of D.groups) { const x = unitSpan(g, D); for (const o of g.off) if (o.t === D.next && o.u != null) assert.ok(x.u <= o.u && (x.u2 || x.u) >= (o.u2 || o.u), g.title); }
});
test('a course that the Paper or Exam filter finds says why when its latest class lists neither', () => {
  for (const g of D.groups) { const l = worksOf(g).filter((x) => x !== 'None'), last = g.off.filter((o) => o.t === g.off.at(-1).t); if (l.length === 1 && last.every((o) => workWords(o) === 'None')) assert.match(workNow(g), / in (Fall|Spring) \d{4}$/, g.title); }
});
test('"Paper only with" one professor is said only when nobody else had a paper in our record', () => {
  for (const g of D.groups) for (const id of ['saw', 'sp']) { const m = /^Paper only with (.*)$/.exec(paperRecord(g.id, id, D).short); if (!m) continue;
    for (const o of g.off) if (o.prof.length && ['yes', 'pick'].includes(paperIn(o, id))) assert.ok(o.prof.some((n) => m[1].includes(n.split(' ').at(-1))), `${g.title}: ${m[0]}, and ${o.prof[0]} in ${o.t}`); }
});
test('"Fits my schedule" leaves out what would pass 16 units or has its exam at the time of another', () => {
  const o = { id: 'x', g: 'x', m: [], req: [], ev: '', title: 'X' }; assert.equal(keeps(o, { ...NONE, fit: true }, { over: () => true }), false);
  assert.equal(keeps(o, { ...NONE, fit: true }, { over: () => false }), true); assert.equal(keeps(o, NONE, { over: () => true }), true, 'without the filter it stays in the list');
});
