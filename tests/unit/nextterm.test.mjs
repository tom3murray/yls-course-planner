import test from 'node:test'; import assert from 'node:assert/strict';
import { indexCore } from '../../site/js/lib/data.js'; import { blank } from '../../site/js/lib/store.js'; import * as N from '../../site/js/lib/nextterm.js';
const T = (code) => ({ code, label: code, season: code.endsWith('03') ? 'fall' : 'spring', year: +code.slice(0, 4) });
const O = (t, crn, g, x = {}) => ({ id: t + '-' + crn, t, crn, g, title: g, prof: ['A B'], u: 3, req: [], m: [], ...x });
const off = [O('202603', '10002', 'old'), O('202701', '10003', 'solo', { u: 2, u2: 4 }), O('202701', '10004', 'biz'), O('202701', '10005', 'biz', { u: 4 })];
const G = (id) => ({ id, title: id, offered: off.filter((o) => o.g === id).map((o) => o.id), fc: { fall: 0.5, spring: 0.5 } });
const D = indexCore({ next: '202701', terms: [T('202603'), T('202701')], offerings: off, groups: [G('old'), G('solo'), G('biz')], profs: [] });
const state = (plan, picks = []) => ({ ...blank(), profile: { start: '202603', grad: '202901', joint: false }, plan, sched: { 202701: { active: 0, list: [{ name: 'A', picks }, { name: 'B', picks: ['10003'] }, { name: 'C', picks: [] }] } } });
const picks = (s) => s.sched['202701'].list[0].picks, ids = (s) => N.readNext(s, D).map((e) => e.g ?? e.custom);

test('a plain schedule is all there is to store', () => {
  const s = state({ 202701: [{ g: 'solo', crn: '10003' }] }); N.settle(s, D);
  assert.deepEqual(picks(s), ['10003']); assert.equal(s.plan['202701'], undefined); assert.deepEqual(ids(s), ['solo']);
});
test('courses added elsewhere reach the schedule; own items and open sections stay', () => {
  const s = state({ 202701: [{ g: 'solo', crn: '10003', tag: 'sp' }, { g: 'biz' }, { custom: 'Journal', u: 1 }] }, ['10004']); N.settle(s, D);
  assert.deepEqual(picks(s), ['10004', '10003']); assert.deepEqual(ids(s), ['biz', 'solo', 'Journal']);
  const again = structuredClone(s); N.settle(again, D); assert.deepEqual(again, s, 'settling twice changes nothing');
});
test('a course taken out of the schedule leaves the board, and its choices do not come back', () => {
  const s = state({ 202701: [{ g: 'solo', crn: '10003', tag: 'sp' }, { custom: 'Journal', u: 1 }] }); N.settle(s, D);
  s.sched['202701'].list[0].picks = []; assert.deepEqual(ids(s), ['Journal']); N.settle(s, D); assert.deepEqual(picks(s), []);
});
test('switching schedules switches the board, and board edits land in the active one', () => {
  const s = state({}, ['10005']); assert.deepEqual(ids(s), ['biz']); s.sched['202701'].active = 1; assert.deepEqual(ids(s), ['solo']);
  N.edit(s, '202701', D, (l) => { l.splice(0, 1); }); assert.deepEqual(s.sched['202701'].list.map((x) => x.picks), [['10005'], [], []]);
});
test('changing a section moves the pick, and finished terms change in every plan', () => {
  const s = state({}, ['10004']); N.edit(s, '202701', D, (l) => { l[0].crn = '10005'; }); assert.deepEqual(picks(s), ['10005']);
  s.plans = { active: 0, list: [{ name: 'a', plan: null }, { name: 'b', plan: {} }] }; N.edit(s, '202603', D, (l) => { l.push({ g: 'old', crn: '10002' }); });
  assert.deepEqual(s.plans.list[1].plan['202603'], s.plan['202603']);
});
