// What a class asks for: the catalog's field and its description, read together (scripts/graded.mjs). Every case is a real class.
import test from 'node:test'; import assert from 'node:assert/strict'; import { readFileSync } from 'node:fs';
import { gradedBy } from '../../scripts/graded.mjs'; import { papersIn } from '../../scripts/relations.mjs';
import { indexCore } from '../../site/js/lib/data.js'; import { blank } from '../../site/js/lib/store.js'; import { buildSchedules } from '../../site/js/lib/suggest.js';
import { workCount, mustSit, mustWrite, eitherWay } from '../../site/js/lib/exams.js'; import { workWords } from '../../site/js/lib/format.js'; import { hasExam } from '../../site/js/lib/schedule.js'; import { keeps, NONE } from '../../site/js/lib/filters.js';
import { workFor } from '../../site/js/lib/usual.js'; import { paperIn, paperRecord } from '../../site/js/lib/requirements.js'; import { workLine } from '../../site/js/components/details.js';
const D = indexCore(JSON.parse(readFileSync(new URL('../fixtures/core.json', import.meta.url)))), T = '202701', of = (id) => D.offering.get(id), health = of('202701-22368');
const ev = (html, field) => gradedBy(html, field).ev, SHORT = 'Multiple/Short Response Papers', PAPER = 'Paper Required', EXAM = 'Exam Required', PICK = 'Exam with Paper Option';

