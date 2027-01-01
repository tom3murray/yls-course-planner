// Short histories: several reads on different days, each an event that once led to a false fact, or to a true one refused forever.
import assert from 'node:assert/strict';
import { world, copy, T } from './world.mjs';
const S = (x) => x.STR_CourseInfoForCourseDetailForStudentWB, C = (x) => S(x).Course, DAY = 864e5, now = (x) => S(x).Term.Code === T;
const off = (r, crn, t = T) => r.core.offerings.find((o) => o.t === t && o.crn === crn), count = (r, f, t = T) => r.core.offerings.filter((o) => o.t === t && f(o)).length;
const rows = (f) => ({ rows: (l) => { for (const x of l) if (now(x)) f(x); return l; } });
const later = (h) => `${String(+h.slice(0, 2) + 1).padStart(2, '0')}${h.slice(2)}`;
const day = (w, d, data, mode) => w.read(data, { shift: d * DAY, ...mode }).then((r) => { assert.ok(!r.crash, r.crash + r.out); return r; });
const A = copy()[T].courses, posted = (d, n, f = (c) => c) => { d['202703'] = { term: '202703', label: 'Fall 2027', exams: [], courses: copy()['202603'].courses.slice(0, n).map((c, i) => f({ ...c, crn: String(+c.crn + 40000) }, i)) }; return d; };

