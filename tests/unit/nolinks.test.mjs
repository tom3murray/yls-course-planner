// The repository holds no symbolic links: one that points at itself once took the place of the installed packages.
import test from 'node:test'; import assert from 'node:assert/strict'; import { execFileSync } from 'node:child_process';
test('no symbolic link and no installed package is part of the repository', (t) => {
  let l; try { l = execFileSync('git', ['ls-files', '-s'], { cwd: new URL('../..', import.meta.url), encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'], maxBuffer: 1e8 }).split('\n'); } catch { return t.skip('not a git copy'); }
  assert.deepEqual(l.filter((x) => x.startsWith('120000') || /\tnode_modules(\/|$)/.test(x)), []);
});
test('no file holds the marks of a merge that was not finished', (t) => {
  let l; try { l = execFileSync('git', ['grep', '-lE', '^(<{7}|>{7}) ', '--', ':!*.json'], { cwd: new URL('../..', import.meta.url), encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }); } catch (e) { if (e.status === 1) l = ''; else return t.skip('not a git copy'); }
  assert.equal(l, '');
});
