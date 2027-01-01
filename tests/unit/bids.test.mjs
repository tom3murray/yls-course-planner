import test from 'node:test'; import assert from 'node:assert/strict';
import { clinicSays } from '../../site/js/lib/clinics.js';
import { KEY_DATES, phaseFor, candidates, bidPlan, bidsOf, move, lateChances, detectMaterials, listText, seatStep, stageLine, wayIn, wayTag, askNow, ownDeadline, askWho, firstClass, situations } from '../../site/js/lib/bids.js';
import { blank } from '../../site/js/lib/store.js';
const o = (crn, extra) => ({ id: crn, crn, g: 'g' + crn, t: '202701', sec: '01', title: 'C' + crn, prof: [], u: 3, en: 'open', req: [], m: [], ...extra });
const list = [o('1', { en: 'limited', m: [[1, 600, 700]] }), o('2', { en: 'limited' }), o('3', { m: [[1, 650, 750]] }), o('4'), o('5', { en: 'permission', wl: 1 })];
const D = { byTerm: new Map([['202701', list]]) };

test('phases for Spring 2027 and an estimated term', () => {
  const p = (d) => phaseFor('202701', d).id;
  assert.deepEqual(['2026-10-01', '2026-10-29', '2026-11-05', '2026-12-31', '2027-01-20', '2027-03-01'].map(p), ['before', 'bidding', 'review', 'results', 'adddrop', 'done']);
  assert.equal(phaseFor('202703', '2026-12-31').estimate, true);
  assert.ok(KEY_DATES.every((x) => x.term && x.id && x.label && x.start && x.source));
});
test('candidates, ordering and list text', () => {
  const s = blank(); s.sched['202701'] = { active: 0, list: [{ picks: ['1', '2'] }] }; s.interest = { g4: 'must', g3: 'maybe' };
  const c = candidates(D, s, '202701'); assert.deepEqual(c.map((x) => x.crn).sort(), ['1', '2', '3', '4']);
  s.bids['202701'] = { order: { limited: ['2', '1'] } };
  const plan = bidPlan(c, bidsOf(s, '202701'));
  assert.deepEqual(plan[0].items.map((x) => x.crn), ['2', '1']);
  assert.match(listText(plan, 'Spring 2027'), /1\. C2 .*CRN 2/);
  assert.deepEqual(move([1, 2, 3], 2, 0), [3, 1, 2]); assert.deepEqual(move([1, 2], 0, -1), [1, 2]);
});
test('every class that still takes applications is named with its day, while that day is ahead', () => {
  const o = { t: '202701', crn: '9', en: 'permission', title: 'Policy Lab' }, text = { 9: 'Interested students should submit a statement of interest by 5:00 pm on Monday, January 11th.' };
  assert.deepEqual(lateChances([o], text, '2027-01-11'), [{ o, day: '2027-01-11' }]); assert.deepEqual(lateChances([o], text, '2027-01-12'), []); assert.deepEqual(lateChances([o], null, '2027-01-02'), []);
});
test('detects materials with a short quote', () => {
  const m = detectMaterials('About the course. Course Application Information: Students should submit a statement of interest and a CV by Friday.');
  assert.deepEqual(m.needs, ['statement', 'resume or CV']); assert.ok(m.quote.split(' ').length <= 8);
  assert.equal(detectMaterials('We study financial statements and applications of law.'), null);
});

test('add/drop periods follow the official calendar', () => {
  assert.equal(phaseFor('202701', '2027-01-14').id, 'adddrop');
  assert.equal(phaseFor('202603', '2026-09-03').id, 'adddrop');
  assert.equal(phaseFor('202603', '2026-09-04').id, 'done');
});
test('deadlines follow the day at Yale, not on the device', async () => {
  const { yaleDay } = await import('../../site/js/lib/format.js'), late = new Date('2026-10-30T03:30:00Z'); // 11:30 PM on October 29 in New Haven
  assert.equal(yaleDay(late), '2026-10-29'); assert.equal(phaseFor('202701', late).id, 'bidding'); assert.equal(phaseFor('202701', new Date('2026-10-30T04:30:00Z')).id, 'review');
});

