// Short histories: several reads on different days, each an event that once led to a false fact, or to a true one refused forever.
import assert from 'node:assert/strict'; import { writeFile } from 'node:fs/promises';
import { world, copy, T } from './world.mjs';
const S = (x) => x.STR_CourseInfoForCourseDetailForStudentWB, C = (x) => S(x).Course, DAY = 864e5, now = (x) => S(x).Term.Code === T;
const off = (r, crn, t = T) => r.core.offerings.find((o) => o.t === t && o.crn === crn), count = (r, f, t = T) => r.core.offerings.filter((o) => o.t === t && f(o)).length;
const rows = (f) => ({ rows: (l) => { for (const x of l) if (now(x)) f(x); return l; } });
const later = (h, by = 20) => { const m = +h.slice(0, 2) * 60 + +h.slice(3, 5) + by; return `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}:00`; };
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
    for (const d of [1, 2]) { const r = await day(w, d, copy(), f); assert.ok(r.outcome.cause); assert.match(r.outcome.detail, /Mandatory Credit\/Fail/); assert.ok(graded.every((c) => [0, 3].includes(off(r, c.crn).gm))); } return 'no class is called graded, and it is reported';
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
  'a finished term returns with new CRNs, and somebody accepts it': async (w) => {
    const F = '202603', kept = async () => { const r = await w.json(`data/raw/${F}.json`), by = (a, b) => a.crn.localeCompare(b.crn); return [r.courses.sort(by), r.exams.sort(by)]; }, all = copy()[F].courses.length; await day(w, 45, copy()); const was = await kept();
    for (const [new_, share] of [[(c) => +c + 5000, 1], [(c) => +c + 5000, 0.1], [(c) => copy()[F].courses[(copy()[F].courses.findIndex((x) => x.crn === c) + 1) % all].crn, 1]]) for (const accept of [false, true]) { // all of them, a few, and the numbers passed on from class to class
      const d = copy(), few = new Set(d[F].courses.filter((c, i) => i < all * share).map((c) => c.crn)); for (const x of [...d[F].courses, ...d[F].exams]) if (few.has(x.crn)) x.crn = String(new_(x.crn));
      const r = await day(w, 46, d, { accept }); assert.equal(count(r, () => true, F), all, 'no class twice'); assert.deepEqual(await kept(), was); assert.equal(r.outcome.cause, null, r.outcome.detail); assert.match(r.outcome.notes.join(), /have new numbers in the catalog/); }
    const d = copy(); d[F].courses = d[F].courses.map((c, i) => ({ ...c, crn: String(+c.crn + 5000), title: `Another Course ${i}` })); d[F].exams = []; const r = await day(w, 47, d, { accept: true }); assert.equal(r.outcome.cause, 'suspicious'); assert.deepEqual(await kept(), was); return 'the record stays as it is';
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
    await day(w, 0, copy()); for (const f of [(c) => ({ ...c, status: 4 }), (c, i) => ({ ...c, reqs: [], ...(i % 2 ? {} : { desc: 'Description forthcoming.' }) })]) { const r = await day(w, 1, posted(copy(), 60, f)); assert.equal(r.outcome.cause, null, r.outcome.detail); } return 'no alert';
  },
  'three terms ahead of the one that runs': async (w) => {
    const ahead = (d) => { posted(d, 60); d['202702'] = { term: '202702', label: 'Summer 2027', exams: [], courses: A.slice(0, 12).map((c, i) => ({ ...c, crn: String(70000 + i), title: `Summer Topic ${'ABCDEFGHIJKL'[i]}` })) }; d['202801'] = { term: '202801', label: 'Spring 2028', exams: [], courses: copy()['202601'].courses.map((c) => ({ ...c, crn: String(+c.crn + 60000) })) }; return d; };
    await day(w, 0, copy()); await day(w, 1, ahead(copy())); const d = ahead(copy()); d[T].courses[0].instructors = 'Newly Named'; assert.deepEqual(off(await day(w, 2, d), A[0].crn).prof, ['Newly Named']); return 'still read';
  },
  'every time shifted by an hour': async (w) => {
    const f = rows((x) => { for (const m of S(x).STR_MeetingInfoList.List) { m.StartTime = later(m.StartTime, 60); m.EndTime = later(m.EndTime, 60); } }), was = off(await day(w, 0, copy()), A[0].crn).m;
    for (const d of [1, 9, 40]) { const r = await day(w, d, copy(), f); assert.equal(r.outcome.cause, 'field'); assert.deepEqual(off(r, A[0].crn).m, was); assert.match(r.core.kept.what.join(), /times/); } return 'another time zone is never believed';
  },
  'units of a third change, and a class is added': async (w) => {
    const d = copy(), ids = d[T].courses.filter((c, i) => i % 3 === 0).map((c) => c.crn); for (const c of d[T].courses) if (ids.includes(c.crn)) Object.assign(c, { uLo: c.uLo === 2 ? 3 : 2, uHi: 0 }); d[T].courses.push({ ...structuredClone(A[1]), crn: '29999', num: '21999', title: 'Law of New Things' });
    await day(w, 0, copy()); const a = await day(w, 1, d); assert.equal(a.outcome.cause, 'field'); assert.ok(off(a, '29999')); const r = await day(w, 30, d); assert.ok(ids.every((i) => off(r, i).u === d[T].courses.find((c) => c.crn === i).uLo)); return 'believed after a month, and the new class is there at once';
  },
  'held facts while the next term is posted': async (w) => {
    const d = posted(copy(), 60), f = rows((x) => { for (const m of S(x).STR_MeetingInfoList.List) m.StartTime = later(m.StartTime); }); await day(w, 0, d); const r = await day(w, 1, d, f); assert.equal(r.core.next, T); assert.match(r.core.kept?.what.join() ?? '', /times/); return 'the site says from which day they are';
  },
  'moved exams are shown as older': async (w) => {
    const d = copy(); for (const e of d[T].exams) if (e.start > '2000') e.start = e.end = new Date(Date.parse(e.start) + 2 * DAY).toISOString().slice(0, 10);
    await day(w, 0, copy()); assert.match((await day(w, 1, d)).core.kept.what.join(), /exam dates/); assert.equal((await day(w, 9, d)).core.kept, undefined); return 'for the week they wait';
  },
  'more exams move while they wait': async (w) => {
    const ids = copy()[T].exams.filter((e) => e.start > '2000').map((e) => e.crn), at = (n) => { const d = copy(); for (const e of d[T].exams) if (ids.indexOf(e.crn) >= 0 && ids.indexOf(e.crn) < n) e.start = e.end = new Date(Date.parse(e.start) + 2 * DAY).toISOString().slice(0, 10); return d; };
    await day(w, 0, copy()); for (const [t, n] of [[1, 8], [4, 9], [7, 10]]) await day(w, t, at(n)); const r = await day(w, 9, at(10)); assert.equal(r.outcome.cause, null, r.outcome.detail); assert.equal(off(r, ids[0]).ex.s, at(10)[T].exams.find((e) => e.crn === ids[0]).start); return 'the week does not start again';
  },
  'a coming term is taken down': async (w) => {
    await day(w, 0, posted(copy(), 60)); const d = copy(); d['202703'] = { term: '202703', label: 'Fall 2027', exams: [], courses: [] }; const a = await day(w, 2, d), b = await day(w, 31, d), c = await day(w, 33, copy());
    for (const r of [a, b, c]) assert.ok(Date.parse(r.core.checkedAt) > Date.now() + (r === a ? 1 : 30) * DAY, 'the check time stands still: ' + r.core.checkedAt); assert.equal(a.outcome.ok, false); assert.equal(b.core.posting.length, 0); assert.equal(c.outcome.cause, null, c.outcome.detail); assert.equal(c.core.next, T); return 'gone here after four weeks';
  },
  'a coming term leaves the menu': async (w) => {
    await day(w, 0, posted(copy(), 60)); await day(w, 2, copy()); const r = await day(w, 31, copy()); assert.equal(r.core.posting.length, 0); assert.equal(r.outcome.cause, null, r.outcome.detail); assert.equal(r.core.next, T); return 'gone here after four weeks';
  },
  'a notice in place of every description': async (w) => {
    await day(w, 0, copy()); for (const s of ['Course descriptions are expected to be back on Monday, January 11.', 'Registration is pending for this term, so come back later.', 'Description forthcoming.']) { const d = copy(); for (const c of d[T].courses) c.desc = s; const r = await day(w, 1, d); assert.equal(r.outcome.cause, 'field'); assert.notEqual((await r.desc(T))[A[0].crn], s); } return 'the real ones stay';
  },
  'a term label with a typing error': async (w) => {
    await day(w, 0, copy()); const d = copy(); d['202703'] = { ...posted({}, 60)['202703'], label: 'Fall 2028' }; const a = await day(w, 1, d); assert.equal(a.outcome.cause, 'term', JSON.stringify(a.outcome)); assert.ok(!a.core.terms.concat(a.core.posting).some((t) => t.code === '202803'));
    const r = await day(w, 2, posted(copy(), 60)); assert.equal(r.outcome.cause, null); assert.ok(r.core.terms.concat(r.core.posting).some((t) => t.code === '202703')); return 'left out until it is corrected';
  },
  'a stored term whose label turns wrong': async (w) => {
    await day(w, 0, posted(copy(), 60)); for (const label of ['Fall 2026', 'Fall 2028']) for (const t of [2, 31, 62]) { const d = posted(copy(), 60); d['202703'].label = label; await day(w, label === 'Fall 2026' ? t : t + 90, d); assert.equal((await w.json('data/raw/202703.json')).courses.length, 60, label); } return 'its classes stay';
  },
  'another scheme for the codes of new terms': async (w) => {
    await day(w, 0, copy()); const d = posted(copy(), 60); d['202801'] = { ...d['202703'], term: '202801', label: 'Fall 2027' }; delete d['202703'];
    assert.equal((await day(w, 1, d)).outcome.cause, 'term'); const r = await day(w, 9, d); assert.ok(r.core.terms.concat(r.core.posting).some((t) => t.code === '202703'), JSON.stringify(r.outcome)); assert.equal(r.outcome.cause, null, r.outcome.detail); return 'the label is believed after a week';
  },
  'exams in another time zone': async (w) => {
    const d = copy(); for (const e of d[T].exams) if (e.time > '05') e.time = later(e.time, 300); const id = d[T].exams.find((e) => e.time > '05').crn, a = off(await day(w, 0, copy()), id).ex; await day(w, 1, d); assert.deepEqual(off(await day(w, 20, d), id).ex, a); return 'never believed';
  },
  'a taken down term stays in the menu, empty': async (w) => {
    await day(w, 0, copy()); await day(w, 1, posted(copy(), 60)); const d = copy(); d['202703'] = { term: '202703', label: 'Fall 2027', exams: [], courses: [] }; await day(w, 2, d); await day(w, 31, d); const r = await day(w, 60, d); assert.equal(r.outcome.cause, null, r.outcome.detail); const z = await day(w, 61, posted(copy(), 60)); assert.equal((await w.json('data/raw/202703.json')).courses.length, 60, z.outcome.detail); return 'no alarm, and it may come back';
  },
  'a requirement missing in two terms': async (w) => {
    const no = (q) => !/Experiential/.test(q), strip = (c) => ({ ...c, reqs: c.reqs.filter(no) }); await day(w, 0, copy()); assert.equal((await day(w, 1, posted(copy(), 64, strip))).outcome.cause, 'meaning'); await day(w, 40, posted(copy(), 64));
    const d = posted(copy(), 64); d['202801'] = { term: '202801', label: 'Spring 2028', exams: [], courses: copy()['202601'].courses.map((c) => strip({ ...c, crn: String(+c.crn + 60000) })) }; assert.equal((await day(w, 330, d)).outcome.cause, 'meaning'); return 'reported both times';
  },
  'a description arrives with a new title': async (w) => {
    const a = copy(), b = copy(), at = (d) => d[T].courses.find((c) => c.crn === '21998'); at(a).desc = 'Description forthcoming.'; at(b).title = `${at(b).title}: Theory and Cases`; await day(w, 0, a); await day(w, 1, a); const r = await day(w, 2, b); assert.equal(r.outcome.notes.filter((n) => /^Renamed/.test(n)).length, 1, JSON.stringify(r.outcome.notes)); return 'still the same course';
  },
  'another course, same number, no professor': async (w) => {
    const a = copy(), b = copy(), at = (d) => d[T].courses.find((c) => c.crn === '21998'); Object.assign(at(a), { instructors: '' }); Object.assign(at(b), { instructors: '', title: 'Maritime Salvage Law', desc: 'Wrecks, rescue at sea, awards to salvors and the insurance of ships, from the age of sail until the container.' });
    await day(w, 0, a); const r = await day(w, 1, b); assert.deepEqual(r.outcome.notes.filter((n) => /^Renamed/.test(n)), []); return 'not a rename';
  },
  'a requirement is abolished': async (w) => {
    const f = rows((x) => { S(x).RequirementsList.List = S(x).RequirementsList.List.filter((q) => !/Experiential/.test(q)); }), exp = (r) => count(r, (o) => o.req.includes('exp')); const n = exp(await day(w, 0, copy())), a = await day(w, 1, copy(), f);
    assert.equal(exp(a), n); assert.match(a.core.kept.what.join(), /requirements/); const r = await day(w, 30, copy(), f); assert.equal(exp(r), 0); assert.equal((await day(w, 31, copy(), f)).outcome.cause, null); return 'the marks stay four weeks, dated, and then go';
  },
  'a capped list without a count': async (w) => {
    await day(w, 0, copy()); const r = await day(w, 1, copy(), { rows: (l, at) => (at ? [] : l.slice(0, 58)), answer: (l) => ({ data: { GetCoursesList: { CourseList: { List: l } } } }) }); assert.equal(count(r, () => true), A.length); assert.ok(r.outcome.held || r.outcome.cause); return 'nothing is taken away';
  },
  'a new class among mixed-up titles': async (w) => {
    const d = copy(); d[T].courses.push({ ...d[T].courses[0], crn: '29999', num: '21777', title: 'Law of the Polar Regions' }); const mixed = { rows: (l) => { const t = l.map((x) => C(x).Title); l.forEach((x, i) => { C(x).Title = t[(i + 1) % t.length]; }); return l; } };
    await day(w, 0, copy()); const a = await day(w, 1, d, mixed); assert.deepEqual(off(a, '29999').dif, ['mixed']); assert.equal(a.outcome.cause, 'field'); const b = off(await day(w, 2, d), '29999'); assert.equal(b.title, 'Law of the Polar Regions'); assert.equal(b.dif, undefined); return 'shown with a mark until the names are right';
  },
  'one exam page fails for days': async (w) => {
    const d = copy(), e = d[T].exams.find((x) => x.start > '2000'), c = d[T].courses.find((x) => x.crn === e.crn); c.evalType = 'Exam and Paper Required'; const was = e.start;
    const broken = { tap: (n, j) => (n === 'DataActionGetExams' ? undefined : n === 'ScreenDataSetGetExamsByCourseId' ? 'Internal Server Error' : undefined) }, hide = (x) => { const y = structuredClone(x); y[T].exams = y[T].exams.filter((q) => q.crn !== e.crn); return y; };
    await day(w, 0, d); const a = await day(w, 1, hide(d), broken), b = await day(w, 1.5, hide(d), broken), z = await day(w, 2.5, hide(d), broken);
    for (const r of [a, b, z]) assert.equal(off(r, e.crn).ex.s, was); assert.equal(a.outcome.cause, null, a.outcome.detail); assert.equal(b.outcome.cause, null); assert.equal(z.outcome.cause, 'field'); return 'the date stays, and it is reported after a day';
  },
  'one default on every class': async (w) => {
    const all = rows((x) => { C(x).GradeModeId = 3; C(x).MaxCapacity = 20; S(x).EnrollmentType = { Id: 1, Label: 'Open Enrollment' }; S(x).RequirementsList.List = [...S(x).RequirementsList.List, 'Meets Professional Responsibility Requirement']; }), see = (r) => A.map((c) => { const { gm, en, req, cap } = off(r, c.crn); return { gm, en, req, cap }; });
    const was = see(await day(w, 0, copy())); for (const d of [1, 4]) { const r = await day(w, d, copy(), all); assert.equal(r.outcome.cause, 'field'); assert.deepEqual(see(r), was); } assert.deepEqual(see(await day(w, 5, copy())), was);
    await day(w, 20, copy(), all); await day(w, 24, copy(), all); assert.ok(see(await day(w, 28, copy(), all)).every((o) => [0, 3].includes(o.gm))); return 'not believed until it has lasted a week';
  },
  'a new term full of defaults': async (w) => {
    const fall = (f) => ({ rows: (l) => { for (const x of l) if (S(x).Term.Code === '202703') f(x); return l; } }), d = posted(copy(), 64); await day(w, 0, copy());
    const a = await day(w, 1, d, fall((x) => { C(x).GradeModeId = 3; S(x).EnrollmentType = { Id: 1, Label: 'Open Enrollment' }; })); assert.equal(a.outcome.cause, 'field'); const t = (await w.json('data/raw/202703.json')).courses; const is = new Map(d['202703'].courses.map((c) => [c.crn, c])); assert.ok(t.length === 64 && t.every((c) => [0, is.get(c.crn).gradeMode].includes(c.gradeMode) && ['', is.get(c.crn).enroll].includes(c.enroll)));
    const b = await day(w, 2, d); assert.equal(b.outcome.cause, null, b.outcome.detail); assert.ok((await w.json('data/raw/202703.json')).courses.some((c) => c.gradeMode === 1)); return 'left open until the catalog tells them apart';
  },
  'a new term with one hour for all': async (w) => {
    const d = posted(copy(), 64), f = { rows: (l) => { for (const x of l) if (S(x).Term.Code === '202703') for (const m of S(x).STR_MeetingInfoList.List) { m.StartTime = '09:00:00'; m.EndTime = '10:00:00'; } return l; } }, held = () => w.json('data/raw/202703.json').catch(() => null);
    await day(w, 0, copy()); const a = await day(w, 1, d, f); assert.equal(a.outcome.cause, 'field'); assert.ok((await held()).courses.length === 64 && (await held()).courses.every((c) => c.odd?.includes('time'))); const b = await day(w, 2, d); assert.equal(b.outcome.cause, null, b.outcome.detail); assert.ok((await held()).courses.every((c) => JSON.stringify(c.meets) === JSON.stringify(d['202703'].courses.find((x) => x.crn === c.crn).meets))); return 'the term is there, and its hours are not stated';
  },
  'a default on every other class': async (w) => {
    const half = rows((x) => { if (+C(x).CRN % 2) { C(x).GradeModeId = 3; S(x).EnrollmentType = { Id: 1, Label: 'Open Enrollment' }; } }), see = (r) => A.map((c) => { const { gm, en } = off(r, c.crn); return gm + en; }); const was = see(await day(w, 0, copy()));
    const r = await day(w, 1, copy(), half); assert.equal(r.outcome.cause, 'field'); assert.deepEqual(see(r), was); const few = copy(); few[T].courses.filter((c) => c.gradeMode === 1).slice(0, 3).forEach((c) => { c.gradeMode = 3; });
    const z = await day(w, 2, few); assert.equal(z.outcome.cause, null, z.outcome.detail); assert.equal(see(z).filter((x, i) => x !== was[i]).length, 3); return 'not believed, and three real changes are';
  },
  'a default on only a few classes': async (w) => {
    const some = (f) => rows((x) => { if (+C(x).CRN * 7919 % 100 < 22) f(x); }), KEYS = ['enroll', 'gradeMode', 'meets', 'desc', 'title', 'instructors', 'uLo', 'uHi'], see = async () => (await w.json(`data/raw/${T}.json`)).courses.map((c) => c.crn + JSON.stringify(KEYS.map((k) => c[k])));
    const F = { enroll: (x) => { S(x).EnrollmentType = { Id: 1, Label: 'Open Enrollment' }; }, grade: (x) => { C(x).GradeModeId = 3; }, hours: (x) => { for (const m of S(x).STR_MeetingInfoList.List) { m.StartTime = '09:00:00'; m.EndTime = '10:00:00'; } }, text: (x) => { C(x).Description = 'Error loading text'; }, title: (x) => { C(x).Title = 'Course Title'; }, professor: (x) => { S(x).StringOfInstructors = 'Jane Default'; }, tenfold: (x) => { C(x).LowUnits_New = String(+C(x).LowUnits_New * 10); }, zero: (x) => { C(x).LowUnits_New = '0.0'; } };
    await day(w, 0, copy()); const was = await see(), list = Object.keys(F); let n = 1;
    for (const k of list) { const r = await day(w, n++ / 4, copy(), some(F[k])); assert.equal(r.outcome.cause, 'field', k); assert.deepEqual(await see(), was, k); }
    return `${list.length} kinds, none believed`;
  },
  'real new times, and times that follow one pattern': async (w) => {
    const spots = [['Monday', '08:10', '10:00'], ['Tuesday', '10:10', '12:00'], ['Wednesday', '13:10', '15:00'], ['Thursday', '15:10', '17:00'], ['Friday', '09:10', '11:00'], ['Monday', '12:10', '13:00'], ['Tuesday', '18:10', '20:00'], ['Wednesday', '08:35', '10:00'], ['Thursday', '12:10', '14:00']];
    const d = copy(), some = d[T].courses.filter((c) => c.meets.length).slice(0, 9); some.forEach((c, i) => { const [day_, start, end] = spots[i]; c.meets = [{ day: day_, start, end }]; }); await day(w, 0, copy());
    const a = await day(w, 1, d); assert.equal(a.outcome.cause, null, a.outcome.detail); for (const c of some) assert.equal(off(a, c.crn).m.length, 1); // different changes in different classes: at once
    const hour = rows((x) => { if (some.slice(0, 5).some((c) => +c.crn === +C(x).CRN)) for (const m of S(x).STR_MeetingInfoList.List) { m.StartTime = later(m.StartTime, 60); m.EndTime = later(m.EndTime, 60); } });
    const b = await day(w, 2, d, hour); assert.equal(b.outcome.cause, 'field'); for (const c of some.slice(0, 5)) { assert.deepEqual(off(b, c.crn).m, off(a, c.crn).m); assert.deepEqual(off(b, c.crn).dif, ['time']); } assert.equal(b.core.kept, undefined); assert.equal(off(b, some[7].crn).dif, undefined);
    const z = await day(w, 10, d, hour); assert.equal(z.outcome.cause, null, z.outcome.detail); assert.notDeepEqual(off(z, some[0].crn).m, off(a, some[0].crn).m); assert.equal(off(z, some[0].crn).dif, undefined); return 'nine real ones at once; five moved by an hour wait a week, and their pages say so';
  },
  'most of the timetable is set anew': async (w) => {
    const hours = ['08:10', '09:10', '10:10', '12:10', '13:10', '14:10', '16:10', '18:10'], days = ['Monday', 'Tuesday', 'Wednesday', 'Thursday'], d = copy(); let n = 0; d[T].courses.forEach((c, i) => { if (!c.meets.length || i % 2) return; const h = hours[(n * 3) % 8]; c.meets = [{ day: days[n++ % 4], start: h, end: later(h, 100).slice(0, 5) }]; });
    await day(w, 0, copy()); const a = await day(w, 1, d); assert.equal(a.outcome.cause, 'field'); assert.ok(a.core.offerings.some((o) => o.dif?.includes('time'))); const b = await day(w, 2.2, d); const late = d[T].courses.filter((c) => c.meets.length && off(b, c.crn).m.length !== c.meets.length || off(b, c.crn).dif); assert.equal(late.length, 0, b.outcome.detail); return `${n} new times, believed after a day`;
  },
  'a new status word, and words in front of titles': async (w) => {
    const ids = A.slice(0, 4).map((c) => c.crn), word = (l) => ({ ...rows((x) => { if (ids.slice(0, 2).includes(String(C(x).CRN))) C(x).CourseStatusId = 9; }), lists: { ScreenDataSetDropdown_Registrar_GetCourseStatus: { 1: 'Recently Canceled', 2: 'Published', 3: 'Inactive', 4: 'New', 9: l } } });
    await day(w, 0, copy()); const a = await day(w, 1, copy(), word('Full')); assert.ok(ids.every((i) => off(a, i))); assert.equal(a.outcome.cause, 'meaning'); const b = await day(w, 2, copy(), word('Withdrawn by Faculty')); assert.ok(!off(b, ids[0]) && off(b, ids[2]));
    const z = await day(w, 3, copy(), rows((x) => { if (String(C(x).CRN) === ids[2]) C(x).Title = 'NOT OFFERED: ' + C(x).Title; })); assert.ok(!off(z, ids[2]) && off(z, ids[0])); return 'a full class stays, a withdrawn one goes';
  },
  'the classes of another school in the list': async (w) => {
    const d = copy(), n = d[T].courses.length; for (let i = 0; i < 130; i++) d[T].courses.push({ ...structuredClone(A[i % 40]), crn: String(50000 + i), num: String(40000 + i), title: `Chemistry Laboratory ${i}`, instructors: 'Pat Example' }); await day(w, 0, copy());
    const a = await day(w, 1, d); assert.ok(['suspicious', 'partial'].includes(a.outcome.cause), a.outcome.cause); assert.equal(count(a, () => true), n); return 'not published, and reported';
  },
  'every class of the running term is marked unpublished': async (w) => {
    const d = copy(); for (const c of d['202701'].courses) c.status = 3; await day(w, 0, copy()); for (const at of [20, 30, 60]) { const r = await day(w, at, d); assert.ok(['suspicious', 'field'].includes(r.outcome.cause), r.outcome.cause); assert.equal(r.core.next, T); assert.ok(count(r, () => true) > 50); } return 'the site stays on its semester';
  },
  'a finished term is emptied': async (w) => {
    const d = copy(), t = '202601', n = d[t].courses.length; await day(w, 0, copy()); d[t].courses = []; d[t].exams = []; const r = await day(w, 1, d); assert.equal(r.outcome.cause, null, r.outcome.detail); assert.equal(count(r, () => true, t), n); assert.ok(r.outcome.notes.some((x) => /record stays/.test(x)));
    for (const c of d[T].courses) c.title = 'x'; const z = await day(w, 2, d); assert.match(z.outcome.detail ?? '', /^Spring 2027/); return 'its record stays, and it hides no other fault';
  },
  'every exam gets one kind, length and last day': async (w) => {
    const at = (f) => { const d = copy(); d[T].exams.forEach(f); return d; }, see = async () => (await w.json(`data/raw/${T}.json`)).exams.map((e) => [e.crn, e.kind, e.end, +e.hours].join()); await day(w, 0, copy()); const was = await see(); let n = 0;
    for (const f of [(e) => { e.kind = 'SS'; e.desc = 'Self-Scheduled'; }, (e) => { if (e.start > '2000') e.end = '2027-05-20'; }, (e) => { e.hours = '3.0'; }]) { const r = await day(w, 1 + n++ / 4, at(f)); assert.equal(r.outcome.cause, 'field', String(n)); assert.deepEqual(await see(), was); }
    const some = at((e, i) => { if (i < 3) e.hours = '3.0'; }), r = await day(w, 3, some); assert.equal(r.outcome.cause, null, r.outcome.detail); assert.notDeepEqual(await see(), was);
    const all = at((e) => { e.hours = '3.0'; }); await day(w, 20, all); await day(w, 24, all); await day(w, 28, all); assert.equal((await day(w, 36, all)).outcome.cause, null); assert.ok((await see()).every((x) => x.endsWith(',3'))); return 'not believed for a week, and three real lengths are at once';
  },
  'strange words on some classes, and back': async (w) => {
    const some = rows((x) => { if (+C(x).CRN % 2 === 0) { S(x).RequirementsList.List = S(x).RequirementsList.List.map((q) => q.replace('Experiential', 'Exper.')); S(x).EnrollmentType = { Id: 0, Label: 'Unknown' }; } }), see = (r) => A.map((c) => { const { en, req } = off(r, c.crn); return en + req; });
    const was = see(await day(w, 0, copy())); await day(w, 1, copy(), some); const r = await day(w, 2, copy()); assert.equal(r.outcome.cause, null, r.outcome.detail); assert.deepEqual(see(r), was); return 'right again with the first good read';
  },
  'a midterm and a final': async (w) => {
    const d = copy(), e = d[T].exams.find((x) => x.start > '2000'); d[T].exams.push({ ...e, seq: 1, desc: 'Midterm', start: '2027-03-16', end: '2027-03-16' }); await day(w, 0, copy());
    for (const t of [1, 2]) { const r = await day(w, t, d); assert.equal(off(r, e.crn).ex.s, e.start); assert.deepEqual(off(r, e.crn).ex.also.map(([s, , x]) => [s, x.d]), [['2027-03-16', 'Midterm']]); assert.ok(r.outcome.notes.some((n) => /several exams/.test(n))); } assert.equal((await w.json(`data/raw/${T}.json`)).exams.filter((x) => x.crn === e.crn).length, 1); return 'both are shown, and the update goes on';
  },
  'exams of classes that are missing for days': async (w) => {
    const some = { rows: (l, at) => (at ? [] : l.filter((x) => !now(x) || +C(x).CRN % 2)) }, n = async () => { const x = (await w.json(`data/raw/${T}.json`)).exams.map((e) => e.crn); assert.equal(new Set(x).size, x.length); return x.length; };
    await day(w, 0, copy()); const was = await n(), d = copy(); for (const e of d[T].exams.slice(0, 3)) if (e.start > '2000') e.start = e.end = '2027-05-12'; for (const t of [1, 2, 3]) { await day(w, t, d, some); assert.equal(await n(), was); } return 'each is kept once';
  },
  'hours without AM or PM in some classes': async (w) => {
    const ids = A.filter((c) => c.meets.length).slice(0, 15).map((c) => c.crn), f = rows((x) => { if (ids.includes(String(C(x).CRN))) for (const m of S(x).STR_MeetingInfoList.List) Object.assign(m, { Day: 'Wednesday', StartTime: '4:10', EndTime: '6:00' }); }), m = (r) => ids.map((i) => off(r, i).m);
    const was = m(await day(w, 0, copy())), a = await day(w, 1, copy(), f); assert.equal(a.outcome.cause, 'field'); assert.deepEqual(m(a), was); const b = await day(w, 3, copy(), f); assert.equal(b.outcome.cause, 'field'); assert.ok(m(b).every((x) => JSON.stringify(x) === '[[0,0,0]]')); const c = await day(w, 4, copy()); assert.equal(c.outcome.cause, null); assert.deepEqual(m(c), was); return 'reported at once, and not stated after a day';
  },
  'the change list while moved exams wait': async (w) => {
    const d = copy(), few = d[T].exams.filter((e) => e.kind !== 'SS' && e.start > '2000').slice(0, 5), log = []; await day(w, 0, copy()); for (const e of few) { e.start = e.end = new Date(Date.parse(e.start) + 2 * DAY).toISOString().slice(0, 10); log.push({ crn: e.crn, title: A.find((c) => c.crn === e.crn).title, what: 'Exam Sched Type', now: 'Scheduled', at: new Date(Date.now() + DAY - 36e5).toISOString() }); }
    const news = (r) => r.changes.filter((e) => e.crn === few[0].crn).map((e) => [e.field, !!e.was, e.now]); assert.deepEqual(news(await day(w, 1, d, { log })), [['exam', false, undefined]]); await day(w, 5, d, { log }); const l = news(await day(w, 9, d, { log })); assert.equal(l.length, 1); assert.ok(l[0][1] && /May/.test(l[0][2]), String(l)); return 'a new date is named only once it is believed';
  },
  'names mixed up, filler in empty texts, Sundays and one requirement for all': async (w) => {
    const part = (k) => (x) => +C(x).CRN * 7919 % 100 < k, mix = (k, f) => ({ rows: (l) => { const mine = l.filter((x) => now(x) && part(k)(x)); f(mine); return l; } });
    const see = async () => JSON.stringify((await w.json(`data/raw/${T}.json`)).courses.map(({ crn, title, desc, meets, reqs, enroll }) => [crn, title, desc, meets, reqs, enroll])); await day(w, 0, copy()); const was = await see(); let n = 1;
    for (const f of [mix(45, (l) => { const v = l.map((x) => C(x).Title); l.forEach((x, i) => { C(x).Title = v[(i + 1) % v.length]; }); }), mix(30, (l) => l.forEach((x) => { C(x).Description = 'Error loading text'; })), mix(30, (l) => l.forEach((x) => { for (const m of S(x).STR_MeetingInfoList.List) m.Day = 'Sunday'; })), mix(30, (l) => l.forEach((x) => { S(x).RequirementsList.List = ['Experiential']; })), mix(30, (l) => l.forEach((x) => { S(x).EnrollmentType = { Id: 9, Label: 'Unknown' }; }))]) {
      for (const t of [0, 0.5]) { const r = await day(w, n + t, copy(), f); assert.ok(r.outcome.cause, String(n)); assert.equal(await see(), was, String(n + t)); } await day(w, n + 0.8, copy()); n += 1; }
    return 'each is reported, and no class changes';
  },
  'a term is posted while names are cut off, and then they are whole': async (w) => {
    const known = new Set(copy()['202603'].courses.flatMap((c) => c.instructors.split(/, | and /))), cut = { rows: (l) => { for (const x of l) if (S(x).Term.Code === '202703') S(x).StringOfInstructors = S(x).StringOfInstructors.split(/, | and /)[0].slice(0, -2); return l; } }, who = async () => (await w.json('data/raw/202703.json')).courses.map((c) => c.instructors);
    await day(w, 0, copy()); for (const t of [90, 91, 92]) { const r = await day(w, t, posted(copy(), 40), cut); assert.ok(r.outcome.cause); for (const n of (await who()).flatMap((x) => (x ?? '').split(/, | and /)).filter(Boolean)) assert.ok(known.has(n), n); }
    const r = await day(w, 93, posted(copy(), 40)); assert.equal(r.outcome.cause, null, r.outcome.detail); assert.ok((await who()).filter(Boolean).length > 30); return 'no half name is published, and the whole ones at once';
  },
  'a term is posted while names are mixed up, and then they are right': async (w) => {
    const turn = { rows: (l) => { const mine = l.filter((x) => S(x).Term.Code === '202703'), v = mine.map((x) => C(x).Title); mine.forEach((x, i) => { C(x).Title = v[(i + 7) % v.length]; }); return l; } }, d = posted(copy(), 60), right = new Map(d['202703'].courses.map((c) => [c.crn, c.title.trim()])), got = async () => (await w.json('data/raw/202703.json').catch(() => ({ courses: [] }))).courses;
    await day(w, 0, copy()); for (const t of [90, 92]) { const r = await day(w, t, posted(copy(), 60), turn); assert.ok(r.outcome.cause); const l = await got(); assert.equal(l.length, 60); for (const c of l) assert.ok(c.differs?.includes('mixed') || c.title.trim() === right.get(c.crn), c.title); }
    await day(w, 93, posted(copy(), 60)); const l = await got(); assert.equal(l.length, 60); for (const c of l) assert.ok(c.title.trim() === right.get(c.crn) && !c.differs); return 'every class is there, marked while its name is in doubt';
  },
  'a term is posted with the units or requirements of other classes': async (w) => {
    const turn = (get, set) => ({ rows: (l) => { const mine = l.filter((x) => S(x).Term.Code === '202703'), v = mine.map((x) => structuredClone(get(x))); mine.forEach((x, i) => set(x, v[(i + 7) % v.length])); return l; } }), d = posted(copy(), 60)['202703'].courses, got = async () => (await w.json('data/raw/202703.json').catch(() => ({ courses: [] }))).courses, wrong = async (f) => (await got()).filter((c) => !c.odd?.includes(f === 'uLo' ? 'units' : 'requirements') && JSON.stringify(c[f]) !== JSON.stringify(d.find((x) => x.crn === c.crn)[f])).length;
    await day(w, 0, copy()); for (const [t, f, m] of [[90, 'uLo', turn((x) => [C(x).LowUnits_New, C(x).HighUnits_New], (x, v) => { [C(x).LowUnits_New, C(x).HighUnits_New] = v; })], [92, 'reqs', turn((x) => S(x).RequirementsList, (x, v) => { S(x).RequirementsList = v; })]]) { const r = await day(w, t, posted(copy(), 60), m); assert.match(r.outcome.cause, /field|suspicious/); assert.equal(await wrong(f), 0, f); await day(w, t + 1, posted(copy(), 60)); assert.equal(await wrong('uLo') + await wrong('reqs'), 0); assert.equal((await got()).filter((c) => !c.odd?.includes('units')).length, 60); }
    return 'none of them is published, and the right ones a day later';
  },
  'new class numbers while a short list is held, while the exams fail, and after the term': async (w) => {
    const no = '31000', c = A.find((x) => copy()[T].exams.some((e) => e.crn === x.crn && e.start > '2000') && A.filter((y) => y.title === x.title).length === 1), move = (d, n = no) => { for (const x of [...d[T].courses, ...d[T].exams]) if (x.crn === c.crn) x.crn = n; return d; }, short = (d) => { let k = 0; d[T].courses = d[T].courses.filter((x) => x.crn === no || k++ % 2); return d; };
    await day(w, 0, copy()); const a = await day(w, 1, short(move(copy()))); assert.deepEqual(off(a, no)?.was, [c.crn]); assert.equal(off(a, c.crn), undefined); const b = await day(w, 2, move(copy()), { exams: false }); assert.ok(off(b, no).ex, 'the exam moved along'); assert.ok(!b.changes.some((e) => e.field === 'exam')); assert.deepEqual(off(await day(w, 3, move(copy())), no).was, [c.crn]);
    assert.deepEqual(off(await day(w, 200, posted(move(copy()), 64)), no).was, [c.crn]); return 'the class is followed each time';
  },
  'a semester that never appears': async (w) => {
    const said = (r) => [r.outcome, ...(r.outcome.also ?? [])].filter((p) => p.cause === 'absent').map((p) => p.detail).join(); await day(w, 0, copy()); assert.equal(said(await day(w, 180, copy())), ''); // June 30
    assert.match(said(await day(w, 200, copy())), /Fall 2027 should be in the catalog/); assert.equal(said(await day(w, 201, posted(copy(), 64))), ''); assert.match(said(await day(w, 340, posted(copy(), 64))), /Spring 2028/); return 'reported from July 15 and from December 1';
  },
  'class numbers slip by one, and some land on the number of another class': async (w) => {
    const next = { rows: (l) => { const mine = l.filter((x) => now(x)).sort((a, b) => C(a).CRN - C(b).CRN), no = mine.map((x) => C(x).CRN); mine.forEach((x, i) => { C(x).CRN = no[(i + 1) % no.length]; }); return l; } }, see = async () => JSON.stringify((await w.json(`data/raw/${T}.json`)).courses.map(({ differs, updated, ...c }) => c)); await day(w, 0, copy()); const was = await see();
    for (const t of [1, 3]) { const r = await day(w, t, copy(), next); assert.ok(r.outcome.cause || r.outcome.held); assert.equal(await see(), was, String(t)); } return 'no class gets the facts of another';
  },
  'letters nobody can see, and letters that only look the same': async (w) => {
    const see = (r) => [r.core.profs.map((p) => p.id).sort(), r.core.groups.map((g) => g.id).sort()], was = see(await day(w, 0, copy()));
    for (const [n, f] of [(s) => s.replace(' ', '\u200b '), (s) => s.replace(/^(..)/, '$1\u00ad'), (s) => '\ufeff' + s, (s) => s.replace('a', '\u0430'), (s) => s.replace(/[a-z]/, (c) => String.fromCodePoint(c.codePointAt(0) + 0xfee0))].entries()) {
      let k = 0; const r = await day(w, n + 1, copy(), rows((x) => { if (k++ > 2) return; C(x).Title = f(C(x).Title); S(x).StringOfInstructors = f(S(x).StringOfInstructors); })); assert.deepEqual(see(r), was, String(n)); } return 'one person and one course each';
  },
  'the change list while a change is not believed yet': async (w) => {
    const moved = rows((x) => { for (const m of S(x).STR_MeetingInfoList.List) { m.StartTime = later(m.StartTime); m.EndTime = later(m.EndTime); } }), c = A.find((x) => x.meets.length), at = (d) => new Date(Date.now() + d * DAY - 36e5).toISOString(), log = [{ crn: c.crn, title: c.title, what: 'Meeting Start Time', now: later(c.meets[0].start), at: at(1) }], news = (r) => r.changes.filter((e) => e.crn === c.crn && e.field === 'meets');
    await day(w, 0, copy()); const was = news(await day(w, 1, copy(), { ...moved, log })); assert.equal(was.length, 1, 'the log is read'); assert.equal(was[0].now, undefined);
    for (const t of [4, 8, 9]) await day(w, t, copy(), { ...moved, log }); const l = news(await day(w, 10, copy(), { ...moved, log })); assert.equal(l.length, 1); assert.ok(l[0].was && l[0].now && l[0].was !== l[0].now); assert.equal(l[0].at, log[0].at); return 'no old value is called new, and later both are given';
  },
  'a class gets a new number, and later the whole term': async (w) => {
    const c = A.find((x) => x.meets.length && A.filter((y) => y.title === x.title).length === 1), d = copy(), log = [{ crn: c.crn, act: 3 }, { crn: '31000', act: 2 }].map((e) => ({ ...e, title: c.title, at: new Date(Date.now() + DAY - 36e5).toISOString() })); await day(w, 0, copy());
    for (const x of [...d[T].courses, ...d[T].exams]) if (x.crn === c.crn) x.crn = '31000'; const a = await day(w, 1, d, { log }); assert.deepEqual(off(a, '31000').was, [c.crn]); assert.deepEqual(a.changes.filter((e) => e.title === c.title).map((e) => [e.field, e.was, e.now]), [['crn', c.crn, '31000']]);
    const all = structuredClone(d); for (const x of [...all[T].courses, ...all[T].exams]) x.crn = String(+x.crn + 50000); let r; for (const t of [2, 4, 8, 12]) r = await day(w, t, all);
    assert.equal(count(r, () => true), A.length); const lost = A.filter((x) => !r.core.offerings.some((o) => o.t === T && o.was?.includes(x.crn) && o.title === off(a, x.crn === c.crn ? '31000' : x.crn).title)); assert.ok(lost.length <= 4, String(lost.length)); assert.deepEqual(off(r, '81000').was, [c.crn, '31000']);
    const news = r.changes.filter((e) => e.t === T && ['added', 'removed'].includes(e.kind)); assert.ok(news.length <= 8, JSON.stringify(news.slice(0, 3))); return 'schedules follow, and no class is called new or gone';
  },
  'the Honors limit is settled after add/drop': async (w) => {
    await day(w, 0, copy()); const two = A.filter((c) => c.honors === 2).slice(0, 12).map((c) => c.crn), r = await day(w, 1, copy(), rows((x) => { if (two.includes(String(C(x).CRN))) C(x).HonorsIndicator = true; })); assert.deepEqual(two.map((n) => off(r, n).hl), two.map(() => 1)); assert.equal(r.outcome.cause, null, r.outcome.detail); return 'as on Yale\'s own page';
  },
  'a unit more for a fifth of the classes, read every few hours for two days': async (w) => {
    await day(w, 0, copy()); const d = copy(), hit = d[T].courses.filter((c, i) => i % 5 === 0 && c.uLo > 0); for (const c of hit) { c.uLo++; if (c.uHi) c.uHi++; } const was = new Map(A.map((c) => [c.crn, c])), bad = new Set();
    for (let h = 2; h <= 60; h += h < 24 ? 11 : 4) { await day(w, h / 24, d); for (const c of (await w.json(`data/raw/${T}.json`)).courses) { const o = was.get(c.crn); if (c.uLo !== o.uLo || c.uHi !== o.uHi) bad.add(c.crn); } }
    assert.equal(bad.size, 0, `${bad.size} of ${hit.length} got wrong units`); return 'both ends of the units wait together';
  },
  'all exams are taken down for good': async (w) => {
    await day(w, 0, copy()); const d = copy(); d[T].exams = []; let r; for (let t = 1; t <= 13; t += 0.5) { r = await day(w, t, d); if (t === 3) assert.ok((await w.json(`data/raw/${T}.json`)).exams.some((e) => e.start > '2000')); }
    assert.equal((await w.json(`data/raw/${T}.json`)).exams.filter((e) => e.start > '2000').length, 0); return 'the old dates stay for a week, then they go';
  },
  'four classes move to one new time in add/drop': async (w) => {
    await day(w, 0, copy()); const d = copy(), l = d[T].courses.filter((c) => c.meets.length === 1 && c.meets[0].start < '12').slice(0, 4); for (const c of l) c.meets[0] = { ...c.meets[0], day: 'Friday', start: '13:10', end: '15:00' };
    const r = await day(w, 1, d); assert.equal(l.filter((c) => { const s = (off(r, c.crn).m ?? []); return JSON.stringify(s).includes('790'); }).length, 4); return 'shown the same day';
  },
  'a new term in which courses really have the descriptions of others': async (w) => {
    const text = (c) => ({ ...c, desc: `The course called ${c.title} treats the law on its subject in depth, with cases, readings and a discussion in every week of the semester.` }), base = () => { const d = copy(); for (const t in d) d[t].courses = d[t].courses.map(text); return d; }; await w.end();
    const go = async (k, at, more = (c) => c) => { const d = posted(base(), 64, (c) => more(text(c))), l = d['202703'].courses.slice(0, k), v = l.map((c) => c.desc), seen = [], z = await world(); l.forEach((c, i) => { c.desc = v[(i + 1) % k]; }); await day(z, 0, base()); for (const t of at) { await day(z, 90 + t, d); const l = (await z.json('data/raw/202703.json').catch(() => ({ courses: [] }))).courses; assert.equal(l.length, 64, 'no class is missing'); seen.push(l.filter((c) => !c.differs).length); } await z.end(); return seen; };
    assert.deepEqual(await go(4, [0, 1.2]), [64, 64], 'the numbers say that the names are right: no class is missing'); assert.deepEqual(await go(40, [0, 9]), [64, 64]);
    const held = await go(40, [0, 2, 9, 20, 27, 29, 31], (c) => ({ ...c, num: String(90000 + +c.crn % 9000) })); assert.ok(held[3] < 40 && held.at(-1) === 64, held.join()); return 'only the descriptions wait, or the names when the numbers are new as well';
  },
  'a new term is posted with every class an hour or a day off': async (w) => {
    await w.end(); const DAYS = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'], spot = (l) => JSON.stringify(l.map((m) => m.day + m.start.slice(0, 5)).sort()), truth = new Map(posted({}, 64)['202703'].courses.map((c) => [c.crn, spot(c.meets)]));
    for (const [n, f] of [['an hour', (m) => ({ ...m, start: later(m.start, 60).slice(0, 5), end: later(m.end, 60).slice(0, 5) })], ['a day', (m) => ({ ...m, day: DAYS[(DAYS.indexOf(m.day) + 1) % 7] })]]) { const z = await world(), wrong = async () => (await z.json('data/raw/202703.json').catch(() => ({ courses: [] }))).courses.filter((c) => !c.odd?.includes('time') && spot(c.meets) !== truth.get(c.crn)).length;
      await day(z, 0, copy()); for (const t of [90, 92, 99]) { const r = await day(z, t, posted(copy(), 64, (c) => ({ ...c, meets: c.meets.map(f) }))); assert.equal(await wrong(), 0, n); assert.match(r.outcome.detail, /meeting times|the time of 64/); } const r = await day(z, 100, posted(copy(), 64)); assert.equal(await wrong(), 0, n); assert.ok(!r.outcome.cause && (await z.json('data/raw/202703.json')).courses.every((c) => !c.odd?.includes('time')), n); await z.end(); }
    return 'told by the timetable of earlier terms, and right at once when Yale corrects it';
  },
  'every class number slips by one place': async (w) => {
    await w.end(); const title = (c) => c.title.replace(/\s+/g, ' ').trim(), slip = (d, t) => { const l = d[t].courses, n = l.map((c) => c.crn); l.forEach((c, i) => { c.crn = n[i + 1] ?? String(+n.at(-1) + 1); }); d[t].exams = []; return d; };
    const wrong = async (z, t, d) => { const was = new Map(d[t].courses.map((c) => [c.crn, title(c)])), l = (await z.json(`data/raw/${t}.json`)).courses; return l.filter((c) => was.get(c.crn) !== title(c)).length + Math.abs(l.length - was.size); };
    let z = await world(); await day(z, 0, copy()); for (const t of [1, 2.2, 6]) { const r = await day(z, t, slip(copy(), T)); assert.equal(await wrong(z, T, copy()), 0); assert.match(r.outcome.detail, /under the numbers of other classes/); } assert.equal((await day(z, 7.5, copy())).outcome.cause, null); await z.end();
    // The term grows while its numbers are wrong: a class that is new then waits. And a term that was posted with wrong numbers is put right.
    z = await world(); await day(z, 0, copy()); await day(z, 90, posted(copy(), 50)); await day(z, 91, slip(posted(copy(), 64), '202703')); assert.equal(await wrong(z, '202703', posted(copy(), 50)), 0); assert.ok((await z.json('data/raw/202703.json')).left > 0, 'the site says that classes are missing'); await day(z, 92, posted(copy(), 64)); assert.equal(await wrong(z, '202703', posted(copy(), 64)), 0); await z.end();
    z = await world(); await day(z, 0, copy()); await day(z, 90, slip(posted(copy(), 64), '202703')); for (const t of [92, 95, 99.5, 101]) await day(z, t, posted(copy(), 64)); assert.equal(await wrong(z, '202703', posted(copy(), 64)), 0, 'put right'); await z.end(); return 'the numbers we know stay for a week, then those of the catalog count';
  },
  'a third of the classes have a new wording of a requirement, and exams are a choice in other words': async (w) => {
    await day(w, 0, copy()); const d = copy(), l = d[T].courses.filter((c) => c.reqs.some((x) => /Experiential/.test(x))), some = l.filter((_, i) => i % 3 === 0), ex = d[T].courses.filter((c) => c.evalType === 'Exam Required').slice(0, 2); for (const c of some) c.reqs = c.reqs.map((x) => (/Experiential/.test(x) ? 'Counts toward Experiential Unit Requirement (Up to 3 Units)' : x)); ex.forEach((c, i) => { c.evalType = ['Exam or Paper', 'Paper or Exam'][i]; });
    let r; for (const t of [1, 20, 45]) { r = await day(w, t, d); assert.ok(some.length && some.every((c) => { const o = off(r, c.crn); return o.req.includes('exp') || o.unk?.includes('exp'); }), 'never a no'); assert.match(r.outcome.detail ?? '', /Up to 3 Units/); } assert.ok(ex.every((c) => (off(r, c.crn).evc ? true : off(r, c.crn).ev === 'Exam with Paper Option'))); return 'said to be unknown, and asked about for as long as it lasts';
  },
  'first-year sections are named in other words': async (w) => {
    const first = (name) => { const d = posted(copy(), 64); d['202703'].courses.push(...['Contracts I', 'Procedure I', 'Constitutional Law I', 'Torts and Regulation I'].flatMap((t, i) => [1, 2, 3].map((k) => ({ ...A[0], title: name(t, k), num: '1000' + i, crn: String(91000 + i * 10 + k), instructors: 'Prof ' + 'ABC'[k - 1] + 'bcd', meets: [], reqs: ['First Term'], uLo: i ? 4 : 5, uHi: 0, sec: '0' + k })))); d['202703'].courses = d['202703'].courses.filter((c) => c.crn > '91000' || !c.reqs.includes('First Term')); return d; };
    for (const [name, told] of [[(t, k) => `${t}, Section ${k}`, false], [(t, k) => `${t} with Professor ${'ABC'[k - 1]}`, true]]) { const z = await world(); await day(z, 0, copy()); await day(z, 90, first(name)); const r = await day(z, 250, first(name)); assert.equal(/do not make up the \d+ units of a first term/.test(r.outcome.detail ?? ''), told, r.outcome.detail); await z.end(); }
    const { groupId } = await import('../../scripts/titles.mjs');
    for (const x of ['Contracts I: Group 2', 'Contracts I, Section 2', 'Contracts I (Group 2)', 'Contracts I - Section B', 'Contracts I: Section 2']) assert.equal(groupId(x), 'contracts-i', x); assert.equal(groupId('Managing Groups and Teams'), 'managing-groups-and-teams'); return 'one course';
  },
  'a new term with a true new timetable, and a cancelled class while numbers are slipped': async (w) => {
    let n = 0; const d = posted(copy(), 64, (c) => (c.meets.length && n++ % 3 === 0 ? { ...c, meets: c.meets.map((m) => ({ ...m, start: m.start.slice(0, 3) + '25' })) } : c)), odd = async () => (await w.json('data/raw/202703.json')).courses; await day(w, 0, copy());
    await day(w, 90, d); const l = await odd(); assert.equal(l.length, 64, 'the whole term is there'); for (const c of l) assert.ok(c.odd?.includes('time') || c.meets.length === d['202703'].courses.find((x) => x.crn === c.crn).meets.length); await day(w, 92, d); await day(w, 105, d); assert.ok((await odd()).every((c) => !c.odd?.includes('time')), 'believed after two weeks');
    const z = await world(), slip = () => { const e = copy(), q = e[T].courses, k = q.map((c) => c.crn); q.forEach((c, i) => { c.crn = k[i + 1] ?? String(+k.at(-1) + 1); }); e[T].exams = []; return e; }, off_ = A.findIndex((c) => c.status === 2); await day(z, 0, copy()); const e = slip(); e[T].courses[off_].status = 1; await day(z, 1, e); assert.equal((await z.json(`data/raw/${T}.json`)).courses.find((c) => c.crn === A[off_].crn).status, 1); await z.end(); return 'nothing true is hidden';
  },
  'a class becomes another course, and its description is empty at first': async (w) => {
    const text = (c) => ({ ...c, desc: `The course called ${c.title} treats the law on its subject in depth, with cases, readings and a discussion in every week of the semester.` }), base = () => { const d = copy(); for (const t in d) d[t].courses = d[t].courses.map(text); return d; };
    await day(w, 0, base()); const old = new Set(['202601', '202603'].flatMap((t) => copy()[t].courses.map((c) => c.title))), c = A.find((x) => x.status === 2 && x.instructors && old.has(x.title) && A.filter((y) => y.title === x.title).length === 1), d = base(); Object.assign(d[T].courses.find((x) => x.crn === c.crn), { title: 'Jurisprudence of the Polar Oceans', num: '29911', desc: '' });
    for (const t of [1, 3]) { const r = await day(w, t, d), id = off(r, c.crn).g; assert.match(id, /polar-oceans/); assert.ok(r.core.offerings.every((o) => o.g !== id || o.crn === c.crn), 'it takes no history'); } return 'the history stays with the old course';
  },
  'all exams have a wrong last day for ten days': async (w) => {
    await day(w, 0, copy()); const d = copy(), l = d[T].exams.filter((e) => e.start > '2000'), last = l.map((e) => e.end).sort().at(-1); for (const e of l) e.end = last; for (const t of [1, 5, 10]) await day(w, t, d); for (const t of [11, 14, 18.5, 20]) await day(w, t, copy());
    const got = new Map((await w.json(`data/raw/${T}.json`)).exams.map((e) => [e.crn, e.end])); assert.equal(copy()[T].exams.filter((e) => e.start > '2000' && got.get(e.crn) !== e.end).length, 0); return 'right again after a week';
  },
  'a new term of which a part cannot be read is there on its first day': async (w) => {
    await w.end(); const third = (f, k = 3) => ({ rows: (l) => { l.filter((x) => S(x).Term.Code === '202703').forEach((x, i) => { if (i % k === 0) f(x); }); return l; } }), all = (f) => (c) => ({ ...c, ...f(c) }), same = (c) => c;
    for (const [n, make, mode, size] of [['units', same, third((x) => { C(x).LowUnits_New = C(x).HighUnits_New = 'see registrar'; }), 64], ['times', same, third((x) => { for (const m of S(x).STR_MeetingInfoList.List) m.StartTime = 'see registrar'; }, 2), 64], ['names', same, third((x) => { C(x).Title = C(x).ShortTitle = ''; }), 42], ['no units', same, third((x) => { C(x).LowUnits_New = C(x).HighUnits_New = '0.0'; }), 64], ['initials', all((c) => ({ instructors: c.instructors.replace(/\b(\p{L})\p{L}+ (?=\p{L})/gu, '$1. ') })), undefined, 64]]) {
      const z = await world(); await day(z, 0, copy()); const r = await day(z, 90, posted(copy(), 64, make), mode), l = (await z.json('data/raw/202703.json').catch(() => ({ courses: [] }))).courses; assert.ok(l.length >= size, `${n}: ${l.length}, ${r.outcome.detail}`); assert.ok(r.outcome.cause, n); if (n === 'no units') assert.ok(l.every((c) => c.uLo !== 0)); if (n === 'times') { const had = l.filter((c) => c.meets.length); assert.ok(had.length > 12, `${had.length} of the others have their times`); } await z.end();
    } return 'what cannot be read is not stated, and a person is told';
  },
  'some classes get the number of another class, which is listed as well': async (w) => {
    const f = (l) => { const t = l.filter((x) => S(x).Term.Code === T); if (t.length > 40) for (const i of [3, 9, 15, 21, 27, 33]) C(t[i]).CRN = C(t[i + 1]).CRN; return l; };
    await day(w, 0, copy()); const r = await day(w, 3, copy(), { rows: f }), gone = async () => { const l = (await w.json(`data/raw/${T}.json`)).courses; return copy()[T].courses.filter((c) => !l.some((x) => x.crn === c.crn && x.title.replace(/\s+/g, ' ').trim() === c.title.replace(/\s+/g, ' ').trim())).map((c) => c.crn); }; assert.deepEqual(await gone(), []); assert.match(r.outcome.detail, /the number of another class/);
    await day(w, 4, copy()); assert.deepEqual(await gone(), []); return 'none of them is lost, and a person is told';
  },
  'four classes get back the units that the same courses had a year ago': async (w) => {
    const d = copy(), old = d['202601'].courses, l = d[T].courses.slice(0, 4); l.forEach((c, i) => { Object.assign(old[i], { title: c.title, uLo: 2, uHi: 4 }); for (const t in d) for (const o of d[t].courses) if (o.title.trim() === c.title.trim()) Object.assign(o, { uLo: 2, uHi: t === T ? 0 : 4 }); }); await day(w, 0, d); for (const c of l) c.uHi = 4; await day(w, 1, d);
    const now_ = (await w.json(`data/raw/${T}.json`)).courses; assert.deepEqual(l.map((c) => now_.find((x) => x.crn === c.crn).uHi), [4, 4, 4, 4]); return 'believed at once';
  },
  'five classes get a second day of their own, and one and the same false Friday with it': async (w) => {
    const d = copy(), l = d[T].courses.filter((c) => c.meets.length === 1).slice(0, 5), bogus = { day: 'Friday', start: '08:00', end: '20:00' }; await day(w, 0, d); const old = l.map((c) => c.meets[0]);
    l.forEach((c, i) => { c.meets = [old[i], { ...old[i], day: old[i].day === 'Thursday' ? 'Tuesday' : 'Thursday' }, bogus]; }); const r = await day(w, 1, d);
    const now_ = (await w.json(`data/raw/${T}.json`)).courses; assert.ok(l.length === 5 && !now_.some((c) => c.meets.some((m) => m.start.startsWith('08:00') && m.end.startsWith('20:00')))); assert.ok(l.every((c) => now_.find((x) => x.crn === c.crn).differs?.includes('time'))); assert.equal(r.outcome.cause, 'field'); return 'held back, marked and told';
  },
  'a term that never gets exam dates': async (w) => {
    const d = copy(); d[T].exams = d[T].exams.slice(0, 2); await writeFile(w.at(`data/raw/${T}.json`), JSON.stringify(d[T])); const needs = A.find((c) => /exam/i.test(c.evalType) && !d[T].exams.some((e) => e.crn === c.crn)).crn;
    for (const t of [0, 40]) { const r = await day(w, t, d); assert.equal(r.outcome.cause, null, r.outcome.detail); assert.equal(off(r, needs).exn, undefined); }
    for (const t of [95, 118]) { const r = await day(w, t, d); assert.equal(r.outcome.cause, 'exams'); assert.match(r.outcome.detail, /without a date/); assert.equal(off(r, needs).exn, 1); } return 'reported from a month before the exams, and the page says so';
  },
  'the exams of the running term cannot be read for weeks': async (w) => {
    await day(w, 0, copy()); await day(w, 30, copy()); const r = await day(w, 45, copy(), { exams: false }); assert.equal(r.outcome.cause, 'exams'); assert.equal(off(r, copy()[T].exams.find((e) => e.start > '2000').crn).exo, undefined); // the page of the coming term has its own line
    const d = copy(); d['202703'] = { term: '202703', label: 'Fall 2027', exams: [], courses: copy()['202603'].courses.map((c) => ({ ...c, crn: String(+c.crn + 40000) })) }; const gone = copy(); gone['202703'] = d['202703']; delete gone[T]; let q; for (const t of [88, 89, 97, 98]) q = await day(w, t, t < 90 ? d : gone);
    assert.equal(q.core.next, '202703'); assert.ok(q.outcome.cause, JSON.stringify(q.outcome)); assert.match(JSON.stringify(q.outcome), /Spring 2027/); assert.ok(q.core.offerings.some((o) => o.t === T && o.exo), 'dated'); return 'reported, and the dates carry their age';
  },
  'a title loses its last letters, and a description its end': async (w) => {
    const [x, y] = [A.find((c) => / \w{8,}$/.test(c.title)), A.filter((c) => c.desc.length > 50).at(-1)], d = copy(), set = (n, v) => Object.assign(d[T].courses.find((c) => c.crn === n), v); await day(w, 0, copy()); set(y.crn, { desc: y.desc.replace(/<[^>]*>/g, '').slice(0, 42).replace(/\W+\w*$/, '') }); set(x.crn, { title: x.title.slice(0, -4) });
    const r = await day(w, 1, d); assert.equal(off(r, x.crn).title, x.title); assert.deepEqual(off(r, x.crn).dif, ['name']); assert.deepEqual(off(r, y.crn).dif, ['description']); assert.equal(r.outcome.cause, 'field'); await day(w, 5, d);
    const z = await day(w, 9, d); assert.equal(z.outcome.cause, null, z.outcome.detail); assert.equal(off(z, x.crn).title, d[T].courses.find((c) => c.crn === x.crn).title); assert.equal(off(z, y.crn).dif, undefined); return 'marked for a week, and then believed';
  },
  'a few classes trade their times, requirements or units, and a default type fills the blanks': async (w) => {
    const some = A.filter((c) => c.reqs.length || c.uHi > 0).slice(0, 9).map((c) => +c.crn), turn = (get, set) => ({ rows: (l) => { const mine = l.filter((x) => now(x) && some.includes(+C(x).CRN)), v = mine.map((x) => structuredClone(get(x))); mine.forEach((x, i) => set(x, v[(i + 1) % v.length])); return l; } }), see = async () => JSON.stringify((await w.json(`data/raw/${T}.json`)).courses.map(({ crn, meets, reqs, uLo, uHi, evalType }) => [crn, meets, reqs, uLo, uHi, evalType]));
    await day(w, 0, copy()); const was = await see(); let n = 1;
    for (const f of [turn((x) => S(x).STR_MeetingInfoList, (x, v) => { S(x).STR_MeetingInfoList = v; }), turn((x) => S(x).RequirementsList, (x, v) => { S(x).RequirementsList = v; }), turn((x) => [C(x).LowUnits_New, C(x).HighUnits_New], (x, v) => { [C(x).LowUnits_New, C(x).HighUnits_New] = v; }), rows((x) => { if (+C(x).CRN % 5) S(x).ExamType = { Id: 1, Label: 'Paper Required' }; })]) {
      const r = await day(w, n++, copy(), { ...f }); assert.equal(r.outcome.cause, 'field', String(n)); assert.equal(await see(), was, String(n)); } return 'none is believed at first';
  },
  'the times of all classes are shuffled': async (w) => {
    const d = copy(), l = d[T].courses.filter((c) => c.meets.length), m = l.map((c) => c.meets); let s = 7; for (let i = m.length - 1; i; i--) { s = (s * 48271) % 2147483647; const j = s % (i + 1); [m[i], m[j]] = [m[j], m[i]]; } l.forEach((c, i) => { c.meets = m[i]; }); await day(w, 0, copy());
    for (const t of [1, 2.5, 5]) { const r = await day(w, t, d); assert.equal(r.outcome.cause, 'field'); for (const c of A.slice(0, 40)) assert.deepEqual(off(r, c.crn).m.length, c.meets.length); } return 'not believed for a week';
  },
  'a class is deferred, and one has a status nobody knows': async (w) => {
    await day(w, 0, copy()); const f = { lists: { ScreenDataSetDropdown_Registrar_GetCourseStatus: { 1: 'Recently Canceled', 2: 'Published', 3: 'Inactive', 4: 'New', 5: 'Deferred', 6: 'Floating' } }, ...rows((x) => { if (String(C(x).CRN) === A[0].crn) C(x).CourseStatusId = 5; if (String(C(x).CRN) === A[1].crn) C(x).CourseStatusId = 6; }) };
    const r = await day(w, 1, copy(), f); assert.equal(off(r, A[0].crn), undefined); assert.deepEqual(off(r, A[1].crn).dif, ['status']); assert.equal(r.outcome.cause, 'meaning'); return 'the first is off the list, the second is marked';
  },
};
/** Returns [[name, null or the error, what happened]]. */
export async function play(filter) {
  const names = Object.keys(EVENTS).filter((n) => !filter || n.includes(filter)), out = []; let i = 0;
  await Promise.all(Array.from({ length: 4 }, async () => { while (i < names.length) { const n = names[i++], w = await world(); try { out.push([n, null, await EVENTS[n](w)]); } catch (e) { out.push([n, e.message.slice(0, 600)]); } finally { await w.end(); } } }));
  return out.sort((a, b) => names.indexOf(a[0]) - names.indexOf(b[0]));
}
if (process.argv[1]?.endsWith('events.mjs')) { const got = await play(process.argv[2]); for (const [n, e, s] of got) console.log(n.padEnd(50), e ? 'FAIL  ' + e : 'ok    ' + s); process.exit(got.some(([, e]) => e) ? 1 : 0); }
