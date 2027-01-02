// Ten ways a saved plan could still be lost or misread, found in the review of January 2, 2027. Each tab has its own copy of the site's code, and all share one storage.
import test from 'node:test'; import assert from 'node:assert/strict';
import { clock, newBrowser, openTab, saved, useBrowser } from './lifetime/tabs.mjs';
const told = []; globalThis.dispatchEvent = (e) => { told.push(e.type); return true; };
const tick = () => new Promise((ok) => setTimeout(ok, 5)), root = new URL('../../site', import.meta.url).pathname, KEY = 'yls-planner.v1', FIRST = '202701', X = '202703', Y = '202801', on = (day) => { clock.now = Date.parse(day + 'T17:00:00Z'); };
const O = (t, crn, g, x = {}) => ({ t, crn, g, title: g, prof: ['A B'], u: 3, req: [], m: [], ...x }), off = [O(X, '10001', 'a'), O(X, '10002', 'b', { u: 2, u2: 3 }), O(X, '10003', 'c'), O(X, '10004', 'd')], first = [O(FIRST, '30001', 'a'), O(FIRST, '30002', 'b')], late = O(Y, '20001', 'z');
const site = (tab, next, l) => tab.index({ next, terms: [...new Set([...l.map((o) => o.t), next])].sort().map((code) => ({ code, label: code })), offerings: l, profs: [], groups: [...new Set(l.map((o) => o.g))].map((id) => ({ id, title: id, offered: l.filter((o) => o.g === id).map((o) => `${o.t}-${o.crn}`) })) });
const tab = async (next = X, l = off) => { const t = await openTab(root); t.show(site(t, next, l)); return t; }, me = (t, plan = {}) => t.S.update('dates', (s) => { s.profile = { ...s.profile, start: '202603', grad: '202901', joint: false }; Object.assign(s.plan, plan); });
const begin = async (day = '2027-06-20') => { on(day); const b = newBrowser(); useBrowser(b); const A = await tab(); me(A, { [Y]: [{ g: 'c' }] }); return [A, b]; }, look = (t) => t.S.update('look', () => {});
const names = (l) => l.map((e) => e.g ?? e.custom).sort(), end = (t, old = X) => { on(old === X ? '2028-01-02' : '2027-06-26'); t.show(old === X ? site(t, Y, [...off, late]) : site(t, X, [...first, ...off])); const s = t.S.get(); return [names(t.P.effectiveTerm(s, old, t.D).entries), names(t.P.askedIn(s, old, t.D))]; };

