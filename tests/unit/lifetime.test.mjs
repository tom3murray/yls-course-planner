// Ten years with the site. First the smallest stories that once lost something, then whole lives with fixed seeds (lifetime/life.mjs): after every step, what the step was not about must be as it was.
// More lives: LIVES=1-200 node --test tests/unit/lifetime.test.mjs. Another copy of the site: SITE=/its/folder.
import test from 'node:test'; import assert from 'node:assert/strict'; import { readFile } from 'node:fs/promises'; import { fileURLToPath } from 'node:url';
import { newBrowser, openTab, useBrowser } from './lifetime/tabs.mjs'; import { lifeOf, live, OFTEN, worldOf } from './lifetime/life.mjs';
const root = process.env.SITE ?? fileURLToPath(new URL('../../site', import.meta.url)), core = JSON.parse(await readFile(new URL('../fixtures/core.json', import.meta.url), 'utf8')), tab = await openTab(root), { S, P, N, V, H, T } = tab;
const A = '202701', B = '202703', F = '202803', O = (t, crn, g, x = {}) => ({ t, crn, g, title: g, prof: ['A B'], u: 3, req: [], m: [], ...x }), G = (...ids) => ids.map((id) => (typeof id === 'string' ? { id, title: id } : { title: id.id, ...id }));
const list = (next, off, groups) => tab.index({ next, terms: [...new Set([...off.map((o) => o.t), next])].filter((t) => t <= next).sort().map((code) => ({ code, label: code })), offerings: off.filter((o) => o.t <= next).map((o) => ({ ...o })), groups: groups.map((g) => ({ ...g })), profs: [] });
const begin = (D) => { useBrowser(newBrowser()); tab.reload(); S.replaceAll(S.blank()); S.useCatalog(D); S.update('dates', (s) => { s.profile = { start: '202603', grad: '202901', joint: false }; }); }, edit = (t, fn) => S.update('plan', (s) => N.edit(s, t, S.catalog(), fn)), names = (t, p = S.get().plan) => (p[t] ?? []).map((e) => e.g ?? e.custom).sort();

test('two courses become one: the notes on both are kept', () => {
  begin(list(A, [O(A, '20001', 'x'), O(A, '20002', 'y')], G('x', 'y'))); S.setNote('x', 'older words'); S.setNote('y', 'newer words'); S.useCatalog(list(B, [O(A, '20002', 'y'), O(B, '30001', 'y')], G({ id: 'y', aliases: ['x'] }))); assert.match(S.get().notes.y, /newer words/); assert.match(S.get().notes.y, /older words/);
});
test('a class that was renamed and has left the list stands once in the record, with its units and paper', () => {
  begin(list(A, [O(A, '20001', 'x', { u2: 4 })], G('x'))); S.togglePick(A, '20001'); edit(A, (l) => { Object.assign(l[0], { u: 4, tag: 'sp' }); }); S.useCatalog(list(B, [O(B, '30001', 'x2')], G({ id: 'x2', aliases: ['x'] }))); assert.deepEqual(S.get().plan[A].map((e) => [e.g, e.u, e.tag]), [['x2', 4, 'sp']]);
});
test('a class listed again under another number, and added again, was taken once', () => {
  begin(list(A, [O(A, '20001', 'x')], G('x', 'y'))); S.togglePick(A, '20001'); const off = [O(A, '29001', 'x'), O(B, '30001', 'y')]; S.useCatalog(list(A, off, G('x', 'y'))); S.togglePick(A, '29001'); S.useCatalog(list(B, off, G('x', 'y'))); assert.deepEqual(names(A), ['x']);
});
test('two classes of one term stay two when their courses become one', () => {
  const off = [O(A, '20001', 'x'), O(A, '20002', 'y')]; begin(list(A, off, G('x', 'y'))); S.togglePick(A, '20001'); S.togglePick(A, '20002'); S.useCatalog(list(B, [...off, O(B, '30001', 'y')], G('x', 'y'))); S.useCatalog(list(B, [O(A, '20001', 'y'), O(A, '20002', 'y'), O(B, '30001', 'y')], G({ id: 'y', aliases: ['x'] }))); assert.deepEqual(S.get().plan[A].map((e) => e.crn).sort(), ['20001', '20002']);
});
test('on another device too, a class taken off the schedule goes back to the later term it came from', async () => {
  for (const how of [async (s) => (await H.decodeShare(await H.encodeShare({ kind: 'backup', state: s }))).state, async (s) => H.readBackup(H.makeBackup(s)).state]) {
    begin(list(A, [O(A, '20001', 'x')], G('x'))); S.update('plan', (s) => { s.plan[F] = [{ g: 'x', prof: 'A B', tag: 'sp' }]; }); S.togglePick(A, '20001'); const state = await how(S.get()); useBrowser(newBrowser()); tab.reload(); S.replaceAll(S.migrate(state)); S.togglePick(A, '20001'); assert.deepEqual(S.get().plan[F], [{ g: 'x', prof: 'A B', tag: 'sp' }]); }
});
test('every version of the plan has the same units and paper for a class of a finished term, and keeps its own work', () => {
  begin(list(A, [O(A, '20001', 'x', { u2: 4 })], G('x', 'y'))); S.togglePick(A, '20001'); edit(A, (l) => { l[0].u = 3; l.push({ g: null, custom: 'Journal', u: 1 }); }); V.addPlan('Tax'); edit(A, (l) => { Object.assign(l[0], { u: 4, tag: 'sp' }); l.push({ g: null, custom: 'Research', kind: 'research', u: 2 }); });
  S.useCatalog(list(B, [O(A, '20001', 'x', { u2: 4 }), O(B, '30001', 'y')], G('x', 'y'))); for (const p of S.plansOf().list) assert.deepEqual(p.plan[A].filter((e) => e.g).map((e) => [e.g, e.u, e.tag]), [['x', 4, 'sp']], p.name); assert.deepEqual(names(A), ['Journal', 'Research', 'x']);
});
test('a change to a finished term in one version keeps the work that only another version has', () => {
  const off = [O(A, '20001', 'x', { u2: 4 }), O(B, '30001', 'y')]; begin(list(A, off, G('x', 'y'))); S.togglePick(A, '20001'); edit(A, (l) => { l.push({ g: null, custom: 'Journal', u: 1 }); }); V.addPlan('Tax'); edit(A, (l) => { l.push({ g: null, custom: 'Research', kind: 'research', u: 2 }); }); S.useCatalog(list(B, off, G('x', 'y')));
  V.setActivePlan(0); S.update('plan', (s) => N.answer(s, A, S.catalog(), P.askedIn(s, A, S.catalog()), true)); edit(A, (l) => { l[0].u = 4; }); edit(A, (l) => { l.splice(l.findIndex((e) => e.custom === 'Journal'), 1); }); V.setActivePlan(1); assert.deepEqual([names(A), S.get().plan[A][0].u], [['Research', 'x'], 4]);
});
test('own work of one version stays in that version, whichever is open when the term ends and whatever is opened or changed later', () => {
  for (const open of [0, 1]) for (const taken of [true, false]) {
    begin(list(A, [O(A, '20001', 'x', { u2: 4 })], G('x', 'y'))); S.togglePick(A, '20001'); V.addPlan('Tax'); edit(A, (l) => { l.push({ g: null, custom: 'Research', kind: 'research', u: 2 }); }); if (!taken) S.togglePick(A, '20001'); V.setActivePlan(open); S.useCatalog(list(B, [O(A, '20001', 'x', { u2: 4 }), O(B, '30001', 'y')], G('x', 'y')));
    for (const i of [0, 1, 0, 1]) V.setActivePlan(i); edit(A, (l) => { if (l[0]) l[0].u = 4; }); V.setActivePlan(0); assert.deepEqual(S.plansOf().list.map((p) => (p.plan[A] ?? []).map((e) => e.g ?? e.custom).sort()), taken ? [['x'], ['Research', 'x']] : [[], ['Research']]); }
});

