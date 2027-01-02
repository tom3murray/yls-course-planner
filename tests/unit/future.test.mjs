// The short form of `npm run future` (tests/future/run.mjs). It uses a frozen copy of the terms up to Spring 2027, so a new term of the catalog can never fail it.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { replay } from '../future/replay.mjs';
import { decade } from '../future/decade.mjs';
const until = '202701', say = () => {}, inFolder = async (fn) => { const dir = mkdtempSync(join(tmpdir(), 'future-')); try { return await fn(join(dir, 'world')); } finally { rmSync(dir, { recursive: true, force: true }); } };

test('the last terms again, one by one: every build holds and the record agrees with a second count', async () => {
  assert.deepEqual(await inFolder((dir) => replay({ dir, last: 2, until, frozen: true, say })), []);
});
test('one invented year ahead: nothing stops, flips, gets lost or is counted wrongly', async () => {
  const { problems } = await inFolder((dir) => decade({ dir, years: 1, until, frozen: true, stopped: true, say })); assert.deepEqual(problems.map((p) => `${p.day}: ${p.text}`).slice(0, 10), []);
});
