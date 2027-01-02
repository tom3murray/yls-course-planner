// scripts/save-data.sh, on a small repository of its own.
import test from 'node:test'; import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process'; import { mkdtempSync, mkdirSync, writeFileSync, readFileSync, cpSync, rmSync } from 'node:fs'; import { join } from 'node:path'; import { tmpdir } from 'node:os';
const script = new URL('../../scripts/save-data.sh', import.meta.url).pathname;
function repo(t, build = "import { writeFileSync } from 'node:fs'; writeFileSync('site/data/core.json', 'built');") {
  const dir = mkdtempSync(join(tmpdir(), 'save-')), at = (...p) => join(dir, ...p); t.after(() => rmSync(dir, { recursive: true, force: true }));
  const env = { ...process.env, GITHUB_REF_NAME: 'main', GIT_CONFIG_GLOBAL: '/dev/null', GIT_AUTHOR_NAME: 'a', GIT_AUTHOR_EMAIL: 'a@x.test', GIT_COMMITTER_NAME: 'a', GIT_COMMITTER_EMAIL: 'a@x.test' };
  const git = (cwd, ...a) => execFileSync('git', a, { cwd, env, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }).trim(), put = (root, files) => { for (const [f, text] of Object.entries(files)) { mkdirSync(join(root, f, '..'), { recursive: true }); writeFileSync(join(root, f), text); } };
  git(dir, 'init', '-q', '--bare', '-b', 'main', 'origin.git'); git(at('origin.git'), 'config', 'uploadpack.allowAnySHA1InWant', 'true'); git(dir, 'clone', '-q', at('origin.git'), 'human');
  const commit = (files, date) => { put(at('human'), files); git(at('human'), 'add', '-A'); if (date) env.GIT_COMMITTER_DATE = date; git(at('human'), 'commit', '-q', '-m', 'x'); delete env.GIT_COMMITTER_DATE; git(at('human'), 'push', '-q', 'origin', 'HEAD:main'); return git(at('human'), 'rev-parse', 'HEAD'); };
  const save = (base, files) => { rmSync(at('new'), { recursive: true, force: true }); rmSync(at('job'), { recursive: true, force: true }); git(dir, 'clone', '-q', at('origin.git'), 'job'); git(at('human'), 'fetch', '-q'); git(at('human'), 'checkout', '-q', base); cpSync(at('human/data'), at('new'), { recursive: true }); git(at('human'), 'checkout', '-q', 'main'); put(at('new'), files); return execFileSync('bash', [script, at('new'), base], { cwd: at('job'), env, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }); };
  const shows = (f) => git(at('origin.git'), 'show', 'main:' + f);
  return { commit, save, shows, count: () => +git(at('origin.git'), 'rev-list', '--count', 'main'), first: (date) => commit({ 'scripts/build-data.mjs': build, 'data/raw/_status.json': '{"checkedAt":"1","terms":[]}', 'data/raw/1.json': 'old', 'data/aliases.json': '{}', 'site/data/core.json': 'old' }, date) };
}
test('saves what changed, and does not commit when only the check time did', (t) => {
  const r = repo(t), base = r.first(); assert.match(r.save(base, { 'raw/_status.json': '{"checkedAt":"2","terms":[]}' }), /No changes/); assert.equal(r.count(), 1);
  assert.match(r.save(base, { 'raw/1.json': 'new', 'raw/2.json': 'term' }), /Saved: Update/); assert.equal(r.shows('data/raw/1.json'), 'new'); assert.equal(r.shows('data/raw/2.json'), 'term'); assert.equal(r.shows('site/data/core.json'), 'built');
});
test('a new time stamp on a class alone is no change', (t) => {
  const row = (title, at) => JSON.stringify([{ title, updated: at }], null, 1), r = repo(t), base = r.commit({ 'data/raw/3.json': row('A', '1') }, r.first() && undefined);
  assert.match(r.save(base, { 'raw/3.json': row('A', '2') }), /No changes/); assert.match(r.save(base, { 'raw/3.json': row('B', '2') }), /Saved/); assert.equal(r.shows('data/raw/3.json'), row('B', '2'));
});
test('keeps what a person changed on main meanwhile', (t) => {
  const r = repo(t), base = r.first(); r.commit({ 'data/aliases.json': '{"a":"b"}', 'note.md': 'x' });
  assert.match(r.save(base, { 'raw/1.json': 'new' }), /Saved/); assert.equal(r.shows('data/aliases.json'), '{"a":"b"}'); assert.equal(r.shows('data/raw/1.json'), 'new');
});
test('an older reading never replaces a newer one', (t) => {
  const r = repo(t), base = r.first(); r.save(base, { 'raw/1.json': 'newest' }); assert.match(r.save(base, { 'raw/1.json': 'older' }), /not saved/); assert.equal(r.shows('data/raw/1.json'), 'newest');
});
test('code on main that cannot build does not hold back the data', (t) => {
  const r = repo(t, 'throw new Error("broken")'), base = r.first(); assert.match(r.save(base, { 'raw/1.json': 'new' }), /Saved/); assert.equal(r.shows('data/raw/1.json'), 'new'); assert.equal(r.shows('site/data/core.json'), 'old');
});
test('after 25 quiet days a commit keeps the schedules alive', (t) => {
  const r = repo(t), real = +execFileSync('date', ['+%s']) * 1000 /* git and the script go by the real day, not by TEST_DAY */, base = r.first(new Date(real - 26 * 864e5).toISOString()); assert.match(r.save(base, { 'raw/_status.json': '{"checkedAt":"2","terms":[]}' }), /heartbeat/); assert.equal(r.count(), 2);
});
test('the rules file belongs to people: a reading never writes it', (t) => {
  const r = repo(t), base = r.first(); r.commit({ 'data/degree-rules.json': 'with a mistake' }); const now = r.commit({ 'note.md': 'x' });
  assert.match(r.save(now, { 'degree-rules.json': 'an older one', 'raw/1.json': 'new' }), /Saved/); assert.equal(r.shows('data/degree-rules.json'), 'with a mistake'); assert.ok(base);
});
test('what goes live is made and uploaded where no package runs, and the limits of a run stay under the age at which it counts as hanging', () => {
  const yml = readFileSync(new URL('../../.github/workflows/site.yml', import.meta.url), 'utf8').split('\njobs:\n')[1].replace(/ # .*|^\s*#.*/gm, ''), jobs = Object.fromEntries(yml.split(/^ {2}(?=\w+:$)/m).filter((x) => x.trim()).map((x) => [x.match(/^\w+/)[0], x]));
  for (const [name, text] of Object.entries(jobs)) if (/upload-pages-artifact|name: catalog|(contents|pages|id-token): write/.test(text)) assert.doesNotMatch(text, /\bnp[mx]\b|test\.sh|scrape\.mjs|yearly\.mjs/, name);
  assert.match(jobs.build, /upload-pages-artifact/); assert.match(jobs.deploy, /needs: build/); assert.match(jobs.save, /-n catalog/);
  const sum = Object.values(jobs).reduce((n, x) => n + +x.match(/timeout-minutes: (\d+)/)[1], 0), hang = +readFileSync(new URL('../../scripts/start-if-due.sh', import.meta.url), 'utf8').match(/-lt (\d{4}) \]/)[1] / 60; assert.ok(sum <= 105 && sum < hang, `${sum} of ${hang} minutes`);
});
test('every file that a build writes counts as data, so that new data alone never runs the tests', () => {
  const at = (f) => readFileSync(new URL('../../' + f, import.meta.url), 'utf8'), made = [...at('scripts/build-data.mjs').matchAll(/(?:await write\(|writeFile\(new URL\()'([a-z]+\.json)'/g)].map((m) => m[1]);
  assert.ok(made.includes('core.json') && made.includes('past.json'), made.join()); for (const f of made) assert.ok(at('.github/workflows/site.yml').includes(`':!site/data/${f}'`), f);
});
