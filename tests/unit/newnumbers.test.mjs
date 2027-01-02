// A class that gets a new number (CRN) in the catalog stays where the student put it.
import test from 'node:test'; import assert from 'node:assert/strict'; import { readFileSync } from 'node:fs';
import { indexCore } from '../../site/js/lib/data.js'; import { blank, migrate, renumber } from '../../site/js/lib/store.js'; import { newNumbers } from '../../scraper/judge.mjs'; import { describe } from '../../site/js/lib/changewords.js';
const core = () => JSON.parse(readFileSync(new URL('../fixtures/core.json', import.meta.url)));

test('schedules, marks and plans follow a class to its new number, and the old number still finds it', () => {
  const c = core(), T = c.next, [a, b] = c.offerings.filter((o) => o.t === T), old = a.crn; a.crn = '98765'; delete a.id; a.was = [old]; for (const o of c.offerings) delete o.id; for (const g of c.groups) delete g.offered; for (const p of c.profs) delete p.offered;
  const D = indexCore(c); assert.equal(D.offering.get(`${T}-${old}`), a); assert.equal(D.byTerm.get(T).filter((o) => o === a).length, 1); assert.equal(D.group.get(a.g).off.filter((o) => o === a).length, 1);
  const s = migrate({ ...blank(), sched: { [T]: { active: 0, list: [{ name: old, picks: [b.crn, old], out: [] }, { name: 'B', picks: [old, '98765'] }], g: { [old]: a.g }, c: { [old]: 3 } } }, bids: { [T]: { status: { [old]: 'wait' }, swap: { [b.crn]: old } } }, plan: { [T]: [{ g: a.g, crn: old }] } });
  assert.equal(renumber(s, D), true); const x = s.sched[T]; assert.deepEqual([x.list[0].picks, x.list[1].picks, x.list[0].name], [[b.crn, '98765'], ['98765'], old]); assert.deepEqual([x.g, x.c], [{ 98765: a.g }, { 98765: 3 }]);
  assert.deepEqual([s.bids[T].status, s.bids[T].swap, s.plan[T][0].crn], [{ 98765: 'wait' }, { [b.crn]: '98765' }, '98765']); assert.equal(renumber(s, D), false);
});
test('only a class that is surely the same takes over the old number', () => {
  const c = (crn, title, instructors, start = '10:10', sec = '01') => ({ crn, title, instructors, sec, status: 2, meets: [{ day: 'Monday', start, end: '12:00' }] }), go = (a, b) => { newNumbers({ courses: a }, b); return b.map((x) => x.was ?? null); };
  assert.deepEqual(go([c('1001', 'Torts', 'Ann Lee')], [c('2001', 'Torts', 'Ann Lee', '13:10')]), [['1001']]); assert.deepEqual(go([c('1001', 'Torts', 'Ann Lee')], [c('2001', 'Torts', 'Bo Ray')]), [null]);
  assert.deepEqual(go([c('1001', 'Torts', 'Ann Lee', '10:10'), c('1002', 'Torts', 'Ann Lee', '13:10')], [c('2001', 'Torts', 'Ann Lee', '13:10'), c('2002', 'Torts', 'Ann Lee', '10:10')]), [['1002'], ['1001']]);
  assert.deepEqual(go([c('1001', 'Torts', 'Ann Lee', '08:10'), c('1002', 'Torts', 'Ann Lee', '09:10')], [c('2001', 'Torts', 'Ann Lee', '13:10')]), [null]); // it may be either
  const twice = [{ ...c('2001', 'Torts', 'Ann Lee'), was: ['1001'] }]; assert.deepEqual(go(twice, [c('3001', 'Torts', 'Ann Lee')]), [['1001', '2001']]); assert.deepEqual(go(twice, [c('2001', 'Torts', 'Ann Lee')]), [['1001']]); assert.deepEqual(go(twice, [c('2001', 'Torts', 'Ann Lee'), c('1001', 'Torts', 'Ann Lee')]), [null, null]);
  assert.equal(describe({ kind: 'changed', field: 'crn', was: '1001', now: '2001' }), 'has a new number: CRN 2001. It was 1001. Schedules on this site follow it.');
});
