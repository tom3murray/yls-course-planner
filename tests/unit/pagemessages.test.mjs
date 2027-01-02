// The short form of tests/future/messages-pages.mjs, without a browser: every text of the code is in the list, the rules find what they are for, and the sentences about enrollment are right on every day of a year.
// Below it: the sentences that were made simpler because the years would have made them wrong.
import './known.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { faults, stageOf, nearDays, kindsIn, kindsOfSite, compare, explain, readList, label } from '../future/lib/messages.mjs';
import { indexCore } from '../../site/js/lib/data.js';
import { RANGE, unitLine } from '../../site/js/lib/schedule.js';
import { sizesNote, useSizes } from '../../site/js/lib/sizes.js';
import { whoIn } from '../../site/js/lib/usual.js';
import { describe } from '../../site/js/lib/changewords.js';
import { classesOf } from '../../site/js/views/shared.js';
import { stageLine, wayIn, wayShort, datesFor } from '../../site/js/lib/bids.js';
import { days, date } from '../../site/js/lib/format.js';
import { TERM_DATES } from '../../site/js/lib/dates.js';
const read = (f) => JSON.parse(readFileSync(new URL('../fixtures/' + f, import.meta.url), 'utf8')), D = indexCore(read('core.json')), next = D.next, desc = read(`desc-${next}.json`);
const onDay = (day, fn) => { const Real = Date, by = Real.parse(day + 'T17:00:00Z') - Real.now(); globalThis.Date = class extends Real { constructor(...a) { if (a.length) super(...a); else super(Real.now() + by); } static now() { return Real.now() + by; } }; try { return fn(); } finally { globalThis.Date = Real; } };

