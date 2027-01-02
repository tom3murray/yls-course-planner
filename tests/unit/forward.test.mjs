// Saved data outlives the page that reads it: older pages, newer data, text that cannot be read, two tabs at once. Each tab is its own copy of the modules over one storage.
import test from 'node:test'; import assert from 'node:assert/strict'; import { register } from 'node:module';
register('data:text/javascript,' + encodeURIComponent(`export async function resolve(s, c, next) { const r = await next(s, c), t = /[?]tab=.*/.exec(c.parentURL ?? '')?.[0]; return t && !r.url.includes('?') && r.url.startsWith('file:') ? { ...r, url: r.url + t } : r; }`));
const KEY = 'yls-planner.v1', box = new Map(); let room = Infinity, meddle = null, said = [];
globalThis.localStorage = { getItem: (k) => box.get(k) ?? null, removeItem: (k) => box.delete(k), setItem: (k, v) => { const size = [...box].reduce((n, [x, y]) => n + (x === k ? 0 : y.length), String(v).length); if (size > room) throw new Error('quota'); box.set(k, String(v)); } };
globalThis.dispatchEvent = (e) => { said.push(e.type); return true; };
const lib = (f, tab) => import(`../../site/js/lib/${f}.js?tab=${tab}`), { indexCore } = await import('../../site/js/lib/data.js');
let tabs = 0; const open = async (D) => { const n = ++tabs, [S, N, V] = await Promise.all(['store', 'nextterm', 'plans'].map((f) => lib(f, n))); if (D) S.useCatalog(D); return { S, N, V, D }; };
const X = '202701', Y = '202703', Z = '202801', T = (code) => ({ code, label: code }), O = (t, crn, g, x = {}) => ({ t, crn, g, title: g, prof: ['A B'], u: 3, req: [], m: [], ...x });
const list = (next, groups = {}) => { const off = [O('202603', '10001', 'old'), O(X, '22034', 'b'), O(X, '22000', 'c', { u: 2, u2: 4 }), O(X, '22038', 'd'), O(Y, '30001', 'later'), O(Y, '30002', 'b')].filter((o) => o.t <= next); return indexCore({ next, terms: ['202603', X, Y].filter((t) => t <= next).map(T), offerings: off, profs: [], groups: ['old', 'b', 'c', 'd', 'later'].map((id) => ({ id, title: id, offered: off.filter((o) => o.g === id).map((o) => `${o.t}-${o.crn}`), ...groups[id] })) }); };
const saved = () => JSON.parse(box.get(KEY)), kept = (k) => JSON.parse(box.get(`${KEY}.${k}`) ?? '[]').map((x) => x.text), put = (s) => box.set(KEY, typeof s === 'string' ? s : JSON.stringify(s));
const planOf = (s) => s.plan, clear = () => { box.clear(); room = Infinity; meddle = null; said = []; };
const me = { start: '202603', grad: '202901', joint: false };
/** An old tab with two classes, and a new one that has recorded the term. */
async function over(more) {
  clear(); const a = await open(list(X)); a.S.update('x', (s) => { s.profile = { ...me }; }); a.S.togglePick(X, '22034'); a.S.togglePick(X, '22000'); a.S.update('plan', (s) => { a.N.edit(s, X, a.D, (l) => { l.push({ custom: 'Journal', u: 1 }); }); s.plan[Z] = [{ g: 'd' }]; s.bids[X] = { status: { 22034: 'in', 22000: 'in' } }; }); more?.(a);
  const b = await open(list(Y)); assert.equal(saved().sched[X].done, 1); assert.deepEqual(saved().plan[X].map((e) => e.g ?? e.custom), ['b', 'c', 'Journal']); said = []; return { a, b };
}
const record = () => { const s = saved(); return JSON.stringify([s.sched[X], s.bids[X], s.plan[X], s.plans.list.map((p) => p.plan?.[X])]); };

