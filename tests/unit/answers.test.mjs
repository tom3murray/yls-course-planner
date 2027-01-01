import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { answerTo, asksAbout, notNow } from '../../site/js/lib/answers.js';
import { clinicSays, firstSpring, timeAsked, timeLine, yearCatch, yearIn } from '../../site/js/lib/clinics.js';
import { catchesOf, wayOf } from '../../site/js/lib/catches.js';
import { makeSearch } from '../../site/js/lib/search.js';
import { lines } from '../../site/js/components/pick.js';
import { indexCore } from '../../site/js/lib/data.js';

const D = indexCore(JSON.parse(await readFile(new URL('../fixtures/core.json', import.meta.url))));
const began = (start, more) => ({ profile: start ? { start, ...more } : {}, plan: {}, sched: {}, interest: {}, bids: {}, prefs: {} });
const o = (x = {}) => ({ id: '202701-1', t: '202701', crn: '1', g: 'x', title: 'Housing Clinic', en: 'clinic', req: [], prof: [], m: [], u: 2, ...x });

test('a question about how things work leads to the page that answers it', () => {
  const to = { bid: ['when can i add classes', 'waitlist', 'wait list', 'add/drop', 'Add drop deadline', 'how do I drop a class?', 'bidding', 'register for classes', 'how do i get into a clinic'], exam: ['take-home', 'takehome exam', 'when are finals', 'exam schedule', 'self-scheduled'],
    need: ['1L requirements', 'degree requirements', 'how many units do i need', 'requirements for graduation'], clinic: ['can 1Ls take clinics', 'clinics for 1Ls', '1L clinic'] };
  for (const [k, l] of Object.entries(to)) for (const q of l) { assert.equal(asksAbout(q), k, q); assert.match(answerTo(q, D).href, /^#\/(bid|plan|next\/work=exam)$/); }
  for (const q of ['', 'evidence', 'exam', 'no exam', 'clinic', 'paper', 'administrative law', 'contract drafting']) assert.equal(answerTo(q, D), null, q);
});
test('no course title and no professor is taken for a question', () => { for (const s of [...D.groups.map((g) => g.title), ...D.profs.map((p) => p.name)]) assert.equal(asksAbout(s), '', s); });

test('the year of a student, and their first spring', () => {
  assert.deepEqual([yearIn(began('202603'), '202701'), yearIn(began('202503'), '202701'), yearIn(began('202403'), '202701'), yearIn(began(''), '202701'), yearIn(began('202703'), '202701')], [1, 2, 3, 0, 0]);
  assert.equal(yearIn(began('202603', { transfer: true }), '202701'), 2); assert.equal(firstSpring(began('202603'), '202701'), true); assert.equal(firstSpring(began('202603'), '202603'), false);
});
test('a limit by year speaks only to the years it is against', () => {
  const says = (html) => ['202603', '202503', '202403', ''].map((s) => yearCatch(o(), html, began(s))?.text ?? '');
  assert.deepEqual(says('Strong preference will be given to first-year students.'), ['', 'Prefers first-year students', 'Prefers first-year students', '']);
  assert.deepEqual(says('The course is open to second-year and third-year JD students, we give priority to third-year students.'), ['Only for second- and third-year students', 'Prefers third-year students', '', '']);
  assert.deepEqual(says('This course, while open to all YLS 2L and 3L students, aims to serve clerks.'), ['Only for second- and third-year students', '', '', '']);
  assert.deepEqual(says('Open only to first-year J.D. students.'), ['', 'Only for first-year students', 'Only for first-year students', '']);
  for (const x of ['No preference given to third-year students.', 'Open to first-year students.', 'Preference given to JD students.', '']) assert.deepEqual(says(x), ['', '', '', ''], x);
});
test('a limit by year is a catch before the class is added', () => {
  const x = D.byTerm.get(D.next).find((c) => c.en === 'limited'), y = +D.next.slice(0, 4) - 1, first = began(`${y}03`), second = began(`${y - 1}03`), html = 'Open only to second-year and third-year JD students.';
  assert.equal(wayOf(x, { D, state: first, html })?.text, 'Only for second- and third-year students'); assert.equal(wayOf(x, { D, state: second, html })?.k, 'limited');
  const pref = 'Preference given to first-year students.'; assert.ok(catchesOf(x, { D, state: second, html: pref }).some((c) => c.k === 'year')); assert.ok(!catchesOf(x, { D, state: first, html: pref }).some((c) => c.k === 'year'));
});
test('a clinic says what it asks beyond class, and that a 1L may begin in spring', () => {
  const html = 'Students must keep at least two days open per week from 9 AM - 1 PM during the semester, as this will allow them to attend court.';
  assert.deepEqual(timeAsked(html), ['at least two days a week open, 9 AM to 1 PM']); assert.equal(timeLine('Two days in court.'), ''); assert.match(timeLine(html), /asks for at least two days a week open/);
  assert.equal(clinicSays(o(), html, began('202603')), 'First-year students can begin clinics in spring. At least two days a week open, 9 AM to 1 PM'); assert.doesNotMatch(clinicSays(o(), html, began('202503')), /First-year/);
});
test('a search in Add a course hides no half of an advanced clinic', () => {
  const S = makeSearch(D), titles = lines(S.groups('advanced criminal justice'), D, { keepAdvanced: true }).map((v) => v.title); assert.ok(titles.includes('Advanced Criminal Justice Clinic: Fieldwork'), titles.join());
  const all = lines(D.groups, D, { keepAdvanced: true }), shown = new Set(all.flatMap((v) => v.halves.map((g) => g.id))); // one that was divided goes on in its parts
  assert.deepEqual(D.groups.filter((g) => !shown.has(g.id) && !D.groups.some((x) => x.was === g.id)).map((g) => g.title), []);
  assert.equal(new Set(all.map((v) => v.g.id)).size, all.length);
});
test('property finds its topic too', () => { const S = makeSearch(D), l = S.groups('property'); assert.equal(l[0].title, 'Property'); assert.ok(S.loose('property').size > 4); });
test('a course by its name that next semester does not have is said to be one of other semesters', () => {
  const x = notNow('property', D); assert.equal(x.title, 'Property'); assert.match(x.text, /^Not offered in Spring 2027\. Offered every fall/); assert.match(x.href, /#\/course\/property$/);
  for (const q of ['', 'evidence', 'property and regulation', 'tax', 'clinic']) assert.equal(notNow(q, D), null, q);
});
test('the bar: one careful answer with a page of the school, and no title is taken for it', () => {
  for (const q of ['bar exam', 'new york bar', 'NY bar', 'bar admission', 'which classes for the bar exam', 'bar']) { const a = answerTo(q, D); assert.equal(a?.k, 'bar', q); assert.match(a.href, /^https:\/\/law\.yale\.edu\//); assert.match(a.text, /Each state sets its own rules.*does not check/); }
  for (const q of ['barred', 'bar fight', 'embargo']) assert.equal(asksAbout(q), '', q);
});
test('two topics side by side find what answers to either', () => {
  const S = makeSearch(D), titles = (q) => S.groups(q).map((g) => g.title), both = titles('tax, immigration'); for (const q of ['tax', 'immigration']) for (const x of titles(q)) assert.ok(both.includes(x), x); assert.deepEqual(titles('tax or immigration'), both);
  assert.ok(S.offerings(D.next, 'tax, immigration').length >= S.offerings(D.next, 'tax').length); assert.ok(!S.loose('tax, immigration').has(S.groups('tax')[0]));
});
