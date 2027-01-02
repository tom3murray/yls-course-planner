import test from 'node:test'; import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdtemp, mkdir, readFile, writeFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const script = fileURLToPath(new URL('../../scripts/build-data.mjs', import.meta.url));
const course = (crn, title) => ({ crn, num: '1', sec: '01', title, instructors: 'Ann Able', uLo: 3, uHi: 3, enroll: 'Open Enrollment', evalType: 'Exam Required', gradeMode: 1, honors: 1, cap: 10, showCap: true, status: 2, reqs: [], meets: [], desc: '', updated: '2027-01-01' });

test('a new term becomes next, and the notice and changes are published', async (t) => {
  const root = await mkdtemp(join(tmpdir(), 'yls-build-'));
  t.after(() => rm(root, { recursive: true, force: true }));
  const raw = join(root, 'raw'), out = join(root, 'out');
  await mkdir(raw);
  for (const [code, label] of [['202603', 'Fall 2026'], ['202701', 'Spring 2027'], ['202703', 'Fall 2027']]) await writeFile(join(raw, code + '.json'), JSON.stringify({ term: code, label, courses: [course(code, 'Evidence')], exams: [] }));
  await writeFile(join(raw, '_status.json'), JSON.stringify({ checkedAt: '2026-03-01T00:00:00Z', notice: { text: 'Waiting lists resume soon.', from: '2000-01-01T00:00:00Z', to: '2999-01-01T00:00:00Z' } }));
  await writeFile(join(root, 'changelog.json'), JSON.stringify(['202603', '202703'].map((c) => ({ at: '2027-03-01T00:00:00Z', t: c, crn: c, kind: 'added' }))));
  const run = (env = {}) => execFileSync(process.execPath, [script], { env: { ...process.env, LAST_CHECKED: '', BUILD_DAY: '2027-06-10', RAW_DIR: raw, OUT_DIR: out, ...env }, stdio: 'pipe' });
  const read = async (f) => JSON.parse(await readFile(join(out, f), 'utf8'));
  run();
  let core = await read('core.json');
  assert.equal(core.next, '202703');
  assert.equal(core.notice, 'Waiting lists resume soon.');
  assert.equal(core.checkedAt, '2026-03-01T00:00:00Z');
  assert.deepEqual((await read('changes.json')).entries.map((e) => e.t), ['202703']);
  run({ LAST_CHECKED: '2026-03-09T00:00:00Z' });
  core = await read('core.json');
  assert.equal(core.checkedAt, '2026-03-09T00:00:00Z');
  // another set of required first-term courses: students see the note that Yale has changed what it says
  const at = '2026-03-09T00:00:00Z'; await writeFile(join(raw, '_status.json'), JSON.stringify({ checkedAt: at, parts: { rules: { at } } })); for (const ok of [1, 0]) { await writeFile(join(root, 'rules.json'), JSON.stringify({ firstCourses: { ok, since: '2026-02-01', says: [] } })); run(); assert.deepEqual((await read('core.json')).rules.more?.since, ok ? undefined : '2026-02-01'); }
});

test('only full fall and spring terms are planned on; undated exams and per-part times are kept', async (t) => {
  const root = await mkdtemp(join(tmpdir(), 'yls-build-')); t.after(() => rm(root, { recursive: true, force: true }));
  const raw = join(root, 'raw'), out = join(root, 'out'); await mkdir(raw);
  const many = (n) => Array.from({ length: n }, (_, i) => course(String(100 + i), 'Course ' + i));
  const exams = [{ crn: '100', kind: 'OR', desc: 'Oral Exam', start: '1900-01-01', end: '1900-01-01', time: '00:00:00', hours: '0' }, { crn: '101', kind: 'SD', desc: 'Scheduled', start: '2027-05-05', end: '2027-05-05', time: '00:01:00', hours: '3' }];
  for (const [code, n] of [['202601', 10], ['202603', 10], ['202701', 10], ['202702', 10], ['202703', 3]]) await writeFile(join(raw, code + '.json'), JSON.stringify({ term: code, label: code, courses: many(n).map((c, i) => (code === '202701' && i === 9 ? { ...c, status: 1 } : c)), exams: code === '202701' ? exams : [] }));
  await writeFile(join(raw, '_status.json'), JSON.stringify({ checkedAt: '2026-03-02T00:00:00Z', parts: { courses: { at: '2026-03-02T00:00:00Z' }, exams: { at: '2026-03-01T00:00:00Z' } } }));
  await writeFile(join(root, 'aliases.json'), JSON.stringify({ 'course-old': 'course-1' }));
  execFileSync(process.execPath, [script], { env: { ...process.env, LAST_CHECKED: '', LAST_EXAMS: '', RAW_DIR: raw, OUT_DIR: out }, stdio: 'pipe' });
  const core = JSON.parse(await readFile(join(out, 'core.json'), 'utf8')), o = (crn) => core.offerings.find((x) => x.t === '202701' && x.crn === crn);
  assert.equal(core.next, '202701'); assert.deepEqual(core.posting.map((p) => [p.code, p.count]), [['202702', 10], ['202703', 3]]);
  assert.equal(o('100').exu, 'Oral Exam'); assert.equal(o('100').ex, undefined); assert.equal(o('101').ex.at, undefined); assert.equal(o('101').ex.s, '2027-05-05'); assert.equal(o('109'), undefined);
  assert.equal(core.examsCheckedAt, '2026-03-01T00:00:00Z'); assert.deepEqual(core.groups.find((g) => g.id === 'course-1').aliases, ['course-old']);
});
test('without the file of class sizes the build publishes an empty one, so that no browser keeps the old numbers', async () => {
  const { mkdtempSync, existsSync, readFileSync, cpSync } = await import('node:fs'), { tmpdir } = await import('node:os'), { join } = await import('node:path'), { execFileSync } = await import('node:child_process');
  const out = mkdtempSync(join(tmpdir(), 'nosizes-')), raw = fileURLToPath(new URL('../fixtures/data/raw/', import.meta.url)); assert.ok(existsSync(raw)); cpSync(raw, join(out, 'raw'), { recursive: true });
  execFileSync('node', [script], { env: { ...process.env, RAW_DIR: join(out, 'raw'), OUT_DIR: out }, stdio: 'ignore' }); const e = JSON.parse(readFileSync(join(out, 'enrollment.json'), 'utf8')), core = JSON.parse(readFileSync(join(out, 'core.json'), 'utf8'));
  assert.deepEqual([e.v, e.terms, core.sizes, core.offerings.some((o) => o.none)], [1, {}, null, false]); assert.ok(e.asOf);
});
