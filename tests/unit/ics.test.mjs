import test from 'node:test';
import assert from 'node:assert/strict';
import './known.mjs';
import { examLine } from '../../site/js/components/offer.js';
import { makeICS, escapeText, fold } from '../../site/js/lib/ics.js';

const o = { id: '202603-1', crn: '11111', title: 'Law, Policy; and \\ things', prof: ['A B'], m: [[1, 600, 710], [3, 600, 710]], ex: { s: '2026-12-09', e: '2026-12-22', d: 'Self-Scheduled' } };

test('escaping and folding', () => {
  assert.equal(escapeText('a,b;c\\d\ne'), 'a\\,b\\;c\\\\d\\ne');
  for (const l of fold('X:' + 'é'.repeat(100)).split('\r\n')) assert.ok(Buffer.byteLength(l) <= 75);
});
test("a class one only waits for says so", () => { const t = makeICS([o], "202603", undefined, new Date(0), ["11111"]); assert.match(t, /SUMMARY:Law.*things \(waitlisted\)/); assert.doesNotMatch(makeICS([o], "202603"), /waitlisted/); });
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
test('an exam is described in plain words, and an unknown length is said, not made up', () => {
  const text = (ex) => makeICS([{ id: '202701-1', crn: '1', title: 'T', prof: [], m: [], ex }], '202701').replace(/\r\n /g, '');
  const blocked = text({ k: 'BS', d: 'Scheduled EBB Blocked', s: '2027-05-07', at: 540 }); assert.doesNotMatch(blocked, /EBB|Blocked/); assert.match(blocked, /SUMMARY:Exam: T \(length not posted\)/); assert.match(blocked, /Exam at a set time\.\\nThe length is not posted\. This entry holds three hours as a placeholder\./);
  const four = text({ k: 'BS', d: 'Scheduled EBB Blocked', s: '2027-05-07', at: 540, h: 3.5 }); assert.match(four, /SUMMARY:Exam: T\r/); assert.match(four, /DTEND;[^:]*:20270507T123000/); assert.match(four, /Length: 3½ hours\./); assert.doesNotMatch(four, /not posted/);
  const own = text({ k: 'SS', d: 'Self-Scheduled', s: '2027-05-05', e: '2027-05-19', h: 248.5 }); assert.match(own, /You choose when to take this exam/); assert.doesNotMatch(own.replace(/DTSTAMP.*/g, ''), /248|Length/);
  assert.match(text({ k: 'SE', d: 'Scheduled', s: '2027-05-07' }), /The start time is not posted/);
});
test('a kind of exam we do not know is shown in Yale’s words, and nothing is claimed about its time', () => {
  const words = 'Take-Home, pick up any day', text = (ex) => makeICS([{ id: '202701-1', crn: '1', title: 'T', prof: [], m: [], ex }], '202701').replace(/\r\n /g, '');
  for (const ex of [{ k: 'TH', d: words, s: '2027-05-05', e: '2027-05-19' }, { k: 'SS', d: words, s: '2027-05-05', e: '2027-05-19' }, { k: 'SE', d: words, s: '2027-05-05', at: 540 }]) {
    const t = text(ex), line = examLine({ ev: 'Exam Required', ex }); assert.match(t, /The catalog lists this exam as “Take-Home\\, pick up any day”\./); assert.doesNotMatch(t, /You choose|set time/); assert.ok(line.endsWith(`, listed as “${words}”`), line); assert.doesNotMatch(line, /you choose/);
  }
  assert.match(examLine({ ev: 'Exam Required', ex: { k: 'RS', d: 'Self-Scheduled Remote', s: '2027-05-05', e: '2027-05-19' } }), /19, you choose the day$/); assert.equal(examLine({ ev: 'Exam Required', exu: 'Oral Exam' }), 'Exam, date not posted yet');
  assert.doesNotMatch(text({ k: '', d: '', s: '2027-05-05', e: '2027-05-19' }), /You choose/, 'no kind named');
});

test('an earlier exam of a class is named beside its last one', () => assert.match(examLine({ ev: 'Exam Required', ex: { k: 'SE', d: 'Scheduled', s: '2027-05-05', at: 540, also: [['2027-03-16', 600]] } }), /May 5, 9:00 AM, and an earlier one .*Mar 16, 10:00 AM$/));
