import test from 'node:test'; import assert from 'node:assert/strict';
import { clinicSays } from '../../site/js/lib/clinics.js';
import { useDates, came, TERM_DATES } from '../../site/js/lib/dates.js'; import { addOver, phaseFor, detectMaterials, seatStep, stageLine, wayIn, wayTag, askNow, ownDeadline, askWho, firstClass } from '../../site/js/lib/bids.js';
import { blank } from '../../site/js/lib/store.js';
// The days of two terms as Yale gave them. 202703 has none, and then nothing says at which stage it is.
useDates({ enroll: { 202603: { bidding: ['2026-06-25', '2026-07-09'], adddrop: ['2026-08-24', '2026-09-03'] }, 202701: { bidding: ['2026-10-22', '2026-10-29'], adddrop: ['2027-01-14', '2027-01-26'] } }, usual: { fall: { bidding: ['06-25', '07-09'], adddrop: ['08-24', '09-03'] }, spring: { bidding: ['10-22', '10-29'], adddrop: ['01-14', '01-26'] } } });
const o = (crn, extra) => ({ id: crn, crn, g: 'g' + crn, t: '202701', sec: '01', title: 'C' + crn, prof: [], u: 3, en: 'open', req: [], m: [], ...extra });
const list = [o('1', { en: 'limited', m: [[1, 600, 700]] }), o('2', { en: 'limited' }), o('3', { m: [[1, 650, 750]] }), o('4'), o('5', { en: 'permission', wl: 1 })];
const D = { byTerm: new Map([['202701', list]]) };

test('phases, and none for a term without official dates', () => {
  const p = (d) => phaseFor('202701', d).id;
  assert.deepEqual(['2026-10-01', '2026-10-29', '2026-11-05', '2026-12-31', '2027-01-20', '2027-03-01'].map(p), ['before', 'bidding', 'results', 'results', 'adddrop', 'done']);
  for (let d = Date.parse('2027-01-01T12:00Z'); d < Date.parse('2027-12-31T12:00Z'); d += 864e5) { const day = new Date(d).toISOString().slice(0, 10); assert.equal(phaseFor('202703', day).id, 'unknown', day); } assert.equal(phaseFor('202703', '2028-01-01').id, 'done', 'the term is over');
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
  assert.equal(yaleDay(late), '2026-10-29'); assert.equal(phaseFor('202701', late).id, 'bidding'); assert.equal(phaseFor('202701', new Date('2026-10-30T04:30:00Z')).id, 'results');
});

test('a class on the schedule says what it needs, and nothing once the student is in', () => {
  const o = { en: 'limited' }, p = { en: 'permission' };
  assert.equal(seatStep(o, 'bidding'), 'Bid for it'); assert.equal(seatStep(p, 'before', undefined, 'Permission and application'), 'Ask for permission and apply'); assert.equal(seatStep(o, 'results'), ''); assert.equal(seatStep(p, 'adddrop'), 'Ask if a place is still free'); assert.equal(seatStep({ en: 'clinic' }, 'results'), 'Ask if a place is still free');
  assert.equal(seatStep(o, 'adddrop', 'wait'), ''); assert.match(seatStep(o, 'adddrop', 'wait', '', 'Students on the waiting list must attend the first class.'), /^Go to the first class/); for (const x of [seatStep(o, 'results', 'in'), seatStep(o, 'done'), seatStep({ en: 'open' }, 'bidding')]) assert.equal(x, '');
});

