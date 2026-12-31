// Opens the catalog in a browser and offers the ways to read it. Knows nothing about storage.
import { ReadError } from './causes.mjs';
import { findCourses, findTerms, strictCourse, looseCourse, looseExam, declared, isEmptyList, forTerm, termOf, arrays, findLog, logEntry } from './shape.mjs';
const parse = (t) => { try { return JSON.parse(t); } catch { return null; } };
export async function pool(items, size, fn) {
  const out = []; let i = 0;
  await Promise.all(Array.from({ length: Math.min(size, items.length) }, async () => { while (i < items.length) { const k = i++; out[k] = await fn(items[k]); } }));
  return out;
}
const onYale = (url, hosts) => { try { const h = new URL(url).hostname; return hosts.some((x) => h === x || h.endsWith('.' + x)); } catch { return false; } };

export async function openCatalog(browser, cfg, log) {
  let last;
  for (let a = 0; a < cfg.attempts; a++) for (const url of cfg.urls) {
    if (a) await new Promise((r) => setTimeout(r, cfg.retryMs * a));
    const page = await browser.newPage();
    try { return await attempt(page, url, cfg, log); }
    catch (e) {
      await page.close().catch(() => {});
      last = e instanceof ReadError ? e : new ReadError('unknown', e.message);
      log('attempt', a + 1, 'failed:', last.cause, last.message);
      if (last.cause === 'login') break;
    }
  }
  if (last.cause === 'down' || last.cause === 'timeout') {
    // Is it only the catalog, or all of Yale?
    const up = await Promise.all(cfg.probes.map((u) => fetch(u, { signal: AbortSignal.timeout(15000), method: 'HEAD' }).then((r) => r.status < 500, () => false)));
    if (cfg.probes.length && !up.some(Boolean) && !process.env.HTTPS_PROXY) throw new ReadError('network', last.message);
  }
  throw last;
}

