import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { indexCore } from '../../site/js/lib/data.js';
import { blank } from '../../site/js/lib/store.js';
import { audit, gaps, effectiveTerm, takenMap } from '../../site/js/lib/requirements.js';

const T = ['202503', '202601', '202603', '202701', '202703', '202801'];
const mk = (rows) => { // [group, {offering fields}]
  const offerings = rows.map(([g, x], i) => ({ id: `${x.t ?? '202701'}-${i}`, crn: String(i), t: '202701', g, title: g, u: 3, en: 'limited', ev: '', gm: 1, req: [], ...x }));
  const ids = [...new Set(rows.map((r) => r[0]))];
  return indexCore({ next: '202701', terms: T.map((code) => ({ code })), offerings, profs: [], groups: ids.map((id) => ({ id, title: id, offered: offerings.filter((o) => o.g === id).map((o) => o.id) })) });
};
const D = mk([['both', { req: ['pr', 'exp'] }], ['clinic', { u: 4, req: ['exp'], en: 'clinic' }], ['ethics', { u: 2, req: ['pr'] }], ['crim', { req: ['crim'] }], ['paper', { ev: 'Paper Required' }], ['cf', { gm: 3 }], ['tiny', { u: 1, req: ['pr'] }], ['flex', { u: 2, u2: 4, gm: 2 }], ['culture', { req: ['ccc'] }], ['clinicB', { u: 4, req: ['exp'], en: 'clinic' }], ['cfbig', { u: 12, gm: 3 }], ['big', { u: 14 }], ['nine', { u: 9 }]]);
const run = (plan, profile = { start: '202503' }) => { const s = blank(); Object.assign(s.profile, profile); s.plan = plan; const a = audit(s, D); return { ...a, get: (id) => a.items.find((i) => i.id === id), term: (c) => a.terms.find((t) => t.code === c) }; };

test('an empty plan credits only the fixed first term', () => {
  const a = run({}); assert.equal(a.get('units').have, 17); assert.match(a.get('units').text, /Add 66 more/); assert.equal(a.get('exp').status, 'short'); assert.equal(a.get('saw').status, 'short');
  assert.match(a.term('202601').warnings[0], /No courses entered/);
});
test('no start term means no first-term credit and no invented deadline', () => { const a = run({}, {}); assert.equal(a.get('units').have, 0); assert.equal(a.get('writingdeadline'), undefined); });
test('done and planned are separate', () => { const e = run({ 202601: [{ g: 'clinic' }], 202703: [{ g: 'clinicB' }] }).get('exp'); assert.deepEqual([e.have, e.planned, e.status], [4, 4, 'ontrack']); });
test('one course never counts as both PR and experiential', () => {
  const a = run({ 202703: [{ g: 'both' }, { g: 'clinic' }] }); assert.equal(a.get('pr').status, 'ontrack'); assert.equal(a.get('exp').planned, 4); assert.match(a.get('exp').text, /4 of 6 experiential units planned\. Add 2 more\./);
  const b = run({ 202703: [{ g: 'both' }, { g: 'clinic' }, { g: 'ethics' }] }); assert.equal(b.get('pr').status, 'ontrack'); assert.equal(b.get('exp').status, 'ontrack');
});
test('a student tag beats the automatic choice', () => { const a = run({ 202703: [{ g: 'both', tag: 'exp' }] }); assert.equal(a.get('pr').status, 'short'); assert.equal(a.get('exp').planned, 3); });
test('PR needs one course of 2 units', () => assert.equal(run({ 202603: [{ g: 'tiny' }], 202703: [{ g: 'tiny' }] }).get('pr').status, 'short'));
test('writing is never assumed; a paper course is suggested for the Substantial Paper, never for the SAW', () => { const a = run({ 202703: [{ g: 'paper' }] }), s = a.get('saw'); assert.equal(s.status, 'short'); assert.match(s.text, /supervise and approve/); assert.doesNotMatch(s.text, /may qualify/); assert.equal(s.need_key, null); assert.match(a.get('sp').text, /may qualify: paper/); });
test('a SAW written in a credit/fail course must be graded, so it counts; ungraded student work does not', () => { const a = run({ 202703: [{ g: 'cf', tag: 'saw' }] }); assert.equal(a.get('saw').status, 'ontrack'); assert.equal(a.get('graded').planned, 3); assert.equal(run({ 202703: [{ custom: 'Law journal', u: 3, tag: 'saw' }] }).get('saw').status, 'short'); assert.equal(run({ 202703: [{ g: 'cf', tag: 'sp' }] }).get('sp').status, 'ontrack'); });
test('writing deadline follows the penultimate term', () => {
  const ok = run({ 202701: [{ g: 'paper', tag: 'sp' }] }).get('writingdeadline'); assert.equal(ok.status, 'ontrack'); assert.match(ok.text, /August 1, 2027/);
  assert.equal(run({ 202703: [{ g: 'paper', tag: 'sp' }] }).get('writingdeadline').status, 'short');
  assert.match(run({}, { start: '202503', joint: true, grad: '202903' }).get('writingdeadline').text, /by December 22, 2026/); assert.match(run({}, { start: '202603', joint: true, grad: '203003' }).get('writingdeadline').text, /December 22, 2027/);
});
test('term load, second-term grades, and limits', () => {
  const a = run({ 202601: [{ g: 'cfbig' }], 202703: [{ g: 'crim' }, { g: 'big' }], 202801: [{ custom: 'Supervised research', u: 7 }, { custom: 'Law journal', u: 6 }] });
  assert.match(a.term('202601').warnings.join(), /at least 9 graded/); assert.match(a.term('202703').warnings.join(), /over the 16-unit/); assert.match(a.term('202801').warnings.join(), /At most 6 units/); assert.equal(a.get('student').status, 'over'); assert.equal(a.get('units').planned, 17 + 7 + 5); assert.equal(a.get('crim').status, 'ontrack');
});
test('variable units give a range and do not warn when the range fits', () => { const t = run({ 202703: [{ g: 'flex' }, { g: 'nine' }] }).term('202703'); assert.deepEqual([t.lo, t.hi, t.warnings.length], [11, 13, 0]); });
test('next term counts the active schedule together with anything added on the plan', () => {
  const s = blank(); s.profile.start = '202503'; s.sched['202701'] = { active: 0, list: [{ name: 'A', picks: ['1'] }] };
  assert.equal(audit(s, D).items.find((i) => i.id === 'exp').planned, 4); s.plan['202701'] = [{ g: 'crim' }];
  const a = audit(s, D); assert.equal(a.items.find((i) => i.id === 'exp').planned, 4); assert.equal(a.items.find((i) => i.id === 'crim').status, 'ontrack');
});
test('a cross-cultural clinic after the first clinic is flagged', () => { assert.equal(run({ 202603: [{ g: 'clinic' }], 202703: [{ g: 'culture' }] }).get('ccc').status, 'short'); assert.equal(run({ 202603: [{ g: 'culture' }] }).get('ccc').status, 'done'); assert.equal(run({}, { start: '202203' }).get('ccc'), undefined); });
test('real data: fast, and every item has text and an official source', () => {
  const R = indexCore(JSON.parse(readFileSync(new URL('../../site/data/core.json', import.meta.url)))), s = blank(); s.profile.start = '202503';
  for (const t of T.slice(1)) s.plan[t] = R.groups.slice(0, 5).map((g) => ({ g: g.id }));
  const t0 = performance.now(); for (let i = 0; i < 100; i++) audit(s, R); assert.ok((performance.now() - t0) / 100 < 5);
  for (const i of audit(s, R).items) { assert.ok(i.text.length > 10); assert.match(i.source.url, /yale\.edu/); assert.doesNotMatch(i.text, /undefined|NaN|—/); }
});

