import test from 'node:test';
import assert from 'node:assert/strict';
import { encodeShare, decodeShare, sanitizeState, makeBackup, readBackup } from '../../site/js/lib/share.js';
import { blank } from '../../site/js/lib/store.js';

test('schedule link round trip', async () => {
  const o = { kind: 'schedule', term: '202701', crns: ['22242', '26179'], name: 'A' };
  const s = await encodeShare(o);
  assert.match(s, /^[01][\w-]+$/);
  assert.deepEqual(await decodeShare(s), o);
});
test('plan link round trip drops private fields', async () => {
  const o = { kind: 'plan', start: '202603', grad: '202901', plan: { 202701: [{ g: 'evidence', crn: '22242', note: 'secret' }, { custom: 'Externship', u: 3 }] }, notes: { evidence: 'secret' } };
  const d = await decodeShare(await encodeShare(o));
  assert.deepEqual(d.plan['202701'], [{ g: 'evidence', crn: '22242' }, { u: 3, custom: 'Externship' }]);
  assert.ok(!JSON.stringify(d).includes('secret'));
});
test('a plan link keeps the professor someone hopes for', async () => {
  const plan = { 202703: [{ g: 'evidence', prof: 'A. Teacher' }] };
  assert.deepEqual((await decodeShare(await encodeShare({ kind: 'plan', start: '202603', grad: '202901', plan }))).plan, plan);
});
test('bad links decode to null', async () => {
  const raw = (v) => '0' + Buffer.from(JSON.stringify(v)).toString('base64url');
  for (const s of ['', 'x', '1abc', '0!!', raw(['s', 'nope', ['22242']]), raw(['s', '202701', ['<b>']]), raw(['p', 0, 0, {}]), raw({}), '0' + 'A'.repeat(200000)]) assert.equal(await decodeShare(s), null);
});
test('backup round trip and sanitising', () => {
  const s = blank(); s.notes.evidence = 'hi'; s.plan['202701'] = [{ g: 'evidence' }];
  assert.deepEqual(readBackup(makeBackup(s)).state, s);
  assert.equal(readBackup('{}'), null);
  const dirty = sanitizeState(JSON.parse('{"v":1,"prefs":{"__proto__":{"x":1}},"interest":{"a":"bad"},"sched":{"202701":{"active":9,"list":[{"picks":["1","22242"]}]}}}'));
  assert.equal(dirty.prefs.x, undefined);
  assert.deepEqual(dirty.interest, {});
  assert.equal(dirty.sched['202701'].active, 0);
  assert.deepEqual(dirty.sched['202701'].list[0].picks, ['22242']);
});

test('backups keep alternative plans, terms away, earlier credit and the plan name', async () => {
  const { sanitizeState, encodeShare, decodeShare } = await import('../../site/js/lib/share.js');
  const a = { 202701: [{ g: 'torts' }] }, b = { 202703: [{ g: 'tax' }] };
  const s = sanitizeState({ v: 1, profile: { away: ['202703', 'x'], credit: { units: 4, crim: true } }, plan: b, plans: { active: 1, list: [{ name: 'One', plan: a }, { name: 'Two', plan: b }] } });
  assert.deepEqual(s.profile.away, ['202703']);
  assert.deepEqual(s.profile.credit, { units: 4, crim: true });
  assert.equal(s.plans.list[1].plan, s.plan);
  assert.deepEqual(s.plans.list[0].plan, a);
  assert.equal((await decodeShare(await encodeShare({ kind: 'plan', plan: b, name: 'Two' }))).name, 'Two');
});
