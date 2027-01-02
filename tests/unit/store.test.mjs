import test from 'node:test'; import assert from 'node:assert/strict';
let raw = null, at = 0, full = 0, broken = false; const on = {};
Object.defineProperty(globalThis, 'localStorage', { configurable: true, value: { getItem: () => raw, setItem: (k, v) => { if (broken) throw new Error('quota'); if (k === 'yls-planner.v1') raw = v; else if (k === 'yls-planner.v1.at') at = v; } } });
globalThis.dispatchEvent = (e) => { if (e.type === 'store-full') full++; return true; };
const S = await import('../../site/js/lib/store.js'); const V = await import('../../site/js/lib/plans.js'); const { indexCore } = await import('../../site/js/lib/data.js');
const reset = () => { broken = false; S.replaceAll(S.blank()); }, saved = () => S.migrate(JSON.parse(raw));
const A = '202701', B = '202703', e = (g) => ({ g });
const add = (t, g) => S.update('plan', (s) => { (s.plan[t] ??= []).push(e(g)); });

test('undo takes back only its own change', () => {
  reset(); const u = add(A, 'x'); add(A, 'y'); add(B, 'z'); S.update('interest', (s) => { s.interest.x = 'must'; }); u();
  assert.deepEqual(S.get().plan, { [A]: [e('y')], [B]: [e('z')] }); assert.equal(S.get().interest.x, 'must'); u(); assert.deepEqual(S.get().plan[A], [e('y')]);
});
test('undo of a removal puts the course back in its place, and a later edit stays', () => {
  reset(); add(A, 'x'); add(A, 'y'); add(A, 'z'); const u = S.update('plan', (s) => { s.plan[A].splice(1, 1); }); S.update('plan', (s) => { s.plan[A][0].tag = 'sp'; }); u();
  assert.deepEqual(S.get().plan[A], [{ g: 'x', tag: 'sp' }, e('y'), e('z')]);
});
test('undo of an edit or a move leaves other fields and terms alone', () => {
  reset(); add(A, 'x'); const u = S.update('plan', (s) => { s.plan[A][0].u = 4; }); S.update('plan', (s) => { s.plan[A][0].tag = 'pr'; }); u(); assert.deepEqual(S.get().plan[A], [{ g: 'x', tag: 'pr' }]);
  const m = S.update('plan', (s) => { s.plan[B] = s.plan[A].splice(0, 1); }); add(B, 'late'); m(); assert.deepEqual(S.get().plan, { [A]: [{ g: 'x', tag: 'pr' }], [B]: [e('late')] });
});
test('schedule picks undo one at a time, also through undo()', () => {
  reset(); const u = S.togglePick(A, '11111'); S.togglePick(A, '22222'); S.togglePick(A, '33333', 1); u(); assert.deepEqual([S.picksOf(A), S.picksOf(A, 1)], [['22222'], ['33333']]);
  S.undo(); S.undo(); assert.deepEqual([S.picksOf(A), S.picksOf(A, 1)], [[], []]);
});
test('a tab that missed a change does not overwrite it', () => {
  reset(); add(A, 'x'); const other = JSON.parse(raw); other.plan[A].push(e('fromOtherTab')); other.interest.q = 'want'; raw = JSON.stringify(other); const u = add(A, 'y');
  assert.deepEqual(saved().plan[A].map((x) => x.g), ['x', 'fromOtherTab', 'y']); assert.equal(saved().interest.q, 'want'); u(); assert.deepEqual(saved().plan[A].map((x) => x.g), ['x', 'fromOtherTab']);
});
test('a full browser store is reported for edits, undo and import, and nothing is lost on screen', () => {
  reset(); const u = add(A, 'x'); broken = true; full = 0; add(A, 'y'); u(); S.replaceAll(S.get()); assert.equal(full, 3); assert.deepEqual(S.get().plan[A], [e('y')]);
});
test('old saves load unchanged, and alternatives keep separate plans', () => {
  const old = { v: 1, profile: { start: '202603', grad: null, joint: false }, plan: { [A]: [e('x')] } }; raw = JSON.stringify(old); reset(); S.replaceAll(old);
  assert.deepEqual(S.get().plan, old.plan); assert.equal(S.plansOf().list.length, 1); assert.equal(S.get().plans.list[0].plan, S.get().plan);
  const first = add(A, 'inOne'); V.addPlan('Clinic year'); add(B, 'z'); assert.equal(S.plansOf().active, 1); first(); // undo reaches the plan it was made in
  assert.deepEqual(S.get().plan[A].map((x) => x.g), ['x', 'inOne']); assert.deepEqual(S.plansOf().list[0].plan, { [A]: [e('x')] });
  const back = saved(); assert.deepEqual([back.plans.active, back.plans.list.map((p) => p.name), Object.keys(back.plan)], [1, ['My plan', 'Clinic year'], [A, B]]);
  V.setActivePlan(0); assert.equal(S.get().plan[B], undefined); V.renamePlan(0, 'Clinic year'); assert.equal(S.plansOf().list[0].name, 'Clinic year 2');
  const u = V.removePlan(1); assert.equal(S.plansOf().list.length, 1); u(); assert.deepEqual(S.plansOf().list[1].plan[B], [e('z')]); V.removePlan(1); V.removePlan(0); assert.equal(S.plansOf().list.length, 1);
});
test('a renamed course keeps its interest, note, label and place in every plan', () => {
  reset(); S.update('x', (s) => { s.interest.old = 'must'; s.notes.old = 'n'; s.prefs.blackletter = { old: true }; s.plan[A] = [e('old'), e('b')]; }); V.addPlan('Two');
  const D = indexCore({ next: A, terms: [{ code: A }], offerings: [], profs: [], groups: [{ id: 'new', aliases: ['old'], offered: [] }] }); S.applyAliases(D); const s = S.get();
  assert.deepEqual([s.interest, s.notes, s.prefs.blackletter], [{ new: 'must' }, { new: 'n' }, { new: true }]); for (const p of S.plansOf().list) assert.deepEqual(p.plan[A], [e('new'), e('b')]);
});
test('profile extras are cleaned, and transfers and terms away change the span', () => {
  const s = S.migrate({ profile: { start: '202603', transfer: true, away: ['202703', 'x'], credit: { units: '29', crim: 1, junk: 2, exp: -1 } } });
  assert.deepEqual([s.profile.away, s.profile.credit], [['202703'], { junk: 2, units: 29, crim: true }]); assert.deepEqual(S.termsOf(s), ['202603', '202701', '202703', '202801', '202803']); assert.equal(S.isTransfer({ profile: {}, prefs: { plan: { transfer: true } } }), true);
});
test('a later save that works says so', () => { reset(); const was = globalThis.dispatchEvent, seen = []; globalThis.dispatchEvent = (e) => { seen.push(e.type); return true; }; broken = true; add(A, 'x'); add(A, 'y'); broken = false; add(A, 'z'); add(A, 'w'); globalThis.dispatchEvent = was; assert.deepEqual(seen, ['store-full', 'store-full', 'store-ok']); });
test('a change that fails halfway leaves nothing behind', () => {
  reset(); add(A, 'x'); const was = raw; assert.throws(() => S.update('plan', (s) => { s.plan[A].push(e('half')); s.plan[A][9].u = 1; })); assert.deepEqual(S.get().plan, { [A]: [e('x')] });
  S.update('interest', (s) => { s.interest.q = 'want'; }); assert.deepEqual(saved().plan, JSON.parse(was).plan); assert.equal(S.get().plans.list[0].plan, S.get().plan);
});
test('the time of the last change follows the student, not what the site tidies', () => {
  reset(); at = 0; S.update('catalog', (s) => { s.prefs.x = 1; }); S.update('changes seen', (s) => { s.prefs.y = 1; }); assert.equal(at, 0); add(A, 'x'); assert.ok(at > 0); at = 0; S.togglePick(A, '11111'); assert.ok(at > 0);
});