// ---- clinics, on the real list
const D = tab.index(structuredClone(core)), now = D.next, act = (fn) => S.update('plan', P.together(D, fn, N.edit)), one = (g, t = now) => P.sections(g, t, D).length === 1, clinics = D.groups.filter((g) => P.halfOf(g.id, D) && !/fieldwork/i.test(g.title) && one(g.id) && one(P.halfOf(g.id, D).id)), crn = (g) => P.sections(g, now, D)[0].crn, next = (t, n = 1) => P.addTerms(t, n);
const away = (g) => act((s) => { P.leaveRoom(s, g, D); N.edit(s, now, D, (l) => { l.splice(l.findIndex((e) => e.g === g), 1); }); }), both = (c) => S.update('schedule', (s) => { (s.sched[now] ??= S.schedOf(now, s)).list[0].picks.push(crn(c.id), crn(P.halfOf(c.id, D).id)); });
test('a yearlong clinic taken out of next semester leaves nothing of itself behind', () => {
  const c = clinics.find((g) => g.yl && !g.yl.from); begin(D); act((s) => N.edit(s, next(now), D, (l) => { l.push({ g: c.id }); })); both(c); away(c.id); assert.deepEqual(Object.entries(S.get().plan).filter(([t]) => t >= now).flatMap(([t]) => names(t)), []);
});
test('a clinic planned twice: taking the first away does not double the other half', () => {
  const c = clinics.find((g) => !g.yl), h = P.halfOf(c.id, D).id, t = next(now, 3); begin(D); both(c); act((s) => N.edit(s, t, D, (l) => { l.push({ g: c.id }, { g: h }); })); away(c.id); assert.deepEqual(names(t), [c.id, h].sort());
});
test('trying a yearlong clinic on the schedule leaves another version of the plan alone', () => {
  const c = D.groups.find((g) => g.yl && !g.yl.from && !P.halfOf(g.id, D) && one(g.id)); begin(D); V.addPlan('Later'); act((s) => N.edit(s, next(now), D, (l) => { l.push({ g: c.id, prof: 'A Hope' }); })); const was = structuredClone(S.get().plan); V.setActivePlan(0); S.togglePick(now, crn(c.id)); S.togglePick(now, crn(c.id)); V.setActivePlan(1); assert.deepEqual([next(now), next(now, 2)].map((t) => S.get().plan[t]), [next(now), next(now, 2)].map((t) => was[t]));
});

// ---- whole lives
const [from, to] = (process.env.LIVES ?? '').split('-').map(Number), often = { ...OFTEN, stale: 4 }, other = await openTab(root); // the other tab was opened a term ago
const tell = (l) => [...new Set(l.map((f) => `${f.rule}, step ${f.i} (${f.k}, ${f.term}): ${f.what}`))].slice(0, 12).join('\n');
for (const seed of from ? Array.from({ length: to - from + 1 }, (_, i) => from + i) : [502, 505, 509, 342]) test(`life ${seed}: ten years, and nothing is lost, doubled or moved by itself`, async () => {
  const opt = seed === 342 ? { rename: 0.15, join: 0.06 } : undefined, { faults, size } = await live({ tab, stale: other, world: worldOf(core, seed, 20, tab, opt), steps: lifeOf(seed, { often, per: 14 }) }); assert.equal(faults.length, 0, tell(faults)); assert.ok(size < 2e5, `${size} characters saved`);
});