test('a page with an older course list never changes a finished term, whatever the student does there', async () => {
  const { a } = await over(), was = record(), { S, N, V, D } = a;
  S.update('next semester', (s) => N.settle(s, D)); assert.equal(record(), was); assert.deepEqual(said, [], 'the site tidying up is no news');
  const tries = { edit: () => S.update('plan', (s) => N.edit(s, X, D, (l) => { l.length = 0; })), pick: () => S.togglePick(X, '22038'), out: () => S.togglePick(X, '22034'), active: () => S.setActive(X, 1), raw: () => S.update('plan', (s) => { s.plan[Z].push(s.plan[X].pop()); }), mark: () => S.update('results', (s) => { s.bids[X] = { status: { 22034: 'out' } }; }) };
  for (const [name, go] of Object.entries(tries)) { said = []; const all = box.get(KEY), u = go(); assert.equal(box.get(KEY), all, name); assert.deepEqual(said, ['store-newer'], name); u(); assert.equal(box.get(KEY), all, name + ', undone'); }
  S.setNote('b', 'still saved'); S.update('plan', (s) => N.edit(s, Y, D, (l) => { l.push({ g: 'd' }); })); assert.equal(saved().notes.b, 'still saved'); assert.equal(saved().plan[Y][0].g, 'd'); assert.equal(record(), was);
  assert.deepEqual(N.readNext(S.get(), D).map((e) => e.g ?? e.custom), ['b', 'c', 'Journal'], 'the record is what shows');
  V.addPlan('Two'); V.setActivePlan(0); V.setActivePlan(1); V.removePlan(0); S.useCatalog(D); S.applyAliases(list(X, { bb: {}, d: { aliases: ['b'] } })); assert.equal(JSON.stringify(saved().plan[X]), JSON.stringify(JSON.parse(was)[2])); assert.equal(JSON.stringify(saved().sched[X]), JSON.stringify(JSON.parse(was)[0]));
});
test('old and new tabs by turns: each keeps what the other wrote', async () => {
  const { a, b } = await over(), was = record();
  b.S.togglePick(Y, '30001'); a.S.setNote('c', 'one'); a.S.update('plan', (s) => a.N.edit(s, Y, a.D, (l) => { l.push({ g: 'd' }); })); b.S.setNote('d', 'two'); b.S.update('next semester', (s) => b.N.settle(s, b.D)); a.S.update('next semester', (s) => a.N.settle(s, a.D)); a.S.togglePick(Y, '30002');
  assert.equal(record(), was); assert.deepEqual(saved().notes, { c: 'one', d: 'two' }); b.S.update('x', () => {}); assert.deepEqual(b.N.readNext(b.S.get(), b.D).map((e) => e.g).sort(), ['b', 'd', 'later']);
  b.S.update('plan', (s) => b.N.edit(s, X, b.D, (l) => { l.pop(); })); assert.equal(saved().plan[X].length, 2, 'the newer page may correct the record'); a.S.setNote('b', 'x'); assert.equal(saved().plan[X].length, 2);
});
test('a finished term in which nothing was taken stays empty on an older page', async () => {
  const { a, b } = await over(); b.S.update('plan', (s) => b.N.edit(s, X, b.D, (l) => { l.length = 0; })); const was = record(); a.S.update('plan', (s) => a.N.edit(s, X, a.D, (l) => { l.push({ custom: 'Journal', u: 1 }); })); assert.equal(record(), was); assert.deepEqual(said, ['store-newer']);
});
test('undo in the older tab of something done before the term ended does not reach the record', async () => {
  let u; await over((a) => { u = a.S.togglePick(X, '22038'); a.S.togglePick(X, '22038'); u = a.S.update('plan', (s) => a.N.edit(s, X, a.D, (l) => { l.find((e) => e.g === 'c').u = 4; })); }); const was = record(); u(); assert.equal(record(), was); assert.deepEqual(said, ['store-newer']);
});
test('a backup with a finished term can be loaded on a page with an older list, and undone', async () => {
  const { b } = await over(), full = b.S.snap(); clear(); const a = await open(list(X)); a.S.setNote('b', 'mine'); const u = a.S.replaceAll(JSON.parse(full)); assert.equal(saved().sched[X].done, 1); u(); assert.equal(saved().sched[X]?.done, undefined); assert.equal(saved().notes.b, 'mine');
});
test('a version last on screen before the switch does not take last term’s classes for next term’s', async () => {
  clear(); const a = await open(list(X)); a.S.update('x', (s) => { s.profile = { ...me }; }); a.S.togglePick(X, '22034'); a.V.addPlan('Two'); a.S.update('plan', (s) => { s.plan[Z] = [{ g: 'b' }]; }); a.V.setActivePlan(0);
  const b = await open(list(Y)); b.S.togglePick(Y, '30002'); b.V.setActivePlan(1); assert.equal(b.S.get().plan[Z]?.length ?? 0, 0, 'on the schedule now, so not also later'); assert.equal(b.S.get().plan[Y][0].from, Z);
});

