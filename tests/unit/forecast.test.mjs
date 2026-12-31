import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { forecastAll } from '../../scripts/forecast.mjs';

const terms = ['202303', '202401', '202403', '202501', '202503', '202601', '202603', '202701']
  .map((code) => ({ code, season: code.endsWith('03') ? 'fall' : 'spring', label: code }));
const byId = new Map();
const course = (id, codes, prof) => ({ id, offered: codes.map((t) => { const oid = `${t}-${id}`; byId.set(oid, { t, prof: [prof], en: 'open', req: [], title: id }); return oid; }) });
const falls = terms.filter((t) => t.season === 'fall').map((t) => t.code);
const all = terms.map((t) => t.code);
const groups = [];
for (let i = 0; i < 20; i++) {
  groups.push(course(`every${i}`, all, `A${i}`), course(`fall${i}`, falls, `B${i}`), course(`once${i}`, [terms[i % 8].code], `C${i}`));
}
forecastAll(groups, byId, terms);
const [every, fall, once] = groups;

test('probabilities are bounded and follow the season pattern', () => {
  for (const g of groups) for (const p of Object.values(g.fc)) assert.ok(p >= 0 && p <= 1);
  assert.ok(every.fc.fall >= 0.75 && every.fc.spring >= 0.75);
  assert.ok(fall.fc.fall >= 0.75 && fall.fc.spring < 0.25);
});
test('a course seen once is not called likely', () => {
  assert.ok(once.fc.fall < 0.5 && once.fc.spring < 0.5);
});
test('reasons are plain sentences', () => {
  assert.equal(every.fcWhy.spring, 'Offered in 4 of the last 4 springs.');
  assert.equal(fall.fcWhy.spring, 'Not offered in any of the last 4 springs.');
  assert.match(once.fcWhy.fall, /^Listed only once/);
});
test('very little history still gives an answer', () => {
  const g = course('new', ['202303'], 'Z');
  forecastAll([g], byId, terms.slice(0, 1));
  assert.ok(g.fc.fall < 0.75 && g.fc.spring >= 0);
});

test('an unbroken streak in one season is called very likely there and unlikely in the other', () => {
  assert.ok(fall.fc.fall >= 0.75, String(fall.fc.fall));
  const real = JSON.parse(readFileSync(new URL('../../site/data/core.json', import.meta.url))), offs = new Map(real.offerings.map((o) => [`${o.t}-${o.crn}`, o])), by = new Map(real.groups.map((g) => [g.id, { id: g.id, offered: [] }]));
  for (const [id, o] of offs) by.get(o.g).offered.push(id); for (const g of by.values()) g.offered.sort();
  forecastAll([...by.values()], offs, real.terms); const x = by.get('corporate-finance-in-modern-society');
  if (new Set(x.offered.map((i) => i.slice(0, 6))).size === 4) assert.ok(x.fc.spring >= 0.75 && x.fc.fall < 0.25, JSON.stringify(x.fc));
});