test('every text that a student can read is in tests/future/messages-pages.json, with its page', () => {
  const kinds = kindsOfSite(), { fresh, gone } = compare(kinds, readList());
  assert.ok(kinds.size > 800, 'the texts of the code are found'); assert.deepEqual(fresh.map(([t, x]) => explain(t, x)), []); assert.deepEqual(gone, [], 'the list names texts that the code no longer has. Run: node tests/future/messages-pages.mjs --list');
});
test('a new text makes the list fail with a plain explanation', () => {
  const kinds = kindsIn([{ file: 'views/next.js', src: "const x = /it's/; // Not this text here\nconst y = h('p', `Seats open again in ${n} days.`);" }]); assert.deepEqual([...kinds], [['Seats open again in {} days.', { file: 'views/next.js', line: 2 }]]);
  const { fresh } = compare(kinds, {}); assert.match(explain(...fresh[0]), /A new text in site\/js\/views\/next\.js:2: "Seats open again in \{\} days\."\. No page of any simulated year showed it.*write it into tests\/future\/messages-pages\.json/);
});
test('the rules for the pages find each fault, and leave a right sentence alone', () => {
  const x = { today: '2031-03-01', next: '203101', stage: { bid: 'over', add: 'over' }, over: ['203003'], near: nearDays(['2031-05-05', '2029-12-09'], '2031-03-01') }, f = (text, more = {}) => faults({ text, ...x, ...more });
  for (const [text, what] of [['Taught by undefined', /a hole/], ['NaN units', /a hole/], ['null enrolled', /a hole/], ['[object Object]', /a hole/], ['Torts ()', /empty brackets/], ['It is over..', /doubled/], ['It ended May 5, 2028, 2028.', /a year said twice/], ['Ask by .', /breaks off/], ['You can add classes with free seats.', /add\/drop for Spring 2031 is over/], ['Put it on your list.', /bidding for Spring 2031 is over/],
    ['Nothing listed for Fall 2030 yet', /Fall 2030 is over/], ['Exam on December 9', /without its year/], ['Bidding is open. Bidding is over.', /against each other/]]) assert.match(f(text).join('\n'), what, text);
  assert.match(f('', { rows: ['Torts Every fall Not offered in Fall 2030'] }).join(), /of one row/); assert.match(f('You are on the waitlist. You can add this class now.', { window: true, stage: null }).join(), /against each other/); assert.match(f('Bidding is over', { stage: { bid: 'open', add: 'before' } }).join(), /is not over/);
  assert.deepEqual(f('Exam on May 5. Exam on December 9, 2029. Nothing listed for Fall 2031 yet. Add/drop ended. “Ask,” they said. U.S. Courts (2)'), []);
});
test('on every day of a year, what is said about enrollment fits the calendar', () => {
  const d = datesFor(next), stage = (t) => stageOf({ bidding: d.bid, adddrop: d.add, exams: TERM_DATES[next].exams }, t), some = [...new Map(D.offerings.filter((o) => o.t === next).map((o) => [o.en, o])).values()], bad = [];
  for (let at = Date.parse('2026-10-01'); at < Date.parse('2027-07-20'); at += 2 * 864e5) { const today = new Date(at).toISOString().slice(0, 10); onDay(today, () => { for (const text of [stageLine(next), ...some.flatMap((o) => ['', 'wait'].map((status) => wayIn(o, { D, html: desc[o.crn] ?? '', status }))), ...some.map((o) => wayShort(o, { D, html: desc[o.crn] ?? '' }, 3))]) for (const x of faults({ text: String(text ?? ''), today, next, stage: stage(today) })) bad.push(`${today}: ${x}`); }); }
  assert.deepEqual(bad.slice(0, 5), [], `${label(next)}: ${bad.length} wrong`);
});
test('a day more than ten months away is never said without its year', () => {
  const FAR = { month: 'long', day: 'numeric' };
  onDay('2032-03-01', () => { assert.equal(date('2032-05-05', FAR), 'May 5'); assert.equal(date('2028-05-05', FAR), 'May 5, 2028'); assert.equal(days('2028-05-03', '2028-05-17'), 'May 3 to 17, 2028'); assert.equal(days('2028-04-29', '2028-05-15'), 'April 29 to May 15, 2028'); assert.equal(days('2032-04-29', '2032-05-15'), 'April 29 to May 15'); });
});
test('what the site no longer says: a number, a habit or a place that nothing in the data keeps true', () => {
  const all = [...kindsOfSite().keys()].join('\n'); for (const x of ['150 seats', 'The next chance', 'can begin clinics', 'Yale Hub', 'Covers much the same', 'only after sign-in', 'To plan around', 'Their course lists are not out', 'about four classes', 'Not offered before', 'is a new class']) assert.ok(!all.includes(x), x);
});
test('the units a term may hold come from the degree rules', () => {
  const was = { ...RANGE }; try { Object.assign(RANGE, { min: 10, max: 18 }); const t = { lo: 9, hi: 9, count: 3, open: 0, own: 0, wait: 0 }; assert.match(unitLine(t).join(''), /of at least 10/); assert.match(unitLine({ ...t, lo: 19, hi: 19 }).join(''), /over the maximum of 18/); } finally { Object.assign(RANGE, was); }
});
test('once every term on screen is later than the last class sizes, no term is named that nobody sees', () => {
  const size = Object.keys(read('enrollment.json').terms).sort().at(-1); useSizes(read('enrollment.json').terms); const end = { ...D, next: '203701', terms: [{ code: '203103' }, { code: '203601' }, { code: '203603' }, { code: '203701' }] }; assert.equal(sizesNote(end), 'This site has no recent class sizes.', size);
  assert.equal(sizesNote({ ...end, terms: [{ code: '202501' }, ...end.terms] }), `Class sizes here stop at ${label(size)}.`);
});
test('a link for a term that is no longer in the list still finds its classes, and never another course', () => {
  const t = D.terms[0].code, o = D.offerings.find((x) => x.t === t), less = { ...D, term: new Map([...D.term].filter(([k]) => k !== t)) }, c = classesOf({ term: t, crns: [o.crn], ids: { [o.crn]: o.g } }, less); assert.deepEqual([c.list.map((x) => x.title), c.names], [[o.title], []], 'its classes are read from past.json'); const other = classesOf({ term: t, crns: [o.crn], ids: { [o.crn]: D.offerings.find((x) => x.g !== o.g).g } }, less); assert.deepEqual([other.list.length, other.names.length], [0, 1], 'the number of another course is not the class that was sent');
});
test('two people with one surname are told apart', () => {
  const core = read('core.json'), names = [...new Set(core.offerings.flatMap((x) => x.prof))], last = (n) => n.split(' ').at(-1), a = names.find((n) => names.some((m) => m !== n && last(m) === last(n))), b = names.find((m) => m !== a && last(m) === last(a)), t = core.next, mine = core.groups.find((g) => { const l = core.offerings.filter((o) => o.g === g.id && o.t === t); return l.length === 2 && l.every((o) => o.prof.length === 1); });
  core.offerings.filter((o) => o.g === mine.id && o.t === t).forEach((o, i) => { o.prof = [[a, b][i]]; }); const two = indexCore(core), who = whoIn(two.group.get(mine.id), 'spring', two).people.map((p) => p.brief); assert.ok(who.includes(a) && who.includes(b), who.join(', '));
});
test('a change says what happened, and no more', () => {
  assert.equal(describe({ kind: 'added' }), 'was added to the list.'); assert.equal(describe({ kind: 'changed', field: 'room' }), 'has a new room.'); assert.equal(describe({ kind: 'changed', field: 'desc' }), 'has a new description.');
});