test('emptied storage is seen also when a new tab has written first', async () => {
  const [A, b] = await begin(); A.S.togglePick(X, '10001'); await tick(); told.length = 0; b.clear(); const C = await tab(); C.S.update('term seen', (s) => { s.prefs.term = X; }); assert.ok(saved()); look(A); await tick(); assert.ok(told.includes('store-gone')); assert.deepEqual(A.S.picksOf(X), []);
  C.S.setNote('n', 'new'); await A.bringBack(); assert.deepEqual(A.S.picksOf(X), ['10001']); assert.deepEqual(A.S.get().plan[Y], [{ g: 'c' }]); assert.equal(A.S.get().notes.n, 'new'); look(C); assert.deepEqual(C.S.picksOf(X), ['10001'], 'the new tab has it too'); await tick(); told.length = 0; look(A); look(C); await tick(); assert.ok(!told.includes('store-gone'));
});
test('emptied twice: nothing of what the tab had is dropped', async () => {
  const [A, b] = await begin(); A.S.togglePick(X, '10001'); b.clear(); look(A); A.S.setNote('a', 'n'); b.clear(); look(A); await A.bringBack(); assert.deepEqual(A.S.picksOf(X), ['10001']); assert.equal(A.S.get().notes.a, 'n'); assert.deepEqual(A.S.get().plan[Y], [{ g: 'c' }]);
});
test('a plan brought back was last changed then, not now', async () => {
  const [A, b] = await begin('2027-08-01'); A.S.togglePick(X, '10001'); const at = A.S.changedAt(); on('2027-09-20'); b.clear(); look(A); await A.bringBack(); assert.equal(A.S.changedAt(), at);
});
test('a tab of the code before this one makes no false alarm, with no stamp there', async () => {
  const [A, b] = await begin(); A.S.togglePick(X, '10001'); const text = saved(); b.delete(KEY + '.id'); const s = JSON.parse(text); s.notes.q = 'x'; b.set(KEY, JSON.stringify(s)); await tick(); told.length = 0; look(A); A.S.setNote('a', 'n'); await tick();
  assert.equal(A.S.get().notes.q, 'x'); assert.deepEqual(A.S.picksOf(X), ['10001']); assert.equal(JSON.parse(saved()).notes.a, 'n');
});
test('a what-if left open neither counts nor hides the other schedule', async () => {
  const [A] = await begin(); A.S.togglePick(X, '10001'); A.S.togglePick(X, '10002'); on('2027-09-01'); A.S.togglePick(X, '10004', 1); A.S.setActive(X, 1); assert.deepEqual(end(A), [[], ['a', 'b', 'd']]);
});
test('a class marked In and then taken off the open schedule is asked about while another still has it', async () => {
  const [A] = await begin(); for (const [c, i] of [['10001', 0], ['10002', 0], ['10001', 1]]) A.S.togglePick(X, c, i); A.S.update('bids', (s) => { s.bids[X] = { status: { 10001: 'in', 10002: 'in' } }; }); on('2027-09-08'); A.S.setActive(X, 0); A.S.togglePick(X, '10001'); assert.deepEqual(end(A), [['b'], ['a']]);
});
test('a copy of the schedule does not bring back a class marked In that was taken off the open one', async () => {
  const two = async () => { const [A] = await begin(); for (const i of [0, 1]) for (const c of ['10001', '10002']) A.S.togglePick(X, c, i); A.S.update('bids', (s) => { s.bids[X] = { status: { 10001: 'in', 10002: 'in' } }; }); A.S.setActive(X, 0); return A; }, off = (A) => A.S.get().sched[X].off;
  for (const go of [(A) => A.S.togglePick(X, '10001'), (A) => A.S.update('plan', (s) => A.N.edit(s, X, A.D, (l) => { l.splice(l.findIndex((e) => e.g === 'a'), 1); }))]) { const A = await two(); go(A); A.reload(); assert.deepEqual(end(A), [['b'], ['a']]); assert.equal(off(A), undefined, 'the note has done its work'); }
  for (const back of [(A, u) => u(), (A) => A.S.togglePick(X, '10001'), (A) => A.S.setActive(X, 1)]) { const A = await two(), u = A.S.togglePick(X, '10001'); assert.deepEqual(off(A), ['10001']); back(A, u); assert.equal(off(A), undefined); assert.deepEqual(end(A), [['a', 'b'], []]); }
  const A = await two(); A.S.setActive(X, 1); A.S.togglePick(X, '10004'); assert.equal(off(A), undefined, 'another schedule on screen says nothing'); assert.deepEqual(end(A), [['a', 'b'], ['d']]);
});
test('units chosen for one class confirm nothing about a course that was only planned', async () => {
  const [A] = await begin(); A.S.update('plan', (s) => { s.plan[X] = [{ g: 'c' }]; }); A.S.togglePick(X, '10002'); on('2027-09-01'); A.S.update('plan', (s) => A.N.edit(s, X, A.D, (l) => { l.find((e) => e.g === 'b').u = 3; })); assert.ok(end(A)[1].includes('c'));
});
test('Spring 2027 follows the same rule: marked In counts, the rest is asked about once', async () => {
  on('2027-01-01'); useBrowser(newBrowser()); const A = await tab(FIRST, first); me(A); A.S.togglePick(FIRST, '30001'); A.S.togglePick(FIRST, '30002'); A.S.update('bids', (s) => { s.bids[FIRST] = { status: { 30001: 'in' } }; }); assert.deepEqual(end(A, FIRST), [['a'], ['b']]);
});
test('a class with a question about it is not called taken, and a headline does not say all is entered', async () => {
  const [A] = await begin(); A.S.togglePick(X, '10001'); end(A); const s = A.S.get(), a = A.Q.audit(s, A.D); assert.ok(a.blank.includes(X)); assert.notEqual(a.headline.tone, 'ok');
});
test('what was deleted on purpose is not offered again by a tab that slept, also once somebody else has begun', async () => {
  const [A, b] = await begin(); A.S.togglePick(X, '10001'); b.clear(); b.set(KEY + '.id', '-'); const C = await tab(); C.S.setNote('n', 'theirs'); assert.match(b.get(KEY + '.id'), /^- \w+$/); await tick(); told.length = 0; look(A); await tick(); assert.ok(!told.includes('store-gone')); assert.deepEqual(A.S.picksOf(X), []); assert.equal(A.S.get().notes.n, 'theirs');
  b.clear(); look(C); await tick(); assert.ok(told.includes('store-gone'), 'their own plan is still offered when it is lost'); await C.bringBack(); assert.equal(JSON.parse(saved()).notes.n, 'theirs');
});
test('who has not answered is asked to confirm, not to add, and reads that the term is not confirmed', async () => {
  const { openNeeds } = await import('../../site/js/lib/needs.js'), [A] = await begin(); A.S.togglePick(X, '10001'); A.S.update('plan', (s) => { s.plan[FIRST] = [{ g: 'd', u: 12 }]; }); end(A); const a = A.Q.audit(A.S.get(), A.D); assert.equal(a.open, true); assert.match(a.headline.text, /Fall 2027 is not confirmed|with Fall 2027 not confirmed|^Confirm /); assert.equal(typeof openNeeds, 'function');
});
test('a copy stays up to date when only the site has changed something: a planned course goes on the schedule', async () => {
  const [A] = await begin(); A.S.update('plan', (s) => { s.plan[Y] = [{ g: 'z', tag: 'sp' }]; }); A.C.markCopy('link'); end(A); assert.equal(A.C.lastCopy('link').same, true); A.C.tidily((s) => A.N.settle(s, A.D)); assert.deepEqual(A.S.picksOf(Y), ['20001']); assert.equal(A.C.lastCopy('link').same, true); A.S.togglePick(Y, '20001'); assert.equal(A.C.lastCopy('link').same, false, 'a change of the student’s own still counts');
  const [B] = await begin(); B.C.markCopy('link'); B.S.setNote('a', 'x'); end(B); B.S.update('plan', (s) => { s.plan[Y] = [{ g: 'z' }]; }); B.C.tidily((s) => B.N.settle(s, B.D)); assert.equal(B.C.lastCopy('link').same, false, 'one that was out of date stays so');
});
