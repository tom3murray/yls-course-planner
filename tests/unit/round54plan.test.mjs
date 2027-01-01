// What a schedule adds, what is sure and what is hoped for, and two courses that cover the same ground.
import test from 'node:test'; import assert from 'node:assert/strict'; import { readFile } from 'node:fs/promises';
import { indexCore } from '../../site/js/lib/data.js'; import { blank } from '../../site/js/lib/store.js'; import * as P from '../../site/js/lib/planops.js';
import { compareRows } from '../../site/js/components/compare.js'; import { reqsView, takenText } from '../../site/js/components/reqs.js'; import { sheetRows } from '../../site/js/components/reqssheet.js';
import { cardLine } from '../../site/js/components/addplan.js'; import { preNote } from '../../site/js/lib/relations.js';
const D = indexCore(JSON.parse(await readFile(new URL('../fixtures/core.json', import.meta.url), 'utf8'))), N = D.next;
const make = (plan = {}, picks = [], status = {}) => ({ ...blank(), profile: { ...blank().profile, start: '202603', grad: '202901' }, plan, bids: { [N]: { status } }, sched: { [N]: { active: 0, list: [{ name: 'A', picks }, { name: 'B', picks: [] }, { name: 'C', picks: [] }] } } });

test('Compare says how many experiential units a schedule adds, also when the plan has the rest in later terms', () => {
  const o = D.byTerm.get(N).find((x) => x.req.includes('exp') && !x.req.includes('pr') && x.u === 2 && !x.pair && x.en === 'open' && !x.yl), s = make({ 202801: [{ g: null, custom: 'Externship', kind: 'field', u: 6, tag: 'exp' }] }, [o.crn]);
  assert.equal(reqsView(s, D).items.find((i) => i.id === 'exp').status, 'ontrack', 'the whole plan has them');
  const r = compareRows([{ i: 0, os: [o], lost: 0 }], { D, state: s, term: N }).find((x) => x.id === 'degree'); assert.equal(r.title, 'Toward the degree'); assert.ok(r.cells[0].items.some((x) => x.text === '2 of 6 experiential units'), JSON.stringify(r.cells[0]));
});
test('the sum tells a confirmed seat from a hoped-for one, once there is an answer', () => {
  const [a, b] = D.byTerm.get(N).filter((x) => x.en === 'open' && x.gm === 1 && !x.u2 && !x.pair && !x.yl && !x.hid && x.u === 4 && !x.req.includes('first')), say = (st) => { const s = make({}, [a.crn, b.crn], st); return takenText(reqsView(s, D).units, s, D); };
  assert.equal(say({}), '17 taken, 8 planned'); assert.equal(say({ [a.crn]: 'in', [b.crn]: 'wait' }), '17 taken, 4 confirmed, 4 planned'); assert.equal(say({ [a.crn]: 'wait' }), '17 taken, 8 planned, none confirmed'); assert.equal(say({ [a.crn]: 'in', [b.crn]: 'in' }), '17 taken, 8 confirmed');
});
test('on paper the line on credit/fail opens with what is left, as on the screen', () => {
  const s = make(); assert.equal(sheetRows(s, D).rules.find((r) => r.id === 'graded').text, '15 left. 0 of at least 51 graded units in your plan');
});
test('no card calls a professor probable for a course that is itself only possible', () => {
  let n = 0; for (const g of D.groups) for (const t of ['202703', '202801']) { const line = [cardLine({ g: g.id }, t, D)].flat(3).join(''), may = !g.yl && (P.unsureIn(g.id, t, D, blank()) || P.conflict(g.id, t, null, D, [], blank())?.level === 'off'); if (may) { n++; assert.doesNotMatch(line, /^(Probably|Usually)/, `${g.id} ${t}`); } else assert.doesNotMatch(line, /^If it runs/, `${g.id} ${t}`); } assert.ok(n > 100);
});
test('Property and Property and Regulation: each says so of the other, on the later card alone', () => {
  const [a, b] = ['property', 'property-and-regulation'], note = (g, t, plan) => preNote({ g, t }, make(plan), D);
  assert.equal(note(a, '202703', { 202603: [{ g: b }] }), 'Covers much the same as Property and Regulation'); assert.equal(note(b, N, { 202703: [{ g: a }] }), 'Covers much the same as Property', 'said before it is added, whichever term the other is in');
  const both = { 202703: [{ g: a }], 202801: [{ g: b }] }; assert.equal(note(a, '202703', both), ''); assert.equal(note(b, '202801', both), 'Covers much the same as Property'); assert.equal(note(a, '202703', {}), '');
});
