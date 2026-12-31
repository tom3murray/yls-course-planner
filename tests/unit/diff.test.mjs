import test from 'node:test'; import assert from 'node:assert/strict';
import { diffTerm, checkCourses, collapsed, publishedChanges, people } from '../../scripts/diff.mjs';

const course = (over = {}) => ({ crn: '100', num: '20000', sec: '01', title: 'Evidence', instructors: 'Ann Able and Bo Baker', uLo: 3, uHi: 3, enroll: 'Open Enrollment', evalType: 'Exam Required', gradeMode: 1, honors: 1, cap: 80, showCap: true, wlOpen: false, status: 2, reqs: [], meets: [{ day: 'Monday', start: '10:10', end: '12:00' }], desc: '<p>Rules of  proof.</p>', updated: '2026-01-01', ...over });
const term = (courses, exams = []) => ({ term: '202701', label: 'Spring 2027', courses, exams });
const diff = (a, b) => diffTerm(term([a]), term([b]), 'now');

test('noise is not a change', () => {
  assert.deepEqual(diff(course(), course({ updated: '2027-01-01', wlOpen: true, instructors: 'Bo Baker and Ann Able', title: ' Evidence ', desc: '<p>Rules of proof.</p>\n' })), []);
});
test('real changes are recorded in plain words', () => {
  const out = diff(course(), course({ instructors: 'Cy Cole', meets: [{ day: 'Tuesday', start: '14:10', end: '16:00' }], uLo: 4, uHi: 4, cap: 40, honors: 2, desc: '<p>New.</p>' }));
  assert.deepEqual(out.map((e) => e.field).sort(), ['cap', 'desc', 'honors', 'meets', 'prof', 'units']);
  const desc = out.find((e) => e.field === 'desc');
  assert.equal(desc.was, null); assert.equal(desc.now, null);
  assert.equal(out.find((e) => e.field === 'prof').now, 'Cy Cole');
});
test('added, removed, exam date and new term', () => {
  const out = diffTerm(term([course()]), term([course({ crn: '200', title: 'Torts' })]), 'now');
  assert.deepEqual(out.map((e) => [e.kind, e.crn]), [['added', '200'], ['removed', '100']]);
  const ex = diffTerm(term([course()]), term([course()], [{ crn: '100', start: '2027-05-05', end: '2027-05-05', time: '09:00:00' }]), 'now');
  assert.equal(ex[0].field, 'exam'); assert.match(ex[0].now, /May 5, 2027 at 9:00 AM/);
  const first = diffTerm(null, term([course()]), 'now');
  assert.equal(first.length, 1); assert.equal(first[0].field, 'term');
});
test('rows are validated and collapses refused', () => {
  assert.deepEqual(checkCourses([course()]), []);
  assert.equal(checkCourses([course({ title: '' })]).length, 1);
  assert.equal(checkCourses([course(), course()]).length, 1);
  assert.equal(checkCourses([course({ meets: [{ day: 'Someday', start: '10:00', end: '11:00' }] })]).length, 1);
  assert.ok(collapsed(100, 84)); assert.ok(!collapsed(100, 85)); assert.ok(!collapsed(0, 0));
});
test('only the two newest terms are published, newest first', () => {
  const log = [{ t: '202601', at: '3' }, { t: '202603', at: '1' }, { t: '202701', at: '2' }];
  assert.deepEqual(publishedChanges(log, ['202701', '202601', '202603']).map((e) => e.t), ['202701', '202603']);
});
test('instructor strings split into people', () => { assert.deepEqual(people('A One, B Two, and C Three Jr.'), ['A One', 'B Two', 'C Three Jr.']); });

test('a canceled course is a removal, a filling term is one entry, and 12:01 AM is no time', () => {
  const c = diff(course(), course({ status: 1 })); assert.deepEqual(c.map((e) => [e.kind, e.field]), [['removed', 'canceled']]);
  assert.deepEqual(diff(course({ status: 4 }), course()).map((e) => e.kind), ['added']);
  const many = Array.from({ length: 80 }, (_, i) => course({ crn: String(200 + i), title: 'Course ' + i })), f = diffTerm(term([course()]), term([course(), ...many]), 'now');
  assert.equal(f.length, 1); assert.equal(f[0].field, 'term');
  const ex = (e) => diffTerm(term([course()]), term([course()], [{ crn: '100', start: '2027-05-05', end: '2027-05-05', time: '00:00:00', desc: 'Oral Exam', ...e }]), 'now')[0].now;
  assert.equal(ex({ time: '00:01:00' }), 'May 5, 2027'); assert.match(ex({ start: '1900-01-01', end: '1900-01-01' }), /Oral Exam, date not posted/);
});
