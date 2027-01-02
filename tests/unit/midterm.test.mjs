// A class with a midterm and a final: every place that asks for an exam knows both (examsOf in lib/schedule.js). The present catalog may have none, so these classes are invented.
import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, mkdir, writeFile, rm } from 'node:fs/promises'; import { tmpdir } from 'node:os'; import { join } from 'node:path'; import { pathToFileURL } from 'node:url';
import './known.mjs';
import { examsOf, examList, examIssues, examDays, clashPairs, anyDay } from '../../site/js/lib/schedule.js';
import { workLine, examCount } from '../../site/js/lib/exams.js';
import { examLine } from '../../site/js/components/offer.js'; import { workLine as detail } from '../../site/js/components/details.js';
import { compareRows } from '../../site/js/components/compare.js';
import { makeICS } from '../../site/js/lib/ics.js';
import { indexCore } from '../../site/js/lib/data.js'; import { blank } from '../../site/js/lib/store.js'; import { catchesOf } from '../../site/js/lib/catches.js';
import { buildSchedules, leadOf } from '../../site/js/lib/suggest.js';
import { diffTerm } from '../../scripts/diff.mjs'; import { lastGood } from '../../scripts/lastgood.mjs';

const T = '202701', SE = { k: 'SE', d: 'Scheduled' }, SS = { k: 'SS', d: 'Self-Scheduled' };
const off = (crn, title, day, ex, x = {}) => ({ t: T, id: `${T}-${crn}`, crn: String(crn), sec: '01', title, g: title.toLowerCase(), prof: [`Prof ${title}`], u: 4, en: 'open', ev: ex ? 'Exam Required' : 'Paper Required', gm: 1, hl: 2, cap: 50, req: [], m: [[day, 600, 700]], ...(ex && { ex }), ...x });
const both = off(1, 'Evidence', 1, { ...SE, s: '2027-05-05', at: 540, h: 3, also: [['2027-03-16', 600, { ...SE, h: 2 }]] }); // March 16, 10 to 12, and May 5, 9 to 12
const march = off(2, 'Admin', 2, { ...SE, s: '2027-03-16', at: 660, h: 1 }), next = off(3, 'Tax', 3, { ...SE, s: '2027-03-17', at: 540, h: 3 });
const world = (l) => indexCore({ next: T, terms: [{ code: T, label: 'Spring 2027', season: 'spring', year: 2027 }], offerings: l, groups: l.map((o) => ({ id: o.g, title: o.title, offered: [o.id] })), profs: l.map((o) => ({ id: o.prof[0].toLowerCase(), name: o.prof[0], offered: [o.id] })) });
const ics = (l) => makeICS(l, T).replace(/\r\n /g, '');

