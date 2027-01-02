// What counts as proof that a class was taken, and what keeps a finished term as it was written.
import './known.mjs'; import test from 'node:test'; import assert from 'node:assert/strict';
let raw = null; Object.defineProperty(globalThis, 'localStorage', { configurable: true, value: { getItem: (k) => (k === 'yls-planner.v1' ? raw : null), setItem: (k, v) => { if (k === 'yls-planner.v1') raw = v; }, removeItem() {} } }); globalThis.dispatchEvent ??= () => true;
const lib = (f) => import('../../site/js/' + f), { indexCore } = await lib('lib/data.js'), S = await lib('lib/store.js'), P = await lib('lib/planops.js'), N = await lib('lib/nextterm.js'), { setClock } = await lib('lib/format.js'), { bidsOver, wasOver } = await lib('lib/dates.js'), { today } = await lib('lib/copied.js'), { standing } = await lib('lib/planundo.js');
const on = (day) => { setClock(0, true); setClock(Date.parse(day + 'T17:00:00Z'), true); }, X = '202703', Y = '202801', O = (t, crn, g) => ({ t, crn, g, title: g, prof: ['A B'], u: 3, req: [], m: [] });
const site = (next, off) => indexCore({ next, terms: [...new Set([...off.map((o) => o.t), next])].sort().map((code) => ({ code, label: code })), offerings: off, profs: [], groups: [...new Set(off.map((o) => o.g))].map((id) => ({ id, title: id, offered: off.filter((o) => o.g === id).map((o) => `${o.t}-${o.crn}`) })) });
const fall = [O(X, '10001', 'a'), O(X, '10002', 'b'), O(X, '10003', 'c')], D = site(X, fall), E = site(Y, [...fall, O(Y, '20001', 'd')]), names = (l) => l.map((e) => e.g ?? e.custom).sort();
const begin = (day, more = {}) => { on(day); raw = null; S.replaceAll(S.blank()); raw = JSON.stringify({ ...S.blank(), plan: undefined, profile: { start: '202603', grad: '202901', joint: false }, ...more }); S.useCatalog(D); S.get(); }, look = (Z = E) => [names(P.effectiveTerm(S.get(), X, Z).entries), names(P.askedIn(S.get(), X, Z))];
const end = (day = '2028-01-02', Z = E) => { on(day); S.useCatalog(Z); return look(Z); }, pick = (...l) => l.forEach((c) => S.togglePick(X, c)), mark = (m) => S.update('bids', (s) => { s.bids[X] = { status: m }; });

