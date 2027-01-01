// The rules that go by units: how much may be credit/fail, the limits that always stand in one list, and a term that gets too few or too many units (site/js/lib/rules.js, components/reqs.js).
import test from 'node:test'; import assert from 'node:assert/strict'; import { readFileSync } from 'node:fs';
import { indexCore } from '../../site/js/lib/data.js'; import { audit, resolve } from '../../site/js/lib/requirements.js'; import { creditFail, LIMITS, limitOf, loadsOf, offLoad, overfull } from '../../site/js/lib/rules.js';
import { lineOf, missing, reqsView } from '../../site/js/components/reqs.js'; import { sheetRows } from '../../site/js/components/reqssheet.js'; import { ownMatches, UNDECIDED } from '../../site/js/lib/own.js';

const D = indexCore(JSON.parse(readFileSync(new URL('../fixtures/core.json', import.meta.url)))), e = (u, kind = 'class', custom = 'A') => ({ g: null, custom, kind, u });
const me = (plan, profile) => ({ v: 1, profile: { start: '202603', grad: '202901', joint: false, ...profile }, plan, sched: {}, interest: {}, bids: {}, prefs: {} }), graded = (s) => lineOf(reqsView(s, D), 'graded');
const five = (...u) => Object.fromEntries(['202701', '202703', '202801', '202803', '202901'].map((t, i) => [t, u[i]]));

test('how much may be credit/fail is one line of its own, from an empty plan to a full one', () => {
  assert.equal(missing(graded(me({}))), '15 left. At least 51 units must be graded');
  const full = me(five([e(10, 'outside'), e(3)], [e(13)], [e(13)], [e(14)], [e(14)])), i = graded(full); assert.equal(i.free, 16, '67 units after the first term, 51 of them graded'); assert.match(missing(i), /^16 left/, 'it does not go away when the plan is full');
  assert.match(creditFail(i).long, /^Of your 67 units after the first term, at least 51 must be graded, 9 of them in the second term\. That leaves room for 16 credit\/fail\. Your 57 units without a chosen class are not counted as either yet\.$/);
  assert.match(sheetRows(full, D).rules.find((r) => r.id === 'graded').text, /Met if no more than 16 units are credit\/fail$/, 'on paper too');
});
test('what is left and what is missing always agree: left is never claimed where the rule cannot be met', () => {
  const all = D.groups.filter((x) => x.off?.length && !x.yl && !x.off.at(-1).req.includes('first') && !x.off.at(-1).req.includes('rg') && resolve({ g: x.id }, '202703', D).gm === 3 && resolve({ g: x.id }, '202703', D).kind === 'class').map((x) => ({ g: x.id })); assert.ok(all.length > 14);
  for (let n = 0; n < 15; n++) { const s = me({ 202703: all.slice(0, n) }), i = graded(s), v = reqsView(s, D), cf = i.cf; if (n === 14) assert.ok(cf > 15, String(cf)); assert.equal(i.free, 15 - cf); assert.equal(v.left.some((x) => x.id === 'graded'), cf > 15, `${cf}: an open requirement only when it is broken`); assert.match(missing(i), cf > 15 ? /^\d+ too many/ : cf === 15 ? /^None left/ : /^\d+ left/); }
  const i = graded(me({ 202703: [e(16, 'student')] })); assert.equal(i.free, 10, 'units over a limit earn nothing, so more have to come');
  assert.equal(creditFail({ ...i, status: 'done', have: 51, planned: 0 }).line, '');
});
test('the unit limits are the same list for everyone, and one that breaks leaves it for the requirements', () => {
  const ids = (s) => reqsView(s, D).limits.map((i) => i.id), all = LIMITS.filter((id) => !['language', 'visit'].includes(id)); assert.deepEqual(ids(me({})), all); assert.deepEqual(ids(me({ 202703: [e(3, 'research')] })), all);
  const s = me({ 202703: [e(6, 'student'), e(11)] }), v = reqsView(s, D); assert.deepEqual(v.limits.map((i) => i.id), all.filter((id) => !['load', 'student'].includes(id)));
  assert.equal(missing(v.rows.find((i) => i.id === 'student')), '6 units, only 5 count'); assert.equal(missing(v.rows.find((i) => i.id === 'load')), 'Fall 2027 has 17 units, and 16 is the most');
  for (const i of reqsView(me({}), D).limits) { const { text, mine } = limitOf(i); assert.match(text, /^(\d+ to \d+|At (most|least) \d+) units/); assert.ok(mine); }
  const over = me(five([e(14)], [e(17)], [e(12)], [e(13)], [e(12)]), { credit: { crim: true, pr: true, saw: true, sp: true, ccc: true, exp: 6 } }); assert.match(reqsView(over, D).sum, /^All planned, but Fall 2027 is over 16 units/);
});
test('a term that falls under 12 or goes over 16 units is named at that moment, and only then', () => {
  const on = (a, b) => loadsOf([['202703', a], ['202803', b]], D), base = on([e(12)], [e(12)]);
  assert.equal(offLoad(base, on([e(14)], [e(10)])), 'Fall 2028 now has 10 units, under the minimum of 12.'); assert.equal(offLoad(base, on([e(17)], [e(9)])), 'Now Fall 2027 has 17 units and Fall 2028 has 9 units, and the rule is 12 to 16.');
  assert.equal(offLoad(on([e(17)], [e(9)]), on([e(17)], [e(8)])), '', 'known before'); assert.equal(offLoad(on([], [e(12)]), on([e(3)], [e(12)])), '', 'a term that is being filled'); assert.equal(offLoad(base, on([e(17)], [e(12)])), 'Fall 2027 now has 17 units, over the maximum of 16.'); assert.equal(offLoad(base, on([], [e(12)])), '', 'an empty term says so itself'); assert.equal(overfull(16), ''); assert.equal(overfull(17), '17 units, over the maximum of 16');
});
test('the cross-cultural course names its clinic date before a clinic is planned, and after', () => {
  const sub = (s) => reqsView(s, D).rows.find((i) => i.id === 'ccc').sub; assert.match(sub(me({})), /^Take it before your first clinic or externship, or in the same term$/); assert.match(sub(me({ 202703: [e(3, 'field', 'Externship')] })), /^One more course is due by your first externship in Fall 2027$/);
  assert.match(sub(me({ 202703: [e(3, 'field', 'Externship')], 202803: [{ g: 'immigration-law' }] })), /^Immigration Law comes too late: .* Move it/);
});
test('undecided electives are found by a search and are no new kind of entry', () => {
  for (const q of ['elective', 'electives', 'undecided', 'not decided']) assert.deepEqual(ownMatches(q), [{ kind: 'class', title: UNDECIDED }], q);
  const a = audit(me({ 202703: [e(12, 'class', UNDECIDED)] }), D).items, of = (id) => a.find((i) => i.id === id); assert.equal(of('units').planned, 12); assert.equal(of('classroom').planned, 12); assert.equal(of('graded').planned, 0); assert.equal(of('graded').free, 15);
});
