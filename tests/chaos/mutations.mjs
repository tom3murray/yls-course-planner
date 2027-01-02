// Alters the catalog in the many ways Yale could, and checks what the site would then tell students, class by class.
//   node tests/chaos/mutations.mjs [filter] [--all] [-v]     --all: also every field x every kind of damage. -v: say what differs.
// A day later the catalog also has real news (a new professor, a new time, a new exam time, a new class), so that a reader that stopped is seen too.
// Verdicts: fine; wrong (a false fact is published); lost / extra (a class is missing / should not be there); blank (honestly "not stated");
// stale (the last good copy stays); crash. "silent" means that no issue would be opened.
import { writeFile, readFile } from 'node:fs/promises';
import { world, copy, T, OLD } from './world.mjs';
import { wrap } from './server.mjs';

const args = process.argv.slice(2), ALL = args.includes('--all'), V = args.includes('-v'), filter = args.find((a) => !a.startsWith('-'));
const S = (x) => x.STR_CourseInfoForCourseDetailForStudentWB, C = (x) => S(x).Course, VICTIM = '22197', NEWS = ['22034', '21998', '29999', '22000'];
const fresh = () => {
  const d = copy(), c = (crn) => d[T].courses.find((x) => x.crn === crn);
  c('22034').instructors = 'Newly Named'; c('21998').meets[0].start = '15:10'; d[T].exams.find((e) => e.crn === '22000').time = '13:00:00';
  d[T].courses.push({ ...structuredClone(c('22000')), crn: '29999', num: '21999', title: 'Law of New Things', instructors: 'Ann Lee and Bob Ray', evalType: 'Paper Required' });
  return d;
};
const rowsOf = (f, who) => ({ rows: (l) => l.flatMap((x, i) => (x && S(x)?.Course && (!who || String(C(x).CRN) === who && (S(x).Term?.Code ?? T) === T) ? f(x, i) ?? x : x)) });
const all = (f, more = {}) => ({ mode: rowsOf(f), ...more }), one = (f, more = {}) => ({ mode: rowsOf(f, VICTIM), one: true, ...more });
const set = (f, more) => ({ data: f, ...more }); // f changes the catalog itself; the truth is given by `truth`, or is what it was before
const course = (d, crn, t = T) => d[t].courses.find((c) => c.crn === crn), exam = (d, i = 0) => d[T].exams[i];
const clock12 = (h) => `${(+h.slice(0, 2) + 11) % 12 + 1}:${h.slice(3, 5)} ${+h.slice(0, 2) < 12 ? 'AM' : 'PM'}`;
const meets = (f) => (x) => { S(x).STR_MeetingInfoList.List = S(x).STR_MeetingInfoList.List.flatMap((m) => f(m)); };
const names = (f) => (x) => { S(x).StringOfInstructors = f(S(x).StringOfInstructors.split(/, and | and |, /)); };
const flip = (n) => n.replace(/^(.*) (\S+)$/, '$2, $1');
const exams = (f) => ({ mode: { tap: (name, j) => { if (!/GetExamById|ExamsByCourseId/.test(name)) return; for (const r of j.data.List.List) f(r.Exam, r); } } });
const file = (name, text, more) => ({ before: async (w) => writeFile(w.at('data/' + name), typeof text === 'function' ? text(await readFile(w.at('data/' + name), 'utf8').catch(() => '')) : text), ...more });
const rename = (from, to, at = C) => all((x) => { at(x)[to] = at(x)[from]; delete at(x)[from]; });
const nested = (key, v) => all((x) => { S(x)[key] = typeof v === 'function' ? v(x) : v; });
const loose = (m) => { const r = m.mode.rows; return { ...m, mode: { ...m.mode, rows: (l) => r(l).map((x) => { const s = S(x); if (s) { s.MeetingTypeX = 1; delete s.ExamType.Id; } C(x).CourseNo = C(x).CourseNumber; C(x).CourseTitle = C(x).Title; delete C(x).Title; return x; }) } }; }; // also renames Title, so that the reader by shape must cope

