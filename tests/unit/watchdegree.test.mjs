// A requirement that nobody foresaw: every sentence of the Bulletin that lays down something about the degree is known, and a new, missing or changed one is told.
import test from 'node:test'; import assert from 'node:assert/strict';
import { tellAll, watch, watched } from '../../scraper/rules.mjs';
const degreeSentences = (x) => watched('degree', x), watchDegree = (...a) => watch('degree', ...a), tellDegree = (r, told) => tellAll({ degree: r }, told).join();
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

test('every number that no rule of its own watches is in a sentence that is known, also where it stands beside "up to"', () => {
  const R = ['each student must complete 3 units of Supervised Analytic Writing and prepare a Substantial Paper of at least 2 units.', 'No more than a total of 5 units of ungraded credit in student-directed programs may be counted toward the degree.', 'In any term, a student may take at most 6 units of supervised research and supervised reading, no more than 3 of which may be for supervised reading.', 'The registrar’s permission is required for a student to take more than 3 units of supervised research with a single supervisor in a term.', 'Of the 12 possible units of outside credit, no more than 6 units of study in a foreign language may be counted toward the J.D.', 'An Intensive Semester can be taken for up to 12 units of credit.', 'At least 3 graded credits must be for the faculty-supervised research paper.', 'The dean must find that it will count for no more than 24 units of credit toward meeting degree requirements.', 'Attendance must be full-time for a period of 6 terms.'].map((x) => x[0].toUpperCase() + x.slice(1));
  const page = `${text} ${R.join(' ')}`, was = watchDegree(page, undefined, D); let n = 0;
  for (const s of R) for (const m of s.matchAll(/\b\d+\b/g)) { const now = s.slice(0, m.index) + (+m[0] + 1) + s.slice(m.index + m[0].length); assert.equal(watchDegree(page.replace(s, now), was, D).ok, 0, now); n++; } assert.equal(n, 12);
});
test('when we look for other sentences than before, that is no news from Yale', () => {
  const old = { ...known, net: 'older', says: known.says.slice(0, 9) }; assert.equal(watchDegree(text, old, D).ok, 1); assert.equal(watchDegree(text, { ...old, net: known.net }, D).ok, 0);
});
const B = ['Continuing students bid for courses during specified periods, October 26 to 29, 2027, and may change them later.', 'Bidding will open on Monday, June 24 at 9:00 a.m. and will close on July 1, 2027.', 'You may indicate up to five course bids: one first, one second, and three third choices.', 'Students are allocated courses on the basis of the ranked selections.', 'Courses without announced caps have a maximum enrollment of 150.', 'With the exception of some courses, waitlists are maintained by the registrar’s office.', 'You must inform the instructor if you drop a course.'], bids = B.join(' '), seats = watch('bidding', bids, undefined, D), now = (a, b) => { assert.ok(bids.includes(a), a); return watch('bidding', bids.replace(a, b), seats, D); };
test('how bids, ranks, seats and waitlists work is watched in the same way, and the owner is told', () => {
  assert.equal(watched('bidding', bids).length, 6); for (const [a, b] of [['on the basis of the ranked selections', 'by lottery, and ranks are no longer used'], ['on the basis of the ranked selections', 'at random'], ['up to five', 'up to three'], ['of 150', 'of 120'], ['the registrar’s office', 'the instructors'], [B[3], '']]) { const r = now(a, b); assert.equal(r.ok, 0, b); const t = tellAll({ bidding: r }).join(); assert.match(t, /course-registration.*bids, ranks, seats or waitlists.*lib\/bids\.js.*"compared"/); assert.doesNotMatch(t, /under "added"/); }
  assert.equal(watch('bidding', 'All places are allocated by lottery.', seats, D).ok, 0, 'a page cut down to one sentence');
});
test('the dates of the next year are no news', () => {
  for (const [a, b] of [['October 26 to 29, 2027', 'November 1 to 4, 2028'], ['Monday, June 24 at 9:00 a.m.', 'Thursday, May 30, at noon'], ['July 1, 2027', 'June 30'], ['may indicate', 'can indicate']]) assert.equal(now(a, b).ok, 1, b);
});
test('grades and bids: a second limit, a way to buy late bids, and points instead of ranks are noticed', () => {
  const G = 'Courses with more than fifteen students are limited to 40 percent Honors grades. Courses with fifteen or fewer students may be exempt from this limit.', B = 'Students rank the courses they bid on. No late bids or changes will be permitted. The waitlist is kept by the registrar.', g = watch('grading', G, undefined, D), b = watch('bidding', B, undefined, D);
  assert.equal(watch('grading', G + ' Courses with more than fifty students are limited to 30 percent Honors grades.', g, D).ok, 0); assert.equal(watch('grading', G.replace('this limit', 'the limit'), g, D).ok, 1);
  assert.equal(watch('bidding', B.replace('No late bids or changes will be permitted.', 'Late bids or changes will be permitted for a fee.'), b, D).ok, 0); assert.equal(watch('bidding', 'Each student receives 100 points to spread over the courses. ' + B, b, D).ok, 0); assert.equal(watch('bidding', B, b, D).ok, 1);
});
