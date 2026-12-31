import test from 'node:test'; import assert from 'node:assert/strict';
import { KEY_DATES, phaseFor, candidates, bidPlan, bidsOf, move, alternatives, detectMaterials, listText, seatStep } from '../../site/js/lib/bids.js';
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
test('replacements do not clash and respect enrollment after results', () => {
  const r = alternatives({ D, state: blank(), term: '202701', target: list[1], keep: [list[0]], listed: [list[0], list[1]], after: true, max: 9 });
  assert.deepEqual(r.map((x) => x.crn).sort(), ['4', '5']);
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
  assert.equal(seatStep(o, 'bidding'), 'Rank it when you bid'); assert.equal(seatStep(p, 'before', undefined, 'Permission and application'), 'Ask for permission and apply'); assert.equal(seatStep(o, 'results'), 'Check that you have a seat');
  assert.equal(seatStep(o, 'adddrop', 'wait'), 'On the waitlist'); for (const x of [seatStep(o, 'results', 'in'), seatStep(o, 'done'), seatStep({ en: 'open' }, 'bidding')]) assert.equal(x, '');
});
