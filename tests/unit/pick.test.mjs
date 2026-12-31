// The requirement picker: one line per course, regular ones first, and what is lined up (site/js/components/pick.js, reqs.js).
import test from 'node:test'; import assert from 'node:assert/strict';
import { indexCore } from '../../site/js/lib/data.js'; import { blank } from '../../site/js/lib/store.js';
import { lines, inOrder, bySemester } from '../../site/js/components/pick.js'; import { linedUp, linedText, clinicKey } from '../../site/js/components/reqs.js';
const codes = ['202303', '202401', '202403', '202501', '202503', '202601', '202603', '202701'], falls = ['202303', '202403', '202503', '202603'], springs = ['202401', '202501', '202601', '202701'];
const defs = { 'housing-seminar': ['Housing Clinic: Seminar', springs, { u: 2, en: 'clinic' }], 'housing-field': ['Housing Clinic: Fieldwork', springs, { u: 2, en: 'clinic' }], 'adv-housing': ['Advanced Housing Clinic: Seminar', springs, { u: 1, en: 'clinic' }],
  'adv-only': ['Advanced Appeals Project', falls, { u: 3, en: 'clinic' }], trial: ['Trial Practice', falls, { u: 2 }], once: ['Moot Skills', ['202403'], { u: 3 }] };
let n = 0; const offerings = Object.entries(defs).flatMap(([g, [title, ts, x]]) => ts.map((t) => ({ id: `${t}-${++n}`, t, crn: String(n), g, title, prof: ['Ann Bell'], req: ['exp'], m: [], gm: 1, cap: 20, ...x })));
const D = indexCore({ next: '202701', terms: codes.map((code) => ({ code, label: code })), offerings, groups: Object.entries(defs).map(([id, [title]]) => ({ id, title, offered: offerings.filter((o) => o.g === id).map((o) => o.id), fc: { fall: .5, spring: .5 } })), profs: [] });
const want = (...room) => ({ ...blank(), profile: { start: '202603', grad: '202901', joint: false }, interest: Object.fromEntries(room.filter((e) => e.g).map((e) => [e.g, 'want'])), prefs: { room } }), exp = { id: 'exp', need: 6, have: 2, planned: 0, status: 'short' };

test('a clinic is one line with both halves, its advanced version waits, and advanced ones come last', () => {
  const l = inOrder(lines(D.groups, D, { need: 'exp' })), h = l.find((v) => v.title === 'Housing Clinic');
  assert.deepEqual(h.halves.map((g) => g.id), ['housing-seminar', 'housing-field']); assert.ok(!l.some((v) => v.g.id === 'adv-housing')); assert.equal(l.at(-1).title, 'Advanced Appeals Project');
  assert.equal(l.find((v) => v.g.id === 'once').regular, false); assert.equal(h.regular, true);
  assert.ok(lines(D.groups, D, { taken: (g) => g === 'housing-seminar' }).some((v) => v.g.id === 'adv-housing'), 'after the first term the advanced one is offered');
});
test('titles of one clinic share a key', () => {
  for (const t of ['Worker Rights Clinic: Seminar', 'Worker Rights: Fieldwork', 'Advanced Worker Rights Clinic Fieldwork: Direct Representation']) assert.equal(clinicKey(t), 'worker rights');
});
test('the professor is told by semester', () => { assert.deepEqual(bySemester(D.group.get('trial'), D), ['Fall: Ann Bell']); });
test('what is lined up is told apart from what is scheduled, and says if it would be enough', () => {
  const one = linedUp(want({ g: 'trial' }), D, exp); assert.equal(linedText(exp, one), 'Trial Practice lined up, 2 units. 2 more would be needed');
  assert.equal(linedText(exp, linedUp(want({ g: 'trial' }, { g: 'housing-seminar' }, { g: 'housing-field' }), D, exp)), '2 courses lined up, 6 units. That would be enough');
  assert.equal(linedText({ id: 'crim' }, one), 'Trial Practice lined up'); assert.equal(linedText(exp, []), '');
  const saw = { id: 'saw', need: 3, have: 0, planned: 0 }; assert.equal(linedUp(want({ g: 'trial' }), D, saw).length, 0); assert.equal(linedUp(want({ g: null, custom: 'My paper', kind: 'research', u: 3, tag: 'saw' }), D, saw).length, 1);
});
