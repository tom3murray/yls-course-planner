import test from 'node:test'; import assert from 'node:assert/strict';
import { sumOf } from '../../site/js/lib/copied.js';
import { ruleText } from '../../site/js/components/reqs.js';
const S = () => ({ profile: { start: '202603', grad: '202901' }, plan: { 202703: [{ g: 'evidence' }] }, sched: { 202701: { active: 0, list: [{ name: 'A', picks: ['2', '1'] }] } }, interest: { antitrust: 'want' }, notes: {}, bids: {}, prefs: {} });
test('a copy is out of date after a choice of the student, not after what the site tidies', () => {
  const was = sumOf(S()), after = (f) => { const s = S(); f(s); return sumOf(s); };
  for (const f of [(s) => { s.sched[202701].active = 1; }, (s) => { s.sched[202701].c = { 1: 2 }; }, (s) => { s.plan[202701] = [{ g: 'x', crn: '1', live: 1 }]; }, (s) => { s.plan[202801] = []; }, (s) => { s.prefs.changes = { seen: 'x' }; }, (s) => { s.sched[202701].list[0].picks.reverse(); }]) assert.equal(after(f), was, String(f));
  for (const f of [(s) => s.sched[202701].list[0].picks.push('3'), (s) => s.plan[202703].push({ g: 'x' }), (s) => { s.plan[202703][0].prof = 'A'; }, (s) => { s.notes.x = 'y'; }, (s) => { delete s.interest.antitrust; }, (s) => { s.profile.grad = '202801'; }, (s) => { s.bids[202701] = { status: { 1: 'in' } }; }]) assert.notEqual(after(f), was, String(f));
});
test('a rule that is met never reads like an error', () => {
  const i = (o) => ruleText({ id: 'graded2', need: 9, have: 0, planned: 0, ...o });
  assert.equal(i({ status: 'done', have: 12 }), 'Met: 12 units, 9 needed'); assert.equal(i({ status: 'ontrack', planned: 9 }), 'Met by your plan: 9 units, 9 needed'); assert.equal(i({ status: 'short', planned: 4 }), '5 more units');
  assert.equal(i({ id: 'graded', need: 51, status: 'ontrack', planned: 48 }), 'Met if you keep enough units graded'); assert.equal(i({ id: 'groups', need: 4, status: 'info', planned: 1 }), '1 unit so far, at most 4 count'); assert.equal(i({ id: 'terms', need: 6, status: 'ontrack', planned: 6 }), 'Met by your plan');
});
