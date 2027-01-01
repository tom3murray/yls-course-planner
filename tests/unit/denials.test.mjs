// Sentences that deny, take back or limit what they name. No text rule may conclude the opposite of them, or anything at all.
import './known.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import { relate, papersIn, signs } from '../../scripts/relations.mjs';
import { gradedBy } from '../../scripts/graded.mjs';
import { shortPapers, saysDue, weeklyPapers, placesIn, awayOf } from '../../site/js/lib/says.js';
import { gate, ownDeadline, firstClass, detectMaterials, asksFor, wayIn } from '../../site/js/lib/bids.js';
import { yearCatch, timeAsked, clinicSays } from '../../site/js/lib/clinics.js';

const course = (title, text, more = {}) => ({ title, text, en: 'limited', ...more });
/** Relates a small catalog, Torts, Evidence, a clinic with two halves, and the courses given. -> what was found for the first of them. */
function read(...list) {
  const all = [...list, course('Evidence', ''), course('Federal Income Taxation', ''), course('Aid Clinic: Fieldwork', '', { en: 'clinic' })], id = (t) => t.toLowerCase().replace(/[^a-z]+/g, '-');
  const offerings = all.map((c, i) => ({ id: `202701-${i}`, t: '202701', crn: `${i}`, g: id(c.title), title: c.title, en: c.en, ev: '', req: [] })), groups = all.map((c) => ({ id: id(c.title), title: c.title }));
  const failed = relate(groups, offerings, new Map(all.map((c, i) => [`202701-${i}`, c.text]))); return { g: groups[0], o: offerings[0], groups, failed };
}

