// What the pages say of the semester before and the one after the planned one (components/turn.js, views/term.js).
import './known.mjs'; import test from 'node:test'; import assert from 'node:assert/strict'; import { readFileSync } from 'node:fs';
import { freshnessOf, indexCore } from '../../site/js/lib/data.js'; import { blank } from '../../site/js/lib/store.js'; import { answer } from '../../site/js/lib/nextterm.js'; import * as P from '../../site/js/lib/planops.js';
import { soonLine, turnOf } from '../../site/js/components/turn.js'; import { termRecord } from '../../site/js/views/term.js';
const site = (day, posting, read = day) => ({ next: '202703', posting, term: new Map(), freshness: freshnessOf({ checkedAt: read + 'T12:00:00Z' }, Date.parse(day + 'T17:00:00Z')) });
const waits = { code: '202801', label: 'Spring 2028', count: 180, from: '2027-09-08' }, few = { code: '202801', label: 'Spring 2028', count: 9 }, summer = { code: '202802', label: 'Summer 2028', count: 2 };
test('the next semester is posted, or being posted: one sentence, for Schedule and Catalog changes', () => {
  assert.equal(soonLine(site('2027-09-01', [waits])), 'Spring 2028 classes are posted. This page moves to them once add/drop ends.'); assert.equal(soonLine(site('2027-09-01', [summer, few])), 'YLS is posting Spring 2028: 9 classes so far. This page moves there once most are listed.');
  for (const l of [[], undefined, [summer]]) assert.equal(soonLine(site('2027-09-01', l)), ''); assert.equal(turnOf(blank(), site('2027-09-01', [waits]), '2027-09-01').soon, soonLine(site('2027-09-01', [waits])));
  for (const f of ['changes', 'next', 'plan']) assert.doesNotMatch(readFileSync(new URL(`../../site/js/views/${f}.js`, import.meta.url), 'utf8'), /being posted|are posted|D\.posting\.(?:filter|map)/, f);
});
test('once updates have stopped, nothing is promised that only an update can bring', () => {
  for (const day of ['2027-09-09', '2029-03-01', '2037-03-01']) for (const x of [waits, few]) { const D = site(day, [x], '2027-09-01'); assert.equal(soonLine(D), '', day); assert.equal(turnOf(blank(), D, day), null); }
  const core = JSON.parse(readFileSync(new URL('../fixtures/core.json', import.meta.url), 'utf8')), said = (checkedAt) => { const D = indexCore(structuredClone({ ...core, checkedAt })); return D.groups.map((g) => P.unsureIn(g.id, '202903', D, blank())?.long).filter(Boolean); };
  const now = said('2999-01-01T00:00:00Z'), old = said('2020-01-01T00:00:00Z'); assert.ok(now.length > 20 && now.every((x) => / is not posted yet\.$/.test(x))); assert.equal(old.length, now.length); assert.ok(old.every((x) => !/posted/.test(x) && x.endsWith('.')));
});
test('the page of a past semester counts what the record says was taken, as My plan does', () => {
  const T = '202701', o = (crn, g, u) => ({ t: T, crn, g, title: g, prof: ['A B'], u, req: [], m: [] }), offerings = [o('1', 'aa', 4), o('2', 'bb', 3), o('3', 'cc', 2), { ...o('9', 'aa', 4), t: '202703' }];
  const D = indexCore({ next: '202703', terms: [T, '202703'].map((code) => ({ code, label: code })), offerings, profs: [], groups: ['aa', 'bb', 'cc'].map((id) => ({ id, title: id })) }), s = blank(), same = () => assert.equal(termRecord(s, T, D).units, P.termUnits(s, T, D).text);
  s.sched[T] = { active: 0, list: [{ name: 'A', picks: ['1', '2'] }] }; s.bids[T] = { status: { 1: 'in', 2: 'wait' } }; let x = termRecord(s, T, D); assert.equal(x.units, '4 units'); assert.deepEqual([x.wait.map((y) => y.g), x.rest, x.more], [['bb'], [], []]); same();
  s.bids[T] = { status: { 1: 'in' } }; x = termRecord(s, T, D); assert.equal(x.units, '4 units'); assert.deepEqual([x.wait, x.rest.map((y) => y.g)], [[], ['bb']], 'one is In, so the other is asked about'); same();
  s.bids[T] = { status: { 1: 'in', 2: 'wait' } }; answer(s, T, D, [{ g: 'bb', crn: '2' }], true); x = termRecord(s, T, D); assert.equal(x.units, '7 units', 'the student said that they got in'); assert.deepEqual([x.wait, x.rest], [[], []]); same();
  s.plan[T].push({ g: null, custom: 'A paper', kind: 'research', u: 2 }); x = termRecord(s, T, D); assert.equal(x.units, '9 units'); assert.deepEqual(x.more, ['A paper']); same();
});
