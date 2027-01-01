// Whatever a student can save travels whole: as a backup file, as a link to their other device, and in a shared plan or schedule.
// Random students are built by the site's own functions, so that a new field is covered as soon as a page writes it.
import test from 'node:test'; import assert from 'node:assert/strict'; import { readFile } from 'node:fs/promises';
const box = new Map(); globalThis.localStorage = { getItem: (k) => box.get(k) ?? null, setItem: (k, v) => box.set(k, String(v)), removeItem: (k) => box.delete(k) };
const S = await import('../../site/js/lib/store.js'), P = await import('../../site/js/lib/planops.js'), N = await import('../../site/js/lib/nextterm.js'), V = await import('../../site/js/lib/plans.js'), R = await import('../../site/js/lib/results.js'), { setBlackLetter } = await import('../../site/js/lib/blackletter.js'), { indexCore } = await import('../../site/js/lib/data.js'), { saveDates } = await import('../../site/js/components/dates.js');
const { encodeShare, decodeShare, makeBackup, readBackup } = await import('../../site/js/lib/share.js'), { sumOf, today } = await import('../../site/js/lib/copied.js'), { lacks } = await import('../../site/js/lib/lacks.js'), { holds } = await import('../../site/js/views/mydata.js');
const D = indexCore(JSON.parse(await readFile(new URL('../fixtures/core.json', import.meta.url), 'utf8'))), T = D.next, offers = D.byTerm.get(T).filter((o) => !o.hid), store = S;
const plain = (x) => JSON.parse(JSON.stringify(x)), text = (s) => { const { plan, plans, ...x } = plain(s); return { ...x, plan, active: plans.active, list: plans.list.map((p, i) => ({ ...p, plan: i === plans.active ? plan : p.plan })) }; };
const dice = (n) => () => (n = (n * 48271) % 2147483647) / 2147483647;

