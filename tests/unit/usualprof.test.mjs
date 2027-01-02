// Whoever taught a course last, once, is not the usual professor: the one who taught it in more of the last four falls is named beside.
import './known.mjs';
import test from 'node:test'; import assert from 'node:assert/strict'; import { readFileSync } from 'node:fs';
import { indexCore } from '../../site/js/lib/data.js'; import { lastSaid, oftenSaid, otherOf, whoIn } from '../../site/js/lib/usual.js';
const D = indexCore(JSON.parse(readFileSync(new URL('../fixtures/core.json', import.meta.url))));
test('Business Organizations in fall: Morley in 2026, and Macey in 3 of the last 4 falls', () => {
  const g = D.groups.find((x) => x.title === 'Business Organizations'), { people } = whoIn(g, 'fall', D), b = otherOf(people); assert.equal(people[0].brief, 'Morley'); assert.equal(people[0].ran, 1); assert.equal(oftenSaid(b), 'Macey in 3 of the last 4 falls'); assert.match(lastSaid(g, 'fall', D), /^Morley in 2026.*; Macey in 3 of the last 4 falls$/);
});
test('with nobody more frequent, the one before is named as before', () => { const p = (ran, t) => ({ ran, t }), a = p(2, '202603'), b = p(1, '202503'), c = p(2, '202303'); assert.equal(otherOf([a, b, c]), b); assert.equal(otherOf([p(1, '202603'), b, c]), c); assert.equal(otherOf([a]), undefined); });
