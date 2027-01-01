// A term away, units of electives not chosen yet, and the notice at the moment a limit breaks: one answer from every page.
import test from 'node:test'; import assert from 'node:assert/strict'; import { readFile } from 'node:fs/promises';
let raw = null; Object.defineProperty(globalThis, 'localStorage', { configurable: true, value: { getItem: () => raw, setItem: (k, v) => { raw = v; } } }); globalThis.dispatchEvent ??= () => true;
const { indexCore } = await import('../../site/js/lib/data.js'); const S = await import('../../site/js/lib/store.js'); const N = await import('../../site/js/lib/nextterm.js'); const P = await import('../../site/js/lib/planops.js');
const { saveDates } = await import('../../site/js/components/dates.js'); const { reopened, reqsView } = await import('../../site/js/components/reqs.js'); const { ownMatches, UNDECIDED } = await import('../../site/js/lib/own.js');
const D = indexCore(JSON.parse(await readFile(new URL('../../site/data/core.json', import.meta.url), 'utf8'))), LATER = [1, 2, 3, 4].map((n) => P.addTerms(D.next, n)), [A, , C] = LATER;
const START = P.classChoices(D.next)[0], own = (u, kind, custom = kind) => ({ g: null, custom, kind, u }), hold = (u) => own(u, 'class', UNDECIDED), me = (plan = {}) => ({ ...S.blank(), profile: { start: START.start, grad: START.grad, joint: false }, plan });
const begin = (plan) => { S.replaceAll(me(plan)); S.useCatalog(D); }, units = (t) => P.totalUnits(S.get().plan[t], t, D), items = (s) => reqsView(s, D).items, says = (a, b) => reopened(items(me(a)), items(me(b)));

test('whatever is added to a later term takes its units from the electives, and two of them are one', () => {
  for (const add of [{ g: 'evidence' }, own(3, 'research'), own(12, 'field')]) { begin({ [A]: [hold(14)] }); S.update('plan', (s) => N.edit(s, A, D, (l) => { l.push(add); })); assert.equal(units(A), 14, JSON.stringify(add)); }
  begin({ [A]: [hold(4)] }); S.update('plan', (s) => N.edit(s, A, D, (l) => { l.push(own(12, 'field')); })); assert.deepEqual(S.get().plan[A].map((e) => e.custom), ['field'], 'nothing is left of them');
  begin({ [A]: [hold(5), { g: 'evidence' }] }); S.update('plan', (s) => N.edit(s, A, D, (l) => { l.push(hold(3)); })); assert.deepEqual(S.get().plan[A].filter((e) => !e.g).map((e) => e.u), [8]);
  S.update('plan', (s) => N.edit(s, A, D, (l) => { l[0].u = 6; })); assert.equal(S.get().plan[A][0].u, 6, 'the student can change them'); S.update('plan', (s) => N.edit(s, A, D, (l) => { l.splice(1, 1); })); assert.equal(S.get().plan[A][0].u, 6, 'taking a class out leaves them');
});
test('electives not chosen yet count no more once their term is next', () => {
  const s = me({ [D.next]: [hold(14), own(1, 'student')] }); assert.deepEqual(P.effectiveTerm(s, D.next, D).entries.map((e) => e.custom), ['student']);
});
test('a term away: what stood there waits in Want to take, yearlong courses in one piece, and Undo brings all back', () => {
  const g = D.groups.find((x) => x.yl && !P.halfOf(x.id, D) && (x.yl.from ?? 'fall') === (C.endsWith('03') ? 'fall' : 'spring')); begin({ [C]: [{ g: 'evidence' }, hold(6)] });
  if (g) S.update('plan', P.together(D, (s) => N.edit(s, C, D, (l) => { l.push({ g: g.id, start: 1 }); }), N.edit)); const was = structuredClone(S.get().plan);
  const undo = saveDates({ D, store: S }, { start: START.start, grad: P.addTerms(START.grad, 1), away: [C] }), s = S.get(), room = P.roomOf(s, D).map((e) => e.g ?? e.custom);
  assert.ok(room.includes('evidence')); assert.ok(!room.includes(UNDECIDED)); if (g) { assert.equal(room.filter((x) => x === g.id).length, 1); assert.ok(!Object.entries(s.plan).some(([t, l]) => t > D.next && l.some((e) => e.g === g.id))); }
  assert.equal(items(s).find((i) => i.id === 'terms').planned + items(s).find((i) => i.id === 'terms').have, 6); undo(); assert.deepEqual(S.get().plan, was); assert.equal(P.roomOf(S.get(), D).length, 0);
});
test('a search for a term away leads to it', () => { for (const q of ['semester away', 'term away', 'away', 'abroad', 'study abroad', 'leave of absence']) assert.deepEqual(ownMatches(q).map((x) => x.kind), ['away'], q); });
test('a change that breaks the credit/fail allowance or a limit says so, once, and only then', () => {
  const field = (u) => ({ [C]: [own(u, 'field')] }); assert.doesNotMatch(says(field(3), field(15)), /credit\/fail/); assert.match(says(field(12), field(16)), /1 credit\/fail unit too many\. At least 51 units must be graded\./);
  assert.match(says(field(16), { ...field(16), [A]: [own(2, 'reading')] }), /3 credit\/fail units too many/); assert.doesNotMatch(says(field(17), field(16)), /credit\/fail/, 'better than before');
  assert.match(says({ [A]: [own(4, 'group')] }, { [A]: [own(5, 'group')] }), /Only 4 count toward the 83/); assert.doesNotMatch(says({ [A]: [own(5, 'group')] }, { [A]: [own(5, 'group'), { g: 'evidence' }] }), /Only 4 count/);
});
