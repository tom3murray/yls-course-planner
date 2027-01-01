import test from 'node:test'; import assert from 'node:assert/strict';
import { whoTeaches, whoLine } from '../../site/js/components/addplan.js'; import { useSizes } from '../../site/js/lib/sizes.js';
test('who teaches it in a semester: separate classes keep their own size, a team is one', () => {
  const o = (t, crn, prof) => ({ id: t + crn, t, crn, g: 'x', prof, req: [], sec: '01' }), T = ['202503', '202601', '202603', '202701'].map((code) => ({ code }));
  const make = (off) => { const g = { id: 'x', off, fc: {} }; return [g, { next: '202701', terms: T, profs: [], group: new Map([['x', g]]) }]; };
  useSizes({ 202503: { 1: [30, 0] }, 202601: { 2: [10, 0], 3: [73, 0] }, 202603: { 4: [40, 0] } });
  const past = [o('202503', '1', ['Ann Big']), o('202601', '2', ['Roberta Romano']), o('202601', '3', ['Tara Sanga']), o('202603', '4', ['Ann Big'])];
  const [g, D] = make([...past, o('202701', '5', ['Roberta Romano']), o('202701', '6', ['Tara Sanga'])]);
  assert.deepEqual(whoTeaches(g, 'spring', D).people.map((x) => [x.text, x.size.match(/\d+/)[0]]), [['Roberta Romano', '10'], ['Tara Sanga', '73']]);
  assert.deepEqual(whoLine(g, 'spring', D), ['Romano, 10; Sanga, 73']); assert.deepEqual(whoLine(g, 'fall', D), ['Last with Ann Big, 30 to 40']); assert.deepEqual(whoLine(g, 'either', D), ['Fall: Last with Big, 30 to 40.', 'Spring: Romano, 10; Sanga, 73']);
  const [g2, D2] = make([...past.slice(0, 1), o('202701', '5', ['Roberta Romano', 'Tara Sanga'])]); assert.equal(whoTeaches(g2, 'spring', D2).people.length, 1); assert.match(whoLine(g2, 'spring', D2)[0], /^Roberta Romano and Tara Sanga/);
  const [g3, D3] = make(past.slice(0, 1)); assert.equal(whoTeaches(g3, 'spring', D3), null); assert.deepEqual(whoLine(g3, 'spring', D3), ['No spring class on record']); useSizes(null);
});
