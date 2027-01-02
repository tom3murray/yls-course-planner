// The requirement picker: one line per course, regular ones first, and what is chosen (site/js/components/pick.js, reqs.js).
import test from 'node:test'; import assert from 'node:assert/strict';
import { indexCore } from '../../site/js/lib/data.js'; import { blank } from '../../site/js/lib/store.js';
import { lines, inOrder, worth } from '../../site/js/components/pick.js'; import { linedUp, linedText, covered, summary, clinicKey } from '../../site/js/components/reqs.js';
import { audit, wantedFor } from '../../site/js/lib/requirements.js'; import { makeRecord, runsWords } from '../../site/js/lib/record.js';
const codes = ['202303', '202401', '202403', '202501', '202503', '202601', '202603', '202701'], falls = ['202303', '202403', '202503', '202603'], springs = ['202401', '202501', '202601', '202701'];
const defs = { 'housing-seminar': ['Housing Clinic: Seminar', springs, { u: 2, en: 'clinic' }], 'housing-field': ['Housing Clinic: Fieldwork', springs, { u: 2, en: 'clinic' }], 'adv-housing': ['Advanced Housing Clinic: Seminar', springs, { u: 1, en: 'clinic' }],
  'adv-only': ['Advanced Appeals Project', falls, { u: 3, en: 'clinic' }], trial: ['Trial Practice', falls, { u: 2 }], ethics: ['Legal Ethics', falls, { u: 2, req: ['pr'] }], both: ['Ethics Bureau', falls, { u: 3, req: ['pr', 'exp'] }], once: ['Moot Skills', ['202403'], { u: 3 }] };
