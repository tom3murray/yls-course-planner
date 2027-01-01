// Graded or credit/fail: one answer on every page (site/js/lib/grading.js), and the rules that read it.
import test from 'node:test'; import assert from 'node:assert/strict'; import { readFileSync } from 'node:fs';
import { indexCore } from '../../site/js/lib/data.js'; import { blank } from '../../site/js/lib/store.js';
import { gradeRecord, gradeChoice, gradeWords } from '../../site/js/lib/grading.js'; import { audit, resolve } from '../../site/js/lib/requirements.js';
import { cardLine } from '../../site/js/components/addplan.js'; import { usualOf } from '../../site/js/components/coursepane.js'; import { laterWords } from '../../site/js/views/course.js';
import { reqsView } from '../../site/js/components/reqs.js'; import { ruleOf } from '../../site/js/lib/rules.js';
const D = indexCore(JSON.parse(readFileSync(new URL('../fixtures/core.json', import.meta.url)))), F = '202703', S = '202801', courses = D.groups.filter((g) => g.off?.length);
const state = (plan, profile) => { const s = blank(); s.profile = { start: '202603', grad: '202901', joint: false, ...profile }; s.plan = plan; return s; }, graded = (s) => audit(s, D).items.find((i) => i.id === 'graded');

test('Federal Courts follows its professor: credit/fail with Amar, graded with Smith or West', () => {
  const g = 'federal-courts', v = (w) => gradeRecord(g, D, w).v; assert.deepEqual([v({ term: F }), v({ term: F, prof: 'Fred Smith' }), v({ term: F, prof: 'Akhil Reed Amar' }), v({ term: '202701' }), v()], ['cf', 'graded', 'cf', 'graded', 'some']);
  assert.equal(gradeWords(g, D), 'credit/fail with Amar'); assert.match(cardLine({ g }, F, D), /^Probably Amar.*, credit\/fail$/); assert.doesNotMatch(cardLine({ g, prof: 'Fred Smith' }, F, D), /credit/);
  const i = graded(state({ [F]: [{ g }] })); assert.equal(i.planned, 0); assert.equal(i.courses.find((c) => c.term === F).why, 'Credit/fail'); assert.equal(graded(state({ [F]: [{ g, prof: 'Fred Smith' }] })).planned, 4);
});
test('where a semester is chosen, a course that is credit/fail only with some says both', () => {
  const g = 'federal-courts'; assert.equal(gradeChoice(g, D, { term: F }), 'credit/fail'); assert.equal(gradeChoice(g, D, { term: '202701' }), 'graded'); assert.equal(gradeChoice('evidence', D, { term: F }), '');
});
test('every page gives the same answer for every course, and no Honors limit for one that is credit/fail', () => {
  for (const g of courses) {
    const all = gradeRecord(g.id, D), usual = usualOf(g, D); if (all.v !== 'graded') assert.ok(usual.text.toLowerCase().includes(all.short.toLowerCase()), g.id); if (all.v === 'cf') assert.doesNotMatch(usual.text, /Honors/, g.id); else if (all.v === 'graded') assert.doesNotMatch(usual.text, /credit\/fail/i, g.id);
    for (const term of [D.next, F, S]) {
      const { v, gm } = gradeRecord(g.id, D, { term }), x = resolve({ g: g.id }, term, D), card = String(cardLine({ g: g.id }, term, D) || ''); assert.equal(x.gm, gm, g.id); assert.equal(!!x.mix, v === 'some', g.id);
      if (card) assert.equal(/credit\/fail/.test(card), v !== 'graded', `${g.id} ${term}: ${card}`); if (term > D.next) { const l = laterWords(g, term, D); if (l.who) assert.equal(l.grade, gradeChoice(g.id, D, { term }), g.id); }
      if (v !== 'graded') assert.notEqual(all.v, 'graded', `${g.id}: the list of courses must say it too`);
    }
  }
});
test('a course that is graded in some years only is not counted as sure, and the rule says what it rests on', () => {
  const g = 'aggregate-litigation', own = { g: null, custom: 'Economics', kind: 'outside', u: 49 }; assert.equal(gradeRecord(g, D, { term: S }).v, 'some');
  const s = state({ [F]: [own], [S]: [{ g }] }), i = graded(s); assert.deepEqual([i.have + i.planned, i.status, i.unsure], [49, 'ontrack', 'Met only if Aggregate Litigation is graded']); assert.match(i.text, /credit\/fail in some years, so its 2 units may not count/);
  const v = reqsView(s, D); assert.ok(v.rows.some((x) => x.id === 'graded'), 'in the open, not in the fold'); assert.equal(ruleOf(i).met, false); assert.match(v.sum, /not certain/);
  assert.match(i.courses.find((c) => c.title === 'Aggregate Litigation').why, /^Credit\/fail in some years, so it may not count$/); assert.equal(resolve({ g, tag: 'saw' }, S, D).gm, 1, 'a student who writes that paper in it gets a grade');
});
test('12 to 16 units a term: a term that breaks the rule is named, and what is not planned yet is one sum', () => {
  const load = (plan, p) => { const i = reqsView(state(plan, p), D).totals.find((x) => x.id === 'load'); return i && { ...ruleOf(i), list: i.list }; }, c = (u) => [{ g: null, custom: 'A', kind: 'class', u }];
  const a = load({ 202701: c(14), 202703: c(10), 202801: c(12), 202803: c(18) }); assert.equal(a.why, 'Fall 2028 has 18. 12 units still to plan'); assert.equal(a.met, false); assert.deepEqual(a.list.slice(1), ['Fall 2027: 10 units, 2 more needed', 'Spring 2028: 12 units', 'Fall 2028: 18 units, 2 too many', 'Spring 2029: needs at least 12']);
  const ok = load({ 202701: c(14), 202703: c(12), 202801: c(12), 202803: c(13), 202901: c(16) }); assert.deepEqual([ok.met, ok.mine, ok.why, ok.text], [true, '12 to 16', '', 'Take 12 to 16 units in every term after the first.']);
});
test('near the end the headline names what is not certain', () => {
  const clinic = D.groups.find((g) => g.off?.some((o) => o.t === D.next && o.en === 'permission' && o.req.includes('pr') && o.u >= 2)), o = clinic.off.find((x) => x.t === D.next);
  const s = state({ 202701: [{ g: clinic.id, crn: o.crn }, { g: null, custom: 'A', kind: 'outside', u: 12 }] }, { start: '202403', grad: '202701', credit: { units: 75, graded: 60, crim: true, exp: 6, ccc: true, saw: true, sp: true } }), h = audit(s, D).headline; assert.equal(h.tone, 'warn'); assert.match(h.text, /Not certain yet: Professional responsibility\./);
});
