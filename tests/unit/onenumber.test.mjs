// Two numbers about the same thing never disagree on My plan: what may still be credit/fail, what must be graded, what is still to plan, and what a requirement rests on. Over 40 varied plans: 1L, 2L, 3L, transfer, joint degree, a term away.
import test from 'node:test'; import assert from 'node:assert/strict'; import { readFileSync } from 'node:fs';
import { indexCore } from '../../site/js/lib/data.js'; import { audit, gradedGap, resolve } from '../../site/js/lib/requirements.js'; import { creditFail, evenly, limitOf } from '../../site/js/lib/rules.js';
import { countsFor, reqsView, says } from '../../site/js/components/reqs.js'; import { sheetRows } from '../../site/js/components/reqssheet.js'; import { openNeeds } from '../../site/js/lib/needs.js';
const D = indexCore(JSON.parse(readFileSync(new URL('../fixtures/core.json', import.meta.url)))), N = D.next;
const e = (u, custom = 'A class', kind = 'class', x = {}) => ({ g: null, custom, kind, u, ...x }), g = (id) => ({ g: id }), S = (start, grad, plan = {}, profile = {}) => ({ v: 1, profile: { start, grad, joint: false, ...profile }, plan, sched: {}, interest: {}, bids: {}, prefs: {} });
const Y1 = (plan, p) => S('202603', '202901', plan, p), past2 = { 202601: [g('criminal-law-and-administration'), g('evidence'), g('administrative-law'), e(3)], 202603: [g('federal-income-taxation'), g('business-organizations'), g('antitrust')] }, Y2 = (plan, p) => S('202503', '202801', { ...past2, ...plan }, p);
const past3 = { 202501: [g('criminal-law-and-administration'), g('evidence'), g('administrative-law')], 202503: [g('federal-income-taxation'), g('business-organizations'), g('antitrust')], 202601: [g('intellectual-property'), g('trial-practice'), e(9)], 202603: [g('federal-courts'), e(9)] }, Y3 = (plan, p) => S('202403', '202701', { ...past3, ...plan }, p);
const cf = (u) => e(u, 'Journal', 'student'), five = (...u) => Object.fromEntries(['202701', '202703', '202801', '202803', '202901'].map((t, i) => [t, u[i] ? [e(u[i])] : []]));
const T = (plan, p) => S('202603', '202801', plan, { transfer: true, ...p }), fall = { 202603: [g('evidence'), g('administrative-law')] };
const plans = [Y1(), Y1({ 202703: [g('immigration-law')] }), Y1({ 202703: [cf(3), e(12)], 202801: [e(12)], 202803: [e(12)] }), Y1(five(13, 13, 13, 13, 14)), Y1(five(4, 4, 4, 4, 4)), Y1(five(16, 16, 16, 10, 8)), Y1(five(16, 17, 10, 13, 13)), Y1(five(12, 12, 12, 12)), Y1(five(0, 16, 16, 6, 8)), Y1(five(12, 0, 0, 0, 16)), Y1(five(0, 0, 9)), Y1(five(5, 13, 13, 13)),
  Y1({ 202703: [cf(5), e(3, 'X', 'field')] }), Y1({ 202703: [e(16, 'X', 'field')] }), Y1({ 202703: [e(13)] }, { away: ['202801'], grad: '202903' }), Y1({ 202801: [e(12)] }, { joint: true, away: ['202703'], grad: '202903' }), Y1({ 202801: [e(3, 'SAW', 'research', { tag: 'saw' })], 202803: [e(2, 'SP', 'research', { tag: 'sp' })] }),
  Y2(), Y2({ 202703: [g('immigration-law')] }), Y2({ 202703: [e(13)], 202801: [e(13)] }), Y2({ 202701: [e(5, 'R', 'research'), e(8, 'X', 'field')], 202703: [e(13)], 202801: [e(13)] }), Y2({}, { grad: '202803', away: ['202703'] }), Y2({}, { grad: '202803', joint: true, away: ['202701', '202703'] }), S('202503', '202801', {}, { credit: { units: 44 } }), S('202503', '202801', { 202703: [e(12)] }, { credit: { units: 44, graded: 20 } }), S('202503', '202801'), Y2({ 202603: [] }),
  Y3(), Y3({ 202701: [e(3, 'R', 'research', { tag: 'saw' })] }), Y3({ 202701: [e(13)] }), Y3({ 202603: [] }), Y3({ 202603: [cf(5), e(9)] }), S('202403', '202701', { 202501: [e(12)], 202503: [e(13)], 202601: [e(13)], 202603: [e(14)] }), S('202403', '202701', {}, { credit: { units: 70, graded: 40 } }), S('202403', '202701', {}, { credit: { units: 70 } }), S('202403', '202703', past3, { away: ['202603'] }),
  T(), T(fall, { credit: { units: 28 } }), T(fall, { credit: { units: 28, graded: 10 } }), T({ ...fall, 202703: [e(13)] }, { credit: { units: 28, graded: 28 } })];

