// Versions of the plan, and the Undo of My plan that lasts.
import test from 'node:test'; import assert from 'node:assert/strict'; import { readFile } from 'node:fs/promises';
let raw = null; Object.defineProperty(globalThis, 'localStorage', { configurable: true, value: { getItem: () => raw, setItem: (k, v) => { raw = v; } } }); globalThis.dispatchEvent ??= () => true;
const S = await import('../../site/js/lib/store.js'), V = await import('../../site/js/lib/plans.js'), P = await import('../../site/js/lib/planops.js'), U = await import('../../site/js/lib/planundo.js'), { indexCore } = await import('../../site/js/lib/data.js'), { makeBackup, readBackup } = await import('../../site/js/lib/share.js'), { sumOf } = await import('../../site/js/lib/copied.js'), { audit } = await import('../../site/js/lib/requirements.js');
const D = indexCore(JSON.parse(await readFile(new URL('../fixtures/core.json', import.meta.url), 'utf8'))), N = D.next, tax = D.byTerm.get(N).find((o) => o.g === 'federal-income-taxation'), F = '202803', TAX = 'federal-income-taxation';
const begin = (x = {}) => { S.replaceAll(S.migrate({ v: 1, profile: { start: '202603', grad: '202901' }, ...x })); S.useCatalog(D); }, room = () => P.roomOf(S.get(), D).map((e) => e.g), ids = (t) => (S.get().plan[t] ?? []).map((e) => e.g), total = () => audit(S.get(), D).items[0];

