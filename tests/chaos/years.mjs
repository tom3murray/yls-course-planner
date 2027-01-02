// Ten years of semesters, each posted in two steps, read by the real reader with its clock moved. Every year something changes at Yale and stays so,
// in every term at once ("everywhere") or only in terms posted from then on ("new").  node tests/chaos/years.mjs [everywhere|new]
// Then the short histories of events.mjs, and each fault of faults.mjs on a part of the classes.
import { world, copy } from './world.mjs';
import { play } from './events.mjs'; import { faults } from './faults.mjs';
const S = (x) => x.STR_CourseInfoForCourseDetailForStudentWB, C = (x) => S(x).Course, clock = Date.now(), only = process.argv[2];
const relabel = (re, to) => (x) => { S(x).RequirementsList.List = S(x).RequirementsList.List.map((r) => (re.test(r) ? to : r)); };
const CHANGES = {
  2028: (x) => { C(x).CourseStatusId += 10; },
  2029: relabel(/Experiential/, 'Practice Credit'),
  2030: (x) => { for (const m of S(x).STR_MeetingInfoList.List) for (const k of ['StartTime', 'EndTime']) { const h = +m[k].slice(0, 2); m[k] = `${(h + 11) % 12 + 1}:${m[k].slice(3, 5)} ${h < 12 ? 'AM' : 'PM'}`; } },
  2031: (x) => { C(x).CourseTitle = C(x).Title; delete C(x).Title; },
  2032: (x) => { S(x).StringOfInstructors = S(x).StringOfInstructors.split(/, and | and |, /).filter(Boolean).map((n) => n.replace(/^(.*) (\S+)$/, '$2, $1')).join('; '); },
  2033: relabel(/^Practice Credit$/, 'Applied Learning'),
  2034: (x) => { C(x).LowUnits_New = `${+C(x).LowUnits_New} units`; },
  2035: (x) => { if (S(x).EnrollmentType.Label === 'Limited Enrollment') S(x).EnrollmentType = { Id: 23, Label: 'Capped Enrollment' }; if (S(x).ExamType.Label === 'Paper Required') S(x).ExamType = { Id: 21, Label: 'Written Work Required' }; },
};
const STATUS = { 4: 'New', 2: 'Published', 3: 'Inactive', 1: 'Recently Canceled', 14: 'New', 12: 'Published', 13: 'Inactive', 11: 'Recently Canceled' };
async function live(how) {
  const w = await world(), all = copy(), bad = []; let n = 40000, reads = 0;
  try {
    for (let y = 2027; y <= 2036; y++) for (const s of ['03', '01']) {
      const yr = s === '01' ? y + 1 : y, code = yr + s, source = copy()[s === '01' ? '202701' : '202603'], opens = s === '01' ? Date.UTC(yr - 1, 10, 10) : Date.UTC(yr, 5, 10);
      const term = { term: code, label: `${s === '01' ? 'Spring' : 'Fall'} ${yr}`, courses: source.courses.map((c) => ({ ...c, crn: String(n++) })), exams: [] };
      for (const share of [0.3, 1]) {
        const now = { ...all, [code]: { ...term, courses: term.courses.slice(0, Math.round(term.courses.length * share)) } }, shown = Object.fromEntries(Object.keys(now).sort().slice(-6).map((k) => [k, now[k]]));
        const rows = (l) => { for (const x of l) for (const [k, f] of Object.entries(CHANGES)) if (+k <= y && (how === 'everywhere' || S(x).Term.Code.slice(0, 4) > k)) f(x); return l; };
        const r = await w.read(shown, { rows, lists: { ScreenDataSetDropdown_Registrar_GetCourseStatus: STATUS }, shift: opens - clock + (share === 1 ? 20 * 864e5 : 0) }); reads++;
        if (r.crash) { bad.push(`${code}: ${r.crash} ${r.out.slice(0, 300)}`); return { bad, reads }; }
        if (share < 1) continue;
        if (r.core.next !== code) bad.push(`${code}: the next semester is ${r.core.next}`);
        for (const c of term.courses) {
          const o = r.core.offerings.find((x) => x.t === code && x.crn === c.crn), at = `${code} ${c.crn} ${c.title}:`; if (!o) { bad.push(at + ' missing'); continue; }
          if (o.req.includes('exp') !== c.reqs.some((q) => /Experiential/.test(q))) bad.push(at + ' experiential'); if (o.u !== c.uLo) bad.push(at + ' units ' + o.u);
          if (o.title !== c.title.replace(/\s+/g, ' ').trim()) bad.push(at + ' title ' + o.title); if (o.prof.join() !== c.instructors.split(/, and | and |, /).filter(Boolean).join()) bad.push(at + ' professors ' + o.prof); if ((o.en === 'limited') !== (c.enroll === 'Limited Enrollment')) bad.push(at + ' enrollment ' + o.en); if (o.ev !== c.evalType.trim()) bad.push(at + ' exam or paper ' + o.ev); if (!c.meets.length !== !o.m.length) bad.push(at + ' times');
        }
      }
      all[code] = term;
    }
  } finally { await w.end(); }
  return { bad, reads };
}
const t0 = Date.now(), ways = ['everywhere', 'new'].filter((x) => !only || x === only), [got, events] = await Promise.all([Promise.all(ways.map(live)), only ? [] : play().then(async (l) => [...l, ...await faults()])]); let failed = 0;
got.forEach(({ bad, reads }, i) => { console.log(`${ways[i].padEnd(12)}${bad.length ? `FAIL  ${bad.length} wrong facts, for example\n  ${bad.slice(0, 8).join('\n  ')}` : `ok    20 semesters, ${reads} reads, every fact right`}`); if (bad.length) failed++; });
for (const [n, e, what] of events) { console.log(`${n.padEnd(50)}${e ? 'FAIL  ' + e : 'ok    ' + what}`); if (e) failed++; }
const all = ways.length + events.length; console.log(`years: ${all - failed} of ${all} passed in ${((Date.now() - t0) / 1000).toFixed(1)}s`); process.exit(failed ? 1 : 0);
