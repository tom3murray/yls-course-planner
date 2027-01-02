// A scratch copy of the site's data, and the real reader run against the stand-in catalog WITHOUT Chrome, so that many
// alterations can be tried in a minute. Only the browser is replaced: scrape.mjs, page.mjs, build and integrity check are the real ones.
import { execFile } from 'node:child_process';
import { createServer } from 'node:http';
import { mkdtemp, mkdir, copyFile, writeFile, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import * as fake from './server.mjs';

// The altered catalogs are of 2027, and so is the day these tests run on, whenever that is. The programs they start get it from YLS_SHIFT.
if (!process.env.YLS_SHIFT) await import('../clock.mjs');
/** Stands in for Playwright's browser: opens the address, makes the requests the catalog's page makes, and nothing else. */
export async function launch() {
  const browser = { async newPage() { return page(); }, async close() {} };
  const page = () => {
    let at = '', id = '0'; const heard = [], wait = (ms) => new Promise((r) => setTimeout(r, Math.min(ms, 25)));
    const ask = async (name, variables, body) => {
      const url = new URL(name.startsWith('/') ? name : '/screenservices/YLSCourses/MainFlow/Courses/' + name, at).href, req = JSON.stringify({ versionInfo: { moduleVersion: 'module1', apiVersion: fake.apiOf(name.split('/').pop(), '1') }, ...body, ...(body ? {} : { viewName: 'MainFlow.Courses', screenData: { variables } }) }), headers = { 'content-type': 'application/json', 'x-csrftoken': 't' };
      const r = await fetch(url, { method: 'POST', headers, body: req }), text = await r.text();
      for (const f of heard) await f({ url: () => url, status: () => r.status, text: async () => text, request: () => ({ resourceType: () => 'fetch', method: () => 'POST', postData: () => req, allHeaders: async () => headers, headers: () => headers }) });
      try { return JSON.parse(text); } catch { return null; }
    };
    const vars = (s) => ({ Filter: { TermId: id, SearchText: '' }, CalendarFilter: { TermId: id }, List_TermId: { List: [id] }, AuxTermsList: `,${id},`, StartIndex: s, MaxRecords: 10 });
    const click = async (what) => {
      if (/change/i.test(what)) return void ask('DataActionGetChangeLogs', vars(0)).catch(() => {});
      if (/exams/i.test(what)) return void ask('DataActionGetExams', vars(0)).then((j) => { for (const x of j.data.OuputExamIds.ExamId.List.slice(0, 3)) ask('ScreenDataSetGetExamById', { ExamId: String(x) }).catch(() => {}); }).catch(() => {});
    };
    const none = { count: async () => 0, first: () => none, filter: () => none, click: async () => { throw new Error('not there'); }, selectOption: async () => { throw new Error('not there'); }, isDisabled: async () => true };
    return {
      on: (what, f) => { if (what === 'response') heard.push(f); }, off() {}, url: () => at, context: () => ({ browser: () => browser }), close: async () => {}, waitForTimeout: wait, waitForFunction: async () => {}, title: async () => 'Courses', content: async () => 'OutSystems', locator: () => none,
      async goto(url) {
        const r = await fetch(url, { signal: AbortSignal.timeout(1500) }), html = await r.text(); at = r.url;
        const crn = new URL(at).searchParams;
        if (/CourseDetailPage/i.test(at)) ask('/screenservices/YLSCourses_CW/Blocks/CourseDetailOverview/ScreenDataSetGetExamsByCourseId', null, { screenData: { variables: { Course: `${crn.get('TermCode')}-${crn.get('CRN')}` } } }).catch(() => {});
        else if (r.ok) { id = html.match(/Filter: \{ TermId: '(\d+)'/)?.[1] ?? '0'; for (const n of Object.keys(fake.LISTS ?? {})) ask(n, vars(0)).catch(() => {}); ask('ScreenDataSetDropdown_GetTerms', vars(0)).catch(() => {}); ask('DataActionGetCoursesPerTerm', vars(0)).catch(() => {}); }
        return { status: () => r.status };
      },
      getByText: (t) => ({ first: () => ({ click: () => click(String(t)) }) }),
      evaluate: async (f, x) => f(x), // the page's own functions only fetch; those that look at the page fail here, as on a page without cards
    };
  };
  return browser;
}

const root = fileURLToPath(new URL('../../', import.meta.url)), base = JSON.parse(await readFile(process.env.CHAOS_CATALOG ?? new URL('catalog.json', import.meta.url), 'utf8')), config = JSON.parse(await readFile(join(root, 'scraper/config.json'), 'utf8'));
const hook = 'data:text/javascript,' + encodeURIComponent(`import { registerHooks } from 'node:module'; registerHooks({ resolve: (s, c, next) => (/(^|\\/)browser\\.mjs$/.test(s) ? { url: ${JSON.stringify(import.meta.url)}, shortCircuit: true } : next(s, c)) });`);
// The clock of a run can be moved: YLS_SHIFT is in milliseconds.
const today = Date.now() - Object.getPrototypeOf(Date).now();
export const shifted = (shift = 0) => String(Math.round(today + shift));
export const clock = 'data:text/javascript,' + encodeURIComponent('const R = Date, d = +process.env.YLS_SHIFT || 0; if (d) globalThis.Date = class extends R { constructor(...a) { a.length ? super(...a) : super(R.now() + d); } static now() { return R.now() + d; } };');
// The reader can be stopped dead just before it saves its n-th file: YLS_STOP.
const stop = 'data:text/javascript,' + encodeURIComponent("import fs from 'node:fs/promises'; import { syncBuiltinESMExports } from 'node:module'; const r = fs.rename; let n = 0; fs.rename = async (a, b) => { if (++n === +process.env.YLS_STOP) process.kill(process.pid, 'SIGKILL'); return r(a, b); }; syncBuiltinESMExports();");
export const OLD = '2026-12-01T00:00:00.000Z', T = '202701';
export const copy = () => structuredClone(base);

/** In front of the stand-in catalog: tap(request name, answer, request body) may alter any answer. */
async function tapped(upstream, tap) {
  const srv = createServer(async (q, s) => {
    let raw = ''; for await (const c of q) raw += c;
    try {
      const r = await fetch(new URL(q.url, upstream), { method: q.method, body: q.method === 'POST' ? raw : undefined, redirect: 'manual' }); let text = await r.text();
      if (q.method === 'POST' && r.ok) { const j = JSON.parse(text), name = q.url.split('/').pop(), out = tap(name, j, JSON.parse(raw).screenData?.variables); text = typeof out === 'string' ? out : JSON.stringify(out ?? j); }
      s.writeHead(r.status, { 'content-type': r.headers.get('content-type') ?? 'application/json' }); s.end(text);
    } catch { s.destroy(); }
  });
  await new Promise((r) => srv.listen(0, '127.0.0.1', r));
  return { url: `http://127.0.0.1:${srv.address().port}/`, stop: () => new Promise((r) => { srv.closeAllConnections(); srv.close(r); }) };
}

const run = (file, env, pre = [], args = []) => new Promise((done) => execFile(process.execPath, [...pre, '--import', clock, join(root, file), ...args], { env: { ...process.env, LAST_CHECKED: '', LAST_EXAMS: '', HTTPS_PROXY: '', https_proxy: '', ...env }, timeout: 45000, maxBuffer: 1 << 26 }, (e, out, err) => done({ code: e ? e.code ?? 99 : 0, out: out + err })));
export async function world() {
  const dir = await mkdtemp(join(tmpdir(), 'yls-mut-')), raw = join(dir, 'data/raw'), out = join(dir, 'out'), at = (f) => join(dir, f);
  await mkdir(raw, { recursive: true }); await mkdir(out);
  await copyFile(join(root, 'tests/fixtures/enrollment.json'), join(out, 'enrollment.json'));
  for (const [t, d] of Object.entries(base)) await writeFile(join(raw, t + '.json'), JSON.stringify(d));
  await writeFile(join(raw, '_status.json'), JSON.stringify({ checkedAt: OLD, parts: { courses: { at: OLD }, exams: { at: OLD } }, terms: [T, '202603', '202601'].map((code) => ({ code, label: base[code].label })) }));
  const json = async (f) => JSON.parse(await readFile(at(f), 'utf8'));
  const publish = async (shift = 0) => {
    const env = { RAW_DIR: raw, OUT_DIR: out, YLS_SHIFT: shifted(shift) }, built = await run('scripts/build-data.mjs', env); if (built.code) return { crash: 'build', out: built.out };
    const good = await run('tests/data-integrity.mjs', env); if (good.code) return { crash: 'integrity', out: good.out };
    return { core: await json('out/core.json'), desc: async (t) => json(`out/desc-${t}.json`), changes: (await json('out/changes.json')).entries };
  };
  const read = async (data, { tap, shift = 0, stopAt, accept, ...mode } = {}, more = {}) => {
    const srv = await fake.fakeCatalog(data, mode), front = tap && await tapped(srv.url, tap);
    await writeFile(at('config.json'), JSON.stringify({ ...config, urls: [(front ?? srv).url], allowedHosts: ['127.0.0.1'], probes: [], attempts: 1, retryMs: 20, openMs: 1500, waitMs: 1500, examMs: 1200, requestMs: 1500, ...more }));
    await rm(at('outcome.json'), { force: true });
    const r = await run('scraper/scrape.mjs', { DATA_DIR: at('data'), CATALOG_CONFIG: at('config.json'), OUTCOME_FILE: at('outcome.json'), CATALOG_LOCAL: '1', YLS_SHIFT: shifted(shift), YLS_STOP: String(stopAt ?? '') }, ['--import', hook, ...(stopAt ? ['--import', stop] : [])], accept ? ['--accept'] : []);
    await front?.stop(); await srv.stop();
    return { ...r, outcome: await json('outcome.json').catch(() => ({ ok: false, cause: 'died', detail: r.out.slice(-300), notes: [] })), ...(await publish(shift)), scrapeOut: r.out };
  };
  /** Time passes: whatever the reader noted down to compare with later was noted `days` earlier. */
  const wait = async (days) => {
    for (const f of ['data/pending.json']) { const t = await readFile(at(f), 'utf8').catch(() => null); if (t) await writeFile(at(f), t.replace(/"(\d{4}-\d\d-\d\dT[\d:.]+Z)"/g, (x, d) => JSON.stringify(new Date(Date.parse(d) - days * 864e5).toISOString()))); }
  };
  return { dir, at, json, read, publish, wait, end: () => rm(dir, { recursive: true, force: true }) };
}
