// One kind of fault at a time, on a part of the classes or on all of them, on the day after a good read. The stored facts must not change, whatever each wrong
// value looks like.  node tests/chaos/faults.mjs [filter]   CHAOS_CATALOG=file: another catalog, for example one of the real size
import { world, copy, T } from './world.mjs';
const S = (x) => x.STR_CourseInfoForCourseDetailForStudentWB, C = (x) => S(x).Course, M = (x) => S(x).STR_MeetingInfoList.List, TERMS = ['202603', T], clean = (v) => JSON.stringify(v ?? null).replace(/\s+/g, ' ');
const each = (f) => (l) => { l.forEach(f); return l; }, turn = (get, set) => (l) => { const v = l.map((x) => structuredClone(get(x))); l.forEach((x, i) => set(x, v[(i + 1) % v.length])); return l; };
const hour = (t, d) => String((+t.slice(0, 2) + d + 24) % 24).padStart(2, '0') + t.slice(2), times = (f) => each((x) => M(x).forEach(f)), NEXT = { Monday: 'Tuesday', Tuesday: 'Wednesday', Wednesday: 'Thursday', Thursday: 'Friday', Friday: 'Saturday' };
const FAULTS = {
  'professors turn': turn((x) => S(x).StringOfInstructors, (x, v) => { S(x).StringOfInstructors = v; }), 'names turn': turn((x) => C(x).Title, (x, v) => { C(x).Title = v; }), 'times turn': turn((x) => S(x).STR_MeetingInfoList, (x, v) => { S(x).STR_MeetingInfoList = v; }),
  'descriptions turn': turn((x) => C(x).Description, (x, v) => { C(x).Description = v; }), 'requirements turn': turn((x) => S(x).RequirementsList, (x, v) => { S(x).RequirementsList = v; }), 'units turn': turn((x) => [C(x).LowUnits_New, C(x).HighUnits_New], (x, v) => { [C(x).LowUnits_New, C(x).HighUnits_New] = v; }),
  'an hour early': times((m) => { m.StartTime = hour(m.StartTime, -1); m.EndTime = hour(m.EndTime, -1); }), 'five hours late': times((m) => { m.StartTime = hour(m.StartTime, 5); m.EndTime = hour(m.EndTime, 5); }), 'start and end change places': times((m) => { [m.StartTime, m.EndTime] = [m.EndTime, m.StartTime]; }),
  'one time for all': times((m) => { m.StartTime = '09:00:00'; m.EndTime = '10:00:00'; }), 'the day after': times((m) => { m.Day = NEXT[m.Day] ?? m.Day; }), 'all on Sunday': times((m) => { m.Day = 'Sunday'; }), 'one more meeting': each((x) => { S(x).STR_MeetingInfoList.List = M(x).concat([{ Day: 'Friday', StartTime: '08:00:00', EndTime: '20:00:00' }]); }),
  'only the first meeting': each((x) => { S(x).STR_MeetingInfoList.List = M(x).slice(0, 1); }), 'no meetings': each((x) => { S(x).STR_MeetingInfoList.List = []; }), 'descriptions cut off': each((x) => { C(x).Description = C(x).Description.slice(0, 60); }), 'names cut off': each((x) => { C(x).Title = C(x).Title.slice(0, 20); }),
  'professors cut off': each((x) => { S(x).StringOfInstructors = S(x).StringOfInstructors.slice(0, 6); }), 'no professors': each((x) => { S(x).StringOfInstructors = ''; }), 'one professor for all': each((x) => { S(x).StringOfInstructors = 'Zed Zoe'; }), 'professors: Staff': each((x) => { S(x).StringOfInstructors = 'Staff'; }),
  'names in tags': each((x) => { C(x).Title = `<b>${C(x).Title.replace(/&/g, '&amp;')}</b>`; }), 'names: undefined': each((x) => { C(x).Title = 'undefined'; }), 'an error as description': each((x) => { C(x).Description = 'Error loading text'; }), 'no requirements': each((x) => { S(x).RequirementsList.List = []; }),
  'one requirement for all': each((x) => { S(x).RequirementsList.List = ['Experiential']; }), 'an unknown enrollment type': each((x) => { S(x).EnrollmentType = { Id: 0, Label: 'Unknown' }; }), 'all open': each((x) => { S(x).EnrollmentType = { Id: 1, Label: 'Open Enrollment' }; }), 'all with a paper': each((x) => { S(x).ExamType = { Id: 1, Label: 'Paper Required' }; }),
  'no grade mode': each((x) => { C(x).GradeModeId = 0; }), 'one grade mode': each((x) => { C(x).GradeModeId = 3; }), 'one Honors limit': each((x) => { C(x).HonorsGradeLimitId = '2'; }), 'no units': each((x) => { C(x).LowUnits_New = '0.0'; }), 'units tenfold': each((x) => { C(x).LowUnits_New = String(+C(x).LowUnits_New * 10); }), 'a unit more': each((x) => { C(x).LowUnits_New = String(+C(x).LowUnits_New + 1); }),
  'no upper units': each((x) => { C(x).HighUnits_New = '0.0'; }), 'an unknown state': each((x) => { C(x).CourseStatusId = 7; }), 'listed twice': (l) => l.flatMap((x) => { const y = structuredClone(x); S(y).StringOfInstructors = 'Zed Zoe'; return [x, y]; }), 'the number of the next class': turn((x) => C(x).CRN, (x, v) => { C(x).CRN = v; }),
};
/** The same for the exams of the running term: on 45% and on all that have a date. */
const plus = (d, n) => new Date(Date.parse(d) + n * 864e5).toISOString().slice(0, 10), exam = (f) => (l) => l.forEach(f), swap = (...k) => (l) => { const v = l.map((e) => k.map((x) => e[x])); l.forEach((e, i) => k.forEach((x, j) => { e[x] = v[(i + 1) % v.length][j]; })); };
const EXAMS = {
  'dates turn': swap('start', 'end'), 'whole exams turn': swap('kind', 'desc', 'start', 'end', 'time', 'hours'), 'a day later': exam((e) => { e.start = plus(e.start, 1); if (e.kind !== 'SS') e.end = plus(e.end, 1); }), 'a week later': exam((e) => { e.start = plus(e.start, 7); e.end = plus(e.end, 7); }), 'the year before': exam((e) => { e.start = plus(e.start, -365); e.end = plus(e.end, -365); }),
  'an hour early': exam((e) => { e.time = hour(e.time, -1); }), 'at night': exam((e) => { e.time = hour(e.time, 12); }), 'no hour': exam((e) => { e.time = '00:00:00'; }), 'one hour for all': exam((e) => { e.time = '12:00:00'; }), 'one day for all': exam((e) => { e.start = e.end = '2027-05-05'; }), 'no date': exam((e) => { e.start = e.end = '1900-01-01'; }),
  'no kind': exam((e) => { e.kind = e.desc = ''; }), 'no last day': exam((e) => { e.end = '1900-01-01'; }), 'the end before the start': exam((e) => { e.end = plus(e.start, -3); }), 'no exams': (l, all) => { for (const e of l) all.splice(all.indexOf(e), 1); }, 'under the next class': swap('crn'), 'under other classes': (l, all, free) => l.forEach((e, i) => { if (free[i]) e.crn = free[i]; }),
};
async function hitExams(name, share) {
  const w = await world(); try {
    await w.read(copy(), { shift: 0 }); const d = copy(), all = d[T].exams, has = new Set(all.map((e) => e.crn)), at = Math.ceil(all.length * share / 100), read = async () => (await w.json(`data/raw/${T}.json`)).exams, was = await read(); EXAMS[name](all.filter((e) => e.start > '2000').slice(0, at), all, d[T].courses.map((c) => c.crn).filter((n) => !has.has(n)));
    const r = await w.read(d, { shift: 864e5 }); if (r.crash) return ['it crashed: ' + r.crash]; const got = new Map((await read()).map((e) => [e.crn, e])), bad = [...got.keys()].filter((n) => !was.some((e) => e.crn === n)).map((n) => `${n} has an exam`);
    for (const e of was) { const g = got.get(e.crn); if (!g) bad.push(`${e.crn} has none`); else for (const k of ['kind', 'start', 'end', 'time']) if (g[k] !== e[k]) bad.push(`${e.crn} ${k} ${g[k]}, not ${e[k]}`); }
    return bad.length && !r.outcome.cause ? [...bad, 'and no alert'] : bad;
  } finally { await w.end(); }
}
const SAME = ['title', 'instructors', 'uLo', 'uHi', 'enroll', 'evalType', 'gradeMode', 'honors', 'meets', 'reqs', 'num', 'desc'], top = (c) => (c.uHi > c.uLo ? c.uHi : 0);
/** On about a sixth of the classes, a fault may look like the ordinary changes of a day: this many wrong facts are then no surprise. */
const LET = { 15: 16, 45: 0, 100: 0 };
async function hit(name, share) {
  const w = await world(), day = 864e5; try {
    await w.read(copy(), { shift: 0 }); const r = await w.read(copy(), { shift: day, rows: (l) => { const mine = l.filter((x) => (+C(x).CRN * 7919) % 100 < share), rest = l.filter((x) => !mine.includes(x)); return [...rest, ...TERMS.concat(copy()['202601'] ? '202601' : []).flatMap((t) => { const k = mine.filter((x) => S(x).Term.Code === t); return k.length ? FAULTS[name](k) : []; })]; } });
    if (r.crash) return ['it crashed: ' + r.crash]; const bad = [];
    for (const t of TERMS) { const got = new Map((await w.json(`data/raw/${t}.json`)).courses.map((c) => [c.crn, c])); for (const c of copy()[t].courses) { const g = got.get(c.crn); if (!g) { bad.push(`${c.crn} is gone`); continue; } for (const k of SAME) if (k === 'uHi' ? top(g) !== top(c) : clean(g[k]) !== clean(c[k])) bad.push(`${c.crn} ${k} ${clean(g[k]).slice(0, 60)}, not ${clean(c[k]).slice(0, 60)}`); } }
    return bad.length > LET[share] ? bad : [];
  } finally { await w.end(); }
}
/** Returns [[name, null or the error, what happened]]. */
export async function faults(filter) {
  const all = [...Object.keys(FAULTS), ...Object.keys(EXAMS).map((n) => `exams: ${n}`)].filter((n) => !filter || n.includes(filter)), todo = all.flatMap((n) => (n.startsWith('exams: ') ? [45, 100] : [15, 45, 100]).map((p) => [n, p])), bad = new Map(all.map((n) => [n, []])); let i = 0;
  await Promise.all(Array.from({ length: 4 }, async () => { while (i < todo.length) { const [n, p] = todo[i++], l = await (n.startsWith('exams: ') ? hitExams(n.slice(7), p) : hit(n, p)).catch((e) => [e.message]); if (l.length) bad.get(n).push(`on ${p}%: ${l.length} wrong facts, for example ${l.slice(0, 3).join('; ')}`); } }));
  return all.map((n) => [`fault: ${n}`, bad.get(n).join('. ') || null, 'no stored fact changes']);
}
if (process.argv[1]?.endsWith('faults.mjs')) { const got = await faults(process.argv[2]); for (const [n, e, s] of got) console.log(n.padEnd(50), e ? 'FAIL  ' + e : 'ok    ' + s); process.exit(got.some(([, e]) => e) ? 1 : 0); }
