import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { indexCore } from '../../site/js/lib/data.js';
import { blank } from '../../site/js/lib/store.js';
import { audit, assign } from '../../site/js/lib/requirements.js';

const T = ['202503', '202601', '202603', '202701', '202703', '202801'];
const mk = (rows) => { // [group, {offering fields}]
  const offerings = rows.map(([g, x], i) => ({ id: `${x.t ?? '202701'}-${i}`, crn: String(i), t: '202701', g, title: g, u: 3, en: 'limited', ev: '', gm: 1, req: [], ...x }));
  const ids = [...new Set(rows.map((r) => r[0]))];
  return indexCore({ next: '202701', terms: T.map((code) => ({ code })), offerings, profs: [], groups: ids.map((id) => ({ id, title: id, offered: offerings.filter((o) => o.g === id).map((o) => o.id) })) });
};
const D = mk([['both', { req: ['pr', 'exp'] }], ['clinic', { u: 4, req: ['exp'], en: 'clinic' }], ['ethics', { u: 2, req: ['pr'] }], ['crim', { req: ['crim'] }], ['paper', { ev: 'Paper Required' }], ['cf', { gm: 3 }], ['tiny', { u: 1, req: ['pr'] }], ['flex', { u: 2, u2: 4, gm: 2 }], ['culture', { req: ['ccc'] }]]);
const run = (plan, profile = { start: '202503' }) => { const s = blank(); Object.assign(s.profile, profile); s.plan = plan; const a = audit(s, D); return { ...a, get: (id) => a.items.find((i) => i.id === id), term: (c) => a.terms.find((t) => t.code === c) }; };

test('an empty plan credits only the fixed first term', () => {
  const a = run({}); assert.equal(a.get('units').have, 17); assert.match(a.get('units').text, /Add 66 more/); assert.equal(a.get('exp').status, 'short'); assert.equal(a.get('saw').status, 'short');
  assert.match(a.term('202601').warnings[0], /No courses entered/);
});
test('no start term means no first-term credit and no invented deadline', () => { const a = run({}, {}); assert.equal(a.get('units').have, 0); assert.equal(a.get('writingdeadline'), undefined); });
test('done and planned are separate', () => { const e = run({ 202601: [{ g: 'clinic' }], 202703: [{ g: 'clinic' }] }).get('exp'); assert.deepEqual([e.have, e.planned, e.status], [4, 4, 'ontrack']); });
test('one course never counts as both PR and experiential', () => {
  const a = run({ 202703: [{ g: 'both' }, { g: 'clinic' }] }); assert.equal(a.get('pr').status, 'ontrack'); assert.equal(a.get('exp').planned, 4); assert.match(a.get('exp').text, /4 of 6 experiential units planned\. Add 2 more\./);
  const b = run({ 202703: [{ g: 'both' }, { g: 'clinic' }, { g: 'ethics' }] }); assert.equal(b.get('pr').status, 'ontrack'); assert.equal(b.get('exp').status, 'ontrack');
});
test('a student tag beats the automatic choice', () => { const a = run({ 202703: [{ g: 'both', tag: 'exp' }] }); assert.equal(a.get('pr').status, 'short'); assert.equal(a.get('exp').planned, 3); });
test('PR needs one course of 2 units', () => assert.equal(run({ 202603: [{ g: 'tiny' }], 202703: [{ g: 'tiny' }] }).get('pr').status, 'short'));
test('writing is never assumed, but paper courses are suggested', () => { const s = run({ 202703: [{ g: 'paper' }] }).get('saw'); assert.equal(s.status, 'short'); assert.match(s.text, /may qualify: paper/); });
test('a credit/fail course cannot be the SAW but can be the Substantial Paper', () => { assert.equal(run({ 202703: [{ g: 'cf', tag: 'saw' }] }).get('saw').status, 'short'); assert.equal(run({ 202703: [{ g: 'cf', tag: 'sp' }] }).get('sp').status, 'ontrack'); });
test('writing deadline follows the penultimate term', () => {
  const ok = run({ 202701: [{ g: 'paper', tag: 'sp' }] }).get('writingdeadline'); assert.equal(ok.status, 'ontrack'); assert.match(ok.text, /August 1, 2027/);
  assert.equal(run({ 202703: [{ g: 'paper', tag: 'sp' }] }).get('writingdeadline').status, 'short');
  assert.match(run({}, { start: '202503', joint: true, grad: '202903' }).get('writingdeadline').text, /last day of Fall 2026 exams/);
});
test('term load, second-term grades, and limits', () => {
  const a = run({ 202601: [{ g: 'cf', u: 12 }], 202703: [{ g: 'crim', u: 17 }], 202801: [{ custom: 'Supervised research', u: 7 }, { custom: 'Law journal', u: 6 }] });
  assert.match(a.term('202601').warnings.join(), /at least 9 graded/); assert.match(a.term('202703').warnings.join(), /over the 16-unit/); assert.match(a.term('202801').warnings.join(), /At most 6 units/); assert.equal(a.get('student').status, 'over'); assert.equal(a.get('units').planned, 17 + 7 + 5); assert.equal(a.get('crim').status, 'ontrack');
});
test('variable units give a range and do not warn when the range fits', () => { const t = run({ 202703: [{ g: 'flex' }, { g: 'crim', u: 9 }] }).term('202703'); assert.deepEqual([t.lo, t.hi, t.warnings.length], [11, 13, 0]); });
test('the active schedule fills an empty next term, and a plan replaces it', () => {
  const s = blank(); s.profile.start = '202503'; s.sched['202701'] = { active: 0, list: [{ name: 'A', picks: ['1'] }] };
  assert.equal(audit(s, D).items.find((i) => i.id === 'exp').planned, 4); s.plan['202701'] = [{ g: 'crim' }]; assert.equal(audit(s, D).items.find((i) => i.id === 'exp').planned, 0);
});
test('a cross-cultural clinic after the first clinic is flagged', () => { assert.equal(run({ 202603: [{ g: 'clinic' }], 202703: [{ g: 'culture' }] }).get('ccc').status, 'short'); assert.equal(run({ 202603: [{ g: 'culture' }] }).get('ccc').status, 'done'); assert.equal(run({}, { start: '202203' }).get('ccc'), undefined); });
test('real data: fast, and every item has text and an official source', () => {
  const R = indexCore(JSON.parse(readFileSync(new URL('../../site/data/core.json', import.meta.url)))), s = blank(); s.profile.start = '202503';
  for (const t of T.slice(1)) s.plan[t] = R.groups.slice(0, 5).map((g) => ({ g: g.id }));
  const t0 = performance.now(); for (let i = 0; i < 100; i++) audit(s, R); assert.ok((performance.now() - t0) / 100 < 5);
  for (const i of audit(s, R).items) { assert.ok(i.text.length > 10); assert.match(i.source.url, /yale\.edu/); assert.doesNotMatch(i.text, /undefined|NaN|—/); }
});
