// The address of the site stands in one place, and the publishing step fills it in.
import test from 'node:test'; import assert from 'node:assert/strict'; import { execFileSync } from 'node:child_process'; import { readFileSync } from 'node:fs'; import { fileURLToPath } from 'node:url';
import { addressed } from '../../scripts/address.mjs';
const root = fileURLToPath(new URL('../../', import.meta.url)), html = readFileSync(root + 'site/index.html', 'utf8');
test('a fork or a new owner gets its own address', () => {
  for (const site of ['https://new.github.io/plan', 'https://new.github.io/plan/']) { const h = addressed(html, site, 'https://github.com/new/plan'); assert.ok(h.includes('og:url" content="https://new.github.io/plan/"')); assert.ok(h.includes('content="https://new.github.io/plan/og.png"')); assert.ok(h.includes('<link rel="help" href="https://github.com/new/plan/issues">')); assert.equal(h.split('\n').length, html.split('\n').length); }
  assert.throws(() => addressed('<html>', 'https://a.test/', 'x'), /has no/);
});
test('no other file names an owner', () => {
  const owner = /rel="help" href="https:\/\/github\.com\/([^/]+)/.exec(html)[1], found = execFileSync('git', ['grep', '-lI', owner, '--', 'site', 'scripts', 'scraper', 'docs', '.github', 'README.md', ':!site/data'], { cwd: root, encoding: 'utf8' }).trim();
  assert.equal(found, 'site/index.html');
});
