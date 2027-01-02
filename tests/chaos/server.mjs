// A stand-in for courses.law.yale.edu, with today's request and answer shapes and trimmed public listings.
import { createServer } from 'node:http';
const API = '/screenservices/YLSCourses/MainFlow/Courses/', OVERVIEW = '/screenservices/YLSCourses_CW/Blocks/CourseDetailOverview/';
// Each request carries the version of the catalog and its own version. An outdated one is refused, as by the real catalog.
export const apiOf = (name, v) => `api${v}${name}`.replace(/\W/g, '').slice(0, 40), TOKEN = 'anonymous+token=';
export const wrap = (t, c) => ({ CourseId: t.id + c.crn, STR_CourseInfoForCourseDetailForStudentWB: {
  Course: { Id: t.id + c.crn, TermId: t.id, CourseStatusId: c.status, GradeModeId: c.gradeMode, HonorsGradeLimitId: String(c.honors), HonorsIndicator: false, CRN: /^\d+$/.test(c.crn) ? +c.crn : c.crn, Title: c.title, ShortTitle: c.short, Description: c.desc, CourseNumber: c.num, SectionNumber: c.sec, LowUnits_New: c.uLo.toFixed(8), HighUnits_New: String(c.uHi || '0.0'), MaxCapacity: c.cap, IsToDisplayCapacity: c.showCap, UpdatedOn: c.updated, WaitingListAcceptanceStatus: c.wlMode, IsWaitingListOpenToStudents: c.wlOpen, IsHideCourseFromBidding: c.hidden },
  Term: { Id: t.id, Label: t.label.split(' ')[0], Year: +t.label.split(' ')[1], Code: t.yale ?? t.code }, StringOfInstructors: c.instructors, EnrollmentType: { Id: 1, Label: c.enroll }, ExamType: { Id: 1, Label: c.evalType },
  STR_MeetingInfoList: { List: c.meets.map((m) => ({ Day: m.day, StartTime: m.start + ':00', EndTime: m.end + ':00' })) }, RequirementsList: { List: c.reqs }, HasLotteryRun: c.lottery } });
const examAnswer = (t, c, e) => ({ data: { List: { List: [{ Course: { CRN: +e.crn, Title: c?.title ?? '' }, Term: { Code: t.yale ?? t.code }, Exam: { Id: '0', ScheduleType: e.kind, ScheduleDesc: e.desc, StartDate: e.start, StartTime: e.time, EndDate: e.end, EndTime: e.endTime, Lenght: e.hours, Building: '', Room: '', Notes: '' } }] } } });

/** Entries [{crn, title, what, now, at, act}] in the shape of the real change log. */
export const logAnswer = (t, all, count = all.length) => ({ data: { ChangeLogList: { List: all.map((e) => ({ Id: '0', TermId: '0', ActionStatusId: e.act ?? 1, CourseId: '0', AttributeChanged: e.what ?? '', OldData: '', NewData: e.now ?? '', CreatedOn: '1900-01-01T00:00:00', UpdatedOn: e.at, CourseTitle: e.title, CourseCRN: String(e.crn), TermCode: t.yale ?? t.code, TermFullLabel: t.label })) }, Counter: String(count) } });

