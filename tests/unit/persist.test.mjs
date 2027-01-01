import test from 'node:test'; import assert from 'node:assert/strict';
let raw = null; Object.defineProperty(globalThis, 'localStorage', { configurable: true, value: { getItem: (k) => (k === 'yls-planner.v1' ? raw : null), setItem: (k, v) => { if (k === 'yls-planner.v1') raw = v; }, removeItem() {} } });
const store = await import('../../site/js/lib/store.js'), { keepStorage, hasWork } = await import('../../site/js/lib/persist.js');
const UA = { chrome: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/143.0.0.0 Safari/537.36', iphone: 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_7 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/26.0 Mobile/15E148 Safari/604.1', fxios: 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_7 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) FxiOS/140.0 Mobile/15E148 Safari/605.1.15',
  firefox: 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10.15; rv:140.0) Gecko/20100101 Firefox/140.0', fxandroid: 'Mozilla/5.0 (Android 15; Mobile; rv:140.0) Gecko/140.0 Firefox/140.0' };
const nav = (userAgent, had = false) => { const n = { asked: 0, userAgent, storage: { persisted: async () => had, persist: async () => { n.asked++; return false; } } }; return n; };
const clear = () => store.replaceAll(store.blank()), add = (g) => store.update('interest', (s) => { s.interest[g] = 'want'; }), tick = () => new Promise((ok) => setTimeout(ok));
test('storage is asked for once, after the first thing worth keeping', async () => {
  for (const k of ['chrome', 'iphone', 'fxios']) { clear(); const n = nav(UA[k]); keepStorage(n); await tick(); assert.equal(n.asked, 0, 'not on a first visit');
    store.update('dates', (s) => { s.profile.start = '202603'; }); await tick(); assert.equal(n.asked, 0, 'a year alone is no work'); add('a'); add('b'); clear(); add('c'); await tick(); assert.equal(n.asked, 1, k); }
});
test('a student who comes back is asked for once at the start, unless it was granted', async () => { clear(); add('a'); for (const [had, want] of [[false, 1], [true, 0]]) { const n = nav(UA.chrome, had); keepStorage(n); add('b' + had); await tick(); assert.equal(n.asked, want); } });
test('Firefox would show a question, so it is never asked', async () => { clear(); add('a'); for (const k of ['firefox', 'fxandroid']) { const n = nav(UA[k]); keepStorage(n); add('x' + k); await tick(); assert.equal(n.asked, 0, k); } });
test('a browser without the request, or one that refuses it, changes nothing', async () => { clear(); add('a'); keepStorage({ userAgent: UA.chrome }); keepStorage({ userAgent: UA.chrome, storage: { persist: async () => { throw new TypeError('no'); }, persisted: async () => { throw new TypeError('no'); } } }); await tick(); });
test('what counts as work', () => {
  const s = (x) => store.migrate({ v: 1, ...x }), list = (l) => ({ 202701: { list: [l] } });
  for (const x of [{}, { profile: { start: '202603' } }, { sched: list({ picks: [] }) }, { prefs: { x: 1 } }]) assert.equal(hasWork(s(x)), false, JSON.stringify(x));
  for (const x of [{ sched: list({ picks: ['22242'] }) }, { plan: { 202703: [{ g: 'evidence' }] } }, { notes: { evidence: 'x' } }, { interest: { evidence: 'no' } }, { plans: { active: 0, list: [{ name: 'A' }, { name: 'B', plan: { 202703: [{ g: 'evidence' }] } }] } }]) assert.equal(hasWork(s(x)), true, JSON.stringify(x));
});