test('each version has its own later terms and its own Want to take; "not interested" is shared', () => {
  begin({ interest: { evidence: 'want', antitrust: 'no' }, plan: { [F]: [{ g: 'administrative-law' }] } }); V.addPlan(); assert.deepEqual(S.plansOf().list.map((p) => p.name), ['My plan', 'Plan B']);
  S.update('plan', (s) => { const e = P.leaveRoom(s, 'evidence', D); s.plan[F].push(e); }); assert.deepEqual([room(), ids(F)], [[], ['administrative-law', 'evidence']]);
  V.setActivePlan(0); assert.deepEqual([room(), ids(F), S.get().interest.antitrust], [['evidence'], ['administrative-law'], 'no']);
  raw = JSON.stringify(JSON.parse(raw)); S.replaceAll(S.migrate(JSON.parse(raw))); V.setActivePlan(1); assert.deepEqual([room(), ids(F)], [[], ['administrative-law', 'evidence']], 'also after it was saved and read');
  const u = V.removePlan(1); assert.deepEqual([room(), S.plansOf().list.length], [['evidence'], 1]); u(); assert.deepEqual([room(), ids(F), S.plansOf().active], [[], ['administrative-law', 'evidence'], 1]);
});
test('a state with two plans from an older version loses nothing: names, terms, the one list, finished terms', () => {
  const old = { interest: { evidence: 'want' }, prefs: { room: [{ g: 'evidence', prof: 'Dan Kahan' }] }, plan: { 202603: [{ g: 'contracts-i' }], 202703: [{ g: 'antitrust' }] }, plans: { active: 0, list: [{ name: 'My plan', plan: null }, { name: 'Tax', plan: { 202801: [{ g: 'corporate-taxation' }] } }] } };
  begin(old); assert.deepEqual(S.plansOf().list.map((p) => p.name), ['My plan', 'Tax']); V.setActivePlan(1); assert.deepEqual([ids('202801'), ids('202703'), ids('202603'), room()], [['corporate-taxation'], [], ['contracts-i'], ['evidence']]); assert.equal(S.get().prefs.room[0].prof, 'Dan Kahan');
  V.setActivePlan(0); assert.deepEqual([ids('202703'), ids('202603'), room(), S.get().prefs.room[0].prof], [['antitrust'], ['contracts-i'], ['evidence'], 'Dan Kahan']);
});
test('a class that went on the schedule leaves the later term of every version, is counted once, and goes back when it is taken off', () => {
  begin({ plan: { [F]: [{ g: TAX }] } }); V.addPlan(); S.togglePick(N, tax.crn); assert.deepEqual(ids(F), []); const once = total();
  V.setActivePlan(0); assert.deepEqual(ids(F), []); assert.equal(total().have + total().planned, once.have + once.planned);
  S.togglePick(N, tax.crn); assert.deepEqual(ids(F), [TAX]); V.setActivePlan(1); assert.deepEqual(ids(F), [TAX]);
});
test('a repeat on purpose stays when versions are switched, and one that an older version left behind goes', () => {
  begin({ sched: { [N]: { active: 0, list: [{ name: 'A', picks: [tax.crn] }] } } }); S.update('plan', (s) => { s.plan[F] = [{ g: TAX }]; }); V.addPlan(); V.setActivePlan(0); assert.deepEqual(ids(F), [TAX]);
  begin({ sched: { [N]: { active: 0, list: [{ name: 'A', picks: [tax.crn] }] } }, plans: { active: 0, list: [{ name: 'My plan', plan: null }, { name: 'Shared plan', plan: { [F]: [{ g: TAX }] } }] } }); V.setActivePlan(1); assert.deepEqual(ids(F), []);
});
test('a new name keeps Undo working, one plan left alone keeps its name, and there is a limit', () => {
  begin(); const u1 = S.update('plan', (s) => { s.plan[F] = [{ g: 'evidence' }]; }); V.renamePlan(0, ' Tax '); V.addPlan(); u1(); assert.deepEqual(S.plansOf().list.map((p) => [p.name, p.plan[F]?.length ?? 0]), [['Tax', 0], ['Plan B', 1]]);
  V.removePlan(0); assert.deepEqual(S.plansOf().list.map((p) => [p.name, p.plan[F].length]), [['Plan B', 1]]); for (let i = 1; i < S.MAX_PLANS; i++) assert.ok(V.addPlan()); assert.equal(V.addPlan(), null); assert.equal(new Set(S.plansOf().list.map((p) => p.id)).size, S.MAX_PLANS);
});
test('a name is never given twice, nor changed by what happens to another version', () => {
  const names = () => S.plansOf().list.map((p) => p.name); begin(); V.addPlan(); V.addPlan(); V.removePlan(1); assert.deepEqual(names(), ['My plan', 'Plan C']); V.addPlan(); assert.deepEqual(names(), ['My plan', 'Plan C', 'Plan B']);
  V.renamePlan(1, 'Clerkship'); V.removePlan(2); V.removePlan(0); assert.deepEqual(names(), ['Clerkship'], 'the student chose it'); V.addPlan(); assert.deepEqual(names(), ['Clerkship', 'Plan B']);
});
test('the same plan copied twice is there once, and one that was changed since stays beside the new copy', () => {
  const copy = () => V.addPlan('Ana’s plan', (s, setWant) => { for (const t of Object.keys(s.plan)) if (t > N) delete s.plan[t]; s.plan[F] = [{ g: 'antitrust' }]; setWant(); P.editRoom(s, D, (l) => { l.push({ g: 'evidence', season: 'fall' }); }); }), names = () => S.plansOf().list.map((p) => p.name);
  begin({ plan: { [F]: [{ g: 'administrative-law' }] } }); copy(); V.setActivePlan(0); const undo = copy(); assert.deepEqual([names(), S.plansOf().active, ids(F), room()], [['My plan', 'Ana’s plan'], 1, ['antitrust'], ['evidence']]); undo(); assert.deepEqual([names(), S.plansOf().active, ids(F)], [['My plan', 'Ana’s plan'], 0, ['administrative-law']]);
  V.setActivePlan(1); S.update('plan', (s) => { s.plan[F].push({ g: 'bankruptcy' }); }); V.setActivePlan(0); copy(); assert.deepEqual(names(), ['My plan', 'Ana’s plan', 'Ana’s plan 2']);
});
test('a backup carries every version with its list, and looking at another version is not a change', () => {
  begin({ interest: { evidence: 'want' } }); V.addPlan(); S.update('plan', (s) => { s.plan[F] = [P.leaveRoom(s, 'evidence', D)]; }); const sum = sumOf(S.get()); V.setActivePlan(0); assert.equal(sumOf(S.get()), sum);
  const back = readBackup(makeBackup(S.get())).state; begin(); S.replaceAll(back); assert.deepEqual(room(), ['evidence']); V.setActivePlan(1); assert.deepEqual([room(), ids(F)], [[], ['evidence']]);
});
test('a change is offered for undoing only while that leads back to where the student was', () => {
  begin({ plan: { [F]: [{ g: 'evidence' }] } }); const move = (a, b) => S.update('plan', (s) => { const [e] = s.plan[a].splice(0, 1); (s.plan[b] ??= []).push(e); }), step = (u) => ({ was: u.was, now: u.now }), now = () => JSON.parse(S.snap());
  const one = step(move(F, '202801')); S.setNote('x', 'y'); assert.ok(U.without(one, now()), 'something else changed');
  const hope = S.update('plan', (s) => { s.plan['202801'][0].prof = 'Dan Kahan'; }); assert.equal(U.without(one, now()), null, 'the professor chosen since would be lost'); assert.equal(U.standing([one, step(hope)], now()).length, 2); hope();
  assert.equal(U.wordsFor(one.was, one.now, D), 'Moved Evidence to Spring 2028'); const two = step(move('202801', '202703')); assert.equal(U.without(one, now()), null, 'moved again since: it would stand in two terms'); assert.equal(U.standing([one, two], now()).length, 2, 'one after the other both can go');
  S.update('plan', (s) => { s.plan['202703'] = []; }); assert.equal(U.standing([one, two], now()).length, 0);
});

test('once a term is the coming one, a class that only another version had planned for it waits in "Want to take"', () => {
  const ev = D.byTerm.get(N).find((o) => o.g === 'evidence'); begin({ sched: { [N]: { active: 0, list: [{ name: 'A', picks: [tax.crn] }, { name: 'B', picks: [] }, { name: 'C', picks: [] }] } }, plans: { active: 0, list: [{ id: 'a', name: 'My plan', plan: { [N]: [{ g: TAX, crn: tax.crn, live: 1 }] } }, { id: 'b', name: 'Plan B', plan: { [N]: [{ g: 'evidence', crn: ev.crn }, { g: TAX, crn: tax.crn }] } }] } });
  V.setActivePlan(1); assert.ok(room().includes('evidence'), JSON.stringify(room())); assert.ok(!room().includes(TAX)); V.setActivePlan(0); assert.ok(!room().includes('evidence'));
});
