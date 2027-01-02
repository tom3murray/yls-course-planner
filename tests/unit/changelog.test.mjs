import test from 'node:test'; import assert from 'node:assert/strict';
import { findLog, findCourses, logEntry } from '../../scraper/shape.mjs';
import { judgeLog, mergeLog } from '../../scraper/judge.mjs';
import { publishedChanges, fieldOf } from '../../scripts/changes.mjs';
import { readFile } from 'node:fs/promises'; import { indexCore } from '../../site/js/lib/data.js'; import { otherHalf, wholeOf } from '../../site/js/lib/filters.js'; import { diffTerm, descDiff } from '../../scripts/diff.mjs';
import { newForMe, matcher, oneClass } from '../../site/js/lib/changes.js'; import { describe } from '../../site/js/lib/changewords.js'; import { visit, tagOf, kindOf, KINDS, dayOf, quiet, readTo, answer, inShort, watched, whyWords } from '../../site/js/lib/changelist.js';
const T = '202701', L = { badLogRows: 0.1 }, now = Date.parse('2027-01-10T00:00:00Z');
const raw = (o = {}) => ({ Id: '0', ActionStatusId: 1, AttributeChanged: 'Exam Method', OldData: '', NewData: 'Paper Required', CreatedOn: '1900-01-01T00:00:00', UpdatedOn: '2027-01-05T15:00:00Z', CourseTitle: 'Evidence', CourseCRN: '100', TermCode: T, ...o });
const course = (o = {}) => ({ crn: '100', title: 'Evidence', instructors: 'Ann Able', uLo: 3, uHi: 3, enroll: 'Open Enrollment', evalType: 'Paper Required', gradeMode: 1, honors: 1, cap: 0, status: 2, reqs: [], meets: [{ day: 'Tuesday', start: '10:10', end: '12:00' }], desc: '', ...o });
const pub = (rows, own = [], courses = [course()]) => publishedChanges({ own, yls: rows.map((r) => ({ ...logEntry(raw(r)), got: '2027-01-06T00:00:00.000Z' })), raws: [{ term: T, label: 'Spring 2027', courses, exams: [{ crn: '100', desc: 'Scheduled', start: '2027-05-13', end: '2027-05-13', time: '09:00:00' }] }], next: T });
const own = (o) => ({ at: '2027-01-05T17:00:00.000Z', since: '2027-01-05T13:00:00.000Z', t: T, crn: '100', g: 'evidence', title: 'Evidence', kind: 'changed', field: 'prof', was: 'Bo Baker', now: 'Ann Able', ...o });