export const EVENTS = {
  'a passing fault that returns a month later': async (w) => {
    const late = rows((x) => { for (const m of S(x).STR_MeetingInfoList.List) { m.StartTime = later(m.StartTime); m.EndTime = later(m.EndTime); } });
    const was = off(await day(w, 0, copy()), A[0].crn).m; assert.equal((await day(w, 1, copy(), late)).outcome.cause, 'field'); await day(w, 2, copy()); const r = await day(w, 30, copy(), late);
    assert.equal(r.outcome.cause, 'field'); assert.deepEqual(off(r, A[0].crn).m, was); await day(w, 34, copy(), late); assert.notDeepEqual(off(await day(w, 38, copy(), late), A[0].crn).m, was); return 'not believed until it has lasted a week';
  },
  'graded classes become Mandatory Credit/Fail': async (w) => {
    await day(w, 0, copy()); const graded = A.filter((c) => c.gradeMode === 1), f = { ...rows((x) => { if (C(x).GradeModeId === 1) C(x).GradeModeId = 4; }), lists: { DataActionGetGradeMode_List: { 1: 'Graded', 2: 'Graded Or Credit/Fail', 3: 'Credit or Fail', 4: 'Mandatory Credit/Fail' } } };
    for (const d of [1, 2]) { const r = await day(w, d, copy(), f); assert.ok(r.outcome.cause); assert.ok(graded.every((c) => off(r, c.crn).gm === 3)); } return 'read as credit or fail';
  },
  'open classes become Enrollment Closed': async (w) => {
    await day(w, 0, copy()); const r = await day(w, 1, copy(), rows((x) => { if (S(x).EnrollmentType.Label === 'Open Enrollment') S(x).EnrollmentType = { Id: 9, Label: 'Enrollment Closed' }; }));
    assert.equal(r.outcome.cause, 'meaning'); assert.equal(count(r, (o) => o.en === 'open'), 0); return 'no class is called open';
  },
  'a learned label stays reported': async (w) => {
    await day(w, 0, copy()); const f = rows((x) => { S(x).RequirementsList.List = S(x).RequirementsList.List.map((q) => (/Experiential/.test(q) ? 'Practice Credit' : q)); });
    for (const d of [1, 2, 20]) assert.equal((await day(w, d, copy(), f)).outcome.cause, 'meaning'); assert.equal((await day(w, 40, copy(), f)).outcome.cause, null); return 'for a month';
  },
  'a course is replaced under its CRN': async (w) => {
    const d = copy(), c = d[T].courses.find((x) => x.crn === '21998'); await day(w, 0, copy()); Object.assign(c, { num: '21999', title: 'Space Law and Policy', desc: 'Satellites, debris, launches and the treaties that govern what states and companies may do beyond the atmosphere of the earth.' });
    const r = await day(w, 1, d); assert.deepEqual(r.outcome.notes.filter((n) => /^Renamed/.test(n)), []); assert.equal(off(r, '21998').title, 'Space Law and Policy'); return 'two courses';
  },
  'part of a term returns with new CRNs': async (w) => {
    await day(w, 0, copy()); const d = copy(); d[T].courses = d[T].courses.slice(0, 20).map((c) => ({ ...c, crn: String(+c.crn + 5000) })); d[T].exams = [];
    for (const t of [1, 2.5, 9]) { const r = await day(w, t, d); assert.equal(count(r, () => true), A.length); assert.equal(r.core.next, T); } return 'the full list stays';
  },
  'fourteen exams that the list leaves out': async (w) => {
    const d = copy(), ids = d[T].exams.filter((e) => e.start > '2000').slice(0, 14).map((e) => e.crn); await day(w, 0, copy()); for (const c of d[T].courses) if (ids.includes(c.crn)) c.evalType = 'Exam and Paper Required';
    const r = await day(w, 1, d); assert.ok(ids.every((i) => off(r, i).ex), 'an exam was lost'); return 'every date stays';
  },
  'every exam a day earlier, once': async (w) => {
    const d = copy(); for (const e of d[T].exams) for (const k of ['start', 'end']) if (e[k] > '2000') e[k] = new Date(Date.parse(e[k]) - DAY).toISOString().slice(0, 10);
    const a = await day(w, 0, copy()), id = d[T].exams.find((e) => e.start > '2000').crn, r = await day(w, 1, d); assert.equal(r.outcome.cause, 'field'); assert.deepEqual(off(r, id).ex, off(a, id).ex); assert.notDeepEqual(off(await day(w, 9, d), id).ex, off(a, id).ex); return 'believed after a week';
  },
  'professors named as a term fills': async (w) => {
    const name = copy()['202603'].courses.map((c) => c.instructors), make = (f) => posted(copy(), 60, (c, i) => ({ ...c, instructors: f(i) }));
    await day(w, 0, copy()); await day(w, 1, make((i) => (i < 30 ? name[i] : ''))); const d = make((i) => (i < 9 ? name[i + 10] : name[i])); await day(w, 2, d); const named = async () => (await w.json('data/raw/202703.json')).courses.filter((c) => c.instructors); assert.ok((await named()).length >= 50);
    const z = await day(w, 31, d); assert.equal((await named()).find((c) => c.crn === d['202703'].courses[0].crn)?.instructors, d['202703'].courses[0].instructors); assert.equal(z.outcome.cause, null, z.outcome.detail); return 'shown at once, and the changed ones after a month';
  },
  'a third of the meeting times is withdrawn': async (w) => {
    const d = copy(); let n = 0; for (const c of d[T].courses) if (c.meets.length && n++ % 3 === 0) c.meets = [];
    await day(w, 0, copy()); assert.equal((await day(w, 1, d)).outcome.cause, 'field'); const r = await day(w, 30, d); assert.equal(off(r, d[T].courses.find((c, i) => !c.meets.length && A[i].meets.length).crn).m.length, 0); return 'believed after a month';
  },
  'a new term that is not finished': async (w) => {
    await day(w, 0, copy()); for (const f of [(c) => ({ ...c, status: 4 }), (c) => ({ ...c, reqs: [] }), (c, i) => (i % 2 ? c : { ...c, desc: 'Description forthcoming.' })]) { const r = await day(w, 1, posted(copy(), 60, f)); assert.equal(r.outcome.cause, null, r.outcome.detail); } return 'no alert';
  },
  'three terms ahead of the one that runs': async (w) => {
    const ahead = (d) => { posted(d, 60); d['202702'] = { term: '202702', label: 'Summer 2027', exams: [], courses: A.slice(0, 12).map((c, i) => ({ ...c, crn: String(70000 + i), title: `Summer Topic ${'ABCDEFGHIJKL'[i]}` })) }; d['202801'] = { term: '202801', label: 'Spring 2028', exams: [], courses: copy()['202601'].courses.map((c) => ({ ...c, crn: String(+c.crn + 60000) })) }; return d; };
    await day(w, 0, copy()); await day(w, 1, ahead(copy())); const d = ahead(copy()); d[T].courses[0].instructors = 'Newly Named'; assert.deepEqual(off(await day(w, 2, d), A[0].crn).prof, ['Newly Named']); return 'still read';
  },
};
/** Returns [[name, null or the error, what happened]]. */
export async function play(filter) {
  const names = Object.keys(EVENTS).filter((n) => !filter || n.includes(filter)), out = []; let i = 0;
  await Promise.all(Array.from({ length: 4 }, async () => { while (i < names.length) { const n = names[i++], w = await world(); try { out.push([n, null, await EVENTS[n](w)]); } catch (e) { out.push([n, e.message.slice(0, 600)]); } finally { await w.end(); } } }));
  return out.sort((a, b) => names.indexOf(a[0]) - names.indexOf(b[0]));
}
if (process.argv[1]?.endsWith('events.mjs')) { const got = await play(process.argv[2]); for (const [n, e, s] of got) console.log(n.padEnd(50), e ? 'FAIL  ' + e : 'ok    ' + s); process.exit(got.some(([, e]) => e) ? 1 : 0); }
