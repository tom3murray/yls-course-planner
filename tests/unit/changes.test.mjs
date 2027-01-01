import test from 'node:test'; import assert from 'node:assert/strict';
import { freshnessOf } from '../../site/js/lib/data.js'; import { byWeight } from '../../site/js/lib/changes.js';
const now = Date.parse('2027-01-10T12:00:00Z');
test('the check time is given in hours for a day, then by its date; after a week the list is old', () => {
  const ok = freshnessOf({ checkedAt: '2027-01-10T09:00:00Z' }, now); assert.equal(ok.text, 'Course list checked 3 hours ago'); assert.ok(!ok.old && !ok.examsOld);
  const day = freshnessOf({ checkedAt: '2027-01-07T12:00:00Z' }, now); assert.equal(day.text, 'Course list last checked on January 7, 2027'); assert.ok(!day.old); assert.ok(freshnessOf({ checkedAt: '2027-01-02T12:00:00Z' }, now).old);
  const ex = freshnessOf({ checkedAt: '2027-01-10T09:00:00Z', examsCheckedAt: '2027-01-02T12:00:00Z' }, now); assert.ok(!ex.old && ex.examsOld); assert.equal(ex.examsOn, 'January 2, 2027');
  assert.ok(freshnessOf({}, now).old);
});
test('removals come first, then the student\'s own picks', () => {
  const l = [{ kind: 'changed', field: 'desc', why: 'pick' }, { kind: 'changed', field: 'meets', why: 'pick' }, { kind: 'removed', why: 'interest' }, { kind: 'removed', why: 'pick' }].map((e) => ({ at: '1', ...e }));
  assert.deepEqual(l.sort(byWeight).map((e) => e.kind + e.why + (e.field ?? '')), ['removedpick', 'removedinterest', 'changedpickmeets', 'changedpickdesc']);
});