const newer = () => ({ v: 1, future: { a: [1] }, profile: { ...me, pace: 'slow', credit: { units: 3, lang: 2 } }, interest: { b: 'dream', c: 'must' }, notes: { b: 'n' }, sched: { [X]: { active: 3, room: 'x', list: ['A', 'B', 'C', 'D'].map((name, i) => ({ name, picks: i === 3 ? ['22034'] : [], tint: i })) } }, bids: { [X]: { status: {}, rank: 1 } }, plan: { [Z]: [{ g: 'd', why: 'w' }] }, prefs: { z: { y: 1 } }, plans: { active: 0, sort: 'name', list: [...'1234567'].map((id, i) => ({ id, name: id, hue: i, plan: i ? { [Z]: [{ g: 'c', why: id }] } : null, want: { interest: { b: 'dream' }, later: 1, dates: { grad: '202901', joint: false, away: [] } } })) } });
test('what this version does not know is kept, through edits, versions, undo and reload', async () => {
  clear(); put(newer()); const { S, V } = await open(list(X)), check = (word) => { const s = saved(), n = newer(); assert.deepEqual([s.future, s.profile.pace, s.profile.credit, s.interest, s.sched[X].active, s.sched[X].room, s.sched[X].list.map((l) => l.tint), s.bids[X].rank, s.plan[Z], s.prefs.z, s.plans.sort, s.plans.list.map((p) => [p.id, p.hue])], [n.future, 'slow', { units: 3, lang: 2 }, n.interest, 3, 'x', [0, 1, 2, 3], 1, n.plan[Z], n.prefs.z, 'name', n.plans.list.map((p) => [p.id, p.hue])], word); };
  const u = S.setNote('c', 'x'); check('an edit'); u(); check('undo'); V.setActivePlan(1); assert.equal(saved().interest.b, 'dream'); assert.equal(saved().plans.list[1].want?.later, 1); V.setActivePlan(0); check('there and back'); assert.deepEqual(saved().plans.list.map((p) => p.want?.later), [1, 1, 1, 1, 1, 1, 1]); assert.deepEqual(S.picksOf(X), ['22034']); assert.equal(V.addPlan('More'), null);
  assert.deepEqual(S.migrate(saved()), S.migrate(S.migrate(saved())), 'reading twice changes nothing');
});
test('data from a newer version is shown and never written over, by anything', async () => {
  clear(); const s = { ...newer(), v: 2 }; s.sched['202603'] = { active: 0, list: [{ name: 'A', picks: ['10001'] }] }; put(s); const text = box.get(KEY), { S, N, V, D } = await open(list(X)); assert.deepEqual(S.picksOf(X), ['22034']); said = [];
  for (const go of [() => S.setNote('b', 'x'), () => S.togglePick(X, '22000'), () => S.update('next semester', (x) => N.settle(x, D)), () => V.setActivePlan(2), () => V.addPlan('q'), () => S.useCatalog(list(Y)), () => S.undo(), () => S.replaceAll(S.blank()), () => S.setNote('b', 'y')]) { go()?.call?.(); assert.equal(box.get(KEY), text); assert.deepEqual([...box.keys()], [KEY], 'nothing else is written either'); }
  assert.ok(said.includes('store-newer')); assert.ok(!said.includes('store-full'));
  clear(); const b = await open(list(X)); b.S.setNote('b', 'mine'); const other = JSON.stringify({ ...newer(), v: 2 }); put(other); b.S.setNote('c', 'late'); assert.equal(box.get(KEY), other, 'also when it arrives while the page is open');
  clear(); const c = await open(list(X)); c.S.setNote('b', 'mine'); const mine = box.get(KEY), u = c.S.replaceAll({ ...newer(), v: 2 }); assert.equal(box.get(KEY), mine, 'a newer backup does not replace what is here'); u(); c.S.setNote('c', 'on'); assert.deepEqual(saved().notes, { b: 'mine', c: 'on' });
});