async function attempt(page, url, cfg, log) {
  const caps = [];
  page.on('response', async (r) => {
    const q = r.request();
    if (!['xhr', 'fetch'].includes(q.resourceType())) return;
    try { const res = await r.text(); caps.push({ url: r.url(), status: r.status(), req: q.postData(), headers: await q.allHeaders(), json: parse(res) }); } catch {}
  });
  const res = await page.goto(url, { waitUntil: 'domcontentloaded', timeout: cfg.openMs }).catch((e) => { throw new ReadError(/timeout/i.test(e.message) ? 'timeout' : 'down', e.message.split('\n')[0]); });
  const status = res?.status() ?? 0;
  if (status >= 500 || status === 429) throw new ReadError('down', `the catalog answered with error ${status}`);
  const domCards = () => page.evaluate(() => document.querySelectorAll('a[href*="CRN=" i]').length).catch(() => 0);
  const login = async () => /(^|\.)(secure\.its|cas|login|idp|auth|sso)\.|\/(cas|login|signin|saml|idp)(\/|\?|$)|login\.microsoftonline/i.test(page.url()) || !!(await page.locator('input[type=password]').count().catch(() => 0));
  if (status === 401 || status === 403) throw new ReadError(status === 401 || (await login()) ? 'login' : 'down', `the catalog answered with error ${status}`);
  const rowsIn = (c) => c.status === 200 && c.req && findCourses(c.json);
  let cat, cards = 0; const pageOnly = process.env.CATALOG_FORCE === 'page'; // to try the last layer on the real page
  for (const t = Date.now(); Date.now() - t < cfg.waitMs;) {
    cat = pageOnly ? null : caps.findLast(rowsIn); if (cat) break;
    if (await login()) throw new ReadError('login', `the catalog address leads to a sign-in page (${new URL(page.url()).host})`);
    if (status >= 400) break;
    cards = await domCards(); if (cards && Date.now() - t > Math.min(5000, cfg.waitMs / 2)) break;
    await page.waitForTimeout(100);
  }
  const at = page.url();
  if (!onYale(at, cfg.allowedHosts)) throw new ReadError('moved', `the catalog address now leads outside Yale, to ${new URL(at).host}`);
  if (!cat && !cards) {
    if (status >= 400) throw new ReadError('moved', `the catalog address answers with error ${status}`);
    if (caps.some((c) => c.status >= 500)) throw new ReadError('down', 'the page opens but its course list answers with an error');
    if (caps.some((c) => /courses/i.test(c.url) && isEmptyList(c.json))) throw new ReadError('empty', 'the page opens and lists no courses');
    if (caps.length === 0 && !(await page.evaluate(() => /courses/i.test(document.body.innerText)))) throw new ReadError('moved', `the page at ${at} is not the course catalog`);
    throw new ReadError('changed', 'the page opens but no course could be found on it');
  }
  const movedTo = new URL(at).origin + new URL(at).pathname !== new URL(url).origin + new URL(url).pathname ? at.split('?')[0] : null;
  if (movedTo) log('NOTE: the catalog address now leads to', movedTo);

  const post = async (c, body) => {
    const headers = Object.fromEntries(Object.entries(c.headers).filter(([k]) => /^(x-|outsystems|content-type|accept$)/i.test(k)));
    for (let a = 0; ; a++) {
      const out = await page.evaluate(async ([u, h, b, ms]) => {
        const r = await fetch(u, { method: 'POST', headers: h, body: b, credentials: 'include', signal: AbortSignal.timeout(ms) });
        return { status: r.status, text: await r.text() };
      }, [c.url, headers, JSON.stringify(body), cfg.requestMs]).catch((e) => ({ status: 0, text: e.message }));
      const j = out.status === 200 ? parse(out.text) : null;
      if (j && !j.exception) return j;
      if (a + 1 >= cfg.attempts) throw new ReadError(out.status === 0 ? 'timeout' : out.status >= 500 ? 'down' : 'changed', j?.exception ? JSON.stringify(j.exception).slice(0, 200) : `the course request answered ${out.status || 'nothing'}`);
      await page.waitForTimeout(Math.min(2000, cfg.retryMs) * (a + 1));
    }
  };

  // The site's own term menu lists every published term, so a new one is picked up as soon as it appears there.
  let terms = [];
  for (const t = Date.now(); !terms.length && Date.now() - t < cfg.waitMs / 4;) {
    terms = caps.filter((c) => c.status === 200 && !findCourses(c.json)).map((c) => findTerms(c.json)).sort((a, b) => b.length - a.length)[0] ?? [];
    if (!terms.length) await page.waitForTimeout(100);
  }

  /** Layers one and two: replay the page's own request. Returns {courses, how, declared}. */
  async function viaApi(term) {
    if (!cat) throw new ReadError('changed', 'the course request was not found');
    let rows = [], total = null;
    for (let p = 0; p < 100; p++) {
      const j = await post(cat, forTerm(cat.req, term, rows.length, 3000)), got = findCourses(j) ?? [];
      total = declared(j) ?? total;
      const fresh = got.filter((g) => !rows.some((r) => JSON.stringify(r) === JSON.stringify(g)));
      rows = rows.concat(fresh);
      if (!fresh.length || total == null || rows.length >= total) break;
    }
    const code = rows.map(termOf).find(Boolean);
    if (code && code !== term.code) throw new ReadError('changed', `asked for ${term.label} and got term ${code}`);
    if (total != null && rows.length < total) throw new ReadError('partial', `${term.label}: ${rows.length} of ${total} courses`);
    try { const courses = rows.map(strictCourse); if (courses.every((c) => c.crn && c.title)) return { courses, how: 'api' }; } catch {}
    return { courses: rows.map(looseCourse), how: 'shape' };
  }

  /** Layer three: read the cards on the page, one page at a time. Only the term on screen can be read. */
  async function viaPage(prevOf) {
    await page.locator('select').filter({ hasText: /50 per page/ }).first().selectOption({ label: '50 per page' }, { timeout: 2000 }).catch(() => {});
    const seen = new Map(); let total = null, term = null;
    for (let p = 0; p < 100; p++) {
      await page.waitForTimeout(cfg.waitMs > 10000 ? 1500 : 50);
      const look = () => page.evaluate(() => {
        const crn = (a) => new URL(a.href, location.href).search.match(/CRN=(\d+)/i)?.[1], links = [...document.querySelectorAll('a[href*="CRN=" i]')];
        return { text: document.body.innerText, cards: links.map((a) => {
          let el = a; while (el.parentElement && new Set([...el.parentElement.querySelectorAll('a[href*="CRN=" i]')].map(crn)).size === 1) el = el.parentElement;
          return { crn: crn(a), term: a.href.match(/TermCode=(\d{6})/i)?.[1], title: a.innerText, text: el.innerText };
        }) };
      });
      // Cards fill in bit by bit: read until two looks are the same.
      let got = await look();
      for (let k = 0; k < 20; k++) { await page.waitForTimeout(cfg.waitMs > 10000 ? 500 : 50); const again = await look(), same = JSON.stringify(again) === JSON.stringify(got); got = again; if (same) break; }
      total = +(got.text.match(/\bof\s+(\d+)\s+items/i)?.[1] ?? 0) || total;
      const before = seen.size;
      for (const c of got.cards) if (c.crn && c.title.trim() && !seen.has(c.crn)) { term ??= c.term; seen.set(c.crn, c); }
      if (total ? seen.size >= total : seen.size === before) break;
      const next = page.locator('button[aria-label*="next" i], a[aria-label*="next" i]').first();
      if (!(await next.count()) || (await next.isDisabled())) break;
      const first = got.cards[0]?.crn;
      await next.click();
      await page.waitForFunction((f) => document.querySelector('a[href*="CRN=" i]')?.href.match(/CRN=(\d+)/i)?.[1] !== f, first, { timeout: cfg.waitMs / 2 }).catch(() => {});
    }
    if (!seen.size || !term) throw new ReadError('changed', 'the course cards on the page could not be read');
    if (total && seen.size < total) throw new ReadError('partial', `${seen.size} of ${total} courses on the page`);
    const old = new Map(((await prevOf(term))?.courses ?? []).map((c) => [c.crn, c]));
    return { term, how: 'page', courses: [...seen.values()].map((c) => cardToCourse(c, old.get(c.crn))) };
  }

  let ex;
  async function exams(term) {
    ex ??= (async () => {
      await page.getByText('Exams', { exact: true }).first().click({ timeout: cfg.examMs });
      const find = async (pred, what) => { for (const t = Date.now(); Date.now() - t < cfg.examMs;) { const c = caps.findLast(pred); if (c) return c; await page.waitForTimeout(100); } throw new ReadError('exams', `${what} did not appear`); };
      const list = await find((c) => c.status === 200 && c.req && (/exams$/i.test(c.url) ? c.json : /exams/i.test(c.url) && idsIn(c.json)), 'the exam list');
      // A new term has no exams yet, so the page never asks for a detail. Then only terms without exams can be read.
      const det = idsIn(list.json) ? await find((c) => c.status === 200 && c.req && /ExamId/i.test(c.req) && looseExam(c.json), 'an exam detail') : null;
      return { det, list };
    })();
    const { det, list } = await ex, j = await post(list, forTerm(list.req, term, 0, 1000)), ids = idsIn(j) ?? [];
    const total = declared(j); if (total != null && ids.length < total) throw new ReadError('exams', `${ids.length} of ${total} exams`);
    if (ids.length && !det) throw new ReadError('exams', 'the page shows a term without exams, so other terms were not read');
    return pool(ids, 6, async (id) => {
      const b = JSON.parse(det.req);
      (function walk(o) { for (const [k, v] of Object.entries(o)) if (/^exam_?id$/i.test(k)) o[k] = typeof v === 'number' ? +id : String(id); else if (v && typeof v === 'object') walk(v); })(b);
      const e = looseExam(await post(det, b)); if (!e) throw new ReadError('exams', 'an exam record changed shape');
      return e;
    });
  }

  /** The exam of one course, from the course's own page: the catalog's exam list leaves out "Exam and Paper Required" classes. null: none posted. */
  async function examOf(term, crn) {
    const p = await page.context().browser().newPage(); let got;
    p.on('response', async (r) => {
      const name = new URL(r.url()).pathname.split('/').pop(); if (!/exam/i.test(name) || /type/i.test(name) || r.status() !== 200) return;
      const j = parse(await r.text().catch(() => '')); if ([...arrays(j)].length) got = looseExam(j, crn) ?? got ?? null;
    });
    try {
      await p.goto(new URL(`/CourseDetailPage?TermCode=${term.code}&CRN=${crn}`, at).href, { waitUntil: 'domcontentloaded', timeout: cfg.openMs });
      for (const t = Date.now(); got === undefined && Date.now() - t < cfg.examMs;) await p.waitForTimeout(100);
      if (got === undefined) throw new ReadError('exams', `the page of course ${crn} shows no exam record`);
      return got;
    } finally { await p.close().catch(() => {}); }
  }

  /** The "Change Log" tab: the page's own request for it, replayed for each term. Returns [{term, rows, total}]. */
  async function changeLog(list) {
    const from = caps.length, isLog = (c) => c.status === 200 && c.req && c.json && (findLog(c.json) || /change_?logs?/i.test(c.url)); let cap;
    await page.getByText(/^\s*change log\s*$/i).first().click({ timeout: cfg.examMs }).catch(() => { throw new ReadError('log', 'the Change Log tab was not found'); });
    for (const t = Date.now(); !cap && Date.now() - t < cfg.examMs;) { cap = caps.slice(from).findLast(isLog); if (!cap) await page.waitForTimeout(100); }
    if (!cap) throw new ReadError('log', 'the Change Log tab opens, but its list did not arrive');
    const out = [];
    for (const term of list) {
      let rows = [], total = null;
      for (let p = 0; p < 20; p++) {
        const j = await post(cap, forTerm(cap.req, term, rows.length, 3000)), got = findLog(j); total = declared(j) ?? total;
        if (!got && !rows.length && (total || !isEmptyList(j))) throw new ReadError('log', 'the answer does not look like a change log');
        const had = new Set(rows.map((r) => JSON.stringify(r))), fresh = (got ?? []).filter((r) => !had.has(JSON.stringify(r)));
        rows = rows.concat(fresh); if (!fresh.length || total == null || rows.length >= total) break;
      }
      out.push({ term, rows: rows.map(logEntry), total });
    }
    return out;
  }

  function notice() {
    for (const c of caps) for (const a of arrays(c.json)) for (const r of a) {
      const b = r?.BannerMessages; if (!b) continue;
      const text = String(b.NonLoggedMessage ?? '').replace(/<[^>]*>/g, ' ').replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&').replace(/\s+/g, ' ').trim().slice(0, 500);
      return b.NonLoggedIsToShowMessage && text ? { text, from: b.NonLoggedStartDatetime, to: b.NonLoggedEndDateTime } : null;
    }
    return undefined; // not read: keep the stored one
  }
  return { page, terms, movedTo, hasApi: !!cat, viaApi, viaPage, exams, examOf, changeLog, notice };
}
const idsIn = (j) => { for (const a of arrays(j)) if (a.length && a.every((x) => /^\d+$/.test(String(x)))) return a; return null; };

