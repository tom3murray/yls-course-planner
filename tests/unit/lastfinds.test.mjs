// What two testers found by pressing every control on January 2, 2027.
import './known.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { indexCore } from '../../site/js/lib/data.js';
import { audit, repeats } from '../../site/js/lib/requirements.js';
import { examIssues } from '../../site/js/lib/schedule.js';
import { edit } from '../../site/js/lib/nextterm.js';
import { replace } from '../../site/js/lib/results.js';
import { confirmed } from '../../site/js/lib/waiting.js';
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
test('a seat marked In does not pass to another course that got the number', () => {
  const [a, b] = D.byTerm.get(D.next).filter((o) => o.en === 'open' && o.u === 3 && !o.u2 && o.m.length), t = D.next, at = (other) => S.migrate({ v: 1, profile: { start: '202503', grad: '202801' }, sched: { [t]: { active: 0, list: [{ name: 'A', picks: [a.crn, b.crn] }], g: { [a.crn]: a.g, [b.crn]: b.g }, ...(other && { other }) } }, bids: { [t]: { status: { [a.crn]: 'in', [b.crn]: 'in' } } } });
  assert.equal(confirmed(at(), D), null); assert.match(confirmed(at({ [b.crn]: 'evidence' }), D).text, /^Your confirmed seats make 3 /);
});
test('the Seminar in Private Law has another subject each year, so a second one is no repeat', () => {
  const s = S.migrate({ v: 1, profile: { start: '202403', grad: '202701' }, plan: { 202501: [{ g: 'seminar-in-private-law', crn: '21953' }], 202601: [{ g: 'seminar-in-private-law', crn: '23198' }] } });
  assert.equal(repeats({ g: 'seminar-in-private-law', t: '202601', title: 'Seminar in Private Law: Private Law as Creator and Destroyer of Community' }, s, D), null);
});
const seated = (lists) => S.migrate({ v: 1, profile: { start: '202503', grad: '202801' }, sched: { [D.next]: { active: 0, list: lists.map((picks, i) => ({ name: 'ABC'[i], picks })) } }, bids: { [D.next]: { status: { [lists[0][0]]: 'in' } } } });
const open2 = D.byTerm.get(D.next).filter((o) => o.en === 'open' && o.m.length);
test('a class taken off in My plan loses its seat mark, and a swap on one schedule leaves it to another that still holds the class', () => {
  const [a, b] = open2, s = seated([[a.crn], []]); edit(s, D.next, D, (l) => { l.splice(0); }); assert.equal(s.bids[D.next].status[a.crn], undefined);
  const two = seated([[a.crn], [a.crn]]); replace(two, D, a, [b]); assert.deepEqual(two.sched[D.next].list[0].picks, [b.crn]); assert.equal(two.bids[D.next].status[a.crn], 'in');
  const one = seated([[a.crn], []]); replace(one, D, a, [b]); assert.equal(one.bids[D.next].status[a.crn], undefined);
});
test('planned units are not called taken', () => {
  const exp = [...D.byTerm.entries()].flatMap(([t, l]) => (t < D.next ? l : [])).filter((o) => o.req.includes('exp') && !o.yl && !/clinic|fieldwork|externship/i.test(o.title)), seen = new Set(), took = []; for (const o of exp) if (!seen.has(o.g) && o.u >= 2) { seen.add(o.g); took.push(o); }
  const plan = {}; for (const o of took.slice(0, 4)) (plan[o.t] ??= []).push({ g: o.g, crn: o.crn }); plan['202703'] = [{ g: took[4].g }];
  const i = audit(S.migrate({ v: 1, profile: { start: '202303', grad: '202801' }, plan }), D).items.find((x) => x.id === 'exp'); assert.ok(i.planned > 0 && i.have >= 6, JSON.stringify([i.have, i.planned])); assert.match(i.text ?? i.detail ?? JSON.stringify(i), new RegExp(`${i.have} taken\\)`));
});