test('the log is found by shape, with other names too, and a course list is not one', () => {
  assert.equal(findLog({ data: { X: { List: [raw()] } } }).length, 1);
  const e = logEntry({ CRN: 100, Title: 'Evidence', Field: 'Units', NewValue: '3', ChangedOn: '2027-01-05T15:00:00', Action: 'Updated', Term: { Code: T } });
  assert.deepEqual([e.crn, e.act, e.what, e.now, e.at, e.t], ['100', 'changed', 'Units', '3', '2027-01-05T15:00:00.000Z', T]);
  const list = { List: [{ Course: { CRN: 100, Title: 'Evidence', UpdatedOn: '2027-01-01', CourseStatusId: 2 } }] }; assert.equal(findLog(list), null); assert.ok(findCourses(list));
});
test('rooms and long texts are never stored', () => {
  for (const what of ['Location', 'Exam Building', 'Exam Room', 'Description', 'Exam Notes']) assert.equal(logEntry(raw({ AttributeChanged: what, NewData: 'SLB 127' })).now, null, what);
});
test('strange answers are refused, one bad row is skipped', () => {
  const crns = new Set(['100']), j = (rows, total = rows.length) => judgeLog({ rows: rows.map((r) => logEntry(raw(r))), total }, T, crns, now, L);
  assert.equal(j([{}, { UpdatedOn: 'x' }]).entries.length, 1); assert.equal(j([]).entries.length, 0);
  assert.match(j([{}], 4).bad, /1 of 4/); assert.match(j([{ TermCode: '202603' }]).bad, /202603/); assert.match(j(Array(9).fill({ UpdatedOn: '2031-01-01T00:00:00Z' })).bad, /unusable/); assert.match(j(Array(6).fill({ CourseCRN: '999' })).bad, /not in the course list/);
});
test('entries are kept, never doubled, and a repeated value is not a new change', () => {
  const a = [logEntry(raw())], one = mergeLog([], a, 'g1'); assert.deepEqual(mergeLog(one, a, 'g2'), one); assert.deepEqual(mergeLog(one, [], 'g2'), one);
  assert.deepEqual(mergeLog(one, [logEntry(raw({ UpdatedOn: '2027-01-08T00:00:00Z' }))], 'g2'), one);
  const back = mergeLog(one, [logEntry(raw({ UpdatedOn: '2027-01-07T00:00:00Z', NewData: 'Exam Required' })), logEntry(raw({ UpdatedOn: '2027-01-08T00:00:00Z' }))], 'g2'); assert.equal(back.length, 3);
});
test('the same change from both sides is one entry with their date and our old value', () => {
  const l = pub([{ AttributeChanged: 'Instructor', NewData: 'Ann Able' }], [own()]); assert.equal(l.length, 1); assert.equal(l[0].at, '2027-01-05T15:00:00.000Z'); assert.equal(l[0].p, '2027-01-05T17:00:00.000Z'); assert.equal(l[0].was, 'Bo Baker');
  assert.equal(pub([{ AttributeChanged: 'Instructor', NewData: 'Ann Able', UpdatedOn: '2027-01-02T00:00:00Z' }], [own()]).length, 2, 'an earlier change stands by itself');
  assert.equal(pub([{ AttributeChanged: 'Units' }], [own()]).length, 2);
  const gone = pub([{ AttributeChanged: 'Course Status', ActionStatusId: 2 }], [own({ kind: 'removed', field: null, was: 'Ann Able; no meeting time', now: null })], []); assert.equal(gone.length, 1); assert.equal(gone[0].field, 'canceled');
});
test('the course list decides what is offered, and a posted term is one entry', () => {
  assert.equal(pub([{ AttributeChanged: 'Course Status', ActionStatusId: 2 }]).length, 0); assert.equal(pub([{ AttributeChanged: 'Course Status', ActionStatusId: 3 }], [], []).length, 0); assert.match(pub([{ AttributeChanged: 'Course Status', ActionStatusId: 3 }])[0].now, /Ann Able; Tue/);
  const many = Array.from({ length: 40 }, (_, i) => String(200 + i)), l = pub(many.map((c) => ({ CourseCRN: c, AttributeChanged: 'Course Status', ActionStatusId: 3 })), [], many.map((crn) => course({ crn }))); assert.equal(l.length, 1); assert.equal(l[0].now, '40 classes');
});
test('their fields are ours, and codes are never shown', () => {
  assert.deepEqual(['Exam Sched Type', 'Exam Method', 'Additional instructors', 'Location', 'Exam Notes', 'Low Units', 'Start Time', 'Enrollment Type', 'Course Title', 'Colour'].map(fieldOf), ['exam', 'eval', 'prof', 'room', 'other', 'units', 'meets', 'enroll', 'title', 'other']);
  const [e] = pub([{ AttributeChanged: 'Exam Sched Type', NewData: 'Scheduled' }]); assert.equal(describe(e), 'now has its exam on May 13, 9:00 AM.');
  assert.equal(describe(pub([{ AttributeChanged: 'Start Time', NewData: '1900-01-01T10:10:00' }, { AttributeChanged: 'Day', NewData: '2' }])[0]), 'moved to Tue 10:10 AM–12:00 PM.');
  assert.equal(describe(pub([{ AttributeChanged: 'Exam Questions Available Online', NewData: 'N' }])[0]), 'updated its exam questions available online.');
  assert.deepEqual(pub([{ AttributeChanged: 'Additional instructors', NewData: 'Cy Cole' }, { AttributeChanged: 'Additional instructors', NewData: 'Di Dale' }])[0].add, ['Cy Cole', 'Di Dale']);
});
test('sentences', () => {
  const s = (o) => describe({ kind: 'changed', ...o });
  assert.equal(s({ field: 'meets', was: 'Mon, Wed 2:10 PM', now: 'Tue, Thu 10:10 AM' }), 'moved to Tue, Thu 10:10 AM. It was Mon, Wed 2:10 PM.');
  assert.equal(s({ field: 'meets', was: 'Mon 2:10 PM', now: 'no meeting time' }), 'no longer has a set meeting time. It was Mon 2:10 PM.');
  assert.equal(s({ field: 'prof', was: 'A One', now: 'B Two' }), 'is now taught by B Two. It was A One.');
  assert.equal(s({ field: 'prof', was: 'A One, C Three, Jr.', now: 'A One, B Two' }), 'added B Two as a professor and no longer lists C Three, Jr.');
  assert.equal(s({ field: 'prof', was: 'not named', now: 'B Two' }), 'will be taught by B Two. No professor was named before.');
  assert.equal(s({ field: 'units', was: '3', now: '4' }), 'is now 4 units. It was 3.'); assert.equal(s({ field: 'exam', was: 'not posted', now: 'May 5' }), 'has an exam date: May 5.');
  assert.equal(describe({ kind: 'added', now: 'not named; no meeting time' }), 'was added to the list.'); assert.equal(describe({ kind: 'removed', field: 'canceled', was: 'A One; Mon' }), 'was canceled. It was A One, Mon.');
  for (const field of ['title', 'prof', 'meets', 'units', 'cap', 'enroll', 'eval', 'exam', 'req', 'grading', 'honors', 'desc', 'room', 'other']) { const t = s({ field }); assert.doesNotMatch(t, /undefined|null|—/); assert.ok(KINDS.some(([k]) => k === kindOf({ kind: 'changed', field })) && tagOf({ kind: 'changed', field })); }
});
test('a quiet list says what did not happen, and never what did', () => {
  const at = new Date(Date.now() - 864e5).toISOString(), e = (kind, field) => ({ at, kind, field });
  assert.match(quiet([e('changed', 'prof')]), /^No class was canceled, added or moved to another time since \w+ \d+\.$/);
  assert.match(quiet([e('added'), e('removed', 'canceled')]), /^No class was moved to another time since/); assert.equal(quiet([e('added'), e('removed'), e('changed', 'meets')]), '');
});
test('new since the last visit: whatever is theirs, by when we first showed them, and an error is 0', async () => {
  const at = '2027-01-02T00:00:00.000Z', entries = [{ at, p: '2027-01-06T00:00:00.000Z', t: T, crn: '100', kind: 'changed', field: 'desc' }, { at, t: T, crn: '100', kind: 'changed', field: 'prof' }, { at: '2027-01-07T00:00:00Z', t: T, crn: '300', kind: 'added', g: 'x' }];
  const st = (prefs) => { const s = { sched: { [T]: { list: [{ picks: ['100'] }] } }, prefs }; return { get: () => s, update: (_, f) => f(s) }; }, D = { next: T, checkedAt: '2027-01-08T00:00:00Z', offering: new Map([['202701-100', { g: 'x' }]]), group: new Map() };
  globalThis.fetch = async () => { throw new Error('offline'); }; assert.equal(await newForMe(D, st({ changes: { seen: '1' } })), 0);
  globalThis.fetch = async () => ({ ok: true, json: async () => ({ logAt: at, entries }) });
  assert.equal(await newForMe(D, st({ changes: { seen: '2027-01-05T00:00:00Z' } })), 2, 'the new description and the new section'); const first = st({}); assert.equal(await newForMe(D, first), 0); assert.equal(first.get().prefs.changes, undefined, 'a badge writes nothing');
  assert.equal(matcher(st({}).get(), D)(entries[2]), 'section');
  const s = st({ changes: { seen: '0' } }); assert.equal(visit(s, entries, D, 1e12), '0'); assert.equal(visit(s, entries, D, 1e12 + 6e4), '0', 'a reload is the same visit'); assert.equal(await newForMe(D, s), 0); assert.notEqual(visit(s, entries, D, 1e12 + 36e5), '0');
  assert.match(dayOf('2026-12-23T02:00:00Z'), /December 22/);
});
test('a clinic is one class: the same news of both halves is one entry, what one half has alone keeps its name', async () => {
  const C = indexCore(JSON.parse(await readFile(new URL('../fixtures/core.json', import.meta.url), 'utf8'))), T = C.next, l = C.byTerm.get(T), f = l.find((o) => /fieldwork$/i.test(o.title) && otherHalf(o, C)), s = otherHalf(f, C), name = wholeOf(s, C).title;
  const mk = (o, x) => ({ at: '2026-12-21', t: T, crn: o.crn, g: o.g, title: o.title, ...x }), one = (...x) => oneClass(x, C).map((e) => [e.crn, e.title]), prof = { kind: 'changed', field: 'prof', add: ['Ann Able'] };
  assert.deepEqual(one(mk(f, prof), mk(s, prof)), [[s.crn, name]]); assert.deepEqual(one(mk(f, prof)), [[s.crn, name]], 'news of one half is news of the clinic');
  assert.deepEqual(one(mk(f, { kind: 'added' }), mk(s, { kind: 'added' })), [[s.crn, name]]); assert.deepEqual(one(mk(s, { kind: 'added' }), mk(f, { kind: 'added' })), [[s.crn, name]]);
  assert.equal(one(mk(f, { kind: 'changed', field: 'units', now: '3' }), mk(s, { kind: 'changed', field: 'units', now: '3' })).length, 2);
  const gone = (crn, title) => ({ at: '2026-12-21', t: T, crn, title, kind: 'removed' }); assert.deepEqual(one(gone('1', 'Ghost Clinic: Fieldwork'), gone('2', 'Ghost Clinic: Seminar')), [['2', 'Ghost Clinic']]); assert.deepEqual(one(gone('1', 'Ghost'), gone('2', 'Ghost')).length, 2, 'two sections stay two');
  const two = l.filter((o) => o.g === 'criminal-law-and-administration'); assert.ok(two.length > 1); assert.equal(one(...two.map((o) => mk(o, { kind: 'changed', field: 'desc' }))).length, two.length);
});
test('one line answers: did anything change for me, and since when', () => {
  const l = (k) => Array(k).fill({}), a = (classes, scheds, plan, ...mine) => answer({ classes: l(classes), scheds, plan: l(plan), absent: [] }, mine, 'December 10');
  assert.equal(a(4, 1, 2), 'Nothing on your schedule or in your plan has changed since December 10'); assert.equal(a(4, 3, 0), 'Nothing on your schedules has changed since December 10'); assert.equal(a(0, 0, 1), 'Nothing in your plan has changed since December 10');
  assert.equal(a(4, 1, 1, 'plan'), '1 change in your plan since December 10'); assert.equal(a(4, 2, 0, 'pick', 'section'), '2 changes on your schedules since December 10'); assert.equal(a(1, 1, 1, 'pick', 'interest'), '2 changes on your schedule and in your plan since December 10');
  assert.equal(inShort([{ kind: 'changed', field: 'prof' }, { kind: 'removed' }, { kind: 'changed', field: 'desc' }, { kind: 'changed', field: 'prof' }]), '1 canceled, 2 changes of professor, 1 new description');
});
test('a list that was not read since speaks for the day it was last read, and no later one', () => {
  const now = Date.parse('2027-02-20T17:00:00Z'), has = { classes: [{}], scheds: 1, plan: [], absent: [] }; assert.equal(readTo('2027-02-20T01:00:00Z', now), ''); const until = readTo('2027-02-01T17:00:00Z', now); assert.equal(until, 'February 1');
  assert.equal(answer(has, [], 'December 10', until), 'Nothing on your schedule changed from December 10 to February 1'); assert.equal(answer(has, ['pick'], 'December 10', until), '1 change on your schedule from December 10 to February 1'); assert.equal(answer(has, ['pick'], 'February 1', until), '1 change on your schedule on February 1');
  const all = [{ kind: 'added', at: '2026-12-21T17:00:00Z' }]; assert.match(quiet(all, until), /^No class was canceled or moved to another time from December 21 to February 1\.$/); assert.match(quiet(all), /since December 21\.$/);
});
test('a description that changed says which sentences, and the longest stays short', () => {
  const was = '<p>Torts at work. There is a paper.</p>', now = '<p>Torts at work.  There is an exam &amp; no paper.</p>';
  assert.deepEqual(descDiff(was, now), ['There is a paper.', 'There is an exam & no paper.']); assert.deepEqual(descDiff('A b. C d.', 'C d. A b.'), [null, null]); assert.ok(descDiff('', 'Long words here. '.repeat(3) + 'X'.repeat(50) + ' y'.repeat(900))[1].length < 330);
  const r = (desc) => ({ term: T, courses: [course({ desc })], exams: [] }), d = diffTerm(r(was), r(now), '2027-01-05T17:00:00.000Z'); assert.equal(d.length, 1);
  const [e] = publishedChanges({ own: d, yls: [{ ...logEntry(raw({ AttributeChanged: 'Description', UpdatedOn: '2027-01-05T15:00:00Z' })), got: '2027-01-06T00:00:00.000Z' }], raws: [r(now)], next: T }); assert.equal(e.at, '2027-01-05T15:00:00.000Z');
  assert.equal(describe(e), 'has new words in its description: “There is an exam & no paper.” They replace “There is a paper.”'); assert.equal(describe({ ...e, now: null }), 'no longer says in its description: “There is a paper.”');
  const many = Array.from({ length: 150 }, (_, i) => own({ field: 'desc', crn: String(i), was: 'A.', now: 'B.' })); assert.equal(pub([], many).filter((x) => x.now).length, 100);
});
test('the page looks after every schedule and the plan, by name, and only what can matter there', async () => {
  const C = indexCore(JSON.parse(await readFile(new URL('../fixtures/core.json', import.meta.url), 'utf8'))), T = C.next, l = C.byTerm.get(T).filter((o) => !o.hid), later = String(+T + 200), [a, b, c] = l.filter((o) => !o.pair?.length && l.filter((x) => x.g === o.g).length === 1), rare = C.groups.find((g) => !g.off.some((o) => o.t >= T) && !/fieldwork|seminar/i.test(g.title));
  const s = { v: 1, profile: {}, bids: {}, notes: {}, prefs: {}, interest: { [rare.id]: 'want' }, sched: { [T]: { active: 0, list: [{ name: 'A', picks: [a.crn] }, { name: 'Without Evidence', picks: [a.crn, b.crn] }] } }, plan: { [later]: [{ g: c.g }] } };
  const w = watched(s, C), names = (x) => x.map((y) => y.title); assert.deepEqual([w.scheds, names(w.classes), names(w.plan), names(w.absent)], [2, [a.title, b.title], [C.group.get(c.g).title], [rare.title]]);
  const why = matcher(s, C), e = (o, field, kind = 'changed') => ({ t: T, crn: o.crn, g: o.g, kind, field });
  assert.equal(whyWords(e(b, 'meets'), why(e(b, 'meets')), s, C), 'Without Evidence'); assert.equal(why(e(c, 'exam')), null, 'this exam is not the one of a later year'); assert.equal(why(e(c, 'units')), 'plan'); assert.equal(why(e({ crn: '1', g: rare.id }, null, 'added')), 'interest');
  s.plan = { [T]: [{ g: c.g }] }; assert.equal(why(e(c, 'exam')), null); assert.equal(matcher(s, C)(e(c, 'exam')), 'plan', 'planned for this very term'); s.plan = { '202401': [{ g: rare.id }] }; assert.equal(matcher(s, C)(e({ crn: '1', g: rare.id }, null, 'added')), null, 'taken already');
});