/** The catalog's own lists of what its numbers mean, as its page loads them (read January 1, 2027). */
export const LISTS = {
  ScreenDataSetDropdown_Registrar_GetCourseStatus: { 4: 'New', 2: 'Published', 3: 'Inactive', 1: 'Recently Canceled' },
  DataActionGetGradeMode_List: { 1: 'Graded', 3: 'Credit or Fail', 2: 'Graded Or Credit/Fail' },
  DataActionGet_EnrollmentType_List: { 3: 'Limited Enrollment', 4: 'Faculty Permission', 1: 'Clinic/Practicum', 2: 'Open Enrollment' },
  DataActionGetExamTypes_List: { 5: 'Exam Required', 7: 'Exam with Paper Option', 3: 'Exam and Paper Required', 1: 'Paper Required', 6: 'Midterm, Final Exam required', 4: 'Midterm, Final and Paper required', 8: 'Multiple/Short Response Papers', 2: 'Not Applicable' },
  ScreenDataSetDropdown_GetRequirements: { 1: 'Meets Criminal Law & Administration Requirement', 19: 'No Drop Policy', 73: 'Meets YLS Professional Responsibility Requirement', 74: 'Counts toward Experiential Unit Requirement', 75: 'Meets New York Bar Ethics', 80: 'Counts toward Cross-Cultural Competency' },
};
const listAnswer = (name, l) => { const rows = Object.entries(l).map(([id, label]) => ({ Id: +id, Label: label, Order: 0, Is_Active: false, Code: '' }));
  return { data: /Requirements/.test(name) ? { List: { List: rows.map((r) => ({ Id: String(r.Id), PrettyDescription: r.Label })) }, Count: -1 } : /CourseStatus/.test(name) ? { List: { List: rows.map((r) => ({ CourseStatus: r })) }, Count: -1 } : { [name.replace(/^DataActionGet_?|_List$/g, '') + 'List']: { List: rows } } }; };

const NAMES = [...Object.keys(LISTS), 'ScreenDataSetDropdown_GetTerms', 'DataActionGetCoursesPerTerm', 'DataActionGetExams', 'ScreenDataSetGetExamById', 'DataActionGetChangeLogs', 'ScreenDataSetGetExamsByCourseId'];

// The page asks for its data the way the real one does. With `cards` it also draws the list, ten at a time.
const PAGE = (cards, term, log, v) => `<!doctype html><title>Courses</title><script>window.OutSystemsApp = { basePath: '/' };</script><h1>YLS: Courses</h1><button id="x">Exams</button>${log ? '<button id="l">Change Log</button>' : ''}<div id="list"></div><div id="pager"></div><script>
const post = (n, v) => fetch('${API}' + n, { method: 'POST', headers: { 'content-type': 'application/json', 'x-csrftoken': '${TOKEN}' }, body: JSON.stringify({ versionInfo: { moduleVersion: 'module${v}', apiVersion: ('api${v}' + n).replace(/\\W/g, '').slice(0, 40) }, viewName: 'MainFlow.Courses', screenData: { variables: v } }) }).then((r) => r.json());
const vars = (s) => ({ Filter: { TermId: '${term}', SearchText: '' }, CalendarFilter: { TermId: '${term}' }, List_TermId: { List: ['${term}'] }, AuxTermsList: ',${term},', StartIndex: s, MaxRecords: 10 });
let at = 0; const el = (t, s, p) => { const e = document.createElement(t); e.textContent = s; p.append(e); return e; };
async function draw() {
  const j = await post('DataActionGetCoursesPerTerm', vars(at)); if (!${cards}) return;
  const { rows, total } = JSON.parse(new TextDecoder().decode(Uint8Array.from(atob(j.blob), (c) => c.charCodeAt(0)))); list.replaceChildren(); pager.replaceChildren();
  for (const c of rows) { const d = el('div', '', list), a = el('a', c.title, el('div', '', d)); a.href = '/CourseDetailPage?TermCode=' + c.term + '&CRN=' + c.crn;
    for (const l of [c.instructors, c.num + '-' + c.sec, c.uLo + (c.uHi > c.uLo ? ' to ' + c.uHi : '') + '   units', ...c.meets.flatMap((m) => [m.day, m.text]), ...c.reqs, c.enroll, 'Exam or Paper: ' + (c.evalType || 'Not Applicable')]) el('div', l, d); }
  el('div', (at + 1) + ' to ' + (at + rows.length) + ' of ' + total + ' items', pager);
  const b = el('button', '>', pager); b.setAttribute('aria-label', 'Go to next page'); b.disabled = at + 10 >= total; b.onclick = () => { at += 10; draw(); };
}
for (const n of ${JSON.stringify(Object.keys(LISTS))}) post(n, vars(0)).catch(() => {});
post('ScreenDataSetDropdown_GetTerms', vars(0)).catch(() => {}); draw().catch(() => {});
if (window.l) l.onclick = () => post('DataActionGetChangeLogs', vars(0)).catch(() => {});
x.onclick = async () => { const j = await post('DataActionGetExams', vars(0)); for (const id of j.data.OuputExamIds.ExamId.List.slice(0, 3)) post('ScreenDataSetGetExamById', { ExamId: String(id) }); };
</script>`;