/** A student after `steps` random actions of the pages. */
function student(seed, steps = 40) {
  const r = dice(seed * 7919 + 1), pick = (l) => l[Math.floor(r() * l.length)], word = () => pick(['Ask around', 'é, 漢字 and “quotes”', '<b>x</b>', 'x'.repeat(200), '🙂 line\nline']);
  box.clear(); S.replaceAll(S.blank()); S.useCatalog(D); const start = pick(['202303', '202403', '202503', '202603']), later = () => pick(['202703', '202801', '202803', '202901']);
  saveDates({ D, store }, { start, grad: P.addTerms(start, 5), joint: r() < 0.3, away: r() < 0.3 ? ['202803'] : [], transfer: r() < 0.2, credit: r() < 0.5 ? { units: 12, graded: 9, crim: true, asOf: '202603' } : {} });
  const own = () => ({ g: null, custom: pick(['Supervised paper', 'Moot court', 'Ünïcode work']) + Math.floor(r() * 99), kind: pick(Object.keys(P.KINDS)), u: pick([0.5, 1, 3, 12]), ...(r() < 0.5 && { prof: 'A. Mentor' }), ...(r() < 0.3 && { tag: pick(['saw', 'sp', 'pr', 'exp']) }), ...(r() < 0.3 && { gr: pick(['g', 'cf']) }) });
  const act = [
    () => S.togglePick(T, pick(offers).crn, Math.floor(r() * 3)), () => S.togglePick(T, pick(offers).crn), () => S.setActive(T, Math.floor(r() * 3)), () => S.setNote(pick(D.groups).id, word()),
    () => S.update('plan', P.together(D, (s) => N.edit(s, later(), D, (l) => { const g = pick(D.groups).id; if (!l.some((e) => e.g === g)) l.push({ g, ...(r() < 0.3 && { prof: 'B. Teacher' }), ...(r() < 0.2 && { u: 4 }), ...(r() < 0.1 && { tag: 'saw' }) }); }), N.edit)),
    () => S.update('plan', (s) => N.edit(s, pick([T, later()]), D, (l) => { l.push(own()); })), () => P.addToWant(pick(D.groups).id, pick(P.SEASONS)), () => S.update('plan', (s) => P.editRoom(s, D, (l) => P.putIn(l, own(), pick(P.SEASONS)))),
    () => { const c = pick(S.picksOf(T)); if (c) S.update('schedule', (s) => R.setResult(s, D, D.offering.get(`${T}-${c}`), pick(['in', 'wait', 'out', null]))); }, () => { const c = pick(S.picksOf(T)); if (c) S.update('schedule', (s) => R.replace(s, D, D.offering.get(`${T}-${c}`), [pick(offers)])); },
    () => S.update('schedule', (s) => { const l = (s.sched[T] ??= S.schedOf(T, s)).list[1]; l.name = pick(['Early', 'B', 'Lighter term']); l.open = true; if (l.picks[0]) { l.paper = [l.picks[0]]; l.backup = { [l.picks[0]]: pick(offers).crn }; } }),
    () => V.addPlan(pick(['', 'Tax', 'A very long name for a plan of forty']), null), () => V.setActivePlan(Math.floor(r() * 6)), () => V.renamePlan(0, 'First idea'), () => setBlackLetter(S, pick(D.groups).id, r() < 0.5), () => S.update('plan', (s) => { s.interest[pick(D.groups).id] = 'no'; }),
    () => S.update('share', (s) => { ((s.prefs.share ??= {}).dates ??= {})['202703'] = { start: '2027-08-30', end: '2027-12-10' }; }), () => S.update('units', (s) => N.edit(s, T, D, (l) => { const e = l.find((x) => x.crn && D.offering.get(`${T}-${x.crn}`)?.u2); if (e) e.u = D.offering.get(`${T}-${e.crn}`).u2; })),
  ];
  for (let i = 0; i < steps; i++) pick(act)(); return S.get();
}
const SEEDS = Array.from({ length: 60 }, (_, i) => i + 1);
test('a backup file and a device link bring back every saved thing, for any student', async () => {
  for (const seed of SEEDS) {
    const s = student(seed), file = readBackup(makeBackup(s, new Date(), 1.8e12)), link = await decodeShare(await encodeShare({ kind: 'backup', state: s, at: 1.8e12 }));
    for (const [how, x] of [['file', file], ['link', link]]) { assert.ok(x?.state, `${how} ${seed}`); assert.equal(x.at, 1.8e12); assert.deepEqual(text(S.migrate(x.state)), text(s), `${how}, student ${seed}`); assert.equal(sumOf(S.migrate(x.state)), sumOf(s)); assert.deepEqual(lacks(s, S.migrate(x.state), D), []); }
    const now = plain(s); S.replaceAll(today(S.migrate(file.state), D)); assert.deepEqual(text(S.get()), text(now), `loading it gives the same student ${seed}`);
  }
});
test('sizes beyond any usual student still travel whole', async () => {
  const s = student(5); S.update('plan', (x) => { x.notes.evidence = 'long '.repeat(4000); for (let y = 2030; y < 2050; y++) x.plan[y + '03'] = Array.from({ length: 30 }, (_, i) => ({ g: null, custom: `Work ${i} ` + 'w'.repeat(150), prof: 'p'.repeat(100), u: 40 })); for (const g of D.groups) { x.notes[g.id] ??= g.title; } x.prefs.list = Array.from({ length: 900 }, (_, i) => i); x.prefs.deep = { a: { b: { c: { d: { e: { f: { g: { h: [1] } } } } } } } }; });
  for (const x of [readBackup(makeBackup(s)), await decodeShare(await encodeShare({ kind: 'backup', state: s }))]) assert.deepEqual(text(S.migrate(x.state)), text(s));
});
test('fields and choices of a later version come back from a copy, at every level, and nothing that is not plain data does', () => {
  const s = text(student(3)), raw = plain({ v: 1, ...S.blank(), ...s, plans: { active: 0, list: s.list, later: 1 } }), e = { g: 'evidence', later: { x: [1] }, tag: 'newtag', kind: 'newkind', gr: 'hp' };
  raw.later = { deep: [{ a: 1 }] }; raw.profile.later = 'x'; raw.sched[T] = { active: 0, later: 2, list: [{ name: 'A', picks: [offers[0].crn], later: 3 }] }; raw.plan['202703'] = [e]; raw.plans.list[0].plan = raw.plan; raw.plans.list[0].later = 4; raw.bids[T] = { later: 5 };
  const got = readBackup(makeBackup(raw)).state;
  assert.deepEqual(got.later, raw.later); assert.equal(got.profile.later, 'x'); assert.equal(got.sched[T].later, 2); assert.equal(got.sched[T].list[0].later, 3); assert.deepEqual(got.plan['202703'], [e]); assert.equal(got.bids[T].later, 5);
  const bad = readBackup(JSON.stringify({ app: 'yls-course-planner', format: 2, state: JSON.parse('{"v":1,"__proto__":{"x":1},"plan":{"202703":[{"g":"a","u":"<b>","custom":{"a":1},"prof":[],"kind":{"x":1},"constructor":1},{"g":"__proto__"},5]}}') })).state;
  assert.equal(bad.x, undefined); assert.deepEqual(bad.plan['202703'], [{ g: 'a' }]);
});
test('a shared plan and a shared schedule show every course as the sender has it, for any student', async () => {
  const KEYS = ['g', 'crn', 'u', 'tag', 'gr', 'kind', 'custom', 'prof'], seen = (l) => l.map((e) => Object.fromEntries(KEYS.filter((k) => e[k] != null).map((k) => [k, e[k]])));
  for (const seed of SEEDS) {
    const s = student(seed), room = P.roomOf(s, D), plan = Object.fromEntries(Object.entries(s.plan).filter(([, l]) => l.length)), d = await decodeShare(await encodeShare({ kind: 'plan', start: s.profile.start, grad: s.profile.grad, plan: s.plan, profile: s.profile, room, name: 'Tax', by: 'Maya', on: '2027-01-01' }));
    assert.deepEqual(d.plan, Object.fromEntries(Object.entries(plan).map(([t, l]) => [t, seen(l)])), `student ${seed}`); assert.deepEqual(d.room ?? [], room.map((e) => ({ ...seen([e])[0], season: e.season }))); assert.deepEqual(d.profile?.credit ?? {}, s.profile.credit ?? {}); assert.deepEqual(d.profile?.away ?? [], s.profile.away ?? []); assert.equal(!!d.profile?.joint, s.profile.joint);
    const crns = S.picksOf(T); if (!crns.length) continue; const ids = Object.fromEntries(crns.map((c) => [c, D.offering.get(`${T}-${c}`).g])), o = { kind: 'schedule', term: T, crns: [...crns], name: 'A', ids, on: '2027-01-01' }; assert.deepEqual(await decodeShare(await encodeShare(o)), o);
  }
});
test('no student with something saved is told that their copy is empty', () => {
  for (const seed of SEEDS) assert.notEqual(holds(student(seed, 3), D), '');
});
