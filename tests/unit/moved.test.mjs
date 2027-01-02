// YLS posts a list again under new numbers: everything a student saved by number follows, and nothing changes without a word.
import './known.mjs'; import test from 'node:test'; import assert from 'node:assert/strict';
let raw = null; const more = {}; Object.defineProperty(globalThis, 'localStorage', { configurable: true, value: { getItem: (k) => (k === 'yls-planner.v1' ? raw : more[k] ?? null), setItem: (k, v) => { if (k === 'yls-planner.v1') raw = v; else more[k] = String(v); }, removeItem: (k) => { delete more[k]; } } }); globalThis.dispatchEvent ??= () => true; globalThis.matchMedia ??= () => ({ matches: false });
const lib = (f) => import('../../site/js/' + f), { indexCore } = await lib('lib/data.js'), S = await lib('lib/store.js'), M = await lib('lib/moved.js'), C = await lib('lib/copied.js'), { decodeShare, encodeShare, makeBackup, readBackup } = await lib('lib/share.js'), { classesOf } = await lib('views/shared.js');
const T = '202703', P = '202701', O = (crn, g, x = {}) => ({ t: T, crn, g, title: g, prof: ['Ann Lee'], u: 3, req: [], m: [[1, 610, 720]], ...x });
const site = (off, moved) => indexCore({ next: T, terms: [{ code: P, label: 'Spring 2027' }, { code: T, label: 'Fall 2027', ...(moved && { moved }) }], offerings: [O('90001', 'past', { t: P }), ...off], profs: [], groups: [...new Set(['past', ...off.map((o) => o.g)])].map((id) => ({ id, title: id })) });
const open = (s, D) => { raw = JSON.stringify(s); S.useCatalog(D); return S.get(); }, line = (D) => M.movedLine(S.get(), D), old = site([O('10001', 'torts'), O('10002', 'tax'), O('10003', 'admin')]);
const mine = () => ({ ...S.blank(), notes: { torts: 'Ask Ann' }, profile: { start: '202603', grad: '202901', joint: false }, sched: { [T]: { active: 0, list: [{ name: 'A', picks: ['10001', '10002'], backup: { 10001: '10003' }, paper: ['10002'] }, { name: 'B', picks: ['10003'] }], g: { 10001: 'torts', 10002: 'tax', 10003: 'admin' }, auto: ['10002'] } }, bids: { [T]: { status: { 10001: 'in', 10003: 'wait' }, swap: { 10003: '10002' } } }, plan: { [T]: [{ g: 'torts', crn: '10001', live: 1, tag: 'sp' }] } });

