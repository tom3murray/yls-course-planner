import test from 'node:test'; import assert from 'node:assert/strict';
import { indexCore } from '../../site/js/lib/data.js'; import { whoThen } from '../../site/js/components/addplan.js'; import { lastSaid, whoIn } from '../../site/js/lib/usual.js'; import { useSizes } from '../../site/js/lib/sizes.js';
test('who taught it in a semester: separate classes keep their own size, a team is one, and each number has its year', () => {
  const o = (t, crn, prof) => ({ id: t + crn, t, crn, g: 'x', title: 'X', prof, req: [], sec: '01' });
  const make = (off) => { const D = indexCore({ next: '202701', terms: ['202503', '202601', '202603', '202701'].map((code) => ({ code })), offerings: off, groups: [{ id: 'x', title: 'X' }], profs: [...new Set(off.flatMap((x) => x.prof))].map((name) => ({ id: name, name })) }); return [D.group.get('x'), D]; };
  useSizes({ 202503: { 1: [30, 0] }, 202601: { 2: [10, 0], 3: [73, 0] }, 202603: { 4: [40, 0] } });
  const past = [o('202503', '1', ['Ann Big']), o('202601', '2', ['Roberta Romano']), o('202601', '3', ['Tara Sanga']), o('202603', '4', ['Ann Big'])], now = [o('202701', '5', ['Roberta Romano']), o('202701', '6', ['Tara Sanga'])];
  const [g, D] = make([...past, ...now]); assert.equal(lastSaid(g, 'spring', D), 'Sanga in 2027, 73 enrolled in 2026; Romano in 2027, 10 enrolled in 2026', 'the larger class first'); assert.equal(lastSaid(g, 'fall', D), 'Big in 2026, 40 enrolled');
  const [g2, D2] = make([...past.slice(0, 1), o('202701', '5', ['Roberta Romano', 'Tara Sanga'])]); assert.equal(lastSaid(g2, 'spring', D2), 'Romano and Sanga in 2027', 'the other semester says nothing of a class of theirs');
  const [g3, D3] = make(past.slice(0, 1)); assert.equal(lastSaid(g3, 'spring', D3), ''); assert.equal(whoIn(g3, 'spring', D3), null); useSizes(null);
});
test('a move to the other semester says how often it ran there and who taught it, and a move within one does not', () => {
  const o = (t, crn, prof) => ({ id: t + crn, t, crn, g: 'x', title: 'X', prof, req: [], sec: '01' }), off = [o('202503', '1', ['Ann Big']), o('202601', '2', ['Roberta Romano']), o('202603', '3', ['Ann Big']), o('202701', '4', ['Roberta Romano'])];
  const D = indexCore({ next: '202701', terms: ['202503', '202601', '202603', '202701'].map((code) => ({ code })), offerings: off, groups: [{ id: 'x', title: 'X' }], profs: ['Ann Big', 'Roberta Romano'].map((name) => ({ id: name, name })) }), g = D.group.get('x');
  useSizes({ 202503: { 1: [30, 0] }, 202601: { 2: [90, 0] }, 202603: { 3: [40, 0] } });
  assert.equal(whoThen(g, '202801', D, '202703'), ' Ran 2 of the last 2 springs on record. Romano in 2027, 90 enrolled in 2026.'); assert.equal(whoThen(g, 'fall', D, 'spring'), ' Ran 2 of the last 2 falls on record. Big in 2026, 40 enrolled.');
  assert.equal(whoThen(g, '202703', D, '202803'), '', 'nothing changes'); assert.equal(whoThen(g, 'either', D, 'fall'), ''); assert.equal(whoThen(g, '202701', D, '202703'), ''); useSizes(null);
});
