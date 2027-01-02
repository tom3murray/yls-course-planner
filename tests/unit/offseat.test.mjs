import test from 'node:test';
import assert from 'node:assert/strict';
import { offSeat } from '../../site/js/lib/store.js';
test('a class off every schedule loses its seat mark, one that another schedule holds keeps it, and a waitlist stays', () => {
  const s = { sched: { 202701: { active: 0, list: [{ picks: ['1'] }, { picks: ['2'] }] } }, bids: { 202701: { status: { 2: 'in', 3: 'in', 4: 'in', 5: 'wait' } } } };
  offSeat(s, '202701', ['2', '3', '4', '5']); assert.deepEqual(s.bids['202701'].status, { 2: 'in', 5: 'wait' });
  offSeat({ sched: s.sched, bids: {} }, '202701', ['2']);
});
