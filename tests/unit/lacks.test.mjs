// What a copy lacks is named, and a clinic or a yearlong course is one thing everywhere.
import test from 'node:test'; import assert from 'node:assert/strict'; import { readFile } from 'node:fs/promises';
import { sumOf } from '../../site/js/lib/copied.js'; import { indexCore } from '../../site/js/lib/data.js'; import { migrate } from '../../site/js/lib/store.js'; import { lacks } from '../../site/js/lib/lacks.js'; import { halfOf, fullName, titleOf } from '../../site/js/lib/planops.js'; import { audit } from '../../site/js/lib/requirements.js'; import { byWhat } from '../../site/js/components/reqs.js'; import { holds } from '../../site/js/views/mydata.js';
const D = indexCore(JSON.parse(await readFile(new URL('../fixtures/core.json', import.meta.url), 'utf8'))), N = D.next;
const S = (x = {}) => migrate({ v: 1, profile: { start: '202603', grad: '202901' }, ...x }), L = (...l) => ({ [N]: { active: 0, list: ['A', 'B', 'C'].map((name, i) => ({ name, picks: l[i] ?? [] })) } });
const SEM = 'worker-and-immigrant-rights-advocacy-clinic-seminar', FIELD = 'worker-and-immigrant-rights-advocacy-fieldwork', CLINIC = 'Worker and Immigrant Rights Advocacy Clinic';
test('what would go is named with its place, once for a clinic and once for a yearlong course', () => {
  const both = [{ g: SEM }, { g: FIELD }], a = S({ plan: { 202703: [{ g: 'evidence' }], 202801: both, 202803: both }, notes: { evidence: 'x' } });
  assert.deepEqual(lacks(a, S(), D), ['Evidence (Fall 2027)', `${CLINIC} (Spring 2028)`, 'your note on Evidence']); assert.deepEqual(lacks(S(), a, D), []); assert.deepEqual(lacks(a, a, D), []); assert.match(holds(a, D), /^2 courses planned for later/);
  assert.deepEqual(lacks(S({ plan: { 202703: [{ g: 'evidence' }] } }), S({ plan: { 202803: [{ g: 'evidence' }] } }), D), ['Evidence (Fall 2027)']);
  assert.deepEqual(lacks(S({ plan: { 202703: [{ g: 'evidence', prof: 'A B' }] } }), S({ plan: { 202703: [{ g: 'evidence' }] } }), D), ['your professor, units or grading for Evidence']);
  const want = S({ interest: { [SEM]: 'want', [FIELD]: 'want' } }); assert.deepEqual(lacks(want, S(), D), [`${CLINIC} (Want to take, any spring)`]); assert.match(holds(want, D), /^1 course on/);
});
test('schedules: a class by name, and a schedule that is only put together differently', () => {
  const [x, y] = D.offerings.filter((o) => o.t === N && !o.pair && !o.hid && D.byTerm.get(N).filter((z) => z.g === o.g).length === 1); assert.deepEqual(lacks(S({ sched: L([x.crn, y.crn]) }), S({ sched: L([x.crn]) }), D), [`${y.title} (Spring 2027)`]);
  assert.deepEqual(lacks(S({ sched: L([x.crn, y.crn], [x.crn]) }), S({ sched: L([x.crn, y.crn]) }), D), ['Schedule B']);
});
test('both halves of every clinic have one name, also where the catalog names them differently', () => {
  for (const g of D.groups) { const o = halfOf(g.id, D); if (o) assert.equal(fullName(g, D), fullName(o, D)); } assert.equal(titleOf({ g: FIELD }, D), `${CLINIC}: Fieldwork`);
  const a = audit(S({ plan: { 202801: [{ g: SEM }, { g: FIELD }] } }), D); for (const i of a.items) assert.ok(byWhat(i).split(CLINIC.replace(' Clinic', '')).length <= 2, `${i.id}: ${byWhat(i)}`);
});
test('a copy that knows what was taken is not the same as one that still asks', () => {
  const at = '202603', yes = S({ plan: { [at]: [{ g: 'evidence' }] } }), asks = S({ plan: { [at]: [{ g: 'evidence', ask: 1 }] } }), cf = S({ plan: { [at]: [{ g: 'evidence', gr: 'cf' }] } });
  assert.notEqual(sumOf(yes), sumOf(asks)); assert.deepEqual([lacks(yes, asks, D), lacks(asks, yes, D)], [['your answer that you took Evidence'], []]); assert.notEqual(sumOf(yes), sumOf(cf)); assert.deepEqual(lacks(cf, yes, D), ['your professor, units or grading for Evidence']);
});
