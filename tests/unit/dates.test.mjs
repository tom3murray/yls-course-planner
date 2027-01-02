import test from 'node:test'; import assert from 'node:assert/strict'; import { readFile } from 'node:fs/promises';
import { indexCore } from '../../site/js/lib/data.js'; import * as S from '../../site/js/lib/store.js'; import * as V from '../../site/js/lib/plans.js'; import * as P from '../../site/js/lib/planops.js'; import { saveDates, classCards } from '../../site/js/components/dates.js';
import { yearAsk } from '../../site/js/lib/dates.js'; import { onDay } from '../onday.mjs';
const D = indexCore(JSON.parse(await readFile(new URL('../fixtures/core.json', import.meta.url), 'utf8')));
const span = { start: '202503', grad: '202801' }, save = (p) => saveDates({ D, store: S }, p);
test('turning transfer on clears the first-term courses, in every start term and plan, and keeps the rest', () => {
  save(span); assert.equal(S.get().plan['202503'].length, 5); S.update('plan', (s) => { s.plan['202503'][0].crn = '10001'; s.plan['202503'].push({ g: 'evidence' }); }); V.addPlan('Two');
  save({ ...span, transfer: true }); for (const p of S.plansOf().list) assert.deepEqual(p.plan['202503'], [{ g: 'evidence' }]);
  save({ start: '202603', grad: '202801', transfer: true }); assert.deepEqual([...P.takenMap(S.get(), D).keys()].filter((g) => P.assignedEver().has(g)), []);
  S.update('plan', (s) => { s.plan['202603'] = [{ g: 'contracts-i' }]; }); save({ start: '202603', grad: '202803', transfer: true }); assert.equal(S.get().plan['202603'].length, 1, 'a later choice stays');
});
test('a class graduates in the same term for transfers, who join two terms later, and every choice keeps its place', () => {
  const a = classCards(), b = classCards(true); assert.deepEqual(a.map((x) => x.label), b.map((x) => x.label)); assert.ok(b[0].off); for (const i of [1, 2]) { assert.equal(b[i].text, a[i].text); assert.equal(b[i].start, P.addTerms(a[i].start, 2)); }
});
test('what year a student is in: on every day of a year the question and its answers mean the same class, whatever semester the site plans', async () => {
  for (let at = Date.parse('2027-01-01T12:00:00Z'); at < Date.parse('2028-02-01'); at += 864e5) { const day = new Date(at).toISOString().slice(0, 10), m = +day.slice(5, 7), y = +day.slice(0, 4);
    await onDay(day, () => {
      const ask = yearAsk(), [one, two, three, soon] = classCards(), summer = m >= 5 && m <= 8, fall = m >= 5 ? y : y - 1; // the fall of the school year that is meant
      assert.equal(ask.text, summer ? `What year will you be in Fall ${y}?` : 'What year of law school are you in now?', day); assert.equal(ask.short, summer ? `Your year in Fall ${y}:` : '');
      assert.deepEqual([one, two, three].map((x) => [x.label, x.start, x.grad]), [['1L', `${fall}03`, `${fall + 3}01`], ['2L', `${fall - 1}03`, `${fall + 2}01`], ['3L', `${fall - 2}03`, `${fall + 1}01`]], day);
      assert.equal(soon.start, `${fall + 1}03`); assert.equal(soon.label, `Starting in Fall ${fall + 1}`); const t = classCards(true); assert.deepEqual([t[1].start, t[1].grad], [`${fall}03`, two.grad], 'a transfer joins in the second year');
    })();
  }
});