test('a class number that the school gives to another course: what was chosen is remembered until the student answers, and a new name alone is no other course', () => {
  const cat = (title, extra = {}) => indexCore({ next: A, terms: [{ code: A }], profs: [], groups: [{ id: title, title, ...extra }], offerings: [{ id: A + '-10001', t: A, crn: '10001', g: title, title, prof: [], req: [], m: [], u: 2 }] }), x = () => S.get().sched[A];
  const choose = () => { reset(); S.useCatalog(cat('torts')); S.togglePick(A, '10001'); assert.equal(x().g['10001'], 'torts'); };
  choose(); S.useCatalog(cat('torts')); assert.equal(x().other, undefined); S.useCatalog(cat('property')); assert.deepEqual(x().other, { 10001: 'torts' }); assert.deepEqual(saved().sched[A].other, { 10001: 'torts' }); assert.deepEqual(x().list[0].picks, ['10001'], 'nothing is taken off unasked');
  S.useCatalog(cat('evidence')); assert.deepEqual(x().other, { 10001: 'torts' }, 'the first choice stays'); S.useCatalog(cat('torts')); assert.equal(x().other, undefined, 'the school put it back');
  S.useCatalog(cat('property')); S.update('schedule', (s) => { delete s.sched[A].other['10001']; }); assert.equal(x().other, undefined); S.useCatalog(cat('property')); assert.equal(x().other, undefined, 'kept: not asked again');
  choose(); S.useCatalog(cat('property')); S.togglePick(A, '10001'); S.togglePick(A, '10001'); assert.equal(x().other, undefined, 'taken off and chosen again');
  choose(); S.useCatalog(cat('torts-two', { aliases: ['torts'] })); assert.equal(x().other, undefined, 'a new name'); choose(); S.useCatalog(cat('torts-half', { was: 'torts' })); assert.equal(x().other, undefined, 'a half of a divided course');
  choose(); S.update('plan', (s) => { s.plan[A] = [{ g: 'torts', crn: '10001', live: 1 }]; }); const D = cat('property'); S.useCatalog(D); assert.deepEqual(S.scheduled(S.get(), A, D).map((e) => e.g), ['property'], 'one number is one class, not two');
  assert.equal('other' in (S.migrate({ sched: { [A]: { list: [], other: { 1: 2 } } } }).sched[A].other ?? {}), false);
});
