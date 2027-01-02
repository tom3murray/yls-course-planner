import test from 'node:test'; import assert from 'node:assert/strict';
import { stageLine } from '../../site/js/lib/bids.js'; import { came } from '../../site/js/lib/dates.js';
import { text } from '../../scripts/alert.mjs'; import { readDegree } from '../../scripts/degree.mjs'; import { readFileSync } from 'node:fs';
import { joinTerms } from '../../scripts/joins.mjs';
test('with no official dates, a stage that has usually passed is not named as coming', (t) => {
  const was = { ...came }; t.after(() => Object.assign(came, was)); Object.assign(came, { enroll: {}, usual: { spring: { bidding: ['10-20', '10-27'], adddrop: ['01-14', '01-26'] } } });
  assert.match(stageLine('203101', '2030-10-25'), /^Bidding is usually/); assert.match(stageLine('203101', '2030-11-15'), /^Add\/drop is usually/); assert.match(stageLine('203101', '2031-02-10'), /^Add\/drop is usually over/);
});
test('a long alert says that it was cut', () => { const a = (n) => text({ title: 'A', detail: 'x'.repeat(n), todo: 'B' }); assert.doesNotMatch(a(5000), /cut here/); assert.match(a(13000), /cut here/); });
test('a mistyped far year in the degree file is refused', () => {
  const f = JSON.parse(readFileSync('data/degree-rules.json', 'utf8')); f.numbers.pr.is.push({ 'classes starting': 'Fall 2092', is: 3 }); assert.throws(() => readDegree(f), /Fall 2092.*more than three years away/);
});
test('of two courses that could be the new one, the one that kept its name is', () => {
  const words = (s) => Array.from({ length: 80 }, (_, i) => `${s}${(i * 7919) % 997}`).join(' '); let n = 1; const c = (title, num, instructors, desc) => ({ crn: String(n++), title, num, sec: '01', instructors, desc: words(desc), status: 2 });
  const torts = () => c('Torts', '20009', 'Bo Ray', 'torts'), raws = [{ term: '202801', courses: [c('Family Law: Policy', '20307', 'Ann Lee', 'fam'), c('Family Law: Representation', '20307', 'Ann Lee', 'fam'), torts()] }, { term: '202901', courses: [c('Family Laws: Policy', '20307', 'Ann Lee', 'fam'), torts(), c('Tax', '20010', 'Cy Poe', 'tax')] }];
  assert.deepEqual(joinTerms(raws, {}, (x) => x.status === 2).joined, [['family-law-policy', 'family-laws-policy']]);
});
test('two courses whose long titles are cut in their ids are still one after a small edit', () => {
  let n = 1; const c = (title, num, instructors) => ({ crn: String(n++), title, num, sec: '01', instructors, desc: '', status: 2 }), t = (x) => `RdgGrp: Prima Facie: ${x} in Mind and Body through Cognitive and Phenomenological Practice`;
  assert.equal(joinTerms([{ term: '202801', courses: [c(t('Law'), '50100', 'Ann Lee')] }, { term: '202901', courses: [c(t('Laws'), '50100', 'Ann Lee')] }], {}, (x) => x.status === 2).joined.length, 1);
});
test('a class without a time, or with one that could not be read, is not said to have moved', async () => {
  const { diffTerm } = await import('../../scripts/diff.mjs'), { describe } = await import('../../site/js/lib/changewords.js');
  const c = (o) => ({ term: '202801', label: 'Spring 2028', exams: [], courses: [{ crn: '1', title: 'Art Law', status: 2, instructors: 'Ann Lee', desc: '', reqs: [], uLo: 2, uHi: 2, meets: [], ...o }] }), at = [{ day: 'Monday', start: '10:10', end: '12:00' }];
  const say = (a, b) => diffTerm(c(a), c(b), 'x').filter((e) => e.field === 'meets').map(describe);
  assert.deepEqual(say({}, { meets: at }).map((s) => s.replace(/ \(.*/, '')), ['now meets Mon 10:10 AM–12:00 PM. No time was set before.']);
  assert.match(say({ odd: ['time'] }, { meets: at })[0], /^now has its meeting time here: Mon .*Before, it was not stated\.$/); assert.match(say({ meets: at }, {})[0], /^no longer has a set meeting time\. It was Mon/); assert.deepEqual(say({ meets: at }, { odd: ['time'] }), []);
});
test('the limit on Honors grades is watched in the Bulletin too', async () => {
  const { watch } = await import('../../scraper/rules.mjs'), t = 'Effective fall 2025, courses with more than fifteen students are limited to 40 percent Honors grades. Students must complete 75 percent of the credit hours attempted.', a = watch('bulletinHonors', t, undefined, '2027-01-02');
  assert.equal(a.says.length, 1); assert.equal(watch('bulletinHonors', t, a, '2027-02-02').ok, 1); assert.equal(watch('bulletinHonors', t.replace('40', '30'), a, '2027-02-02').ok, 0); assert.equal(watch('bulletinHonors', `${t} Courses with more than fifty students are limited to 30 percent Honors grades.`, a, '2027-02-02').ok, 0);
});
test('no matter that is watched has the name of a rule, as both are kept in one file', async () => { const { RULES, watchAll } = await import('../../scraper/rules.mjs'), t = ['Students must complete 83 units to graduate. Courses are limited to 40 percent Honors grades. Students rank their choices and seats are given by lottery.']; const ids = Object.keys(watchAll({ bulletin: t, grades: t, registration: t }, {}, '2027-01-02')); assert.ok(ids.includes('bulletinHonors')); assert.deepEqual(ids.filter((k) => Object.hasOwn(RULES, k)), []); });
