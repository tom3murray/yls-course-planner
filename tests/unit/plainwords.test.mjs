// Small texts of My plan and the degree that once said too much, or something else than what is so. The walk through the years is in messages.test.mjs.
import { lines } from '../future/lib/page.mjs'; import { onDay } from '../onday.mjs'; import test from 'node:test'; import assert from 'node:assert/strict'; import { readFileSync } from 'node:fs';
import { indexCore } from '../../site/js/lib/data.js'; import * as store from '../../site/js/lib/store.js'; import { openDates } from '../../site/js/components/dates.js'; import { RULES } from '../../site/js/lib/degree.js';
import { clinicName, inTotal } from '../../site/js/lib/planops.js'; import { audit, riskText } from '../../site/js/lib/requirements.js'; import { openNeeds } from '../../site/js/lib/needs.js';
import { RANGE, unitLine } from '../../site/js/lib/schedule.js'; import { unitNote } from '../../site/js/components/compare.js'; 
const D = indexCore(JSON.parse(readFileSync(new URL('../fixtures/core.json', import.meta.url), 'utf8'))), X = D.next, y = +X.slice(0, 4), NOW = `${y}-01-05`, LATE = `${y}-03-15`;
const line = (s) => openNeeds(s, D).map((x) => x.before + (x.text ?? '')).join('');
const second = (credit = {}) => { const s = store.blank(); Object.assign(s.profile, { start: `${y - 2}03`, grad: `${y + 1}01`, credit: { units: 45, graded: 28, crim: true, asOf: X, ...credit } }); return s; };

test('a clinic is called by its name, however its two halves are written', () => {
  for (const t of ['Housing Clinic: Seminar', 'Housing Clinic - Seminar', 'Housing Clinic – Fieldwork', 'Housing Clinic : Fieldwork', 'Housing Clinic Seminar']) assert.equal(clinicName(t), 'Housing Clinic'); assert.equal(clinicName('Seminar'), 'Seminar'); assert.equal(clinicName('Seminar on Trusts'), 'Seminar on Trusts');
});
test('the units of a term are held against the rules in force', () => {
  const was = { ...RULES }; Object.assign(RULES, { min: 11, max: 18 }); Object.assign(RANGE, { min: 11, max: 18 }); try {
    assert.match(unitLine({ lo: 10, hi: 10, count: 3 })[1], /of at least 11/); assert.equal(/maximum/.test(unitLine({ lo: 17, hi: 17, count: 5 })[1]), false); assert.match(unitLine({ lo: 19, hi: 19, count: 5 })[1], /maximum of 18/);
    assert.match(unitNote({ lo: 9, hi: 9, count: 3 }), /2 units short of the minimum of 11/); assert.match(unitNote({ lo: 19, hi: 19, count: 3 }), /1 unit over the maximum of 18/); } finally { Object.assign(RULES, was); Object.assign(RANGE, { min: was.min, max: was.max }); }
});
test('"which units count" reads well when one is left', () => { assert.equal(riskText(1, 1), 'Your next unit must count'); assert.match(riskText(3, 3), /^All of your next 3 units/); });
test('a running total covers the terms that were over when it was written, and not one that still runs', () => {
  const s = second({ asOf: X }); assert.equal(inTotal(s, `${y - 1}03`, D), true); assert.equal(inTotal(s, X, D), false); assert.equal(inTotal(second({ asOf: `${y - 1}03` }), `${y - 1}03`, D), false);
});
test('a cross-cultural course that came due with a clinic long ago is not on the list of what to take', onDay(NOW, () => {
  const clinic = D.byTerm.get(`${y - 1}03`).find((o) => o.en === 'clinic' && !o.req.includes('ccc') && audit(at(o), D).items.find((i) => i.id === 'ccc').missed); assert.ok(clinic);
  function at(o) { const s = second(); s.plan[`${y - 1}03`] = [{ g: o.g, crn: o.crn }]; return s; } assert.doesNotMatch(line(at(clinic)), /cross-cultural/); assert.match(line(second()), /cross-cultural/);
}));
test('the warning about the first paper stops once nobody can register for that term any more', async () => {
  const s = second({ units: 66, graded: 40, pr: true, exp: 6, ccc: true }); s.profile.start = `${y - 3}03`; s.profile.grad = `${y}03`; const say = /cannot register/;
  await onDay(NOW, () => assert.match(line(s), say))(); await onDay(LATE, () => assert.doesNotMatch(line(s), say))();
});
test('a student is asked for the units of the terms that are over, not of the one that still runs', onDay(`${y - 1}-12-10`, async () => {
  const s = second({ units: undefined }); store.replaceAll(s); store.useCatalog(D); openDates({ D, store, preset: {} }); const text = lines(document.body).join('\n'); assert.match(text, new RegExp(`Enter your totals through Spring ${y - 1}`));
}));
