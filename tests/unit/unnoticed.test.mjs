// Mistakes that an audit planted and no test noticed: the calendar file, and the day on which the site turns to the next semester.
import test from 'node:test'; import assert from 'node:assert/strict'; import { readFileSync } from 'node:fs';
import { makeICS } from '../../site/js/lib/ics.js'; import { useDates } from '../../site/js/lib/dates.js'; import { chooseNext } from '../../scripts/nextterm.mjs';
useDates(JSON.parse(readFileSync(new URL('../fixtures/core.json', import.meta.url))));
const ics = (m, t) => makeICS([{ id: `${t}-1`, t, crn: '1', title: 'T', prof: [], m: [m] }], t).replace(/\r\n /g, '');
test('a day that follows the timetable of another weekday is left out of a class that does not meet then', () => assert.match(ics([2, 600, 700], '202603'), /EXDATE[^\n]*20261201T100000/));
test('the evening on which the recess begins has no class, the afternoon before it does', () => { assert.match(ics([5, 1080, 1200], '202701'), /EXDATE[^\n]*20270312T180000/); assert.doesNotMatch(ics([5, 1070, 1200], '202701'), /20270312T/); });
test('a class keeps its name in the file, or a second import would double it', () => assert.match(ics([2, 600, 700], '202603'), /UID:202603-1-2-600-700@yls-course-planner/));
test('the calendar file knows both changes of the clock', () => { const t = ics([2, 600, 700], '202603'); assert.match(t, /BYMONTH=3;BYDAY=2SU/); assert.match(t, /BYMONTH=11;BYDAY=1SU/); });
test('the site stays with a semester through the last day of add/drop, and not a day longer', () => { const l = [['202503', 200], ['202601', 190], ['202603', 200], ['202701', 180], ['202703', 180]].map(([term, n]) => ({ term, label: term, n })), at = (d) => chooseNext(l, { 202701: { adddrop: ['2027-01-14', '2027-01-26'] } }, '202701', d).next; assert.equal(at('2027-01-26'), '202701'); assert.equal(at('2027-01-27'), '202703'); });
