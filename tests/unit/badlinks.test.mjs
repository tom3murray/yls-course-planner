// What a damaged or malicious link can do: nothing. Links of every kind are changed at random and taken through all that a page does with them before and after the reader presses "Load it".
// FUZZ=2000 node --import ./tests/clock.mjs --test tests/unit/badlinks.test.mjs
import test from 'node:test'; import assert from 'node:assert/strict'; import { readFileSync } from 'node:fs'; import { deflateRawSync, inflateRawSync } from 'node:zlib'; import './known.mjs';
const box = new Map(), file = (f) => JSON.parse(readFileSync(new URL('../fixtures/' + f, import.meta.url), 'utf8')); globalThis.localStorage = { getItem: (k) => box.get(k) ?? null, setItem: (k, v) => box.set(k, String(v)), removeItem: (k) => box.delete(k) }; globalThis.fetch = async (u) => ({ ok: true, json: async () => file(String(u).split('/').pop()) });
const S = await import('../../site/js/lib/store.js'), { indexCore } = await import('../../site/js/lib/data.js'), { decodeShare, inReach, readBackup } = await import('../../site/js/lib/share.js'), { markCopy, sumOf, today } = await import('../../site/js/lib/copied.js'), { idsOf, lacks, nameAll } = await import('../../site/js/lib/lacks.js'), { holds } = await import('../../site/js/views/mydata.js'), { classesOf, readPlan } = await import('../../site/js/views/shared.js'), { audit } = await import('../../site/js/lib/requirements.js'), { reqsView } = await import('../../site/js/components/reqs.js'), { openNeeds } = await import('../../site/js/lib/needs.js');
const D = indexCore(file('core.json')), T = D.next, MINE = { v: 1, profile: { start: '202603', grad: '202901' }, plan: { 202703: [{ g: 'evidence' }] } }; S.useCatalog(D);
const pack = (x) => '1' + deflateRawSync(Buffer.from(typeof x === 'string' ? x : JSON.stringify(x))).toString('base64url'), many = (k, f) => Array.from({ length: k }, (_, i) => f(i)), own = (x) => pack(['b', { v: 1, profile: { start: '202603' }, ...x }, 2]);
async function open(link) { // -> how long it took, in ms. Throws where a page would
  const t0 = performance.now(), mine = S.snap(), d = await decodeShare(link);
  if (d?.kind === 'backup') { await nameAll(D, idsOf(S.migrate(d.state))); const s = today(S.migrate(d.state), D); holds(s, D); lacks(s, S.get(), D); lacks(S.get(), s, D); sumOf(s); assert.equal(S.snap(), mine, 'nothing changes before the press');
    for (const [t, x] of Object.entries(s.sched)) { assert.ok(inReach(t, T), t); assert.ok(t < T || !x.done, 'a term that is still planned is never closed'); } S.replaceAll(s); markCopy('got'); audit(S.get(), D); reqsView(S.get(), D); openNeeds(S.get(), D); S.replaceAll(MINE); }
  else if (d?.kind === 'plan') { await nameAll(D, [...Object.values(d.plan).flat(), ...(d.room ?? [])].map((e) => !e.custom && e.g)); const { theirs } = readPlan(d, D); audit(theirs, D); reqsView(theirs, D); assert.equal(S.snap(), mine); } else if (d?.kind === 'schedule') classesOf(d, D);
  return performance.now() - t0;
}
S.replaceAll(MINE);

