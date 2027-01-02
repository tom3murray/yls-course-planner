// Many classes posted at once are one entry. A student whose planned course is among them is told all the same.
import test from 'node:test'; import assert from 'node:assert/strict'; import { readFileSync } from 'node:fs';
const D_ = JSON.parse(readFileSync(new URL('../fixtures/core.json', import.meta.url), 'utf8')); let entries = []; globalThis.fetch = async () => new Response(JSON.stringify({ logAt: null, entries }));
const { indexCore } = await import('../../site/js/lib/data.js'); const { diffTerm } = await import('../../scripts/diff.mjs'); const { publishedChanges } = await import('../../scripts/changes.mjs'); const C = await import('../../site/js/lib/changes.js'); const { inShort } = await import('../../site/js/lib/changelist.js'); const { blank } = await import('../../site/js/lib/store.js'); const { halfOf } = await import('../../site/js/lib/planops.js');
const D = indexCore(D_), T = D.next, here = D.offerings.filter((o) => o.t === T), at = '2026-12-20T12:00:00.000Z';
const course = (o) => ({ crn: o.crn, title: o.title, status: 2, instructors: o.prof.join(', '), meets: [], reqs: [], uLo: 3, uHi: 3, desc: '' }), term = (l) => ({ term: T, label: 'Spring 2027', courses: l.map(course), exams: [] });
const few = here.slice(0, 20), rest = here.slice(20), mine = rest.find((o) => o.title === 'Evidence') ?? rest.find((o) => !halfOf(o.g, D)), clinic = rest.find((o) => halfOf(o.g, D) && rest.some((x) => x.g === halfOf(o.g, D).id));
const own = diffTerm(term(few), term(here), at), list = (yls, l = own) => publishedChanges({ own: l, yls, raws: [term(here)], next: T }), me = (more = {}) => ({ ...blank(), ...more });
const log = rest.map((o) => ({ at, got: at, t: T, crn: o.crn, title: o.title, act: 'added', what: 'Course Status' }));

test('our comparison and the school’s own log both remember which classes came at once', () => {
  for (const l of [list([]), list(log, [])]) { assert.equal(l.length, 1); assert.equal(l[0].field, 'term'); assert.deepEqual(new Set(l[0].crns), new Set(rest.map((o) => o.crn))); }
});
test('a planned course among them stands by itself and is counted, a class of nobody’s is not', async () => {
  for (const [s, why] of [[me({ plan: { [T]: [{ g: mine.g }] } }), 'plan'], [me({ interest: { [mine.g]: 'high' } }), 'interest'], [me({ sched: { [T]: { active: 0, list: [{ name: 'A', picks: [mine.crn] }] } } }), 'pick']]) {
    entries = list([]); const l = C.withMine(entries, s, D), x = l.filter((e) => e.crn); assert.deepEqual([...new Set(x.map((e) => e.g))], [mine.g], why); assert.equal(C.matcher(s, D)(x.find((e) => e.crn === mine.crn)), why); assert.equal(l.length, x.length + 1);
  }
  assert.equal(C.withMine(list([]), me(), D).length, 1); assert.equal(C.withMine([{ at, t: T, title: 'x', kind: 'added', field: 'term', now: '45 more sections' }], me(), D).length, 1, 'an entry from before');
  const twice = [{ at, t: T, crn: mine.crn, g: mine.g, title: mine.title, kind: 'added' }, ...list([])]; assert.equal(C.withMine(twice, me({ plan: { [T]: [{ g: mine.g }] } }), D).filter((e) => e.crn === mine.crn).length, 1);
});
test('the number on the tab says it, and a clinic is one', async () => {
  entries = list([]); const n = (s) => C.newForMe(D, { get: () => s }), seen = { prefs: { ...blank().prefs, changes: { seen: '2026-12-10T00:00:00.000Z' } } }, sections = new Set(rest.filter((o) => o.g === mine.g).map((o) => o.crn)).size;
  assert.equal(await n(me({ ...seen, plan: { [T]: [{ g: mine.g }] } })), sections); assert.equal(await n(me(seen)), 0);
  if (clinic) assert.equal(await n(me({ ...seen, plan: { [T]: [{ g: clinic.g }, { g: halfOf(clinic.g, D).id }] } })), 1);
});
test('the short line counts the classes, not the entry', () => { assert.equal(inShort(list([])), `${rest.length} added`); const l = C.withMine(list([]), me({ sched: { [T]: { active: 0, list: [{ name: 'A', picks: [mine.crn] }] } } }), D), own = l.filter((e) => e.crn).length; assert.equal(inShort(l.filter((e) => !e.crn)), `${rest.length - own} added`); });
