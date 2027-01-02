// Opens the catalog in a browser and offers the ways to read it. Knows nothing about storage.
import { ReadError } from './causes.mjs';
import { findCourses, findTerms, looseExam, isEmptyList, arrays, declared, findLog } from './shape.mjs';
import { namesOf } from './fields.mjs';
import { linkPattern, ourCode, yaleCode } from './terms.mjs';
import { parse, pool, onYale, loginAt, idsIn, listsFrom, noticeIn, reader, openDirect, versionIn, writeDown, worthSaving, usable, refused } from './direct.mjs';
export { pool };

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
      if (last.cause === 'blocked') throw (cfg.blocked = last);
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
  if (!loginAt(page.url()) && refused(status, await page.content().catch(() => ''))) throw new ReadError('blocked', `the catalog answered with ${status === 200 ? 'a robot check' : `error ${status}`}`);
  if (status >= 500) throw new ReadError('down', `the catalog answered with error ${status}`);
  const domCards = () => page.evaluate(() => document.querySelectorAll('a[href*="CRN=" i]').length).catch(() => 0);
  const login = async () => loginAt(page.url()) || !!(await page.locator('input[type=password]').count().catch(() => 0));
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
  // The term on screen can be empty while others are not. The same request then asks for those.
  if (!cat && !cards && !pageOnly && status < 400) cat = caps.findLast((c) => c.status === 200 && c.req && /courses(?!tatus)/i.test(c.url.split('/').pop()) && isEmptyList(c.json) && !findTerms(c.json).length && /term/i.test(c.req)) ?? cat;
  const at = page.url();
  if (!onYale(at, cfg.allowedHosts)) throw new ReadError('moved', `the catalog address now leads outside Yale, to ${new URL(at).host}`);
  if (!cat && !cards) {
    if (status >= 400) throw new ReadError('moved', `the catalog address answers with error ${status}`);
    if (caps.some((c) => c.status >= 500)) throw new ReadError('down', 'the page opens but its course list answers with an error');
    if (caps.some((c) => /courses(?!tatus)/i.test(c.url.split('/').pop()) && isEmptyList(c.json) && !declared(c.json))) throw new ReadError('empty', 'the page opens and lists no courses');
    if (caps.length === 0 && !(await page.evaluate(() => /courses/i.test(document.body.innerText)))) throw new ReadError('moved', `the page at ${at} is not the course catalog`);
    throw new ReadError('changed', 'the page opens but no course could be found on it');
  }
  const movedTo = new URL(at).origin + new URL(at).pathname !== new URL(url).origin + new URL(url).pathname ? at.split('?')[0] : null;
  if (movedTo) log('NOTE: the catalog address now leads to', movedTo);

  const send = (c, body) => page.evaluate(async ([u, h, b, ms]) => {
    const r = await fetch(u, { method: 'POST', headers: h, body: b, credentials: 'include', signal: AbortSignal.timeout(ms) });
    return { status: r.status, text: await r.text() };
  }, [c.url, Object.fromEntries(Object.entries(c.headers).filter(([k]) => /^(x-|outsystems|content-type|accept$)/i.test(k))), body, cfg.requestMs]);

  // The site's own term menu lists every published term, so a new one is picked up as soon as it appears there.
  let terms = [];
  for (const t = Date.now(); !terms.length && Date.now() - t < cfg.waitMs / 4;) {
    terms = caps.filter((c) => c.status === 200 && !findCourses(c.json)).map((c) => findTerms(c.json)).sort((a, b) => b.length - a.length)[0] ?? [];
    if (!terms.length) await page.waitForTimeout(100);
  }

  // So do the lists of what its numbers mean, which arrive with the menu.
  for (const t = Date.now(); cat && Object.keys(listsFrom(caps)).length < 5 && Date.now() - t < Math.min(5000, cfg.waitMs / 8);) await page.waitForTimeout(100);

  /** Layer three: read the cards on the page, one page at a time. Only the term on screen can be read. */
  async function viaPage(prevOf) {
    await page.locator('select').filter({ hasText: /50 per page/ }).first().selectOption({ label: '50 per page' }, { timeout: 2000 }).catch(() => {});
    const seen = new Map(); let total = null, term = null, still = 0;
    for (let p = 0; p < 100; p++) {
      await page.waitForTimeout(cfg.waitMs > 10000 ? 1500 : 50);
      const look = () => page.evaluate(() => {
        const crn = (a) => new URL(a.href, location.href).search.match(/CRN=(\d+)/i)?.[1], links = [...document.querySelectorAll('a[href*="CRN=" i]')];
        return { text: document.body.innerText, cards: links.map((a) => {
          let el = a; while (el.parentElement && new Set([...el.parentElement.querySelectorAll('a[href*="CRN=" i]')].map(crn)).size === 1) el = el.parentElement;
          return { crn: crn(a), term: decodeURIComponent(a.href.match(/TermCode=([^&#]+)/i)?.[1] ?? ''), title: a.innerText, text: el.innerText };
        }) };
      });
      // Cards fill in bit by bit: read until two looks are the same.
      let got = await look();
      for (let k = 0; k < 20; k++) { await page.waitForTimeout(cfg.waitMs > 10000 ? 500 : 50); const again = await look(), same = JSON.stringify(again) === JSON.stringify(got); got = again; if (same) break; }
      total = +(got.text.match(/\bof\s+(\d+)\s+items/i)?.[1] ?? 0) || total;
      const before = seen.size;
      for (const c of got.cards) if (c.crn && c.title.trim() && !seen.has(c.crn)) { term ||= c.term; seen.set(c.crn, c); }
      still = seen.size === before ? still + 1 : 0; if (total ? seen.size >= total || still > 1 : still) break;
      const next = page.locator('button[aria-label*="next" i], a[aria-label*="next" i]').first();
      if (!(await next.count()) || (await next.isDisabled())) break;
      const first = got.cards[0]?.crn;
      await next.click();
      await page.waitForFunction((f) => document.querySelector('a[href*="CRN=" i]')?.href.match(/CRN=(\d+)/i)?.[1] !== f, first, { timeout: cfg.waitMs / 2 }).catch(() => {});
    }
    const ours = ourCode(term, terms) ?? (/^20\d\d0[1-3]$/.test(term ?? '') ? term : null); // ours, or none we know
    if (!seen.size || !ours) throw new ReadError('changed', 'the course cards on the page could not be read');
    if (total && seen.size < total) throw new ReadError('partial', `${seen.size} of ${total} courses on the page`);
    const old = new Map(((await prevOf(ours))?.courses ?? []).map((c) => [c.crn, c]));
    return { term: ours, how: 'page', courses: [...seen.values()].map((c) => cardToCourse(c, old.get(c.crn), cfg.known)) };
  }

  const fromRecipe = (like, r) => { const b = parse(r?.body), v = parse(like.req)?.versionInfo; return b && typeof r.path === 'string' ? { url: new URL(r.path, like.url).href, headers: like.headers, req: JSON.stringify({ ...(v ? { versionInfo: { ...v, apiVersion: r.api } } : {}), ...b }) } : null; };
  /** A request of an earlier run, with the version that the catalog's scripts give it today. */
  async function current(c) {
    if (!c) return c; const b = parse(c.req), path = new URL(c.url).pathname, base = path.split('/screenservices/')[0], file = path.split('/screenservices/')[1]?.split('/').slice(0, -1).join('.') + '.mvc.js';
    const src = await page.evaluate(async (u) => { const r = await fetch(u, { signal: AbortSignal.timeout(15000) }); return r.ok ? r.text() : ''; }, new URL(`${base}/scripts/${file}`, at).href).catch(() => ''), api = versionIn(src, path);
    return api && b?.versionInfo ? { ...c, req: JSON.stringify({ ...b, versionInfo: { ...b.versionInfo, apiVersion: api } }) } : c;
  }
  let ex; const used = { courses: cat }; // the requests this run found, for reading without a browser
  const examRequests = () => (ex ??= (async () => {
    await page.getByText('Exams', { exact: true }).first().click({ timeout: cfg.examMs });
    const find = async (pred, what) => { for (const t = Date.now(); Date.now() - t < cfg.examMs;) { const c = caps.findLast(pred); if (c) return c; await page.waitForTimeout(100); } throw new ReadError('exams', `${what} did not appear`); };
    const list = await find((c) => c.status === 200 && c.req && (/exams$/i.test(c.url) ? c.json : /exams/i.test(c.url) && idsIn(c.json)), 'the exam list');
    // A new term has no exams yet, so the page never asks for a detail. An earlier run wrote that request down.
    const det = idsIn(list.json) ? await find((c) => c.status === 200 && c.req && /ExamId/i.test(c.req) && looseExam(c.json), 'an exam detail') : await current(fromRecipe(list, cfg.recipes?.requests?.exam));
    used.exams = list; if (det) used.exam = det;
    return { det, list };
  })());

  /** The exam of one course, from the course's own page: the catalog's exam list leaves out "Exam and Paper Required" classes. null: none posted. */
  async function examOf(term, crn) {
    const p = await page.context().browser().newPage(); let got;
    p.on('response', async (r) => {
      const name = new URL(r.url()).pathname.split('/').pop(); if (!/exam/i.test(name) || /type/i.test(name) || r.status() !== 200) return;
      const j = parse(await r.text().catch(() => '')); if (![...arrays(j)].length) return; got = looseExam(j, crn) ?? got ?? null; if (got) used.examOf = { url: r.url(), req: r.request().postData() };
    });
    try {
      await p.goto(new URL(`/CourseDetailPage?TermCode=${encodeURIComponent(yaleCode(term))}&CRN=${crn}`, at).href, { waitUntil: 'domcontentloaded', timeout: cfg.openMs });
      for (const t = Date.now(); got === undefined && Date.now() - t < cfg.examMs;) await p.waitForTimeout(100);
      if (got === undefined) throw new ReadError('exams', `the page of course ${crn} shows no exam record`);
      return got;
    } finally { await p.close().catch(() => {}); }
  }

  /** The page's own request for its "Change Log" tab. */
  async function logRequest() {
    const from = caps.length, isLog = (c) => c.status === 200 && c.req && c.json && (findLog(c.json) || /change_?logs?/i.test(c.url)); let cap;
    await page.getByText(/^\s*change log\s*$/i).first().click({ timeout: cfg.examMs }).catch(() => { throw new ReadError('log', 'the Change Log tab was not found'); });
    for (const t = Date.now(); !cap && Date.now() - t < cfg.examMs;) { cap = caps.slice(from).findLast(isLog); if (!cap) await page.waitForTimeout(100); }
    if (!cap) throw new ReadError('log', 'the Change Log tab opens, but its list did not arrive');
    return (used.log = cap);
  }
  /** The address of a class's page, as the cards on screen link to it: a pattern, or null. */
  const hrefs = () => page.evaluate(() => [...document.querySelectorAll('a[href*="CRN=" i]')].map((a) => a.href)).catch(() => []);
  let pattern = null; const link = async () => (pattern ??= linkPattern(await hrefs()));
  const { viaApi, exams, changeLog } = reader({ send, cfg, log, cat, need: { exams: examRequests, log: logRequest } });
  const recipes = (old, now) => { const u = pattern && new URL(pattern.replace(/[{}]/g, '_')); return cat ? writeDown({ used, caps, old, now, link: u && pattern.slice(u.origin.length) }) : null; };
  return { page, terms, movedTo, hasApi: !!cat, viaApi, viaPage, exams, examOf, changeLog, notice: () => noticeIn(caps), lists: () => listsFrom(caps), link, recipes };
}

const WEEK = 7 * 864e5, DAY = 864e5;
/**
 * Opens the catalog in the best way there is. Plain requests go first. The browser steps in when they fail, writes the requests down
 * again, and has its turn once a week in any case, so that neither way breaks unnoticed. launch() -> a browser.
 * Adds to openCatalog's answer: how, notes, ways(term, stored, screen?) -> readings to try in turn, recipes() -> what to save or null, close().
 * CATALOG_FORCE (to try one way alone): direct, browser, or page.
 */
export async function openSite({ cfg, log, recipes: old = null, launch, now = Date.now() }) {
  const force = process.env.CATALOG_FORCE, notes = [], short = (e) => e.message.split('\n')[0].slice(0, 200); let browser = null, opening = null, full = null, tried = old?.tried, failed = old?.failed ?? null, closed = false;
  // A page whose script never yields would hold the run until it is stopped from outside, and the next run as well.
  // All its work in one run shares one limit. do: a function, so that nothing more is asked of it once the time is up.
  let until = null, stuck = false;
  const inTime = (work) => {
    until ??= Date.now() + (cfg.browserMs ?? 300000); const late = () => { stuck = true; return new ReadError('timeout', 'the browser did not finish in time'); }, left = until - Date.now(); let t;
    return stuck || left <= 0 ? Promise.reject(late()) : Promise.race([work(), new Promise((_, no) => { t = setTimeout(() => no(late()), left); })]).finally(() => clearTimeout(t));
  };
  const byBrowser = async () => { if (cfg.blocked) throw cfg.blocked; return open(); }, open = () => (opening ??= (async () => {
    if (closed) throw new ReadError('unknown', 'the run is over');
    try { browser = await launch(); } catch (e) { throw Object.assign(new ReadError('unknown', `the browser could not be started: ${short(e)}`), { missing: true }); }
    return (full = await inTime(() => openCatalog(browser, cfg, log)));
  })());
  const close = async () => { closed = true; await opening?.catch(() => {}); let t; await Promise.race([browser?.close().catch(() => {}), new Promise((r) => { t = setTimeout(r, 10000); })]); clearTimeout(t); };
  // Plain requests are good when they can read a course list. Each list is asked for once.
  const direct = async (refresh) => {
    const d = await openDirect({ cfg, recipes: old, log, refresh }), ask = d.viaApi, asked = new Map();
    d.viaApi = (t) => { if (!asked.has(t.code)) asked.set(t.code, ask(t)); return asked.get(t.code); };
    await d.viaApi(d.terms[0]); return d;
  }, can = usable(old) && force !== 'browser' && force !== 'page';
  const since = (d) => { const x = now - Date.parse(d); return x >= 0 ? x : Infinity; }, due = since(old?.at) >= WEEK && since(tried) >= DAY;
  let site = null, no = null, how;
  try {
    if (can && !due) site = await direct(false).catch((e) => { no = e; return null; });
    if (!site && force === 'direct') site = await direct(true);
    how = site ? 'direct' : 'browser';
    if (!site) {
      let bad = null; site = await byBrowser().catch((e) => { bad = e; return null; });
      if (cfg.blocked) throw cfg.blocked;
      if (can && !site?.hasApi) { // no browser, or the page can no longer be read in it: go on without, even if the requests have a new version
        const d = await direct(true).catch((e) => { no = e; return null; }); if (d) { site = d; how = 'direct'; }
      }
      if (!site && cfg.blocked) throw cfg.blocked;
      if (!site) throw bad.missing && no ? no : bad;
      if (how === 'direct') { tried = new Date(now).toISOString(); if (bad && ['moved', 'login', 'changed', 'empty'].includes(bad.cause)) failed = { cause: bad.cause, detail: short(bad), since: failed?.since ?? tried }; else if (bad?.missing) failed = null; notes.push(`The catalog was read with plain requests. Reading with a browser failed${bad ? `: ${short(bad)}` : ' to find the course list'}.`); }
      else if (no) notes.push(`The catalog was read with a browser. Plain requests failed: ${short(no)}.`);
    }
  } catch (e) { await close(); throw e; }
  if (how === 'browser') failed = null;
  log('reading', how === 'direct' ? 'with plain requests' : 'with a browser');
  const other = (f) => async (...a) => { const b = await byBrowser(); return inTime(() => b[f](...a)); };
  // A plain request that fails is tried again in the browser.
  const either = (f) => async (...a) => { try { return await site[f](...a); } catch (e) { log(`${f} without a browser:`, short(e)); const b = await byBrowser().catch(() => { throw e; }); const out = await inTime(() => b[f](...a)); const n = `Plain requests failed (${short(e)}), so the browser was used.`; if (!e.unlearned && !notes.includes(n)) notes.push(n); return out; } };
  const recipes = () => {
    if (stuck) tried = new Date(now).toISOString(); // its next turn is tomorrow
    const r = stuck ? (old ? { ...old, tried } : null) : full?.hasApi ? full.recipes(old, now) : how === 'direct' ? { ...site.recipes(), ...(tried ? { tried } : {}), failed: failed ?? undefined } : null;
    return worthSaving(old, r) ? r : null;
  };
  if (how === 'browser') {
    // A browser that stops answering halfway: plain requests do the rest.
    let plain = null; const instead = () => (plain ??= openDirect({ cfg, recipes: old, log, refresh: true })), slow = 'The browser stopped answering, so plain requests were used.';
    const safe = (f) => async (...a) => { try { return await inTime(() => site[f](...a)); } catch (e) { if (!stuck || !can) throw e; if (!notes.includes(slow)) notes.push(slow); return (await instead())[f](...a); } };
    const screen_ = (stored) => inTime(() => site.viaPage(stored));
    return { ...site, how, notes, recipes, close, failed, viaPage: screen_, exams: safe('exams'), examOf: safe('examOf'), changeLog: safe('changeLog'), link: () => inTime(() => site.link()), ways: (t, stored, screen = () => screen_(stored)) => (site.hasApi ? [() => safe('viaApi')(t), screen] : [screen]) };
  }
  return { ...site, how, notes, recipes, close, failed, viaPage: other('viaPage'), exams: either('exams'), examOf: either('examOf'), changeLog: either('changeLog'), ways: (t, stored, screen = () => other('viaPage')(stored)) => [() => site.viaApi(t), () => other('viaApi')(t), screen] };
}

const DAYS = /^(Mon|Tues|Wednes|Thurs|Fri|Satur|Sun)day$/;
const ENROLL = /^(Open Enrollment|Limited Enrollment|Faculty Permission|Clinic\/Practicum)$/;
/** Text of one card on the page -> a course row. What the card does not show comes from the stored row, if any. */
export function cardToCourse({ crn, title, text }, old, known) {
  const lines = text.split('\n').map((l) => l.replace(/\s+/g, ' ').trim()).filter(Boolean), t = title.replace(/\s+/g, ' ').trim();
  const h24 = (s) => { const [, h, m, ap] = s.match(/(\d+):(\d+) ?([AP]M)/i); return `${String((+h % 12) + (/p/i.test(ap) ? 12 : 0)).padStart(2, '0')}:${m}`; };
  const c = { crn, num: '', sec: '', title: t, instructors: '', uLo: undefined, uHi: 0, enroll: '', evalType: '', reqs: [], meets: [] };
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
    else if (!c.num) c.instructors = namesOf(l, known);
    else c.reqs.push(l);
  }
  const o = old ?? {};
  // A card may show only the first lines of a long list. If all it shows was already stored, keep the longer stored list.
  for (const k of ['meets', 'reqs']) if (c[k].length >= 2 && o[k]?.length > c[k].length && c[k].every((x) => o[k].some((y) => JSON.stringify(x) === JSON.stringify(y)))) c[k] = o[k];
  // A lone upper unit of 0 is how the catalog writes "no range".
  return { ...c, short: o.short ?? '', gradeMode: o.gradeMode ?? 0, honors: o.honors ?? 0, cap: o.cap ?? 0, showCap: o.showCap ?? false, wlOpen: o.wlOpen ?? false, wlMode: o.wlMode ?? '', status: 2, hidden: o.hidden ?? false, lottery: o.lottery ?? false, desc: o.desc ?? '', updated: o.updated ?? '' };
}
