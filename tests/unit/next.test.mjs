import test from 'node:test'; import assert from 'node:assert/strict';
import { NONE, askedFor, keeps, byTitle, bySize, countFilters, toAddress, fromAddress } from '../../site/js/lib/filters.js';
import { unitLine } from '../../site/js/views/next.js';
import { nameOf, workOf, limitOf, sizeText, howIn } from '../../site/js/components/offer.js';
import { honorsWords } from '../../site/js/lib/honors.js';
import { tones, shortTitle } from '../../site/js/components/week.js';
const o = (x) => ({ id: x.crn, t: '202701', sec: '01', g: x.crn, title: 'T' + x.crn, prof: ['Ann Lee'], u: 3, en: 'open', ev: 'Exam Required', gm: 1, hl: 2, cap: 100, req: [], m: [[1, 600, 700]], ...x });
const f = (x) => ({ ...NONE, ...x });
test('first-term courses show only when searched for or already picked', () => {
  const a = o({ crn: '1', req: ['first'] });
  assert.equal(keeps(a, NONE), false); assert.equal(keeps(a, f({ q: 'torts' })), true); assert.equal(keeps(a, NONE, { picks: [a] }), true);
});
test('days and fit', () => {
  const a = o({ crn: '1', m: [[1, 600, 700], [3, 600, 700]] }), none = o({ crn: '2', m: [] }), b = o({ crn: '3', m: [[1, 650, 750]] });
  assert.equal(keeps(a, f({ off: [5] })), true); assert.equal(keeps(a, f({ off: [3] })), false); assert.equal(keeps(none, f({ off: [1] })), true);
  assert.equal(keeps(b, f({ fit: true }), { picks: [a] }), false); assert.equal(keeps(a, f({ fit: true }), { picks: [a] }), true); assert.equal(keeps(none, f({ fit: true }), { picks: [a] }), true);
});
test('units, work, Honors limit and requirements', () => {
  const v = o({ crn: '1', u: 2, u2: 4 }); assert.equal(keeps(v, f({ units: [3] })), true); assert.equal(keeps(v, f({ units: [4] })), true); assert.equal(keeps(v, f({ units: [1] })), false);
  assert.equal(keeps(o({ crn: '2', u: 0.5 }), f({ units: [1] })), true); assert.equal(keeps(o({ crn: '2', u: 5 }), f({ units: [4] })), true);
  const opt = o({ crn: '3', ev: 'Exam with Paper Option' }), both = o({ crn: '4', ev: 'Exam and Paper Required' }), p = o({ crn: '5', ev: 'Paper Required', cap: 12, req: ['pr'] });
  assert.deepEqual([opt, both, p].map((x) => keeps(x, f({ work: 'exam' }))), [true, true, false]); assert.deepEqual([opt, both, p].map((x) => keeps(x, f({ work: 'noexam' }))), [true, false, true]);
  assert.equal(keeps(p, f({ nocap: true })), true); assert.equal(keeps(opt, f({ nocap: true })), false);
  assert.equal(keeps(p, f({ req: ['exp', 'pr'] })), true); assert.equal(keeps(opt, f({ req: ['pr'] })), false);
});
test('filters that are on are counted', () => {
  const small = f({ small: true, q: 'x' }), size = (n) => ({ size: () => n }), c = { t: '202701', crn: '9', title: 'C', m: [], req: [], u: 2, cap: 150 };
  assert.equal(keeps(c, small, size(15)), true); assert.equal(keeps(c, small, size(16)), false); assert.equal(keeps(c, small, size(null)), false); assert.equal(keeps({ ...c, cap: 12 }, small, size(null)), true); assert.equal(keeps({ ...c, cap: undefined }, small), false);
  assert.equal(countFilters(NONE), 0); assert.equal(countFilters(f({ q: 'x', fit: true, off: [1, 2] })), 2);
});
test('by size: largest or smallest first, never counted after those, add-ons last', () => {
  const l = [o({ crn: '1', title: 'B', n: 5 }), o({ crn: '2', title: 'C', n: null }), o({ crn: '3', title: 'A', n: 90 }), o({ crn: '4', title: 'Aid: Fieldwork', n: 99 })], ids = (x) => x.map((y) => y.crn).join('');
  assert.equal(ids(bySize(l, (x) => x.n)), '3124'); assert.equal(ids(bySize(l, (x) => x.n, true)), '1324');
});
test('names for a narrow week are the ones students use, and no word is cut', () => {
  assert.deepEqual(['Criminal Law and Administration', 'Evidence', 'Property and Regulation', 'Business Organizations', 'Criminal Procedure: Investigation', 'Wills, Trusts and Estates', '[The] Burden of Proof: Appreciating'].map(shortTitle), ['Crim Law', 'Evidence', 'Property', 'Biz Orgs', 'Crim Pro', 'Wills, Trusts & Estates', 'Burden of Proof']);
});
test('a link can ask for one filter', () => {
  assert.deepEqual(askedFor('pr'), { req: ['pr'] }); assert.deepEqual(askedFor('writing'), { work: 'noexam' }); assert.equal(askedFor('junk'), null); assert.equal(askedFor(undefined), null);
});
test('titles sort without a leading article', () => assert.deepEqual(byTitle([o({ crn: '1', title: 'The Zoo' }), o({ crn: '2', title: 'A Bar' }), o({ crn: '3', title: 'Cat' })]).map((x) => x.crn), ['2', '3', '1']));
test('add-on listings come after ordinary classes', () => assert.deepEqual(byTitle([o({ crn: '1', title: 'Aid Clinic: Fieldwork' }), o({ crn: '2', title: 'Bail: Directed Research' }), o({ crn: '3', title: 'Zoning' }), o({ crn: '4', title: 'Advanced Aid Clinic', m: [] })]).map((x) => x.crn), ['3', '4', '1', '2']));
test('how to get into a clinic, from its description', () => {
  assert.equal(howIn('Permission of the instructors required.'), 'Needs the instructor’s permission'); assert.equal(howIn('Permission of the instructors is not required.'), 'See YLS:Courses for how to enroll');
  assert.equal(howIn('Permission of the instructor required. Students should submit a brief statement of interest.'), 'Needs the instructor’s permission and an application'); assert.equal(howIn(undefined), 'See YLS:Courses for how to enroll');
});
test('Honors limit in the shared words', () => {
  const w = (x, s) => honorsWords(o({ crn: '1', ...x }), s);
  assert.deepEqual([w({ hl: 1, cap: 9 }), w({}), w({}, { n: 40 }), w({}, { n: 12 }), w({ cap: 12 }), w({ gm: 3 }), w({ t: '202501' }), w({ cap: undefined })], ['40%', '40% if over 15 enroll', '40%', 'Usually none', 'Usually none', 'Credit/fail', 'None then', 'Usually none']);
});
test('unit total in words', () => {
  const r = (lo, hi, count = 2) => unitLine({ lo, hi, count }).join('');
  assert.equal(r(0, 0, 0), 'No classes yet'); assert.equal(r(9, 9), '9 units of at least 12'); assert.equal(r(1, 1, 1), '1 unit of at least 12'); assert.equal(r(12, 14), '12 to 14 units in 2 classes'); assert.equal(r(18, 18), '18 units, over the maximum of 16');
});
test('sections of one course are told apart by professor and time', () => {
  const a = o({ crn: '1', g: 'x', title: 'Evidence' }), b = o({ crn: '2', g: 'x', title: 'Evidence', prof: ['Bo Cole Jr.'], m: [[2, 855, 960]] }), c = o({ crn: '3' }), D = { byTerm: new Map([['202701', [a, b, c]]]) };
  assert.equal(nameOf(a, D), 'Evidence (Lee, Mon 10:00 AM)'); assert.equal(nameOf(b, D), 'Evidence (Cole, Tue 2:15 PM)'); assert.equal(nameOf(c, D), 'T3');
});
test('facts on a row', () => {
  assert.deepEqual(['Exam Required', 'Exam with Paper Option', 'Exam and Paper Required', 'Multiple/Short Response Papers', ''].map((ev) => workOf({ ev })), ['Exam', 'Exam or paper', 'Exam and paper', 'Short papers', '']);
  assert.equal(limitOf(o({ crn: '1' })), 'Honors limit: 40% if over 15 enroll'); assert.equal(limitOf(o({ crn: '1', gm: 3 })), 'Credit/fail'); assert.equal(limitOf(o({ crn: '1', cap: 12 })), 'Honors limit: usually none');
  assert.equal(sizeText(o({ crn: '1', cap: 76 }), {}), '76 seats'); assert.equal(sizeText(o({ crn: '1', cap: undefined }), {}), '');
});
test('classes on one schedule get different colors, and keep them when more are added', () => {
  const l = ['a', 'b', 'c', 'd', 'e', 'f'].map((g) => ({ g })), all = tones(l), some = tones(l.slice(0, 3));
  assert.equal(new Set(all.values()).size, 6); for (const [g, t] of some) assert.equal(all.get(g), t);
});
test('the address holds the filters, and nothing that is not one', () => {
  const x = f({ q: 'tax & trade/50%', fit: true, off: [5], units: [2, 3], work: 'exam' }), to = (y) => '#/next/' + toAddress(y, NONE), ok = (k, v) => ({ off: [1, 2, 3, 4, 5], units: [1, 2, 3, 4], work: ['exam', 'noexam'] })[k]?.includes(v) ?? false;
  assert.equal(toAddress(NONE, NONE), ''); assert.equal(to(f({ off: [5], fit: true })), '#/next/fit=1&off=5'); assert.deepEqual(fromAddress(to(x), NONE, ok), x);
  assert.equal(fromAddress('#/next', NONE, ok), null); assert.equal(fromAddress('#/next/pr', NONE, ok), null); assert.deepEqual(fromAddress('#/next/off=9.5.x&work=drop&__proto__=1&zz=1&en=open', NONE, ok), f({ off: [5] }));
});