test('an exam that only the description names is found', () => {
  assert.equal(ev('Grading will be accomplished as follows: short exercises to ensure readings are done will be graded for completion only; 2 short response papers for speakers; and a final exam. Students may write a short paper instead of the response papers.', SHORT), 'Exam and Short Papers Required');
  assert.equal(ev('The course concludes with a self-scheduled examination.', SHORT), 'Exam and Short Papers Required'); assert.equal(ev('Response paper assignments and short exam.', PAPER), 'Exam and Paper Required');
  assert.equal(ev('Course requirements include in-class quizzes and an in-person final exam.', ''), EXAM); assert.equal(ev('<b>Note:</b> The final examination will be a closed-book exam covering all the material.', 'Not Applicable'), EXAM);
  assert.equal(ev('Graduates and Law students are expected to attend the undergraduate lectures and take tests alongside the undergraduate population.', ''), EXAM);
});
test('a choice between an exam and a paper is a choice', () => {
  for (const [html, field] of [['Students can either write a term paper or complete a take-home final exam.', PAPER], ['Self-scheduled examination or paper option.', EXAM], ['Students taking the course for 2 units are required to take an examination.', PAPER], ['Course evaluation will be based on a series of written, problem-focused assignments and either a final group take-home exam or a reflection paper.', '']]) assert.equal(ev(html, field), PICK, html);
  assert.equal(ev('Exam required. Optional paper, including SAW, for additional credit.', PICK), EXAM, 'the paper comes on top of the exam');
});
test('what is no exam and no paper is not taken for one', () => {
  for (const html of ['There will be no exam.', 'In lieu of a final exam, students will perform.', 'The seminar is a practice-oriented examination of advocacy on behalf of veterans.', 'An in-depth examination of bankruptcy law.', 'Skills that will be tested on the NextGen Bar Exam.', 'Complete a seminar by the end of the examination period.', 'It is quickly put to the test by a motion to dismiss.',
    'Students in this seminar will attend the Workshop, having read the speakers’ papers.', 'Students who wish to qualify for a third unit will need to write a paper.', 'All students will have the opportunity to write related research papers.', 'Neither Substantial Paper nor Supervised Analytic Writing credit will be available.', 'Prerequisite: Evidence.']) assert.deepEqual(gradedBy(html, ''), {}, html);
  assert.deepEqual(gradedBy('Instead of an exam, students will prepare reaction papers.', PAPER), {}); assert.deepEqual(gradedBy('Students may submit a paper in lieu of the exam.', PICK), {}); assert.deepEqual(gradedBy('The closed-book examination includes essay questions.', EXAM), {});
});
test('papers of a class whose field is empty, and other graded work', () => {
  for (const html of ['To receive credit, students are to submit four reflection papers, circulated in advance.', 'Short reaction papers will be required during the term.', 'There will be a series of short papers on the topics in lieu of a single large paper.', 'Students must write weekly reading responses.']) assert.equal(ev(html, ''), SHORT, html);
  assert.equal(ev('Weekly 2-page papers and an end-of-semester 10-page paper required.', ''), PAPER);
  for (const html of ['Students will complete four writing assignments.', 'Evaluation based on final project and homework.', 'Students will write a short-ish “thought piece” (NOT a research paper).', 'In place of a final exam, students will submit a motion in limine.']) { const x = gradedBy(html, ''); assert.deepEqual([x.ev, x.other], [undefined, 1], html); }
});
test('the health class has an exam and short papers on every page', () => {
  assert.equal(workWords(health), 'Exam and short papers'); assert.equal(health.evc, SHORT); assert.ok(hasExam(health) && mustSit(health) && mustWrite(health) && !eitherWay(health)); assert.deepEqual(workCount([health], true), [[1, 'exam'], [1, 'paper']]);
  const w = workFor(D.group.get(health.g), D, { term: T, crn: health.crn }); assert.deepEqual(w, { text: 'exam and short papers', lo: 1, hi: 1 });
  for (const k of ['exam', 'noexam']) assert.ok(keeps(health, { ...NONE, work: [k] }, { D, picks: [] }), k);
  assert.equal(workLine(health, null, null), 'Exam, date not posted yet, and short papers. The catalog lists short papers, its description an exam and short papers');
  assert.equal(paperIn(health, 'saw'), 'pick', 'its longer paper is a choice'); const liman = of('202701-22245'); assert.equal(workLine(liman, null, null), 'Short papers. Only its description names short papers'); assert.equal(paperIn(liman, 'saw'), '', 'the field says nothing of a long one');
});
test('every class whose words come from its description keeps the field beside them, and has words every page knows', () => {
  const l = D.offerings.filter((o) => 'evc' in o); assert.ok(l.length > 40); for (const o of l) { assert.notEqual(o.ev, o.evc, o.id); assert.match(workWords(o), /^(Exam|Paper|Short papers|Exam or paper|Exam and paper|Exam and short papers)$/, o.id); assert.ok(!/undefined/.test(workLine(o, null, null)), o.id); }
  for (const o of D.offerings) assert.equal(hasExam(o), /exam/i.test(workWords(o)), `${o.id} counts an exam and does not say so, or the other way round`);
  assert.equal(workLine({ ev: '', wk: 1 }, null, ''), 'No exam or paper listed, but the description names other graded work');
});
test('an optional paper that may be a SAW is no "exam only"', () => {
  for (const s of ['Paper (including SAW) optional for additional credit.', 'Optional paper, including SAW, for additional credit.']) assert.deepEqual(papersIn([s]), { saw: 1, sp: 1 });
  const o = of('202701-22302'); assert.ok(mustSit(o)); const r = paperRecord(o.g, 'saw', D, { term: T, crn: o.crn }); assert.deepEqual([r.v, r.short], ['yes', 'Only with the optional paper']);
});
test('a class is never said to clash with itself, and the builder says what keeps it out', () => {
  const now = D.byTerm.get(T), admin = now.find((o) => /^Administrative Law$/.test(o.title)), mlp = of('202701-22126'), state = { ...blank(), profile: { start: '202603', grad: '202901' }, sched: { [T]: { active: 0, list: [{ name: 'A', picks: [admin.crn] }] } } };
  const go = (o, choices) => buildSchedules({ D, state, keep: [admin.crn], use: [o.crn], choices: { closed: true, ...choices } }).unused.map((x) => x.why);
  assert.deepEqual(go(mlp, { until: 960 }), ['ends at 5:30 PM']); assert.deepEqual(go(mlp, { off: [4] }), ['meets on Thursday']);
  const hit = now.find((o) => o.en === 'permission' && !o.hid && o.g !== admin.g && o.m.some((a) => admin.m.some((b) => a[0] === b[0] && a[1] < b[2] && b[1] < a[2]))); assert.deepEqual(go(hit, {}), ['clashes with Administrative Law'], 'this one stopped the builder');
  for (const o of now.filter((x) => x.en !== 'open' && !x.hid && x.m.length)) for (const why of go(o, { exams: 0, until: 960 })) assert.ok(!why.includes(o.title), `${o.title} ${why}`);
});