test('every stage says what one can still do and when, from the dates', () => {
  const at = (d, t = '202701') => stageLine(t, d);
  assert.equal(at('2026-10-01'), 'Bidding runs October 22 to 29.'); assert.equal(at('2026-10-29'), 'Bidding is open. Submit your list by October 29.');
  assert.equal(at('2026-11-10'), at('2027-01-01')); assert.equal(at('2027-01-01'), 'You can add classes with free seats from January 14 to 26. Bidding is over.');
  assert.equal(at('2027-01-20'), 'You can add classes with free seats until January 26. Bidding is over.'); assert.equal(at('2027-01-27'), 'Add/drop ended January 26.');
  assert.equal(at('2027-07-12', '202703'), 'Bidding is usually from late June to early July. See YLS:Courses for the dates.'); assert.equal(at('2027-10-25', '202801'), 'Bidding is usually in late October. See YLS:Courses for the dates.');
});
test('from a guess nothing says that bidding is over, or that there is time left', () => {
  const html = 'Students should submit a CV.', FLAT = /Bidding (is|was|over|runs)(?! usually)|is open|until|\bfrom [A-Z]\w+ \d|ended|Rank|list\b/;
  for (let m = 1; m < 13; m++) { const day = `2027-${String(m).padStart(2, '0')}-12`; assert.equal(askNow('202703', day), false); assert.doesNotMatch(stageLine('202703', day), FLAT);
    for (const en of ['open', 'limited', 'permission', 'clinic']) { const x = { ...o('9', { en }), t: '202703' }; assert.doesNotMatch(wayIn(x, { html, today: day }), FLAT, en); assert.doesNotMatch(wayTag(x, html, day) ?? '', FLAT); assert.doesNotMatch(seatStep(x, phaseFor('202703', day).id), FLAT); } }
  TERM_DATES['202703'] = { start: '2027-08-25' }; assert.match(stageLine('202703', '2027-08-26'), /^Add\/drop is usually from late August to early September\. See/); delete TERM_DATES['202703'];
  const was = came.enroll; came.enroll = { 202703: { bidding: ['2027-06-24', '2027-07-08'] } }; assert.equal(stageLine('202703', '2027-07-09'), 'Bidding is over. Add/drop is usually from late August to early September. See YLS:Courses for the dates.'); assert.match(wayIn({ ...o('9', { en: 'limited' }), t: '202703' }, { today: '2027-07-09' }), /You can add this class in add\/drop if a seat is free\. Add\/drop is usually/);
  came.enroll = { 202703: { adddrop: ['2027-08-24', '2027-09-03'] } }; assert.equal(stageLine('202703', '2027-07-09'), 'Bidding is usually from late June to early July. See YLS:Courses for the dates. You can add classes with free seats from August 24 to September 3.', 'bidding comes first'); assert.equal(stageLine('202703', '2027-07-24'), 'You can add classes with free seats from August 24 to September 3.', 'two weeks after its usual end');
  assert.equal(stageLine('202703', '2027-09-04'), 'Add/drop ended September 3.'); assert.equal(stageLine('202703', '2028-09-04'), 'Add/drop ended September 3, 2027.');
  came.enroll = { 202703: { bidding: ['2027-06-24', '2027-07-08'] } }; assert.equal(stageLine('202703', '2027-10-10'), 'Add/drop is usually over by now. See YLS:Courses for the dates.', 'bidding was known, the days of add/drop never came'); assert.equal(stageLine('202703', '2028-01-10'), 'Add/drop has ended.'); came.enroll = { 202703: { adddrop: ['2027-08-24', '2027-09-03'] } };
  assert.deepEqual(['2027-09-03', '2027-09-04'].map((d) => addOver('202703', d)), [false, true]);
  came.enroll = was; assert.deepEqual(['2027-09-17', '2027-09-18'].map((d) => addOver('202703', d)), [false, true], 'without a day: two weeks after the usual one'); const u = came.usual; came.usual = {}; assert.equal(stageLine('202703', '2027-07-09'), 'YLS:Courses has the dates of bidding.'); came.usual = u;
});
test('the way into one class follows the stage, how it enrolls and its description', () => {
  const way = (x, html, today = '2027-01-01') => wayIn(o('9', x), { html, today });
  const cv = 'Permission of the instructors required. Students should submit a CV by 4:30 p.m. on the last day of the bidding period.';
  assert.equal(way({ en: 'limited' }), 'Bidding is over. You can add this class from January 14 to 26 if a seat is free. Look for free seats on YLS:Courses.');
  assert.match(way({ wl: 1 }, '', '2027-01-20'), /until January 26 if a seat is free, or join its waitlist\./); assert.match(way({ en: 'limited' }, '', '2026-10-25'), /^Bidding is open until October 29\. Put this class on your list\. Seats are limited\.$/);
  assert.match(way({ en: 'permission' }, cv), /^Bidding is over\. Ask the professor/);
  for (const day of ['2027-01-01', '2027-03-01']) assert.doesNotMatch(way({ en: 'clinic' }, cv, day), /next|normally|usually/, 'nobody knows when a clinic takes students again'); assert.match(way({ en: 'clinic' }, cv, '2026-10-25'), /^Bidding is open until October 29\. Put it on your list and send what the description asks for\. The clinic chooses\.$/); assert.match(way({ en: 'clinic' }, 'About law.', '2026-10-25'), /Put it on your list\. The clinic chooses\.$/);
  assert.match(way({ en: 'clinic', title: 'Advanced Aid Clinic' }, 'Open only to students who have completed the Aid Clinic.'), /^Only if you were in the clinic before\./);
  assert.match(way({ en: 'clinic', title: 'Advanced Aid Clinic' }, 'The Fall term section is open to new students. Continuing students rank it last.'), /^Bidding is over/);
  assert.match(way({ en: 'clinic' }, 'Permission of the instructors is not required for this course.'), /You can add this class from/); assert.equal(way({ en: 'limited' }, '', '2027-02-10'), 'Add/drop ended January 26.');
});
test('a class with its own last day to apply stays open until then', () => {
  const html = '<p>Interested students should add themselves to the waiting list and submit a CV to Professor Lee by 5:00 pm on Monday, January 11th.</p>', way = (today) => wayIn(o('9', { en: 'permission' }), { html, today });
  assert.equal(ownDeadline(html, '202701'), '2027-01-11'); assert.equal(ownDeadline('Statements should be submitted by November 1.', '202701'), '2026-11-01'); assert.equal(ownDeadline('Papers must be submitted by May 6.', '202701'), null); assert.equal(ownDeadline('Students from elsewhere in the University should submit a statement by November 1.', '202701'), null, 'law students bid');
  assert.equal(ownDeadline(html.replace('Monday', 'Tuesday'), '202701'), null, 'the weekday is that of another year, and so is the text');
  assert.equal(way('2027-01-11'), 'You can still apply, until January 11. The description says how.'); assert.match(way('2027-01-12'), /^Bidding is over\. Ask the professor/);
});
test('the second term of a yearlong class is for those who began', () => {
  const D = (from) => ({ group: new Map([['x', { id: 'x', yl: { from }, off: ['202503', '202601', '202603', '202701'].map((t) => ({ t })) }]]) }), o = { t: '202701', g: 'x', title: 'X', en: 'clinic', yl: 1, req: [] }, today = '2027-01-01';
  assert.equal(wayIn(o, { D: D('fall'), html: '', today }), 'Only if you took it in fall. This is its second half.');
});
test('a row says in a few words how a clinic stands, and never more than its details', () => {
  const tag = (x, html, today = '2027-01-01') => wayTag(o('9', { en: 'clinic', ...x }), html, today), cv = 'Students should submit a statement of interest and a CV.';
  assert.equal(tag({}, cv), 'Bidding over, ask the clinic'); assert.equal(tag({ en: 'permission' }, cv), 'Bidding over, ask the professor'); assert.equal(tag({}, 'About law.'), 'Bidding over, ask the clinic'); assert.equal(tag({}, undefined), 'Bidding over, ask the clinic', 'before the descriptions arrive');
  assert.equal(tag({}, cv, '2027-03-01'), 'Bidding over'); assert.equal(tag({}, cv, '2026-10-25'), null, 'while bidding is open the kind of class says how'); assert.equal(tag({ en: 'open' }, cv), ''); assert.equal(tag({ en: 'limited' }, cv), ''); assert.equal(tag({}, 'Permission of the instructors is not required.'), '');
  const own = 'Interested students must submit an application by 5:00 p.m. on Monday, January 11th.'; assert.equal(tag({ en: 'permission' }, own), 'Apply by January 11'); assert.match(tag({ en: 'permission' }, own, '2027-01-12'), /^Bidding over, ask/);
  const first = 'Open only to students who were enrolled in Rule of Law Clinic in the previous fall term.'; assert.equal(tag({}, first), 'Only if you were in the clinic before'); assert.match(wayIn(o('9', { en: 'clinic' }), { html: first, today: '2027-01-01' }), /^Only if you were in the clinic before/);
  assert.equal(askNow('202701', '2026-10-25'), false); assert.equal(askNow('202701', '2026-11-05'), true);
});
test('one asks a professor by name, and a waitlisted class never reads as if one could simply add it', () => {
  assert.equal(askWho({ en: 'clinic', prof: [] }), 'the clinic'); assert.equal(askWho({ en: 'clinic', prof: ['Ann Lee', 'Bo Ray'] }), 'Ann Lee or Bo Ray'); assert.equal(askWho({ prof: ['A B', 'C D', 'E F'] }), 'A B, C D or another of its professors');
  const say = (x, status, html = '', today = '2027-01-01') => wayIn(o('9', x), { html, status, today }); assert.match(say({ en: 'clinic', prof: ['Ann Lee'] }), /Ask Ann Lee if a place is still free/); assert.equal(say({ en: 'limited' }, 'in'), '');
  assert.equal(say({ en: 'limited' }, 'wait'), 'You are on the waitlist. Answer any offer you get.'); assert.match(say({ en: 'limited' }, 'wait', 'First-day attendance is required to hold a place in the class or on the waiting list.'), /Go to the first class/);
  assert.equal(firstClass('The first class is on Monday. Ask about the waiting list.'), false);
});
test('a clinic says how much time it takes, only in the words of its description', () => {
  const o = (title) => ({ title, en: 'clinic', req: [], prof: [] }), at = (title, html) => clinicSays(o(title), html);
  assert.equal(at('Immigrant Rights Clinic: Seminar', 'This clinic is open to JD and LLM students.'), '', 'nothing is said of what we could not find');
  assert.equal(at('Housing Clinic: Seminar', 'Students are expected to devote at least 8 to 12 hours outside of class to their clients’ cases each week.'), 'At least 8 to 12 hours a week outside class');
  const hours = 'Plan on at least 8 to 12 hours outside of class each week.'; assert.match(at('Housing Clinic', hours), /8 to 12 hours/); assert.equal(at('Advanced Housing Clinic', hours), ''); assert.equal(at('Housing Clinic', undefined), ''); assert.equal(clinicSays({ ...o('Evidence'), en: 'open' }, hours), '');
});
test('a day to apply that was written for another year is no day to apply', () => {
  const by = (d, t) => ownDeadline(`Interested students must submit a statement by ${d}.`, t);
  assert.equal(by('December 8, 2025', '203001'), null); assert.equal(by('December 8, 2029', '203001'), '2029-12-08'); assert.equal(by('December 8', '203001'), '2029-12-08');
  assert.equal(by('Monday, January 11th', '202701'), '2027-01-11'); assert.equal(by('Monday, January 11th', '203001'), null, 'it is a Friday in 2030'); assert.equal(by('5:00 p.m. on Monday, December 8, 2025', '202601'), '2025-12-08');
});