test('what may be credit/fail and what must be graded always make up what is still to come', () => {
  assert.equal(plans.length, 40); let near = 0;
  for (const [k, s] of plans.entries()) {
    const v = reqsView(s, D), i = v.items.find((x) => x.id === 'graded'), u = v.units, to = Math.max(0, u.need - u.have - u.planned), paper = sheetRows(s, D, v), all = [v.sum, v.headline?.text ?? '', ...v.rows.map((x) => says(x) || ''), creditFail(i).long, ...v.limits.map((x) => limitOf(x).why ?? ''), ...paper.ones.map((x) => x.text), ...paper.rules.map((x) => x.text), openNeeds(s, D).map((x) => (x.before ?? '') + (x.text ?? '')).join('')].join(' | ');
    assert.doesNotMatch(all, /[Kk]eep \d+ of|undecided/, `${k}: one way of counting`); if (i.unknown) { assert.doesNotMatch(all, /\d+ graded\)|\d+ more graded/, `${k}: nobody can say yet`); continue; }
    if (i.status === 'short' && i.free >= 0) assert.equal(Math.max(0, to - i.free), gradedGap(i), `${k}: ${to} to come, ${i.free} of them credit/fail`);
    for (const [, n] of all.matchAll(/(\d+) (?:credit\/fail )?left\b(?! for)/g)) assert.equal(+n, i.free, `${k}: ${all}`);
    for (const [, a, b] of all.matchAll(/(\d+) more units \(at least (\d+) graded\)/g)) { near++; assert.deepEqual([+a, +a - +b], [to, i.free], `${k}: what is left and what must be graded`); }
    const say = limitOf(v.limits.find((x) => x.id === 'load') ?? { id: 'load', why: '' }).why, plan = /(\S+) units? still to plan/.exec(say)?.[1], need = /^(\S+) units?/.exec(v.sum)?.[1]; if (plan) assert.equal(plan, need, `${k}: the same units are missing everywhere`);
  }
  assert.ok(near >= 8, String(near));
});
test('a class from the past that is not in our list may have been graded or not, and we say so', () => {
  const i = reqsView(Y3(), D).items.find((x) => x.id === 'graded'); assert.match(creditFail(i).line, /^Up to 9 left\. At least 51/); assert.match(creditFail(i).long, /so up to 9 are left\. We do not know whether 18 units you took were graded\./); assert.match(audit(Y3(), D).headline.text, /14 more units \(at least 5 graded\).*This can fit/);
  assert.equal(i.courses.find((c) => c.title === 'A class').why, 'Not in our list, so we do not know whether it was graded');
});
test('a term that is not planned yet is no problem of its own, and the advice stays the same while one plans', () => {
  const why = (s) => reqsView(s, D).limits.find((x) => x.id === 'load').why; assert.equal(why(Y1()), '66 units still to plan. Take 13 to 14 a term to reach 83');
  assert.equal(why(Y1({ 202703: [g('immigration-law')] })), '63 units still to plan. Take 13 to 14 a term to reach 83'); assert.equal(why(Y1(five(4, 4, 4, 4, 4))), '46 units still to plan. Take 13 to 14 a term to reach 83'); assert.equal(why(Y1(five(16, 16, 16, 10, 8))), 'Fall 2028 has 10 and Spring 2029 has 8', 'only when the units are there does a light term break a rule'); assert.equal(Math.round(evenly([{ lo: 3 }, { lo: 0 }], 24) * 10), 135);
});
test('extra courses lessen the doubt, and what a requirement rests on is named', () => {
  const once = (k) => D.groups.filter((x) => x.off.length === 1 && x.off[0].t < N && x.off[0].req.includes(k) && !x.off[0].req.includes('pr') && x.off[0].en !== 'clinic' && !x.off[0].u2 && !x.yl).map((x) => [x.id, x.off[0].u, x.title, x.off[0].t.endsWith('01') ? '202901' : '202803']), l = once('exp'); assert.ok(l.length > 3, String(l.length));
  const plan = (n) => { const p = {}; for (const [id, , , t] of l.slice(0, n)) (p[t] ??= []).push(g(id)); return Y1(p); }, exp = (s) => reqsView(s, D).items.find((x) => x.id === 'exp'); let n = 1, total = l[0][1]; while (total < 6) total += l[n++][1]; const big = (k) => Math.max(...l.slice(0, k).map((x) => x[1])); let m = n, sum = total; while (sum - big(m) < 6) sum += l[m++][1];
  const a = exp(plan(n)), b = exp(plan(m)); assert.ok(a.unsure, 'it still rests on them'); if (n < 3) for (const x of l.slice(0, n)) assert.ok(a.unsure.includes(x[2]), a.unsure); assert.equal(b.unsure, undefined); assert.match(says(b), /^Planned, with one to spare: /); assert.match(b.text, /enough even if one of these courses falls through/);
  for (const c of a.courses.filter((x) => x.on)) assert.ok(c.why, `${c.title} says why`);
});
test('a course says what it counts for before and after the requirement is planned', () => {
  const x = [resolve({ g: 'trial-practice' }, '202801', D)], of = (s) => countsFor(x, reqsView(s, D).items, D), t = of(Y1()); assert.match(t, /experiential units/); assert.equal(of(Y1({ 202801: [g('trial-practice')], 202803: [e(6, 'Externship', 'field', { tag: 'exp' })] })), t); assert.equal(of(Y1({}, { credit: { exp: 6, units: 17 } })), '', 'not once it is done');
});