const st = (plan, profile, more) => { const s = blank(); Object.assign(s.profile, { start: '202503' }, profile); s.plan = plan; return Object.assign(s, more); };
const pick = (...picks) => ({ active: 0, list: [{ name: 'A', picks }] }), item = (s, id) => audit(s, D).items.find((i) => i.id === id);
test('a repeated course counts once and the term says so', () => {
  const s = st({ 202601: [{ g: 'crim' }], 202703: [{ g: 'crim' }] }), a = audit(s, D); assert.equal(a.items[0].have + a.items[0].planned, 20); assert.match(a.terms.find((t) => t.code === '202703').warnings.join(), /already have crim in Spring 2026/);
});
test('only one SAW counts, and the second is flagged', () => {
  const a = run({ 202603: [{ g: 'paper', tag: 'saw' }], 202703: [{ g: 'crim', tag: 'saw' }] }), i = a.get('saw'); assert.deepEqual([i.have, i.planned], [3, 0]); assert.match(i.text, /crim does not count/); assert.match(a.term('202703').warnings.join(), /Only one Supervised/);
});
test('transfers get no first-term credit, and their earlier credit adds up', () => {
  const s = st({ 202603: [{ g: 'clinic' }] }, { start: '202603', transfer: true, credit: { units: 30, crim: true, exp: 1 } }), a = audit(s, D), g = (id) => a.items.find((i) => i.id === id);
  assert.equal(g('units').have, 28 + 4, 'at most 28 units transfer'); assert.equal(g('first'), undefined); assert.equal(g('graded2'), undefined); assert.equal(g('crim').status, 'done'); assert.equal(g('exp').have, 5); assert.notEqual(g('terms').status, 'short'); assert.match(g('terms').text, /4 at Yale/); assert.equal(a.terms.length, 4);
});
test('units already finished are a running total, never counted twice', () => {
  const c = { credit: { units: 45, saw: true } }; assert.equal(item(st({}, c), 'units').have, 45); assert.equal(item(st({ 202601: [{ g: 'crim' }] }, c), 'units').have, 45);
  assert.equal(item(st({ 202603: [{ g: 'crim' }] }, { credit: { units: 30, asOf: '202603' } }), 'units').have, 33); assert.equal(item(st({}, c), 'saw').status, 'done'); assert.equal(item(st({}, c), 'writingdeadline').status, 'done');
});
test('terms away hold no units and push nothing into residence', () => {
  const s = st({ 202603: [{ g: 'crim' }] }, { away: ['202603'], grad: '202803' }), a = audit(s, D); assert.equal(a.items[0].have, 17); assert.equal(a.items.find((i) => i.id === 'crim').status, 'short'); assert.equal(a.items.find((i) => i.id === 'terms').have + a.items.find((i) => i.id === 'terms').planned, 6); assert.match(a.terms.find((t) => t.code === '202603').warnings[0], /term away/); assert.equal(takenMap(s, D).size, 5);
});
test('a past term without entries uses its schedule, and picks before the start do not count', () => {
  const E = mk([['crim', { t: '202603', req: ['crim'] }], ['x', {}]]), s = st({}, {}, { sched: { 202603: pick('0'), 202701: pick('1') } }); assert.equal(effectiveTerm(s, '202603', E).origin, 'schedule'); assert.equal(takenMap(s, E).get('crim'), '202603'); assert.equal(audit(s, E).items.find((i) => i.id === 'crim').status, 'done');
  s.profile.start = '202703'; assert.equal(effectiveTerm(s, '202701', E).origin, 'before'); assert.equal(audit(s, E).items[0].have, 0); assert.equal(audit(s, E).items[0].planned, 17);
});
test('open slots ask to be kept graded instead of showing a shortfall', () => {
  const open = (u) => ({ g: null, custom: 'Open slot: a class you choose later', u }), i = item(st({ 202601: [{ g: 'crim' }, open(9)] }), 'graded2'); assert.equal(i.status, 'ontrack'); assert.match(i.text, /Keep 6 of your 9 units without a chosen class graded/);
});
test('variable units read as a range in the total', () => { const i = item(st({ 202703: [{ g: 'flex' }] }), 'units'); assert.deepEqual([i.planned, i.hi], [2, 21]); assert.match(i.text, /^19–21 of 83/); });
test('unmet items say which courses fix them, and gaps fit the student', () => {
  assert.equal(item(st({}), 'sp').need_key, 'writing'); assert.equal(item(st({}), 'units').need_key, null); assert.equal(item(st({ 202703: [{ g: 'crim' }] }), 'crim').need_key, null);
  assert.deepEqual(gaps(st({}, { start: '202603' }), D).map((g) => g.key), ['crim', 'graded']); assert.deepEqual(gaps(st({}, { start: '202701' }), D), []); assert.deepEqual(gaps(st({}, { start: '202703' }), D), []);
  assert.deepEqual(gaps(st({}), D).map((g) => g.key), ['crim', 'writing', 'pr', 'exp', 'ccc']);
});
test('a student near the end is told what blocks graduation and whether it fits', () => {
  const p = { start: '202403' }, line = (s) => audit(s, D).headline; assert.match(line(st({}, p)).text, /Add the courses you took/);
  const c = { ...p, credit: { units: 72, crim: true, exp: 6, saw: true, sp: true, graded: 51 } }; assert.match(line(st({ 202603: [{ g: 'culture' }] }, c)).text, /To graduate in Spring 2027 you still need 11 more units and a professional responsibility course\. This can fit in Spring 2027, your last term/);
  assert.match(line(st({}, { ...c, credit: { ...c.credit, units: 50 } })).text, /does not fit/); assert.equal(line(st({}, { start: '202603' })), null);
  assert.equal(line(st({ 202701: [{ g: 'ethics' }, { g: 'nine' }, { g: 'culture' }] }, c)).tone, 'ok');
});
test('courses outside the Law School are graded, and their units stay out of scheduled classes', () => {
  const a = run({ 202703: [{ custom: 'Economics', kind: 'outside', u: 4 }] }); assert.equal(a.get('graded').planned, 4); assert.equal(a.get('classroom').planned, 0);
});
test('an approved joint degree supplies one of the six terms', () => {
  const p = { start: '202503', joint: true, away: ['202603', '202703'], grad: '202901' }, i = run({}, { ...p, grad: '202801' }).get('terms'); assert.deepEqual([i.have, i.planned, i.status], [3, 2, 'short']);
  const j = run({}, p).get('terms'); assert.equal(j.status, 'ontrack'); assert.match(j.text, /joint-degree term/); assert.equal(run({}, { start: '202503', away: ['202603'], grad: '202801' }).get('terms').status, 'short', 'a plain leave supplies nothing');
});
test('any student in a clinic needs the second cross-cultural experience by then', () => {
  assert.match(run({ 202703: [{ g: 'clinic' }] }).get('ccc').text, /by your first clinic or placement, in Fall 2027/);
  assert.match(run({ 202603: [{ g: 'clinic' }], 202703: [{ g: 'culture' }] }).get('ccc').text, /Because you take a clinic or placement in Fall 2026/);
});