/** api(url, send, {name, body, browser}): browser tells who asks.
 * mode: {page, api, rows, answer, exams, terms, cards, lists, version}; every part optional. version: the catalog's own, "1" unless given. lists: {request name: {id: label} or null (an error)}. data: {code: raw term}. */
export async function fakeCatalog(data, mode = {}) {
  const codes = Object.keys(data).sort().reverse(), terms = codes.map((code, i) => ({ id: String(30 - i), code, label: data[code].label, yale: mode.yale?.[code] ?? code }));
  const version = mode.version ?? '1', courseIds = new Map(terms.flatMap((t) => data[t.code].courses.map((c) => [t.id + c.crn, [t.code, c.crn]]))), asked = [];
  const server = createServer(async (q, s) => {
    const url = new URL(q.url, 'http://x'), send = (code, body, type = 'application/json', head = {}) => { s.writeHead(code, { 'content-type': type, ...head }); s.end(typeof body === 'string' ? body : JSON.stringify(body)); };
    asked.push({ name: url.pathname, browser: /Chrome/.test(q.headers['user-agent']) });
    if (!url.pathname.startsWith('/screenservices')) {
      if (mode.page && mode.page(url, send, s) !== undefined) return;
      if (url.pathname === '/moduleservices/moduleversioninfo') return send(200, { versionToken: 'module' + version });
      if (url.pathname === '/scripts/OutSystems.js') return send(200, `e.AnonymousCSRFToken="${TOKEN}",e.x=1`, 'text/javascript');
      if (/^\/scripts\/.*\.mvc\.js$/.test(url.pathname)) { const dir = url.pathname === '/scripts/YLSCourses_CW.Blocks.CourseDetailOverview.mvc.js' ? OVERVIEW : API; return send(200, NAMES.map((n) => `controller.callDataAction("${n}", "0", "${dir.slice(1)}${n}", "${apiOf(n, version)}", function (b) {});`).join('\n'), 'text/javascript'); }
      // A course's own page asks for the exam by course id, and the answer does not repeat the CRN.
      if (url.pathname === '/CourseDetailPage') {
        const t = terms.find((x) => x.yale === url.searchParams.get('TermCode') || x.code === url.searchParams.get('TermCode')), id = (t?.id ?? '') + url.searchParams.get('CRN'), n = 'ScreenDataSetGetExamsByCourseId';
        return send(200, `<!doctype html><title>Course</title><script>fetch('${OVERVIEW}${n}', { method: 'POST', headers: { 'x-csrftoken': '${TOKEN}' }, body: JSON.stringify({ versionInfo: { moduleVersion: 'module${version}', apiVersion: '${apiOf(n, version)}' }, screenData: { variables: { CourseId: '${id}', GetCourseById: { List: { List: [{ Course: { Id: '${id}', Enrolled: 0 } }] } } } } }) })</script>`, 'text/html; charset=utf-8');
      }
      return send(200, PAGE(!!mode.cards, terms[0].id, mode.log !== null, version), 'text/html; charset=utf-8');
    }
    let raw = ''; for await (const c of q) raw += c;
    if (mode.api && mode.api(url, send, asked.at(-1)) !== undefined) return;
    const body = JSON.parse(raw), api = url.pathname.split('/').pop(); asked.at(-1).body = body;
    if (body.versionInfo && body.versionInfo.apiVersion !== apiOf(api, version)) return send(200, { versionInfo: { hasModuleVersionChanged: true, hasApiVersionChanged: true }, data: {}, rolesInfo: ',' });
    const v = body.screenData.variables, t = terms.find((x) => x.id === v.Filter?.TermId), name = url.pathname.split('/').pop();
    if (name.endsWith('GetExamsByCourseId')) {
      if (mode.coursePage === false) return send(500, {});
      if (v.GetCourseById && q.headers['x-csrftoken'] !== TOKEN) return send(200, { data: {}, exception: { name: 'ServerException', message: 'Invalid Login' } });
      const [seen, crn] = v.Course?.split('-') ?? courseIds.get(v.GetCourseById.List.List[0].Course.Id) ?? [], code = terms.find((x) => x.yale === seen || x.code === seen)?.code, e = data[code]?.exams.find((x) => x.crn === crn), x = e && examAnswer({}, null, e).data.List.List[0];
      return send(200, { data: { List: { List: x ? [{ ExamType: { Label: 'Exam and Paper Required' }, Exam: x.Exam }] : [] }, Count: -1 } });
    }
    if (name in LISTS) { const l = mode.lists && name in mode.lists ? mode.lists[name] : LISTS[name]; return l ? send(200, listAnswer(name, l)) : send(500, {}); }
    if (name.endsWith('GetTerms')) return send(200, { data: { List: { List: [...(mode.menu ?? []), ...terms.map((x) => ({ Id: x.id, Code: x.yale, FullLabel: x.label }))] }, Count: -1 } });
    if (name.endsWith('GetExams')) { if (mode.exams === false) return send(500, {}); const both = new Set(data[t.code].courses.filter((c) => c.evalType === 'Exam and Paper Required').map((c) => c.crn)), l = data[t.code].exams.filter((e) => !both.has(e.crn)).map((e) => +(t.id + e.crn + (e.seq ?? ''))); return send(200, { data: { OuputExamIds: { ExamId: { List: l, EmptyListItem: 0 } }, Count: String(l.length) } }); }
    if (name.endsWith('GetExamById')) { const x = terms.find((y) => y.id === String(v.ExamId).slice(0, 2)), rest = String(v.ExamId).slice(2), e = data[x.code].exams.find((e) => e.crn + (e.seq ?? '') === rest); return send(200, examAnswer(x, data[x.code].courses.find((c) => c.crn === e.crn), e)); }
    if (name.endsWith('GetChangeLogs')) {
      if (mode.log === null) return send(500, {});
      if (typeof mode.log === 'function') { const a = mode.log(t, send); return a === undefined ? undefined : send(200, a); }
      const all = (mode.log ?? []).filter((e) => (e.t ?? '202701') === t.code); return send(200, logAnswer(t, all));
    }
    const list = data[t.code].courses, part = list.slice(v.StartIndex, v.StartIndex + v.MaxRecords);
    const clock = (h) => `${(+h.slice(0, 2) + 11) % 12 + 1}:${h.slice(3)} ${+h.slice(0, 2) < 12 ? 'AM' : 'PM'}`;
    if (mode.cards) return send(200, { blob: Buffer.from(JSON.stringify({ total: list.length, rows: part.map((c) => ({ ...c, term: t.yale ?? t.code, meets: c.meets.map((m) => ({ day: m.day, text: `${clock(m.start)}  -  ${clock(m.end)}` })) })) })).toString('base64') });
    const rows = (mode.rows ?? ((r) => r))(part.map((c) => wrap(t, c)), v.StartIndex);
    send(200, (mode.answer ?? ((r, n) => ({ data: { GetCoursesList: { CourseList: { List: r, EmptyListItem: { CourseId: '0' } }, IsSelectedCount: '0' }, Count: String(n) } })))(rows, list.length));
  });
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  return { asked, url: `http://127.0.0.1:${server.address().port}/`, stop: () => new Promise((r) => { server.closeAllConnections(); server.close(r); }) };
}
