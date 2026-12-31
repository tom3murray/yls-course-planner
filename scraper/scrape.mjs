// Reads the PUBLIC YLS course catalog (no sign-in) and writes data/raw/<termCode>.json and data/changelog.json.
// Usage: node scraper/scrape.mjs [--all]   (default: refreshes the three newest terms, plus any not stored yet)
// Exit codes: 0 = data is current, 1 = the catalog could not be read, 2 = what was read looks wrong.
// Nothing is written unless every term read passes, so a failure keeps the last good data.
import { writeFile, readFile, mkdir, rename } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { launch } from './browser.mjs';
import { checkCourses, collapsed, diffTerm } from '../scripts/diff.mjs';

const ALL = process.argv.includes('--all');
const OUT = new URL('../data/raw/', import.meta.url);
const LOG = new URL('../data/changelog.json', import.meta.url);
const log = (...a) => console.log('[scrape]', ...a);
class BadData extends Error {}
const readJSON = async (f, fallback = null) => (existsSync(f) ? JSON.parse(await readFile(f, 'utf8')) : fallback);
const writeJSON = async (f, text) => { const tmp = new URL(f.href + '.tmp'); await writeFile(tmp, text + '\n'); await rename(tmp, f); };
async function pool(items, size, fn) {
  const out = []; let i = 0;
  await Promise.all(Array.from({ length: Math.min(size, items.length) }, async () => { while (i < items.length) { const k = i++; out[k] = await fn(items[k]); } }));
  return out;
}

