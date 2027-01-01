import test from 'node:test'; import assert from 'node:assert/strict';
import { sumOf } from '../../site/js/lib/copied.js';
import { lookOf, ruleOf } from '../../site/js/lib/rules.js';
const S = () => ({ profile: { start: '202603', grad: '202901' }, plan: { 202703: [{ g: 'evidence' }] }, sched: { 202701: { active: 0, list: [{ name: 'A', picks: ['2', '1'] }] } }, interest: { antitrust: 'want' }, notes: {}, bids: {}, prefs: {} });
test('a copy is out of date after a choice of the student, not after what the site tidies', () => {
  const was = sumOf(S()), after = (f) => { const s = S(); f(s); return sumOf(s); };
  for (const f of [(s) => { s.sched[202701].active = 1; }, (s) => { s.sched[202701].c = { 1: 2 }; }, (s) => { s.plan[202701] = [{ g: 'x', crn: '1', live: 1 }]; }, (s) => { s.plan[202801] = []; }, (s) => { s.prefs.changes = { seen: 'x' }; }, (s) => { s.sched[202701].list[0].picks.reverse(); }]) assert.equal(after(f), was, String(f));
  for (const f of [(s) => s.sched[202701].list[0].picks.push('3'), (s) => s.plan[202703].push({ g: 'x' }), (s) => { s.plan[202703][0].prof = 'A'; }, (s) => { s.notes.x = 'y'; }, (s) => { delete s.interest.antitrust; }, (s) => { s.profile.grad = '202801'; }, (s) => { s.bids[202701] = { status: { 1: 'in' } }; }]) assert.notEqual(after(f), was, String(f));
});
test('a rule that is met looks met, and says the rule and the student’s own number', () => {
  const i = (o) => ruleOf({ id: 'graded2', title: 'Graded units in the second term', term: '202701', need: 9, have: 0, planned: 0, ...o });
  assert.deepEqual(i({ status: 'done', have: 12 }), { text: 'Take at least 9 graded units in Spring 2027.', mine: '12 taken', why: '', met: true }); assert.deepEqual([i({ status: 'ontrack', planned: 9 }).mine, i({ status: 'ontrack', planned: 9 }).met], ['9 planned', true]);
  const short = i({ status: 'short', planned: 4 }); assert.deepEqual([short.mine, short.met], ['4 so far', false]); assert.equal(i({ status: 'ontrack', planned: 7, unsure: 'Met only if A is graded' }).met, false);
  assert.deepEqual([lookOf({ status: 'done' }), lookOf({ status: 'ontrack', unsure: 'x' }), lookOf({ status: 'short', lined: [1] }), lookOf({ status: 'done', word: 'Check' })], ['done', 'ontrack', 'short', 'check'], 'planned never looks done'); assert.deepEqual([i({ id: 'groups', need: 4, status: 'info', planned: 1 }).text, i({ id: 'groups', need: 4, status: 'info', planned: 1 }).met], ['At most 4 units of reading groups count.', true]);
});
