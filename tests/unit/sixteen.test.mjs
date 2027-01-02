// Sixteen small texts that were true for most students and false for a few: each case as it was found.
import './known.mjs'; import test from 'node:test'; import assert from 'node:assert/strict'; import { readFileSync } from 'node:fs';
let raw = null; Object.defineProperty(globalThis, 'localStorage', { configurable: true, value: { getItem: (k) => (k === 'yls-planner.v1' ? raw : null), setItem: (k, v) => { if (k === 'yls-planner.v1') raw = v; }, removeItem() {} } }); globalThis.dispatchEvent ??= () => true; globalThis.matchMedia ??= () => ({ matches: false });
const lib = (f) => import('../../site/js/' + f), { indexCore } = await lib('lib/data.js'), S = await lib('lib/store.js'), { makeSearch } = await lib('lib/search.js'), { audit } = await lib('lib/requirements.js'), { doubtWords } = await lib('lib/degree.js'), { useDates } = await lib('lib/dates.js'), { lacks } = await lib('lib/lacks.js'), { missing } = await lib('components/reqs.js');
const core = () => JSON.parse(readFileSync(new URL('../fixtures/core.json', import.meta.url))), D = indexCore(core()), N = D.next, s = makeSearch(D), ids = (l) => l.map((g) => g.id);
const me = (x = {}) => ({ ...S.blank(), profile: { start: '202503', grad: '202801', joint: false }, ...x }), sched = (...picks) => ({ active: 0, list: [{ name: 'A', picks }, { name: 'B', picks: [] }, { name: 'C', picks: [] }] });

test('units, the label ccc and a semester in a search are read as what they are', () => {
  for (const q of ['1 unit', '4 credits', 'three units']) assert.ok(s.offerings(N, q).length > 5, q);
  const n = s.offerings(N, '4 units'); assert.ok(n.every((o) => (o.u2 || o.u) >= 4)); assert.deepEqual(s.offerings(N, 'four credits'), n);
  assert.deepEqual(ids(s.groups('ccc')), ids(s.groups('cross-cultural competency'))); assert.ok(s.groups('ccc').length > 5);
  for (const q of ['evidence spring', 'evidence in the fall', 'evidence spring 2027']) assert.deepEqual(ids(s.groups(q)), ids(s.groups('evidence')), q);
  assert.match(s.groups('decline and fall')[0].title, /Decline and Fall/); assert.match(s.groups('rise and fall')[0].title, /Rise and Fall/);
});
test('income tax is found under a title that does not begin with it', () => {
  const c = core(), id = c.groups.find((g) => /^federal income tax/i.test(g.title) && c.offerings.some((o) => o.t === N && o.g === g.id)).id; for (const x of [...c.groups.filter((g) => g.id === id), ...c.offerings.filter((o) => o.g === id)]) x.title = 'Introduction to Federal Income Taxation';
  const t = makeSearch(indexCore(c)); for (const q of ['income tax', 'fit', 'fed tax']) assert.ok(ids(t.groups(q)).includes(id), q);
});
test('a class on the schedule under an unknown label is asked about, not overlooked', () => {
  const c = core(), o = c.offerings.find((x) => x.t === N && x.u === 3 && !x.req.length && !x.pair && !x.yl && !x.hid && x.m.length); o.unk = ['pr']; const E = indexCore(c), i = (x) => audit(x, E).items.find((y) => y.id === 'pr');
  const on = i(me({ sched: { [N]: sched(o.crn) } })), off = i(me()); assert.equal(on.status, 'short'); assert.equal(missing(on), `Ask if ${on.newLabel} counts. Yale gives it a label we do not know`); assert.equal(off.newLabel, undefined); assert.doesNotMatch(missing(off) ?? '', /label/);
});
test('the credit/fail window says when Yale has changed the rules', async () => {
  const { ruleNews } = await lib('lib/dates.js'); assert.equal(doubtWords('202503'), ''); Object.assign(ruleNews, { more: { since: '2026-12-01' } }); assert.match(doubtWords('202503'), /^Yale has changed/); Object.assign(ruleNews, { more: undefined });
});
test('a class taken off the schedule says by name that it is back in its later term', () => {
  const o = D.byTerm.get(N).find((x) => !x.yl && !x.pair && !x.hid && x.u >= 2), later = '202703', has = () => (S.get().plan[later] ?? []).some((e) => e.g === o.g); raw = null; S.replaceAll(S.blank()); S.useCatalog(D); S.update('profile', (x) => { x.profile.start = '202503'; x.profile.grad = '202801'; }); S.update('plan', (x) => { x.plan[later] = [{ g: o.g }]; });
  S.togglePick(N, o.crn); assert.equal(has(), false); const r = S.togglePick(N, o.crn); assert.equal(has(), true); assert.equal(r.also, `${D.group.get(o.g).title} is back in Fall 2027 of My plan.`);
});
test('another section of a finished term is a difference between two devices', () => {
  const two = D.groups.map((g) => g.off.filter((o) => o.t < N && !o.pair && !o.yl)).map((l) => l.filter((o) => o.t === l[0]?.t)).find((l) => l.length > 1 && l[0].prof.join() !== l[1].prof.join()), at = (o) => me({ plan: { [o.t]: [{ g: o.g, crn: o.crn }] } });
  assert.match(lacks(at(two[0]), at(two[1]), D).join(), /your professor, units or grading/); assert.deepEqual(lacks(at(two[0]), at(two[0]), D), []);
});