test('text that cannot be read is kept before it is written over, and the copies stay few', async () => {
  for (const bad of ['{"v":1,"notes":{"b":"long', '[1,2]', '"text"', '7']) { clear(); put(bad); const { S } = await open(list(X)); assert.equal(box.get(KEY), bad, 'opening changes nothing'); S.setNote('b', 'x'); assert.deepEqual(kept('unread'), [bad]); S.setNote('b', 'y'); assert.deepEqual(kept('unread'), [bad]); assert.equal(saved().notes.b, 'y'); }
  for (const bad of ['{1', '{2', '{3', '{3']) { put(bad); (await open(list(X))).S.setNote('b', 'x'); } assert.deepEqual(kept('unread'), ['{2', '{3']);
  clear(); put({ v: 1, notes: 'x', plan: { [Z]: [{ slot: 1 }] } }); const odd = box.get(KEY); (await open(list(X))).S.setNote('b', 'x'); assert.deepEqual(kept('unread'), [odd], 'the same for a part that had to be left out');
  clear(); (await open(list(X))).S.setNote('b', 'x'); assert.deepEqual(kept('unread'), []);
});
test('without room for that copy nothing is written over', async () => {
  clear(); put('{' + 'x'.repeat(500)); const bad = box.get(KEY); room = 600; const { S } = await open(list(X)); S.setNote('b', 'x'); assert.equal(box.get(KEY), bad); assert.ok(said.includes('store-full')); assert.equal(S.get().notes.b, 'x'); room = Infinity; S.setNote('c', 'y'); assert.deepEqual(saved().notes, { b: 'x', c: 'y' }); assert.deepEqual(kept('unread'), [bad]); assert.ok(said.includes('store-ok'));
});
test('text that goes bad while a page is open does not empty that page', async () => {
  clear(); const { S } = await open(list(X)); S.setNote('b', 'good'); put('{broken'); S.setNote('c', 'more'); assert.deepEqual(saved().notes, { b: 'good', c: 'more' }); assert.deepEqual(kept('unread'), ['{broken']);
});

test('before the site records a term or follows a rename, it keeps the last two states', async () => {
  clear(); const a = await open(list(X)); a.S.update('x', (s) => { s.profile = { ...me }; }); a.S.togglePick(X, '22034'); a.S.setNote('d', 'n'); assert.deepEqual(kept('site'), [], 'not for a student’s own change'); const one = box.get(KEY);
  await open(list(Y)); assert.deepEqual(kept('site'), [one]); const two = box.get(KEY); const D = list(Y); D.groups.push({ id: 'dd', aliases: ['d'] }); D.group.delete('d'); await open(D); assert.equal(saved().notes.dd, 'n'); assert.deepEqual(kept('site'), [one, two]); await open(D); assert.deepEqual(kept('site'), [one, two]);
});
test('that copy gives way when storage is full', async () => {
  clear(); const a = await open(list(X)); a.S.update('x', (s) => { s.profile = { ...me }; }); a.S.togglePick(X, '22034'); room = box.get(KEY).length + 200; const b = await open(list(Y)); assert.equal(saved().sched[X].done, 1); assert.ok(!said.includes('store-full'));
  room = Infinity; clear(); const c = await open(list(X)); c.S.update('x', (s) => { s.profile = { ...me }; }); c.S.togglePick(X, '22034'); const d = await open(list(Y)); assert.equal(kept('site').length, 1); room = [...box.values()].join('').length + 50; d.S.setNote('b', 'x'.repeat(200)); assert.equal(saved().notes.b.length, 200); assert.equal(box.has(`${KEY}.site`), false); assert.ok(!said.includes('store-full'));
});
test('two notes on a course that was renamed are both kept', async () => {
  clear(); const D = list(X); D.groups.push({ id: 'dd', aliases: ['d'] }); D.group.delete('d'); put({ v: 1, notes: { d: 'old words', dd: 'new words' } }); await open(D); assert.match(saved().notes.dd, /new words\s+old words/);
});

