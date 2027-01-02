// A class that got a new number is moved by the site, so a copy that was up to date stays so.
import test from 'node:test'; import assert from 'node:assert/strict'; import { readFileSync } from 'node:fs';
const kept = new Map(); globalThis.localStorage = { getItem: (k) => kept.get(k) ?? null, setItem: (k, v) => kept.set(k, String(v)), removeItem: (k) => kept.delete(k) };
const { chosenNow } = await import('../../site/js/views/shared.js'), S = await import('../../site/js/lib/store.js'), C = await import('../../site/js/lib/copied.js'), { indexCore } = await import('../../site/js/lib/data.js'), core = () => JSON.parse(readFileSync(new URL('../fixtures/core.json', import.meta.url)));
test('a new number for a class does not make a copy out of date, and a choice of the student still does', async () => {
  const D = indexCore(core()), T = D.next, [a, b] = D.byTerm.get(T); S.useCatalog(D);
  S.update('x', (s) => { s.sched[T] = { active: 0, list: ['A', 'B', 'C'].map((name, i) => ({ name, picks: i ? [] : [a.crn, b.crn] })) }; s.bids = { [T]: { status: { [a.crn]: 'in' } } }; }); C.markCopy('file'); assert.equal(C.lastCopy('file').same, true);
  const c = core(), x = c.offerings.find((o) => o.t === T && o.crn === a.crn); x.was = [x.crn]; x.crn = '98765'; for (const o of c.offerings) delete o.id; for (const g of c.groups) delete g.offered; for (const p of c.profs) delete p.offered;
  S.useCatalog(indexCore(c)); await new Promise((r) => setTimeout(r, 50));
  assert.deepEqual([S.get().sched[T].list[0].picks, S.get().bids[T].status], [['98765', b.crn], { 98765: 'in' }]); assert.equal(C.lastCopy('file').same, true);
  S.update('x', (s) => { s.sched[T].list[0].picks.pop(); }); assert.equal(C.lastCopy('file').same, false);
});
const moved = (T, crns) => { const c = core(); for (const o of c.offerings) if (o.t === T && crns.includes(o.crn)) { o.was = [o.crn]; o.crn = '9' + o.crn.slice(1); } for (const o of c.offerings) delete o.id; for (const g of c.groups) delete g.offered; for (const p of c.profs) delete p.offered; return indexCore(c); };
test('undo, and a tab that still has the old list, do not bring an old number back', async () => {
  const Old = await import('../../site/js/lib/store.js?old'); let seed = 7; const r = (n) => (seed = (seed * 1103515245 + 12345) % 2147483648) % n;
  for (let k = 0; k < 25; k++) {
    const D = indexCore(core()), T = D.next, six = Array.from({ length: 6 }, () => D.byTerm.get(T)[r(D.byTerm.get(T).length)].crn), old = six.slice(0, 1 + r(5)), D2 = moved(T, old), ok = (at) => { for (const s of [S.get(), JSON.parse(kept.get('yls-planner.v1'))]) for (const { picks } of s.sched[T].list) { assert.ok(picks.every((c) => !old.includes(c)), `${k}, ${at}: ${picks}`); assert.equal(new Set(picks).size, picks.length); } };
    const some = () => six.filter(() => r(2)), set = (X, i, picks, note) => X.update('schedule', (s) => { s.sched[T].list[i].picks = [...new Set(picks)]; s.notes.k = note; }); // a note, so that there is always a change
    S.useCatalog(D); Old.useCatalog(indexCore(core())); S.replaceAll({ ...S.get(), sched: { [T]: { active: 0, list: ['A', 'B', 'C'].map((name) => ({ name, picks: [] })) } } });
    const back = [set(S, r(3), some(), `a${k}`), set(S, r(3), some(), `b${k}`)]; S.useCatalog(D2); ok('the new list');
    set(Old, r(3), some(), `c${k}`); S.update('note', (s) => { s.notes.z = String(k); }); ok('after the old tab'); back[r(2)](); ok('after undo'); back[0](); ok('after both');
  }
});
test('a link made under the old number keeps the units and the paper that were chosen', () => {
  const T = core().next, D = indexCore(core()), [a, b] = D.byTerm.get(T), x = chosenNow({ term: T, crns: [a.crn, b.crn], paper: [a.crn], units: { [a.crn]: 2, [b.crn]: 3 } }, moved(T, [a.crn])), n = '9' + a.crn.slice(1);
  assert.deepEqual([x.paper, x.units], [[n], { [n]: 2, [b.crn]: 3 }]);
});
