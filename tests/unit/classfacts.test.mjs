// What the site says of a class, where it once said more than the catalog does (January 2027). Each claim is counted here straight from the raw catalog, or was taken back.
import './known.mjs';
import test from 'node:test'; import assert from 'node:assert/strict'; import { readFileSync, readdirSync } from 'node:fs';
import { indexCore } from '../../site/js/lib/data.js'; import { curve } from '../../site/js/lib/honors.js'; import { howIn } from '../../site/js/lib/halves.js'; import { yearCatch } from '../../site/js/lib/clinics.js'; import { workNow } from '../../site/js/lib/longfilters.js';
import { gradingWords } from '../../site/js/components/offered.js'; import { honorsFact } from '../../site/js/views/course.js'; import { usualOf } from '../../site/js/components/coursepane.js';
import { evalOf } from '../../scripts/facts.mjs'; import { gradedBy } from '../../scripts/graded.mjs'; import { papersIn } from '../../scripts/relations.mjs'; import { ALIASES, groupId } from '../../scripts/titles.mjs'; import { twinTitles } from '../../scripts/joins.mjs';
const at = (f) => new URL('../fixtures/' + f, import.meta.url), D = indexCore(JSON.parse(readFileSync(at('core.json')))), raws = readdirSync(at('data/raw/')).filter((f) => /^\d{6}\.json$/.test(f)).sort().map((f) => JSON.parse(readFileSync(at('data/raw/' + f))));

