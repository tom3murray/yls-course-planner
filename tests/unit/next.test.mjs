import { readFileSync } from 'node:fs';
import test from 'node:test'; import assert from 'node:assert/strict';
import { NONE, askedFor, keeps, byTitle, bySize, 
countFilters, keepsFree, otherHalf, lineOf, wholeOf, waysIn } from '../../site/js/lib/filters.js';
import { toAddress, fromAddress, afterLink } from '../../site/js/lib/address.js';
import { unitLine } from '../../site/js/lib/schedule.js';import { limitOf } from '../../site/js/lib/honors.js'; import { nameOf, workOf, sizeText, howIn, nextFor } from '../../site/js/components/offer.js';
import { honorsWords, curve } from '../../site/js/lib/honors.js';
import { tones, shortTitle, namesOf, breakWord } from '../../site/js/components/week.js';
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
test('a latest finish: nothing that ends after the hour, and it joins the days', () => {
  const two = { m: [[2, 840, 960], [4, 730, 840]] }, late = { m: [[1, 970, 1080]] };
  assert.deepEqual([[2960], [600], [2960, 5], [2960, 4]].map((l) => keepsFree(two, l)), [true, true, true, false]); assert.deepEqual([[2960], [3080]].map((l) => keepsFree(late, l)), [false, true]); assert.equal(keepsFree({ m: [] }, [1, 2960]), true);
  assert.equal(keeps(o({ crn: '1', ...late }), f({ until: [960] })), false); assert.equal(keeps(o({ crn: '1', ...late }), f({ until: [1080] })), true);
});
test('"Fits my schedule" and "at this time" do not cancel out: what could replace a class fits without it', () => {
  const was = o({ crn: '1' }), other = o({ crn: '2' }), third = o({ crn: '3', m: [[2, 600, 700]] }), c = { picks: [was, third], swap: was };
  assert.equal(keeps(other, f({ at: '1' }), c), true); assert.equal(keeps(other, f({ at: '1', fit: true }), c), true); assert.equal(keeps(o({ crn: '4', m: [[1, 600, 700], [2, 600, 700]] }), f({ at: '1', fit: true }), c), false);
});
test('what a link asked for leaves with its purpose, and what the student chose stays', () => {
  const link = f({ req: ['crim'] }), own = f({ off: [5], q: 'tax' });
  assert.deepEqual(afterLink(link, link, NONE), NONE); assert.deepEqual(afterLink(link, link, own), own);
  assert.deepEqual(afterLink({ ...link, part: 'clinic', size: ['small'] }, link, own), { ...own, part: 'clinic', size: ['small'] }); assert.deepEqual(afterLink(f({ req: ['crim', 'pr'] }), link, NONE).req, ['crim', 'pr']);
});
test('units, work, Honors limit and requirements', () => {
  const v = o({ crn: '1', u: 2, u2: 4 }); assert.equal(keeps(v, f({ units: [3] })), true); assert.equal(keeps(v, f({ units: [4] })), true); assert.equal(keeps(v, f({ units: [1] })), false);
  assert.equal(keeps(o({ crn: '2', u: 0.5 }), f({ units: [1] })), true); assert.equal(keeps(o({ crn: '2', u: 5 }), f({ units: [4] })), true);
  const opt = o({ crn: '3', ev: 'Exam with Paper Option' }), both = o({ crn: '4', ev: 'Exam and Paper Required' }), p = o({ crn: '5', ev: 'Paper Required', cap: 12, req: ['pr'] });
  assert.deepEqual([opt, both, p].map((x) => keeps(x, f({ work: ['exam'] }))), [true, true, false]); assert.deepEqual([opt, both, p].map((x) => keeps(x, f({ work: ['noexam'] }))), [true, true, true]); assert.equal(keeps(p, f({ work: ['exam', 'noexam'] })), true, 'either will do');
  assert.equal(keeps(p, f({ nocap: true })), true); assert.equal(keeps(opt, f({ nocap: true })), false);
  assert.equal(keeps(p, f({ req: ['exp', 'pr'] })), true); assert.equal(keeps(opt, f({ req: ['pr'] })), false);
});
test('filters that are on are counted', () => {
  const small = f({ size: ['small'], q: 'x' }), size = (n) => ({ size: () => n }), c = { t: '202701', crn: '9', title: 'C', m: [], req: [], u: 2, cap: 150 };
  assert.equal(keeps(c, small, size(15)), true); assert.equal(keeps(c, small, size(16)), false); assert.equal(keeps(c, small, size(null)), false); assert.equal(keeps({ ...c, cap: 12 }, small, size(null)), true); assert.equal(keeps({ ...c, cap: undefined }, small), false);
  const two = f({ size: ['small', 'to30'] }); assert.deepEqual([15, 16, 30, 31, null].map((n) => keeps(c, two, size(n))), [true, true, true, false, false], 'two sizes widen');
  assert.equal(countFilters(NONE), 0); assert.equal(countFilters(f({ q: 'x', fit: true, off: [1, 2] })), 2); assert.equal(countFilters(f({ part: 'clinic' })), 0, 'the kind of course is a place, not a filter');
});
test('by size: largest or smallest first, never counted after those, add-ons last', () => {
  const l = [o({ crn: '1', title: 'B', n: 5 }), o({ crn: '2', title: 'C', n: null }), o({ crn: '3', title: 'A', n: 90 }), o({ crn: '4', title: 'Aid: Fieldwork', n: 99 })], ids = (x) => x.map((y) => y.crn).join('');
  assert.equal(ids(bySize(l, (x) => x.n)), '3124'); assert.equal(ids(bySize(l, (x) => x.n, true)), '1324');
});
test('names for a narrow week are the ones students use, and no word is cut', () => {
  assert.deepEqual(['Criminal Law and Administration', 'Evidence', 'Property and Regulation', 'Business Organizations', 'Criminal Procedure: Investigation', 'Wills, Trusts and Estates', '[The] Burden of Proof: Appreciating'].map(shortTitle), ['Crim Law', 'Evidence', 'Property', 'Biz Orgs', 'Crim Pro', 'Wills, Trusts & Estates', 'Burden of Proof']);
});
test('a name too long for its block loses whole words, and a word too wide for a line goes on to the next one with a hyphen: no letter is cut', () => {
  const upTo = (n) => (w) => w.length <= n, soft = (w, n) => breakWord(w, upTo(n)).replace('\u00ad', '|'); assert.deepEqual([soft('Foundations', 9), soft('Workplace', 8), soft('Evidence', 8), soft('Post-Truth', 6)], ['Founda|tions', 'Work|place', 'Evidence', 'Post-Truth']);
  assert.deepEqual(namesOf('Worker and Immigrant Rights Advocacy Clinic: Seminar'), ['Worker and Immigrant Rights Advocacy Clinic: Seminar', 'Worker and Immigrant Rights Advocacy Clinic', 'Worker & Immigrant Rights Advocacy Clinic', 'Worker & Immigrant Rights Advocacy', 'Worker & Immigrant Rights']);
  assert.ok(namesOf('Foundations of American Legal Thought').includes('Legal Thought'));
  for (const o of JSON.parse(readFileSync(new URL('../fixtures/core.json', import.meta.url))).offerings) for (const t of namesOf(o.title)) { assert.ok(t && !/(^| )(of|the|and|&|to|for|in)$/i.test(t), `${o.title}: ${t}`); assert.ok(t === namesOf(o.title)[0] || t.split(' ').every((w) => /\.$|^(Int'l|Gov't|Con|Crim|Civ|Fed|Biz|Orgs|Corps|Admin|Pro|IP|Tax|Intro|&|Stat|Interp|Law|Food|Drug|Rome|Thirteen|Ways|General|Counsel)$/.test(w) || o.title.toLowerCase().includes(w.toLowerCase().replace(/,$/, ''))), `${o.title}: ${t}`); }
});
test('what to do next for a class that is not open to all, by the time of year', () => {
  const at = (id) => ({ id, add: ['2027-01-14', '2027-01-26'] }), say = (en, id, how) => nextFor(o({ crn: '1', en }), at(id), how);
  assert.equal(say('open', 'bidding'), ''); assert.equal(say('limited', 'done'), ''); assert.equal(say('limited', 'bidding'), 'Seats are limited, so rank it high when you bid.');
  assert.equal(say('limited', 'results'), 'Bidding is over. Add it on Yale Hub from January 14 if a seat is free.');
  assert.equal(say('limited', 'unknown'), 'Seats are limited.'); assert.equal(say('clinic', 'unknown', 'Application'), 'Its description says how to apply.');
  assert.equal(say('permission', 'results'), 'Bidding is over. Ask the professor if a place is still free.'); assert.equal(say('permission', 'before'), 'Ask the professor for permission and rank it when you bid.');
  assert.equal(say('clinic', 'bidding', 'Permission and application'), 'Ask the professor for permission, with an application, and rank it when you bid.'); assert.equal(say('clinic', 'adddrop', 'Application'), 'Bidding is over. Ask the clinic if a place is still free.'); assert.equal(say('clinic', 'bidding', 'Ask the clinic'), 'Its description says how to apply.');
});
test('a link can ask for one filter', () => {
  assert.deepEqual(askedFor('pr'), { req: ['pr'] }); assert.deepEqual(askedFor('writing'), { work: ['noexam'] }); assert.equal(askedFor('junk'), null); assert.equal(askedFor(undefined), null);
});
test('titles sort without a leading article', () => assert.deepEqual(byTitle([o({ crn: '1', title: 'The Zoo' }), o({ crn: '2', title: 'A Bar' }), o({ crn: '3', title: 'Cat' })]).map((x) => x.crn), ['2', '3', '1']));
test('add-on listings come after ordinary classes', () => assert.deepEqual(byTitle([o({ crn: '1', title: 'Aid Clinic: Fieldwork' }), o({ crn: '2', title: 'Bail: Directed Research' }), o({ crn: '3', title: 'Zoning' }), o({ crn: '4', title: 'Advanced Aid Clinic', m: [] })]).map((x) => x.crn), ['3', '4', '1', '2']));
test('how to get into a clinic, from its description', () => {
  assert.equal(howIn('Permission of the instructors required.'), 'Needs the professor’s permission'); assert.equal(howIn('Permission of the instructors is not required.'), 'Ask the clinic how to enroll');
  assert.equal(howIn('Permission of the instructor required. Students should submit a brief statement of interest.'), 'Needs the professor’s permission and an application'); assert.equal(howIn(undefined), 'Ask the clinic how to enroll');
});
test('Honors limit in the shared words', () => {
  const w = (x, s) => honorsWords(o({ crn: '1', ...x }), s);
  assert.deepEqual([w({ hl: 1, cap: 9 }), w({}), w({}, { n: 40 }), w({}, { n: 12 }), w({ cap: 12 }), w({ gm: 3 }), w({ t: '202501' }), w({ cap: undefined })], ['40%', '40% if over 15 enroll', '40%', 'Usually none', 'Usually none', 'Credit/fail', 'None then', 'Usually none']);
});
test('unit total in words', () => {
  const r = (lo, hi, count = 2) => unitLine({ lo, hi, count }).join('');
  assert.equal(r(0, 0, 0), 'No classes yet'); assert.equal(r(9, 9), '9 units of at least 12'); assert.equal(r(1, 1, 1), '1 unit of at least 12'); assert.equal(r(12, 14), '12 to 14 units in 2 classes'); assert.equal(r(18, 18), '18 units, over the maximum of 16'); assert.equal(unitLine({ lo: 15, hi: 18, count: 5, open: 2 }).join(''), '15 to 18 units, maximum 16. Choose units for 2 classes');
});
test('sections of one course are told apart by professor and time', () => {
  const a = o({ crn: '1', g: 'x', title: 'Evidence' }), b = o({ crn: '2', g: 'x', title: 'Evidence', prof: ['Bo Cole Jr.'], m: [[2, 855, 960]] }), c = o({ crn: '3' }), D = { byTerm: new Map([['202701', [a, b, c]]]) };
  assert.equal(nameOf(a, D), 'Evidence (Lee, Mon 10:00 AM)'); assert.equal(nameOf(b, D), 'Evidence (Cole, Tue 2:15 PM)'); assert.equal(nameOf(c, D), 'T3');
});
test('facts on a row', () => {
  assert.deepEqual(['Exam Required', 'Exam with Paper Option', 'Exam and Paper Required', 'Multiple/Short Response Papers', ''].map((ev) => workOf({ ev })), ['Exam', 'Exam or paper', 'Exam and paper', 'Short papers', '']);
  assert.equal(limitOf(o({ crn: '1' })), 'At most 40% get Honors if over 15 enroll'); assert.equal(limitOf(o({ crn: '1', gm: 3 })), 'Credit/fail'); assert.equal(limitOf(o({ crn: '1', cap: 12 })), 'Usually no limit on Honors');
  assert.equal(sizeText(o({ crn: '1', cap: 76 }), {}), '76 seats'); assert.equal(sizeText(o({ crn: '1', cap: undefined }), {}), '');
});
test('classes on one schedule get different colors, and keep them when more are added', () => {
  const l = ['a', 'b', 'c', 'd', 'e', 'f'].map((g) => ({ g })), all = tones(l), some = tones(l.slice(0, 3));
  assert.equal(new Set(all.values()).size, 6); for (const [g, t] of some) assert.equal(all.get(g), t);
});
test('the address holds the filters, and nothing that is not one', () => {
  const x = f({ q: 'tax & trade/50%', fit: true, off: [5], units: [2, 3], work: ['exam'] }), to = (y) => '#/next/' + toAddress(y, NONE), ok = (k, v) => ({ off: [1, 2, 3, 4, 5], units: [1, 2, 3, 4], work: ['exam', 'noexam'], size: ['small', 'mid'] })[k]?.includes(v) ?? false;
  assert.equal(toAddress(NONE, NONE), ''); assert.equal(to(f({ off: [5], fit: true })), '#/next/fit=1&off=5'); assert.deepEqual(fromAddress(to(x), NONE, ok), x);
  assert.equal(fromAddress('#/next', NONE, ok), null); assert.equal(fromAddress('#/next/pr', NONE, ok), null); assert.deepEqual(fromAddress('#/next/off=9.5.x&work=drop&__proto__=1&zz=1&en=open', NONE, ok), f({ off: [5] }));
  assert.deepEqual(fromAddress('#/next/units=2.3&small=1', NONE, ok), f({ units: [2, 3], size: ['small'] }), 'as older links say it'); assert.deepEqual(fromAddress('#/courses/when=fall.reg&size=mid', { when: [], reg: false, size: [] }, (_, v) => ['fall', 'to30', 'to60'].includes(v)), { when: ['fall'], reg: true, size: ['to30', 'to60'] }, 'an old size opens the sizes that hold it'); assert.deepEqual([keeps({ m: [], req: [] }, f({ plan: true }), { planned: () => true }), keeps({ m: [], req: [] }, f({ plan: true }))], [true, false]);
});

