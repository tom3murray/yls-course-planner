// What happens to the site when the YLS catalog breaks or changes?  node tests/chaos/run.mjs [filter]
// Each scenario runs the real reader against a fake catalog, builds the site data, checks it, and asserts what is published.
import assert from 'node:assert/strict';
import { execFile } from 'node:child_process';
import { mkdtemp, mkdir, copyFile, writeFile, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { clock, shifted } from './world.mjs'; // also sets the day these tests run on
import { fakeCatalog, logAnswer } from './server.mjs';

const root = fileURLToPath(new URL('../../', import.meta.url)), base = JSON.parse(await readFile(new URL('catalog.json', import.meta.url), 'utf8')), config = JSON.parse(await readFile(join(root, 'scraper/config.json'), 'utf8'));
const copy = () => structuredClone(base), T = '202701', N = base[T].courses.length;
const node = (file, env) => new Promise((done) => execFile(process.execPath, ['--import', clock, join(root, file)], { env: { ...process.env, YLS_SHIFT: shifted(), LAST_CHECKED: '', LAST_EXAMS: '', ...env }, timeout: 45000 }, (e, out, err) => done({ code: e ? e.code ?? 99 : 0, out: out + err })));
const OLD = '2026-12-01T00:00:00.000Z';

/** A folder holding the last good copy, and a way to read a catalog into it. */
async function world() {
  const dir = await mkdtemp(join(tmpdir(), 'yls-chaos-')), raw = join(dir, 'data/raw'), out = join(dir, 'out');
  await mkdir(raw, { recursive: true }); await mkdir(out);
  await copyFile(join(root, 'tests/fixtures/enrollment.json'), join(out, 'enrollment.json')); // public and static: no catalog read rewrites it
  for (const [t, d] of Object.entries(base)) await writeFile(join(raw, t + '.json'), JSON.stringify(d));
  const all = [T, '202603', '202601'].map((code) => ({ code, label: base[code].label }));
  await writeFile(join(raw, '_status.json'), JSON.stringify({ checkedAt: OLD, parts: { courses: { at: OLD }, exams: { at: OLD } }, terms: all }));
  const json = async (f) => JSON.parse(await readFile(join(dir, f), 'utf8'));
  const read = async (data, mode = {}, more = {}, envs = {}) => {
    const srv = mode.url ? { url: mode.url, stop() {} } : await fakeCatalog(data, mode);
    await writeFile(join(dir, 'config.json'), JSON.stringify({ ...config, urls: [srv.url], allowedHosts: ['127.0.0.1'], probes: [], attempts: 1, retryMs: 50, openMs: 1500, waitMs: 2500, examMs: 2000, requestMs: 2000, ...more }));
    const env = { DATA_DIR: join(dir, 'data'), CATALOG_CONFIG: join(dir, 'config.json'), OUTCOME_FILE: join(dir, 'outcome.json'), CATALOG_LOCAL: '1', ...envs };
    const r = await node('scraper/scrape.mjs', env); await srv.stop();
    const b = { RAW_DIR: raw, OUT_DIR: out, BUILD_DAY: mode.day ?? '2027-06-02' }, built = await node('scripts/build-data.mjs', b); assert.equal(built.code, 0, built.out);
    const good = await node('tests/data-integrity.mjs', b); assert.equal(good.code, 0, good.out);
    const core = await json('out/core.json');
    return { ...r, asked: srv.asked ?? [], outcome: await json('outcome.json'), core, n: (t = T) => core.offerings.filter((o) => o.t === t).length, title: (crn, t = T) => core.offerings.find((o) => o.t === t && o.crn === crn)?.title, changes: (await json('out/changes.json')).entries, status: await json('data/raw/_status.json'), logAt: (await json('out/changes.json')).logAt };
  };
  /** Time passes: what the reader noted down to compare with later was noted `days` earlier. */
  const wait = async (days) => { const f = join(dir, 'data/pending.json'), t = await readFile(f, 'utf8'); await writeFile(f, t.replace(/"(\d{4}-\d\d-\d\dT[\d:.]+Z)"/g, (x, d) => JSON.stringify(new Date(Date.parse(d) - days * 864e5).toISOString()))); };
  return { dir, read, wait, end: () => rm(dir, { recursive: true, force: true }) };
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
  'a third missing, for a day': async (w) => {
    const d = bump(copy(), T, (c, i) => (i % 3 ? c : null)), a = await w.read(d); assert.ok(a.outcome.held, JSON.stringify(a.outcome)); assert.equal(a.n(), N); assert.equal(a.core.checkedAt, OLD);
    await w.wait(0.5); const b = await w.read(d); assert.ok(b.outcome.held); assert.equal(b.n(), N); await w.wait(0.6); const c = await w.read(d); fine(c); assert.equal(c.n(), d[T].courses.length); return 'held for a day, then accepted';
  },
  'a third missing, then back': async (w) => { await w.read(bump(copy(), T, (c, i) => (i % 3 ? c : null))); await w.wait(0.9); const r = await w.read(copy()); fine(r); assert.equal(r.n(), N); assert.equal(r.changes.length, 0); return 'nobody saw it'; },
  'most of the list missing': async (w) => { const d = bump(copy(), T, (c, i) => (i % 5 < 2 ? c : null)); d[T].courses[0].instructors = 'Newly Named'; await w.read(d); await w.wait(3); const r = await w.read(d); assert.equal(r.outcome.cause, 'suspicious'); assert.equal(r.n(), N); assert.deepEqual(r.changes.map((e) => e.field), ['prof']); await w.wait(4.1); const s = await w.read(d); fine(s); assert.equal(s.n(), d[T].courses.length); return 'held for a week with an issue, its news used, then accepted'; },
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
  'an exam only on the course page': async (w) => {
    const d = copy(), c = d[T].courses.find((x) => x.evalType === 'Paper Required'), of = (r) => r.core.offerings.find((o) => o.t === T && o.crn === c.crn).ex; c.evalType = 'Exam and Paper Required';
    d[T].exams.push({ crn: c.crn, kind: 'SS', desc: 'Self-Scheduled', start: '2027-05-05', end: '2027-05-19', time: '00:00:00', endTime: '00:00:00', hours: '0.0' });
    const a = await w.read(d); fine(a); assert.equal(of(a)?.s, '2027-05-05', a.out); assert.equal(of(a).e, '2027-05-19');
    const b = await w.read(d, { coursePage: false }); fine(b); assert.equal(of(b)?.s, '2027-05-05'); return 'read from the course page, and kept when that page fails';
  },
  'renumbered CRNs': async (w) => { const d = copy(); for (const c of [...d[T].courses, ...d[T].exams]) c.crn = String(+c.crn + 5000); const a = await w.read(d); assert.ok(a.outcome.held); assert.equal(a.n(), N); await w.wait(1.1); const b = await w.read(d); fine(b); assert.ok(b.core.offerings.some((o) => o.t === T && o.crn === d[T].courses[0].crn)); return 'held for a day, then accepted'; },
  'renamed courses': async (w) => {
    const before = await w.read(copy()), i = base[T].courses.findIndex((c) => c.meets.length && c.enroll === 'Open Enrollment'), d = bump(copy(), T, (c, k) => (k === i ? { ...c, title: 'The Law of Public Administration' } : c)), crn = base[T].courses[i].crn;
    const old = before.core.offerings.find((o) => o.t === T && o.crn === crn).g, r = await w.read(d); fine(r);
    const g = r.core.offerings.find((o) => o.t === T && o.crn === crn).g; assert.notEqual(g, old); assert.ok(r.core.groups.find((x) => x.id === g).aliases.includes(old)); assert.deepEqual(r.changes.map((e) => e.field), ['title']); return 'published, old name points to the new one';
  },
  'garbage text': async (w) => { const r = await w.read(copy(), { rows: (l) => l.map((x) => { x.STR_CourseInfoForCourseDetailForStudentWB.Course.Title = '\uFFFD\uFFFD<1>'; return x; }) }); assert.equal(r.outcome.cause, 'field', JSON.stringify(r.outcome)); assert.equal(r.n(), N); assert.equal(r.changes.length, 0); return 'stored titles stay, reported'; },
  'garbage everywhere': async (w) => kept(await w.read(copy(), { rows: (l) => l.map((x, i) => { Object.assign(x.STR_CourseInfoForCourseDetailForStudentWB.Course, { Title: '\uFFFD\uFFFD<1>', CRN: 900000 + i }); return x; }) }), 'changed', /unusable/),
  'one malformed row': async (w) => { const r = await w.read(copy(), { rows: (l) => { if (l.length > 1) l[2].STR_CourseInfoForCourseDetailForStudentWB.Course.LowUnits_New = 'n/a'; return l; } }); assert.ok(r.outcome.ok && !r.crash, r.outcome.detail); assert.equal(r.outcome.cause, 'field'); assert.equal(r.n(), N); assert.equal(r.changes.length, 0); assert.match(r.outcome.notes.join(), /kept the stored value/); return 'published, stored value used for that course, and reported'; },
  'new term': async (w) => { await w.read(copy()); const d = copy(); d['202703'] = term('202703', 'Fall 2027', 60); const a = await w.read(d, { day: '2027-01-20' }); fine(a); assert.equal(a.core.next, T); assert.equal(a.core.posting[0].code, '202703'); const r = await w.read(d, { day: '2027-06-02' }); fine(r); assert.equal(r.core.next, '202703'); assert.equal(r.n('202703'), 60); const back = await w.read(copy(), { day: '2027-06-03' }); assert.equal(back.core.next, '202703'); return 'waits for add/drop to end, becomes the next semester, and stays'; },
  'new term, unusual code': async (w) => { await w.read(copy());
    const d = copy(), yale = { 202703: '2027FA', [T]: '202720' }; d['202703'] = term('202703', 'Fall 2027', 60); const c = d['202703'].courses[0]; c.evalType = 'Exam and Paper Required'; d['202703'].exams = [{ crn: c.crn, kind: 'SS', desc: 'Self-Scheduled', start: '2027-12-10', end: '2027-12-20', time: '00:00:00', endTime: '00:00:00', hours: '0.0' }];
    const r = await w.read(d, { yale, log: [entry({ t: '202703', crn: c.crn, title: c.title })] }); fine(r); assert.equal(r.core.next, '202703'); assert.equal(r.n('202703'), 60); assert.equal(r.n(), N); assert.deepEqual(r.core.catalog.codes, yale); assert.ok(r.logAt);
    assert.equal(r.core.offerings.find((o) => o.t === '202703' && o.crn === c.crn).ex?.s, '2027-12-10'); assert.ok(r.changes.every((e) => e.t === '202703'));
    const p = await w.read(d, { yale, cards: true }); assert.equal(p.outcome.cause, 'exams', p.out); assert.equal(p.core.next, '202703'); assert.equal(p.n('202703'), 60); return 'the next semester under our own code, links use theirs';
  },
  'a session we cannot place': async (w) => {
    const d = copy(); d[T].courses[0].instructors = 'Newly Named'; const r = await w.read(d, { menu: [{ Id: '40', Code: '202804', FullLabel: 'Winter 2028' }, { Id: '41', Code: '200903', FullLabel: 'Fall 2009' }] });
    assert.equal(r.code, 0, r.out); assert.equal(r.outcome.ok, true); assert.equal(r.outcome.cause, 'term'); assert.match(r.outcome.detail, /Winter 2028/); assert.notEqual(r.core.checkedAt, OLD); assert.deepEqual(r.changes.map((e) => e.field), ['prof']); assert.deepEqual(r.core.terms.map((t) => t.code), ['202601', '202603', T]); return 'reported, the rest is fresh, and a term from 2009 is left alone';
  },
  'renamed in the next term': async (w) => { await w.read(copy());
    const d = copy(); d['202703'] = term('202703', 'Fall 2027', 60); const o = d['202603'].courses[0], x = d['202703'].courses[0]; o.num = x.num = '29991'; o.title = 'Law of the Old Name'; x.title = 'An Entirely Different Heading';
    o.desc = x.desc = Array.from({ length: 60 }, (_, i) => 'word' + i).join(' ');
    const r = await w.read(d); fine(r); const g = r.core.offerings.find((c) => c.t === '202703' && c.crn === x.crn).g; assert.ok(r.core.groups.find((y) => y.id === g).aliases?.includes('law-of-the-old-name'), r.out); assert.equal(r.core.offerings.find((c) => c.t === '202603' && c.crn === o.crn).g, g); return 'joined, the old id points to the new one';
  },
  'a wrong join is undone': async (w) => { await w.read(copy());
    const d = copy(); d['202703'] = term('202703', 'Fall 2027', 60); const o = d['202603'].courses[0], [x, y] = d['202703'].courses; o.num = x.num = '29991'; o.title = 'Law of the Old Name'; x.title = 'An Entirely Different Heading'; o.desc = x.desc = Array.from({ length: 60 }, (_, i) => 'word' + i).join(' ');
    await w.read(d); y.title = 'Law of the Old Name'; const r = await w.read(d); fine(r); const g = (c) => r.core.offerings.find((q) => q.t === '202703' && q.crn === c.crn).g; assert.notEqual(g(x), g(y)); assert.match(r.outcome.notes.join(), /side by side/); return 'two courses again';
  },
  'no joins while a term fills': async (w) => {
    const d = copy(); d['202703'] = term('202703', 'Fall 2027', 30); const o = d['202603'].courses[40], x = d['202703'].courses[0]; o.num = x.num = '29991'; o.title = 'Law of the Old Name'; x.title = 'An Entirely Different Heading'; o.desc = x.desc = Array.from({ length: 60 }, (_, i) => 'word' + i).join(' ');
    const r = await w.read(d); assert.doesNotMatch(r.outcome.notes.join(), /Renamed between/); return 'the old name may only not be posted yet';
  },
  'a class without a name': async (w) => {
    const d = copy(), [a, b] = d[T].courses, crns = [a.crn, b.crn], real = a.title; a.title = b.title = 'Title TBD'; const r = await w.read(d), g = (q, c) => q.core.offerings.find((o) => o.t === T && o.crn === c).g; fine(r); assert.notEqual(g(r, crns[0]), g(r, crns[1]));
    a.title = 'The Law of New Names'; const s = await w.read(d); fine(s); assert.ok(s.core.groups.find((x) => x.id === g(s, crns[0])).aliases.includes(g(r, crns[0]))); return 'never one course with another, and followed once it has a name';
  },
  'three empty terms ahead': async (w) => { const d = copy(); for (const [c, l] of [['202703', 'Fall 2027'], ['202801', 'Spring 2028'], ['202803', 'Fall 2028'], ['202901', 'Spring 2029']]) d[c] = { term: c, label: l, courses: [], exams: [] }; d[T].courses[0].instructors = 'Newly Named'; await w.read(copy()); const r = await w.read(d); assert.deepEqual(r.changes.map((e) => e.field), ['prof'], JSON.stringify(r.outcome)); assert.equal(r.core.next, T); return 'the current terms are still read'; },
  'requirement renamed': async (w) => {
    const count = (r) => r.core.offerings.filter((o) => o.t === T && o.req.includes('exp')).length, d = copy(); let n = 0; for (const t in d) for (const c of d[t].courses) c.reqs = c.reqs.map((l) => (/Experiential/.test(l) ? (n++, 'Practice-Based Learning Units') : l)); assert.ok(n > 5);
    const a = count(await w.read(copy())), r = await w.read(d); assert.equal(r.outcome.cause, 'meaning'); assert.notEqual(r.core.checkedAt, OLD); assert.equal(count(r), a); assert.equal(r.changes.length, 0, JSON.stringify(r.changes[0])); assert.match(r.outcome.notes.join(), /Practice-Based/);
    d[T].courses.push({ ...structuredClone(d[T].courses[1]), crn: '29998', title: 'A New Clinic', reqs: ['Practice-Based Learning Units'] }); const s = await w.read(d); assert.equal(count(s), a + 1); return 'the same classes still count, and so does a new one';
  },
  'requirement taken back': async (w) => { const d = copy(); for (const t in d) for (const c of d[t].courses) c.reqs = c.reqs.map((l) => (/Experiential/.test(l) ? 'Does not count toward Experiential Unit Requirement' : l)); const r = await w.read(d); assert.equal(r.outcome.cause, 'meaning', JSON.stringify(r.outcome)); assert.equal(r.core.offerings.filter((o) => o.t === T && o.req.includes('exp')).length, 0); return 'not read as its opposite, reported'; },
  'a new requirement label': async (w) => { const d = copy(); d[T].courses[0].reqs.push('Meets Legal Technology Requirement'); const r = await w.read(d), o = r.core.offerings.find((x) => x.t === T && x.crn === d[T].courses[0].crn); assert.equal(r.code, 0); assert.equal(r.outcome.cause, 'meaning'); assert.ok(o.req.some((k) => r.core.labels[k] === 'Meets Legal Technology Requirement')); return 'shown in the catalog\'s words, reported'; },
  'statuses renumbered': async (w) => {
    const d = copy(); for (const t in d) for (const c of d[t].courses) c.status = 12; d[T].courses[3].status = 11; const lists = { ScreenDataSetDropdown_Registrar_GetCourseStatus: { 14: 'New', 12: 'Published', 13: 'Inactive', 11: 'Recently Canceled' } };
    const r = await w.read(d, { lists }); fine(r); assert.equal(r.n(), N - 1); assert.deepEqual(r.changes.map((e) => e.field), ['canceled']); return 'read by the catalog\'s own list';
  },
  'a class in an unknown state': async (w) => { const d = copy(); d[T].courses[3].status = 7; d[T].courses.push({ ...structuredClone(d[T].courses[4]), crn: '29998', title: 'A Hidden Draft', status: 7 }); const r = await w.read(d, { lists: { ScreenDataSetDropdown_Registrar_GetCourseStatus: null } }); assert.equal(r.outcome.cause, 'meaning'); assert.equal(r.n(), N); assert.equal(r.title('29998'), undefined); return 'the known one stays, the new one waits, reported'; },
  'grade modes renumbered': async (w) => {
    const d = copy(), to = { 1: 21, 2: 23, 3: 22 }; for (const t in d) for (const c of d[t].courses) c.gradeMode = to[c.gradeMode] ?? c.gradeMode; const r = await w.read(d, { lists: { DataActionGetGradeMode_List: { 21: 'Graded', 23: 'Graded Or Credit/Fail', 22: 'Credit or Fail' } } });
    fine(r); assert.equal(r.changes.length, 0, JSON.stringify(r.changes[0])); return 'read by the catalog\'s own list';
  },
  'professors hidden from everyone': async (w) => {
    const d = copy(); for (const c of d[T].courses) c.instructors = ''; d[T].courses[0].meets = [{ day: 'Friday', start: '09:10', end: '11:00' }]; const r = await w.read(d); assert.equal(r.code, 0); assert.equal(r.outcome.cause, 'field'); assert.match(r.outcome.detail, /professors/);
    assert.deepEqual(r.changes.map((e) => e.field), ['meets'], JSON.stringify(r.changes)); assert.ok(r.core.offerings.filter((o) => o.t === T && o.prof.length).length > N / 2); assert.deepEqual(r.core.kept.what, ['professors']); await w.wait(3); const s = await w.read(d); assert.ok(s.core.kept.at < r.core.kept.at); return 'the last known ones stay and are dated, everything else is fresh';
  },
  'damaged files of our own': async (w) => { await w.read(copy()); for (const f of ['_status.json', T + '.json']) await writeFile(join(w.dir, 'data/raw', f), '{"half'); for (const f of ['pending.json', 'aliases.json', 'changelog.json', 'yls-log.json', 'meanings.json', 'requests.json']) await writeFile(join(w.dir, 'data', f), '{"half'); const r = await w.read(copy()); fine(r); assert.equal(r.n(), N); assert.match(r.outcome.notes.join(), /Damaged and replaced/); return 'set aside and written anew'; },
  'new term, few courses': async (w) => { const d = copy(); d['202703'] = term('202703', 'Fall 2027', 9); const r = await w.read(d); assert.equal(r.core.next, T, r.out); assert.deepEqual(r.core.posting, [{ code: '202703', label: 'Fall 2027', count: 9 }]); assert.equal(r.n('202703'), 0); return 'announced as being posted, not planned on'; },
  'summer term': async (w) => { const d = copy(); d['202702'] = term('202702', 'Summer 2027', 60); const r = await w.read(d); assert.equal(r.core.next, T, r.out); assert.equal(r.core.posting[0].code, '202702'); assert.equal(r.core.terms.length, 3); return 'announced, never the next semester'; },
};

// The catalog's own change log is an extra: whatever it does, the course list is published.
const c0 = base[T].courses.find((c) => c.meets.length && c.instructors), entry = (o = {}) => ({ crn: c0.crn, title: c0.title, what: 'Enrollment Type', now: 'Faculty Permission', at: new Date(Date.now() - 36e5).toISOString(), ...o });
const logBad = (log, detail, more) => async (w) => {
  const good = await w.read(copy(), { log: [entry()] }); fine(good); assert.equal(good.changes.length, 1, JSON.stringify(good.changes));
  const d = copy(); d[T].courses.find((c) => c.crn !== c0.crn).instructors = 'Newly Named'; const r = await w.read(d, { log }, more);
  assert.equal(r.code, 0, r.out); assert.equal(r.outcome.ok, true); assert.equal(r.outcome.cause, 'log', JSON.stringify(r.outcome)); assert.match(r.outcome.detail, detail); assert.notEqual(r.core.checkedAt, good.core.checkedAt);
  assert.equal(r.logAt, good.logAt); assert.deepEqual(r.changes.map((e) => e.field).sort(), ['enroll', 'prof']); return 'courses published, stored log kept and dated, reported';
};
Object.assign(scenarios, {
  'log: read and kept after it empties': async (w) => { const a = await w.read(copy(), { log: [entry()] }); fine(a); assert.equal(a.changes[0].now, 'Faculty Permission'); assert.ok(a.logAt); const b = await w.read(copy(), { log: [] }); fine(b); assert.equal(b.changes.length, 1); assert.notEqual(b.logAt, a.logAt); return 'published, and kept when the catalog drops it'; },
  'log: same change from both sides': async (w) => {
    await w.read(copy()); const d = copy(), at = new Date().toISOString(); d[T].courses.find((c) => c.crn === c0.crn).instructors = 'Newly Named';
    const r = await w.read(d, { log: [entry({ what: 'Instructor', now: 'Newly Named', at })] }); fine(r); assert.equal(r.changes.length, 1, JSON.stringify(r.changes)); assert.equal(r.changes[0].at, at); assert.ok(r.changes[0].was); return 'one entry, their date, our old value';
  },
  'log: rooms stay behind the sign-in': async (w) => { const r = await w.read(copy(), { log: [entry({ what: 'Location', now: 'SLB 127' })] }); fine(r); assert.equal(r.changes[0].field, 'room'); assert.doesNotMatch(JSON.stringify(r.changes), /127/); assert.doesNotMatch(await readFile(join(w.dir, 'data/yls-log.json'), 'utf8'), /127/); return 'the change is shown, the room is not'; },
  'log: a listed class is not canceled': async (w) => { const r = await w.read(copy(), { log: [entry({ act: 2, what: 'Course Status' })] }); fine(r); assert.equal(r.changes.length, 0); assert.equal(r.n(), N); return 'the course list decides'; },
  'log: tab gone': logBad(null, /tab was not found/),
  'log: errors (500)': logBad((t, send) => { send(500, {}); }, /did not arrive/),
  'log: never answers': logBad(() => {}, /did not arrive|too long/),
  'log: too slow': logBad(() => {}, /too long/, { logMs: 300 }),
  'log: another shape': logBad(() => ({ data: { Things: { List: [{ a: 1 }] }, Counter: '1' } }), /does not look like/),
  'log: garbage rows': logBad((t) => logAnswer(t, Array.from({ length: 9 }, () => entry({ title: '\uFFFD\uFFFD' }))), /unusable/),
  'log: partial': logBad((t) => logAnswer(t, [entry({ at: '2026-12-20T00:00:00Z' })], 50), /1 of 50/),
  'log: another term': logBad((t) => logAnswer({ ...t, code: '202001', label: 'Spring 2020' }, [entry()]), /got 202001/),
});

// Reading without a browser: plain requests repeat what a browser run wrote down in data/requests.json.
const learn = async (w, data = copy(), more = {}) => { const r = await w.read(data, more); fine(r); assert.match(r.out, /reading with a browser/); return JSON.parse(await readFile(join(w.dir, 'data/requests.json'), 'utf8')); };
const news = (d = copy()) => { d[T].courses[0].instructors = 'Newly Named'; return d; }, told = (r) => assert.deepEqual(r.changes.map((e) => e.field), ['prof'], JSON.stringify(r.changes));
Object.assign(scenarios, {
  'plain: read without a browser': async (w) => { await learn(w); const r = await w.read(news(), { api: (u, send, q) => (q.browser ? send(500, {}) ?? null : undefined) }); fine(r); told(r); assert.match(r.out, /reading with plain requests/); assert.equal(r.status.parts.exams.at, r.status.parts.courses.at); return 'same courses, exams and log, and no browser was asked'; },
  'plain: no browser at all': async (w) => { const old = await learn(w); await writeFile(join(w.dir, 'data/requests.json'), JSON.stringify({ ...old, at: OLD })); const r = await w.read(news(), {}, {}, { CATALOG_NO_BROWSER: '1' }); fine(r); told(r); assert.match(r.outcome.notes.join(), /Reading with a browser failed/); return 'published with plain requests, and said'; },
  'plain: the catalog was updated': async (w) => { const old = await learn(w), r = await w.read(news(), { version: '2' }); fine(r); told(r); assert.match(r.out, /reading with a browser/); const now = JSON.parse(await readFile(join(w.dir, 'data/requests.json'), 'utf8')); assert.notEqual(now.requests.courses.api, old.requests.courses.api); const b = await w.read(news(), { version: '2' }); fine(b); assert.match(b.out, /reading with plain requests/); return 'the browser learned the new requests, the next read needs none'; },
  'plain: updated, and no browser': async (w) => { await learn(w); const r = await w.read(news(), { version: '2' }, {}, { CATALOG_NO_BROWSER: '1' }); fine(r); told(r); return 'new versions taken from the catalog\'s own scripts'; },
  'plain: garbage only to plain requests': async (w) => {
    await learn(w); const r = await w.read(news(), { api: (u, send, q) => (!q.browser && /GetCoursesPerTerm/.test(q.name) ? send(200, { data: { List: Array.from({ length: 40 }, (_, i) => ({ CRN: 20000 + i, Title: '\uFFFD\uFFFD' })), Count: '40' } }) ?? null : undefined) });
    fine(r); told(r); assert.equal(r.n(), N); return 'the browser was asked instead';
  },
  'plain: only the page is readable': async (w) => { await learn(w); const r = await w.read(news(), { cards: true }); assert.equal(r.outcome.cause, 'exams', JSON.stringify(r.outcome) + r.out); told(r); assert.equal(r.status.parts.courses.how, 'page'); return 'the browser read it from the page'; },
  'plain: the page is gone, old requests answer': async (w) => {
    await learn(w); const f = join(w.dir, 'data/requests.json'), due = async () => { const o = JSON.parse(await readFile(f, 'utf8')); delete o.tried; await writeFile(f, JSON.stringify({ ...o, at: OLD })); }, page = (u, send) => (u.pathname === '/' ? send(200, '<title>YLS</title><h1>Welcome to the new site</h1>', 'text/html') ?? null : undefined);
    await due(); const a = await w.read(news(), { page }); assert.equal(a.outcome.cause, 'moved', JSON.stringify(a.outcome)); told(a); const b = await w.read(news(), { page }); assert.equal(b.outcome.cause, 'moved'); await due(); fine(await w.read(news())); fine(await w.read(news())); return 'read, with an alert until the page is back';
  },
  'plain: exams when the first term has none': async (w) => { await learn(w); const d = copy(); d['202703'] = term('202703', 'Fall 2027', 60); for (const v of ['1', '2', '2']) { const r = await w.read(d, { version: v }); assert.notEqual(r.outcome.cause, 'exams', r.out); } return 'the stored request gets its new version'; },
  'exam pages that never answer': async (w) => {
    await learn(w); const d = copy(); d['202703'] = term('202703', 'Fall 2027', 60); for (const c of d['202703'].courses) c.evalType = 'Exam Required'; const t = Date.now(), r = await w.read(d, { api: (u) => (/ExamsByCourseId/.test(u.pathname) ? null : undefined) }, { examMs: 700 });
    assert.ok(Date.now() - t < 20000, `${Date.now() - t} ms`); assert.equal(r.n('202703'), 60); return 'two are tried, the rest is published';
  },
  'log: hangs without a browser': async (w) => { await learn(w, copy(), { log: [] }); const t = Date.now(), r = await w.read(copy(), { log: () => undefined }, { requestMs: 1000, logMs: 1950, retryMs: 100, attempts: 3, examMs: 1000 }); assert.ok(Date.now() - t < 20000, `${Date.now() - t} ms`); assert.equal(r.n(), N); return 'the run ends, and no browser is left open'; },
  'plain: a browser that never finishes': async (w) => {
    await learn(w); const f = join(w.dir, 'data/requests.json'), o = JSON.parse(await readFile(f, 'utf8')); await writeFile(f, JSON.stringify({ ...o, at: OLD })); const page = (u, send, s) => (u.pathname === '/' && /Chrome/.test(s.req.headers['user-agent']) ? send(200, '<h1>Courses</h1><script>setTimeout(() => { for (;;); }, 300)</script>', 'text/html') ?? null : undefined);
    const t = Date.now(), r = await w.read(news(), { page }, { browserMs: 4000 }); assert.ok(Date.now() - t < 25000, `${Date.now() - t} ms`); told(r); assert.ok(r.outcome.ok); assert.ok(JSON.parse(await readFile(f, 'utf8')).tried); return 'read with plain requests, and the browser has its next turn tomorrow';
  },
  'plain: a browser that stops halfway': async (w) => {
    await learn(w); const f = join(w.dir, 'data/requests.json'), o = JSON.parse(await readFile(f, 'utf8')); await writeFile(f, JSON.stringify({ ...o, at: OLD }));
    let n = 0; const t = Date.now(), r = await w.read(news(), { api: (u, send, q) => (q.browser && /CoursesPerTerm/.test(q.name) && ++n > 1 ? null : undefined) }, { browserMs: 5000, requestMs: 60000 }); assert.ok(Date.now() - t < 25000, `${Date.now() - t} ms`); told(r); assert.ok(r.outcome.ok, JSON.stringify(r.outcome)); assert.ok(JSON.parse(await readFile(f, 'utf8')).tried); return 'plain requests do the rest';
  },
  'the term on screen is empty': async (w) => {
    await w.read(copy()); const d = news(); d['202703'] = { term: '202703', label: 'Fall 2027', courses: [], exams: [] }; const r = await w.read(d, {}, {}, { CATALOG_FORCE: 'browser' }); told(r); assert.ok(r.outcome.ok, JSON.stringify(r.outcome)); assert.match(r.out, /with a browser/); return 'the others are read';
  },
  'days: bidding and add/drop': async (w) => {
    const days = (over = {}) => ({ rows: (l) => l.map((x) => ({ ...x, ActiveTermConfiguration: { TermId: '30', BidOpeningTime: '2026-10-22T12:30:00Z', BidClosingTime: '2026-10-29T20:32:00Z', EnrollmentStartDatetime: '2027-01-14T13:30:00Z', EnrollmentEndDatetime: '2027-01-26T21:30:00Z', ...over } })) }), stored = async () => JSON.parse(await readFile(join(w.dir, 'data/calendar.json'), 'utf8')).enroll[T], good = ['2027-01-14', '2027-01-26'];
    fine(await w.read(copy(), days())); assert.deepEqual((await stored()).adddrop, good); assert.ok((await stored()).read);
    for (const bad of [{ EnrollmentStartDatetime: '1900-01-01T00:00:00Z', EnrollmentEndDatetime: '1900-01-01T00:00:00Z' }, { TermId: '77' }]) { fine(await w.read(copy(), days(bad))); assert.deepEqual((await stored()).adddrop, good); }
    fine(await w.read(copy())); assert.deepEqual((await stored()).adddrop, good); return 'read with the list, and kept when they vanish or cannot be right';
  },
  'plain: damaged requests, and no browser': async (w) => {
    const old = await learn(w), f = join(w.dir, 'data/requests.json'), none = { CATALOG_NO_BROWSER: '1' };
    for (const text of ['{"v":1,"requ', JSON.stringify({ ...old, requests: { ...old.requests, exam: null } }), JSON.stringify({ ...old, requests: { ...old.requests, log: { path: 7, body: '{' } } }), '']) { await writeFile(f, text); const r = await w.read(news(), {}, {}, none); assert.ok(r.outcome.ok && !['down', 'unknown'].includes(r.outcome.cause), JSON.stringify(r.outcome) + r.out); assert.equal(r.core.offerings.find((o) => o.t === T && o.crn === base[T].courses[0].crn).prof.join(), 'Newly Named'); }
    return 'the copy beside the reader fills in';
  },
  'plain: damaged requests file': async (w) => { await learn(w); await writeFile(join(w.dir, 'data/requests.json'), '{"v":1,"requ'); const r = await w.read(news()); fine(r); told(r); assert.match(r.out, /reading with a browser/); return 'the browser wrote a new one'; },
});

// Yale turns the reader away: it stops at once, asks no other way, and says so. And exam dates are read about once a day.
const WALL = '<html><head><title>Just a moment...</title></head><body>Checking your browser</body></html>', away = (r) => { kept(r, 'blocked', /refused|answered with/); assert.ok(r.asked.length <= 30, `${r.asked.length} requests`); };
const details = (r) => r.asked.filter((q) => /GetExams$|GetExamById$|GetExamsByCourseId$/.test(q.name)).length, liveStatus = async (w, hours, more = {}) => { const f = join(w.dir, 'live.json'), s = JSON.parse(await readFile(join(w.dir, 'data/raw/_status.json'), 'utf8')); s.parts.exams = { at: new Date(Date.now() - hours * 36e5).toISOString(), ...more }; await writeFile(f, JSON.stringify(s)); return { LIVE_STATUS: f }; };
Object.assign(scenarios, {
  'refused (403)': async (w) => { const r = await w.read(copy(), { page: (u, send) => send(403, 'Forbidden', 'text/html') ?? null }); away(r); assert.ok(r.asked.length <= 2, `${r.asked.length} requests`); return 'asked once, kept, and said'; },
  'too many requests (429)': async (w) => { away(await w.read(copy(), { page: (u, send) => send(429, 'Slow down', 'text/html') ?? null })); return 'the same'; },
  'plain requests are refused for a week, and the page opens': async (w) => {
    await learn(w); const m = { api: (u, send) => send(403, 'Forbidden', 'text/html') ?? null }; for (let i = 0; i < 2; i++) { const r = await w.read(news(), m); assert.equal(r.outcome.cause, 'blocked', JSON.stringify(r.outcome)); assert.equal(r.n(), N); const f = join(w.dir, 'data/requests.json'); await writeFile(f, (await readFile(f, 'utf8')).replace(/"(\d{4}-\d\d-\d\dT[\d:.]+Z)"/g, (x, d) => JSON.stringify(new Date(Date.parse(d) - 8 * 864e5).toISOString()))); } return 'called a refusal, and not a new layout';
  },
  'the list is cut off, and says how many there are': async (w) => {
    await w.read(copy()); const m = { rows: (l, at) => (+at ? [] : l.slice(0, 10)) }; for (let i = 0; i < 4; i++) { const r = await w.read(copy(), m); assert.equal(r.n(), N, `read ${i}`); assert.ok(r.outcome.cause, 'and told'); await w.wait(9).catch(() => {}); } return 'never taken for the whole list';
  },
  'an unknown name for the title, and a list of states that is empty': async (w) => {
    const m = { rows: (l) => l.map((x) => { const y = structuredClone(x), c = y.STR_CourseInfoForCourseDetailForStudentWB.Course; c.Xq = c.Title; c.Zr = c.CRN; delete c.Title; delete c.CRN; delete c.ShortTitle; return y; }), lists: { ScreenDataSetDropdown_GetCourseStatus: {} } }; for (let i = 0; i < 5; i++) { const r = await w.read(copy(), m); assert.equal(r.n(), N, `read ${i}`); assert.notEqual(r.outcome.cause, 'empty', r.outcome.detail); await w.wait(9).catch(() => {}); } return 'a new layout, and no empty semester';
  },
  'class numbers with letters': async (w) => { const r = await w.read(copy(), { rows: (l) => l.map((x) => { const y = structuredClone(x); y.STR_CourseInfoForCourseDetailForStudentWB.Course.CRN = 'L' + y.STR_CourseInfoForCourseDetailForStudentWB.Course.CRN; return y; }) }); assert.equal(r.n(), N); assert.doesNotMatch(r.outcome.todo ?? '', /^Usually nothing/); return 'kept, and a person is asked'; },
  'a robot check': async (w) => { for (const code of [200, 403, 503]) away(await w.read(copy(), { page: (u, send) => send(code, WALL, 'text/html') ?? null })); return 'known by its page, whatever its number'; },
  'refused, plain requests': async (w) => { await learn(w); const before = JSON.parse(await readFile(join(w.dir, 'data/raw/_status.json'), 'utf8')).checkedAt, r = await w.read(copy(), { page: (u, send) => send(403, WALL, 'text/html') ?? null }); assert.equal(r.outcome.cause, 'blocked', r.out); assert.equal(r.core.checkedAt, before); assert.ok(r.asked.length <= 2 && !r.asked.some((q) => q.browser), `${r.asked.length}`); return 'the browser was not sent after it'; },
  'refused in the middle': async (w) => { await learn(w); let n = 0; const r = await w.read(news(), { api: (u, send, q) => (/GetExamById/.test(q.name) && ++n > 5 ? send(403, WALL, 'text/html') ?? null : undefined) }); assert.equal(r.outcome.cause, 'blocked', r.out); assert.equal(r.n(), N); told(r); assert.ok(n < 25, `${n}`); assert.ok(!r.asked.some((q) => q.browser)); return 'classes are used, and nothing more is asked'; },
  'a refusal in the catalog\'s own words': async (w) => { await learn(w); const r = await w.read(news(), { api: (u, send, q) => (!q.browser ? send(403, { exception: { message: 'Invalid Login' } }) ?? null : undefined) }); fine(r); told(r); return 'no block: the browser was asked instead'; },
  'exams: read today already': async (w) => {
    await learn(w); const live = await liveStatus(w, 5), r = await w.read(copy(), {}, {}, live); fine(r); assert.equal(details(r), 0); assert.equal(r.core.examsCheckedAt, JSON.parse(await readFile(live.LIVE_STATUS, 'utf8')).parts.exams.at); assert.ok(r.core.offerings.some((o) => o.t === T && o.ex)); assert.notEqual(r.core.checkedAt, r.core.examsCheckedAt);
    const d = copy(), c = d[T].courses.find((x) => d[T].exams.some((e) => e.crn === x.crn)); c.title += ' II'; const s = await w.read(d, {}, {}, live); fine(s); const n = details(s); assert.ok(n > 0 && n <= d[T].exams.length + 11, `${n}`); // only the term with the change
    const e = s.core.offerings.find((o) => o.t === T && o.ex), news = (h) => ({ log: [{ act: 1, what: 'Exam Date', now: '', at: new Date(Date.now() - h * 36e5).toISOString(), title: e.title, crn: e.crn }] }); // an exam in Yale's own log that is newer than the last reading: read at once
    assert.equal(details(await w.read(d, news(9), {}, live)), 0); assert.ok(details(await w.read(d, news(1), {}, live)) > 0);
    for (const env of [await liveStatus(w, 21), await liveStatus(w, 5, { odd: 1 }), { LIVE_STATUS: '/none' }]) { const q = await w.read(d, {}, {}, env); fine(q); assert.ok(details(q) > n, 'all of them'); assert.ok(Date.now() - Date.parse(q.core.examsCheckedAt) < 6e4); } return 'not again, except for a term whose classes changed, and all of them the next day';
  },
});

const filter = process.argv[2], names = Object.keys(scenarios).filter((n) => !filter || n.includes(filter)), results = new Map(), started = Date.now();
let i = 0, failed = 0;
await Promise.all(Array.from({ length: 6 }, async () => {
  while (i < names.length) { const name = names[i++], w = await world(); try { results.set(name, 'ok    ' + (await scenarios[name](w))); } catch (e) { failed++; results.set(name, 'FAIL  ' + e.message.slice(0, 1200)); } finally { await w.end(); } }
}));
for (const n of names) console.log(n.padEnd(28), results.get(n));
console.log(`chaos: ${names.length - failed} of ${names.length} passed in ${((Date.now() - started) / 1000).toFixed(1)}s`);
process.exit(failed ? 1 : 0);