test('the list, clashes and days in a row know the earlier exam, each with its own date', () => {
  assert.deepEqual(examsOf(both).map((e) => [e.s, e.at, e.h, e.k]), [['2027-03-16', 600, 2, 'SE'], ['2027-05-05', 540, 3, 'SE']]); assert.deepEqual(examsOf({}), []);
  assert.deepEqual(examList([both, march, next]).map((x) => x.date), ['2027-03-16', '2027-03-16', '2027-03-17', '2027-05-05']);
  assert.deepEqual(examIssues([both, march]).map((x) => [x.k, x.on]), [['overlap', '2027-03-16']]); assert.match(examIssues([both, march])[0].text, /overlap on .*Mar 16/);
  assert.deepEqual(examDays([both, march, next]), ['Exams at the same time on March 16', 'Exams on consecutive days, March 16 and March 17']); assert.deepEqual(examIssues([both]), []);
});
test('two classes that clash are one sentence, with every day on which their exams do', () => {
  const say = (o) => o.title; assert.deepEqual(clashPairs([both, march], say).map((x) => x.text), ['Evidence and Admin have exams at the same time on March 16.']);
  const twin = { ...both, id: 'x', crn: '9', g: 'twin', title: 'Twin' }; assert.deepEqual(clashPairs([both, twin], say).map((x) => x.text), ['Evidence and Twin clash, in class and in the March 16 and May 5 exams.']);
  assert.deepEqual(clashPairs([both, { ...twin, m: [] }], say).map((x) => x.text), ['Evidence and Twin have exams at the same time on March 16 and May 5.']); assert.deepEqual(clashPairs([both, { ...both, id: 'y' }], say), []);
});
test('both are counted, on a schedule and in Compare, and Compare has a line for each', () => {
  assert.equal(workLine([both, march]), '3 exams'); assert.equal(examCount([both, off(7, 'Dateless', 5, null, { ev: 'Exam Required' })]), 3);
  const state = blank(); state.sched[T] = { active: 0, list: [{ name: 'A', picks: ['1', '2'] }, { name: 'B', picks: ['2'] }] };
  const row = compareRows([{ i: 0, os: [both, march], lost: 0 }, { i: 1, os: [march], lost: 0 }], { D: world([both, march, next]), state, term: T }).find((r) => r.id === 'exams').cells[0];
  assert.equal(row.lead, '3 exams'); assert.deepEqual(row.items.map((x) => x.text.replace(/^\w+, /, '')), ['Mar 16, 10:00 AM', 'Mar 16, 11:00 AM', 'May 5, 9:00 AM']); assert.deepEqual(row.bad, ['Exams at the same time on March 16']);
});
test('a class says before it is added that its earlier exam clashes', () => {
  const state = blank(); state.sched[T] = { active: 0, list: [{ name: 'A', picks: ['2'] }] }; assert.match(catchesOf(both, { D: world([both, march]), state }).find((c) => c.k === 'exam')?.text ?? '', /same time as the one for Admin/);
});
test('the calendar file has an event for each, and the last one keeps its name', () => {
  const t = ics([{ ...both, m: [] }]); assert.match(t, /DTSTART;[^:]*:20270316T100000\r\nDTEND;[^:]*:20270316T120000/); assert.match(t, /DTSTART;[^:]*:20270505T090000/);
  assert.deepEqual([...t.matchAll(/UID:(.*)@/g)].map((x) => x[1]), ['202701-1-exam-1', '202701-1-exam']);
});
test('the builder keeps them apart, counts both and names their days', () => {
  const rest = [off(4, 'History', 4), off(5, 'Jury', 5), off(6, 'Trade', 3)], D = world([both, march, ...rest]), base = { units: [12, 16], exams: null, off: [], size: null, noPerm: false }, state = blank(), run = (x) => buildSchedules({ D, state, choices: { ...base, ...x }, keep: ['1'] });
  const r = run({}); assert.ok(r.length); assert.ok(r.every((x) => !x.crns.includes('2') && x.exams === 2));
  assert.equal(run({ exams: 1 }).length, 0); assert.ok(run({ exams: 2 }).length);
  const lead = (c) => leadOf(r, { D, state, c: { ...base, ...c }, held: [both] }).then.join(' '); assert.match(lead({ off: [2] }), /some exams here fall on a Tuesday/); assert.match(lead({ from: 600 }), /Some exams start at 9/);
});
test('an exam whose day the student chooses is no fixed date, first or last, also where the catalog gives one day and an hour', () => {
  for (const ex of [{ ...SE, s: '2027-05-05', at: 540, also: [['2027-03-16', 600, { ...SS, e: '2027-03-19' }]] }, { ...SE, s: '2027-05-05', at: 540, also: [['2027-03-16', 600, SS]] }, { ...SS, s: '2027-03-16', at: 600 }]) {
    const o = { ...both, ex }; assert.deepEqual(examIssues([o, march]), []); assert.equal(anyDay(examsOf(o)[0]), true); assert.match(examLine(o), /you choose the day/); assert.doesNotMatch(examLine(o), /10:00/); assert.equal(examLine(o).match(/you choose/g).length, 1); assert.equal(detail(o, null, null).match(/you choose/g).length, 1);
    const t = ics([{ ...o, m: [] }]); assert.match(t, /DTSTART;VALUE=DATE:20270316/); assert.match(t, /SUMMARY:Exam window: Evidence/); assert.doesNotMatch(t, /20270316T1|start time is not posted/);
  }
});
test('what is said of one exam is not said of the other', () => assert.match(detail({ ...both, ex: { k: 'SR', d: 'Scheduled Remote', s: '2027-05-05', at: 540, h: 3, also: [['2027-03-16', 600, SE]] } }, null, ''), /May 5, 9:00 AM, taken remotely, and an earlier one \w+, Mar 16, 10:00 AM\. The last exam takes 3 hours/));
test('a midterm that moves is news, and the copy published last gives it back whole', async () => {
  const c = { crn: '1', title: 'Evidence', instructors: 'A B', meets: [], reqs: [], uLo: 4, uHi: 4, status: 2, desc: '' }, raw = (day) => ({ term: T, courses: [c], exams: [{ crn: '1', kind: 'SE', desc: 'Scheduled', start: '2027-05-05', end: '2027-05-05', time: '09:00:00', also: [{ start: day, time: '10:00:00' }] }] });
  const [e] = diffTerm(raw('2027-03-16'), raw('2027-03-18'), 'x'); assert.equal(e.field, 'exam'); assert.match(e.now, /May 5, 2027 at 9:00 AM, and an earlier one Mar 18, 2027 at 10:00 AM/);
  const dir = await mkdtemp(join(tmpdir(), 'midterm-')); try {
    await mkdir(dir, { recursive: true }); await writeFile(join(dir, 'core.json'), JSON.stringify({ terms: [{ code: T, label: 'Spring 2027' }], offerings: [both] }));
    const x = (await (await lastGood(pathToFileURL(dir + '/'))).raw(T)).exams; assert.equal(x.length, 1); assert.equal(x[0].start, '2027-05-05'); assert.deepEqual(x[0].also.map((y) => [y.start, y.time, y.kind, y.hours]), [['2027-03-16', '10:00:00', 'SE', '2']]);
  } finally { await rm(dir, { recursive: true }); }
});
