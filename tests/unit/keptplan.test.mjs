// What a student planned stays through what the pages do with it: before the whole catalog is here, with a term away, a year corrected, or another order.
import test from 'node:test'; import assert from 'node:assert/strict'; import { readFile } from 'node:fs/promises'; import * as T from './lifetime/tabs.mjs'; import { advance, rng } from './lifetime/world.mjs'; globalThis.dispatchEvent = () => true;
const root = new URL('../../site', import.meta.url).pathname, c0 = JSON.parse(await readFile(new URL('../fixtures/core.json', import.meta.url), 'utf8')), r = rng(3), keep = { rename: 0, join: 0, gone: 0 }, c1 = advance(c0, r, keep), c2 = advance(c1, r, keep);
const go = (t, c, day) => { T.clock.now = Date.parse(day + 'T17:00:00Z'); t.show(t.index(structuredClone(c))); return t; }, begin = async (c, day) => { T.useBrowser(T.newBrowser()); T.clock.now = Date.parse(day + 'T17:00:00Z'); return go(await T.openTab(root), c, day); };
const ME = { start: '202603', grad: '202901', joint: false, transfer: false, away: [], credit: {} }, save = (t, p) => t.T.saveDates({ D: t.D, store: t.S }, { ...ME, ...p }), names = (l) => (l ?? []).map((e) => e.g ?? e.custom);
const easy = (t, term, n) => t.D.byTerm.get(term).filter((o, i, l) => !o.pair && !t.D.group.get(o.g)?.yl && !o.req?.includes('first') && o.u >= 2 && !o.u2 && !t.S.AGAIN.test(o.title) && l.findIndex((x) => x.g === o.g) === i).slice(0, n);
const enroll = (t, term, l) => { for (const o of l) t.S.togglePick(term, o.crn); t.S.update('bids', (s) => { s.bids[term] = { status: Object.fromEntries(l.map((o) => [o.crn, 'in'])) }; }); };

test('a class taken off before the whole catalog is here goes back to the term it was planned for, and Undo brings it back once', async () => {
  const t = await begin(c0, '2027-01-04'), X = c0.next, Y = '202703', [o] = easy(t, X, 1); save(t); t.S.update('plan', (s) => t.N.edit(s, Y, t.D, (l) => { l.push({ g: o.g, tag: 'sp' }); })); t.S.togglePick(X, o.crn); assert.deepEqual(names(t.S.get().plan[Y]), []);
  for (const undo of [false, true]) { const u = await T.openTab(root), off = u.S.togglePick(X, o.crn); go(u, c0, '2027-01-04'); assert.deepEqual(names(u.S.get().plan[Y]), [o.g]); assert.equal(u.S.get().plan[Y][0].tag, 'sp'); if (undo) continue; off(); assert.deepEqual([u.S.picksOf(X), names(u.S.get().plan[Y])], [[o.crn], []]); }
});
test('a what-if with a term away does not hide the classes one was in', async () => {
  const t = await begin(c1, '2027-07-01'), X = c1.next, l = easy(t, X, 3); save(t); enroll(t, X, l); t.V.addPlan('What if'); save(t, { grad: '202903', away: [X] }); go(t, c2, '2028-01-05');
  for (const i of [1, 0]) { t.V.setActivePlan(i); assert.equal(t.S.isAway(t.S.get(), X), false); assert.deepEqual(names(t.P.effectiveTerm(t.S.get(), X, t.D).entries).sort(), l.map((o) => o.g).sort()); }
});
test('what is saved for a coming term away stays when something is added there', async () => {
  const t = await begin(c0, '2027-01-04'), X = c0.next, [o] = easy(t, X, 1); save(t); t.S.update('plan', (s) => t.N.edit(s, X, t.D, (l) => { l.push({ g: null, custom: 'Journal', u: 1 }); })); save(t, { away: [X] });
  t.S.update('plan', (s) => t.N.edit(s, X, t.D, (l) => { l.push({ g: o.g, crn: o.crn }); })); assert.deepEqual(names(t.S.get().plan[X]).sort(), ['Journal', o.g].sort()); assert.deepEqual(t.S.picksOf(X), []);
});
test('a corrected year is corrected in every version', async () => {
  const t = await begin(c0, '2027-01-04'); save(t); t.V.addPlan('Second'); save(t, { start: '202503', grad: '202801' }); for (const i of [1, 0]) { t.V.setActivePlan(i); assert.deepEqual([names(t.S.get().plan['202603']), names(t.S.get().plan['202503']).length > 3], [[], true]); }
});
test('a visit that did not happen can be taken off after its term', async () => {
  const t = await begin(c0, '2027-01-04'), Y = '202703'; save(t, { visits: [Y] }); go(t, c1, '2027-07-01'); go(t, c2, '2028-01-05'); assert.ok(t.P.isVisit(t.S.get(), Y)); save(t, { visits: [] }); assert.ok(!t.P.isVisit(t.S.get(), Y));
});
test('another order of "Want to take", and another class of a finished term, make a copy out of date', async () => {
  const { sumOf } = await import('../../site/js/lib/copied.js'), { blank, migrate } = await import('../../site/js/lib/store.js'), sum = (room, crn) => sumOf(migrate({ ...blank(), prefs: { room: room.map((g) => ({ g, season: 'fall' })) }, sched: { 202603: { done: 1, active: 0, list: [] } }, plan: { 202603: [{ g: 'x', crn }] } }));
  assert.equal(sum(['a', 'b'], '1'), sum(['a', 'b'], '1')); assert.notEqual(sum(['a', 'b'], '1'), sum(['b', 'a'], '1')); assert.notEqual(sum(['a', 'b'], '1'), sum(['a', 'b'], '2'));
});