test('a class that is "Graded Or Credit/Fail" in the catalog is never called graded alone', () => {
  let n = 0; for (const r of raws) for (const c of r.courses.filter((x) => x.gradeMode === 2)) { const o = D.offering.get(`${r.term}-${c.crn}`); n++; if (r.term < '202503') assert.equal(gradingWords(o, D), 'Graded or credit/fail', c.title); assert.match(String(honorsFact(o, D, { mixed: true, honors: '' })), /^graded or credit\/fail/, c.title); } assert.ok(n >= 7, String(n));
  const o = D.offerings.find((x) => x.gm === 1 && x.t < '202503'); assert.equal(gradingWords(o, D), 'Graded'); assert.equal(gradingWords({ ...o, gm: 0 }, D), 'Not stated', 'what the catalog leaves out is no grade');
});
test('a paper on top of the exam is not offered in its place, and sections that differ are no choice', () => {
  const o = (t, ev, prof, x) => ({ id: `${t}-${prof}`, t, crn: prof, sec: '01', g: 'a', title: 'A', prof: [prof], u: 4, en: 'open', ev, gm: 1, hl: 2, req: [], m: [], ...x }), make = (l) => indexCore({ next: '202701', checkedAt: '2999-01-01', terms: D.terms, offerings: l, groups: [{ id: 'a', title: 'A' }], profs: [...new Set(l.flatMap((x) => x.prof))].map((name) => ({ id: name, name })) });
  const exams = ['202401', '202403', '202501'].map((t) => o(t, 'Exam Required', 'Ann Bell', { saw: 0, sp: 0 })), say = (x) => { const d = make([...exams, x]); return usualOf(d.group.get('a'), d).text; };
  assert.doesNotMatch(say(o('202603', 'Exam Required', 'Jo Rey', { sp: 1 })), /paper/); assert.match(say(o('202603', 'Exam with Paper Option', 'Jo Rey', { sp: 1 })), /exam, paper (only )?with Rey/);
  const two = make([o('202701', 'Exam Required', 'Ann Bell'), o('202701', 'Paper Required', 'Jo Rey')]); assert.equal(workNow(two.group.get('a')), 'exam or paper depends on the class'); assert.equal(workNow(make([o('202701', 'Exam with Paper Option', 'Ann Bell')]).group.get('a')), 'exam or paper');
});
test('a number of a past class names its term and who taught it, and the size of another professor’s class promises nothing', () => {
  const o = { t: '202701', crn: '1', prof: ['Ann Bell'], gm: 1, hl: 2, cap: 100 }, last = (prof, x) => ({ n: 34, term: '202601', prof, was: '', newer: null, ...x });
  assert.equal(curve(o, { last: last(['Ann Bell'], { sameProf: true }) }).text, '34 enrolled in Spring 2026 with Bell. At most 40% get Honors if more than 15 enroll again.');
  const other = curve(o, { last: last(['Jo Rey']) }); assert.equal(other.text, '34 enrolled in Spring 2026 with Rey. At most 40% get Honors if more than 15 enroll.'); assert.equal(other.short, 'At most 40% get Honors if over 15 enroll');
  assert.match(curve(o, { last: last([]) }).text, /^34 enrolled in Spring 2026\. /); assert.match(curve({ ...o, t: '202601' }, { size: { n: 9 } }).text, /^9 enrolled in Spring 2026\. Usually no limit/, 'the professor may have kept it');
});
test('Seminar in Private Law is one course under every subtitle, and old links lead to it', () => {
  const l = raws.flatMap((r) => r.courses.filter((c) => /^Seminar in Private Law/.test(c.title)).map((c) => ({ ...c, t: r.term }))); assert.equal(l.length, 3); assert.equal(new Set(l.map((c) => c.num + c.instructors)).size, 1);
  for (const t of [...l.map((c) => c.title), 'Seminar in Private Law: A Later Topic', 'Seminar in Private Law']) assert.equal(groupId(t), 'seminar-in-private-law', t); assert.equal(Object.values(ALIASES).filter((x) => x === 'seminar-in-private-law').length, 3);
});
test('two courses that may only share their title are named for a person, and a new section of a known one is not', () => {
  const text = (w) => Array.from({ length: 40 }, (_, i) => w + i).join(' '), c = (crn, num, instructors, desc) => ({ crn, num, title: 'Regulating Robots', instructors, desc }), build = (x) => twinTitles([{ term: '202601', courses: [c('1', '21286', 'Ann Bell', text('a'))] }, { term: '202701', courses: [x] }]);
  assert.deepEqual(build(c('2', '21529', 'Jo Rey', text('b'))), ['Regulating Robots (21529, Jo Rey), and (21286, Ann Bell) in Spring 2026']);
  for (const x of [c('2', '21286', 'Jo Rey', text('b')), c('2', '21529', 'Ann Bell', text('b')), c('2', '21529', 'Jo Rey', text('a')), c('2', '21529', 'Jo Rey', '')]) assert.deepEqual(build(x), []);
  for (let i = 3; i <= raws.length; i++) assert.ok(twinTitles(raws.slice(0, i)).length <= 5, 'few enough to be read');
});
test('new words of the catalog are not turned into a claim', () => {
  const who = (s) => yearCatch({ t: '202701', crn: '1', en: 'clinic', title: 'Aid' }, s, { profile: { start: '202403' } })?.text ?? '';
  for (const s of ['Limited to second-year students and above.', 'Limited to second-year students and up.', 'Open to second-year students, and to third-year students in the spring.']) assert.equal(who(s), '', s); assert.match(who('Limited to second-year students.'), /^Only for second-year/); assert.match(who('Limited to second-year students, with preference for third-year students.'), /^Only/);
  assert.deepEqual(papersIn(['Substantial Paper credit is available, but Supervised Analytic Writing credit will not be available.']), {}); assert.deepEqual(papersIn(['Neither Substantial Paper nor Supervised Analytic Writing credit will be available.']), { saw: 0, sp: 0 }); assert.deepEqual(papersIn(['Students may write a longer paper; however, SAW credit will not be available.']), { saw: 0 });
  for (const s of ['Paper in Lieu of Exam', 'Exam Optional']) assert.equal(evalOf({ evalType: s }), 'Not stated', s); assert.equal(evalOf({ evalType: 'Paper or Exam' }), 'Exam with Paper Option'); for (const s of ['Exam with Paper Option', 'Exam and Paper Required', 'Final Exam']) assert.equal(evalOf({ evalType: s }), s);
  for (const s of ['A final paper replaces the final exam.', 'Students are excused from the final exam.', 'There is an optional final exam.', 'Students will take part in a mock final exam.']) assert.notEqual(gradedBy(s, 'Paper Required').ev, 'Exam and Paper Required', s); assert.equal(gradedBy('There is a final exam.', '').ev, 'Exam Required');
  for (const s of ['Permission of the instructor is no longer required.', 'No permission of the instructor is required.', 'Students may enroll without permission of the instructors.', 'Students need not submit a resume.']) assert.equal(howIn(s), 'Ask the clinic how to enroll', s); assert.equal(howIn('No background is needed. Permission of the instructor required.'), 'Needs the professor’s permission');
});
