// The browser's storage is emptied while the site is open: nothing is saved again unasked, and the plan can be brought back with what was added since.
import test from 'node:test'; import assert from 'node:assert/strict';
const kept = new Map(), told = []; globalThis.localStorage = { getItem: (k) => kept.get(k) ?? null, setItem: (k, v) => { kept.set(k, String(v)); }, removeItem: (k) => { kept.delete(k); } }; globalThis.dispatchEvent = (e) => { told.push(e.type); return true; };
const S = await import('../../site/js/lib/store.js'), Z = await import('../../site/js/lib/emptied.js'), tick = () => new Promise((ok) => setTimeout(ok, 5)), sched = (names, picks, active = 0) => ({ active, list: names.map((name, i) => ({ name, picks: picks[i] ?? [] })) });
const had = () => ({ ...S.blank(), profile: { start: '202603', grad: '202901', joint: false }, notes: { a: 'mine' }, interest: { b: 'want' }, sched: { 202603: { ...sched(['A', 'B', 'C'], [['11111']]), done: 1 }, 202701: sched(['Early', 'B', 'C'], [['22222'], ['33333']], 1) }, plan: undefined, plans: { active: 1, list: [{ id: 'x', name: 'X', plan: { 202703: [{ g: 'p' }] } }, { id: 'y', name: 'Y', plan: { 202603: [{ g: 'q', crn: '11111' }], 202703: [{ g: 'r', u: 3 }] } }] } });
const start = async () => { const s = had(); delete s.plan; S.replaceAll(s); await tick(); told.length = 0; return JSON.parse(S.snap()); }, now = () => JSON.parse(S.snap());
test('emptied storage is said, and brought back whole', async () => {
  const was = await start(); kept.clear(); S.update('look', () => {}); await tick(); assert.deepEqual(told, ['store-gone']); assert.equal(kept.size, 0, 'not saved again unasked'); assert.deepEqual(now().plans.list[0].plan, {});
  Z.bringBack(); assert.deepEqual(now(), was); assert.ok(kept.get(S.KEY).includes('mine')); Z.bringBack(); assert.deepEqual(now(), was, 'once');
});
test('what was added since stays too, also under other names of schedules and versions', async () => {
  const was = await start(); kept.clear(); S.update('plan', (s) => { s.plan['202801'] = [{ g: 'new' }]; s.notes.a = 'later'; s.notes.z = 'z'; s.sched['202701'] = sched(['A', 'B', 'C'], [['44444']]); }); await tick(); assert.deepEqual(told, ['store-gone']);
  Z.bringBack(); const n = now(); assert.deepEqual(n.plans.list[1].plan, { ...was.plans.list[1].plan, 202801: [{ g: 'new' }] }); assert.deepEqual(n.plans.list[0], was.plans.list[0]); assert.equal(n.plans.active, 1);
  assert.deepEqual(n.sched['202701'].list.map((l) => [l.name, l.picks]), [['Early', ['44444', '22222']], ['B', ['33333']], ['C', []]]); assert.equal(n.sched['202701'].active, 1); assert.equal(n.sched['202603'].done, 1); assert.equal(n.notes.z, 'z'); assert.ok(n.notes.a);
});
test('a plan that another tab brought back or started ends the offer, and an empty one makes none', async () => {
  await start(); const text = kept.get(S.KEY); kept.clear(); S.update('look', () => {}); await tick(); kept.set(S.KEY, text); S.update('look', () => {}); await tick(); assert.deepEqual(told, ['store-gone', 'store-ok']);
  S.replaceAll(S.blank()); await tick(); told.length = 0; kept.clear(); S.update('look', () => {}); await tick(); assert.deepEqual(told, []);
});