test('another class at this time meets when the class does and fits the rest', () => {
  const c = (id, m) => ({ id, crn: id, t: '202701', title: id, m, u: 3, req: [], ev: '', cap: 50, en: 'open' });
  const ev = c('1', [[2, 610, 720]]), other = c('2', [[4, 610, 720]]), same = c('3', [[2, 650, 700]]), both = c('4', [[2, 650, 700], [4, 650, 700]]), away = c('5', [[1, 610, 720]]);
  const f = { ...NONE, ...askedFor('at-1') }, o = { picks: [ev, other], swap: ev };
  assert.deepEqual([ev, other, same, both, away].filter((x) => keeps(x, f, o)).map((x) => x.id), ['3']);
});

test('enrollment and the Honors cap in one line, with no more than the record supports', () => {
  const past = (n, x = {}) => ({ n, term: '202601', prof: ['Ann Lee'], sameProf: true, was: '', newer: null, ...x }), c = (x, last) => curve(o({ crn: '1', ...x }), { last });
  assert.deepEqual(c({ hl: 1 }, past(34)), { short: 'At most 40% get Honors', text: '34 enrolled last time (Spring 2026). At most 40% get Honors.' });
  assert.deepEqual(c({}, past(34)), { short: 'Probably at most 40% get Honors', text: '34 enrolled last time (Spring 2026). At most 40% get Honors if more than 15 enroll again.' });
  assert.deepEqual(c({ cap: 12 }, past(7)), { short: 'Usually no limit on Honors', text: '7 enrolled last time (Spring 2026). Usually no limit on Honors, confirm on YLS:Courses.' });
  assert.equal(c({}, past(13)).short, 'At most 40% get Honors if over 15 enroll', 'many seats, so one small year promises nothing'); assert.equal(c({}, past(40, { was: 'a larger class' })).short, 'At most 40% get Honors if over 15 enroll');
  assert.equal(curve(o({ crn: '1', cap: 12 }), { none: 'No past enrollment' }).text, 'No past enrollment. Usually no limit on Honors, confirm on YLS:Courses.'); assert.equal(c({ cap: 12 }).text, 'Usually no limit on Honors, confirm on YLS:Courses.'); assert.match(c({}, past(20, { sameProf: false })).text, /^20 enrolled last time \(Spring 2026, with Lee\)\./);
  assert.match(c({}, past(73, { newer: past(58) })).text, /^73 enrolled when Lee last taught it \(Spring 2026\)\./); assert.equal(c({ gm: 3 }, past(25)).short, 'Credit/fail'); assert.equal(c({ hl: 3 }, past(25)).short, 'No limit on Honors');
});

