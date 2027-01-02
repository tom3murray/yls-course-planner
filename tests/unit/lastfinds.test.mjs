// What two testers found by pressing every control on January 2, 2027.
import './known.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { indexCore } from '../../site/js/lib/data.js';
import { audit } from '../../site/js/lib/requirements.js';
import { examIssues } from '../../site/js/lib/schedule.js';
import * as S from '../../site/js/lib/store.js';
const D = indexCore(JSON.parse(readFileSync(new URL('../fixtures/core.json', import.meta.url))));

test('research continued into a second term is one paper, finished with its last part, and never "does not count" beside itself', () => {
  const own = (t, u, title = 'Tax paper') => ({ g: null, custom: title, kind: 'research', u, tag: 'saw' }), plan = (a, b, other) => S.migrate({ v: 1, profile: { start: '202503', grad: '202801' }, plan: { 202701: [own('202701', a)], 202703: [own('202703', b, other)] } });
  const due = (s) => audit(s, D).items.find((i) => i.id === 'writingdeadline');
  for (const [a, b] of [[3, 1], [3, 3], [2, 2], [1, 2]]) assert.equal(due(plan(a, b)).status, 'short', `${a} and ${b} units: ${due(plan(a, b)).text}`);
  assert.doesNotMatch(audit(plan(3, 1), D).items.find((i) => i.id === 'saw').text, /does not count/);
});
test('an exam of a kind in new words keeps its hour, and one without a fixed start still has none', () => {
  const o = (id, ex) => ({ id, crn: id, t: '202701', title: id, ev: 'Exam Required', ex: { s: '2027-05-10', at: 540, ...ex } }), k = (x, y) => examIssues([o('a', x), o('b', y)]).map((i) => i.k);
  assert.deepEqual(k({ k: 'SE', d: 'In-Person Something' }, { k: 'SE', d: 'Scheduled' }), ['overlap']); assert.deepEqual(k({ k: 'SD', d: 'Scheduled One-Day' }, { k: 'SE', d: 'Scheduled' }), ['sameday']); assert.deepEqual(k({ k: 'OR', d: 'Talk' }, { k: 'SE', d: 'Scheduled' }), ['sameday']);
});
test('Undo in a plan that was typed in leaves its finished terms as taken', () => {
  S.useCatalog(D); S.replace?.(S.migrate({ v: 1, profile: { start: '202503', grad: '202801' } }));
  S.update('import', (s) => { s.profile = { start: '202503', grad: '202801' }; s.plan['202603'] = [{ g: 'evidence' }, { g: 'immigration-law' }]; delete s.sched['202603']; });
  S.useCatalog(D); const asked = () => S.get().plan['202603'].filter((e) => e.ask).length; assert.equal(asked(), 0);
  const undo = S.update('plan', (s) => { (s.sched['202603'] ??= S.schedOf('202603', s)).done = 1; s.plan['202603'] = s.plan['202603'].slice(1); }); undo(); S.useCatalog(D); assert.equal(asked(), 0); assert.equal(S.get().plan['202603'].length, 2);
});