async function main(browser) {
  const page = await browser.newPage();
  const caps = [];
  page.on('response', async (r) => {
    if (!r.url().includes('screenservices')) return;
    try { caps.push({ url: r.url(), req: r.request().postData(), headers: await r.request().allHeaders(), res: await r.text() }); } catch {}
  });
  const waitFor = async (pred, what, ms = 60000) => {
    const t = Date.now();
    while (Date.now() - t < ms) { const c = caps.findLast(pred); if (c) return c; await page.waitForTimeout(100); }
    throw new Error('Timed out waiting for ' + what);
  };
  await page.goto('https://courses.law.yale.edu/', { waitUntil: 'networkidle', timeout: 90000 });
  const cat = await waitFor((c) => c.url.endsWith('DataActionGetCoursesPerTerm') && c.res.includes('"CRN"'), 'the catalog request');
  const termCap = await waitFor((c) => c.url.endsWith('ScreenDataSetDropdown_GetTerms'), 'the term list');
  const headers = Object.fromEntries(Object.entries(cat.headers).filter(([k]) => /^(x-|outsystems|content-type|accept$)/i.test(k)));
  const post = async (url, body) => {
    for (let a = 0; ; a++) {
      const out = await page.evaluate(async ([u, h, b]) => {
        const r = await fetch(u, { method: 'POST', headers: h, body: b, credentials: 'include', signal: AbortSignal.timeout(45000) });
        return { status: r.status, text: await r.text() };
      }, [url, headers, JSON.stringify(body)]).catch((e) => ({ status: 0, text: e.message }));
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
  const listOf = (j) => j.data?.GetCoursesList?.CourseList?.List ?? j.data?.CourseList?.List;

  // The site's own term menu lists every published term, so a new one is picked up as soon as it appears there.
  const terms = (JSON.parse(termCap.res).data?.List?.List ?? [])
    .map((t) => ({ id: +t.Id, code: String(t.Code), label: t.FullLabel }))
    .filter((t) => t.id > 0 && /^\d{6}$/.test(t.code))
    .sort((a, b) => b.code.localeCompare(a.code));
  if (!terms.length) throw new BadData('The term list is empty');
  log('terms:', terms.map((t) => `${t.label} (${t.id})`).join(', '));

  // Exams tab: capture its two requests.
  let exReq, detReq;
  try {
    await page.getByText('Exams', { exact: true }).first().click();
    exReq = await waitFor((c) => c.url.endsWith('DataActionGetExams'), 'the exam list', 30000);
    detReq = await waitFor((c) => c.url.endsWith('ScreenDataSetGetExamById'), 'an exam detail', 30000);
  } catch (e) { log('WARNING: exams not captured, keeping stored exams:', e.message); }

  // The public banner (for example, waiting list news). Optional: never fails a run.
  let notice = null;
  try {
    const c = await waitFor((x) => x.url.endsWith('ScreenDataSetGetBannerMessages'), 'the banner', 5000);
    const b = JSON.parse(c.res).data?.List?.List?.[0]?.BannerMessages;
    const text = String(b?.NonLoggedMessage ?? '').replace(/<[^>]*>/g, ' ').replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&').replace(/\s+/g, ' ').trim().slice(0, 500);
    if (b?.NonLoggedIsToShowMessage && text) notice = { text, from: b.NonLoggedStartDatetime, to: b.NonLoggedEndDateTime };
  } catch (e) { log('WARNING: banner not read:', e.message); }

  const wanted = terms.filter((t, i) => ALL || i < 3 || !existsSync(new URL(t.code + '.json', OUT)));
  const readTerm = async (t) => {
    const prev = await readJSON(new URL(t.code + '.json', OUT));
    const rows = listOf(await post(cat.url, forTerm(cat.req, t.id, 3000)));
    if (!Array.isArray(rows)) throw new BadData(`${t.label}: the catalog answer has no course list`);
    // A term can be in the menu before any course is posted. It is picked up once it has courses.
    if (!rows.length && !prev) { log(t.label, 'has no courses yet, skipping'); return null; }
    let courses;
    try {
      courses = rows.map((x) => {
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
    } catch (e) { throw new BadData(`${t.label}: the course rows changed shape (${e.message})`); }
    const bad = checkCourses(courses);
    if (bad.length) throw new BadData(`${t.label}: ${bad.length} invalid rows; ${bad.slice(0, 3).join(' | ')}`);
    if (!courses.length) throw new BadData(`${t.label}: no courses`);
    // A sudden collapse in row count means a broken read, not a cancelled semester.
    if (prev && collapsed(prev.courses.length, courses.length)) throw new BadData(`${t.label}: ${courses.length} courses vs ${prev.courses.length} stored; refusing to overwrite`);

    let exams = null;
    if (exReq && detReq) {
      try {
        const er = await post(exReq.url, forTerm(exReq.req, t.id, 1000));
        const got = await pool(er.data.OuputExamIds.ExamId.List, 6, async (id) => {
          const b = JSON.parse(detReq.req); b.screenData.variables.ExamId = String(id);
          return (await post(detReq.url, b)).data.List.List[0];
        });
        exams = got.filter(Boolean).map((it) => { const e = it.Exam; return { crn: String(it.Course.CRN), kind: e.ScheduleType, desc: e.ScheduleDesc, start: e.StartDate, time: e.StartTime, end: e.EndDate, endTime: e.EndTime, hours: e.Lenght, building: e.Building, room: e.Room, notes: e.Notes }; })
          .sort((a, b) => a.crn.localeCompare(b.crn) || String(a.start).localeCompare(String(b.start)));
        if (exams.some((e) => !/^\d+$/.test(e.crn) || typeof e.start !== 'string' || typeof e.kind !== 'string')) throw new Error('exam rows changed shape');
        if (prev && prev.exams.length >= 10 && collapsed(prev.exams.length, exams.length)) throw new Error(`${exams.length} exams vs ${prev.exams.length} stored`);
      } catch (e) { log('WARNING: keeping stored exams for', t.label, '-', e.message); exams = null; }
    }
    exams ??= prev?.exams ?? [];
    log(t.label, courses.length, 'courses,', exams.length, 'exams');
    return { prev, data: { term: t.code, label: t.label, courses, exams } };
  };
  const results = (await pool(wanted, 3, readTerm)).filter(Boolean);

  const at = new Date().toISOString();
  const history = await readJSON(LOG, []);
  const hadData = existsSync(new URL('_status.json', OUT));
  // Older terms read for the first time (a fresh clone) are not news; a newer term is.
  const newestStored = (await readJSON(new URL('_status.json', OUT)))?.terms?.[0]?.code ?? '';
  const found = results.filter((r) => r.prev || (hadData && r.data.term > newestStored)).flatMap((r) => diffTerm(r.prev, r.data, at));

  await mkdir(OUT, { recursive: true });
  // The change log goes first: if a later write fails, the next run records the change again rather than losing it.
  if (found.length || !existsSync(LOG)) await writeJSON(LOG, '[\n' + [...history, ...found].slice(-2000).map((e) => JSON.stringify(e)).join(',\n') + '\n]');
  for (const { data } of results) await writeJSON(new URL(data.term + '.json', OUT), JSON.stringify(data, null, 1));
  const stored = terms.filter((t) => existsSync(new URL(t.code + '.json', OUT))).map(({ code, label }) => ({ code, label }));
  await writeJSON(new URL('_status.json', OUT), JSON.stringify({ checkedAt: at, terms: stored, ...(notice ? { notice } : {}) }, null, 1));
  log('done:', found.length, 'changes recorded');
}

let browser;
const started = Date.now();
try {
  browser = await launch();
  await main(browser);
} catch (e) {
  console.error('[scrape] FAILED, the stored data is unchanged:', e.message);
  process.exitCode = e instanceof BadData ? 2 : 1;
} finally {
  await browser?.close();
  log(`took ${((Date.now() - started) / 1000).toFixed(1)}s`);
}
