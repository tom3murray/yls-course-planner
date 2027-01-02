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
test('a leave stays a leave at the semester switch, also where another version has none', async () => {
  const t = await begin(c1, '2027-07-01'), X = c1.next, l = easy(t, X, 3); save(t); enroll(t, X, l); t.V.addPlan('Leave'); save(t, { grad: '202903', away: [X] }); go(t, c2, '2028-01-05'); assert.equal(t.S.isAway(t.S.get(), X), true); assert.deepEqual(t.P.effectiveTerm(t.S.get(), X, t.D).entries, []);
});
test('the answer for one schedule records the section of that schedule', async () => {
  const t = await begin(c0, '2027-01-04'), X = c0.next, two = t.D.groups.map((g) => t.P.sections(g.id, X, t.D).filter((o) => !o.pair)).find((l) => l.length > 1 && !t.D.group.get(l[0].g).yl); save(t); t.S.togglePick(X, two[0].crn); t.S.togglePick(X, two[1].crn, 1); go(t, c1, '2027-07-01');
  const [e] = t.P.askedIn(t.S.get(), X, t.D); assert.equal(e.crn, two[0].crn); t.S.update('plan', (s) => t.N.answer(s, X, t.D, [{ ...e, crn: two[1].crn }], true)); assert.deepEqual(t.S.get().plan[X].map((x) => [x.crn, x.ask]), [[two[1].crn, undefined]]);
});
test('a course typed in instead of answered keeps what was noted about it', async () => {
  const t = await begin(c0, '2027-01-04'), X = c0.next, [o] = easy(t, X, 1); save(t); t.S.togglePick(X, o.crn); t.S.update('plan', (s) => t.N.edit(s, X, t.D, (l) => { l[0].tag = 'sp'; })); go(t, c1, '2027-07-01');
  t.S.update('plan', (s) => t.N.edit(s, X, t.D, (l) => { l.push({ g: o.g, crn: o.crn }); })); assert.deepEqual(t.S.get().plan[X].map((x) => [x.g, x.tag, x.ask]), [[o.g, 'sp', undefined]]);
});
test('graded or not stays with work that waits in "Want to take"', async () => {
  const t = await begin(c0, '2027-01-04'); save(t); t.S.update('plan', (s) => t.P.editRoom(s, t.D, (l) => { t.P.putIn(l, { g: null, custom: 'Supervised research', kind: 'research', u: 2, gr: 'g' }, 'fall'); })); assert.equal(t.P.roomOf(t.S.get(), t.D)[0].gr, 'g');
});
test('a visit is remembered while a joint degree is planned', async () => {
  const t = await begin(c0, '2027-01-04'), Y = '202703'; save(t, { visits: [Y] }); save(t, { joint: true, grad: '203001', away: [Y], visits: [], solo: { grad: '202901', away: [], visits: [Y] } }); assert.deepEqual([t.P.isVisit(t.S.get(), Y), t.S.get().profile.solo.visits], [false, [Y]]);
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
test('Undo is offered for what the student did last, not for what the site tidied after it', async () => {
  const t = await begin(c0, '2027-01-04'); save(t); t.V.addPlan('Second'); const undo = t.V.removePlan(1); t.S.update('next semester', (s) => { s.notes.x = 'tidied'; }); assert.equal(t.S.lastChange(), undo);
});
test('a class taken off again goes to "Want to take" when the student is away in the term it was planned for', async () => {
  const t = await begin(c0, '2027-01-04'), X = c0.next, Y = '202703', [o] = easy(t, X, 1); save(t); t.S.update('plan', (s) => t.N.edit(s, Y, t.D, (l) => { l.push({ g: o.g, tag: 'sp' }); })); t.S.togglePick(X, o.crn); save(t, { grad: '202903', away: [Y] }); const u = t.S.togglePick(X, o.crn);
  assert.deepEqual(names(t.S.get().plan[Y]), []); assert.deepEqual(t.P.roomOf(t.S.get(), t.D).map((e) => [e.g, e.tag]), [[o.g, 'sp']]); assert.match(u.also, /Want to take/); u(); assert.deepEqual([t.S.picksOf(X), t.P.roomOf(t.S.get(), t.D)], [[o.crn], []]);
});
test('two devices that show different versions of the same plans have the same', async () => {
  const { lacks } = await import('../../site/js/lib/lacks.js'), t = await begin(c0, '2027-01-04'), Y = '202703', [o, q] = easy(t, c0.next, 2); save(t); t.S.update('plan', (s) => t.N.edit(s, Y, t.D, (l) => { l.push({ g: o.g }); })); t.V.addPlan('Second'); t.S.update('plan', (s) => { t.N.edit(s, Y, t.D, (l) => { l.length = 0; }); }); t.P.addToWant(q.g);
  const copy = () => { const s = JSON.parse(t.S.snap()); return { ...s, plan: s.plans.list[s.plans.active].plan }; }, a = copy(); t.V.setActivePlan(0); const b = copy(); assert.deepEqual([lacks(a, b, t.D), lacks(b, a, t.D)], [[], []]);
});
test('opening My plan stores no empty schedule', async () => {
  const t = await begin(c0, '2027-01-04'), X = c0.next; save(t); t.S.update('plan', (s) => t.N.edit(s, X, t.D, () => {})); assert.equal(t.S.get().sched[X], undefined);
});
test('a transfer said late keeps Criminal Law that was chosen at Yale', async () => {
  const t = await begin(c0, '2027-01-04'), X = c0.next, o = t.D.byTerm.get(X).find((x) => t.P.assignedEver().has(x.g)); if (!o) return; t.S.togglePick(X, o.crn); go(t, c1, '2027-07-01'); save(t, { start: X, grad: '202803', transfer: true }); assert.ok([...names(t.S.get().plan[X])].includes(o.g));
});
test('a paper noted in another version is no paper in the version on screen once the semester is over', async () => {
  const t = await begin(c0, '2027-01-04'), X = c0.next, o = t.D.byTerm.get(X).find((x) => !x.pair && !x.yl && !t.P.assignedEver().has(x.g)); t.S.togglePick(X, o.crn);
  const V = await import('../../site/js/lib/plans.js'); V.addPlan('B'); t.S.update('plan', (s) => { s.plan[X] = [{ g: o.g, crn: o.crn, live: 1, tag: 'saw' }]; }); V.setActivePlan(0); go(t, c1, '2027-07-01');
  const s = t.S.get(), other = s.plans.list.find((p) => p.name === 'B').plan; assert.equal(s.plan[X].find((e) => e.g === o.g)?.tag, undefined); assert.equal(other[X].find((e) => e.g === o.g)?.tag, 'saw');
});
test('a class still waitlisted goes back in each version by that version’s own terms away', async () => {
  for (const shown of [0, 1]) { const t = await begin(c0, '2027-01-04'), X = c0.next, Y = '202801', [o] = easy(t, X, 1); save(t); t.S.update('plan', (s) => t.N.edit(s, Y, t.D, (l) => { l.push({ g: o.g }); })); t.S.togglePick(X, o.crn); t.S.update('bids', (s) => { s.bids[X] = { status: { [o.crn]: 'wait' } }; });
    t.V.addPlan('Leave'); save(t, { grad: '202903', away: [Y] }); t.V.setActivePlan(shown); go(t, c1, '2027-07-01'); const at = (i) => { t.V.setActivePlan(i); const s = t.S.get(); return [names(s.plan[Y]).filter((g) => g === o.g).length, (s.prefs.room ?? []).filter((x) => x.g === o.g).length]; };
    assert.deepEqual([at(0), at(1)], [[1, 0], [0, 1]], `version ${shown} on screen`); }
});
test('a version whose leave did not happen graduates as much earlier', async () => {
  const t = await begin(c0, '2027-01-04'), X = c0.next, l = easy(t, X, 2); save(t); t.V.addPlan('Leave'); save(t, { grad: '202903', away: [X] }); t.V.setActivePlan(0); enroll(t, X, l); go(t, c1, '2027-07-01'); t.V.setActivePlan(1); assert.deepEqual([t.S.get().profile.away, t.S.get().profile.grad], [[], '202901']);
});
test('a course taken in spring is not asked about in the fall for which another version planned it', async () => {
  const t = await begin(c0, '2027-01-04'), X = c0.next, Y = c1.next, [o] = easy(t, X, 1); save(t); t.V.addPlan('Later'); t.S.update('plan', (s) => t.N.edit(s, Y, t.D, (l) => { l.push({ g: o.g }); })); t.V.setActivePlan(0); enroll(t, X, [o]); go(t, c1, '2027-07-01'); go(t, c2, '2028-01-05');
  for (const i of [0, 1]) { t.V.setActivePlan(i); assert.ok(names(t.S.get().plan[X]).includes(o.g)); assert.deepEqual(names(t.P.askedIn(t.S.get(), Y, t.D)).filter((g) => g === o.g), []); }
});
test('a course planned again on purpose is asked about', async () => {
  const t = await begin(c0, '2027-01-04'), X = c0.next, Y = c1.next, [o] = easy(t, X, 1); save(t); enroll(t, X, [o]); go(t, c1, '2027-07-01'); t.S.update('plan', (s) => { s.plan[Y] = [{ g: o.g, tag: 'sp' }]; }); go(t, c2, '2028-01-05'); assert.ok(names(t.P.askedIn(t.S.get(), Y, t.D)).includes(o.g));
});
test('graduation after a leave that did not happen does not depend on the version opened first', async () => {
  const end = async (own, later, ...order) => { const t = await begin(c0, '2027-01-04'), X = c0.next, l = easy(t, X, 2); save(t, { grad: own }); t.V.addPlan('On time'); save(t, { grad: own, away: ['202703'] }); t.V.setActivePlan(0); t.V.addPlan('Leave'); save(t, { grad: later, away: [X] }); t.V.setActivePlan(0); enroll(t, X, l); go(t, c1, '2027-07-01'); for (const i of order) t.V.setActivePlan(i); return t.S.get().profile.grad; };
  assert.deepEqual([await end('202901', '202903', 2), await end('202901', '202903', 1, 2), await end('202901', '202903', 1), await end('202903', '203001', 2)], ['202901', '202901', '202901', '202903']);
});
test('classes that one tab could not save stay when another tab saves something else', async () => {
  const t = await begin(c0, '2027-01-04'), X = c0.next, [a, b] = easy(t, X, 2); save(t); const u = await T.openTab(root); go(u, c0, '2027-01-04'); const set = localStorage.setItem; localStorage.setItem = (k, v) => { if (k === t.S.KEY || k === 'yls-planner.v1') throw new Error('full'); set(k, v); };
  t.S.togglePick(X, a.crn); localStorage.setItem = set; u.S.update('notes', (s) => { s.notes[b.g] = 'n'; }); t.S.togglePick(X, b.crn); assert.deepEqual([...t.S.picksOf(X)].sort(), [a.crn, b.crn].sort()); assert.equal(t.S.get().notes[b.g], 'n');
});
test('a reading group may be taken again, also as the catalog writes it', async () => { const t = await begin(c0, '2027-01-04'); for (const x of ['RdgGrp: GHPP Reading Group', 'Reading Group: Law and Film']) assert.ok(t.S.AGAIN.test(x), x); });
test('a backup made before another version was opened lacks nothing, also where that version has a leave that did not happen', async () => {
  const t = await begin(c0, '2027-01-04'), X = c0.next, l = easy(t, X, 2), L = await import('../../site/js/lib/lacks.js'); (await import('../../site/js/lib/store.js')).useCatalog(t.D); save(t); t.V.addPlan('Leave'); save(t, { grad: '202903', away: [X] }); t.V.setActivePlan(0); enroll(t, X, l); go(t, c1, '2027-07-01');
  const copy = () => t.S.migrate(JSON.parse(JSON.stringify(t.S.norm(t.S.get())))), was = copy(); t.V.setActivePlan(1); const now = copy(); t.V.setActivePlan(0); const back = copy(); assert.deepEqual([[now, was], [was, now], [back, was], [was, back]].map(([a, b]) => L.lacks(a, b, t.D)), [[], [], [], []]);
});
test('a yearlong clinic taken off next semester’s schedule does not come back a term later', async () => {
  const t = await begin(c0, '2027-01-04'), Y = c1.next, E = '202801'; save(t); go(t, c1, '2027-07-01'); const o = t.D.byTerm.get(Y).find((x) => { const g = t.D.group.get(x.g); return g?.yl && !g.yl.from && t.S.twoOf(x.g); }); if (!o) return assert.fail('no such clinic in the fixture');
  t.S.update('plan', (s) => { s.plan[Y] = [{ g: o.g, crn: o.crn }]; s.plan[E] = [{ g: o.g }]; }); t.S.update('next semester', (s) => t.N.settle(s, t.D)); assert.ok(t.S.picksOf(Y).includes(o.crn)); t.S.togglePick(Y, o.crn);
  const s = t.S.get(); assert.deepEqual(Object.entries(s.plan).filter(([k, l]) => k >= Y && names(l).includes(o.g)).map(([k]) => k), []);
});
test('what another version planned for next semester waits in its "Want to take", with its paper and without a lone second half', async () => {
  const t = await begin(c0, '2027-01-04'), Y = c1.next, E = '202801'; go(t, c1, '2027-07-01'); save(t); const a = easy(t, Y, 12), one = (o) => t.P.sections(o.g, Y, t.D).length === 1, [x, y] = a.filter(one), z = t.D.byTerm.get(Y).find((o) => t.S.twoOf(o.g) && !o.pair && one(o));
  t.V.addPlan('B'); t.S.update('plan', (s) => { s.plan[Y] = [{ g: y.g, tag: 'sp' }, { g: z.g }]; s.plan[E] = [{ g: z.g }]; }); t.V.setActivePlan(0); t.S.togglePick(Y, x.crn); t.V.setActivePlan(1);
  assert.equal(t.P.roomOf(t.S.get(), t.D).find((e) => e.g === y.g)?.tag, 'sp'); assert.ok(t.P.roomOf(t.S.get(), t.D).some((e) => e.g === z.g)); assert.deepEqual(names(t.S.get().plan[E]).filter((g) => g === z.g), []);
});