const DAYS = /^(Mon|Tues|Wednes|Thurs|Fri|Satur|Sun)day$/;
const ENROLL = /^(Open Enrollment|Limited Enrollment|Faculty Permission|Clinic\/Practicum)$/;
/** Text of one card on the page -> a course row. What the card does not show comes from the stored row, if any. */
export function cardToCourse({ crn, title, text }, old) {
  const lines = text.split('\n').map((l) => l.replace(/\s+/g, ' ').trim()).filter(Boolean), t = title.replace(/\s+/g, ' ').trim();
  const h24 = (s) => { const [, h, m, ap] = s.match(/(\d+):(\d+) ?([AP]M)/i); return `${String((+h % 12) + (/p/i.test(ap) ? 12 : 0)).padStart(2, '0')}:${m}`; };
  const c = { crn, num: '', sec: '', title: t, instructors: '', uLo: NaN, uHi: 0, enroll: '', evalType: '', reqs: [], meets: [] };
  let day = '';
  for (const l of lines) {
    let m;
    if (l === t) continue;
    if ((m = l.match(/^([A-Z]?\d{4,6}[A-Z]?)-(\w{1,4})$/))) [, c.num, c.sec] = m;
    else if ((m = l.match(/^([\d.]+)(?: ?(?:or|to|-|–) ?([\d.]+))? units?$/i))) { c.uLo = +m[1]; c.uHi = +(m[2] ?? 0); }
    else if (DAYS.test(l)) day = l;
    else if ((m = l.match(/^(\d+:\d+ [AP]M) ?[-–] ?(\d+:\d+ [AP]M)$/i))) c.meets.push({ day, start: h24(m[1]), end: h24(m[2]) });
    else if (ENROLL.test(l)) c.enroll = l;
    else if ((m = l.match(/^Exam or Paper: ?(.*)$/i))) c.evalType = m[1] !== 'Not Applicable' ? m[1] : /^not applicable$/i.test(old?.evalType ?? '') ? old.evalType : '';
    else if (!c.num) c.instructors = l;
    else c.reqs.push(l);
  }
  const o = old ?? {};
  // A card may show only the first lines of a long list. If all it shows was already stored, keep the longer stored list.
  for (const k of ['meets', 'reqs']) if (c[k].length >= 2 && o[k]?.length > c[k].length && c[k].every((x) => o[k].some((y) => JSON.stringify(x) === JSON.stringify(y)))) c[k] = o[k];
  // A lone upper unit of 0 is how the catalog writes "no range".
  return { ...c, short: o.short ?? '', gradeMode: o.gradeMode ?? 0, honors: o.honors ?? 0, cap: o.cap ?? 0, showCap: o.showCap ?? false, wlOpen: o.wlOpen ?? false, wlMode: o.wlMode ?? '', status: 2, hidden: o.hidden ?? false, lottery: o.lottery ?? false, desc: o.desc ?? '', updated: o.updated ?? '' };
}
