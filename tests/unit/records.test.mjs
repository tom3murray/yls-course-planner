// What a finished term keeps when courses are renamed, a seat never comes, or a plan from elsewhere is odd.
import test from 'node:test'; import assert from 'node:assert/strict'; import { readFile } from 'node:fs/promises';
import { browserNow, newBrowser, openTab, useBrowser } from './lifetime/tabs.mjs';
const tab = await openTab(new URL('../../site', import.meta.url).pathname), { S, C, H } = tab;
const A = '202701', B = '202703', F = '202801', O = (t, crn, g, x = {}) => ({ t, crn, g, title: g, prof: ['A B'], u: 3, req: [], m: [], ...x }), G = (...l) => l.map((g) => (typeof g === 'string' ? { id: g, title: g } : { title: g.id, ...g }));
const list = (next, off, groups) => tab.index({ next, terms: [...new Set([...off.map((o) => o.t), next])].filter((t) => t <= next).sort().map((code) => ({ code, label: code })), offerings: off.filter((o) => o.t <= next).map((o) => ({ ...o })), groups: groups.map((g) => ({ ...g })), profs: [] });
const begin = (D) => { useBrowser(newBrowser()); tab.reload(); S.replaceAll(S.blank()); S.useCatalog(D); S.update('dates', (s) => { s.profile = { start: '202603', grad: '202901', joint: false }; }); };
const ids = (t) => (S.get().plan[t] ?? []).map((e) => e.g), off = [O(A, '20001', 'x'), O(A, '20002', 'y'), O(B, '30001', 'z')], all = G('x', 'y', 'z');

test('two entries of one course without a class number both stay when the term ends', () => {
  begin(list(A, off, G('x', 'dr'))); S.update('p', (s) => { s.plan[A] = [{ g: 'dr', u: 1, prof: 'One' }, { g: 'dr', u: 3, prof: 'Two' }]; }); const was = ids(A).length; assert.equal(was, 2);
  S.useCatalog(list(B, off, G('x', 'dr', 'z'))); assert.deepEqual((S.get().plan[A] ?? []).map((e) => e.prof), ['One', 'Two']);
});
test('two classes stay two when their courses become one, here and in a copy from before', () => {
  begin(list(A, off, all)); S.togglePick(A, '20001'); S.togglePick(A, '20002'); S.useCatalog(list(B, off, all)); const copy = H.readBackup(H.makeBackup(S.get())).state;
  const D = list(B, [O(A, '20001', 'y'), O(A, '20002', 'y'), O(B, '30001', 'z')], G({ id: 'y', aliases: ['x'] }, 'z')); S.useCatalog(D);
  const both = [['y', '20001'], ['y', '20002']], now = () => S.get().plan[A].map((e) => [e.g, e.crn]).sort(); assert.deepEqual(now(), both);
  begin(D); S.replaceAll(C.today(S.migrate(copy), D)); S.useCatalog(D); assert.deepEqual(now(), both);
});
test('a class whose seat never came goes back to the later term it was planned for', () => {
  begin(list(A, off, all)); S.update('p', (s) => { s.plan[F] = [{ g: 'x', prof: 'A B', tag: 'sp' }]; }); S.togglePick(A, '20001'); S.update('b', (s) => { s.bids[A] = { status: { 20001: 'wait' } }; });
  S.useCatalog(list(B, off, all)); assert.deepEqual(ids(A), []); assert.deepEqual(S.get().plan[F], [{ g: 'x', prof: 'A B', tag: 'sp' }]);
});
test('an older list renames nothing in a term that a newer one has finished', () => {
  begin(list(A, off, all)); S.togglePick(A, '20001'); S.setNote('x', 'mine'); S.useCatalog(list(B, off, all)); const was = JSON.stringify(S.get().plan[A]);
  S.useCatalog(list(A, off.map((o) => (o.g === 'x' ? { ...o, g: 'x2' } : o)), G({ id: 'x2', aliases: ['x'] }, 'y'))); assert.equal(JSON.stringify(S.get().plan[A]), was); assert.equal(S.get().notes.x2, 'mine', 'what is no record follows');
});
test('a link with hundreds of plans is refused, sixty are fine', async () => {
  const link = (n) => H.encodeShare({ kind: 'backup', state: { v: 1, plans: { active: 0, list: Array.from({ length: n }, (_, i) => ({ id: 'p' + i, name: 'P' + i, plan: {} })) } } });
  assert.ok((await H.decodeShare(await link(60)))?.state); assert.ok(!(await H.decodeShare(await link(61)))?.state);
});
