import test from 'node:test'; import assert from 'node:assert/strict'; import { readFile } from 'node:fs/promises';
import { indexCore } from '../../site/js/lib/data.js'; import * as S from '../../site/js/lib/store.js'; import * as V from '../../site/js/lib/plans.js'; import * as P from '../../site/js/lib/planops.js'; import { saveDates, classCards } from '../../site/js/components/dates.js';
const D = indexCore(JSON.parse(await readFile(new URL('../../site/data/core.json', import.meta.url), 'utf8')));
const span = { start: '202503', grad: '202801' }, save = (p) => saveDates({ D, store: S }, p);
test('turning transfer on clears the first-term courses, in every start term and plan, and keeps the rest', () => {
  save(span); assert.equal(S.get().plan['202503'].length, 5); S.update('plan', (s) => { s.plan['202503'][0].crn = '10001'; s.plan['202503'].push({ g: 'evidence' }); }); V.addPlan('Two');
  save({ ...span, transfer: true }); for (const p of S.plansOf().list) assert.deepEqual(p.plan['202503'], [{ g: 'evidence' }]);
  save({ start: '202603', grad: '202801', transfer: true }); assert.deepEqual([...P.takenMap(S.get(), D).keys()].filter((g) => P.assignedEver().has(g)), []);
  S.update('plan', (s) => { s.plan['202603'] = [{ g: 'contracts-i' }]; }); save({ start: '202603', grad: '202803', transfer: true }); assert.equal(S.get().plan['202603'].length, 1, 'a later choice stays');
});
test('a class graduates in the same term for transfers, who join two terms later, and every choice keeps its place', () => {
  const a = classCards(D), b = classCards(D, true); assert.deepEqual(a.map((x) => x.label), b.map((x) => x.label)); assert.ok(b[0].off); for (const i of [1, 2]) { assert.equal(b[i].text, a[i].text); assert.equal(b[i].start, P.addTerms(a[i].start, 2)); }
});
