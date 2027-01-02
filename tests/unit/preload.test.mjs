import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { withPreloads } from '../../scripts/preload.mjs';
import { existsSync } from 'node:fs';

test('index.html asks for exactly the modules the first page imports', async () => {
  const html = await readFile(new URL('../../site/index.html', import.meta.url), 'utf8');
  assert.ok(html === await withPreloads(html), 'An import has changed. Run: node scripts/preload.mjs');
});

test('a style sheet that waits is known to the offline copy, and nothing else fetches it with the first page', async () => {
  const at = new URL('../../site/', import.meta.url), html = await readFile(new URL('index.html', at), 'utf8'), late = [...html.matchAll(/<link rel="stylesheet" data-href="([^"]+)">/g)].map((m) => m[1]); assert.ok(late.length > 8);
  const links = new Function('ROOT', /function links[^]*?\n}/.exec(await readFile(new URL('sw.js', at), 'utf8'))[0] + 'return links;')('https://x.test/'), found = links('https://x.test/index.html', html);
  for (const f of late) { assert.ok(existsSync(new URL(f, at)), f); assert.ok(found.includes('https://x.test/' + f), f); assert.ok(!html.includes(` href="${f}"`), f); }
});