let n = 0; const offerings = Object.entries(defs).flatMap(([g, [title, ts, x]]) => ts.map((t) => ({ id: `${t}-${++n}`, t, crn: String(n), g, title, prof: ['Ann Bell'], req: ['exp'], m: [], gm: 1, cap: 20, ...x })));
const D = indexCore({ next: '202701', terms: codes.map((code) => ({ code, label: code })), offerings, groups: Object.entries(defs).map(([id, [title]]) => ({ id, title, offered: offerings.filter((o) => o.g === id).map((o) => o.id) })), profs: [] });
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
test('how often a course has run is a few words with their count, for both semesters', () => {
  const of = (...ts) => runsWords({ off: ts.map((t) => ({ t })) }, D);
  assert.deepEqual([of(...falls), of(...codes), of('202303', '202401', '202501', '202601'), of(...falls, '202401', '202501'), of('202503', '202603'), of('202403'), of()],
    ['Every fall (4 of the last 4)', 'Every fall (4 of the last 4), every spring (4 of the last 4)', 'Not in the last 3 falls (1 of the last 4), most springs (3 of the last 4)', 'Every fall (4 of the last 4), not in the last 2 springs (2 of the last 4)', 'Every fall so far (2 of 2 since first listed here)', 'Not in the last 2 falls (1 of the last 4)', 'No class on record']);
});
const wanted = (...room) => { const s = want(...room); return wantedFor(s, D, audit(s, D).items); }, up = (i, ...room) => linedUp(wanted(...room), i);
test('what is chosen is told in one line, with what is still needed', () => {
  assert.equal(linedText(exp, up(exp, { g: 'trial' })), 'Want to take: Trial Practice. 2 more units needed'); assert.equal(covered(exp, up(exp, { g: 'trial' })), false);
  const two = up(exp, { g: 'trial' }, { g: 'housing-seminar' }, { g: 'housing-field' }); assert.equal(linedText(exp, two), 'Want to take: 2 courses. Not in a term yet'); assert.equal(covered(exp, two), true);
  assert.equal(linedText({ id: 'ccc', by: '202801' }, [{ title: 'A', u: 2, hi: 2 }]), 'Want to take: A. Needed by Spring 2028'); assert.equal(linedText(exp, []), '');
  const saw = { id: 'saw', need: 3, have: 0, planned: 0 }; assert.equal(up(saw, { g: 'trial' }).length, 0); assert.equal(up(saw, { g: null, custom: 'My paper', kind: 'research', u: 3, tag: 'saw' }).length, 1); assert.equal(linedText(saw, up(saw, { g: null, custom: 'My paper', kind: 'research', u: 3, tag: 'saw' })), 'Want to take: a paper without a course. Not in a term yet');
  const one = want({ g: 'trial' }); assert.deepEqual(audit(one, D).items, audit(want(), D).items, 'without a term it adds no units and meets nothing');
});
test('a course that is only wanted counts for one requirement, so that the most are covered', () => {
  const pr = { id: 'pr', need: 2, have: 0, planned: 0 }, t = (i, ...room) => up(i, ...room).map((x) => x.title);
  assert.deepEqual([t(pr, { g: 'ethics' }, { g: 'both' }), t(exp, { g: 'ethics' }, { g: 'both' })], [['Legal Ethics'], ['Ethics Bureau']]);
  assert.deepEqual([t(pr, { g: 'both' }), t(exp, { g: 'both' })], [['Ethics Bureau'], []], 'it meets ethics, and only starts the six units');
  assert.deepEqual(t(exp, { g: 'both', tag: 'saw' }), [], 'nor beside a paper'); assert.deepEqual(t(exp, { g: 'both', tag: 'exp' }), ['Ethics Bureau'], 'the student decides');
  const s = want({ g: 'both' }); s.plan = { 202703: [{ g: 'ethics' }] }; assert.deepEqual(linedUp(wantedFor(s, D, audit(s, D).items), exp).map((x) => x.title), ['Ethics Bureau'], 'ethics is planned already');
});
test('the summary counts every line once', () => {
  const l = (n) => Array.from({ length: n }, () => ({ title: 'A', u: 2, hi: 2 })), row = (status, x) => ({ id: 'exp', need: 6, have: 0, planned: 0, status, ...x });
  const say = (units, open, ...rest) => summary({ units: { need: 83, ...units }, open: open.map((x) => x.id), rest });
  assert.equal(say({ have: 17, planned: 42, hi: 59 }, [row('short', { lined: l(3) }), row('short')], row('ontrack')), '24 units and 2 requirements still needed', 'chosen without a term is still needed');
  assert.equal(say({ have: 17, planned: 42, hi: 59 }, [], row('ontrack')), '24 units still needed', 'every requirement planned is not a finished plan');
  assert.equal(say({ have: 17, planned: 42, hi: 59 }, [], row('ontrack', { unsure: 'x' }), row('ontrack', { word: 'May count' })), '24 units still needed, and 2 requirements are not certain'); assert.equal(say({ have: 17, planned: 42, hi: 59 }, [row('short')], row('ontrack', { ask: true })), '24 units and 1 requirement still needed, and 1 more is not certain');
  assert.equal(say({ have: 17, planned: 23, hi: 41 }, []), '42–43 units still needed'); assert.equal(say({ have: 17, planned: 65, hi: 84 }, [row('short')]), 'Up to 1 unit and 1 requirement still needed');
  assert.equal(say({ have: 17, planned: 66 }, [], row('ontrack')), 'Everything you need is planned'); assert.equal(say({ have: 17, planned: 66 }, [], row('ontrack', { unsure: 'x' })), 'All planned, but 1 requirement is not certain');
  assert.equal(say({ have: 83, planned: 0 }, [], row('done'), row('over')), 'Everything is done, 1 over the limit');
  assert.equal(summary({ units: { need: 83, have: 17, planned: 66 }, open: [], rest: [row('ontrack')], low: '202901' }), 'All planned, but Spring 2029 is under 12 units');
  assert.equal(summary({ units: { need: 83, have: 17, planned: 66 }, open: [], rest: [row('ontrack')], high: '202703', low: '202801' }), 'All planned, but Fall 2027 is over 16 units and Spring 2028 is under 12', 'both terms, not only one');
});
test('regular means every or most falls, or springs, or three of the last four years', () => {
  const of = (...ts) => makeRecord({ off: ts.map((t) => ({ t })) }, D).regular;
  assert.equal(of('202401', '202503', '202701'), true, 'three of the last four years, whichever semester'); assert.equal(of('202401', '202503'), false, 'two of them'); assert.equal(of('202303', '202401', '202601'), false, 'twice in one year is one year'); assert.equal(of('202503', '202603'), true, 'both falls since first listed here'); assert.equal(of('202303', '202403', '202503'), true); assert.equal(of('202601'), false); assert.equal(of('202603'), false, 'new');
});
test('suggestions: what the degree still needs rises as the terms run out, and an advanced, one-unit or permission course waits', () => {
  const mk = (title, x) => { const id = title.toLowerCase(); return { g: { id, title, off: falls.map((t) => ({ t, g: id, title, u: 3, cap: 60, prof: ['Ann Bell'], req: [], en: 'open', ...x })) } }; };
  const at = (v, left, ...ids) => worth(v, { D, state: blank(), season: 'fall', term: '', left, counts: ids.map((id) => ({ id })) }), core = mk('Shipping Law'), ethics = mk('Lawyer Ethics', { cap: 10, req: ['pr'] });
  assert.ok(at(core, 4) > at(ethics, 4, 'pr')); assert.ok(at(core, 1) < at(ethics, 1, 'pr'));
  for (const v of [mk('Advanced Shipping Law'), mk('Shipping Law', { u: 1 }), mk('Shipping Law', { en: 'permission' })]) assert.ok(at(v, 4) < at(core, 4));
  assert.ok(worth(core, { D, state: blank(), season: 'spring', left: 4 }) < at(core, 4), 'and the semester counts');
});
