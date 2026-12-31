import test from 'node:test';
import assert from 'node:assert/strict';
import { makeICS, escapeText, fold } from '../../site/js/lib/ics.js';

const o = { id: '202603-1', crn: '11111', title: 'Law, Policy; and \\ things', prof: ['A B'], m: [[1, 600, 710], [3, 600, 710]], ex: { s: '2026-12-09', e: '2026-12-22', d: 'Self-Scheduled' } };

test('escaping and folding', () => {
  assert.equal(escapeText('a,b;c\\d\ne'), 'a\\,b\\;c\\\\d\\ne');
  for (const l of fold('X:' + 'é'.repeat(100)).split('\r\n')) assert.ok(Buffer.byteLength(l) <= 75);
});
test('weekly events use New York time, UTC until, holidays and schedule swaps', () => {
  const t = makeICS([o], '202603').replace(/\r\n /g, '');
  assert.match(t, /DTSTART;TZID=America\/New_York:20260826T100000/);
  assert.match(t, /RRULE:FREQ=WEEKLY;UNTIL=20261202T045959Z;BYDAY=MO,WE/);
  assert.match(t, /EXDATE;TZID=America\/New_York:20260907T100000,20261012T100000,20261125T100000/);
  assert.match(t, /RDATE;TZID=America\/New_York:20260904T100000/);
  assert.match(t, /DTEND;VALUE=DATE:20261223/);
  assert.match(t, /BEGIN:VTIMEZONE/);
});
test('unknown term needs dates', () => {
  assert.equal(makeICS([o], '203001'), null);
  assert.ok(makeICS([o], '203001', { start: '2030-01-15', end: '2030-04-20' }));
});

test('an exam stamped just after midnight becomes an all-day event', () => {
  const out = makeICS([{ id: '202701-1', crn: '1', title: 'T', prof: [], m: [], ex: { s: '2027-05-03', at: 1, d: 'Take-home' } }], '202701');
  assert.match(out, /DTSTART;VALUE=DATE:20270503/);
  assert.doesNotMatch(out, /T000100/);
});
test('weekend classes skip the weekends of a recess, not of a single holiday', () => {
  const c = { id: '1', crn: '1', title: 'T', prof: [], m: [[6, 600, 700], [7, 600, 700]] }, out = (t) => makeICS([c], t).replace(/\r\n /g, '').match(/EXDATE;[^:]*:(.*)/)?.[1].split(',').map((x) => x.slice(0, 8));
  assert.deepEqual(out('202701'), ['20270313', '20270314', '20270320', '20270321']); assert.deepEqual(out('202603'), ['20261128', '20261129']);
});
