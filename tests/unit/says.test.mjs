// What only a description states: short papers, due dates, places, and a class away from the Law School. Read from every description of the site.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { awayOf, placesIn, saysDue, shortPapers, walkTo } from '../../site/js/lib/says.js';

test('short papers have their number only where the description gives one', () => {
  assert.equal(shortPapers('Grading will be based on two writing assignments during the term. Students may elect to substitute a longer research paper for the two shorter writing assignments.'), 'two, during the term');
  assert.equal(shortPapers('This class will require 10 weekly reaction papers.'), 'ten, one each week');
  assert.equal(shortPapers('Students will complete three short response papers during the term and a longer final assignment.'), 'three, during the term, and a longer final assignment', 'nothing larger is left out');
  for (const s of ['Students will be required to write a series of short reaction papers.', 'Those interested in enrolling for one unit of credit will be required to draft two short reaction papers.', '', undefined, null]) assert.equal(shortPapers(s), '');
});
test('a due date is said to be missing only where the description is silent', () => {
  assert.ok(saysDue('The paper for the course will be due at the end of the spring semester.')); assert.ok(saysDue('Evaluation is based on weekly response papers.'));
  for (const s of ['Topics include due process. A paper is required.', 'The course will meet weekly, and students write final papers.', undefined]) assert.equal(saysDue(s), false);
});
test('places', () => { assert.equal(placesIn('The clinic may accept up to 6 students.'), 6); assert.equal(placesIn('Enrollment limited to twelve students.'), 12); for (const s of ['Enrollment limited to students who have completed the program.', 'Open to all students.', undefined]) assert.equal(placesIn(s), 0); });

const walk = 'Offices are located at 205 Orange St., a 10-15 minute walk from the Law School. All seminar classes and other group meetings will be held at the office.', court = 'On the first and last days, the class will meet in a room at the Law School; on other dates the class will meet in the courtroom at 157 Church Street.';
test('away from the Law School, without the street or the room', () => {
  assert.equal(awayOf(walk), 'meets a 10 to 15 minute walk from the Law School'); assert.equal(awayOf(court), 'usually meets away from the Law School');
  for (const s of ['The class will meet at 4:10 PM.', 'The first class meeting will be held in SLB 121.', 'The class will meet at the Law School.', 'Our offices are a 10-15 minute walk from the Law School.', undefined]) assert.equal(awayOf(s), '');
});
test('back to back, both classes say it, and only when there is little time', () => {
  const a = { title: 'Criminal Procedure', m: [[3, 790, 900]] }, b = { title: 'Reentry', m: [[3, 910, 1020]] }, c = { title: 'Later', m: [[3, 1060, 1100]] }, d = { title: 'Other day', m: [[2, 1030, 1100]] }, text = (o) => (o === b ? walk : '');
  assert.equal(walkTo(b, [d, c, a], text), 'Starts 10 minutes after Criminal Procedure ends, and meets a 10 to 15 minute walk from the Law School');
  assert.equal(walkTo(a, [b], text), 'Ends 10 minutes before Reentry starts, which meets a 10 to 15 minute walk from the Law School');
  assert.equal(walkTo(b, [c, d], text), ''); assert.equal(walkTo(a, [c], text), ''); assert.equal(walkTo(a, [b], () => walk), '', 'both are there');
});
test('no answer names a street or a room, in any term', () => {
  const core = JSON.parse(readFileSync(new URL('../fixtures/core.json', import.meta.url)));
  for (const t of new Set(core.offerings.map((o) => o.t))) for (const html of Object.values(JSON.parse(readFileSync(new URL(`../fixtures/desc-${t}.json`, import.meta.url))))) { assert.match(awayOf(html), /^(|usually meets away from the Law School|meets a \d+ to \d+ minute walk from the Law School)$/); assert.match(shortPapers(html), /^(|(one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve|\d+)(, one each week|, during the term)?(, and an? (longer )?final (assignment|paper|project))?)$/); }
});
test('a due date, a take home exam and "one or two" papers are read right', () => {
  for (const s of ['The writing assignment is due at the end of reading period.', 'Each student will write a research paper, which must be submitted by the end of the Fall term.']) assert.ok(saysDue(s), s);
  assert.equal(shortPapers('Final exam and one or two short papers required.'), ''); assert.equal(shortPapers('Two short papers required.'), 'two');
});
test('the details say that a due date is not posted, once, beside what is missing of the exam', async () => {
  const { workLine } = await import('../../site/js/components/details.js');
  assert.equal(workLine({ ev: 'Paper Required' }, null, '', true), 'Paper. Not posted: when it is due');
  assert.equal(workLine({ ev: 'Multiple/Short Response Papers' }, null, 'This class will require 10 weekly reaction papers.', true), 'Short papers: ten, one each week');
  assert.equal(workLine({ ev: 'Paper Required' }, null, 'About courts.', true), 'Paper. Not found in the description: when it is due'); assert.match(workLine({ ev: 'Exam Required' }, null, 'Research paper and take home exam required.', true), /The description says more about it/);
  const both = workLine({ ev: 'Exam with Paper Option', ex: { s: '2027-05-07' } }, null, '', true); assert.match(both, /Not posted: its length, open book or not, and when the paper is due$/); assert.equal(both.match(/Not posted/g).length, 1);
  assert.doesNotMatch(workLine({ ev: 'Paper Required' }, null, ''), /due/, 'a class that is over has no due date to wait for'); assert.doesNotMatch(workLine({ ev: 'Exam Required' }, null, '', true), /due/);
});