const M = {
  'nothing but news': { mode: {} },
  // ---- instructors
  'names: Last, First': all(names((l) => l.map(flip).join('; '))),
  'names: Last, First with and': all(names((l) => l.map(flip).join(' and '))),
  'names: joined by semicolons': all(names((l) => l.join('; '))),
  'names: joined by slashes': all(names((l) => l.join(' / '))),
  'names: joined by line breaks': all(names((l) => l.join('\n'))),
  'names: joined by <br>': all(names((l) => l.join('<br>'))),
  'names: joined by &': all(names((l) => l.join(' & '))),
  'names: with Prof.': all(names((l) => l.map((n) => 'Prof. ' + n).join(', '))),
  'names: with (Yale)': all(names((l) => l.map((n) => n + ' (Yale)').join(', '))),
  'names: with degrees': all(names((l) => l.map((n) => n + ', J.D.').join(', '))),
  'names: with email': all(names((l) => l.map((n) => `${n} <${n.split(' ')[0].toLowerCase()}@yale.edu>`).join(', '))),
  'names: in capitals': all(names((l) => l.join(', ').toUpperCase())),
  'names: only surnames': all(names((l) => l.map((n) => n.split(' ').at(-1)).join(', '))),
  'names: a list of records': all((x) => { S(x).StringOfInstructors = S(x).StringOfInstructors.split(/, and | and |, /).map((n) => ({ Name: n })); }),
  'names: one is Staff': one((x) => { S(x).StringOfInstructors = 'Staff'; }, { truth: (d) => { course(d, VICTIM).instructors = ''; } }),
  'names: one is TBA': one((x) => { S(x).StringOfInstructors = 'TBA'; }, { truth: (d) => { course(d, VICTIM).instructors = ''; } }),
  'names: one is To Be Announced': one((x) => { S(x).StringOfInstructors = 'To Be Announced'; }, { truth: (d) => { course(d, VICTIM).instructors = ''; } }),
  'names: one with a degree': one((x) => { S(x).StringOfInstructors += ', Ph.D.'; }),
  'names: one with a semicolon': one((x) => { S(x).StringOfInstructors = 'Amy Kapczynski; Jack Balkin'; }, { truth: (d) => { course(d, VICTIM).instructors = 'Amy Kapczynski and Jack Balkin'; } }),
  // ---- times and days
  'times: 1:30 PM': all(meets((m) => ({ ...m, StartTime: clock12(m.StartTime), EndTime: clock12(m.EndTime) }))),
  'times: 1:30pm': all(meets((m) => ({ ...m, StartTime: clock12(m.StartTime).replace(' ', '').toLowerCase(), EndTime: clock12(m.EndTime).replace(' ', '').toLowerCase() }))),
  'times: 1:30, no AM or PM': all(meets((m) => ({ ...m, StartTime: clock12(m.StartTime).slice(0, -3), EndTime: clock12(m.EndTime).slice(0, -3) }))),
  'times: ISO local': all(meets((m) => ({ ...m, StartTime: '1900-01-01T' + m.StartTime, EndTime: '1900-01-01T' + m.EndTime }))),
  'times: ISO in UTC': all(meets((m) => { const z = (s) => new Date(Date.UTC(2027, 0, 20, +s.slice(0, 2) + 5, +s.slice(3, 5))).toISOString(); return { ...m, StartTime: z(m.StartTime), EndTime: z(m.EndTime) }; })),
  'times: 1330': all(meets((m) => ({ ...m, StartTime: m.StartTime.replace(/:/g, '').slice(0, 4), EndTime: m.EndTime.replace(/:/g, '').slice(0, 4) }))),
  'times: minutes since midnight': all(meets((m) => ({ ...m, StartTime: +m.StartTime.slice(0, 2) * 60 + +m.StartTime.slice(3, 5), EndTime: +m.EndTime.slice(0, 2) * 60 + +m.EndTime.slice(3, 5) }))),
  'times: 9:10 without the zero': all(meets((m) => ({ ...m, StartTime: m.StartTime.replace(/^0/, ''), EndTime: m.EndTime.replace(/^0/, '') }))),
  'times: one class 00:00 (not set)': one(meets((m) => ({ ...m, StartTime: '00:00:00', EndTime: '00:00:00' })), { truth: (d) => { course(d, VICTIM).meets = []; } }),
  'times: one class ends before it starts': one(meets((m) => ({ ...m, EndTime: '01:00:00' }))),
  'days: Mon': all(meets((m) => ({ ...m, Day: m.Day.slice(0, 3) }))),
  'days: M, T, W, Th': all(meets((m) => ({ ...m, Day: { Monday: 'M', Tuesday: 'T', Wednesday: 'W', Thursday: 'Th', Friday: 'F' }[m.Day] }))),
  'days: MONDAY': all(meets((m) => ({ ...m, Day: m.Day.toUpperCase() }))),
  'days: Mondays': all(meets((m) => ({ ...m, Day: m.Day + 's' }))),
  'days: Yale\'s own day numbers': all(meets((m) => ({ ...m, Day: { Monday: 6, Tuesday: 2, Wednesday: 5, Thursday: 1, Friday: 3 }[m.Day] }))),
  'days: one meeting on several days': all((x) => { const l = S(x).STR_MeetingInfoList.List, by = new Map(); for (const m of l) { const k = m.StartTime + m.EndTime; if (by.has(k)) by.get(k).Day += ', ' + m.Day; else by.set(k, { ...m }); } S(x).STR_MeetingInfoList.List = [...by.values()]; }),
  'days: blank': all(meets((m) => ({ ...m, Day: '' }))),
  'days: one class blank': one(meets((m) => ({ ...m, Day: '' }))),
  'meetings: the day as a record': all(meets((m) => ({ ...m, Day: { Id: 1, Label: m.Day } }))),
  'meetings: every one listed twice': all(meets((m) => [m, { ...m }])),
  'meetings: each with the exam as well': all((x) => { const e = copy()[T].exams.find((y) => y.crn === String(C(x).CRN)); if (e?.time > '05' && S(x).Term.Code === T) S(x).STR_MeetingInfoList.List.push({ Day: 'Wednesday', StartTime: e.time, EndTime: '13:00:00', Type: 'Exam' }); }),
  'meetings: one class on Sunday': one(meets((m) => ({ ...m, Day: 'Sunday' })), { truth: (d) => { const c = course(d, VICTIM); c.meets = c.meets.slice(0, 1).map((m) => ({ ...m, day: 'Sunday' })); } }),
  'meetings: with dates for half a term': all((x) => { const l = S(x).STR_MeetingInfoList.List; if (String(C(x).CRN) === VICTIM) S(x).STR_MeetingInfoList.List = l.flatMap((m) => [{ ...m, StartDate: '2027-01-18', EndDate: '2027-03-05' }, { ...m, StartTime: '18:10:00', EndTime: '20:00:00', StartDate: '2027-03-22', EndDate: '2027-04-30' }]); }, { skipTruth: 'm' }),
  'meetings: start and end dates beside the times': all(meets((m) => ({ StartDate: '2027-01-18T00:00:00', EndDate: '2027-04-30T00:00:00', ...m }))),
  'meetings: start and end dates, read by shape': loose(all(meets((m) => ({ StartDate: '2027-01-18T00:00:00', EndDate: '2027-04-30T00:00:00', ...m })))),
  'meetings: a list of office hours too, read by shape': loose(all((x) => { S(x).OfficeHours = { List: [{ Day: 'Friday', StartTime: '08:00:00', EndTime: '09:00:00' }] }; })),
  // ---- units
  'units: "2 units"': all((x) => { C(x).LowUnits_New = parseFloat(C(x).LowUnits_New) + ' units'; }),
  'units: "1-4" in one field': all((x) => { if (+C(x).HighUnits_New) { C(x).LowUnits_New = `${+C(x).LowUnits_New}-${+C(x).HighUnits_New}`; C(x).HighUnits_New = '0.0'; } }),
  'units: comma decimals': all((x) => { C(x).LowUnits_New = String(+C(x).LowUnits_New).replace('.', ',') + ',0'; }),
  'units: ten times': all((x) => { C(x).LowUnits_New *= 10; C(x).HighUnits_New *= 10; }),
  'units: weekly minutes of credit (x 50)': all((x) => { C(x).LowUnits_New *= 50; C(x).HighUnits_New *= 50; }),
  'units: all doubled': all((x) => { C(x).LowUnits_New *= 2; C(x).HighUnits_New *= 2; }),
  'units: high equals low when fixed': all((x) => { if (!+C(x).HighUnits_New) C(x).HighUnits_New = C(x).LowUnits_New; }),
  'units: low and high swapped': all((x) => { if (+C(x).HighUnits_New) [C(x).LowUnits_New, C(x).HighUnits_New] = [C(x).HighUnits_New, C(x).LowUnits_New]; }),
  'units: one class has 0': one((x) => { C(x).LowUnits_New = '0.0'; }, { truth: (d) => { course(d, VICTIM).uLo = 0; } }),
  'units: the new field is empty, the old one is back': all((x) => { C(x).LowUnits = C(x).LowUnits_New; C(x).LowUnits_New = '0.0'; }),
  // ---- titles and numbers
  'titles: capitals': all((x) => { C(x).Title = C(x).Title.toUpperCase(); }),
  'titles: number in front': all((x) => { C(x).Title = `LAW ${C(x).CourseNumber}: ${C(x).Title}`; }),
  'titles: term behind': all((x) => { C(x).Title += ` (${S(x).Term.Label} ${S(x).Term.Year})`; }),
  'titles: HTML entities': all((x) => { C(x).Title = C(x).Title.replace(/&/g, '&amp;').replace(/'/g, '&#39;') + '&nbsp;'; C(x).ShortTitle = C(x).ShortTitle.replace(/&/g, '&amp;'); }, { truth: (d) => { for (const t in d) course(d, d[t].courses[0].crn, t).title = d[t].courses[0].title; } }),
  'titles: one with an entity': one((x) => { C(x).Title = 'Intellectual Property &amp; Technology'; }, { truth: (d) => { course(d, VICTIM).title = 'Intellectual Property & Technology'; } }),
  'titles: one with markup': one((x) => { C(x).Title = '<i>Intellectual</i> Property'; }),
  'titles: one cut with an ellipsis (40)': all((x) => { if (C(x).Title.length > 40) C(x).Title = C(x).Title.slice(0, 40) + '...'; }),
  'titles: curly quotes and dashes': all((x) => { C(x).Title = C(x).Title.replace(/: /g, ' – '); }, { truth: (d) => { for (const t in d) for (const c of d[t].courses) c.title = c.title.replace(/: /g, ' – '); } }),
  'titles: encoded twice': all((x) => { C(x).Title = C(x).Title.replace(/&/g, '&amp;amp;').replace(/'/g, '&amp;#39;'); }),
  'titles: all "undefined"': all((x) => { C(x).Title = 'undefined'; }),
  'titles: all "LAW 21434: undefined"': all((x) => { C(x).Title = `LAW ${C(x).CourseNumber}: undefined`; }),
  'titles: all the same': all((x) => { C(x).Title = 'Yale Law School Course'; }),
  'names: all the same': all((x) => { S(x).StringOfInstructors = 'Law Faculty'; }),
  'titles: one is CANCELED: ...': one((x) => { C(x).Title = 'CANCELED: ' + C(x).Title; }, { truth: (d) => { d[T].courses = d[T].courses.filter((c) => c.crn !== VICTIM); } }),
  'titles: one very long': one((x) => { C(x).Title = 'Law '.repeat(150); }),
  'titles: one that breaks pages': one((x) => { C(x).Title = 'Law\u2028 </script><script>x</script>'; }),
  'titles: one with emoji, right to left and U+2028': one((x) => { C(x).Title = 'Law 🎓 \u2028 حقوق \u202Ereversed'; }, { truth: (d) => { course(d, VICTIM).title = 'Law 🎓 \u2028 حقوق \u202Ereversed'; } }),
  'titles: one named constructor': one((x) => { C(x).Title = 'Constructor'; }, { truth: (d) => { course(d, VICTIM).title = 'Constructor'; } }),
  'titles: one named __proto__': one((x) => { C(x).Title = '__proto__'; }, { truth: (d) => { course(d, VICTIM).title = '__proto__'; } }),
  'titles: one with no Latin letters': one((x) => { C(x).Title = '法律 与 社会'; }, { truth: (d) => { course(d, VICTIM).title = '法律 与 社会'; } }),
  'titles: two without Latin letters': { mode: { rows: (l) => l.map((x) => { const n = S(x).Term.Code === T ? ['22197', '22198'].indexOf(String(C(x).CRN)) : -1; if (n >= 0) C(x).Title = ['法律 与 社会', '国际 法'][n]; return x; }) }, truth: (d) => { course(d, '22197').title = '法律 与 社会'; course(d, '22198').title = '国际 法'; }, apart: ['22197', '22198'] },
  'numbers: LAW 21434': all((x) => { C(x).CourseNumber = 'LAW ' + C(x).CourseNumber; }, { skipTruth: 'num' }),
  'numbers: one is empty': one((x) => { C(x).CourseNumber = ''; }, { skipTruth: 'num' }),
  'sections: numbers': all((x) => { C(x).SectionNumber = +C(x).SectionNumber; }, { skipTruth: 'sec' }),
  'titles: two become "Title TBD"': { mode: { rows: (l) => l.map((x) => { if (S(x).Term.Code === T && ['22197', '22199'].includes(String(C(x).CRN))) C(x).Title = 'Title TBD'; return x; }) }, truth: (d) => { for (const c of ['22197', '22199']) course(d, c).title = 'Title TBD'; }, apart: ['22197', '22199'], history: true },
  // ---- CRNs
  'CRN: letters in front': all((x) => { C(x).CRN = 'L' + C(x).CRN; }, { crn: (c) => 'L' + c }),
  'CRN: 7 digits': { mode: {}, data: (d) => { for (const t in d) for (const x of [...d[t].courses, ...d[t].exams]) x.crn = '10' + x.crn; }, crn: (c) => '10' + c },
  'CRN: 7 digits only for new classes': all((x) => { if (C(x).CRN === 29999) C(x).CRN = 1029999; }, { crn: (c) => (c === '29999' ? '1029999' : c) }),
  'CRN: term in front': all((x) => { C(x).CRN = S(x).Term.Code + '-' + C(x).CRN; }),
  'CRN: leading zeros': all((x) => { C(x).CRN = '0' + C(x).CRN; }),
  'CRN: text with spaces': all((x) => { C(x).CRN = ` ${C(x).CRN} `; }),
  'CRN: one is 0': one((x) => { C(x).CRN = 0; }),
  'CRN: first five rows are 0': { mode: { rows: (l) => l.map((x, i) => { if (i < 5 && l.length > 20) C(x).CRN = 0; return x; }) } },
  'CRN: two classes swap theirs': { mode: {}, data: (d) => { const a = course(d, '22197'), b = course(d, '22198'); a.crn = '22198'; b.crn = '22197'; }, truthIsData: true },
  // ---- rows
  'rows: one per instructor': { mode: { rows: (l) => l.flatMap((x) => S(x).StringOfInstructors.split(/, and | and |, /).map((n) => { const y = structuredClone(x); S(y).StringOfInstructors = n; return y; })) } },
  'rows: one per meeting': { mode: { rows: (l) => l.flatMap((x) => { const m = S(x).STR_MeetingInfoList.List; return m.length < 2 ? [x] : m.map((k) => { const y = structuredClone(x); S(y).STR_MeetingInfoList.List = [k]; return y; }); }) } },
  'rows: one per requirement': { mode: { rows: (l) => l.flatMap((x) => { const m = S(x).RequirementsList.List; return m.length < 2 ? [x] : m.map((k) => { const y = structuredClone(x); S(y).RequirementsList.List = [k]; return y; }); }) } },
  'rows: one is null': { mode: { rows: (l) => [...l.slice(0, 5), null, ...l.slice(5)] } },
  'rows: one is an empty record': { mode: { rows: (l) => [...l.slice(0, 5), {}, ...l.slice(5)] } },
  'rows: the first is a heading': { mode: { rows: (l) => [{ Heading: 'Spring courses' }, ...l] } },
  'rows: one with another class\'s CRN': { mode: { rows: (l) => { const a = l.find((x) => String(C(x).CRN) === '22198'); if (a) C(a).CRN = 22197; return l; } }, skip: ['22198'] },
  'rows: another term\'s classes mixed in': { mode: { rows: (l) => (l.length > 60 && S(l[0]).Term.Code === T ? [...l, ...copy()['202603'].courses.slice(0, 10).map((c) => { const y = structuredClone(l[0]); Object.assign(C(y), { CRN: +c.crn, Title: c.title, CourseNumber: c.num }); S(y).StringOfInstructors = c.instructors; S(y).Term = { Label: 'Fall', Year: 2026, Code: '202603' }; return y; })] : l) } },
  'rows: another term, its code not given': { mode: { tap: (name, j, v) => { if (name !== 'DataActionGetCoursesPerTerm') return; for (const x of j.data.GetCoursesList.CourseList.List) delete S(x).Term.Code; } , }, data: () => {} },
  'rows: the answer ignores the term asked for, code absent': { mode: { rows: (l, at) => fresh()[T].courses.slice(at, at + l.length).map((c) => { const x = wrap({ id: '30', code: T, label: 'Spring 2027' }, c); delete S(x).Term; return x; }) } },
  'rows: 1,500 classes': { data: (d) => { const l = d[T].courses; for (let i = 0; i < 1400; i++) l.push({ ...structuredClone(l[i % 60]), crn: String(30000 + i), title: `Course Number ${i}`, num: String(40000 + i) }); }, truthIsData: true },
  'count: too small': { mode: { answer: (r) => ({ data: { GetCoursesList: { CourseList: { List: r } }, Count: '10' } }) } },
  'count: absent': { mode: { answer: (r) => ({ data: { GetCoursesList: { CourseList: { List: r } } } }) } },
  'count: absent, and only 30 a page': { mode: { rows: (r) => r.slice(0, 30), answer: (r) => ({ data: { GetCoursesList: { CourseList: { List: r } } } }) } },
  'count: another number also named count': { mode: { answer: (r, n) => ({ data: { GetCoursesList: { CourseList: { List: r } }, Count: String(n), TotalCount: '2450' } }) } },
  'count: -1': { mode: { answer: (r) => ({ data: { GetCoursesList: { CourseList: { List: r } }, Count: '-1' } }) } },
  // ---- new fields that a reader by shape could mistake
  'new field: a book list with titles': nested('Books', { List: [{ Title: 'Casebook', CRN: 11111, Description: 'x' }, { Title: 'B', CRN: 11112 }] }),
  'new field: cross-listed courses, read by shape': loose(nested('CrossListed', (x) => ({ List: [{ CRN: 77777, Title: 'Other school course', CourseNumber: 'MGT 1' }] }))),
  'new field: Primary section record, read by shape': loose(nested('Course2', { CRN: 77777, CourseTitle: 'Wrong', CourseNumber: 'X' })),
  'new field: Term has a Title and Description, read by shape': loose(all((x) => { S(x).Term.Title = 'Spring Term'; S(x).Term.Description = 'The spring'; })),
  'new field: Status for the waitlist, read by shape': loose(all((x) => { S(x).StatusId = 1; })),
  'new field: Capacity of the room, read by shape': loose(all((x) => { S(x).Room = { Capacity: 300 }; S(x).Capacity = 300; })),
  'new field: Faculty evaluations, read by shape': loose(all((x) => { S(x).Faculty = 'Law School Faculty'; })),
  'new field: Units of the program, read by shape': loose(all((x) => { S(x).Units = 83; })),
  'one field renamed: Title': rename('Title', 'CourseTitle'), 'one field renamed: CRN': rename('CRN', 'CourseReferenceNumber'), 'one field renamed: instructors': all((x) => { S(x).Instructors = S(x).StringOfInstructors; delete S(x).StringOfInstructors; }),
  'one field renamed: units, name unknown': all((x) => { C(x).CreditLow = C(x).LowUnits_New; C(x).CreditHigh = C(x).HighUnits_New; delete C(x).LowUnits_New; delete C(x).HighUnits_New; }),
  'one field renamed: high units, name unknown': all((x) => { C(x).TopEnd = C(x).HighUnits_New; delete C(x).HighUnits_New; }),
  'one field renamed: meetings, name unknown': all((x) => { S(x).Sessions = { List: S(x).STR_MeetingInfoList.List.map((m) => ({ Weekday: m.Day, From: m.StartTime, Until: m.EndTime })) }; delete S(x).STR_MeetingInfoList; }),
  'one field renamed: requirements, name unknown': all((x) => { S(x).Attributes = S(x).RequirementsList; delete S(x).RequirementsList; }),
  'one field renamed: exam type, name unknown': all((x) => { S(x).Assessment = S(x).ExamType; delete S(x).ExamType; }),
  'one field renamed: status, name unknown, one class canceled': { data: (d) => { course(d, VICTIM).status = 1; }, truthIsData: true, mode: rowsOf((x) => { C(x).State = C(x).CourseStatusId; delete C(x).CourseStatusId; }) },
  'one field renamed: grade mode, name unknown': all((x) => { C(x).Basis = C(x).GradeModeId; delete C(x).GradeModeId; }),
  // ---- meaning (being rebuilt; kept short)
  'meaning: status 2 is now 5': { ...all((x) => { C(x).CourseStatusId = 5; }), lists: { s: { 5: 'Published', 1: 'Recently Canceled' } } },
  'meaning: one class has an unknown status 7': one((x) => { C(x).CourseStatusId = 7; }, { skip: [VICTIM] }),
  'meaning: grades 1 and 3 swapped': { ...all((x) => { C(x).GradeModeId = { 1: 3, 3: 1 }[C(x).GradeModeId] ?? C(x).GradeModeId; }), lists: { g: { 3: 'Graded', 1: 'Credit or Fail', 2: 'Graded Or Credit/Fail' } } },
  'meaning: Experiential has a new name': all((x) => { S(x).RequirementsList.List = S(x).RequirementsList.List.map((r) => r.replace(/.*Experiential.*/, 'Practice-Based Learning Units')); }),
  'meaning: requirements as records': all((x) => { S(x).RequirementsList.List = S(x).RequirementsList.List.map((r) => ({ Id: 1, Label: r })); }),
  'meaning: requirements as one text': all((x) => { S(x).RequirementsList = S(x).RequirementsList.List.join('; '); }),
  'meaning: one new enrollment type': one((x) => { S(x).EnrollmentType = { Id: 9, Label: 'By Application' }; }, { skipTruth: 'en' }),
  'meaning: one class has no enrollment type': one((x) => { S(x).EnrollmentType = { Id: 0, Label: '' }; }, { skipTruth: 'en' }),
  // ---- exams
  'exams: dates as MM/DD/YYYY': exams((e) => { for (const k of ['StartDate', 'EndDate']) e[k] = e[k].replace(/(\d{4})-(\d\d)-(\d\d)/, '$2/$3/$1'); }),
  'exams: dates as May 5, 2027': exams((e) => { for (const k of ['StartDate', 'EndDate']) e[k] = new Date(e[k]).toLocaleDateString('en-US', { month: 'long', day: 'numeric', year: 'numeric', timeZone: 'UTC' }); }),
  'exams: dates with a time': exams((e) => { for (const k of ['StartDate', 'EndDate']) e[k] += 'T00:00:00'; }),
  'exams: dates in UTC, 4 AM': exams((e) => { for (const k of ['StartDate', 'EndDate']) e[k] += 'T04:00:00Z'; }),
  'exams: times 9:00 AM': exams((e) => { e.StartTime = clock12(e.StartTime); }),
  'exams: times 1:00 PM': { ...exams((e) => { if (e.StartTime > '05') e.StartTime = '1:00 PM'; }), truth: (d) => { for (const t in d) for (const e of d[t].exams) if (e.time > '05') e.time = '13:00:00'; } },
  'exams: times as date and time': exams((e) => { e.StartTime = '1900-01-01T' + e.StartTime; }),
  'exams: times with a zone': exams((e) => { e.StartTime += '-05:00'; }),
  'exams: a new kind': { ...exams((e) => { e.ScheduleType = 'ZZ'; e.ScheduleDesc = 'Take-Home 24h'; }), skipTruth: ['ex', 'exu'] },
  'exams: two for one class': { data: (d) => { const e = exam(d); d[T].exams.splice(1, 0, { ...e, start: '2027-03-10', end: '2027-03-10', desc: 'Midterm' }); }, mode: { exact: true }, skipTruth: 'ex', note: 'ex' },
  'exams: one for a class that is not listed': { data: (d) => { d[T].exams.push({ ...exam(d), crn: '55555' }); } },
  'exams: one has no date': { data: (d) => { exam(d).start = ''; exam(d).end = ''; }, skip: ['21997'] },
  'exams: one date is in another year': { data: (d) => { exam(d).start = '2026-05-05'; exam(d).end = '2026-05-05'; }, skip: ['21997'], note: 'ex' },
  'exams: one date was never set (1900)': { data: (d) => { exam(d).start = '1900-01-01'; exam(d).end = '1900-01-01'; }, skip: ['21997'] },
  'exams: one record has another CRN shape': { mode: { tap: (name, j) => { if (/GetExamById/.test(name)) for (const r of j.data.List.List) if (r.Course.CRN === 21997) r.Course.CRN = 'x'; } } },
  'exams: one record never arrives': { mode: { tap: (name, j, v, raw) => (/GetExamById/.test(name) && j.data.List.List.some((r) => r.Course?.CRN === 21997) ? '{"exception":{"message":"Internal error"}}' : undefined) } },
  'exams: no record arrives': { mode: { tap: (name) => (/GetExamById|ExamsByCourseId/.test(name) ? '{"exception":{"message":"Internal error"}}' : undefined) } },
  'exams: the list falls to 9 for a term that had 16': { data: (d) => { d[T].exams = d[T].exams.slice(0, 9); }, truthIsData: true },
  'exams: start and end swapped for all': exams((e) => { [e.StartDate, e.EndDate] = [e.EndDate, e.StartDate]; }),
  // ---- terms
  'terms: one missing from the menu': { data: (d) => { delete d['202601']; }, keep: true },
  'terms: an old term loses half its classes': { data: (d) => { d['202601'].courses = d['202601'].courses.slice(0, 30); d['202601'].exams = []; }, keepTerm: '202601' },
  'terms: an old term loses 10 of 64 classes': { data: (d) => { d['202601'].courses = d['202601'].courses.slice(0, 54); }, keepTerm: '202601' },
  'terms: an old term is emptied': { data: (d) => { d['202601'].courses = []; d['202601'].exams = []; }, keepTerm: '202601' },
  'terms: the professors of an old term are removed': { data: (d) => { for (const c of d['202601'].courses) c.instructors = ''; }, keepTerm: '202601' },
  'terms: the coming term is emptied for good': { data: (d) => { d[T].courses = []; d[T].exams = []; }, keep: true },
  'terms: the coming term leaves the menu': { data: (d) => { delete d[T]; }, keep: true },
  'terms: a new term without exams': { data: (d) => { d['202703'] = { term: '202703', label: 'Fall 2027', courses: d['202603'].courses.map((c, i) => ({ ...c, crn: String(50000 + i) })), exams: [] }; }, truthIsData: true, before: (w) => w.read(copy()) },
  'terms: a new term with odd classes': { data: (d) => { d['202703'] = { term: '202703', label: 'Fall 2027', courses: d['202603'].courses.map((c, i) => ({ ...c, crn: String(50000 + i), instructors: '', meets: [], enroll: i % 9 ? c.enroll : '', evalType: '', desc: '' })), exams: [] }; }, truthIsData: true, before: (w) => w.read(copy()) },
  'terms: a new term full of "Course TBD"': { data: (d) => { d['202703'] = { term: '202703', label: 'Fall 2027', courses: d['202603'].courses.map((c, i) => ({ ...c, crn: String(50000 + i), title: 'Title TBD' })), exams: [] }; }, truthIsData: true, before: (w) => w.read(copy()) },
  // ---- stored files
  ...Object.fromEntries(['pending.json', 'aliases.json', 'changelog.json', 'yls-log.json', 'raw/_status.json', `raw/${T}.json`, 'raw/202601.json'].flatMap((f) => [[`file damaged: ${f}, half written`, file(f, (t) => (t || '{"a":1}').slice(0, Math.max(3, (t || '{"a":1}').length >> 1)))], [`file damaged: ${f}, empty`, file(f, '')], [`file damaged: ${f}, null`, file(f, 'null')]])),
  'file damaged: aliases in a circle': file('aliases.json', '{"evidence":"intellectual-property","intellectual-property":"evidence"}'),
  // ---- an update stopped while it saves, and run again
  ...Object.fromEntries([1, 2, 3, 4, 5, 6, 7, 8].map((n) => [`stopped: before file ${n}`, { before: (w) => w.read(fresh(), { stopAt: n }) }])),
  // ---- clock
  'clock: two days behind': { mode: { shift: -2 * 864e5 } }, 'clock: a year behind': { mode: { shift: -365 * 864e5 } }, 'clock: three years ahead': { mode: { shift: 3 * 365 * 864e5 } },
  'clock: last check is in the future': { before: async (w) => { const f = w.at('data/raw/_status.json'); await writeFile(f, (await readFile(f, 'utf8')).replaceAll(OLD, '2031-01-01T00:00:00.000Z')); } },
  // ---- descriptions
  'descriptions: one breaks pages': one((x) => { C(x).Description = '</script><img src=x onerror=alert(1)>\u2028' + 'x'.repeat(200000); }, { skipTruth: 'desc' }),
  'descriptions: a sign-in notice in place of all': all((x) => { C(x).Description = 'Please sign in to see the course description.'; }),
  // ---- change log
  'log: a new kind of action (4)': { mode: { log: [{ crn: VICTIM, title: 'Intellectual Property', what: 'Enrollment Type', now: 'Open Enrollment', at: new Date(Date.now() - 36e5).toISOString(), act: 4 }] }, log: 1 },
  'log: a new kind of value': { mode: { log: [{ crn: VICTIM, title: 'Intellectual Property', what: 'Modality', now: 'Hybrid</script>', at: new Date(Date.now() - 36e5).toISOString() }] }, log: 1 },
  'log: a date in the future': { mode: { log: [{ crn: VICTIM, title: 'Intellectual Property', what: 'Instructor', now: 'Zed', at: new Date(Date.now() + 5 * 864e5).toISOString() }] }, log: 1 },
  'log: dates in local time without a zone': { mode: { log: [{ crn: VICTIM, title: 'Intellectual Property', what: 'Instructor', now: 'Zed', at: '01/01/2027 9:00 AM' }] }, log: 1 },
};
if (ALL) {
  const where = { ...Object.fromEntries(['CRN', 'Title', 'ShortTitle', 'Description', 'CourseNumber', 'SectionNumber', 'LowUnits_New', 'HighUnits_New', 'MaxCapacity', 'IsToDisplayCapacity', 'GradeModeId', 'HonorsGradeLimitId', 'CourseStatusId', 'WaitingListAcceptanceStatus', 'IsWaitingListOpenToStudents', 'IsHideCourseFromBidding', 'UpdatedOn'].map((k) => [k, C])), ...Object.fromEntries(['StringOfInstructors', 'EnrollmentType', 'ExamType', 'STR_MeetingInfoList', 'RequirementsList', 'HasLotteryRun', 'Term'].map((k) => [k, S])) };
  const hurt = { missing: (o, k) => { delete o[k]; }, null: (o, k) => { o[k] = null; }, empty: (o, k) => { o[k] = ''; }, record: (o, k) => { o[k] = { Value: o[k] }; }, list: (o, k) => { o[k] = [o[k]]; }, text: (o, k) => { o[k] = typeof o[k] === 'object' ? JSON.stringify(o[k]) : typeof o[k] === 'string' ? Number(o[k]) || 7 : String(o[k]); } };
  for (const [k, at] of Object.entries(where)) for (const [h, f] of Object.entries(hurt)) { M[`field ${k} ${h}`] = all((x) => f(at(x), k)); M[`field ${k} ${h}, one class`] = one((x) => f(at(x), k)); }
  for (const k of ['ScheduleType', 'ScheduleDesc', 'StartDate', 'StartTime', 'EndDate', 'EndTime', 'Lenght', 'Notes']) for (const [h, f] of Object.entries(hurt)) { M[`field exam ${k} ${h}`] = exams((e) => f(e, k)); M[`field exam ${k} ${h}, one class`] = exams((e, r) => { if (String(r.Course?.CRN) === '21997') f(e, k); }); }
  for (const [h, f] of Object.entries(hurt)) M[`field exam CRN ${h}`] = exams((e, r) => { if (r.Course) f(r.Course, 'CRN'); });
}

// --pairs=60: that many random pairs of the changes above, both at once. Only what would be false without an alert is a failure. --seed=2: other pairs.
const PAIRS = +(args.find((a) => a.startsWith('--pairs='))?.slice(8) ?? 0);
if (PAIRS) {
  let seed = +(args.find((a) => a.startsWith('--seed='))?.slice(7) ?? 1); const rnd = (n) => { seed = (seed * 48271) % 2147483647; return seed % n; };
  const l = Object.entries(M).filter(([n, m]) => m.mode?.rows && Object.keys(m.mode).length === 1 && !m.data && !m.apart && !m.lists && !m.crn && !/^titles: capitals|^rows: another term|^rows: the answer/.test(n)), P = {};
  while (Object.keys(P).length < PAIRS) { const [a, x] = l[rnd(l.length)], [b, y] = l[rnd(l.length)]; if (a !== b && !(x.one && y.one)) P[`${a} + ${b}`] = { ...x, ...y, mode: { rows: (r, at) => { const one = x.mode.rows(r, at); try { return y.mode.rows(structuredClone(one), at); } catch { return one; } } }, one: false, truth: (d) => { x.truth?.(d); y.truth?.(d); }, skip: [...(x.skip ?? []), ...(y.skip ?? [])], skipTruth: [x.skipTruth, y.skipTruth].flat().filter(Boolean), quiet: !x.truth && !y.truth }; }
  for (const k in M) delete M[k]; Object.assign(M, P);
}

// ---- judging
const FIELDS = ['title', 'prof', 'm', 'u', 'u2', 'en', 'ev', 'gm', 'hl', 'req', 'ex', 'exu', 'cap', 'num', 'sec', 'desc'], HONEST = new Set(['prof', 'u', 'm', 'gm', 'hl', 'cap', 'desc', 'en', 'num', 'sec', 'ev', 'req']);
const empty = (v) => v == null || v === 'Not stated' || same(v, ['0,0,0']) || v === '' || v === 0 || (Array.isArray(v) && !v.length), same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const facts = async (r, sorted = (o) => o) => { const out = new Map(); if (!r.core) return out; const d = {}; for (const t of r.core.terms) d[t.code] = await r.desc(t.code); for (const o of r.core.offerings) out.set(`${o.t}-${o.crn}`, sorted({ ...o, req: [...o.req].sort(), m: [...o.m].map(String).sort(), desc: d[o.t][o.crn] })); return out; };
const truths = new Map();
/** What the site should say, built from the intended data. */
async function truthOf(d) { const k = JSON.stringify(d); if (!truths.has(k)) truths.set(k, (async () => { const w = await world(); for (const [t, x] of Object.entries(d)) await writeFile(w.at(`data/raw/${t}.json`), JSON.stringify(x)); const r = await w.publish(); if (r.crash) throw new Error('truth: ' + r.out); const f = await facts(r); await w.end(); return f; })()); return truths.get(k); }
const before = await truthOf(copy());

async function attempt(name, m) {
  const d = fresh(); m.data?.(d);
  const intended = m.truthIsData ? structuredClone(d) : fresh(); m.truth?.(intended);
  const skip = new Set([...(m.skip ?? []), ...(Array.isArray(m.skipTruth) ? [] : [])]), hide = new Set([m.skipTruth].flat().filter(Boolean));
  const w = await world();
  try {
    await m.before?.(w);
    const mode = { ...m.mode }; if (m.lists) mode.lists = { ScreenDataSetDropdown_Registrar_GetCourseStatus: m.lists.s, DataActionGetGradeMode_List: m.lists.g }; if (mode.lists) for (const k in mode.lists) mode.lists[k] ?? delete mode.lists[k];
    let r, n = 0, alerted = 0;
    do { if (n) await w.wait(8); r = await w.read(d, mode); n++; if (r.outcome.cause) alerted++; } while (!r.crash && (n < 3 && r.outcome.held || n < 2 && r.outcome.cause));
    if (r.crash) return { v: 'crash', silent: !r.outcome.cause, n, why: [r.crash + ': ' + r.out.trim().split('\n').filter((l) => /Error|FAIL|^ {2}/.test(l)).slice(0, 2).join(' ').slice(0, 220)] };
    const site = await facts(r), want = await truthOf(intended), id = (k) => (m.crn ? k.slice(0, 7) + m.crn(k.slice(7)) : k), wrong = [], lost = [], extra = [], blank = [], stale = [];
    for (const [k, t] of want) {
      if (skip.has(k.slice(7)) && k.startsWith(T)) continue;
      const o = site.get(id(k)) ?? (m.crn && site.get(k)), was = before.get(k); if (!o) { if (was || m.crn || NEWS.includes(k.slice(7))) (was ? lost : stale).push(k); else lost.push(k); continue; }
      for (const f of FIELDS) { if (hide.has(f) || same(o[f], t[f])) continue; const line = `${k} ${f}: ${JSON.stringify(o[f])?.slice(0, 90)}, not ${JSON.stringify(t[f])?.slice(0, 60)}`; (was && same(o[f], was[f]) ? stale : empty(o[f]) && HONEST.has(f) ? blank : wrong).push(line); }
    }
    for (const k of site.keys()) if (![...want.keys()].some((x) => id(x) === k || x === k) && !(skip.has(k.slice(7)))) extra.push(k);
    if (m.apart) { const g = m.apart.map((c) => site.get(`${T}-${c}`)?.g); if (new Set(g).size < g.length || g.includes('')) wrong.push('these classes became one course: ' + JSON.stringify(g)); }
    const falseNews = (r.changes ?? []).filter((e) => e.crn && e.t === T && !NEWS.includes(e.crn) && !skip.has(e.crn) && !m.truth && !m.truthIsData && !m.log && !wrong.length && !m.crn && !hide.size);
    const told = (r.changes ?? []).filter((e) => e.crn).map((e) => JSON.stringify([e.t, e.crn, e.field, e.was, e.now])); if (new Set(told).size < told.length) wrong.push('the same change is listed twice');
    const v = wrong.length ? 'wrong' : extra.length ? 'extra' : lost.length ? 'lost' : stale.length ? 'stale' : falseNews.length ? 'news' : blank.length ? 'blank' : 'fine';
    return { v, silent: !r.outcome.cause, n, cause: r.outcome.cause, detail: r.outcome.detail, notes: r.outcome.notes, count: { wrong: wrong.length, extra: extra.length, lost: lost.length, stale: stale.length, blank: blank.length, news: falseNews.length }, why: [...wrong, ...extra.map((k) => 'extra ' + k), ...lost.map((k) => 'lost ' + k), ...stale, ...blank, ...falseNews.map((e) => 'news: ' + JSON.stringify(e).slice(0, 160))], ex: m.note ? [...site].filter(([k]) => k === T + '-21997').map(([, o]) => o.ex ?? o.exu ?? null) : undefined, examsAt: r.core.examsCheckedAt, changes: m.log || m.note ? (r.changes ?? []).filter((e) => e.crn === VICTIM) : undefined };
  } finally { await w.end(); }
}

const names_ = Object.keys(M).filter((n) => !filter || n.includes(filter)), got = new Map(), t0 = Date.now(); let i = 0;
await Promise.all(Array.from({ length: 4 }, async () => { while (i < names_.length) { const n = names_[i++]; try { got.set(n, await attempt(n, M[n])); } catch (e) { got.set(n, { v: 'harness', why: [e.stack.slice(0, 400)] }); } } }));
const label = (r) => (r.v === 'fine' ? 'fine' : `${r.silent ? 'SILENT ' : ''}${r.v}`);
// What still goes wrong, by verdict. Everything not named here must be fine. When a fix makes one better, move or delete its line; worse fails the test.
const KNOWN = {
  // The catalog says too little to go on: the last good copy stays, and an issue says so.
  'stale': ['titles: all "undefined"', 'titles: all "LAW 21434: undefined"', 'titles: all the same', 'names: all the same', 'exams: no record arrives', 'exams: times 1:00 PM', 'times: 1:30, no AM or PM', 'times: ISO in UTC', 'times: minutes since midnight', "days: Yale's own day numbers", 'days: blank', 'CRN: letters in front', 'terms: the coming term is emptied for good', 'terms: the coming term leaves the menu'],
  // A new class shows "not stated" in that place, and a single known class does after a day.
  'blank': ['names: only surnames', 'times: one class ends before it starts', 'days: one class blank', 'units: ten times', 'units: weekly minutes of credit (x 50)', 'units: all doubled', 'units: the new field is empty, the old one is back', 'one field renamed: units, name unknown', 'one field renamed: exam type, name unknown', 'one field renamed: grade mode, name unknown', 'descriptions: a sign-in notice in place of all'],
  'lost': ['rows: 1,500 classes'], // far more than any term ever had: another school's, perhaps. A person decides
  'extra': ['one field renamed: status, name unknown, one class canceled'],
  // The check of the data fails, because every stored time lies in the future. So nothing is published and the live site stays as it is: no student sees a difference. In GitHub's run the report then names the cause "build".
  'SILENT crash': ['clock: a year behind'],
};
const RANK = ['fine', 'blank', 'news', 'stale', 'lost', 'crash', 'extra', 'wrong'], rank = (l) => (/harness/.test(l) ? 99 : RANK.indexOf(l.replace('SILENT ', '')) + (/^SILENT (?!blank)/.test(l) ? 10 : 0));
const due = (n) => Object.keys(KNOWN).find((v) => KNOWN[v].includes(n)) ?? 'fine';
// Damage to one field: nothing false, nothing lost. A whole term must raise an issue; one class that goes blank is ordinary news.
// "text" makes a number of a field, which for these is a value the catalog could really mean. One exam without a date, time or kind is a fact as well.
const allowed = (n, l) => (/^field (Description|HighUnits_New|ShortTitle) text, one class$/.test(n) || /^field exam (\w+ empty, one class|Lenght (text|text, one class|empty))$/.test(n) ? true : n.endsWith('one class') ? /^(fine|(SILENT )?(blank|news)|stale)$/.test(l) : /^(fine|blank|stale)$|^SILENT blank$/.test(l) && (l !== 'SILENT blank' || n.includes('SectionNumber')));
let worse = 0, better = 0;
for (const n of names_) {
  const r = got.get(n), l = label(r), d = PAIRS ? (/^SILENT (wrong|lost|extra|crash|stale)|^(crash|harness)/.test(l) ? 1 : 0) : ALL && n.startsWith('field ') ? (allowed(n, l) ? 0 : 1) : rank(l) - rank(due(n)), mark = d > 0 ? ' WORSE than ' + due(n) : d < 0 ? ' better than ' + due(n) : ''; if (d > 0) worse++; if (d < 0) better++;
  if (d > 0 || V || filter || ALL || args.includes('--list')) console.log(l.padEnd(14), n.padEnd(62), (r.v === 'fine' && !r.cause ? (r.n > 1 ? `after ${r.n} reads` : '') : `${r.cause ?? '-'} ${r.detail?.slice(0, 110) ?? ''} ${r.v === 'fine' ? '' : JSON.stringify(r.count ?? '')}`) + mark);
  if (r.v !== 'fine' && (V || d > 0)) for (const x of r.why.slice(0, 4)) console.log('      ', x);
  if (V) { if (r.changes) console.log('       changes', JSON.stringify(r.changes)); if (r.ex) console.log('       exam', JSON.stringify(r.ex)); if (r.notes?.length) console.log('       notes', r.notes.slice(0, 3).join(' / ').slice(0, 300)); }
}
const tally = names_.reduce((m, n) => m.set(label(got.get(n)), (m.get(label(got.get(n))) ?? 0) + 1), new Map());
console.log([...tally].map(([k, v]) => `${v} ${k}`).join(', '));
console.log(`mutations: ${names_.length - worse} of ${names_.length} as expected, ${better} better, in ${((Date.now() - t0) / 1000).toFixed(1)}s`);
process.exit(worse ? 1 : 0);
