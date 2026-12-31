// The words must be earned: past terms are forecast from earlier terms only (scripts/backtest.mjs), then each word is compared with what happened.
// And they must agree with the record beside them, on every page.
import test from 'node:test'; import assert from 'node:assert/strict'; import { readFileSync } from 'node:fs';
import { indexCore } from '../../site/js/lib/data.js'; import { chance } from '../../site/js/lib/format.js'; import { regularity, seasonChance } from '../../site/js/lib/regular.js'; import { likelyTeacher } from '../../site/js/lib/profhist.js'; import { usualTeachers } from '../../site/js/lib/usual.js';
import { backtest, called, right, mean } from '../../scripts/backtest.mjs';
const D = indexCore(JSON.parse(readFileSync(new URL('../../site/data/core.json', import.meta.url)))), rows = backtest(D);
test('Likely, Possible and Unlikely happen as often as the words say, one term ahead and two', () => {
  for (const ahead of [1, 2]) for (const [word, lo, hi] of [['Likely', 0.7, 1], ['Possible', 0.25, 0.5], ['Unlikely', 0, 0.2]]) {
    const l = rows.filter((r) => r.ahead === ahead && chance(r.p) === word), y = mean(l, (r) => r.y); assert.ok(l.length > 100 && y >= lo && y <= hi, `${word}, ${ahead} ahead: ${y} of ${l.length}`);
  }
});
test('a better record in a season never gets a weaker number, and every fall is the strongest', () => {
  for (let of = 1; of <= 12; of++) for (let n = 1; n <= of; n++) assert.ok(seasonChance(n, of) > seasonChance(n - 1, of));
  assert.deepEqual([4, 3, 2, 1, 0].map((n) => chance(seasonChance(n, 4))), ['Likely', 'Likely', 'Possible', 'Unlikely', 'Unlikely']);
  for (let of = 2; of <= 12; of++) assert.equal(seasonChance(of, of), 0.8);
});
test('every course: the estimate is the one its shown record gives, and the list names as usual only whom the other pages call probable', () => {
  for (const g of D.groups) {
    const r = regularity(g, D), u = usualTeachers(g, D); for (const s of ['fall', 'spring']) assert.equal(g.fc[s], seasonChance(r[s].ran, r[s].of), g.id);
    if (u) for (const s of ['fall', 'spring']) if (g.fc[s] >= 0.25) { const l = likelyTeacher(g, s, D); if (r[s].ran && l) assert.deepEqual(u.list.map((t) => t.name), l.names, g.id); }
  }
});
test('a professor called Probably teaches the course nine times in ten', () => { const p = mean(called(rows, 'Probably'), right); assert.ok(p >= 0.9, String(p)); });
test('the frozen copy that publishing tests against has the same estimates: copy site/data/core.json over it when the rule changes', () => {
  const F = indexCore(JSON.parse(readFileSync(new URL('../fixtures/core.json', import.meta.url))));
  for (const g of F.groups) { const r = regularity(g, F); for (const s of ['fall', 'spring']) assert.equal(g.fc[s], seasonChance(r[s].ran, r[s].of), g.id); }
});
