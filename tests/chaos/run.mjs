// What happens to the site when the YLS catalog breaks or changes?  node tests/chaos/run.mjs [filter]
// Each scenario runs the real reader against a fake catalog, builds the site data, checks it, and asserts what is published.
import assert from 'node:assert/strict';
import { execFile } from 'node:child_process';
import { mkdtemp, mkdir, copyFile, writeFile, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { fakeCatalog } from './server.mjs';

const root = fileURLToPath(new URL('../../', import.meta.url)), base = JSON.parse(await readFile(new URL('catalog.json', import.meta.url), 'utf8')), config = JSON.parse(await readFile(join(root, 'scraper/config.json'), 'utf8'));
const copy = () => structuredClone(base), T = '202701', N = base[T].courses.length;
const node = (file, env) => new Promise((done) => execFile(process.execPath, [join(root, file)], { env: { ...process.env, LAST_CHECKED: '', LAST_EXAMS: '', ...env }, timeout: 45000 }, (e, out, err) => done({ code: e ? e.code ?? 99 : 0, out: out + err })));
const OLD = '2026-12-01T00:00:00.000Z';

/** A folder holding the last good copy, and a way to read a catalog into it. */
async function world() {
  const dir = await mkdtemp(join(tmpdir(), 'yls-chaos-')), raw = join(dir, 'data/raw'), out = join(dir, 'out');
  await mkdir(raw, { recursive: true }); await mkdir(out);
  await copyFile(join(root, 'site/data/enrollment.json'), join(out, 'enrollment.json')); // public and static: no catalog read rewrites it
  for (const [t, d] of Object.entries(base)) await writeFile(join(raw, t + '.json'), JSON.stringify(d));
  const all = [T, '202603', '202601'].map((code) => ({ code, label: base[code].label }));
  await writeFile(join(raw, '_status.json'), JSON.stringify({ checkedAt: OLD, parts: { courses: { at: OLD }, exams: { at: OLD } }, terms: all }));
  const json = async (f) => JSON.parse(await readFile(join(dir, f), 'utf8'));
  const read = async (data, mode = {}, more = {}) => {
    const srv = mode.url ? { url: mode.url, stop() {} } : await fakeCatalog(data, mode);
    await writeFile(join(dir, 'config.json'), JSON.stringify({ ...config, urls: [srv.url], allowedHosts: ['127.0.0.1'], probes: [], attempts: 1, retryMs: 50, openMs: 1500, waitMs: 2500, examMs: 2000, requestMs: 2000, holdMinutes: 0, ...more }));
    const env = { DATA_DIR: join(dir, 'data'), CATALOG_CONFIG: join(dir, 'config.json'), OUTCOME_FILE: join(dir, 'outcome.json'), CATALOG_LOCAL: '1' };
    const r = await node('scraper/scrape.mjs', env); await srv.stop();
    const b = { RAW_DIR: raw, OUT_DIR: out }, built = await node('scripts/build-data.mjs', b); assert.equal(built.code, 0, built.out);
    const good = await node('tests/data-integrity.mjs', b); assert.equal(good.code, 0, good.out);
    const core = await json('out/core.json');
    return { ...r, outcome: await json('outcome.json'), core, n: (t = T) => core.offerings.filter((o) => o.t === t).length, title: (crn, t = T) => core.offerings.find((o) => o.t === t && o.crn === crn)?.title, changes: (await json('out/changes.json')).entries, status: await json('data/raw/_status.json') };
  };
  return { read, end: () => rm(dir, { recursive: true, force: true }) };
}
/** Nothing changed for readers, and the page still says when the last good read was. */
const kept = (r, cause, detail) => { assert.equal(r.outcome.cause, cause, JSON.stringify(r.outcome) + r.out); assert.notEqual(r.code, 0); if (detail) assert.match(r.outcome.detail, detail); assert.equal(r.n(), N); assert.equal(r.core.next, T); assert.equal(r.core.checkedAt, OLD); assert.equal(r.changes.length, 0); return 'last good copy kept'; };
const fine = (r) => { assert.ok(r.outcome.ok && !r.outcome.cause, JSON.stringify(r.outcome) + r.out); assert.notEqual(r.core.checkedAt, OLD); };
const deep = (o, f) => (Array.isArray(o) ? o.map((x) => deep(x, f)) : o && typeof o === 'object' ? Object.fromEntries(Object.entries(o).map(([k, v]) => [f(k), deep(v, f)])) : o);
const bump = (d, t, f) => { d[t].courses = d[t].courses.map(f).filter(Boolean); const ids = new Set(d[t].courses.map((c) => c.crn)); d[t].exams = d[t].exams.filter((e) => ids.has(e.crn)); return d; };
const term = (code, label, n) => ({ term: code, label, courses: base['202603'].courses.slice(0, n).map((c) => ({ ...c, crn: String(+c.crn + 40000) })), exams: [] });

const scenarios = {
  'normal day': async (w) => { const r = await w.read(copy()); fine(r); assert.equal(r.n(), N); assert.equal(r.changes.length, 0, JSON.stringify(r.changes[0])); assert.equal(r.status.parts.courses.how, 'api'); return 'published, no false changes'; },
  'site down': async (w) => kept(await w.read(null, { url: 'http://127.0.0.1:9/' }), 'down'),
  'timeout': async (w) => kept(await w.read(copy(), { page: () => null }), 'timeout'),
  'errors (500)': async (w) => kept(await w.read(copy(), { page: (u, send) => send(500, 'x', 'text/html') ?? null }), 'down', /500/),
  'list request fails': async (w) => kept(await w.read(copy(), { api: (u, send) => send(500, {}) ?? null }), 'down'),
  'moved to a new path': async (w) => { const r = await w.read(copy(), { page: (u, send) => (u.pathname === '/' ? send(302, '', 'text/html', { location: '/catalog/Courses' }) ?? null : undefined) }); fine(r); assert.equal(r.n(), N); assert.match(r.outcome.notes.join(), /now leads to/); return 'followed and published, note left'; },
  'page gone (404)': async (w) => kept(await w.read(copy(), { page: (u, send) => send(404, 'Not found', 'text/html') ?? null }), 'moved'),
  'login wall': async (w) => kept(await w.read(copy(), { page: (u, send) => (u.pathname === '/' ? send(302, '', 'text/html', { location: '/cas/login' }) : send(200, '<form><input type=password></form>', 'text/html')) ?? null }), 'login'),
  'empty list': async (w) => { const d = copy(); for (const t in d) { d[t].courses = []; d[t].exams = []; } return kept(await w.read(d), 'empty'); },
  'partial list': async (w) => kept(await w.read(copy(), { rows: (r, start) => (start ? [] : r.slice(0, 30)) }), 'partial', /30 of/),
  'list capped at 30 a page': async (w) => { const r = await w.read(copy(), { rows: (l) => l.slice(0, 30) }); fine(r); assert.equal(r.n(), N); assert.equal(r.changes.length, 0); return 'read page by page, published'; },
  'a third missing, twice': async (w) => {
    const d = bump(copy(), T, (c, i) => (i % 3 ? c : null)), a = await w.read(d); assert.ok(a.outcome.held); assert.equal(a.n(), N); assert.equal(a.core.checkedAt, OLD);
    const b = await w.read(d); fine(b); assert.equal(b.n(), d[T].courses.length); return 'held once, accepted on the second equal read';
  },
  'most of the list missing': async (w) => { const d = bump(copy(), T, (c, i) => (i % 4 ? null : c)); await w.read(d); return kept(await w.read(d), 'suspicious'); },
  'two courses canceled': async (w) => { const d = bump(copy(), T, (c, i) => (i === 3 ? null : i === 5 ? { ...c, status: 1 } : c)), r = await w.read(d); fine(r); assert.equal(r.n(), N - 2); assert.deepEqual(r.changes.map((e) => e.kind), ['removed', 'removed']); assert.ok(r.changes.some((e) => e.field === 'canceled')); return 'published, both reported as removed'; },
  'renamed fields': async (w) => {
    const names = { CRN: 'CourseReferenceNumber', Title: 'CourseTitle', StringOfInstructors: 'InstructorNames', LowUnits_New: 'MinUnits', HighUnits_New: 'MaxUnits', StartTime: 'BeginTime', EndTime: 'EndingTime' };
    const r = await w.read(copy(), { rows: (l) => deep(l, (k) => names[k] ?? k) }); fine(r); assert.equal(r.changes.length, 0, JSON.stringify(r.changes[0])); assert.equal(r.status.parts.courses.how, 'shape'); return 'recognized by shape, published';
  },
  'changed nesting': async (w) => { const r = await w.read(copy(), { rows: (l) => l.map((x) => ({ item: { ...x.STR_CourseInfoForCourseDetailForStudentWB } })), answer: (rows, n) => ({ result: { page: { entries: rows }, TotalCount: n } }) }); fine(r); assert.equal(r.changes.length, 0, JSON.stringify(r.changes[0])); return 'recognized by shape, published'; },
  'only the page is readable': async (w) => {
    const d = copy(); d[T].courses[0].instructors = 'Newly Named'; const r = await w.read(d, { cards: true });
    assert.equal(r.outcome.cause, 'exams', JSON.stringify(r.outcome) + r.out); assert.equal(r.n(), N); assert.deepEqual(r.changes.map((e) => e.field), ['prof']); assert.equal(r.core.examsCheckedAt, OLD); assert.notEqual(r.core.checkedAt, OLD); return 'read from the page, exam dates kept and dated';
  },
  'exams unreadable': async (w) => { const r = await w.read(copy(), { exams: false }); assert.equal(r.outcome.cause, 'exams'); assert.equal(r.core.examsCheckedAt, OLD); assert.notEqual(r.core.checkedAt, OLD); assert.ok(r.core.offerings.some((o) => o.ex)); return 'courses fresh, exam dates kept and dated'; },
  'renumbered CRNs': async (w) => { const d = copy(); for (const c of [...d[T].courses, ...d[T].exams]) c.crn = String(+c.crn + 5000); const a = await w.read(d); assert.ok(a.outcome.held); assert.equal(a.n(), N); const b = await w.read(d); fine(b); assert.ok(b.core.offerings.some((o) => o.t === T && o.crn === d[T].courses[0].crn)); return 'held once, accepted on the second equal read'; },
  'renamed courses': async (w) => {
    const before = await w.read(copy()), i = base[T].courses.findIndex((c) => c.meets.length && c.enroll === 'Open Enrollment'), d = bump(copy(), T, (c, k) => (k === i ? { ...c, title: 'The Law of Public Administration' } : c)), crn = base[T].courses[i].crn;
    const old = before.core.offerings.find((o) => o.t === T && o.crn === crn).g, r = await w.read(d); fine(r);
    const g = r.core.offerings.find((o) => o.t === T && o.crn === crn).g; assert.notEqual(g, old); assert.ok(r.core.groups.find((x) => x.id === g).aliases.includes(old)); assert.deepEqual(r.changes.map((e) => e.field), ['title']); return 'published, old name points to the new one';
  },
  'garbage text': async (w) => kept(await w.read(copy(), { rows: (l) => l.map((x) => { x.STR_CourseInfoForCourseDetailForStudentWB.Course.Title = '\uFFFD\uFFFD<1>'; return x; }) }), 'changed', /unusable/),
  'one malformed row': async (w) => { const r = await w.read(copy(), { rows: (l) => { if (l.length > 1) l[2].STR_CourseInfoForCourseDetailForStudentWB.Course.LowUnits_New = 'n/a'; return l; } }); fine(r); assert.equal(r.n(), N); assert.equal(r.changes.length, 0); assert.match(r.outcome.notes.join(), /kept the stored row/); return 'published, stored row used for that course'; },
  'new term': async (w) => { const d = copy(); d['202703'] = term('202703', 'Fall 2027', 60); const r = await w.read(d); fine(r); assert.equal(r.core.next, '202703'); assert.equal(r.n('202703'), 60); return 'becomes the next semester'; },
  'new term, few courses': async (w) => { const d = copy(); d['202703'] = term('202703', 'Fall 2027', 9); const r = await w.read(d); assert.equal(r.core.next, T, r.out); assert.deepEqual(r.core.posting, [{ code: '202703', label: 'Fall 2027', count: 9 }]); assert.equal(r.n('202703'), 0); return 'announced as being posted, not planned on'; },
  'summer term': async (w) => { const d = copy(); d['202702'] = term('202702', 'Summer 2027', 60); const r = await w.read(d); assert.equal(r.core.next, T, r.out); assert.equal(r.core.posting[0].code, '202702'); assert.equal(r.core.terms.length, 3); return 'announced, never the next semester'; },
};

const filter = process.argv[2], names = Object.keys(scenarios).filter((n) => !filter || n.includes(filter)), results = new Map(), started = Date.now();
let i = 0, failed = 0;
await Promise.all(Array.from({ length: 6 }, async () => {
  while (i < names.length) { const name = names[i++], w = await world(); try { results.set(name, 'ok    ' + (await scenarios[name](w))); } catch (e) { failed++; results.set(name, 'FAIL  ' + e.message.slice(0, 1200)); } finally { await w.end(); } }
}));
for (const n of names) console.log(n.padEnd(28), results.get(n));
console.log(`chaos: ${names.length - failed} of ${names.length} passed in ${((Date.now() - started) / 1000).toFixed(1)}s`);
process.exit(failed ? 1 : 0);
