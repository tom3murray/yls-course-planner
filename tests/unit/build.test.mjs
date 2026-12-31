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
  await writeFile(join(raw, '_status.json'), JSON.stringify({ checkedAt: '2027-03-01T00:00:00Z', notice: { text: 'Waiting lists resume soon.', from: '2000-01-01T00:00:00Z', to: '2999-01-01T00:00:00Z' } }));
  await writeFile(join(root, 'changelog.json'), JSON.stringify(['202603', '202703'].map((c) => ({ at: '2027-03-01T00:00:00Z', t: c, crn: c, kind: 'added' }))));
  const run = (env = {}) => execFileSync(process.execPath, [script], { env: { ...process.env, LAST_CHECKED: '', RAW_DIR: raw, OUT_DIR: out, ...env }, stdio: 'pipe' });
  const read = async (f) => JSON.parse(await readFile(join(out, f), 'utf8'));
  run();
  let core = await read('core.json');
  assert.equal(core.next, '202703');
  assert.equal(core.notice, 'Waiting lists resume soon.');
  assert.equal(core.checkedAt, '2027-03-01T00:00:00Z');
  assert.deepEqual((await read('changes.json')).entries.map((e) => e.t), ['202703']);
  run({ LAST_CHECKED: '2027-03-09T00:00:00Z' });
  core = await read('core.json');
  assert.equal(core.checkedAt, '2027-03-09T00:00:00Z');
});
