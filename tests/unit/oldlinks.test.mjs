// Links and backup files that were made once are opened for years. tests/fixtures/links.json holds one of each kind and version, made by the code of that day (from: its commit). Never change a line of it, only add. The newest code must read all of them, whatever the year, the browser and the catalog.
import test from 'node:test'; import assert from 'node:assert/strict'; import { readFile } from 'node:fs/promises';
const box = new Map(); globalThis.localStorage = { getItem: (k) => box.get(k) ?? null, setItem: (k, v) => box.set(k, String(v)), removeItem: (k) => box.delete(k) };
const json = async (f) => JSON.parse(await readFile(new URL('../fixtures/' + f, import.meta.url), 'utf8')), LINKS = await json('links.json'), CORE = await json('core.json');
globalThis.fetch = async (u) => ({ ok: true, json: async () => JSON.parse(await readFile(new URL('../fixtures/' + String(u).split('/').pop(), import.meta.url), 'utf8')) }); // data/old-courses.json
const S = await import('../../site/js/lib/store.js'), { indexCore } = await import('../../site/js/lib/data.js'), { advance, rng } = await import('./lifetime/world.mjs'), { inflate } = await import('../../site/js/lib/inflate.js');
const { encodeShare, decodeShare, makeBackup, readBackup } = await import('../../site/js/lib/share.js'), { lastCopy, markCopy, sumOf, today } = await import('../../site/js/lib/copied.js'), { idsOf, lacks, nameAll } = await import('../../site/js/lib/lacks.js'), { holds } = await import('../../site/js/views/mydata.js'), { classesOf } = await import('../../site/js/views/shared.js');
const D = indexCore(structuredClone(CORE)), T = D.next, copy = (x) => JSON.parse(JSON.stringify(x));
/** The catalog n terms later. keep: how many terms it still covers. */
const later = (n, keep = 99, seed = 7) => { let c = CORE; const r = rng(seed); for (let i = 0; i < n; i++) c = advance(c, r); c = copy(c); const from = c.terms.map((t) => t.code).sort().at(-keep) ?? ''; c.terms = c.terms.filter((t) => t.code >= from); c.offerings = c.offerings.filter((o) => o.t >= from); const has = new Set(c.offerings.map((o) => o.g)); c.groups = c.groups.filter((g) => has.has(g.id)); for (const x of [...c.groups, ...c.profs]) { delete x.offered; delete x.off; } return indexCore(c); };
const inYear = async (iso, fn) => { const real = Date, by = Date.parse(iso) - Date.now(); globalThis.Date = class extends real { constructor(...a) { a.length ? super(...a) : super(real.now() + by); } static now() { return real.now() + by; } }; try { return await fn(); } finally { globalThis.Date = real; } };
/** Everything in `want` is in `got` too. A later version may say more, never less. */
const within = (want, got, at = '') => { if (want && typeof want === 'object') { assert.ok(got && typeof got === 'object', `${at} is missing`); if (Array.isArray(want)) assert.equal(got.length, want.length, at); for (const k of Object.keys(want)) within(want[k], got[k], `${at}.${k}`); } else assert.equal(got, want, at); };

const PLAN = { 202603: [{ g: 'contracts-i' }, { g: 'torts-and-regulation-i' }], 202701: [{ g: 'evidence', crn: '22242', live: 1, u: 3, from: '202703' }, { custom: 'Moot court', kind: 'student', u: 1 }], 202703: [{ g: 'antitrust', prof: 'A. Teacher', tag: 'saw', gr: 'g' }, { custom: 'Supervised paper', kind: 'research', u: 3, tag: 'sp', prof: 'B. Mentor' }] };
const SAVED = { v: 1, profile: { start: '202603', grad: '202901', joint: true, transfer: false, away: ['202803'], solo: { grad: '202901', away: [] }, credit: { units: 4, crim: true } }, interest: { 'federal-income-taxation': 'want', 'family-law': 'no', evidence: 'must' }, notes: { evidence: 'Ask around. “Quotes”, é, 漢字' }, plan: PLAN,
  sched: { 202603: { active: 0, done: 1, list: [{ name: 'A', picks: ['10001'] }, { name: 'B' }, { name: 'C' }] }, 202701: { active: 1, list: [{ name: 'A', picks: ['22242', '26179'], out: ['20100'], paper: ['26179'], backup: { 22242: '20101' } }, { name: 'Early mornings', picks: ['22242'], open: true }, { name: 'C' }], g: { 22242: 'evidence' } } },
  bids: { 202701: { status: { 22242: 'in', 20100: 'out' }, swap: { 20100: '26179' } } },
  plans: { active: 0, list: [{ name: 'My plan', plan: PLAN }, { name: 'Other way', plan: { 202703: [{ g: 'federal-courts' }], 202801: [{ g: 'bankruptcy', u: 4 }] }, want: { interest: { bankruptcy: 'want' }, room: [{ g: 'bankruptcy', prof: 'C. Lender' }], season: { bankruptcy: 'fall' }, dates: { grad: '202903', joint: false, away: [] } }, seen: { evidence: '22242' } }] },
  prefs: { room: [{ g: 'federal-income-taxation', prof: 'D. Tax', u: 4 }, { custom: 'My paper', kind: 'research', u: 3 }], season: { 'federal-income-taxation': 'fall', 'own:My paper': 'either' }, blackletter: { evidence: true }, share: { dates: { 202703: { start: '2027-08-30', end: '2027-12-10' } } } } };
