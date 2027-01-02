// A finished semester has one record, the same in every version of the plan: also after Undo, two tabs, a full storage and a number given to another course.
import test from 'node:test'; import assert from 'node:assert/strict'; import * as T from './lifetime/tabs.mjs'; globalThis.dispatchEvent = () => true;
const root = new URL('../../site', import.meta.url).pathname, [A, B] = await Promise.all([T.openTab(root), T.openTab(root)]), X = '202701', Y = '202703', Z = '202801';
const off = [[X, '10001', 'a'], [X, '10002', 'b'], [Y, '20001', 'a'], [Y, '20002', 'c'], [Y, '20003', 'd'], [Z, '30001', 'b'], [Z, '30002', 'e']].map(([t, crn, g]) => ({ t, crn, g, title: 'Course ' + g, prof: ['P Q'], u: 3, u2: 4, req: [], m: [] }));
const list = (tab, next, change = (l) => l) => { const l = change(structuredClone(off.filter((o) => o.t <= next))); return tab.index({ next, terms: [X, Y, Z].filter((t) => t <= next).map((code) => ({ code, label: code })), offerings: l, profs: [], groups: [...new Set([...'abcde', ...l.map((o) => o.g)])].map((id) => ({ id, title: 'Course ' + id })) }); };
const day = (d) => { T.clock.now = Date.parse(d + 'T17:00:00Z'); }, raw = () => JSON.parse(T.browserNow().get('yls-planner.v1')), plans = (t) => { const s = raw(); return s.plans.list.map((p, i) => ((i === s.plans.active ? s.plan : p.plan)?.[t] ?? []).map((e) => (e.g ?? e.custom) + (e.ask ? '?' : '')).join()); };
const begin = (d, next) => { for (const x of [A, B]) x.reload(); day(d); T.useBrowser(T.newBrowser()); A.reload(); A.show(list(A, next)); A.S.update('dates', (s) => { s.profile = { ...s.profile, start: '202603', grad: '202901', joint: false }; }); };
const type = (tab, t, e) => tab.S.update('plan', (s) => tab.N.edit(s, t, tab.D, (l) => { l.push(e); })), what = () => A.V.addPlan('What if'), yes = (tab, t) => tab.S.update('plan', (s) => tab.N.answer(s, t, tab.D, tab.P.askedIn(s, t, tab.D), true));