test('a copy cannot close the coming term, and one that is truly from a later list still can', async () => {
  const o = D.byTerm.get(T).find((x) => x.m.length && !x.pair && !x.yl), state = (t) => ({ v: 1, sched: { [t]: { active: 0, done: 1, list: [{ name: 'A', picks: [o.crn] }] } }, plan: { [t]: [{ g: o.g, crn: o.crn, ask: 1 }] } });
  for (const s of [(await decodeShare(pack(['b', state(T), 2]))).state, readBackup(JSON.stringify({ app: 'yls-course-planner', format: 2, state: state(T) })).state]) {
    S.replaceAll(today(s, D)); assert.equal(S.get().sched[T].done, undefined); assert.equal(S.get().plan[T][0].ask, undefined); S.togglePick(T, o.crn); assert.deepEqual(S.picksOf(T), [], 'the schedule can be changed'); S.replaceAll(MINE); }
  assert.equal(today(S.migrate(state('202703')), D).sched['202703'].done, undefined);
  const real = Date; globalThis.Date = class extends real { constructor(...a) { a.length ? super(...a) : super('2027-12-30T17:00:00Z'); } static now() { return real.parse('2027-12-30T17:00:00Z'); } }; try { assert.equal(today(S.migrate(state(T)), D).sched[T].done, 1, 'this page is the one that is behind'); } finally { globalThis.Date = real; }
});
test('links made to fill the page, the storage or the years are cut to size', async () => {
  const far = ['b', { v: 1, profile: { start: '202603', grad: '999903', away: ['212701'] }, sched: { 212703: { list: [{ picks: ['22242'] }] } }, bids: { 212703: { status: {} } }, plan: { 212701: [{ g: 'evidence' }], 209901: [{ g: 'evidence' }], 202703: [{ g: 'evidence' }] } }, 2], s = today(S.migrate((await decodeShare(pack(far))).state), D);
  assert.deepEqual([Object.keys(s.sched), Object.keys(s.bids), Object.keys(s.plan), s.profile.grad, s.profile.away], [[], [], ['202703'], null, []]);
  for (const x of [{ plan: { 202703: many(30000, () => ({ g: 'evidence', u: 3 })) } }, { sched: { [T]: { list: [{ picks: many(20000, (i) => String(10000 + i)) }] } } }]) { const y = (await decodeShare(own(x))).state; assert.ok((y.plan[202703] ?? y.sched[T].list[0].picks).length <= 100); }
  assert.equal(await decodeShare(own({ notes: { evidence: 'a'.repeat(4e6) } })), null, 'it would fill the storage'); assert.equal((await decodeShare(pack(['p', '202603', '202901', { 202703: many(20000, () => ['evidence']) }]))).plan[202703].length, 100);
  const worst = [own({ plan: Object.fromEntries(many(40, (i) => [`${2027 + i}03`, many(100, (k) => ({ g: 'made-up-' + k }))])) }), own({ prefs: { room: many(20000, (i) => ({ g: 'made-up-' + i })) }, interest: Object.fromEntries(many(20000, (i) => ['made-up-' + i, 'want'])) }), own({ plans: { active: 0, list: many(20, () => ({ name: 'P', plan: Object.fromEntries(many(10, (i) => [`${2027 + i}03`, many(20, () => ({ g: 'evidence' }))])) })) } }), pack(['p', '202603', '209903', Object.fromEntries(many(73, (i) => [`${2027 + i}03`, many(200, () => ['evidence'])]))]), pack('['.repeat(50000)), pack('["b",' + '{"a":'.repeat(20000) + '1' + '}'.repeat(20000) + ',2]')];
  for (const [i, l] of worst.entries()) { const ms = await open(l); assert.ok(ms < 4000, `worst ${i}: ${ms} ms`); } // under one second alone. The room is for a busy machine
});
test('no changed link throws, hangs, closes a term or changes what is saved before the press', async () => {
  let seed = 11; const rnd = (n) => { seed = (seed * 48271) % 2147483647; return seed % n; }, one = (l) => l[rnd(l.length)], LINKS = file('links.json').filter((x) => /^[01]/.test(x.link ?? '')), read = (s) => { const b = Buffer.from(s.slice(1), 'base64url'); return JSON.parse(s[0] === '1' ? inflateRawSync(b) : b); };
  const BAD = [null, 0, -1, 1e308, 0.1, true, '', '<img src=x onerror=alert(1)>', 'x'.repeat(3000), '\u202e\u0000\ud800', [], {}, [[]], [null], '212701', '202702', T, '202703', 'evidence', '__proto__', 'constructor', '22242', 'in', 'wait', 1, { valueOf: 1, toString: 1 }, many(300, () => ({ g: 'evidence' })), many(300, () => ['evidence', '22242', 3]), Object.fromEntries(many(100, (i) => [`${1990 + i}0${1 + (i % 3)}`, [{ g: 'evidence' }]]))], val = () => structuredClone(one(BAD));
  const KEYS = 'done sure none auto other g c active list picks out paper backup name open ask live from crn u custom kind prof tag gr season room want seen dates solo away credit transfer joint start grad status swap blackletter plan plans interest notes sched bids prefs profile 212701 202701 202703 __proto__ constructor id'.split(' ');
  const nodes = (x, out = [], d = 0) => { if (d < 12 && x && typeof x === 'object') for (const k of Object.keys(x)) { out.push([x, k]); nodes(x[k], out, d + 1); } return out; };
  for (let i = 0; i < (+process.env.FUZZ || 300); i++) {
    let l = one(LINKS).link; if (i % 5) { const x = read(l); for (let k = 1 + rnd(5); k--;) { const all = nodes(x), [o, key] = one(all), how = rnd(10), objs = all.map(([p, q]) => p[q]).filter((y) => y && typeof y === 'object' && !Array.isArray(y)); if (how < 5) o[key] = val(); else if (how < 6) delete o[key]; else if (objs.length) Object.defineProperty(one(objs), one(KEYS), { value: val(), enumerable: true, configurable: true, writable: true }); } l = pack(x); }
    else { const at = rnd(l.length); l = one([l.slice(0, at), l.slice(0, at) + one([...'aZ0_%<']) + l.slice(at + 1), l + l.slice(at)]); }
    try { const ms = await open(l); assert.ok(ms < 4000, `${ms} ms`); } catch (e) { e.message = `link ${i}, ${l.slice(0, 2000)}: ${e.message}`; throw e; }
  }
});