test('a class on the schedule says what it needs, and nothing once the student is in', () => {
  const o = { en: 'limited' }, p = { en: 'permission' };
  assert.equal(seatStep(o, 'bidding'), 'Rank it when you bid'); assert.equal(seatStep(p, 'before', undefined, 'Permission and application'), 'Ask for permission and apply'); assert.equal(seatStep(o, 'results'), ''); assert.equal(seatStep(p, 'adddrop'), 'Ask if a place is still free'); assert.equal(seatStep({ en: 'clinic' }, 'results'), 'Ask if a place is still free');
  assert.equal(seatStep(o, 'adddrop', 'wait'), ''); assert.match(seatStep(o, 'adddrop', 'wait', '', 'Students on the waiting list must attend the first class.'), /^Go to the first class/); for (const x of [seatStep(o, 'results', 'in'), seatStep(o, 'done'), seatStep({ en: 'open' }, 'bidding')]) assert.equal(x, '');
});

test('every stage says what one can still do and when, from the dates', () => {
  const at = (d, t = '202701') => stageLine(t, d);
  assert.equal(at('2026-10-01'), 'Bidding runs October 22 to 29.'); assert.equal(at('2026-10-29'), 'Bidding is open. Submit your list by October 29.');
  assert.match(at('2026-11-10'), /^Bidding is over, and results come out about November 23\./); assert.equal(at('2027-01-01'), 'You can add classes with free seats from January 14 to 26. Bidding is over.');
  assert.equal(at('2027-01-20'), 'You can add classes with free seats until January 26. Bidding is over.'); assert.equal(at('2027-01-27'), 'Add/drop ended January 26.');
  assert.equal(at('2027-03-01', '202703'), 'Bidding runs about June 25 to July 9.', 'dates we only estimate say so');
});
test('the way into one class follows the stage, how it enrolls and its description', () => {
  const way = (x, html, today = '2027-01-01', D) => wayIn(o('9', x), { D, html, today }), ran = (...t) => ({ group: new Map([['g9', { off: t.map((x) => ({ t: x })) }]]) });
  const cv = 'Permission of the instructors required. Students should submit a CV by 4:30 p.m. on the last day of the bidding period.';
  assert.equal(way({ en: 'limited' }), 'Bidding is over. You can add this class from January 14 to 26 if a seat is free. YLS:Courses shows free seats after you sign in.');
  assert.match(way({ wl: 1 }, '', '2027-01-20'), /until January 26 if a seat is free, or join its waitlist\./); assert.match(way({ en: 'limited' }, '', '2026-10-25'), /^Bidding is open until October 29\. Seats go mostly by/);
  assert.match(way({ en: 'permission' }, cv), /^Bidding is over\. Ask the professor/);
  assert.match(way({ en: 'clinic' }, cv, undefined, ran('202603', '202701')), /The next chance is normally bidding for Fall 2027, about June 25 to July 9\.$/);
  assert.match(way({ en: 'clinic' }, cv, undefined, ran('202601', '202701')), /bidding for Spring 2028, about October 22 to 29\.$/); assert.match(way({ en: 'clinic' }, cv, undefined, ran('202301')), /Ask the clinic when it next takes students\.$/);
  assert.match(way({ en: 'clinic', title: 'Advanced Aid Clinic' }, 'Open only to students who have completed the Aid Clinic.'), /^Only if you were in the clinic before\./);
  assert.match(way({ en: 'clinic', title: 'Advanced Aid Clinic' }, 'The Fall term section is open to new students. Continuing students rank it last.'), /^Bidding is over/);
  assert.match(way({ en: 'clinic' }, 'Permission of the instructors is not required for this course.'), /You can add this class from/); assert.equal(way({ en: 'limited' }, '', '2027-02-10'), 'Add/drop ended January 26.');
});
test('a class with its own last day to apply stays open until then', () => {
  const html = '<p>Interested students should add themselves to the waiting list and submit a CV to Professor Lee by 5:00 pm on Monday, January 11th.</p>', way = (today) => wayIn(o('9', { en: 'permission' }), { html, today });
  assert.equal(ownDeadline(html, '202701'), '2027-01-11'); assert.equal(ownDeadline('Statements should be submitted by November 1.', '202701'), '2026-11-01'); assert.equal(ownDeadline('Papers must be submitted by May 6.', '202701'), null);
  assert.equal(way('2027-01-11'), 'You can still apply, until January 11. The description says how.'); assert.match(way('2027-01-12'), /^Bidding is over\. Ask the professor/);
});
test('the second term of a yearlong class is for those who began, and the next chance is the season it starts in', () => {
  const D = (from) => ({ group: new Map([['x', { id: 'x', yl: { from }, off: ['202503', '202601', '202603', '202701'].map((t) => ({ t })) }]]) }), o = { t: '202701', g: 'x', title: 'X', en: 'clinic', yl: 1, req: [] }, today = '2027-01-01';
  assert.equal(wayIn(o, { D: D('fall'), html: '', today }), 'Only if you took it in fall. This is its second half.');
  assert.match(wayIn(o, { D: D('spring'), html: 'Permission of the instructor required.', today }), /normally bidding for Spring 2028/);
});
test('a row says in a few words how a clinic stands, and never more than its details', () => {
  const tag = (x, html, today = '2027-01-01') => wayTag(o('9', { en: 'clinic', ...x }), html, today), cv = 'Students should submit a statement of interest and a CV.';
  assert.equal(tag({}, cv), 'Bidding over, ask the clinic'); assert.equal(tag({ en: 'permission' }, cv), 'Bidding over, ask the professor'); assert.equal(tag({}, 'About law.'), 'Bidding over, ask the clinic'); assert.equal(tag({}, undefined), 'Bidding over, ask the clinic', 'before the descriptions arrive');
  assert.equal(tag({}, cv, '2027-03-01'), 'Bidding over'); assert.equal(tag({}, cv, '2026-10-25'), null, 'while bidding is open the kind of class says how'); assert.equal(tag({ en: 'open' }, cv), ''); assert.equal(tag({ en: 'limited' }, cv), ''); assert.equal(tag({}, 'Permission of the instructors is not required.'), '');
  const own = 'Interested students must submit an application by 5:00 p.m. on Monday, January 11th.'; assert.equal(tag({ en: 'permission' }, own), 'Apply by January 11'); assert.match(tag({ en: 'permission' }, own, '2027-01-12'), /^Bidding over, ask/);
  const first = 'Open only to students who were enrolled in Rule of Law Clinic in the previous fall term.'; assert.equal(tag({}, first), 'Only if you were in the clinic before'); assert.match(wayIn(o('9', { en: 'clinic' }), { html: first, today: '2027-01-01' }), /^Only if you were in the clinic before/);
  assert.equal(askNow('202701', '2026-10-25'), false); assert.equal(askNow('202701', '2026-11-05'), true);
});
test('after the results each way bidding can have ended has its own next step, with the dates of the calendar', () => {
  const at = (today, notice) => Object.fromEntries(situations('202701', { today, notice })), jan = at('2027-01-01', 'Waiting list offers will resume in early January.'); assert.equal(Object.keys(jan).length, 5);
  assert.match(jan['If a class is full, or you are on its waitlist'], /^Join its waitlist if it has one\. Then wait for an email that offers you a place\. You normally have 24 hours to answer\. YLS:Courses now says: “Waiting list offers will resume[^”]*” Clinics .*add another class with a free seat, by January 26\.$/); assert.match(jan['If you want a clinic'], /the Registrar if you can add it from January 14 to 26\. Some clinics settle their students before then\. First-year students can begin clinics in spring\. The next bidding is for Fall 2027, about June 25 to July 9\. Clinics that start only in spring have theirs about October 22 to 29\.$/);
  assert.match(at('2027-01-01', 'Waiting list offers will resume with extended response times.')['If a class is full, or you are on its waitlist'], /response times\.” It does not say how long\./);
  assert.match(jan['If you did not bid, or need more'], /^Add any class that is open to anyone and has a free seat\. Where you need permission, ask the professor now\. YLS:Courses is for bidding .*\. Yale Hub is for adding and dropping\./); // the two sites of the school, in the Registrar's words
  const drop = 'If a class changes, or you want to drop it'; assert.match(jan[drop], /^Before January 14, email registrar\.law@yale\.edu\. From then on, drop it on Yale Hub\. The last day is January 26\..*cannot be dropped/); assert.match(at('2027-01-20')[drop], /^Drop it on Yale Hub\. The last day is January 26\./);
  assert.doesNotMatch(jan['If you got classes'], /Confirm/); assert.match(at('2026-12-01')['If you got classes'], /Confirm .* by December 7\./); assert.match(at('2027-01-20')['If you want a clinic'], /until January 26/); assert.doesNotMatch(at('2027-01-01', 'The server is down on Friday.')['If a class is full, or you are on its waitlist'], /server/);
  for (const d of ['2026-10-25', '2026-11-10', '2027-02-01']) assert.deepEqual(situations('202701', { today: d }), []);
});
test('one asks a professor by name, and a waitlisted class never reads as if one could simply add it', () => {
  assert.equal(askWho({ en: 'clinic', prof: [] }), 'the clinic'); assert.equal(askWho({ en: 'clinic', prof: ['Ann Lee', 'Bo Ray'] }), 'Ann Lee or Bo Ray'); assert.equal(askWho({ prof: ['A B', 'C D', 'E F'] }), 'A B, C D or another of its professors');
  const say = (x, status, html = '', today = '2027-01-01') => wayIn(o('9', x), { html, status, today }); assert.match(say({ en: 'clinic', prof: ['Ann Lee'] }), /Ask Ann Lee if a place is still free/); assert.equal(say({ en: 'limited' }, 'in'), '');
  assert.equal(say({ en: 'limited' }, 'wait'), 'You are on the waitlist. Answer any offer you get.'); assert.match(say({ en: 'limited' }, 'wait', 'First-day attendance is required to hold a place in the class or on the waiting list.'), /Go to the first class/);
  assert.equal(firstClass('The first class is on Monday. Ask about the waiting list.'), false);
});
test('a clinic says who can take it and how much time it takes, only in the words of its description', () => {
  const o = (title) => ({ title, en: 'clinic', req: [], prof: [] }), at = (title, html) => clinicSays(o(title), html);
  assert.equal(at('Immigrant Rights Clinic: Seminar', 'This clinic is open to JD and LLM students.'), 'Open to JD and LLM students. Not posted: hours a week');
  assert.equal(at('Housing Clinic: Seminar', 'Students are expected to devote at least 8 to 12 hours outside of class to their clients’ cases each week.'), 'At least 8 to 12 hours a week outside class');
  assert.equal(at('Reentry Clinic', 'Open only to J.D. students.'), 'Open only to JD students. Not posted: hours a week');
  assert.doesNotMatch(at('Appellate Clinic', 'The course is open to second-year and third-year JD students.'), /limit by year/);
  for (const x of ['Advanced Housing Clinic']) assert.equal(at(x, 'Open only to JD students.'), ''); assert.equal(at('Housing Clinic', undefined), ''); assert.equal(clinicSays({ ...o('Evidence'), en: 'open' }, 'Open only to JD students.'), '');
});