test('a version that is brought back has the record as it is now', () => {
  begin('2027-07-15', Y); type(A, X, { g: 'a', crn: '10001' }); what(); A.V.setActivePlan(0); const u = A.V.removePlan(1); A.V.addPlan('Second'); type(A, X, { g: 'b', crn: '10002' }); A.V.setActivePlan(0);
  u(); assert.deepEqual(plans(X), ['a,b', 'a,b', 'a,b']); A.V.setActivePlan(1); type(A, X, { g: null, custom: 'Journal', u: 1 }); assert.deepEqual(plans(X), Array(3).fill('a,b,Journal'));
});
test('an answer that is taken back is taken back in a version made since', () => {
  begin('2027-01-10', X); A.S.togglePick(X, '10001'); day('2027-07-15'); A.show(list(A, Y)); const u = yes(A, X); what(); A.V.setActivePlan(0); assert.deepEqual(plans(X), ['a', 'a']); u(); assert.deepEqual(plans(X), ['a?', 'a?']);
});
test('a version deleted before a semester ended comes back with questions, not with courses taken', () => {
  begin('2027-07-15', Y); what(); type(A, Y, { g: null, custom: 'Journal', u: 2 }); A.V.setActivePlan(0); A.S.togglePick(Y, '20002'); const u = A.V.removePlan(1); day('2028-01-10'); A.show(list(A, Z)); u();
  A.V.setActivePlan(1); assert.deepEqual(A.P.effectiveTerm(A.S.get(), Y, A.D).entries, []); assert.match(plans(Y)[1], /c\?/);
});
test('what one version only planned is asked about in that version alone, also after a deleted version is back', () => {
  begin('2027-07-15', Y); type(A, Z, { g: 'e' }); what(); A.S.update('plan', (s) => A.N.edit(s, Z, A.D, (l) => { l.length = 0; })); day('2028-07-10'); A.show(list(A, '202803')); assert.deepEqual(plans(Z), ['e?', '']);
  for (const [stay, drop] of [[1, 0], [0, 1]]) { A.V.setActivePlan(stay); const u = A.V.removePlan(drop); A.S.setNote('a', 'x' + drop); u(); assert.deepEqual(plans(Z), ['e?', '']); }
});
test('undo that only puts another version back on screen gives no version a course', () => {
  begin('2027-07-15', Y); what(); type(A, Z, { g: 'e' }); const u = A.V.setActivePlan(0); A.V.addPlan('Third'); A.V.setActivePlan(0); day('2028-07-10'); A.show(list(A, '202803')); (u ?? (() => {}))(); assert.ok(u, 'there is an undo'); assert.ok(!plans(Z).some((l) => l.split(',').includes('e')), plans(Z).join(' | '));
});
test('undo in one tab leaves what the other typed in', () => {
  begin('2027-07-15', Y); B.show(list(B, Y)); const u = type(A, X, { g: 'a', crn: '10001' }); type(B, X, { g: 'b', crn: '10002' }); A.S.update('look', () => {}); u(); A.S.setNote('c', 'next'); assert.deepEqual(plans(X), ['b']);
});
test('a class typed in before the semester was recorded leaves the same questions in every version', () => {
  begin('2027-01-10', X); what(); day('2027-07-15'); B.show(list(B, Y)); A.S.togglePick(X, '10002', 2); type(B, X, { g: 'a', crn: '10001' }); assert.deepEqual(plans(X), ['a,b?', 'a,b?']);
});
test('what was only planned while the storage was full is asked about once its semester is over', () => {
  begin('2027-01-10', X); B.show(list(B, X)); type(B, Y, { g: 'd' }); A.S.update('look', () => {}); const set = localStorage.setItem; localStorage.setItem = () => { throw new Error('quota'); }; try { type(A, Y, { g: 'c' }); } finally { localStorage.setItem = set; }
  day('2028-01-10'); B.show(list(B, Z)); A.S.setNote('a', 'x'); A.show(list(A, Z)); assert.ok(plans(Y)[0].includes('c?'), plans(Y)[0]);
});
test('two sections of one course, one of them canceled and its number given away, count once', () => {
  const two = (l) => [...l, { ...l[0], crn: '10009' }], moved = (l) => two(l).map((o) => (o.crn === '10001' ? { ...o, g: 'e', title: 'Course e' } : o));
  begin('2027-01-10', X); A.show(list(A, X, two)); A.S.togglePick(X, '10001'); A.S.togglePick(X, '10009'); A.show(list(A, X, moved)); day('2027-07-15'); A.show(list(A, Y, moved)); yes(A, X); assert.deepEqual(plans(X), ['a']);
});
test('a copy with another schedule in use, or with units of its own, is not called the same', async () => {
  const { lacks } = await import('../../site/js/lib/lacks.js'), { indexCore } = await import('../../site/js/lib/data.js'), { blank, migrate } = await import('../../site/js/lib/store.js'), D = list({ index: indexCore }, X);
  const s = (active, u) => migrate({ ...blank(), sched: { [X]: { active, list: ['A', 'B', 'C'].map((name, i) => ({ name, picks: [['10001'], ['10002'], []][i] })) } }, plan: { [X]: [{ g: 'a', crn: '10001', live: 1, ...(u && { u }) }] } });
  assert.deepEqual(lacks(s(0), s(0), D), []); assert.deepEqual(lacks(s(1), s(0), D), ['Schedule B as the one in use']); assert.equal(lacks(s(0, 4), s(0), D).length, 1);
});
test('a link opens with the marks that stood around it', async () => {
  const { encodeShare, decodeShare } = await import('../../site/js/lib/share.js');
  for (let i = 0; i < 40; i++) { const o = { kind: 'schedule', term: X, crns: [String(10001 + i), '10002'], name: 'x'.repeat(i) }, l = await encodeShare(o), want = await decodeShare(l); assert.ok(want); for (const end of ['_', '-', '__', '_.', '-)']) assert.deepEqual(await decodeShare(l + end), want, end); }
});
test('a "No" is named when a copy that still asks would take its place', async () => {
  const { lacks } = await import('../../site/js/lib/lacks.js'), { indexCore } = await import('../../site/js/lib/data.js'), { blank, migrate } = await import('../../site/js/lib/store.js'), D = list({ index: indexCore }, Y);
  const s = (plan) => migrate({ ...blank(), sched: { [X]: { done: 1, active: 0, list: ['A', 'B', 'C'].map((name) => ({ name, picks: [] })) } }, plan: { [X]: plan } }), a = { g: 'a', crn: '10001' }, b = { g: 'b', crn: '10002', ask: 1 };
  assert.deepEqual(lacks(s([a]), s([a, b]), D), ['your answer that you did not take Course b']); assert.deepEqual(lacks(s([a, { ...b, ask: undefined }]), s([a, b]), D), ['your answer that you took Course b']);
});
test('a term away for another degree that was ticked by mistake is settled again when that is corrected', () => {
  const dates = (away) => A.T.saveDates({ D: A.D, store: { ...A.S } }, { start: '202603', grad: '202901', joint: away.length > 0, transfer: false, away });
  begin('2027-07-10', Y); A.S.togglePick(Y, '20002'); A.S.update('bids', (s) => { s.bids[Y] = { status: { 20002: 'in' } }; }); type(A, Y, { g: 'd' }); dates([Y]); A.S.update('plan', (s) => { s.plan[Y] = [...(s.plan[Y] ?? []), { g: null, custom: A.P.JOINT, u: 3 }]; });
  day('2028-01-10'); A.show(list(A, Z)); dates([]); assert.deepEqual([...plans(Y)[0].split(',')].sort(), ['c', 'd?']);
});
test('a class that the list has lost stays in My plan when something else there is removed', () => {
  begin('2027-01-10', X); A.S.togglePick(X, '10001'); A.S.togglePick(X, '10002'); type(A, X, { g: null, custom: 'Journal', u: 1 }); A.show(list(A, X, (l) => l.filter((o) => o.crn !== '10001'))); A.S.update('next semester', (s) => A.N.settle(s, A.D));
  const names = () => A.N.entriesOf(A.S.get(), X, A.D).map((e) => e.g ?? e.custom).sort().join(); assert.equal(names(), 'Journal,a,b'); A.S.update('plan', (s) => A.N.edit(s, X, A.D, (l) => { l.splice(l.findIndex((e) => e.custom), 1); })); assert.equal(names(), 'a,b');
});
test('another section in a finished semester is a difference between two copies, a number that only one of them has is none', async () => {
  const { lacks } = await import('../../site/js/lib/lacks.js'), { indexCore } = await import('../../site/js/lib/data.js'), { blank, migrate } = await import('../../site/js/lib/store.js'), D = list({ index: indexCore }, Y);
  const s = (crn) => migrate({ ...blank(), sched: { [X]: { done: 1, active: 0, list: [] } }, plan: { [X]: [{ g: 'a', ...(crn && { crn }) }] } }); assert.deepEqual(lacks(s('10001'), s('10009'), D), ['your section of Course a']); for (const [a, b] of [['10001', '10001'], ['10001'], [undefined, '10001']]) assert.deepEqual(lacks(s(a), s(b), D), []);
});
test('what is saved in a term away stays when something is put there', () => {
  begin('2027-01-10', X); A.S.update('plan', (s) => { s.profile.away = [Z]; s.plan[Z] = [{ g: 'a' }, { g: 'b' }]; }); A.S.update('plan', (s) => A.N.edit(s, Z, A.D, (l) => { l.push({ g: 'b' }, { g: 'c' }); })); assert.deepEqual(A.S.get().plan[Z].map((e) => e.g).sort(), ['a', 'b', 'c']);
});
