// A plan with a joint degree: each version keeps its own dates, the other school's units count in the term they come from, and what is said of the units still missing is true.
import test from 'node:test'; import assert from 'node:assert/strict'; import { readFile } from 'node:fs/promises';
let raw = null; Object.defineProperty(globalThis, 'localStorage', { configurable: true, value: { getItem: () => raw, setItem: (k, v) => { raw = v; } } }); globalThis.dispatchEvent ??= () => true;
const S = await import('../../site/js/lib/store.js'), V = await import('../../site/js/lib/plans.js'), P = await import('../../site/js/lib/planops.js'), { indexCore } = await import('../../site/js/lib/data.js'), { makeBackup, readBackup } = await import('../../site/js/lib/share.js'), { sumOf } = await import('../../site/js/lib/copied.js');
const { saveDates } = await import('../../site/js/components/dates.js'), { reqsView } = await import('../../site/js/components/reqs.js'), { planRows } = await import('../../site/js/components/compareplans.js'), { aim, coming, tight } = await import('../../site/js/lib/rules.js'), { audit } = await import('../../site/js/lib/requirements.js');
const D = indexCore(JSON.parse(await readFile(new URL('../fixtures/core.json', import.meta.url), 'utf8'))), ONE = { start: '202603', grad: '202901', joint: false, transfer: false, away: [] }, TWO = { ...ONE, grad: '203001', joint: true, away: ['202703', '202801'] };
const begin = (x = {}) => { S.replaceAll(S.migrate({ v: 1, profile: { start: '202603', grad: '202901' }, ...x })); S.useCatalog(D); }, dates = (p) => saveDates({ D, store: S }, p), now = () => { const { grad, joint, away = [] } = S.get().profile; return [grad, joint, away.join()]; }, A = ['202901', false, ''], B = ['203001', true, '202703,202801'];
const credit = (u) => ({ g: null, custom: P.JOINT, kind: 'outside', u }), me = (profile, plan = {}) => ({ ...S.blank(), profile, plan }), item = (s, id) => audit(s, D).items.find((i) => i.id === id);

test('each version keeps its own graduation, joint degree and terms away, also one saved before versions had dates', () => {
  begin(); V.addPlan(); dates(TWO); assert.deepEqual(now(), B); V.setActivePlan(0); assert.deepEqual(now(), A); const sum = sumOf(S.get()); V.setActivePlan(1); assert.deepEqual(now(), B); assert.equal(sumOf(S.get()), sum, 'looking is no change');
  const back = readBackup(makeBackup(S.get())).state; begin(); S.replaceAll(back); V.setActivePlan(0); assert.deepEqual(now(), A, 'a backup keeps both'); V.setActivePlan(1); assert.deepEqual(now(), B);
  begin({ profile: TWO, plans: { active: 0, list: [{ name: 'My plan', plan: null }, { name: 'Old', plan: { 202803: [{ g: 'evidence' }] } }] } }); const undo = dates(ONE); V.setActivePlan(1); assert.deepEqual(now(), B, 'it keeps what it had'); V.setActivePlan(0); undo(); assert.deepEqual(now(), B);
});
test('another first term moves every version, and a transfer leaves no version in a joint degree', () => {
  begin(); V.addPlan(); dates(TWO); V.setActivePlan(0); dates({ ...ONE, start: '202503', grad: '202801' }); V.setActivePlan(1); assert.equal(S.get().profile.grad, '202901'); assert.equal(S.get().profile.start, '202503');
  V.setActivePlan(0); dates({ start: '202603', grad: '202901', transfer: true, joint: false, away: [] }); V.setActivePlan(1); assert.equal(S.get().profile.joint, false);
});
test('Compare shows graduation, the terms away and the date of the first paper', () => {
  begin(); V.addPlan(); dates(TWO); S.update('plan', (s) => { s.plan['202703'] = [credit(12)]; }); const rows = planRows([0, 1].map(V.withPlan), D), by = (id) => rows.find((r) => r.id === id);
  assert.deepEqual(by('dates').cells.map((c) => c.lead), ['Spring 2029', 'Spring 2030']); assert.match(by('dates').cells[1].notes.join(), /At your other school: Fall 2027 and Spring 2028,First paper due by/); assert.equal(by('dates').same, false);
  assert.equal(by('202703').cells[1].lead, 'At your other school, 12 units'); assert.equal(by('203001').cells[0].lead, 'After graduation');
});
test('units from the other school count toward the total and the graded units, not as regular classes, and leave with the joint degree', () => {
  const a = me(TWO), b = me(TWO, { 202703: [credit(12)] }), n = (s, id) => { const i = item(s, id); return i.have + i.planned; };
  assert.equal(n(b, 'units') - n(a, 'units'), 12); assert.equal(n(b, 'graded') - n(a, 'graded'), 12); assert.equal(n(b, 'classroom'), n(a, 'classroom')); assert.equal(n(b, 'terms'), n(a, 'terms')); assert.equal(n(b, 'outside'), 12); assert.deepEqual(audit(b, D).terms.find((t) => t.code === '202703').warnings, []);
  assert.equal(n(me({ ...TWO, joint: false }, b.plan), 'units'), n(a, 'units'), 'a leave earns nothing'); begin({ profile: TWO, plan: b.plan }); dates(ONE); assert.ok(!Object.values(S.get().plan).flat().some((e) => e.custom === P.JOINT));
});
test('what a term should have, and whether what is missing fits, is one answer', () => {
  const s = me(ONE), a = audit(s, D), l = coming(s, D, a.terms); assert.deepEqual(aim(a.items[0], l), { lo: 13, text: '13 to 14' }); assert.equal(aim(null, l).text, 'at least 12'); assert.equal(aim({ need: 83, have: 80, planned: 0 }, l).text, 'at least 12');
  const four = [1, 2, 3, 4].map(() => ({ lo: 0, hi: 0 })), u = (have) => ({ need: 83, have, planned: 0 }); assert.equal(tight(u(19), four), ''); assert.equal(tight(u(17), four), 'Only 64 units fit in the terms you have left, at 16 each');
  assert.match(tight(u(17), four, 12), /so at least 2 must come from your other degree$/); assert.match(tight(u(0), four, 12), /your other degree can add at most 12$/); assert.equal(aim(u(0), four).text, '16');
  const short = me({ ...TWO, away: ['202703', '202801', '202803'] }); assert.match(reqsView(short, D).sum, /still needed.*\. Only 64 units fit in the terms you have left here, at 16 each, so at least 2 must come from your other degree\.$/);
  assert.match(reqsView(s, D).wait, /^Criminal Law, professional responsibility,? and experiential units can wait until Spring 2029\.$/); assert.equal(reqsView(me({ ...ONE, start: '202403', grad: '202701' }), D).wait, '');
});
