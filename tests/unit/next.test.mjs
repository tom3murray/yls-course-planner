import test from 'node:test'; import assert from 'node:assert/strict';
import { NONE, cleanFilters, keeps, sortOffers, activeFilters, unitRule, phaseText } from '../../site/js/views/next.js';
import { nameOf, workOf } from '../../site/js/components/offer.js';
import { phaseFor } from '../../site/js/lib/bids.js';
const o = (x) => ({ id: x.crn, t: '202701', sec: '01', g: x.crn, title: 'T' + x.crn, prof: ['Ann Lee'], u: 3, en: 'open', ev: 'Exam Required', gm: 1, hl: 2, cap: 100, req: [], m: [[1, 600, 700]], ...x });
const f = (x) => ({ ...NONE, ...x });
test('defaults hide first-term and "no" courses unless picked', () => {
  const a = o({ crn: '1', req: ['first'] }), b = o({ crn: '2' });
  assert.equal(keeps(a, NONE), false); assert.equal(keeps(a, f({ first: true })), true); assert.equal(keeps(a, NONE, { picks: [a] }), true);
  assert.equal(keeps(b, NONE, { interest: { 2: 'no' } }), false); assert.equal(keeps(b, f({ no: true }), { interest: { 2: 'no' } }), true);
});
test('days, time window and fit', () => {
  const a = o({ crn: '1', m: [[1, 600, 700], [3, 600, 700]] }), none = o({ crn: '2', m: [] }), b = o({ crn: '3', m: [[1, 650, 750]] });
  assert.equal(keeps(a, f({ days: [1] })), false); assert.equal(keeps(a, f({ days: [1, 3] })), true); assert.equal(keeps(none, f({ days: [1] })), false);
  assert.equal(keeps(a, f({ from: 660 })), false); assert.equal(keeps(a, f({ from: 600, to: 700 })), true); assert.equal(keeps(a, f({ to: 690 })), false);
  assert.equal(keeps(b, f({ fit: true }), { picks: [a] }), false); assert.equal(keeps(a, f({ fit: true }), { picks: [a] }), true); assert.equal(keeps(none, f({ fit: true }), { picks: [a] }), true);
});
test('units, work and Honors cap', () => {
  const v = o({ crn: '1', u: 2, u2: 4 }); assert.equal(keeps(v, f({ units: [3] })), true); assert.equal(keeps(v, f({ units: [5] })), false); assert.equal(keeps(o({ crn: '2', u: 0.5 }), f({ units: [1] })), true);
  const opt = o({ crn: '3', ev: 'Exam with Paper Option' }), both = o({ crn: '4', ev: 'Exam and Paper Required' }), p = o({ crn: '5', ev: 'Paper Required', cap: 12 });
  assert.deepEqual([opt, both, p].map((x) => keeps(x, f({ work: 'exam' }))), [true, true, false]); assert.deepEqual([opt, both, p].map((x) => keeps(x, f({ work: 'noexam' }))), [true, false, true]);
  assert.equal(keeps(p, f({ nocap: true })), true); assert.equal(keeps(opt, f({ nocap: true })), false);
});
test('sorting', () => {
  const l = [o({ crn: '1', title: 'B', u: 2, prof: ['Zed Abel'] }), o({ crn: '2', title: 'A', m: [], prof: ['Al Young'] }), o({ crn: '3', title: 'C', u: 2, m: [[1, 500, 600]], prof: ['Bo Cole Jr.'] })], s = (k, i) => sortOffers(l, k, i).map((x) => x.title).join('');
  assert.equal(s('title'), 'ABC'); assert.equal(s('time'), 'CBA'); assert.equal(s('units'), 'ABC'); assert.equal(s('prof'), 'BCA'); assert.equal(s('interest', { 3: 'must' }), 'CAB');
});
test('chips remove exactly their filter; bad saved prefs are ignored', () => {
  const x = f({ en: ['open', 'clinic'], days: [3, 1] }), a = activeFilters(x); assert.deepEqual(a.map((y) => y.label), ['Only Mon, Wed', 'Open', 'Clinic / practicum']); assert.deepEqual(a[1].off, { en: ['clinic'] });
  assert.deepEqual(cleanFilters({ days: 'x', q: 5, fit: true, junk: 1 }), f({ fit: true }));
});
test('12 to 16 unit rule', () => {
  const r = (lo, hi) => unitRule({ lo, hi, count: 1 }); assert.match(r(10, 11).text, /at least 1 unit /); assert.equal(r(17, 18).ok, false); assert.equal(r(13, 15).ok, true); assert.match(r(11, 13).text, /higher/); assert.match(r(15, 17).text, /lower/);
});
test('small classes leave out directed research and fieldwork unless asked', () => {
  const s = o({ crn: '1', cap: 15 }), big = o({ crn: '2', cap: 16 }), dr = o({ crn: '3', cap: 12, title: 'Torts: Directed Research' }), fw = o({ crn: '4', cap: 8, title: 'Housing Clinic: Fieldwork' }), none = o({ crn: '5', cap: undefined });
  assert.deepEqual([s, big, dr, fw, none].map((x) => keeps(x, f({ small: true }))), [true, false, false, false, false]);
  assert.deepEqual([dr, fw].map((x) => keeps(x, f({ small: true, field: true }))), [true, true]);
});
test('no Friday, meets a requirement, and linked needs', () => {
  const fri = o({ crn: '1', m: [[5, 600, 700]] }), pr = o({ crn: '2', req: ['pr'], ev: 'Paper Required' }), short = o({ crn: '3', ev: 'Multiple/Short Response Papers', gm: 3 });
  assert.equal(keeps(fri, f({ nofri: true })), false); assert.equal(keeps(pr, f({ nofri: true })), true);
  assert.deepEqual([fri, pr].map((x) => keeps(x, f({ req: true }))), [false, true]);
  assert.deepEqual([fri, pr, short].map((x) => keeps(x, f({ need: 'writing' }))), [false, true, false]); assert.equal(keeps(short, f({ need: 'graded' })), false);
  assert.deepEqual(activeFilters(f({ need: 'pr' })), [{ k: 'need', label: 'Meets: Professional responsibility', off: { need: '' } }]); assert.equal(keeps(fri, f({ need: 'junk' })), true);
});
test('sections of one course are told apart by professor and time', () => {
  const a = o({ crn: '1', g: 'x', title: 'Evidence' }), b = o({ crn: '2', g: 'x', title: 'Evidence', prof: ['Bo Cole Jr.'], m: [[2, 855, 960]] }), c = o({ crn: '3' }), D = { byTerm: new Map([['202701', [a, b, c]]]) };
  assert.equal(nameOf(a, D), 'Evidence (Lee, Mon 10:00 AM)'); assert.equal(nameOf(b, D), 'Evidence (Cole, Tue 2:15 PM)'); assert.equal(nameOf(c, D), 'T3');
  assert.deepEqual(['Exam Required', 'Exam with Paper Option', 'Exam and Paper Required', 'Multiple/Short Response Papers', ''].map((ev) => workOf({ ev })), ['Exam', 'Exam or paper', 'Exam and paper', 'Short papers', '']);
});
test('the phase line says where bidding stands', () => {
  const at = (d) => phaseText(phaseFor('202701', d));
  assert.equal(at('2026-10-25'), 'Bidding is open until October 29.'); assert.equal(at('2026-12-31'), 'Bidding is over. Waitlists and add/drop are what is left.'); assert.match(at('2027-01-20'), /^Add\/drop is open until (about )?January 26\.$/);
});
