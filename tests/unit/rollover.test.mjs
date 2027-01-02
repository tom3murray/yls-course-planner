// When next semester ends, what the student "took" is the final active schedule, whatever path led there.
import test from 'node:test'; import assert from 'node:assert/strict';
let raw = null; Object.defineProperty(globalThis, 'localStorage', { configurable: true, value: { getItem: () => raw, setItem: (k, v) => { raw = v; } } });
globalThis.dispatchEvent ??= () => true;
const { indexCore } = await import('../../site/js/lib/data.js'); const S = await import('../../site/js/lib/store.js'); const V = await import('../../site/js/lib/plans.js'); const N = await import('../../site/js/lib/nextterm.js'); const P = await import('../../site/js/lib/planops.js');
const { makeBackup, readBackup, encodeShare, decodeShare } = await import('../../site/js/lib/share.js'); const { coursesIn } = await import('../../site/js/lib/relations.js'); const { matcher } = await import('../../site/js/lib/changes.js');
const X = '202701', Y = '202703', T = (code) => ({ code, label: code });
const O = (t, crn, g, x = {}) => ({ t, crn, g, title: g, prof: ['A B'], u: 3, req: [], m: [], ...x });
const catalog = (next, drop = []) => { const off = [O('202603', '10001', 'old'), O(X, '21997', 'var', { u: 2, u2: 4 }), O(X, '22034', 'b'), O(X, '22000', 'c'), O(X, '22038', 'd'), O(X, '22100', 'two'), O(X, '22101', 'two'), O(Y, '30001', 'later')].filter((o) => o.t <= next && !drop.includes(o.crn));
  const ids = ['old', 'var', 'b', 'c', 'd', 'two', 'later']; return indexCore({ next, terms: ['202603', X, Y].filter((t) => t <= next).map(T), offerings: off, profs: [], groups: ids.map((id) => ({ id, title: id, offered: off.filter((o) => o.g === id).map((o) => `${o.t}-${o.crn}`) })) }); };
const D = catalog(X), taken = (s = S.get(), E = catalog(Y)) => P.effectiveTerm(s, X, E).entries.map((e) => e.g ?? e.custom).sort();
const begin = (picks = [], D0 = D) => { S.replaceAll(S.blank()); S.useCatalog(D0); S.update('x', (s) => { s.profile = { start: '202603', grad: '202901', joint: false }; }); for (const c of picks) S.togglePick(X, c); };
const plan = (fn) => S.update('plan', (s) => N.edit(s, X, S.catalog(), fn));
/** The student marked In what is on the schedule they enrolled in: the open one, or the only one with classes. */
const seats = () => S.update('bids', (s) => { const x = s.sched[X], full = x?.list.filter((l) => l.picks.length) ?? [], l = x?.list[x.active].picks.length ? x.list[x.active] : full.length === 1 ? full[0] : null; if (!l || x.done) return; const m = ((s.bids[X] ??= {}).status ??= {}); for (const c of l.picks) m[c] ??= 'in'; });
const roll = (E = catalog(Y)) => { seats(); S.useCatalog(E); const s = S.get(); assert.deepEqual(P.effectiveTerm(s, X, E).entries, (s.plan[X] ?? []).filter((e) => !e.ask), 'what is stored is what is shown'); return taken(s, E); };
const asked = (s = S.get(), E = S.catalog()) => P.askedIn(s, X, E).map((e) => e.g ?? e.custom).sort(), reply = (list, yes) => S.update('plan', (s) => N.answer(s, X, S.catalog(), list, yes));