const readAll = async () => { for (const x of LINKS) { const at = `${x.what}, ${x.from}`; if (x.file) { const b = readBackup(x.file); within(SAVED, S.migrate(b?.state), at); assert.equal(b.saved, '2027-01-01T12:00:00.000Z'); continue; }
  const d = await decodeShare(x.link); if (x.is) assert.deepEqual(d, x.is, at); else { assert.equal(d?.kind, 'backup', at); within(SAVED, S.migrate(d.state), at); } } };

test('every kind of link and file ever made opens as it was meant, today and in 2036', async () => {
  assert.ok(LINKS.length >= 20); assert.deepEqual([...new Set(LINKS.map((x) => x.link?.[0]))].sort(), ['0', '1', undefined]); await readAll(); await inYear('2036-10-01T12:00:00Z', readAll); await inYear('2019-01-01T12:00:00Z', readAll); // a device whose clock was reset
});
test('a browser without compression opens every link, and makes links that open everywhere', async () => {
  const { CompressionStream: C, DecompressionStream: X } = globalThis; try {
    for (const no of [undefined, class { constructor() { throw new TypeError('Unsupported format'); } }]) { globalThis.CompressionStream = globalThis.DecompressionStream = no; await readAll(); const s = await encodeShare({ kind: 'backup', state: SAVED }); assert.equal(s[0], '0'); globalThis.DecompressionStream = X; within(SAVED, (await decodeShare(s)).state); }
  } finally { globalThis.CompressionStream = C; globalThis.DecompressionStream = X; }
  const zip = LINKS.find((x) => x.link?.[0] === '1').link; globalThis.DecompressionStream = undefined; try { for (let i = 2; i < zip.length - 2; i++) assert.equal(await decodeShare(zip.slice(0, i)), null, 'cut off'); } finally { globalThis.DecompressionStream = X; }
  assert.throws(() => inflate(new Uint8Array([0x4b, 0x04, 0x12, 0, 0]), 2));
});
test('what a newer version of the site made is called newer, never damaged', async () => {
  const raw = (v) => '0' + Buffer.from(JSON.stringify(v)).toString('base64url'), file = (o) => readBackup(JSON.stringify({ app: 'yls-course-planner', saved: '2030-01-01T00:00:00Z', ...o }));
  for (const s of [raw(['b', { v: 2 }, 2]), raw(['b', SAVED, 3]), raw(['z', 1]), '2abc']) assert.deepEqual(await decodeShare(s), { kind: 'newer' }, s); for (const s of ['x', '1abc', raw({}), raw([5]), raw(['hello'])]) assert.equal(await decodeShare(s), null, s);
  assert.deepEqual(file({ format: 2, state: { v: 2 } }), { newer: true }); assert.deepEqual(file({ format: 3, state: SAVED }), { newer: true }); assert.equal(file({ format: 2, state: 5 }), null); assert.ok(file({ format: 2, state: SAVED }).state);
});
test('the time of a copy is read whatever this device’s clock says', () => { const at = 1.9e12; assert.equal(readBackup(makeBackup(SAVED, new Date(), at)).at, at); assert.equal(readBackup(makeBackup(SAVED, new Date(), 5e12)).at, undefined); });