test('picks, plan, answers and notes follow the map, and the student is told until they have seen it', () => {
  open(mine(), old); const D = site([O('20001', 'torts'), O('20002', 'tax'), O('20003', 'admin')], { 10001: '20001', 10002: '20002', 10003: '20003' }); S.useCatalog(D); const s = S.get(), x = s.sched[T];
  assert.deepEqual(x.list.slice(0, 2).map((l) => l.picks), [['20001', '20002'], ['20003']]); assert.deepEqual([x.list[0].backup, x.list[0].paper, x.auto, x.g], [{ 20001: '20003' }, ['20002'], ['20002'], { 20001: 'torts', 20002: 'tax', 20003: 'admin' }]);
  assert.deepEqual([s.bids[T].status, s.bids[T].swap], [{ 20001: 'in', 20003: 'wait' }, { 20003: '20002' }]); assert.deepEqual(s.plan[T], [{ g: 'torts', crn: '20001', live: 1, tag: 'sp' }]); assert.deepEqual(s.notes, { torts: 'Ask Ann' });
  assert.match(line(D), /^3 of your classes have new numbers/); S.useCatalog(D); assert.match(line(D), /^3/); S.update('changes seen', (y) => { delete y.sched[T].moved; }); S.useCatalog(D); assert.equal(line(D), '');
});
test('two classes that change places, and an old number that another course has now', () => {
  open(mine(), old); const D = site([O('10002', 'torts'), O('10001', 'tax'), O('10003', 'moon'), O('20003', 'admin')], { 10001: '10002', 10002: '10001', 10003: '20003' });
  for (let k = 0; k < 3; k++) { S.useCatalog(D); const x = S.get().sched[T]; assert.deepEqual(x.list.slice(0, 2).map((l) => l.picks), [['10002', '10001'], ['20003']], String(k)); assert.equal(x.other, undefined); assert.deepEqual(S.get().bids[T].status, { 10002: 'in', 20003: 'wait' }); }
  S.togglePick(T, '10003', 1); S.useCatalog(D); assert.ok(S.picksOf(T, 1).includes('10003'), 'chosen today, it is the class of today'); assert.equal(S.get().sched[T].other, undefined);
});
test('a course that is planned again later stays there, and a map without its class changes nothing', () => {
  open({ ...mine(), plan: { 202803: [{ g: 'torts' }] } }, old); const later = JSON.stringify(S.get().plan); S.useCatalog(site([O('20001', 'torts'), O('10002', 'tax'), O('10003', 'admin')], { 10001: '20001' })); assert.ok(S.picksOf(T).includes('20001')); assert.equal(JSON.stringify(S.get().plan), later);
  open(mine(), old); S.useCatalog(site([O('10002', 'tax'), O('10003', 'admin')], { 10001: '20001' })); assert.ok(S.picksOf(T).includes('10001'));
});
test('links and backups made under the old numbers open with the new ones', async () => {
  const D = site([O('20001', 'torts'), O('10001', 'moon'), O('20002', 'tax')], { 10001: '20001', 10002: '20002' }), made = { kind: 'schedule', term: T, crns: ['10001', '10002'], units: { 10002: 2 }, paper: ['10001'], ids: { 10001: 'torts', 10002: 'tax' } };
  const d = M.relink(await decodeShare(await encodeShare(made)), D); assert.deepEqual([d.crns, d.units, d.paper, d.ids], [['20001', '20002'], { 20002: 2 }, ['20001'], { 20001: 'torts', 20002: 'tax' }]); assert.deepEqual([classesOf(d, D).list.length, classesOf(d, D).lost], [2, []]);
  const p = { [T]: [{ g: 'torts', crn: '10001' }, { g: 'moon', crn: '10001' }] }; M.renumbered(p, T, D); assert.deepEqual(p[T].map((e) => e.crn), ['20001', '10001']);
  const b = C.today(readBackup(makeBackup(mine())).state, D); assert.deepEqual(b.sched[T].list[0].picks, ['20001', '20002']);
});
test('without a map: only one class of the same course, professor and time takes the place', async () => {
  const gone = (crn, g, was = 'Ann Lee; Mon 10:10 AM–12:00 PM') => ({ at: '2027-06-20', t: T, crn, g, title: g, kind: 'removed', was }), go = async (off, entries) => { open(mine(), old); const D = site(off); S.useCatalog(D); globalThis.fetch = async () => ({ ok: true, json: async () => ({ entries }) }); delete S.get().sched[T].moved; const { meets } = await lib('lib/format.js'), to = (await lib('lib/standins.js')).standIns(S.get(), D, entries, (m) => (m.length ? meets(m) : 'no meeting time')); return { D, to }; }, rest = [O('10002', 'tax'), O('10003', 'admin')];
  assert.deepEqual((await go([...rest, O('20001', 'torts')], [gone('10001', 'torts')])).to, { 10001: '20001' });
  for (const [why, off, e] of [['another professor', [O('20001', 'torts', { prof: ['Bo Ray'] })]], ['another time', [O('20001', 'torts', { m: [[2, 610, 720]] })]], ['another course', [O('20001', 'moon')]], ['two fit', [O('20001', 'torts'), O('20002', 'torts')]], ['nobody named', [O('20001', 'torts', { prof: [] })], gone('10001', 'torts', 'not named; Mon 10:10 AM–12:00 PM')], ['who and when are not known', [O('20001', 'torts')], { ...gone('10001', 'torts'), was: null }]]) assert.deepEqual((await go([...rest, ...off], [e ?? gone('10001', 'torts')])).to, {}, why);
  const { D } = await go([...rest, O('20001', 'torts')], [gone('10001', 'torts')]); await (await lib('lib/standins.js')).followLost(D, S); assert.deepEqual(S.picksOf(T), ['20001', '10002']); assert.equal(line(D), 'torts has a new number at YLS, CRN 20001. Your schedule has it.'); assert.equal(S.get().bids[T].status['20001'], 'in');
});
