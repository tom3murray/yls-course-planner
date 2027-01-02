// The catalog reader's small parts: one value, one meaning, one term. Whole reads are tried in tests/chaos/.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { textOf, crnOf, titleOf, unitsOf, timeOf, daysOf, meetsOf, namesOf, reqsOf, dateOf } from '../../scraper/fields.mjs';
import { tidy, mend, mendExams, examsIn, whose, judge, withPast, ownNumbers, renames, isOver, slipped } from '../../scraper/judge.mjs';
import { oddExams, translate, successors, blank, sound } from '../../scraper/meaning.mjs';
import { people } from '../../scripts/diff.mjs'; import { tagOf, REQS } from '../../scripts/labels.mjs';
import { groupId, isPlaceholder } from '../../scripts/titles.mjs';

const L = JSON.parse(readFileSync(new URL('../../scraper/config.json', import.meta.url))).limits;
const base = JSON.parse(readFileSync(new URL('../chaos/catalog.json', import.meta.url))), T = base['202701'], copy = () => structuredClone(T);

test('one value in every format we can think of, and nothing guessed', () => {
  assert.equal(timeOf('1:30 PM'), '13:30'); assert.equal(timeOf('13:30:00'), '13:30'); assert.equal(timeOf('1900-01-01T13:30:00'), '13:30'); assert.equal(timeOf('13:30:00Z'), undefined); assert.equal(timeOf(810), undefined); assert.equal(timeOf('25:00'), undefined);
  assert.deepEqual(daysOf('MW'), ['Monday', 'Wednesday']); assert.deepEqual(daysOf('TuTh'), ['Tuesday', 'Thursday']); assert.deepEqual(daysOf('Mon, Wed'), ['Monday', 'Wednesday']); assert.equal(daysOf(3), undefined); assert.equal(daysOf('Someday'), undefined);
  assert.equal(meetsOf([{ day: 'Monday', start: '1:30', end: '3:20' }]), undefined, 'AM or PM is missing'); assert.deepEqual(meetsOf([]), []); assert.deepEqual(meetsOf([{ day: '', start: '00:00:00', end: '00:00:00' }]), []);
  assert.deepEqual(unitsOf('2-4 units'), [2, 4]); assert.deepEqual(unitsOf('3,0'), [3, undefined]); assert.equal(unitsOf('three')[0], undefined); assert.equal(unitsOf('')[0], undefined);
  assert.equal(crnOf('022197'), '22197'); assert.equal(crnOf('202701-22197', '202701'), '22197'); assert.equal(crnOf(0), undefined); assert.equal(crnOf('L22197'), undefined);
  assert.deepEqual(titleOf('CANCELED: Property'), { title: 'Property', canceled: true }); assert.equal(titleOf('Law &amp; Order').title, 'Law & Order');
  assert.equal(dateOf('05/06/2027'), '2027-05-06'); assert.equal(dateOf('13/05/2027'), undefined); assert.equal(dateOf('soon'), undefined);
  assert.equal(textOf('{"Id":1,"Label":"Open"}'), undefined, 'a record written as text'); assert.equal(reqsOf('{"List":[]}'), undefined); assert.deepEqual(reqsOf('A; B'), ['A', 'B']); assert.equal(reqsOf(undefined), undefined);
});
test('names, however they are written', () => {
  const known = new Map([['annlee', 'Ann Lee'], ['fionascottmorton', 'Fiona Scott Morton']]);
  for (const v of ['Lee, Ann; Ray, Bob', 'Ann Lee / Bob Ray', 'Prof. Ann Lee and Bob Ray, J.D.', 'Ann Lee<br>Bob Ray', [{ Name: 'Ann Lee' }, { Name: 'Bob Ray' }]]) assert.equal(namesOf(v, known), 'Ann Lee and Bob Ray', JSON.stringify(v));
  assert.equal(namesOf('Aïcha Woods <aïcha.woods@yale.edu>, Bob Ray'), 'Aïcha Woods and Bob Ray'); assert.equal(namesOf('Staff'), ''); assert.equal(namesOf('To Be Announced'), ''); assert.equal(namesOf(7), undefined); assert.equal(namesOf(undefined), undefined); assert.equal(namesOf('FIONA SCOTT MORTON', known), 'Fiona Scott Morton');
});
test('a requirement is known by its exact words, never by a part of them', () => {
  for (const [label, tag] of REQS) assert.equal(tagOf(label), tag); assert.equal(tagOf('Does not count toward Experiential Unit Requirement'), undefined); assert.equal(tagOf('Experiential Learning Fair'), undefined);
});
test('a new name takes the place of an old one only on the same classes', () => {
  const pairs = (f) => Array.from({ length: 20 }, (_, i) => f(i)), know = (t) => (t === 'B' ? 'b' : undefined);
  assert.deepEqual([...successors(pairs((i) => [i < 8 ? ['a'] : [], i < 8 ? ['New A'] : []]), know).learned], [['New A', 'a']]);
  const mixed = successors(pairs((i) => [i < 8 ? ['a'] : [], i % 2 ? ['Other'] : []]), know); assert.equal(mixed.learned.size, 0); assert.ok(mixed.gone.has('a'));
  assert.equal(successors(pairs((i) => [i < 8 ? ['a'] : [], i < 8 ? ['Does not count toward A'] : []]), know).learned.size, 0, 'the opposite is not a new name');
  assert.equal(successors(pairs((i) => [i < 3 ? ['a'] : [], i < 3 ? ['New A'] : []]), know).learned.size, 0, 'three classes prove nothing');
});
test('numbers mean what the catalog\'s own list says', () => {
  const rows = copy().courses.map((c) => Object.assign(c, { ids: {} })); for (const c of rows) c.status = 9; const mem = blank();
  translate(rows, T, { status: { 9: 'Published', 2: 'Recently Canceled' } }, mem); assert.ok(rows.every((c) => c.status === 2));
  const odd = copy().courses.map((c) => Object.assign(c, { ids: {} })); odd[0].status = 7; const { issues } = translate(odd, T, { status: { 2: 'Published', 7: 'Under Review' } }, sound(null)); assert.ok(issues.length); assert.notEqual(odd[0].status, 2);
});
test('one field that cannot be read does not stop the others', () => {
  const rows = copy().courses; for (const c of rows) c.instructors = undefined; rows[0].title = 'A Newer Title'; rows.push({ ...structuredClone(rows[1]), crn: '29998', title: 'Brand New', instructors: undefined });
  const m = mend(rows, T, L); assert.deepEqual(m.kept, ['instructors']); assert.equal(m.courses.find((c) => c.crn === T.courses[0].crn).title, 'A Newer Title'); assert.equal(m.courses.find((c) => c.crn === T.courses[0].crn).instructors, T.courses[0].instructors); assert.equal(m.courses.find((c) => c.crn === '29998').instructors, '');
  const u = copy().courses; for (const c of u) { c.uLo *= 2; c.uHi *= 2; } u.push({ ...structuredClone(u[1]), crn: '29998', title: 'Brand New' }); const x = mend(u, T, L); assert.ok(x.courses.every((c) => c.uLo === (T.courses.find((o) => o.crn === c.crn)?.uLo ?? null)));
  const late = x.courses.find((c) => c.crn === '29998'); assert.equal(late.uLo, null, 'its units are in the doubted form too'); assert.deepEqual(late.odd, ['units'], 'the class is shown, and its units are not stated'); assert.equal(m.courses.find((c) => c.crn === '29998').odd[0], 'professor');
  const again = mend([...copy().courses, { ...structuredClone(T.courses[1]), crn: '29998', uLo: 2, uHi: 0 }], { ...T, courses: x.courses }, L).courses.find((c) => c.crn === '29998'); assert.equal(again.uLo, 2); assert.equal(again.odd, undefined, 'read at last');
  const still = mend([...copy().courses, { ...structuredClone(T.courses[1]), crn: '29998', uLo: undefined }], { ...T, courses: x.courses }, L).courses.find((c) => c.crn === '29998'); assert.deepEqual(still.odd, ['units'], 'as long as nobody can read it');
});
test('a row that cannot be placed gives way, and the rest goes on', () => {
  const rows = copy().courses; rows[0].crn = undefined; rows[1].title = '\uFFFD'; const t = tidy(rows, T, L); assert.ok(!t.bad); assert.equal(t.courses.length, T.courses.length); assert.equal(t.courses.find((c) => c.crn === T.courses[1].crn).title, T.courses[1].title);
  const fresh = copy().courses.slice(0, 40); for (const c of fresh.slice(0, 5)) c.crn = undefined; const f = tidy(fresh, null, L); assert.equal(f.courses.length, 35); assert.equal(f.left, 5, 'the site can say that they are missing'); assert.equal(f.issues.length, 1); for (const c of fresh.slice(0, 15)) c.crn = undefined; assert.equal(tidy(fresh, null, L).courses.length, 25); for (const c of fresh.slice(0, 21)) c.crn = undefined; assert.ok(tidy(fresh, null, L).bad);
});
test('a whole new term with units nobody can read is there without them, and capitals are no new titles', () => {
  const rows = copy().courses; for (const c of rows) c.uLo = undefined; const m = mend(rows, null, L); assert.ok(m.courses.every((c) => c.odd.includes('units'))); assert.equal(judge(null, m.courses, L).verdict, 'ok');
  const loud = copy().courses; for (const c of loud) c.title = c.title.toUpperCase(); loud.push({ ...structuredClone(loud[0]), crn: '29998', title: 'LAW OF THE SEA: AN INTRODUCTION TO U.S. AND EU RULES' }); const t = tidy(loud, T, L).courses;
  assert.equal(t.find((c) => c.crn === '29998').title, 'Law of the Sea: An Introduction to U.S. and EU Rules'); for (const c of T.courses) assert.equal(t.find((x) => x.crn === c.crn).title.toLowerCase(), c.title.toLowerCase()); assert.ok(t.filter((c) => c.title === T.courses.find((o) => o.crn === c.crn)?.title).length >= T.courses.length - 2);
});
test('names that move along by one class are no slipped numbers, though a seminar and its fieldwork then look exchanged', () => {
  const l = Array.from({ length: 60 }, (_, i) => ({ crn: String(40000 + i), title: `Course ${i}`, sec: '01', instructors: i < 20 ? `Teacher ${i >> 1}` : `Teacher ${i}`, meets: [] })), prev = { term: '202701', courses: l, exams: [] };
  assert.equal(slipped(prev, l.map((c, i) => ({ ...c, title: l[(i + 1) % 60].title })), L), null, 'names');
  assert.equal(slipped(prev, l.map((c, i) => ({ ...c, crn: String(40001 + i) })), L).n, 60, 'numbers');
});
test('whose courses are these, and may they replace ours', () => {
  const others = [base['202603'], base['202601']]; assert.equal(whose(T, copy().courses, L, { others }), null); assert.match(whose(T, base['202603'].courses, L, { others }).why, /these are the courses of Fall 2026/);
  const cut = (n) => judge(T, copy().courses.slice(0, n), L, { others }), n = T.courses.length;
  assert.equal(cut(n).verdict, 'ok'); assert.equal(cut(Math.round(n * 0.9)).verdict, 'ok'); assert.deepEqual([cut(Math.round(n * 0.7)).days, cut(Math.round(n * 0.45)).days, cut(Math.round(n * 0.2)).days], [1, 7, 28]); assert.equal(judge(T, [], L).verdict, 'refuse');
  assert.equal(judge(T, copy().courses.slice(0, 5), L, { over: true }).verdict, 'ok'); assert.equal(withPast(T, copy().courses.slice(0, 5)).length, n, 'a finished term loses nothing');
  assert.ok(isOver('202603', Date.parse('2027-02-01'))); assert.ok(!isOver('202603', Date.parse('2027-01-31'))); assert.ok(!isOver('202701', Date.parse('2027-06-30')));
});
test('a finished term with new numbers keeps its own, and a class that is really new is added', () => {
  const next = (f) => copy().courses.map((c, i) => ({ ...c, crn: f(c, i) })), all = ownNumbers(T, next((c) => String(+c.crn + 5000))); assert.deepEqual(all.courses, T.courses); assert.equal(all.other.size, T.courses.length);
  assert.deepEqual(ownNumbers(T, next((c, i) => T.courses[(i + 1) % T.courses.length].crn)).courses, T.courses, 'numbers that went from class to class'); assert.equal(whose(T, next((c) => String(+c.crn + 5000)), L, { over: true }), null); assert.equal(whose(T, next((c) => String(+c.crn + 5000)), L).verdict, 'hold', 'a coming term is another matter');
  const rows = [...copy().courses, { ...copy().courses[0], crn: '29998', title: 'A Late Addition' }], r = ownNumbers(T, rows); assert.equal(r.courses, rows); assert.equal(r.other.size, 0);
});
test('exam records keep what the catalog stopped showing for most of them, and no date outside the semester', () => {
  const l = structuredClone(T.exams); for (const e of l) e.time = undefined; l.push({ ...l[0], crn: '29998', end: undefined }); const said = mendExams(l, T.exams, L); assert.equal(said.length, 1); assert.match(said[0], /exam times/);
  assert.deepEqual(l.slice(0, -1).map((e) => e.time), T.exams.map((e) => e.time)); assert.equal(l.at(-1).start, '1900-01-01', 'a new exam without its last day has no date yet');
  const one = structuredClone(T.exams); one[0].time = '00:00:00'; assert.deepEqual(mendExams(one, T.exams, L), []); assert.equal(one[0].time, '00:00:00', 'one exam that loses its time is news');
  const odd = structuredClone(T.exams); odd[0].start = odd[0].end = '2026-05-05'; const r = examsIn('202701', odd, T.exams); assert.equal(r.odd.length, 1); assert.deepEqual(r.list, T.exams); assert.equal(examsIn('202701', odd.slice(0, 1)).list.length, 0);
});
test('classes without a name are not one course', () => {
  assert.ok(isPlaceholder('Title TBD')); assert.ok(isPlaceholder('Course To Be Announced')); assert.ok(!isPlaceholder('Forthcoming Law of the Sea')); assert.ok(!isPlaceholder('Property'));
  assert.notEqual(groupId('Title TBD', '202701-1'), groupId('Title TBD', '202701-2')); const a = copy(), b = copy(); a.courses[0].title = 'Title TBD'; b.courses[0].title = 'The Law of New Names';
  assert.deepEqual(renames(a, b, groupId, () => false), [[groupId('Title TBD', `202701-${a.courses[0].crn}`), 'the-law-of-new-names'].map((x) => (x === 'the-law-of-new-names' ? groupId('The Law of New Names') : x))]);
});
test('a kind of exam we do not know is reported, with its classes', () => {
  const e = (crn, kind, desc) => ({ crn, kind, desc }); assert.deepEqual(oddExams([e('1', 'SE', 'Scheduled'), e('2', 'OR', 'Oral Exam'), e('3', '', ''), e('4', 'SB', '')]), []);
  assert.deepEqual(oddExams([e('5', 'TH', 'Take-Home'), e('6', 'SS', 'Take-Home'), e('7', 'ZZ', '')]).map((i) => i.text), ['kind of exam "Take-Home" on 2 classes, for example CRN 5', 'kind of exam "ZZ" on 1 class, for example CRN 7']);
});
test('words that stand where a name would are nobody, and real names stay', () => {
  for (const n of ['Faculty Member', 'Instructor Pending', 'To Be Announced', 'Staff', 'Staff 2', 'N/A', 'T.B.A.', 'Professor TBA', 'Various Instructors', 'Law School Staff', 'Not yet assigned']) { assert.equal(namesOf(n), '', n); assert.deepEqual(people(n), [], n); }
  for (const n of ['Ann Staff', 'Noah Member', 'Will Pending', 'Nona Tban', 'Ann Faculty-Jones', 'New Haven']) { assert.equal(namesOf(n), n); assert.deepEqual(people(n), [n]); } assert.equal(namesOf('Ann Lee and Faculty Member'), 'Ann Lee');
});

test('labels that come after a list without any are filled in, and no change to wait for', () => {
  const rows = copy().courses, bare = rows.map((c) => ({ ...structuredClone(c), reqs: [] })), L_ = (l) => l.reduce((n, c) => n + c.reqs.length, 0), had = L_(rows);
  const m = mend(structuredClone(rows), { term: T, courses: bare }, L); assert.equal(L_(m.courses), had); assert.ok(!m.issues.some((i) => i.field === 'reqs'));
  const label = 'Counts toward Experiential Unit Requirement', other = rows.map((c) => ({ ...structuredClone(c), reqs: c.reqs.filter((x) => x !== label) })); assert.ok(mend(structuredClone(rows), { term: T, courses: other }, L).issues.some((i) => i.field === 'reqs'), 'one new label on many classes that had others still waits');
});