test('a copy whose semester is over is counted by what was taken, and only an empty one is called empty', () => {
  const o = D.byTerm.get(T).find((x) => x.m.length && !x.pair && !x.yl), only = () => S.migrate({ v: 1, sched: { [T]: { active: 0, list: [{ name: 'A', picks: [o.crn] }], g: { [o.crn]: o.g } } } });
  assert.match(holds(only(), D), /^1 class for Spring 2027$/); const marked = () => { const s = only(); s.bids[T] = { status: { [o.crn]: 'in' } }; return s; }; for (const X of [later(1), later(6), later(20, 8)]) { assert.equal(holds(today(marked(), X), X), '1 course taken', X.next); assert.equal(holds(today(only(), X), X), '1 course not confirmed', X.next); }
  for (const x of [{ profile: { start: '202603' } }, { profile: { credit: { units: 4 } } }, { bids: { [T]: { status: { [o.crn]: 'in' } } } }, { interest: { evidence: 'no' } }, { plan: { [T]: [{ custom: 'Moot court', u: 1 }] } }, { sched: { 202703: { active: 0, list: [{ name: 'A', picks: ['31234'] }] } } }]) assert.notEqual(holds(S.migrate({ v: 1, ...x }), D), '', JSON.stringify(x));
  assert.equal(holds(S.migrate({ v: 1 }), D), '');
});
let pages = 0; // a fresh page each time
test('today() says what the store makes of the same saved data, in any later catalog', async () => {
  for (const [n, seed] of [[1, 1], [2, 2], [4, 3], [9, 4], [20, 5]]) { const X = later(n, n > 8 ? 8 : 99, seed), strip = (s) => { const x = copy(s); for (const t of Object.values(x.sched)) { delete t.g; delete t.c; delete t.other; } return x; };
    for (const more of [{}, { notes: Object.fromEntries(D.groups.slice(0, 200).map((g) => [g.id, 'on ' + g.id])), plan: { 202703: D.groups.map((g) => ({ g: g.id })) } }]) { const s = S.migrate({ ...copy(SAVED), ...more }); box.clear(); box.set(S.KEY, JSON.stringify(s)); const page = await import(`../../site/js/lib/store.js?page=${++pages}`); page.useCatalog(X); assert.deepEqual(strip(today(S.migrate(copy(s)), X)), strip(page.get()), `${n} terms later`); } }
});
test('a new semester alone does not make a copy out of date, and a change of the student does', () => {
  box.clear(); S.replaceAll(S.blank()); S.useCatalog(D); S.replaceAll(copy(SAVED)); S.update('plan', (s) => { s.plan[T].push({ custom: S.UNDECIDED, u: 3 }); }); markCopy('file'); assert.equal(lastCopy('file').same, true);
  for (const n of [1, 2, 5]) { const X = later(n); X.groups.forEach((g) => { g.aliases = []; }); S.useCatalog(indexCore({ ...X })); assert.equal(S.get().sched[T].done, 1); assert.equal(lastCopy('file').same, true, `${n} terms later`); } S.setNote('evidence', 'new'); assert.equal(lastCopy('file').same, false);
  const sum = (f) => { const s = S.migrate(copy(SAVED)); f?.(s); return sumOf(s); }; for (const f of [(s) => { s.plan[T][0].u = 4; }, (s) => { s.sched[T].list[0].paper = []; }, (s) => { s.prefs.blackletter.evidence = false; }, (s) => { s.prefs.room[0].prof = 'X'; }, (s) => { s.plans.list[1].name = 'X'; }, (s) => { s.plan['202703'][0].gr = 'cf'; }]) assert.notEqual(sum(f), sum(), String(f));
});
test('a schedule link names its classes when they or their semester have left, and never shows another class', async () => {
  const l = D.byTerm.get(T).filter((o) => o.m.length && !o.pair && !o.yl).slice(0, 4), ids = Object.fromEntries(l.map((o) => [o.crn, o.g])), at = (X, x = { ids }) => classesOf({ term: T, crns: l.map((o) => o.crn), ...x }, X), cut = copy(CORE);
  assert.deepEqual(at(D).list, l); assert.deepEqual(at(D, {}).list, l, 'a link from before');
  const X = later(20, 6); assert.equal(X.term.has(T), false); await nameAll(X, Object.values(ids)); const gone = at(X); assert.equal(gone.list.length, 0); assert.equal(gone.names.length, 4); for (const [i, name] of gone.names.entries()) assert.doesNotMatch(name, /no longer/, l[i].g); assert.deepEqual([at(X, {}).lost.length, at(X, {}).names], [4, []]);
  for (const o of cut.offerings) { delete o.id; if (o.t === T && o.crn === l[0].crn) o.g = l[1].g; } cut.offerings = cut.offerings.filter((o) => !(o.t === T && o.crn === l[2].crn)); for (const g of cut.groups) delete g.offered; const Y = indexCore(cut), got = at(Y);
  assert.deepEqual(got.list.map((o) => o.crn), [l[1].crn, l[3].crn]); assert.equal(got.names.length, 2, 'the number was given to another course');
});
test('renamed courses in a copy follow their new id, and what left is named from its id', async () => {
  const core = copy(CORE), g = core.groups.find((x) => x.id === 'evidence'); g.id = 'evidence-new'; g.aliases = ['evidence']; for (const o of core.offerings) { delete o.id; if (o.g === 'evidence') o.g = 'evidence-new'; } for (const x of core.groups) delete x.offered; const X = indexCore(core), s = today(S.migrate(copy(SAVED)), X);
  assert.equal(s.plan[T][0].g, 'evidence-new'); assert.equal(s.notes['evidence-new'], SAVED.notes.evidence); assert.equal(s.interest.evidence, undefined); assert.deepEqual(lacks(s, s, X), []); assert.deepEqual(S.renamed([{ g: 'evidence', u: 1 }, { g: 'evidence-new' }, { custom: 'x' }], (g) => X.group.get(g)?.id), [{ g: 'evidence-new' }, { custom: 'x' }]);
  const both = S.migrate({ v: 1, notes: { evidence: 'old', 'evidence-new': 'new' } }); assert.equal(today(both, X).notes['evidence-new'], 'new\n\nold');
  await nameAll(X, [...idsOf(s), 'law-of-the-moon', undefined]); assert.equal(X.old.get('law-of-the-moon').title, 'Law of the Moon');
});