test('a clinic with its fieldwork is one line, with both halves added up', () => {
  const s = { id: 't-1', t: 't', crn: '1', title: 'Housing Clinic: Seminar', u: 2, m: [[2, 610, 720]], req: ['exp'], pair: ['2'] }, f = { id: 't-2', t: 't', crn: '2', title: 'Housing Clinic: Fieldwork', u: 2, m: [[5, 600, 660]], req: ['exp', 'nodrop'], pair: ['1'] };
  const adv = { id: 't-3', t: 't', crn: '3', title: 'Advanced Housing Clinic: Seminar', u: 1, m: [], req: [], pair: ['4'] }, alone = { id: 't-4', t: 't', crn: '4', title: 'Advanced Housing Clinic: Fieldwork', u: 1, u2: 4, m: [], req: [] };
  const D = { offering: new Map([s, f, adv, alone].map((x) => [x.id, x])) }, w = wholeOf(s, D);
  assert.equal(lineOf(f, D), s); assert.equal(lineOf(s, D), s); assert.equal(w.title, 'Housing Clinic'); assert.equal(w.u, 4); assert.equal(w.u2, undefined); assert.deepEqual(w.m, [[2, 610, 720], [5, 600, 660]]); assert.deepEqual(w.req, ['exp', 'nodrop']); assert.equal(w.half, f);
  assert.equal(otherHalf(adv, D), null); assert.equal(lineOf(alone, D), alone, 'a fieldwork that may be taken alone keeps its line'); assert.equal(wholeOf(alone, D), alone);
});
test('how to enroll: a clinic is judged by the words its row shows', () => {
  const c = { id: 'c', en: 'clinic', title: 'X Clinic', u: 4, m: [], req: [] }, f = (...en) => ({ ...NONE, en }), by = (how) => ({ ways: (o) => waysIn(o, how) });
  assert.equal(keeps(c, f('permission'), by('Permission and application')), true); assert.equal(keeps(c, f('application'), by('Permission and application')), true); assert.equal(keeps(c, f('permission'), by('Application')), false);
  assert.equal(waysIn(c, 'Ask the clinic'), null); assert.equal(keeps(c, f('open', 'limited', 'permission', 'application'), by('Ask the clinic')), false); assert.deepEqual(waysIn({ en: 'limited' }), ['limited']);
});
