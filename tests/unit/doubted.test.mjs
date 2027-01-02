// What the site is not sure of is said wherever the class stands: what the catalog now shows otherwise (dif), marks that could not be read (unk), an exam date from before (exo), a time that is not clear, units that are not stated.
import test from 'node:test'; import assert from 'node:assert/strict'; import { readFileSync } from 'node:fs';
import { indexCore } from '../../site/js/lib/data.js'; import { blank } from '../../site/js/lib/store.js'; import { doubtsOf, UNREAD } from '../../site/js/lib/format.js'; import { catchesOf } from '../../site/js/lib/catches.js';
import { makeICS } from '../../site/js/lib/ics.js'; import { answer, watched } from '../../site/js/lib/changelist.js'; import { ageOf } from '../../site/js/components/age.js'; import { shownNotes } from '../../site/js/lib/plannotes.js'; import { compareRows } from '../../site/js/components/compare.js';
const core = JSON.parse(readFileSync(new URL('../fixtures/core.json', import.meta.url), 'utf8')), T = core.next, pick = core.offerings.find((o) => o.t === T && o.m.length && o.en === 'open' && !o.pair && !o.yl), with_ = (x) => { const c = structuredClone(core); Object.assign(c.offerings.find((o) => o.t === T && o.crn === pick.crn), x); const D = indexCore(c); return [D, D.offering.get(`${T}-${pick.crn}`)]; };
const mine = () => Object.assign(blank(), { sched: { [T]: { active: 0, list: [{ name: 'A', picks: [pick.crn] }, { name: 'B', picks: [] }, { name: 'C', picks: [] }] } } }), DATES = { start: '2027-01-19', end: '2027-04-23' }, flat = (ics) => ics.replace(/\r\n /g, '').replace(/\\,/g, ','), TIME = 'YLS:Courses now shows something else for the time, so check it there';
test('a time that the catalog now shows otherwise is not certain in any place', () => {
  const [D, o] = with_({ dif: ['time'] }), s = mine(); assert.deepEqual(doubtsOf(o), [TIME]); assert.ok(catchesOf(o, { D, state: s }).some((x) => x.text === TIME)); assert.ok(flat(makeICS([o], T, DATES)).includes(TIME));
  s.profile.start = '202503'; assert.equal(shownNotes({ g: o.g, crn: o.crn, live: 1 }, T, s, D)[0].text, TIME, 'My plan');
  const has = watched(s, D); assert.equal(has.classes[0].doubt, TIME); assert.equal(answer(has, [], 'January 2'), 'A class on your schedule may have changed'); const [D0] = with_({}); assert.match(answer(watched(s, D0), [], 'January 2'), /^Nothing on your schedule/);
  const row = compareRows([{ i: 0, os: [o] }, { i: 1, os: [o] }], { D, state: s, term: T }).find((r) => r.id === 'classes'); assert.ok(row.cells[0].notes.some((x) => x.endsWith(TIME)));
});
test('marks that could not be read are told, and only then', () => { const s = mine(); for (const [x, n] of [[{ unk: ['exp'] }, 1], [{}, 0]]) { const [D, o] = with_(x); assert.equal(catchesOf(o, { D, state: s }).filter((c) => c.text === UNREAD).length, n); } });
test('an exam in the calendar: an old date says so, and one past midnight ends on the next day', () => {
  const ex = { s: '2027-05-07', at: 1260, h: 4, k: 'SE' }, ics = flat(makeICS([with_({ ex, exo: '2026-12-20' })[1]], T, DATES)); assert.match(ics, /This date is as of December 20(, 2026)?\./); assert.match(ics, /DTSTART;TZID=America\/New_York:20270507T210000/); assert.match(ics, /DTEND;TZID=America\/New_York:20270508T010000/);
  assert.match(flat(makeICS([with_({ ex: { ...ex, at: 540 } })[1]], T, DATES)), /DTEND;TZID=America\/New_York:20270507T130000/);
});
test('every warning about the list shows, not only the first', () => {
  const f = { on: 'February 1, 2027', at: '2027-02-10T17:00:00Z', old: false, examsOld: true, examsOn: 'February 1, 2027', kept: 'Since February 3, 2027 we could not read: seats.' }, x = ageOf({ next: '202701', freshness: f }, '2027-02-10'); assert.match(x.text, /^Exam dates/); assert.deepEqual(x.more.map((y) => y.text), [f.kept + ' ']);
  assert.match(ageOf({ next: '202701', freshness: { ...f, old: true } }, '2027-02-10').text, /^This course list is from/); assert.equal(ageOf({ next: '202701', freshness: { ...f, examsOld: false, kept: null } }, '2027-02-10'), null);
});