test('bidding is over by the day we know, else by the usual one', () => { assert.deepEqual(['2027-07-09', '2027-07-10'].map((d) => bidsOver(X, d)), [false, true]); assert.deepEqual(['2027-10-29', '2027-10-30'].map((d) => bidsOver(Y, d)), [false, true]); assert.deepEqual([['202701', '2027-05-10'], ['202701', '2027-06-10'], ['202701', '2027-06-25'], [X, '2027-12-01'], [X, '2027-12-31']].map(([t, d]) => wasOver(t, d)), [false, false, true, false, true]); });
test('a schedule from before bidding, which was never confirmed, is asked about; one that was changed later counts; In decides', () => {
  begin('2027-06-20'); pick('10001', '10002'); assert.deepEqual(end(), [[], ['a', 'b']]);
  begin('2027-06-20'); pick('10001', '10002'); on('2027-09-01'); pick('10002'); assert.deepEqual(end(), [['a'], []]);
  begin('2027-06-20'); pick('10001', '10002'); on('2027-09-01'); S.setNote('a', 'x'); assert.deepEqual(end(), [[], ['a', 'b']], 'a note is no proof');
  begin('2027-06-20'); pick('10001', '10002'); mark({ 10001: 'in' }); assert.deepEqual(end(), [['a'], ['b']]);
  begin('2027-06-20'); pick('10001'); on('2027-09-01'); const back = S.togglePick(X, '10002'); back(); assert.deepEqual(end(), [[], ['a']], 'undone');
});
test('a class that the site put on the schedule itself is asked about', () => {
  begin('2027-08-01', { plans: { active: 0, list: [{ id: 'x', name: 'x', plan: { [X]: [{ g: 'a' }] } }] } }); S.update('next semester', (s) => N.settle(s, D)); assert.deepEqual(S.picksOf(X), ['10001']); pick('10002'); assert.deepEqual(end(), [['b'], ['a']]);
  begin('2027-08-01', { plans: { active: 0, list: [{ id: 'x', name: 'x', plan: { [X]: [{ g: 'a' }] } }] } }); S.update('next semester', (s) => N.settle(s, D)); pick('10001'); pick('10001'); assert.equal(S.get().sched[X].auto, undefined); assert.deepEqual(end(), [['a'], []], 'chosen by the student after all');
});
test('a number that the school gave to another course: the course that was chosen is asked about, in the browser and in a copy', () => {
  const Z = site(Y, [O(X, '10001', 'other'), O(X, '10002', 'b'), O(X, '10009', 'a'), O(Y, '20001', 'd')]); for (const m of [{}, { 10001: 'in', 10002: 'in' }]) { begin('2027-08-01'); pick('10001', '10002'); S.update('plan', (s) => N.edit(s, X, D, (l) => { l.find((e) => e.g === 'a').tag = 'sp'; })); mark(m); const copy = S.migrate(JSON.parse(S.snap())); assert.deepEqual(end('2028-01-02', Z), [['b'], ['a']]); assert.equal(P.askedIn(S.get(), X, Z)[0].tag, 'sp'); on('2028-01-02'); assert.deepEqual(names(P.askedIn(today(copy, Z), X, Z)), ['a']); }
  S.update('plan', (s) => N.answer(s, X, Z, P.askedIn(s, X, Z), true)); assert.deepEqual(look(Z), [['a', 'b'], []]); assert.equal(S.get().plan[X].find((e) => e.g === 'a').crn, '10009');
});
test('In on one schedule while another is open: what only the open one has is asked about', () => {
  begin('2027-08-01'); pick('10001'); S.togglePick(X, '10001', 1); S.togglePick(X, '10003', 1); mark({ 10001: 'in', 10002: 'in' }); S.update('schedule', (s) => { s.sched[X].list[0].picks.push('10002'); s.sched[X].active = 1; }); assert.deepEqual(end(), [['a', 'b'], ['c']]);
});
test('undo from before a term ended never reaches its record, and takes back the rest', () => {
  begin('2027-08-01'); pick('10001', '10002'); const was = S.snap(); S.update('plan', (s) => N.edit(s, X, D, (l) => { l.splice(l.findIndex((e) => e.g === 'b'), 1); })); const step = { was, now: S.snap() }; assert.equal(standing([step], JSON.parse(S.snap())).length, 1); end(); assert.equal(standing([step], JSON.parse(S.snap())).length, 0);
  begin('2027-08-01'); pick('10001'); const undo = S.update('plan', (s) => { N.edit(s, X, D, (l) => { l[0].tag = 'sp'; }); s.notes.a = 'n'; }); end(); const record = JSON.stringify([S.get().plan[X], S.get().sched[X]]); undo(); assert.equal(JSON.stringify([S.get().plan[X], S.get().sched[X]]), record); assert.equal(S.get().notes.a, undefined);
});
test('a class that a page with an older list takes out of a later term leaves the schedule too', () => {
  const old = site('202701', [O('202701', '30001', 'd')]); begin('2027-07-20'); pick('10001', '10002'); S.update('plan', (s) => N.edit(s, X, D, (l) => { l.forEach((e) => { e.tag = 'sp'; }); })); const s = S.migrate(JSON.parse(S.snap())); N.edit(s, X, old, (l) => { l.splice(l.findIndex((e) => e.g === 'a'), 1); }); assert.deepEqual(names(N.readNext(s, D)), ['b']);
});
