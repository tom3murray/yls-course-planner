// A course gets another name in the catalog. Every list of the student follows, also on the versions that are not on screen, and a copy that was up to date stays so.
import test from 'node:test'; import assert from 'node:assert/strict';
const kept = new Map(); globalThis.localStorage = { getItem: (k) => kept.get(k) ?? null, setItem: (k, v) => { kept.set(k, String(v)); }, removeItem: (k) => { kept.delete(k); } };
const S = await import('../../site/js/lib/store.js'), C = await import('../../site/js/lib/copied.js'); const { readFileSync } = await import('node:fs'); const { indexCore } = await import('../../site/js/lib/data.js');
const json = () => JSON.parse(readFileSync(new URL('../fixtures/core.json', import.meta.url))), core = json(), [a, b] = core.groups.map((g) => g.id).filter((id) => !core.groups.some((g) => g.was === id)).slice(0, 2);
const catalog = (to) => { const c = json(), g = c.groups.find((x) => x.id === a); if (to) { g.id = to; g.aliases = [...(g.aliases ?? []), a]; for (const o of Object.values(c.offerings ?? [])) if (o.g === a) o.g = to; } return indexCore(c); };
const want = (g) => ({ interest: { [g]: 'want', [b]: 'want' }, season: { [g]: 'fall', [b]: 'either' }, room: [{ g, prof: 'A' }, { g: b }] });
test('every list follows a renamed course, and the copy is still up to date', async () => {
  S.useCatalog(catalog()); const w = want(a); S.replaceAll({ ...S.blank(), plan: undefined, profile: { start: '202603', grad: '202901', joint: false }, interest: w.interest, notes: { [a]: 'n' }, prefs: { season: w.season, room: w.room, blackletter: { [a]: 1 } }, plans: { active: 0, list: [{ id: 'x', name: 'X', plan: { 202801: [{ g: a }] } }, { id: 'y', name: 'Y', plan: { 202703: [{ g: a, u: 2 }] }, want: want(a), seen: { [a]: '12345' } }] } });
  C.markCopy('file'); assert.equal(C.lastCopy().same, true); S.useCatalog(catalog('new-name')); await new Promise((ok) => setTimeout(ok, 50));
  const text = S.snap(); assert.ok(!text.includes(`"${a}"`), text); assert.deepEqual(JSON.parse(text).plans.list[1].want, want('new-name')); assert.deepEqual(JSON.parse(text).prefs.room, want('new-name').room); assert.equal(C.lastCopy().same, true, 'nothing was changed by the student');
  S.setNote(b, 'mine'); assert.equal(C.lastCopy().same, false); S.useCatalog(catalog('newer-name')); await new Promise((ok) => setTimeout(ok, 50)); assert.equal(C.lastCopy().same, false, 'a copy that lacks something still does');
});
