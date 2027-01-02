// A requirement that nobody foresaw: every sentence of the Bulletin that lays down something about the degree is known, and a new, missing or changed one is told.
import test from 'node:test'; import assert from 'node:assert/strict';
import { degreeSentences, tellDegree, watchDegree } from '../../scraper/rules.mjs';
const L = ['Each student must take four courses in the first term to earn the degree.', 'To graduate, students must, after the first term, complete at least 66 units of credit.', 'Each student must complete (1) a course in criminal law, (2) a course of at least 2 units in legal ethics, and (3) the writing requirements.', 'For graduation, each student must complete 3 units of Supervised Analytic Writing and prepare a Substantial Paper of at least 2 units.', 'For students who enter their penultimate term in the fall, the deadline for final certification is August 1.', 'At least 9 graded units must be taken in the second term.', 'No more than 10 units of credit for such programs may be counted.', 'In any term, a student may take at most 6 units of supervised research.', 'Students must take at least 64 units in scheduled classes.', 'At most 12 units of credit for outside courses may be counted.', 'Supervised Analytic Writing papers must be certified with a final grade of Pass or higher.', 'A student on a leave of absence must notify the dean within 30 days to keep the degree.'];
const D = '2028-09-01', text = L.join(' '), known = watchDegree(text, undefined, D), edit = (a, b) => { assert.ok(text.includes(a), a); return watchDegree(text.replace(a, b), known, D); };
test('the sentences about the degree are learned once, and the text itself is not kept', () => {
  assert.equal(degreeSentences(text).length, 11, 'a leave is no rule about the degree'); assert.equal(known.ok, 1); assert.ok(!JSON.stringify(known).includes('Supervised Analytic Writing and prepare')); assert.deepEqual(watchDegree(text, known, D), known); assert.equal(watchDegree('', known, D), known); assert.equal(watchDegree('Sign in to continue.', known, D), known, 'another page says nothing');
});
test('a new requirement, a changed number, a changed deadline and a deleted half are all noticed', () => {
  for (const [a, b] of [['and (3) the', '(3) a course in law and technology, and (4) the'], ['At least 9', 'Each student must complete 50 hours of pro bono service. At least 9'], ['complete 3 units', 'complete 4 units'], ['at least 2 units.', 'at least 3 units.'], [' and prepare a Substantial Paper of at least 2 units', ''], ['August 1', 'July 15'], ['August 1', 'July 1'], ['At least 9 graded units must be taken in the second term. ', '']]) {
    const r = edit(a, b); assert.equal(r.ok, 0, b); assert.equal(r.since, D); const t = tellDegree(r); assert.match(t, /catalog\.yale\.edu/); assert.match(t, /"compared"/); assert.deepEqual(r.says, known.says); assert.equal(watchDegree(text, r, '2028-10-01').ok, 1, 'Yale took it back');
  }
});
test('other words for the same rule, and other matters, are no alarm', () => {
  for (const [a, b] of [['To graduate, students must, after the first term, complete', 'To graduate, every student must, after the first term, complete'], ['may be counted.', 'can be counted.'], ['within 30 days', 'within 40 days']]) assert.equal(edit(a, b).ok, 1, b);
});
test('a difference stays until a person compared the pages since', () => {
  const now = text.replace('August 1', 'July 15'), r = watchDegree(now, known, D), on = (is) => ({ numbers: {}, compared: { is } });
  assert.equal(watchDegree(now, r, '2029-01-01', on('')).since, D); assert.equal(watchDegree(now, r, '2029-01-01', on('2028-08-01')).ok, 0); const done = watchDegree(now, r, '2029-01-01', on('2028-09-03')); assert.equal(done.ok, 1); assert.equal(watchDegree(now, done, '2029-02-01', on('2028-09-03')).ok, 1);
  assert.equal(tellDegree(r, r.now.concat()).includes('New or changed'), false, 'a sentence told with its rule is not told twice');
});
