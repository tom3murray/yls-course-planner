// What a title that was wrong for a while, or that another topic took, leaves behind: nothing. The real reader, build and data check run on a stand-in catalog.
import test from 'node:test'; import assert from 'node:assert/strict'; import { readFile } from 'node:fs/promises';
import { world, copy, T } from '../chaos/world.mjs';
import { namesOf } from '../../scraper/fields.mjs'; import { people } from '../../scripts/diff.mjs';
const aliasesOf = async (w) => JSON.parse(await readFile(w.at('data/aliases.json'), 'utf8').catch(() => '{}')), idOf = (r, crn) => r.core.offerings.find((o) => o.t === T && o.crn === crn)?.g, set = (d, crn, x) => { Object.assign(d[T].courses.find((c) => c.crn === crn), x); return d; };

test('a wrong title that was accepted and then corrected merges no two courses, in any order of readings', async (t) => {
  const d = copy(), had = new Map(); for (const c of d[T].courses) had.set(c.title, (had.get(c.title) ?? 0) + 1); const old = new Set(Object.entries(d).filter(([k]) => k !== T).flatMap(([, x]) => x.courses.map((c) => c.title))), c = d[T].courses.find((x) => x.status === 2 && !old.has(x.title) && had.get(x.title) === 1);
  assert.ok(c, 'a course that only this term lists'); const other = d[T].courses.find((x) => x.crn !== c.crn && old.has(x.title) && x.num !== c.num).title; assert.ok(other);
  for (const wrong of ['A Title of Mistake', other]) {
    const w = await world(); t.after(() => w.end()); const first = await w.read(copy()); assert.ok(!first.crash, first.out); const before = await aliasesOf(w), own = idOf(first, c.crn);
    const odd = await w.read(set(copy(), c.crn, { title: wrong })); assert.ok(!odd.crash, odd.out); const back = await w.read(copy()); assert.ok(!back.crash, back.out);
    assert.equal(idOf(back, c.crn), own, wrong); assert.deepEqual(await aliasesOf(w), { ...before, ...(wrong === other ? {} : { 'a-title-of-mistake': own }) }, `${wrong}: only the way back is left of it, for plans that were opened meanwhile`); const groups = (r) => r.core.offerings.map((o) => `${o.t}-${o.crn} ${o.g}`).sort(); assert.deepEqual(groups(back), groups(first));
  }
});
test('a real course that later takes a title that was once a mistake is its own course', async (t) => {
  const c = copy()[T].courses.find((x) => x.status === 2 && copy()[T].courses.filter((y) => y.title === x.title).length === 1), w = await world(); t.after(() => w.end()); await w.read(copy()); await w.read(set(copy(), c.crn, { title: 'A Title of Mistake' })); const back = await w.read(copy()), own = idOf(back, c.crn); assert.equal((await aliasesOf(w))['a-title-of-mistake'], own);
  const d = copy(), other = d[T].courses.find((x) => x.status === 2 && x.num !== c.num && x.crn !== c.crn); d[T].courses.push({ ...other, crn: '29998', num: '29998', title: 'A Title of Mistake', instructors: 'Zoe Zed', desc: 'Another subject.' }); const r = await w.read(d); assert.ok(!r.crash, r.out);
  assert.equal(idOf(r, '29998'), 'a-title-of-mistake'); assert.equal(idOf(r, c.crn), own); assert.ok(!Object.hasOwn(await aliasesOf(w), 'a-title-of-mistake'));
});
test('another topic in the place of a course takes none of its history', async (t) => {
  const d = copy(), old = Object.entries(d).filter(([k]) => k !== T).flatMap(([, x]) => x.courses.map((c) => c.title)), c = d[T].courses.find((x) => x.status === 2 && old.includes(x.title) && d[T].courses.filter((y) => y.title === x.title).length === 1);
  const w = await world(); t.after(() => w.end()); const first = await w.read(copy()), r = await w.read(set(copy(), c.crn, { title: 'The Law of Space Commerce', num: '29999' })); assert.ok(!r.crash, r.out);
  const g = idOf(first, c.crn); assert.equal(idOf(r, c.crn), 'law-of-space-commerce'); assert.ok(r.core.offerings.some((o) => o.t !== T && o.g === g), 'the earlier classes stay where they were'); assert.ok(!r.core.groups.find((x) => x.id === 'law-of-space-commerce').aliases);
});
test('"Jr." stays with its name, degrees are left out, and Staff and TBA are nobody', () => {
  for (const [x, l] of [['Thurgood K. Hale, Jr.', ['Thurgood K. Hale, Jr.']], ['John Doe, Jr., and Jane Roe', ['John Doe, Jr.', 'Jane Roe']], ['Ann Lee, J.D., Robert Díaz, Ph.D., and Mei-Ling O’Hara, LL.M.', ['Ann Lee', 'Robert Díaz', 'Mei-Ling O’Hara']], ['Staff', []], ['TBA', []], ['Ann Lee and Staff', ['Ann Lee']], ['Yo-Yo Ma and Bo Ba', ['Yo-Yo Ma', 'Bo Ba']], ['', []]]) { assert.deepEqual(people(x), l, x); assert.deepEqual(people(namesOf(x) ?? ''), l, x); }
});
