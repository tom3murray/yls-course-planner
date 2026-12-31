import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { withPreloads } from '../../scripts/preload.mjs';

test('index.html asks for exactly the modules the first page imports', async () => {
  const html = await readFile(new URL('../../site/index.html', import.meta.url), 'utf8');
  assert.ok(html === await withPreloads(html), 'An import has changed. Run: node scripts/preload.mjs');
});
