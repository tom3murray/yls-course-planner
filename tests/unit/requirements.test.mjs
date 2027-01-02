import { onDay } from '../onday.mjs';
import { cpu } from '../cpu.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import './known.mjs';
import { readFileSync } from 'node:fs';
import { came, useDates } from '../../site/js/lib/dates.js'; import { indexCore } from '../../site/js/lib/data.js';
import { blank } from '../../site/js/lib/store.js'; import { firstTerms } from '../../scripts/firstterm.mjs';
import * as P from '../../site/js/lib/planops.js';
import { audit, assign, gaps, effectiveTerm, takenMap } from '../../site/js/lib/requirements.js';

const T = ['202503', '202601', '202603', '202701', '202703', '202801'];
const mk = (rows) => { // [group, {offering fields}]
  const offerings = rows.map(([g, x], i) => ({ id: `${x.t ?? '202701'}-${i}`, crn: String(i), t: '202701', g, title: g, u: 3, en: 'limited', ev: '', gm: 1, req: [], prof: [], ...x }));
  const ids = [...new Set(rows.map((r) => r[0]))];
  return indexCore({ next: '202701', terms: [...new Set([...T, ...offerings.map((o) => o.t)])].sort().map((code) => ({ code })), offerings, profs: [], groups: ids.map((id) => ({ id, title: id, offered: offerings.filter((o) => o.g === id).map((o) => o.id) })) });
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
test('the writing deadline is the day of Yale’s calendar, and August 1 without one', (t) => {
  t.after(() => { came.certify = {}; }); const text = () => run({ 202701: [{ g: 'paper', tag: 'sp' }] }).get('writingdeadline').text; useDates({ certify: {} }); assert.match(text(), /by about August 1, 2027, .*August 1 is the usual day\. Yale’s calendar has not given one for 2027, so check with the registrar\./); useDates({ certify: { 202703: '2027-08-02' } }); assert.match(text(), /by August 2, 2027/);
});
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
test('a cross-cultural course after a finished first clinic counts, but its timing is flagged', () => { const c = run({ 202603: [{ g: 'clinic' }], 202703: [{ g: 'culture' }] }).get('ccc'); assert.deepEqual([c.status, c.check], ['ontrack', true]); assert.equal(run({ 202603: [{ g: 'culture' }] }).get('ccc').status, 'done'); assert.equal(run({}, { start: '202203' }).get('ccc'), undefined); });
test('real data: fast, and every item has text and an official source', () => {
  const R = indexCore(JSON.parse(readFileSync(new URL('../fixtures/core.json', import.meta.url)))), s = blank(); s.profile.start = '202503';
  for (const t of T.slice(1)) s.plan[t] = R.groups.slice(0, 5).map((g) => ({ g: g.id }));
  const t0 = cpu(); for (let i = 0; i < 100; i++) audit(s, R); assert.ok((cpu() - t0) / 100 < 5);
  for (const i of audit(s, R).items) { assert.ok(i.text.length > 10); assert.match(i.source.url, /yale\.edu/); assert.doesNotMatch(i.text, /undefined|NaN|—/); }
});

const st = (plan, profile, more) => { const s = blank(); Object.assign(s.profile, { start: '202503' }, profile); s.plan = plan; return Object.assign(s, more); };
const pick = (...picks) => ({ active: 0, list: [{ name: 'A', picks }] }), item = (s, id) => audit(s, D).items.find((i) => i.id === id);
test('the units of a repeated course are not sure, so they only raise the upper end of the total; listed twice in one term it counts once', () => {
  const s = st({ 202601: [{ g: 'crim' }], 202703: [{ g: 'crim' }] }), a = audit(s, D); assert.equal(a.items[0].have + a.items[0].planned, 20); assert.equal(a.items[0].hi, 23); assert.equal(a.terms.find((t) => t.code === '202703').lo, 3, 'the term still holds them'); assert.match(a.terms.find((t) => t.code === '202703').warnings.join(), /already have crim in Spring 2026\. Its units may not count, so ask the registrar/);
  assert.match(a.items.find((i) => i.id === 'graded').courses.find((c) => c.term === '202703').why, /Repeats Spring 2026\. Ask the registrar/);
  assert.equal(audit(st({ 202703: [{ g: 'crim' }, { g: 'crim' }] }), D).items[0].planned, 3);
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
  const E = mk([['crim', { t: '202603', req: ['crim'] }], ['x', {}]]), s = st({}, {}, { sched: { 202603: pick('0'), 202701: pick('1') }, bids: { 202603: { status: { [pick('0').list[0].picks[0]]: 'in' } } } }); assert.equal(effectiveTerm(s, '202603', E).origin, 'schedule'); assert.equal(takenMap(s, E).get('crim'), '202603'); assert.equal(audit(s, E).items.find((i) => i.id === 'crim').status, 'done');
  s.profile.start = '202703'; assert.equal(effectiveTerm(s, '202701', E).origin, 'before'); assert.equal(audit(s, E).items[0].have, 0); assert.equal(audit(s, E).items[0].planned, 17);
});
test('open slots ask to be kept graded instead of showing a shortfall', () => {
  const open = (u) => ({ g: null, custom: 'Open slot: a class you choose later', u }), i = item(st({ 202601: [{ g: 'crim' }, open(9)] }), 'graded2'); assert.equal(i.status, 'ontrack'); assert.match(i.text, /At least 6 of your 9 units that are not in our list must have been graded\./);
});
test('variable units read as a range in the total', () => { const i = item(st({ 202703: [{ g: 'flex' }] }), 'units'); assert.deepEqual([i.planned, i.hi], [2, 21]); assert.match(i.text, /^19–21 of 83/); });
test('unmet items say which courses fix them, and gaps fit the student', () => {
  assert.equal(item(st({}), 'sp').need_key, 'writing'); assert.equal(item(st({}), 'units').need_key, null); assert.equal(item(st({ 202703: [{ g: 'crim' }] }), 'crim').need_key, null);
  assert.deepEqual(gaps(st({}, { start: '202603' }), D).map((g) => g.key), ['crim', 'graded']); assert.deepEqual(gaps(st({}, { start: '202701' }), D), []); assert.deepEqual(gaps(st({}, { start: '202703' }), D), []);
  assert.deepEqual(gaps(st({}), D).map((g) => g.key), ['crim', 'writing', 'pr', 'exp', 'ccc']);
});
test('a student near the end is told what blocks graduation and whether it fits', () => {
  const p = { start: '202403' }, line = (s) => audit(s, D).headline; assert.match(line(st({}, p)).text, /^Add what you took in Spring 2025, Fall 2025, Spring 2026, and Fall 2026 to see/);
  const c = { ...p, credit: { units: 72, crim: true, exp: 6, saw: true, sp: true, graded: 51 } }; assert.match(line(st({ 202603: [{ g: 'culture' }] }, c)).text, /To graduate in Spring 2027 you still need 11 more units and a professional responsibility course\. This can fit in Spring 2027, your last term/);
  assert.match(line(st({}, { ...c, credit: { ...c.credit, units: 50 } })).text, /does not fit/); assert.equal(line(st({}, { start: '202603' })), null);
  assert.equal(line(st({ 202701: [{ g: 'ethics' }, { g: 'nine' }, { g: 'culture' }] }, c)).tone, 'ok');
});
test('courses outside the Law School are graded, and their units stay out of scheduled classes', () => {
  const a = run({ 202703: [{ custom: 'Economics', kind: 'outside', u: 4 }] }); assert.equal(a.get('graded').planned, 4); assert.equal(a.get('classroom').planned, 0);
});
test('an approved joint degree supplies one of the six terms', () => {
  const p = { start: '202503', joint: true, away: ['202603', '202703'], grad: '202901' }, i = run({}, { ...p, grad: '202801' }).get('terms'); assert.deepEqual([i.have, i.planned, i.status], [3, 2, 'short']);
  const j = run({}, p).get('terms'); assert.equal(j.status, 'ontrack'); assert.equal(j.text, 'Your plan covers 7 terms: 6 at the Law School and 1 from your joint degree. No other term away counts.'); assert.equal(i.text, 'Your plan covers 5 of 6 terms: 4 at the Law School and 1 from your joint degree. No other term away counts. Check your graduation term.'); assert.equal(run({}, { start: '202503', away: ['202603'], grad: '202801' }).get('terms').status, 'short', 'a plain leave supplies nothing');
});
test('any student in a clinic needs the second cross-cultural experience by then', () => {
  const one = run({ 202703: [{ g: 'clinic' }] }).get('ccc'); assert.equal(one.by, '202703'); assert.match(one.text, /by Fall 2027, when you take your first clinic or placement \(clinic\)/);
  assert.match(run({ 202603: [{ g: 'clinic' }], 202703: [{ g: 'culture' }] }).get('ccc').text, /\(culture, Fall 2027\) comes after your first clinic or placement \(clinic, Fall 2026\)/);
  const late = run({ 202703: [{ g: 'clinic' }], 202801: [{ g: 'culture' }] }).get('ccc'); assert.equal(late.status, 'short'); assert.match(late.text, /comes too late/); assert.equal(late.courses[0].on, false);
  assert.equal(run({ 202701: [{ g: 'culture' }], 202703: [{ g: 'clinic' }], 202801: [{ g: 'culture' }] }).get('ccc').status, 'ontrack', 'one in time changes the status');
  assert.equal(run({ 202603: [{ g: 'clinic' }] }).get('ccc').status, 'short');
  const told = run({ 202603: [{ g: 'clinic' }] }, { start: '202503', credit: { ccc: true } }).get('ccc'); assert.deepEqual([told.status, told.check], ['done', undefined]);
});

test('every placement of up to four courses: none leaves fewer requirements unmet, or as many with fewer units to go', () => {
  const kinds = [['pr'], ['exp'], ['pr', 'exp']].flatMap((req) => [1, 2, 3, 4].flatMap((u) => ['202603', '202703'].map((term) => ({ req, u, term }))));
  const cost = (l, on, prior) => { const pr = prior.pr || l.some((x, i) => on[i] === 'pr' && x.u >= 2), a = Math.max(0, 6 - (prior.units ?? 0) - l.reduce((n, x, i) => n + (on[i] === 'exp' ? x.u : 0), 0)); return [+!pr + +(a > 0), (pr ? 0 : 2) + a]; };
  const best = (l, prior) => { let b = null; const go = (on) => { if (on.length === l.length) { const c = cost(l, on, prior); if (!b || c[0] < b[0] || (c[0] === b[0] && c[1] < b[1])) b = c; return; } for (const k of l[on.length].req) go([...on, k]); }; go([]); return b; };
  let n = 0; const check = (l) => { for (const prior of [{}, { pr: true }, { units: 3 }]) { const m = assign(l, '202701', { pr: !!prior.pr, exp: () => prior.units ?? 0 }); assert.deepEqual(cost(l, l.map((x) => m.get(x)), prior), best(l, prior), JSON.stringify([l, prior])); n++; } };
  const go = (l, from) => { if (l.length) check(l); if (l.length < 4) for (let i = from; i < kinds.length; i++) go([...l, { ...kinds[i] }], i); }; go([], 0); assert.ok(n > 60000);
});
test('a clinic goes to experiential units when an ethics course is the shorter way to finish, and can be moved', () => {
  const P = mk([['both4', { u: 4, req: ['pr', 'exp'], en: 'clinic' }], ['two', { u: 2, req: ['exp'] }]]), go = (tag) => { const s = blank(); s.profile.start = '202503'; s.plan = { 202603: [{ g: 'two' }, { g: 'both4', ...(tag && { tag }) }] }; const { items } = audit(s, P); return (id) => items.find((i) => i.id === id); };
  const a = go(); assert.deepEqual([a('exp').status, a('pr').status], ['done', 'short']); assert.deepEqual(a('pr').courses.map((c) => [c.title, c.on, c.why, c.to, c.i]), [['both4', false, 'Counts for experiential units instead', ['pr'], 1]]);
  const b = go('pr'); assert.deepEqual([b('exp').status, b('pr').status], ['short', 'done']); assert.deepEqual(b('exp').courses.map((c) => [c.title, c.on, c.to]), [['two', true, []], ['both4', false, ['exp']]]);
  const c = audit(Object.assign(blank(), { profile: { start: '202503', credit: { pr: true } }, plan: { 202603: [{ g: 'both4' }] } }), P); assert.equal(c.items.find((i) => i.id === 'exp').have, 4, 'a requirement marked as done takes no course');
});
test('a course that does not count says why', () => {
  const F = mk([['sem', { title: 'Tax Clinic: Seminar', u: 2, req: ['exp'], pair: ['1'] }], ['field', { title: 'Tax Clinic: Fieldwork', u: 2, req: ['exp'], pair: ['0'] }], ['cf', { gm: 3 }], ['tiny', { u: 1, req: ['pr'] }]]);
  const go = (plan) => { const s = blank(); s.profile.start = '202503'; s.plan = plan; const { items } = audit(s, F); return (id) => items.find((i) => i.id === id); }, why = (i) => i.courses.filter((c) => !c.on).map((c) => c.why).join();
  const a = go({ 202603: [{ g: 'field' }], 202701: [{ g: 'sem' }] }); assert.equal(a('exp').have + a('exp').planned, 2); assert.match(why(a('exp')), /only with its seminar in the same term/); assert.equal(a('units').have, 19, 'its units still count');
  assert.equal(go({ 202701: [{ g: 'field' }, { g: 'sem' }] })('exp').planned, 4);
  assert.equal(go({ 202603: [{ g: 'sem' }, { g: 'field' }], 202701: [{ g: 'sem' }] })('exp').planned, 2, 'a clinic may run on for another term'); assert.match(why(go({ 202603: [{ g: 'cf' }] })('graded')), /Credit\/fail/); assert.match(why(go({ 202603: [{ g: 'tiny' }] })('pr')), /Only 1 unit, and this needs 2/);
  assert.match(why(go({ 202603: [{ custom: 'Law journal', u: 3, tag: 'saw' }] })('saw')), /Ungraded work cannot count/);
});
test('the headline never offers room that is not there', () => {
  const E = mk([['ethics', { u: 2, req: ['pr'] }], ['full', { u: 16 }], ['range', { u: 13, u2: 16 }], ['culture', { req: ['ccc'], u: 3 }], ['old', { t: '202603', u: 9, u2: 12 }]]), base = { units: 70, crim: true, exp: 6, saw: true, sp: true, ccc: true, graded: 51 };
  const line = (plan, c) => { const s = blank(); s.profile = { start: '202403', grad: '202701', joint: false, credit: { ...base, ...c } }; s.plan = plan; return audit(s, E).headline.text; };
  const full = line({ 202701: [{ g: 'full' }] }); assert.match(full, /Spring 2027 already has 16 units, so replace a class/); assert.doesNotMatch(full, /room for/);
  assert.match(line({ 202701: [{ g: 'full' }] }, { units: 60 }), /16 is the most a term allows, so more units do not fit/);
  assert.match(line({ 202701: [{ g: 'range' }] }), /room for 0 to 3 more units\. It depends on the units you choose for range/);
  const s = blank(); s.profile = { start: '202403', grad: '202701', joint: false, credit: { ...base, pr: true, units: 60, asOf: '202603' } }; s.plan = { 202603: [{ g: 'old' }] }; assert.match(audit(s, E).headline.text, /Choosing the units you took in past classes can supply up to 3 of them\. This can fit/);
});

// ---- the 2026-27 bulletin, rule by rule
const own = (custom, u, kind, tag) => ({ custom, u, kind, ...(tag && { tag }) });
const FIRST = ['constitutional-law-i', 'contracts-i', 'procedure-i', 'torts-and-regulation-i', 'introduction-to-legal-analysis-and-writing'];
const Y = mk([...FIRST.map((g) => [g, { t: '202403', u: g[0] === 'i' ? 1 : 4, gm: 3, req: ['first'], title: g === FIRST[3] ? 'Torts and Regulation I' : g }]), ['criminal-law-and-administration', { t: '202403', u: 4, gm: 3, req: ['first'], title: 'Criminal Law and Administration' }], ['criminal-law-and-administration', { t: '202701', u: 4, req: ['crim'], title: 'Criminal Law and Administration' }], ['torts-and-regulation', { u: 4, req: ['torts'], title: 'Torts and Regulation' }],
  ['sem', { title: 'Tax Clinic: Seminar', u: 2, req: ['pr', 'exp'], en: 'clinic', pair: ['9'] }], ['field', { title: 'Tax Clinic: Fieldwork', u: 2, req: ['exp'], en: 'clinic', pair: ['8'] }], ['sim', { u: 3, req: ['exp'] }], ['ethics', { u: 2, req: ['pr'] }], ['some', { t: '202501', u: 3, req: [] }], ['some', { u: 3, req: ['pr'] }], ['nine', { u: 9 }], ['small', { u: 4 }]]);
const on = (plan, profile, more) => { const a = audit(st(plan, profile, more), Y); return { ...a, get: (id) => a.items.find((i) => i.id === id), warn: (c) => a.terms.find((t) => t.code === c).warnings.join(' ') }; };
const f24 = (swap) => FIRST.map((g) => ({ g: swap && g === FIRST[3] ? 'criminal-law-and-administration' : g }));

test('Fall 2023: four first-term courses, 16 units, 67 units after them, and Torts later', () => {
  const p = { start: '202303', grad: '202801', away: ['202503', '202601', '202603'] };
  for (const plan of [{}, { 202303: f24() }]) { const a = on(plan, p); assert.equal(a.get('first').need, 16); assert.equal(a.get('units').have, 16, 'the list we filled in for everyone is not theirs'); assert.equal(a.get('afterfirst').need, 67); assert.equal(a.get('crim'), undefined); assert.deepEqual([a.get('torts').status, a.get('torts').need_key], ['short', 'torts']); }
  assert.equal(on({ 202701: [{ g: 'torts-and-regulation' }] }, p).get('torts').status, 'ontrack');
  assert.equal(on({}, { ...p, credit: { crim: true } }).get('torts').status, 'short', 'Criminal Law marked as done says nothing about Torts');
});
test('Fall 2024: Criminal Law or Torts in the first term, and the other one later', () => {
  const p = { start: '202403' }, c = (plan, more) => on(plan, { ...p, ...more }).get('crim');
  for (const plan of [{}, { 202403: f24() }]) { const i = c(plan); assert.deepEqual([i.title, i.status, i.fit], ['Criminal Law or Torts', 'short', 'either']); assert.equal(on(plan, p).get('units').have, 17); }
  assert.equal(c({ 202403: f24(), 202501: [{ g: 'torts-and-regulation' }] }).status, 'done'); assert.equal(c({ 202403: f24(), 202501: [{ g: 'criminal-law-and-administration' }] }).status, 'done');
  const t = c({ 202403: f24(true) }); assert.deepEqual([t.title, t.status], ['Torts and Regulation', 'short'], 'Criminal Law in the first term leaves Torts');
  const told = c({}, { credit: { crim: true } }); assert.equal(told.status, 'done'); assert.match(told.text, /check that you took both/); assert.deepEqual(gaps(st({}, p), Y).map((g) => g.key)[0], 'torts');
});
test('the first term is filled in with the courses of that year, and an old list of today’s five is told apart from a choice of Torts', () => {
  const ids = (s) => P.prefill(Y, s).map((e) => e.g); assert.deepEqual(ids('202503'), FIRST); assert.deepEqual(ids('202403'), FIRST.filter((g) => g !== FIRST[3])); assert.deepEqual(ids('202303').sort(), ['constitutional-law-i', 'contracts-i', 'criminal-law-and-administration', 'procedure-i']);
  const four = P.prefill(Y, '202403'), p = { start: '202403' }; assert.ok(P.wrongFirst('202403', f24())); assert.ok(P.wrongFirst('202303', f24())); assert.ok(!P.wrongFirst('202503', f24())); assert.ok(!P.wrongFirst('202403', four)); assert.ok(P.asksEither('202403', four));
  const a = on({ 202403: four }, p); assert.equal(a.get('units').have, 17, 'the units of either course count'); assert.equal(a.get('crim').fit, 'either');
  const torts = [...four, { g: FIRST[3] }], b = on({ 202403: torts }, p); assert.ok(!P.wrongFirst('202403', torts)); assert.equal(b.get('crim').title, 'Criminal Law and Administration'); assert.equal(b.get('units').have, 17);
  assert.equal(P.prefill(Y, '202403', { 202501: [{ g: 'criminal-law-and-administration' }] }).at(-1).g, FIRST[3], 'Criminal Law later means Torts came first'); assert.equal(P.prefill(Y, '202403', { 202501: [{ g: 'torts-and-regulation' }] }).at(-1).g, 'criminal-law-and-administration');
  assert.equal(on({ 202303: P.prefill(Y, '202303') }, { start: '202303', grad: '202801' }).get('units').have, 16);
});
test('the first term comes from what each fall tags, and a fall that does not add up is not guessed', () => {
  const o = (t, g, u, x) => ({ t, g, title: g.replaceAll('-', ' '), u, req: ['first'], ...x }), need = (t) => (t >= '202403' ? 17 : 16), five = (t) => [o(t, 'contracts-i', 4), o(t, 'procedure-i', 4), o(t, 'writing', 1)];
  assert.deepEqual(firstTerms([...five('202803'), o('202803', 'criminal-law-i', 4), o('202803', 'property-i', 4)], need), { 202803: { set: ['contracts-i', 'criminal-law-i', 'procedure-i', 'property-i', 'writing'], later: 'torts' } });
  for (const l of [five('202803'), [...five('202803'), o('202803', 'a', 4), o('202803', 'b', 4), o('202803', 'c', 4)], [...five('202803'), o('202803', 'x', 2, { u2: 4 }), o('202803', 'y', 4)], [o('202803', 'contracts-i', 4, { req: [] })]]) assert.deepEqual(firstTerms(l, need), {});
  const p = { start: '202903', grad: '203201' }, s = st({}, p), a = audit(s, Y); assert.deepEqual(P.prefill(Y, '202903'), []); assert.equal(P.asksEither('202903', []), false); assert.equal(a.items.find((i) => i.id === 'first').text, 'All credit/fail. We count these 17 units for you.'); assert.match(a.items.find((i) => i.id === 'crim').text, /If you took it in your first term, add it there\./);
});
test('Fall 2025 and later: Torts in the first term, Criminal Law after it', () => { const a = on({}); assert.equal(a.get('crim').title, 'Criminal Law and Administration'); assert.equal(a.get('crim').fit, undefined); assert.equal(a.get('afterfirst').need, 66); });

test('the seminar and fieldwork of one clinic meet one requirement a term', () => {
  const clinic = [{ g: 'sem' }, { g: 'field' }], a = on({ 202701: [{ g: 'sem', tag: 'pr' }, { g: 'field' }, { g: 'sim' }] }); assert.deepEqual([a.get('pr').status, a.get('exp').planned], ['ontrack', 3]);
  assert.match(a.get('exp').courses.find((c) => /Fieldwork/.test(c.title)).why, /other half counts for professional responsibility/); assert.deepEqual(a.get('exp').courses.find((c) => /Fieldwork/.test(c.title)).to, [], 'the seminar moves both halves');
  const b = on({ 202701: [{ g: 'sem', tag: 'exp' }, { g: 'field' }] }); assert.deepEqual([b.get('pr').status, b.get('exp').planned], ['short', 4]);
  const w = on({ 202701: [{ g: 'sem', tag: 'sp' }, { g: 'field' }] }); assert.deepEqual([w.get('sp').status, w.get('exp').planned], ['ontrack', 0]);
  const two = on({ 202701: clinic.map((e, i) => (i ? e : { ...e, tag: 'pr' })), 202703: clinic }); assert.deepEqual([two.get('pr').status, two.get('exp').planned], ['ontrack', 4], 'another term may serve another requirement');
});
test('joint-degree units stay out of the 64 in scheduled classes, and in the 83', () => {
  const p = { joint: true, away: ['202603'], grad: '202803', credit: { units: 57 } }, a = on({}, p); assert.equal(a.get('units').have, 57); assert.equal(a.get('classroom').have, 45); assert.match(a.get('classroom').text, /left out 12 units/);
  assert.equal(on({}, { ...p, away: [] , joint: false }).get('classroom').have, 57);
});
test('research is left out of the 64 because the Bulletin is silent, not because it says so', () => { const i = on({ 202701: [own('Supervised research', 2, 'research'), own('Law journal', 1, 'student')] }).get('classroom'); assert.match(i.text, /does not say whether supervised research/); assert.deepEqual(i.courses.filter((c) => !c.on).map((c) => /does not say/.test(c.why)), [true, false]); });
test('reading groups, journals and competitions do not make a Substantial Paper; one paper over two terms does', () => {
  const i = on({ 202601: [own('Reading group A', 1, 'group', 'sp')], 202701: [own('Reading group B', 1, 'group', 'sp')] }).get('sp'); assert.equal(i.status, 'short'); assert.match(i.text, /cannot count/); assert.match(i.courses[0].why, /reading group cannot count/);
  assert.equal(on({ 202701: [own('Law journal', 2, 'student', 'sp')] }).get('sp').status, 'short');
  const two = on({ 202601: [own('Research one', 1, 'research', 'sp')], 202701: [own('Research two', 1, 'research', 'sp')] }).get('sp'); assert.equal(two.status, 'ontrack'); assert.match(two.text, /only if they are parts of the same paper/);
});
test('the SAW needs a Pass or higher', () => { assert.match(on({}).get('saw').text, /Pass or higher/); assert.match(on({ 202701: [own('SAW', 3, 'research', 'saw')] }).get('saw').text, /certified with a grade of Pass or higher/); });
test('a second outside course is ordinarily not allowed', () => assert.match(on({ 202701: [own('Economics', 4, 'outside'), own('Finance', 4, 'outside')] }).warn('202701'), /Ordinarily only one/));
test('more than 3 units of research with one professor needs the professor’s permission, before the term only', () => {
  const four = [own('Supervised research', 4, 'research')]; assert.match(on({ 202701: four }).warn('202701'), /with one professor/); assert.doesNotMatch(on({ 202603: four }).warn('202603'), /with one professor/); assert.doesNotMatch(on({ 202701: [own('Supervised research', 3, 'research')] }).warn('202701'), /with one professor/);
});
test('an Intensive Semester brings no false research warnings, and has its own limits', () => {
  const x = (u) => [own('Intensive Semester', u, 'research')], a = on({ 202703: x(12) }); assert.equal(a.warn('202703'), ''); assert.equal(a.get('units').planned, 12); assert.equal(a.get('research').planned, 0); assert.equal(a.get('graded').planned, 3); assert.ok(a.notes.some((n) => n.title === 'Intensive Semester'));
  assert.match(on({ 202801: x(12) }).warn('202801'), /never in the last/); assert.match(on({ 202601: x(12) }).warn('202601'), /fourth or fifth/); assert.match(on({ 202703: x(14) }).warn('202703'), /at most 12/); assert.equal(on({ 202703: x(14) }).get('units').planned, 12); assert.match(on({ 202701: x(12), 202703: x(12) }).warn('202703'), /Only one Intensive/);
  assert.match(on({ 202703: [own('Supervised research', 12, 'research')] }).warn('202703'), /put “Intensive Semester” in its title/); assert.ok(!on({}).notes.length, 'a rare rule shows only to whom it applies');
});
test('ethics is only possible when the course has not always counted', () => {
  assert.equal(on({ 202703: [{ g: 'some' }] }).get('pr').word, 'May count'); assert.equal(on({ 202701: [{ g: 'some' }] }).get('pr').word, undefined, 'the listing for that term settles it'); assert.equal(on({ 202703: [{ g: 'ethics' }] }).get('pr').word, undefined);
  assert.equal(on({ 202603: [{ g: 'small', tag: 'pr' }] }).get('pr').word, 'Check'); assert.match(on({ 202703: [{ g: 'some' }, { g: 'ethics' }] }).get('pr').text, /Planned: ethics/, 'a sure course comes first');
});
test('reading groups over the limit say what counts', () => assert.match(on({ 202701: [own('Reading group', 5, 'group')] }).get('groups').text, /Only 4 count toward the 83, so 1 unit does not/));

const DONE = { units: 74, crim: true, pr: true, exp: 6, saw: true, sp: true, ccc: true, graded: 51 };
test('nothing blocks graduation only with 12 units in the last term, 9 graded units in the second, and no incomplete work', () => {
  const last = { start: '202403', grad: '202701' }, line = (plan, profile) => on(plan, profile).headline;
  assert.match(line({ 202701: [{ g: 'nine' }] }, { ...last, credit: DONE }).text, /cover the degree by Spring 2027, but Spring 2027 has 9 units\. Every term needs at least 12, including the last/);
  const ok = line({ 202701: [{ g: 'nine' }, { g: 'small' }] }, { ...last, credit: DONE }); assert.equal(ok.tone, 'ok'); assert.match(ok.text, /leave no work incomplete/); assert.ok(on({}, { ...last, credit: DONE }).notes.some((n) => /incomplete/.test(n.text)));
  const list = (first) => ({ 202501: [own('A', first, 'class'), own('Journal', 1, 'student')], 202503: [{ g: 'nine' }], 202601: [{ g: 'nine' }], 202603: [{ g: 'nine' }], 202701: [{ g: 'nine' }, { g: 'small' }] });
  const E = list(4); E[202501][0] = { g: 'small' }; assert.match(line(E, last).text, /Spring 2025 shows 4 graded units, and the rule is 9/);
});
test('a verdict comes before every past term is entered', onDay('2027-01-01', () => {
  const p = { start: '202403', grad: '202701' }, full = [{ g: 'nine' }, { g: 'small' }, { g: 'ethics' }], others = [own('Others', 14, 'class'), own('Outside', 5, 'outside')], line = (plan) => on(plan, p).headline;
  assert.deepEqual(line({ 202501: full, 202503: [...others, own('SAW', 3, 'research', 'saw')], 202603: others }), { tone: 'ok', text: 'On track so far, with Spring 2026 not entered yet.' });
  assert.match(line({ 202501: full, 202503: others, 202603: [...others, own('SAW', 3, 'research', 'saw')] }).text, /comes after its deadline, about August 1, 2026, unless/);
  assert.equal(line({ 202501: full, 202503: others, 202603: others }).text, 'On track for units so far, with Spring 2026 not entered yet. Mark your first paper too.');
  const young = on({ 202601: full }, { start: '202503' }).headline; assert.deepEqual(young, { tone: 'ok', text: 'On track so far, with Fall 2026 not entered yet.' });
  assert.match(line({ 202501: [{ g: 'nine' }] }).text, /Even with 16 units|On track/); assert.match(line({ 202501: [{ g: 'small' }], 202503: full, 202601: [{ g: 'small' }] }).text, /^Fall 2026 is not entered\. Even with 16 units in every open term, you would be \d+ units short\.$/);
  assert.match(line({}).text, /^Add what you took/);
}));

test('a course counts for a later term when its two most recent terms both did, whatever came before', async () => {
  const { steady } = await import('../../site/js/lib/requirements.js'), g = (...l) => ({ off: l.map(([t, ...req]) => ({ t, req })) });
  assert.equal(steady(g(['202303'], ['202403', 'ccc'], ['202503', 'ccc']), 'ccc'), true); assert.equal(steady(g(['202401'], ['202501'], ['202601', 'ccc']), 'ccc'), false, 'new to the list');
  assert.equal(steady(g(['202503', 'ccc'], ['202503']), 'ccc'), false, 'only some sections'); assert.equal(steady(g(['202601', 'ccc']), 'ccc'), true);
});
test('a surer course takes over from one that may not count, and the older one is named with why', () => {
  const t = ['202303', '202403', '202503'], M = mk([['wobbly', { t: '202403', ev: 'Exam Required' }], ['wobbly', { t: '202503', ev: 'Paper Required' }], ...t.map((x) => ['firm', { t: x, ev: 'Paper Required' }]), ['maybe', { t: '202403' }], ['maybe', { t: '202503', req: ['ccc'] }], ...t.map((x) => ['sure', { t: x, req: ['ccc'] }])]);
  const get = (plan, id) => audit(st(plan), M).items.find((i) => i.id === id), on = (i) => i.courses.filter((c) => c.on).map((c) => c.title);
  for (const id of ['saw', 'sp']) {
    const alone = get({ 202703: [{ g: 'wobbly', tag: id }] }, id); assert.equal(alone.word, 'May count'); assert.deepEqual(on(alone), ['wobbly']);
    const two = get({ 202703: [{ g: 'wobbly', tag: id }], 202801: [{ g: 'firm', tag: id }] }, id); assert.equal(two.word, undefined, id); assert.deepEqual(on(two), ['firm']); assert.match(two.courses.find((c) => !c.on).why, /Stays in your plan\. A surer paper counts instead/); assert.equal(two.ask, true, 'still only if the professor agrees');
  }
  const c = get({ 202703: [{ g: 'maybe' }], 202801: [{ g: 'sure' }] }, 'ccc'); assert.deepEqual(on(c), ['sure']); assert.equal(c.word, undefined); assert.match(c.courses.find((x) => !x.on).why, /^It has counted in some years only, so sure counts instead$/);
  const next_ = audit(st({ 202701: [{ g: 'firm', tag: 'sp' }] }), M).items.find((i) => i.id === 'writingdeadline'); assert.equal(next_.status, 'short', 'next semester does not offer it');
  const w = audit(st({ 202701: [{ g: 'firm', tag: 'sp' }] }), mk(['202501', '202601', '202701'].map((t) => ['firm', { t, ev: 'Paper Required' }]))).items.find((i) => i.id === 'writingdeadline'); assert.equal(w.status, 'ontrack'); assert.equal(w.ask, true, 'nor is the date met without that yes');
});