test('the reported case: plan edited first, schedule changed later', () => {
  begin(['21997', '22034']); plan((l) => { l.find((e) => e.crn === '21997').u = 4; }); S.togglePick(X, '22034'); S.togglePick(X, '22000'); S.togglePick(X, '22038');
  assert.deepEqual(asked(S.get(), catalog(Y)), ['c', 'd', 'var'], 'before anything is stored'); assert.deepEqual(roll(), ['c', 'd', 'var']); assert.equal(S.get().plan[X].find((e) => e.g === 'var').u, 4, 'the units stay');
});
test('an own item in the plan does not hide the classes on the schedule', () => { begin(); plan((l) => l.push({ g: null, custom: 'Journal', u: 1 })); S.togglePick(X, '22034'); assert.deepEqual(roll(), ['b']); assert.deepEqual(asked(), ['Journal'], 'an own item was only planned, so it is asked'); });
test('switching the active schedule: the last active one counts, and details survive the switch', () => {
  begin(['21997', '22034']); plan((l) => { l[0].u = 4; l[0].tag = 'sp'; }); S.togglePick(X, '22000', 1); S.setActive(X, 1);
  S.update('x', (s) => N.settle(s, D)); plan((l) => { l[0].tag = 'exp'; }); // My plan was opened while B was active
  assert.deepEqual(N.readNext(S.get(), D).map((e) => e.g), ['c']); S.setActive(X, 0); S.update('x', (s) => N.settle(s, D));
  assert.deepEqual(roll(), ['b', 'var']); const v = S.get().plan[X].find((e) => e.g === 'var'); assert.deepEqual([v.u, v.tag], [4, 'sp']); assert.deepEqual(S.picksOf(X, 1), ['22000'], 'the other schedule is not thrown away');
});
test('a course never given a section, and an own item, are asked and not taken', () => {
  begin(['21997']); plan((l) => { l[0].u = 4; l.push({ custom: 'Journal', u: 1 }, { g: 'two' }); }); assert.deepEqual(roll(), ['var']); assert.deepEqual(asked(), ['Journal', 'two']);
  begin(['21997']); plan((l) => { l[0].u = 4; l.push({ custom: 'Journal', u: 1 }); }); S.togglePick(X, '21997'); assert.deepEqual(roll(), []); assert.deepEqual(asked(), ['Journal']);
});
test('a plan without any schedule never becomes taken by itself: it is asked, and stays until it is answered', () => {
  begin(); S.update('x', (s) => { s.plan[X] = [{ g: 'two' }, { g: 'old' }]; }); assert.deepEqual(roll(), []); assert.deepEqual(asked(), ['old', 'two']); assert.deepEqual(coursesIn(S.get(), S.catalog()), []);
  S.replaceAll(readBackup(makeBackup(S.get())).state); S.useCatalog(catalog(Y)); assert.deepEqual([taken(), asked()], [[], ['old', 'two']], 'also after a backup');
  plan((l) => l.push({ g: 'd', crn: '22038' })); assert.deepEqual([taken(), asked()], [['d'], ['old', 'two']], 'adding a class does not answer for the others');
  reply([{ g: 'two' }], true); assert.deepEqual([taken(), asked()], [['d', 'two'], ['old']]); reply([{ g: 'old' }], false); assert.deepEqual([taken(), asked()], [['d', 'two'], []]); S.useCatalog(catalog(Y)); assert.deepEqual([taken(), asked()], [['d', 'two'], []]);
});
test('marks decide: In is the record whichever schedule was open, and the others are asked', () => {
  begin(['21997', '22034']); S.togglePick(X, '22000', 1); S.update('x', (s) => { s.bids[X] = { status: { 21997: 'in', 22034: 'in' } }; s.sched[X].active = 1; }); assert.deepEqual(roll(), ['b', 'var']); assert.deepEqual(asked(), ['c'], 'the schedule on screen has one more, so that is asked'); assert.equal(S.get().sched[X].active, 0, 'its week is the one of the classes marked In');
});
test('the open schedule is empty and another is not: that one counts, and among several the student is asked', () => {
  begin(); S.togglePick(X, '22034', 1); S.togglePick(X, '22000', 1); assert.equal(S.schedOf(X).active, 0); assert.deepEqual(roll(), ['b', 'c']); assert.equal(S.get().sched[X].active, 1);
  begin(); S.togglePick(X, '22034', 1); S.togglePick(X, '22000', 2); assert.deepEqual(roll(), []); assert.deepEqual(asked(), ['b', 'c']);
});
test('a class still on the waitlist is asked, not taken', () => { begin(['21997', '22034']); S.update('x', (s) => { s.bids[X] = { status: { 22034: 'wait' } }; }); assert.deepEqual(roll(), ['var']); assert.deepEqual(asked(), ['b']); reply([{ g: 'b' }], true); assert.deepEqual(taken(), ['b', 'var']); assert.deepEqual(S.picksOf(X).sort(), ['21997', '22034']); });
test('the assigned first term counts without a section, for anyone but a transfer student', () => {
  for (const [transfer, want] of [[false, ['b', 'two']], [true, []]]) { begin(); S.update('x', (s) => { s.profile.start = X; s.profile.transfer = transfer; s.plan[X] = [{ g: 'two' }, { g: 'b' }]; }); assert.deepEqual(roll(), want); assert.equal(asked().length, 2 - want.length); }
});
test('first term: only what the school assigned counts, and an elective that was put on the schedule is asked about', () => {
  const tag = (E) => { for (const o of E.offerings) if (['b', 'two'].includes(o.g)) o.req = ['first']; return E; };
  begin(['22000']); S.update('x', (s) => { s.profile.start = X; s.plan[X] = [{ g: 'two' }, { g: 'b' }]; }); S.useCatalog(tag(catalog(Y))); assert.deepEqual([taken(), asked()], [['b', 'two'], ['c']]);
});
test('what another plan held for the term is asked there, and one answer holds in both', () => {
  begin(['22034']); S.update('x', (s) => { s.plans.list.push({ id: 'Two', name: 'Two', plan: { [X]: [{ g: 'two' }] } }); s.plan[X] = [{ g: 'two' }]; }); roll(); const other = () => S.plansOf().list[1].plan[X].map((e) => [e.g, !!e.ask]);
  assert.deepEqual(other(), [['b', false], ['two', true]]); reply([{ g: 'two' }], false); assert.deepEqual(other(), [['b', false]]);
});
test('a class that left the catalog is remembered by its course and asked about, and does not turn into another section', () => {
  begin(['22034', '22100']); const gone = catalog(X, ['22034', '22100']); S.useCatalog(gone); plan((l) => { l.push({ custom: 'Journal', u: 1 }); });
  assert.deepEqual(S.picksOf(X).sort(), ['22034', '22100'], 'the other section was not chosen for them'); const E = catalog(Y, ['22034', '22100']); assert.deepEqual([roll(E), asked()], [[], ['Journal', 'b', 'two']], 'canceled, so nobody took it');
  begin(['22100', '22034']); plan((l) => { l.find((e) => e.g === 'two').tag = 'sp'; }); S.useCatalog(gone); S.update('x', (s) => N.settle(s, gone)); S.togglePick(X, '22100'); // "Remove it"
  assert.deepEqual(N.readNext(S.get(), gone).map((e) => e.g).filter((g) => g === 'two'), []); assert.deepEqual([roll(E), asked()], [[], ['b']]);
});
test('a whole term leaving the catalog keeps the record', () => { begin(['22034', '22000']); const all = catalog(Y), E = indexCore({ next: Y, terms: [T(Y)], offerings: all.offerings.filter((o) => o.t === Y).map((o) => ({ ...o })), profs: [], groups: all.groups.map(({ id, title }) => ({ id, title, offered: id === 'later' ? [`${Y}-30001`] : [] })) }); assert.deepEqual(roll(E), ['b', 'c']); });
test('after the term, the record is the student’s to edit and old picks do not return', () => {
  begin(['22034', '22000']); const E = catalog(Y); roll(E); plan((l) => { l.splice(l.findIndex((e) => e.g === 'b'), 1); }); assert.deepEqual(taken(S.get(), E), ['c']); S.useCatalog(E); assert.deepEqual(taken(S.get(), E), ['c']);
  plan((l) => { l.length = 0; }); S.useCatalog(E); assert.deepEqual(taken(S.get(), E), []); assert.deepEqual(coursesIn(S.get(), E), []);
  S.replaceAll(readBackup(makeBackup(S.get())).state); assert.deepEqual(taken(S.get(), E), [], 'also after a backup');
});
test('a record made for a finished term is not replaced by a stray schedule', () => {
  const old = '202603'; begin([], catalog(Y)); S.replaceAll({ ...S.blank(), profile: { start: '202503', grad: null, joint: false }, plan: { [old]: [{ g: 'b', crn: '10002' }] }, sched: { [old]: { active: 0, list: [{ name: 'A', picks: ['10001'] }] } } }); assert.deepEqual(P.effectiveTerm(S.get(), old, catalog(Y)).entries.map((e) => e.g), ['b'], 'a term from before the site was entered by hand');
  begin([], catalog(Y)); S.replaceAll({ ...S.blank(), profile: { start: '202603', grad: null, joint: false }, plan: { [X]: [{ g: 'b', crn: '22034' }] }, sched: { [X]: { active: 0, list: [{ name: 'A', picks: ['22000'] }] } } }); assert.deepEqual(taken(), []); assert.deepEqual(asked(), ['b', 'c'], 'Spring 2027 was planned here, so both are asked, and neither is lost');
});
test('a copied schedule replaces the old one in the record too', () => { begin(['21997', '22034']); plan((l) => { l[0].u = 4; }); S.update('schedule', (s) => { s.sched[X].list[0].picks = ['22000', '22038']; }); assert.deepEqual(roll(), ['c', 'd']); });
test('backup: removed classes stay removed, before and after the term ends', () => {
  begin(['21997', '22034']); plan((l) => { l[0].u = 4; l[1].tag = 'sp'; }); S.togglePick(X, '22034'); const file = makeBackup(S.get()), link = encodeShare({ kind: 'backup', state: S.get() });
  begin(); S.replaceAll(readBackup(file).state); S.update('x', (s) => N.settle(s, D)); assert.deepEqual(S.picksOf(X), ['21997']); assert.deepEqual(roll(), ['var']);
  return link.then(decodeShare).then((d) => { begin(); S.replaceAll(d.state); S.update('x', (s) => N.settle(s, D)); assert.deepEqual(S.picksOf(X), ['21997']); });
});
test('a backup made before a term ended and loaded after it gives the final schedule', () => { begin(['21997', '22034']); plan((l) => { l[0].u = 4; }); S.togglePick(X, '22034'); S.togglePick(X, '22038'); seats(); const file = makeBackup(S.get()); begin([], catalog(Y)); S.replaceAll(readBackup(file).state); assert.deepEqual(taken(), ['d', 'var']); assert.deepEqual(S.get().plan[X].map((e) => e.g).sort(), ['d', 'var']); });
const old = (state) => { const j = JSON.parse(makeBackup(state)); delete j.format; j.state = JSON.parse(JSON.stringify(j.state, (k, v) => (k === 'live' ? undefined : v))); return JSON.stringify(j); };
test('an old backup, which has no live marks, does not bring back removed classes or merge two plans', () => {
  begin(['21997', '22034']); plan((l) => { l[0].u = 4; }); S.togglePick(X, '22034'); const f = old(S.get()); begin(); S.replaceAll(readBackup(f).state); S.update('x', (s) => N.settle(s, D)); assert.deepEqual(S.picksOf(X), ['21997']);
  const two = { ...S.blank(), profile: { start: '202603', grad: '202901', joint: false }, plan: { 202603: [{ g: 'old', crn: '10001' }], [X]: [{ g: 'var', crn: '21997', u: 4 }] }, sched: { [X]: { active: 0, list: [{ name: 'A', picks: ['21997'] }] } } };
  two.bids = { [X]: { status: { 21997: 'in' } } }; two.plans = { active: 0, list: [{ name: 'One', plan: two.plan }, { name: 'Two', plan: { [X]: [{ g: 'c', crn: '22000', u: 3 }, { g: 'd' }, { custom: 'Journal', u: 1 }], [Y]: [{ g: 'later' }] } }] };
  begin(); S.replaceAll(readBackup(old(two)).state); V.setActivePlan(1); S.update('x', (s) => N.settle(s, D)); assert.deepEqual(S.picksOf(X), ['21997']); assert.deepEqual(N.readNext(S.get(), D).map((e) => e.g ?? e.custom), ['var', 'Journal']); assert.equal(S.get().plan[Y][0].g, 'later');
  V.setActivePlan(0); assert.deepEqual(S.get().plan['202603'], [{ g: 'old', crn: '10001' }]); assert.deepEqual(roll(), ['var']); assert.deepEqual(S.plansOf().list[1].plan[X].filter((e) => !e.ask).map((e) => e.g ?? e.custom), ['var'], 'a finished term is the same in every plan');
});
test('share links never carry the marks', async () => { const d = await decodeShare(await encodeShare({ kind: 'plan', plan: { [X]: [{ g: 'b', crn: '22034', live: 1 }] } })); assert.deepEqual(d.plan[X], [{ g: 'b', crn: '22034' }]); });
test('undo still takes back a pick, and leaves nothing behind', () => { begin(); const a = S.togglePick(X, '22034'), b = S.togglePick(X, '22000'); a(); assert.deepEqual(S.picksOf(X), ['22000']); b(); assert.deepEqual(roll(), []); });
test('prerequisites, repeats and updates look at the real schedule', () => {
  begin(['21997', '22034']); plan((l) => { l[0].u = 4; }); S.togglePick(X, '22034'); S.togglePick(X, '22000'); assert.deepEqual([...new Set(coursesIn(S.get(), D).filter((x) => x.t === X).map((x) => x.g))].sort(), ['c', 'var']);
  assert.equal(matcher(S.get(), D)({ t: X, crn: '22034', g: 'b', kind: 'changed' }), null);
});
test('terms away and terms before the start are left alone', () => { begin(['22034']); S.update('x', (s) => { s.profile.away = [X]; }); S.useCatalog(catalog(Y)); assert.equal(S.get().plan[X], undefined); S.update('x', (s) => { s.profile.away = []; }); assert.deepEqual([taken(), asked()], [[], ['b']]); });
test('planned credit from the other school of a joint degree is asked too', () => {
  begin(); S.update('x', (s) => { s.profile = { start: '202603', grad: '203001', joint: true, away: [X] }; s.plan[X] = [{ g: null, custom: S.JOINT, kind: 'outside', u: 9 }]; }); S.useCatalog(catalog(Y));
  assert.deepEqual(P.creditThere(S.get(), X), []); assert.deepEqual(asked(), [S.JOINT]); reply([{ custom: S.JOINT, kind: 'outside' }], true); assert.deepEqual(P.creditThere(S.get(), X).map((e) => e.u), [9]); assert.deepEqual(asked(), []); S.useCatalog(catalog(Y)); assert.equal(P.creditThere(S.get(), X).length, 1);
});
test('without a mark nothing is taken, and every schedule is asked about: the open one first, a course once', () => {
  begin(['21997', '22034']); S.togglePick(X, '22100', 1); S.togglePick(X, '22034', 1); S.togglePick(X, '22101', 2); S.useCatalog(catalog(Y)); assert.deepEqual(taken(), []); assert.deepEqual(P.askedIn(S.get(), X, S.catalog()).map((e) => [e.g, e.crn]), [['var', '21997'], ['b', '22034'], ['two', '22100']]);
  const E = S.catalog(), l = P.askedIn(S.get(), X, E); S.update('plan', (s) => { N.answer(s, X, E, l.filter((e) => ['two', 'b'].includes(e.g)), true); N.answer(s, X, E, l.filter((e) => e.g === 'var'), false); }); assert.deepEqual([taken(), asked()], [['b', 'two'], []], 'one press for a whole schedule'); assert.deepEqual(S.picksOf(X).sort(), ['22034', '22100'], 'its week shows what was taken');
});