test('two tabs edit by turns, and undo in one leaves the other’s work', async () => {
  clear(); const a = await open(list(X)), b = await open(list(X)), u = a.S.setNote('b', 'a1'); b.S.setNote('c', 'b1'); const p = a.S.togglePick(X, '22034'); b.S.togglePick(X, '22038'); u(); p(); assert.deepEqual(saved().notes, { c: 'b1' }); assert.deepEqual(saved().sched[X].list[0].picks, ['22038']);
});
test('a save by another tab while a change is being made is not lost', async () => {
  clear(); const a = await open(list(X)), b = await open(list(X)); a.S.setNote('b', 'first'); a.S.update('plan', (s) => { b.S.setNote('c', 'meanwhile'); s.plan[Z] = [{ g: 'd' }]; }); assert.deepEqual(saved().notes, { b: 'first', c: 'meanwhile' }); assert.deepEqual(saved().plan[Z], [{ g: 'd' }]);
});
test('changes that could not be saved survive a save by another tab', async () => {
  clear(); const a = await open(list(X)), b = await open(list(X)); a.S.setNote('b', 'short'); room = 0; a.S.setNote('c', 'unsaved'); room = Infinity; b.S.setNote('d', 'other'); a.S.setNote('old', 'last'); assert.deepEqual(saved().notes, { b: 'short', c: 'unsaved', d: 'other', old: 'last' });
});
test('a page that comes back from the browser’s cache shows what was saved meanwhile', async () => {
  const on = {}; globalThis.document = { addEventListener: (k, f) => { on[k] = f; } }; globalThis.addEventListener = (k, f) => { on[k] = f; }; clear();
  try { const a = await open(list(X)), { pageshow, storage } = on, b = await open(list(X)), heard = []; a.S.setNote('b', 'x'); a.S.subscribe((_, w) => heard.push(w)); b.S.setNote('c', 'y'); pageshow({ persisted: true }); assert.equal(a.S.get().notes.c, 'y'); assert.deepEqual(heard, ['other tab']); box.clear(); storage({ key: null }); assert.deepEqual(a.S.get().notes, {}, 'everything deleted in another tab is gone here too'); }
  finally { delete globalThis.document; delete globalThis.addEventListener; }
});
/** The finished term in the schedule and in each version of the plan. */
const facts = (s) => Object.fromEntries([['schedule', s.sched[X]], ...s.plans.list.map((p, i) => [p.id, i === s.plans.active ? s.plan[X] : p.plan[X]]).filter(([, l]) => l?.length)].map(([k, v]) => [k, JSON.stringify(v)]));
test('any mix of edits in an old and a new tab leaves the record as the new one has it, and both agree', async () => {
  for (let seed = 1; seed <= 25; seed++) {
    let x = seed * 7919; const r = (n) => (x = (x * 48271) % 2147483647) % n, pick = (l) => l[r(l.length)], { a, b } = await over((t) => { if (seed % 2) t.V.addPlan('Two'); }); let was = facts(saved()); const undos = { a: [], b: [] };
    for (let i = 0; i < 60; i++) { const k = pick(['a', 'b']), { S, N, V, D } = k === 'a' ? a : b, g = pick(['b', 'c', 'd', 'later']), t = pick([X, Y, Z]), crn = pick(t === X ? ['22034', '22000', '22038'] : ['30001', '30002']);
      const go = pick([() => S.togglePick(t, crn, r(2)), () => S.update('plan', (s) => N.edit(s, t, D, (l) => { l.push({ g, tag: 'sp' }); })), () => S.update('plan', (s) => N.edit(s, t, D, (l) => { l.splice(0, 1); })), () => S.setNote(g, 'n' + i), () => V.addPlan('P' + i), () => V.setActivePlan(r(3)), () => V.removePlan(r(3)), () => S.update('next semester', (s) => N.settle(s, D)), () => S.useCatalog(D), () => S.setActive(t, r(3)), () => undos[k].pop()?.(), () => k === 'a' && S.undo()]), u = go(); if (typeof u === 'function') undos[k].push(u);
      const s = saved(); if (k === 'a') for (const [id, l] of Object.entries(was)) assert.equal(facts(s)[id] ?? l, l, `seed ${seed}, step ${i}, ${id}: ${go}`); was = facts(s); }
    b.S.update('x', () => {}); a.S.update('x', () => {}); assert.equal(a.S.snap(), b.S.snap());
  }
});
