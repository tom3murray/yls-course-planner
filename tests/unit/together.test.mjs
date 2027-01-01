// A clinic's seminar and fieldwork are taken together: on the plan one half brings the other along, and nothing else moves.
import test from 'node:test'; import assert from 'node:assert/strict'; import { readFileSync } from 'node:fs';
import { indexCore } from '../../site/js/lib/data.js'; import * as P from '../../site/js/lib/planops.js'; import * as N from '../../site/js/lib/nextterm.js'; import { blank } from '../../site/js/lib/store.js';
const D = indexCore(JSON.parse(readFileSync(new URL('../../site/data/core.json', import.meta.url)))), S = 'housing-clinic-seminar', F = 'housing-clinic-fieldwork', A = '202803', B = '202901';
const state = () => { const s = blank(); s.profile.start = '202603'; s.profile.grad = '202901'; return s; }, at = (s, g) => Object.entries(s.plan).filter(([, l]) => l.some((e) => e.g === g)).map(([t]) => t).join() || P.roomOf(s, D).find((e) => e.g === g)?.season || '';
const add = (g, t, x) => (s) => N.edit(s, t, D, (l) => { l.push({ g, ...x }); }), cut = (g, t) => (s) => N.edit(s, t, D, (l) => { l.splice(l.findIndex((e) => e.g === g), 1); }), want = (g, k) => (s) => P.editRoom(s, D, (l) => P.putIn(l, { g }, k)), go = (s, fn) => P.together(D, fn, N.edit)(s);
test('every pair names each other, and an ordinary course has none', () => {
  const l = D.groups.filter((g) => P.halfOf(g.id, D)); assert.ok(l.length >= 20, String(l.length)); for (const g of l) { const o = P.halfOf(g.id, D); assert.equal(P.halfOf(o.id, D).id, g.id); assert.notEqual(/fieldwork/i.test(g.title), /fieldwork/i.test(o.title)); }
  assert.equal(P.halfOf('evidence', D), null); assert.equal(P.halfOf(S, D).id, F); assert.equal(P.clinicName('Housing Clinic: Seminar'), 'Housing Clinic'); assert.equal(P.clinicName('Evidence'), 'Evidence');
});
test('adding, moving and taking out one half does the same to the other', () => {
  const s = state(); go(s, want(S, 'spring')); assert.deepEqual([at(s, S), at(s, F)], ['spring', 'spring']);
  go(s, (x) => { P.leaveRoom(x, S, D); add(S, A, { u: 2 })(x); }); assert.deepEqual([at(s, S), at(s, F)], [A, A]); assert.equal(P.roomOf(s, D).length, 0);
  go(s, (x) => { cut(F, A)(x); add(F, B)(x); }); assert.deepEqual([at(s, S), at(s, F)], [B, B]); assert.equal(s.plan[B].find((e) => e.g === S).u, 2, 'what was noted goes along'); assert.equal(s.plan[A].length, 0);
  go(s, (x) => { cut(S, B)(x); want(S, 'either')(x); }); assert.deepEqual([at(s, S), at(s, F)], ['either', 'either']);
  go(s, (x) => P.leaveRoom(x, F, D)); assert.deepEqual([at(s, S), at(s, F)], ['', '']);
});
test('halves that the student keeps apart stay apart, and other courses stay where they are', () => {
  const s = state(); add(S, A)(s); add(F, B)(s); add('evidence', A)(s); go(s, (x) => { cut(S, A)(x); add(S, '202801')(x); }); assert.deepEqual([at(s, S), at(s, F), at(s, 'evidence')], ['202801', B, A]);
  const r = state(); add(S, '202603')(r); go(r, want(F, 'fall')); assert.deepEqual([at(r, S), at(r, F)], ['202603', 'fall'], 'a half already taken is a fact');
});
test('a seminar with its fieldwork goes on and off next semester together', () => {
  const s = state(), g = D.groups.find((x) => !/fieldwork/i.test(x.title) && P.halfOf(x.id, D) && P.sections(x.id, D.next, D).length === 1 && P.sections(P.halfOf(x.id, D).id, D.next, D).length === 1), o = P.halfOf(g.id, D).id; go(s, want(g.id, 'spring'));
  go(s, (x) => { P.leaveRoom(x, g.id, D); N.edit(x, D.next, D, (l) => { l.push(P.makeEntry(g.id, D.next, D)); }); }); assert.deepEqual(N.entriesOf(s, D.next, D).map((e) => e.g).sort(), [g.id, o].sort());
  go(s, (x) => N.edit(x, D.next, D, (l) => { l.splice(l.findIndex((e) => e.g === g.id), 1); })); assert.equal(N.entriesOf(s, D.next, D).length, 0);
});
