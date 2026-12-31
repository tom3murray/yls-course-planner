// The words must be earned: past terms are forecast from earlier terms only (scripts/backtest.mjs), then each word is compared with what happened.
import test from 'node:test'; import assert from 'node:assert/strict'; import { readFileSync } from 'node:fs';
import { indexCore } from '../../site/js/lib/data.js'; import { chance } from '../../site/js/lib/format.js'; import { backtest, called, right, mean } from '../../scripts/backtest.mjs';
const rows = backtest(indexCore(JSON.parse(readFileSync(new URL('../../site/data/core.json', import.meta.url)))));
test('Very likely, Likely, Possible and Unlikely happen as often as the words say, one term ahead and two', () => {
  for (const ahead of [1, 2]) for (const [word, lo, hi] of [['Very likely', 0.75, 1], ['Likely', 0.5, 0.75], ['Possible', 0.2, 0.5], ['Unlikely', 0, 0.2]]) {
    const l = rows.filter((r) => r.ahead === ahead && chance(r.p) === word), y = mean(l, (r) => r.y); assert.ok(l.length > 100 && y >= lo && y <= hi, `${word}, ${ahead} ahead: ${y} of ${l.length}`);
  }
});
test('a professor called Probably teaches the course far more often than one called Maybe', () => {
  const p = mean(called(rows, 'Probably'), right), m = mean(called(rows, 'Maybe'), right); assert.ok(p >= 0.85, String(p)); assert.ok(m >= 0.5 && m < p, String(m));
});
