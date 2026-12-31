// Reads the PUBLIC YLS course catalog (no sign-in) and writes data/raw/<termCode>.json.
// Usage: node scraper/scrape.mjs [--all]   (default: refreshes the three newest terms, plus any not stored yet)
import { writeFile, readFile, mkdir } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { launch } from './browser.mjs';

const ALL = process.argv.includes('--all');
const OUT = new URL('../data/raw/', import.meta.url);
const log = (...a) => console.log('[scrape]', ...a);

const browser = await launch();
try {
  const page = await browser.newPage();
  const caps = [];
  page.on('response', async (r) => {
    if (!r.url().includes('screenservices')) return;
    try { caps.push({ url: r.url(), req: r.request().postData(), headers: await r.request().allHeaders(), res: await r.text() }); } catch {}
  });
  const waitFor = async (pred, what, ms = 60000) => {
    const t = Date.now();
    while (Date.now() - t < ms) { const c = caps.findLast(pred); if (c) return c; await page.waitForTimeout(300); }
    throw new Error('Timed out waiting for ' + what);
  };
  await page.goto('https://courses.law.yale.edu/', { waitUntil: 'networkidle', timeout: 90000 });
  const cat = await waitFor((c) => c.url.endsWith('DataActionGetCoursesPerTerm') && c.res.includes('"CRN"'), 'the catalog request');
  const termCap = await waitFor((c) => c.url.endsWith('ScreenDataSetDropdown_GetTerms'), 'the term list');
  const headers = Object.fromEntries(Object.entries(cat.headers).filter(([k]) => /^(x-|outsystems|content-type|accept$)/i.test(k)));
  const post = async (url, body) => {
    for (let a = 0; ; a++) {
      const out = await page.evaluate(async ([u, h, b]) => {
        const r = await fetch(u, { method: 'POST', headers: h, body: b, credentials: 'include' });
        return { status: r.status, text: await r.text() };
      }, [url, headers, JSON.stringify(body)]);
      if (out.status === 200) { const j = JSON.parse(out.text); if (!j.exception) return j; if (a >= 3) throw new Error(JSON.stringify(j.exception).slice(0, 400)); }
      else if (a >= 3) throw new Error('HTTP ' + out.status + ' from ' + url);
      await page.waitForTimeout(2000 * (a + 1));
    }
  };
  const forTerm = (raw, id, max) => {
    const b = JSON.parse(raw), v = b.screenData.variables;
    v.Filter.TermId = String(id);
    if (v.CalendarFilter) v.CalendarFilter.TermId = String(id);
    if (v.List_TermId) v.List_TermId.List = [String(id)];
    if ('AuxTermsList' in v) v.AuxTermsList = `,${id},`;
    if (v.DropdownOptionList_TermsList) v.DropdownOptionList_TermsList.List = [{ Description: '', GroupName: '', ImageUrlOrIconClass: '', Label: '', Value: String(id) }];
    v.StartIndex = 0; v.MaxRecords = max;
    return b;
  };
  const listOf = (j) => j.data?.GetCoursesList?.CourseList?.List ?? j.data?.CourseList?.List ?? [];
  const cur = +JSON.parse(cat.req).screenData.variables.Filter.TermId;
  log('current term id', cur, '| term dropdown', termCap.res.slice(0, 700));

  // Discover published terms by probing ids around the current one.
  const terms = [];
  for (let id = cur + 3, miss = 0; id >= 1 && miss < 4; id--) {
    const l = listOf(await post(cat.url, forTerm(cat.req, id, 1)));
    if (!l.length) { miss++; continue; }
    miss = 0;
    const t = l[0].STR_CourseInfoForCourseDetailForStudentWB.Term;
    terms.push({ id, code: t.Code, label: `${t.Label} ${t.Year}` });
  }
  terms.sort((a, b) => b.code.localeCompare(a.code));
  log('terms:', terms.map((t) => `${t.label} (${t.id})`).join(', '));
  if (!terms.length) throw new Error('No terms found');

  // Exams tab: capture its two requests.
  let exReq, detReq;
  try {
    await page.getByText('Exams', { exact: true }).first().click();
    exReq = await waitFor((c) => c.url.endsWith('DataActionGetExams'), 'the exam list', 30000);
    detReq = await waitFor((c) => c.res.includes('"Course":{"Id":"0"') || /GetExam(Detail|Info|By)/i.test(c.url), 'an exam detail', 30000);
  } catch (e) { log('WARNING: exams not captured:', e.message); }

  await mkdir(OUT, { recursive: true });
  for (const [i, t] of terms.entries()) {
    const file = new URL(t.code + '.json', OUT);
    if (!ALL && i >= 3 && existsSync(file)) continue;
    const rows = listOf(await post(cat.url, forTerm(cat.req, t.id, 3000)));
    if (process.env.DUMP) { await writeFile('/tmp/sample.json', JSON.stringify(rows[3], null, 1)); }
    const courses = rows.map((x) => {
      const s = x.STR_CourseInfoForCourseDetailForStudentWB, c = s.Course;
      return {
        crn: String(c.CRN), num: String(c.CourseNumber), sec: c.SectionNumber, title: c.Title, short: c.ShortTitle,
        instructors: s.StringOfInstructors, uLo: +c.LowUnits_New, uHi: +c.HighUnits_New, enroll: s.EnrollmentType.Label,
        evalType: s.ExamType.Label, gradeMode: +c.GradeModeId, honors: +c.HonorsGradeLimitId, cap: +c.MaxCapacity,
        showCap: c.IsToDisplayCapacity, wlOpen: c.IsWaitingListOpenToStudents, wlMode: c.WaitingListAcceptanceStatus,
        status: +c.CourseStatusId, hidden: c.IsHideCourseFromBidding, lottery: s.HasLotteryRun,
        reqs: s.RequirementsList.List ?? [],
        meets: (s.STR_MeetingInfoList.List ?? []).map((m) => ({ day: m.Day, start: m.StartTime.slice(0, 5), end: m.EndTime.slice(0, 5) })),
        desc: c.Description, updated: c.UpdatedOn,
      };
    }).sort((a, b) => a.crn.localeCompare(b.crn));
    let exams = null;
    if (exReq && detReq) {
      try {
        exams = [];
        const er = await post(exReq.url, forTerm(exReq.req, t.id, 1000));
        const ids = er.data.OuputExamIds.ExamId.List;
        for (let k = 0; k < ids.length; k += 6) {
          const got = await Promise.all(ids.slice(k, k + 6).map(async (id) => {
            const b = JSON.parse(detReq.req); b.screenData.variables.ExamId = String(id);
            return (await post(detReq.url, b)).data.List.List[0];
          }));
          for (const it of got) if (it) { const e = it.Exam; exams.push({ crn: String(it.Course.CRN), kind: e.ScheduleType, desc: e.ScheduleDesc, start: e.StartDate, time: e.StartTime, end: e.EndDate, endTime: e.EndTime, hours: e.Lenght, building: e.Building, room: e.Room, notes: e.Notes }); }
        }
        exams.sort((a, b) => a.crn.localeCompare(b.crn));
      } catch (e) { log('WARNING: exams failed for', t.label, e.message); exams = null; }
    }
    if (!exams && existsSync(file)) exams = JSON.parse(await readFile(file, 'utf8')).exams;
    const prev = existsSync(file) ? JSON.parse(await readFile(file, 'utf8')) : null;
    // A sudden collapse in row count means a broken read, not a cancelled semester.
    if (prev && courses.length < prev.courses.length * 0.7) throw new Error(`${t.label}: ${courses.length} courses vs ${prev.courses.length} stored; refusing to overwrite`);
    if (!courses.length) throw new Error(`${t.label}: no courses`);
    await writeFile(file, JSON.stringify({ term: t.code, label: t.label, courses, exams: exams ?? [] }, null, 1) + '\n');
    log(t.label, courses.length, 'courses,', exams?.length ?? 0, 'exams');
  }
  await writeFile(new URL('_status.json', OUT), JSON.stringify({ checkedAt: new Date().toISOString(), terms: terms.map(({ code, label }) => ({ code, label })) }, null, 1) + '\n');
} finally { await browser.close(); }
