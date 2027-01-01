import test from 'node:test'; import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs'; import { indexCore } from '../../site/js/lib/data.js';
import { paperRecord, dependsOn, audit } from '../../site/js/lib/requirements.js'; import { answerTo } from '../../site/js/lib/answers.js'; import { sound } from '../../site/js/lib/catches.js'; import { blank } from '../../site/js/lib/store.js';
const D = indexCore(JSON.parse(readFileSync(new URL('../fixtures/core.json', import.meta.url))));
test('a professor whose class has an exam and a paper is not said to give only a paper', () => { const r = paperRecord('criminal-law-and-administration', 'saw', D, { term: '202703' }); assert.match(r.short, /^Exam and paper with/, r.short); });
test('a shared plan never speaks as if its seats were confirmed', () => {
  const o = D.offerings.find((x) => x.t === D.next && x.en === 'open' && x.u === 3 && !x.yl), s = Object.assign(blank(), { unsaid: true }); s.plan[D.next] = [{ g: o.g, crn: o.crn }]; s.sched[D.next] = { active: 0, list: [{ name: 'A', picks: [o.crn] }] };
  assert.notEqual(sound(s, D), true); assert.match(dependsOn(s.plan[D.next][0], D.next, s, D).text, /does not say if they have a seat/);
});
test('one paper over both terms of a yearlong course is never told that only one paper counts', () => {
  const g = 'race-inequality-and-the-law-directed-research'; for (const tag of ['saw', 'sp']) for (const u of [[2, 3], [3, 2], [3, 3], [1, 2]]) { const s = blank(); s.profile = { ...s.profile, start: '202603', grad: '202901' }; s.plan['202703'] = [{ g, u: u[0], tag }]; s.plan['202801'] = [{ g, u: u[1], tag }]; const a = JSON.stringify(audit(s, D)); assert.doesNotMatch(a, /Only one (Supervised|paper|can count)/, `${tag} ${u}: ${a.match(/Only one[^"]{0,90}/)}`); }
});
test('research that may be credit/fail is not silently counted as graded', () => {
  const s = blank(); s.profile = { ...s.profile, start: '202603', grad: '202901' }; const l = D.offerings.filter((x) => x.t === D.next && x.en === 'open' && !x.yl && x.gm === 1 && x.u === 4).slice(0, 2), line = (r) => { s.plan[D.next] = [...l.map((o) => ({ g: o.g, crn: o.crn })), { g: null, custom: 'Supervised research', kind: 'research', u: 4 }].slice(0, r); return audit(s, D).items.find((i) => i.id === 'graded2'); };
  assert.equal(l.length, 2, 'two graded classes of 4 units'); assert.equal(line(3).ifGraded, true); assert.notEqual(line(2).ifGraded, true);
});
test('whether a clinic can be dropped is answered with the rule, which is true of most of them', () => {
  for (const q of ['can I drop a clinic', 'how do I drop my clinic', 'dropping a clinic']) assert.match(answerTo(q, D)?.text ?? '', /^Most clinics cannot be dropped/, q); assert.doesNotMatch(answerTo('how do I drop a class?', D).text, /clinics/);
  const l = D.offerings.filter((o) => o.t === D.next && o.en === 'clinic'); assert.ok(l.filter((o) => o.req.includes('nodrop')).length > l.length / 2);
});
