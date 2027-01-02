// What the pages say of one course or professor must stay true when a course is renamed, divided, listed and not taken, or taught by one of two with a surname.
import './known.mjs'; import test from 'node:test'; import assert from 'node:assert/strict'; import { readFileSync } from 'node:fs';
import { setClock, shortName, surnames, useProfs } from '../../site/js/lib/format.js'; import { indexCore } from '../../site/js/lib/data.js'; import { counted, ranWords, runsWords } from '../../site/js/lib/record.js';
import { makeSearch } from '../../site/js/lib/search.js'; import { aged, pagesOfCourse } from '../../site/js/lib/evalpages.js'; 
const real = indexCore(JSON.parse(readFileSync(new URL('../fixtures/core.json', import.meta.url), 'utf8'))), src = (f) => readFileSync(new URL(`../../site/js/${f}`, import.meta.url), 'utf8');
const T = ['202303', '202401', '202403', '202501', '202503', '202601', '202603', '202701'];
/** courses: {id: [[term, more of the class]]}, with "always", which keeps every term covered. */
const make = (courses, more = {}) => {
  setClock(Date.parse('2026-12-01'), true); const offerings = [], groups = [];
  for (const [id, l] of Object.entries({ always: T.map((t) => [t]), ...courses })) { const off = l.map(([t, y = {}], i) => ({ id: `${t}-${id}${i}`, t, crn: id + i, num: id, g: id, sec: '01', title: id, prof: ['Ann Bell'], u: 3, req: [], m: [], ...y })); offerings.push(...off); groups.push({ id, title: off.at(-1).title, aliases: [], last: off.at(-1).t, offeringIds: off.map((o) => o.id), ...more[id] }); }
  return indexCore({ next: '202701', checkedAt: '2999-01-01', terms: T.map((code) => ({ code, label: code, season: code.endsWith('03') ? 'fall' : 'spring', year: +code.slice(0, 4) })), offerings, groups, profs: [{ id: 'b', name: 'Ann Bell' }] });
};
test('a course that took the number of one that ran no more is not said to have begun, and one with a number of its own is', () => {
  const num = { num: '20100' }, D = make({ older: [['202303', num], ['202403', num]], newer: [['202503', num], ['202603', num]], own: [['202503'], ['202603']] });
  assert.equal(ranWords(D.group.get('newer'), D), 'Ran both falls under this name'); assert.match(runsWords(D.group.get('newer'), D), /2 of 2 under this name/); assert.equal(ranWords(D.group.get('own'), D), 'Ran both falls since first listed here');
  const E = make({ older: [['202303', num], ['202403', num]], newer: [['202603', num]] }); assert.equal(counted(E.group.get('newer').record.fall), 'First listed under this name in Fall 2026');
  const both = make({ older: [['202303', num], ['202603', num]], newer: [['202503', num], ['202603', num]] }); assert.equal(ranWords(both.group.get('newer'), both), 'Ran both falls since first listed here', 'the other goes on, so this is no new name');
});
test('a class that nobody took did not run, and the course was listed all the same', () => {
  const D = make({ empty: [['202303'], ['202403', { none: 1 }], ['202503'], ['202603', { none: 1 }]], once: [['202603', { none: 1 }]] });
  assert.deepEqual(D.group.get('empty').record.fall.terms, ['202303', '202503']); assert.equal(counted(D.group.get('once').record.fall), 'First listed here in Fall 2026, and did not run');
});
test('the build marks such classes, and none on the calendar of another school', () => {
  const s = readFileSync(new URL('../../scripts/build-data.mjs', import.meta.url), 'utf8'); assert.match(s, /\[0\] === 0 && !\/calendar\/i\.test\(o\.own \?\? ''\)\) o\.none = 1/);
  const l = real.offerings.filter((o) => o.none); assert.ok(l.length > 5); assert.ok(l.every((o) => o.t < real.next && !/calendar/i.test(o.own ?? '')));
});
test('an earlier title and its nickname find the course, and the row says why', () => {
  const D = make({ lawyering: [['202303', { title: 'Professional Responsibility' }], ['202603', { title: 'The Law of Lawyering' }]], other: [['202603', { title: 'Property' }]] }), S = makeSearch(D);
  const find = (q) => S.groups(q).map((g) => g.id);
  for (const q of ['professional responsibility', 'professional resp']) { assert.ok(find(q).includes('lawyering'), q); assert.equal(S.why(q)('The Law of Lawyering'), 'Earlier called Professional Responsibility'); }
  assert.ok(!find('property').includes('lawyering')); find('lawyering'); assert.equal(S.why('lawyering')('The Law of Lawyering'), '', 'found by the name it has');
});
test('two professors with one surname are written with their whole names, everywhere', () => {
  useProfs([{ name: 'Jonathan Macey' }, { name: 'Josh Macey' }, { name: 'Ann Bell' }]);
  try { assert.equal(shortName('Josh Macey'), 'Josh Macey'); assert.equal(shortName('Ann Bell'), 'Bell'); assert.equal(surnames(['Josh Macey', 'Ann Bell']), 'Josh Macey and Bell'); } finally { useProfs(null); }
  for (const f of ['components/history.js', 'components/pick.js', 'lib/planops.js', 'lib/usual.js', 'views/courses.js']) assert.doesNotMatch(src(f), /\blastName\b/, f);
});
test('evaluations older than five years are not linked', () => {
  assert.equal(aged('202103', '2026-12-31'), false); assert.equal(aged('202103', '2027-01-01'), true); assert.equal(aged('202201', '2027-06-01'), true);
  const g = real.groups.find((x) => pagesOfCourse(x, real, '2027-03-01').length); assert.ok(g); assert.equal(pagesOfCourse(g, real, '2040-01-01').length, 0);
});
test('the rows of Courses: no whole that was divided, and no count of classes that says nothing', () => {
  assert.match(src('views/courses.js'), /r\.latest\.t < split\.get\(r\.key\)/); assert.match(src('views/courses.js'), /Teaches in \$\{name\}\. See all/);
  assert.match(src('components/details.js'), /again = .*y\.title === o\.title/);
});
