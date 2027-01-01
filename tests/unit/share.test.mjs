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
  const dirty = sanitizeState(JSON.parse('{"v":1,"prefs":{"__proto__":{"x":1}},"interest":{"a":5,"b":"later"},"sched":{"202701":{"active":9,"list":[{"picks":["1","22242"]}]}}}'));
  assert.equal(dirty.prefs.x, undefined);
  assert.deepEqual(dirty.interest, { b: 'later' }); // a mark of a later version stays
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
test('large schedules and terms arrive whole', async () => {
  const crns = Array.from({ length: 60 }, (_, i) => String(20000 + i)); assert.deepEqual((await decodeShare(await encodeShare({ kind: 'schedule', term: '202701', crns, name: 'A' })))?.crns, crns);
  const title = (t, i) => `${t} ${i} ` + Array.from({ length: 40 }, (_, k) => ((i * 7919 + k * 104729 + +t) % 46656).toString(36)).join(''), plan = Object.fromEntries(['202603', '202701', '202703', '202801', '202803', '202901', '202903', '203001'].map((t) => [t, Array.from({ length: 22 }, (_, i) => ({ u: 3, custom: title(t, i).slice(0, 100) }))]));
  const d = await decodeShare(await encodeShare({ kind: 'plan', plan })); assert.deepEqual(d?.plan, plan);
  const s = blank(); s.plan['202701'] = plan['202701']; s.sched['202701'] = { active: 0, list: [{ name: 'A', picks: crns }] }; const b = readBackup(makeBackup(s)).state; assert.equal(b.plan['202701'].length, 22); assert.deepEqual(b.sched['202701'].list[0].picks, crns);
});
test('a plan link carries what the degree checklist needs, and nothing private', async () => {
  const profile = { start: '202603', transfer: true, credit: { units: 28, graded: 20, crim: true, ccc: true, note: 'secret' }, away: ['202703', 'x'], email: 'secret' }, d = await decodeShare(await encodeShare({ kind: 'plan', start: '202603', grad: '202801', plan: { 202701: [{ g: 'evidence' }] }, profile, notes: { evidence: 'secret' } }));
  assert.deepEqual(d.profile, { transfer: true, away: ['202703'], credit: { units: 28, graded: 20, crim: true, ccc: true } }); assert.ok(!JSON.stringify(d).includes('secret')); assert.equal(d.name, undefined);
});
test('a shared plan carries the list If there is room in order, and an older link without one still opens', async () => {
  const room = [{ g: 'evidence', prof: 'A B' }, { custom: 'My paper', kind: 'research', u: 3 }], plan = { 202703: [{ g: 'antitrust' }] }, there = async (o) => decodeShare(await encodeShare({ kind: 'plan', start: '202603', grad: '202901', ...o }));
  assert.deepEqual((await there({ plan, room: [...room, null, { u: 2 }] })).room, room); assert.deepEqual((await there({ plan: {}, room })).room, room); assert.equal((await there({ plan })).room, undefined); assert.equal((await there({ plan, room, name: 'Tax', profile: { joint: true } })).profile.joint, true);
});
test('the sender’s name travels in the link, short and on one line, and links without one are unchanged', async () => {
  const sched = { kind: 'schedule', term: '202701', crns: ['12345'], name: 'A' }, plan = { kind: 'plan', start: '202603', grad: '202901', plan: { 202703: [{ g: 'evidence' }] } };
  for (const o of [sched, plan, { ...plan, room: [{ g: 'antitrust', season: 'fall' }] }, { ...plan, name: 'Tax', profile: { transfer: true } }]) {
    const was = await decodeShare(await encodeShare(o)), now = await decodeShare(await encodeShare({ ...o, by: '  Maya\n Ortiz ' })); assert.equal(now.by, 'Maya Ortiz'); delete now.by; assert.deepEqual(now, was); assert.equal('by' in was, false);
    assert.equal((await decodeShare(await encodeShare({ ...o, by: 'x'.repeat(99) }))).by.length, 40);
  }
});

test('a schedule link carries the units the sender chose, and a link without them reads as before', async () => {
  const o = { kind: 'schedule', term: '202701', crns: ['22242', '26179'], name: 'A', units: { 26179: 3 } };
  assert.deepEqual(await decodeShare(await encodeShare(o)), o); assert.deepEqual(await decodeShare(await encodeShare({ ...o, by: 'Maya' })), { ...o, by: 'Maya' });
  const { units, ...plain } = o; assert.deepEqual(await decodeShare(await encodeShare({ ...plain, units: {} })), plain);
  const made = (a) => '0' + Buffer.from(JSON.stringify(a)).toString('base64url');
  assert.deepEqual(await decodeShare(made(['s', '202701', ['22242', '26179'], 'A'])), plain, 'a link made before units were in it');
  for (const bad of [{ 11111: 3 }, { 26179: 'x' }, { 26179: -1 }, [3], 'x', null]) assert.deepEqual(await decodeShare(made(['s', '202701', ['22242', '26179'], 'A', '', bad])), plain, 'units that are not those of a class in the link are ignored');
});
test('a copy carries the time of its last change, and one from before still opens', async () => {
  const state = blank(), at = Date.now() - 1000; state.notes.evidence = 'hi';
  assert.equal((await decodeShare(await encodeShare({ kind: 'backup', state, at }))).at, at); assert.equal((await decodeShare(await encodeShare({ kind: 'backup', state }))).at, undefined);
  assert.equal(readBackup(makeBackup(state, new Date(), at)).at, at); const raw = '0' + Buffer.from(JSON.stringify(['b', state, 2, 'x'])).toString('base64url'); assert.deepEqual([(await decodeShare(raw)).kind, (await decodeShare(raw)).at], ['backup', undefined]);
});

test('a link says when it was made and which classes are taken with the paper, and older links still open', async () => {
  const s = { kind: 'schedule', term: '202701', crns: ['11111', '22222'], paper: ['22222', '33333'], on: '2027-01-02' }, got = await decodeShare(await encodeShare(s)); assert.deepEqual(got.paper, ['22222']); assert.equal(got.on, s.on); assert.equal(got.by, undefined);
  const p = await decodeShare(await encodeShare({ kind: 'plan', start: '202603', grad: '202901', plan: { 202703: [{ g: 'evidence' }] }, on: '2027-01-02' })); assert.equal(p.on, '2027-01-02'); assert.deepEqual(Object.keys(p).sort(), ['grad', 'kind', 'on', 'plan', 'start']);
  for (const on of ['soon', '2027-13-45', 5]) assert.equal((await decodeShare(await encodeShare({ ...s, on }))).on, undefined);
  const old = '0' + Buffer.from(JSON.stringify(['s', '202701', ['11111'], 'A', 'Maya'])).toString('base64url'); assert.deepEqual(await decodeShare(old), { kind: 'schedule', term: '202701', crns: ['11111'], name: 'A', by: 'Maya' });
});