test('a denied prerequisite is none', () => {
  for (const s of ['Evidence is not a prerequisite.', 'Students who have not taken Evidence must have taken it in another school.', 'Enrollment is limited to students who have not taken Evidence.', 'Open to students who have never taken Evidence.', 'Students need not have taken Evidence.', 'No prior course in Evidence is required.',
    'Students must have completed Evidence, unless they have worked in a court.', 'Evidence is a prerequisite only for the fieldwork.', 'Evidence is a prerequisite for LL.M. students.', 'Evidence was formerly a prerequisite.', 'Evidence is no longer a prerequisite.', 'Not open to students who have taken Evidence.', 'Students cannot have taken Evidence.', 'Neither Evidence nor Torts is a prerequisite.', 'Evidence isn’t a prerequisite.']) {
    const { g } = read(course('Trial Practice', s)); assert.equal(g.pre, undefined, s); assert.equal(g.rec, undefined, s);
  }
  assert.deepEqual(read(course('Trial Practice', 'Evidence is a prerequisite.')).g.pre, ['evidence']); assert.deepEqual(read(course('Trial Practice', 'Students must have taken Evidence.')).g.pre, ['evidence']);
});
test('a denied paper credit is no credit, and a denied yearlong is none', () => {
  for (const s of ['A paper in this class will not qualify for Supervised Analytic Writing credit.', 'Papers do not satisfy the Substantial Paper requirement.', 'Supervised Analytic Writing credit is not available.', 'No paper written here is eligible for Substantial Paper credit.', 'The paper cannot fulfill the Supervised Analytic Writing requirement.', 'Credit is available for a Substantial Paper unless the class is full.', 'Students are unable to fulfill the Substantial Paper requirement in this class.'])
    for (const k of ['saw', 'sp']) assert.notEqual(papersIn([s])[k], 1, s);
  assert.deepEqual(papersIn(['The paper may be eligible for Substantial Paper credit.', 'It will not qualify for Substantial Paper credit in spring.']), {}, 'two sentences that disagree say nothing');
  assert.deepEqual(papersIn(['Papers may satisfy the Substantial Paper requirement.']), { sp: 1 });
  for (const s of ['This is not a yearlong course.', 'The course is no longer a yearlong course.', 'Students are not expected to enroll for two semesters.', 'Formerly a yearlong course, it now runs for one term.', 'Students need not enroll in both terms.']) assert.equal(read(course('Housing', s)).o.yl, undefined, s);
  assert.equal(read(course('Housing', 'This is a yearlong course.')).o.yl, 1);
});
test('denied halves, limits and early choices of clinics', () => {
  for (const s of ['The seminar is not a co-requisite.', 'Students need not be enrolled in the fieldwork; the seminar and the fieldwork must not be taken together.', 'Students are not required to be enrolled in both the seminar and the fieldwork.']) assert.equal(read(course('Aid Clinic: Seminar', s, { en: 'clinic' })).o.pair, undefined, s);
  assert.deepEqual(read(course('Aid Clinic: Seminar', 'The seminar and the fieldwork must be taken simultaneously.', { en: 'clinic' })).o.pair, ['3']);
  for (const s of ['Selection for this course does not take place before limited-enrollment course bidding.', 'Students are no longer chosen before limited-enrollment course bidding.']) { assert.equal(read(course('Aid Clinic', s, { en: 'clinic' })).g.early, undefined, s); assert.equal(gate({ en: 'clinic', title: 'Aid Clinic', t: '202701' }, s).first, false, s); }
  assert.equal(read(course('Aid Clinic', 'Students may no longer be told that they may not start another clinic, except by the dean.', { en: 'clinic' })).g.solo, undefined);
});
test('graded work that is denied, or asked for in another class, is not asked for here', () => {
  for (const s of ['There will not be a final exam.', 'This class does not have a final exam.', 'No final exam or research paper is required.', 'The final exam is no longer given.', 'Students will not write a final paper.', 'Students must not submit a paper.', 'Students who had a final exam in another class may ask for more time.', 'A take-home exam was formerly given.', 'There won’t be a final exam.']) assert.equal(gradedBy(s).ev, undefined, s);
  assert.equal(gradedBy('No paper is required; the final exam is open book.').ev, 'Exam Required'); assert.equal(gradedBy('There is no final exam, but students must submit a 20-page paper.').ev, 'Paper Required');
});
test('small facts: a denied number, day, place or size is none', () => {
  assert.equal(shortPapers('Students will not write three short papers.'), ''); assert.equal(saysDue('There is no deadline for papers.'), false); assert.equal(weeklyPapers('There are no weekly response papers.'), false);
  assert.equal(placesIn('Enrollment is not limited to 15 students.'), 0); assert.equal(placesIn('Enrollment is limited to 15 students.'), 15);
  assert.equal(awayOf('No class will meet at the courthouse.'), ''); assert.equal(firstClass('Students on the waitlist need not attend the first class.'), false);
  assert.equal(ownDeadline('Applications will not be accepted if students apply by January 11.', '202701'), null);
  for (const s of ['Students need not submit a resume.', 'Please do not send a statement of interest.', 'No statement of interest is required.', 'You do not have to submit a transcript.', 'Applicants should not submit a statement or CV.']) { assert.equal(detectMaterials(s), null, s); assert.equal(asksFor(s), '', s); }
  assert.equal(asksFor('No background is needed, but students should submit a brief statement of interest.'), 'a brief statement of interest');
});
test('whom a class shuts out is never turned around', () => {
  const o = { t: '202701', crn: '1', en: 'clinic', title: 'Aid Clinic' }, third = { profile: { start: '202403' } }, second = { profile: { start: '202503' } }, at = (s, who) => yearCatch({ ...o }, s, who)?.text ?? '';
  assert.equal(at('Not open to third-year students.', second), ''); assert.equal(at('This clinic is not limited to second-year students.', third), ''); assert.equal(at('No preference is given to second-year students.', third), '');
  assert.equal(at('Open only to second- and third-year students.', third), ''); assert.equal(at('Open only to second- and third-year students.', second), ''); assert.match(at('Open only to third-year students.', second), /^Only for third-year/);
  assert.doesNotMatch(clinicSays({ ...o }, 'This clinic is not open to JD students.', null), /Open to JD/); assert.deepEqual(timeAsked('Students are not asked to keep two days open each week.'), []);
});
test('a class that takes nobody new, or not through bidding, is never one to put on the list', () => {
  const way = (s, more) => wayIn({ t: '202701', crn: '1', en: 'clinic', title: 'Aid Clinic', g: 'aid', prof: [], ...more }, { html: s, today: '2026-10-23' });
  for (const s of ['We are not accepting new students this term.', 'No new students will be accepted in spring.', 'The clinic will not be taking new students.', 'Selection takes place outside the bidding process.', 'Students are not chosen through bidding.']) assert.doesNotMatch(way(s), /Put (it|this class) on your list|rank you give/, s);
  assert.match(way('No new students will be accepted in the fall.'), /Put it on your list/, 'another season says nothing of this one');
});
test('no title can break the relations of the others, and one that fails is named', () => {
  const s = course('Trial Practice', 'Evidence is a prerequisite.');
  for (const t of ['Introduction to the Regulatory State', 'International Law and Foreign Relations in Practice', '((([', '$&$1', 'Torts', 'constructor', '__proto__', 'Evidence?']) { const r = read(s, course(t, `${t} is a prerequisite. Students must have taken ${t} or Evidence.`)); assert.deepEqual(r.g.pre, ['evidence'], t); assert.deepEqual(r.failed, [], t); }
  const g = ['bad', 'good', 'evidence'].map((id) => ({ id, title: id[0].toUpperCase() + id.slice(1) })), texts = new Map([['2', 'Evidence is a prerequisite.']]), get = texts.get.bind(texts); texts.get = (k) => { if (k === '1') throw new Error('unreadable'); return get(k); };
  const failed = relate(g, g.map((x, i) => ({ id: `${i + 1}`, t: '202701', crn: `${i + 1}`, g: x.id, title: x.title, req: [], en: 'open' })), texts); assert.deepEqual(failed, [{ id: 'bad', why: 'unreadable' }]); assert.deepEqual(g[1].pre, ['evidence']);
});
test('what a description speaks of is counted apart from what was found', () => {
  const s = signs('Evidence is a prerequisite. This is a yearlong course.', { yl: 1 }, { pre: ['evidence'] }); assert.equal(s.found.pre, true); assert.equal(s.asked.pre, true); assert.equal(s.asked.yl, true); assert.equal(s.found.paper, false);
});
