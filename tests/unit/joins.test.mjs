import test from 'node:test'; import assert from 'node:assert/strict'; import { readFile, readdir } from 'node:fs/promises';
import { joinTerms } from '../../scripts/joins.mjs';
import { ALIASES, DIVIDED, SPLITS, groupId, follow, ownId, setAutoAliases, addAlias, autoAliasesOf } from '../../scripts/titles.mjs';

const text = (seed, n = 80) => Array.from({ length: n }, (_, i) => `${seed}${(i * 7919) % 997}`).join(' '); // words no other text has
let crn = 20000; const c = (title, num, seed, o = {}) => ({ crn: String(++crn), title, num, sec: '01', instructors: 'Ann Lee', desc: typeof seed === 'string' ? text(seed) : seed.text, status: 2, ...o });
const term = (t, ...courses) => ({ term: t, courses }), filler = () => c('Torts', '20009', 'torts', { instructors: 'Bo Ray' });
const run = (raws, map = {}) => { const r = joinTerms(raws, map, (x) => x.status === 2); setAutoAliases({}); return { ...r, map }; };

test('same number and text, new name: one course, and a second run changes nothing', () => {
  const raws = [term('202801', c('Art Law', '21001', 'art'), filler()), term('202901', c('Law of Museums', '21001', 'art'), filler())], r = run(raws);
  assert.deepEqual(r.joined, [['art-law', 'law-of-museums']]); assert.deepEqual(r.map, { 'art-law': 'law-of-museums' });
  assert.deepEqual(run(raws, r.map).joined, []);
  raws[1].courses[0].desc = text('rewritten'); raws[0].courses[0].num = '1'; assert.deepEqual(run(raws, r.map).map, { 'art-law': 'law-of-museums' }, 'later edits do not undo it');
});
test('the number alone, the professor alone, or the text of every clinic is not enough', () => {
  const two = (a, b) => run([term('202801', a, filler()), term('202901', b, filler())]).joined;
  assert.deepEqual(two(c('Art Law', '21001', 'art'), c('Space Law', '21001', 'space')), []);
  assert.deepEqual(two(c('Art Law', '21001', { text: '' }), c('Space Law', '21001', { text: '' })), []);
  assert.deepEqual(two(c('Art Law', '21001', 'art'), c('Law of Museums', '21009', 'art', { instructors: 'Cy Poe' })), []);
  const all = { text: text('application') }, clinics = (...names) => names.map((n, i) => c(n, String(21100 + i), all));
  assert.deepEqual(run([term('202801', ...clinics('Housing Clinic', 'Tax Clinic', 'Veterans Clinic', 'Animal Clinic', 'Labor Clinic')), term('202901', ...clinics('Ocean Clinic', 'Tax Clinic', 'Veterans Clinic', 'Animal Clinic', 'Labor Clinic'))]).joined, []);
});
test('without the number: the same professor and nearly the same text', () => {
  assert.deepEqual(run([term('202801', c('Art Law', '21001', 'art'), filler()), term('202901', c('The Law of Art', '21009', 'art2', { desc: text('art') }), filler())]).joined, [['art-law', 'law-of-art']]);
  assert.deepEqual(run([term('202801', c('Art Law', '21001', 'art'), filler()), term('202901', c('Space Commerce', '21009', 'art'), filler())]).joined, [], 'a new topic that still has the old description');
});
test('a name that comes back as another course is a course of its own, in every later run too', () => {
  const a = term('202801', c('Art Law', '21001', 'art'), filler()), b = term('202901', c('Law of Museums', '21001', 'art'), filler()), back = term('203001', c('Art Law', '21088', 'other', { instructors: 'New Person' }), filler()), r = run([a, b]);
  const x = run([a, b, back], r.map); assert.deepEqual([x.map, x.joined], [{}, []]); assert.equal(x.parted.length, 1); assert.deepEqual(run([a, b, back], x.map), { joined: [], parted: [], map: {} });
  // A title that was wrong for a day left "Space Law" pointing here. When a real Space Law is listed, it is not this course.
  const wrong = { 'space-law': 'art-law' }; assert.deepEqual(run([a, term('202901', c('Space Law', '21077', 'space', { instructors: 'New Person' }), filler())], wrong).map, {});
});
test('a rename in a term with few classes is found once a full term is posted, and only if the old name is gone for good', () => {
  const many = (n) => Array.from({ length: n }, (_, i) => c(`Course ${String.fromCharCode(65 + i)}x`, String(30000 + i), 'course' + i)), a = term('203503', c('Law', '21001', 'art'), ...many(9)), b = term('203601', c('Laws', '21001', 'art'), ...many(3));
  assert.deepEqual(run([a, b]).joined, [], 'the old name may still be posted'); const next = term('203603', ...many(9)), r = run([a, b, next]); assert.deepEqual(r.joined, [['law', 'laws']], 'also when the full term has neither'); assert.deepEqual(run([a, b, next], r.map).joined, []);
  assert.deepEqual(run([a, b, term('203603', c('Laws', '21001', 'art'), ...many(9))]).joined, [['law', 'laws']]);
  assert.deepEqual(run([a, b, term('203603', c('Law', '21001', 'art'), ...many(9))]).joined, [], 'the old name is listed again'); assert.deepEqual(run([a, b, term('203603', c('Law', '21001', 'art'), c('Laws', '21005', 'art'), ...many(9))]).map, {}, 'both are listed');
  assert.deepEqual(run([a, term('203601', c('Space Law', '21001', 'space'), ...many(3)), next]).joined, [], 'another course with the same number'); assert.deepEqual(run([term('203501', ...many(10)), term('203503', c('Law', '21001', 'art'), ...many(9)), b, term('203603', ...many(2))]).joined, [], 'a second short term settles nothing');
});
test('the same words in another order, even with no text', () => {
  const e = { text: '' }; assert.equal(run([term('202801', c('RdgGrp: Poetry and the Lyre', '21001', e)), term('202901', c('RdgGrp: The Lyre and Poetry', '21001', e))]).joined.length, 1);
});
test('a course divided in two, two merged into one, a track, and a seminar beside its fieldwork stay apart', () => {
  const none = (a, b) => assert.deepEqual(run([term('202801', ...a, filler()), term('202901', ...b, filler())]).map, {});
  none([c('Art Law', '21001', 'art')], [c('Art Law: Painting', '21001', 'art'), c('Art Law: Sculpture', '21001', 'art')]);
  none([c('Painting Law', '21001', 'art'), c('Sculpture Law', '21001', 'art')], [c('Art Law', '21001', 'art')]);
  none([c('Art Clinic: Fieldwork', '21001', 'art')], [c('Art Clinic: Fieldwork: Museums', '21001', 'art')]);
  none([c('Art Clinic: Fieldwork', '21001', 'art')], [c('Museum Clinic: Seminar', '21001', 'art')]);
  none([c('Art Law', '21001', 'art')], [c('Art Law: Directed Research', '21001', 'art')]);
  none([c('Art Law', '21001', 'art')], [c('Art Law', '21001', 'art'), c('Law of Museums', '21001', 'art')]); // both are offered
});
test('a canceled class does not count as listed', () => {
  assert.equal(run([term('202801', c('Art Law', '21001', 'art')), term('202901', c('Art Law', '21001', 'art', { status: 1 }), c('Law of Museums', '21001', 'art'))]).joined.length, 1);
});
test('a name that comes back after one term with its own number and professor does not take the history apart', () => {
  const short = (t, o) => term(t, c('Public Law Workshop', '20378', 'public', o), filler()), long = term('203003', c('Public Law Workshop: Algorithmic Governance, Antarctic Claims and Other Matters of Concern', '20378', 'public'), filler());
  const first = run([short('202903'), long]); assert.equal(first.joined.length, 1);
  const empty = run([short('202903'), long, short('203103', { desc: '' })], first.map); assert.deepEqual(empty.parted, []); assert.deepEqual(empty.map, first.map);
  const other = { num: '21378', desc: text('public', 30) }, seasons = [short('202903', other), short('203001'), term('203101', { ...long.courses[0] }, filler())], two = run(seasons); assert.equal(two.joined.length, 1);
  assert.deepEqual(run([...seasons, short('203103', other)], two.map).parted, [], 'the class of its other season, with a number and a text of its own');
  assert.equal(run([short('202903'), long, short('203103', { desc: '', instructors: 'New Person' })], first.map).parted.length, 1, 'other professors: another course');
});
test('chains, a name that comes back, and terms read late', () => {
  const a = term('202801', c('Art Law', '21001', 'art')), b = term('202901', c('Law of Museums', '21001', 'art')), d = term('203001', c('Museums and Galleries', '21001', 'art')), back = term('203101', c('Art Law', '21001', 'art'));
  const r = run([a, b, d, back]); assert.equal(r.joined.length, 2); assert.deepEqual(r.map, { 'art-law': 'museums-and-galleries', 'law-of-museums': 'museums-and-galleries' });
  const late = run([a, d]); assert.deepEqual(late.joined, [['art-law', 'museums-and-galleries']]); const all = run([d, a, b], late.map);
  setAutoAliases(all.map); assert.equal(new Set(['Art Law', 'Law of Museums', 'Museums and Galleries'].map((x) => groupId(x))).size, 1); setAutoAliases({});
});
test('a name that has come back is its own again: a later professor does not take it apart', () => {
  const tax = (t, o, title = 'Partnership Taxation') => term(t, c(title, '21582', 'tax', o), filler()), raws = [tax('202603', { num: '20582' }), tax('202801'), tax('202901', {}, 'Partnership Taxation: Algorithmic Governance and Other Matters'), tax('203001'), tax('203101', { instructors: 'New Person' })];
  const r = run(raws); assert.equal(r.joined.length, 1); for (const o of [{ num: '20582', instructors: 'Third Person' }, { num: '29999', instructors: 'Third Person' }]) assert.deepEqual(run([...raws, tax('203203', o)], structuredClone(r.map)).parted, []);
  assert.deepEqual(run([...raws.slice(0, 3), tax('203203', { num: '20582', instructors: 'Third Person' })], structuredClone(r.map)).parted, [], 'and it may come back under a new professor, with its number and its text');
});
test('a school that offers less from year to year still has full terms, so a rename is found at once', () => {
  const size = (t, n, title) => term(t, c(title, '21001', 'art'), ...Array.from({ length: n }, (_, i) => c(`Course ${'abcdefghijklmnopqrstuvwxyz'[i]} of its own`, String(22000 + i), `own${i}`, { instructors: `Person ${i}` }))), before = [26, 26, 25, 25, 24, 22, 20, 19, 18].map((n, i) => size(`${2025 + i}03`, n, 'Art Law'));
  assert.deepEqual(run([...before, size('203403', 16, 'Law of Museums')]).joined, [['art-law', 'law-of-museums']]); assert.deepEqual(run([...before, size('203403', 9, 'Law of Museums')]).joined, [], 'half of a term is not a full one');
});
test('a course renamed by hand, and later by itself, stays one in the next run', () => {
  const justice = (t, title, o) => term(t, c(title, '21116', 'justice', o), filler()), RULE = 'Department of Justice, the President, and the Rule of Law';
  const raws = [justice('202401', 'The Department of Justice', { desc: text('older') }), justice('202403', RULE, { num: '20116' }), justice('202601', RULE), justice('202801', 'Law of the Executive Branch')], r = run(raws);
  assert.deepEqual(r.joined, [['department-of-justice-the-president-and-the-rule-of-law', 'law-of-the-executive-branch']]); const next = run(raws, r.map); assert.deepEqual([next.joined, next.parted], [[], []]);
});
test('two names side by side in one term undo an automatic join for good, and never one made by hand', () => {
  const a = term('202801', c('Art Law', '21001', 'art')), b = term('202901', c('Law of Museums', '21001', 'art')), r = run([a, b]); assert.equal(r.joined.length, 1);
  const both = term('203001', c('Art Law', '21001', 'art'), c('Law of Museums', '21005', 'art')), x = run([a, b, both], r.map); assert.deepEqual(x.parted, [['art-law', 'law-of-museums']]); assert.deepEqual(x.map, {});
  const again = run([a, b, both], x.map); assert.deepEqual([again.joined, again.parted, again.map], [[], [], {}]);
  const hand = term('202801', c('Federal Jurisdiction', '1', 'x'), c('Federal Courts', '2', 'y')); assert.deepEqual(run([hand]).parted, []);
});
test('names that every object has', () => {
  assert.equal(groupId('Constructor'), 'constructor'); assert.equal(groupId('__proto__'), 'proto'); assert.notEqual(groupId('憲法'), groupId('刑法'));
  const r = run([term('202801', c('Constructor', '21001', 'art')), term('202901', c('valueOf', '21001', 'art'))]); assert.deepEqual(r.joined, [['constructor', 'valueof']]); setAutoAliases(r.map); assert.equal(groupId('Constructor'), 'valueof'); setAutoAliases({});
});
test('an id retired by hand still leads to a course renamed again since', () => {
  const [old, to] = Object.entries(ALIASES)[0]; setAutoAliases(addAlias({}, to, 'newest-name')); assert.equal(follow(old), 'newest-name'); assert.ok(autoAliasesOf('newest-name').includes(old)); setAutoAliases({});
});

// The renames found by hand, Fall 2023 to Fall 2026, are the truth. Read from a frozen copy, and only the terms that are over.
test('on the real terms: every join found without the hand-made list is in it', async () => {
  const dir = new URL('../fixtures/data/raw/', import.meta.url), raws = await Promise.all((await readdir(dir)).filter((f) => /^\d{6}\.json$/.test(f) && f < '202701').map(async (f) => JSON.parse(await readFile(new URL(f, dir), 'utf8'))));
  const hand = { ...ALIASES }, truth = (id) => hand[id] ?? id, try_ = (l) => { const { joined, parted } = run(l); assert.deepEqual(parted, []); assert.deepEqual(joined.filter(([a, b]) => truth(a) !== truth(b)), []); return joined.length; };
  assert.deepEqual(run(raws).joined, [], 'the list already holds them all');
  for (const k of Object.keys(ALIASES)) delete ALIASES[k];
  try {
    assert.ok(try_(raws) >= 18); for (const r of raws) try_(raws.filter((x) => x !== r)); try_(raws.map((r) => ({ ...r, term: String(900000 - r.term) })));
  } finally { Object.assign(ALIASES, hand); }
  assert.ok(Object.keys(DIVIDED).length && Object.keys(SPLITS).length && ownId('The Art') === 'art');
});
test('courses that differ by a number or a season stay apart, and a section name is not cut off', async () => {
  const { numbered, alikeCourse } = await import('../../scripts/joins.mjs'), { baseTitle } = await import('../../scripts/titles.mjs');
  assert.ok(numbered('legal-history-practicum-i', 'legal-history-practicum-ii')); assert.ok(numbered('moot-court-fall-competition', 'moot-court-spring-competition'));
  assert.ok(!numbered('moot-court-2027', 'moot-court-2028')); assert.ok(!numbered('legal-practicum', 'legal-practicum-i')); assert.ok(!numbered('evidence', 'evidence'));
  assert.equal(baseTitle('Civil Rights Litigation: Section 1983'), 'Civil Rights Litigation: Section 1983'); assert.equal(baseTitle('Contracts: Group 2'), 'Contracts'); assert.equal(baseTitle('Torts: Section B'), 'Torts');
  assert.ok(alikeCourse({ title: 'History of the Common Law', desc: 'A short text about old cases.' }, { title: 'Early English Courts', desc: 'A short text about old cases.' }));
  assert.ok(!alikeCourse({ title: 'Capital Punishment', desc: 'a b c d e f g h i j k l m n o p' }, { title: 'Space Law', desc: 'q r s t u v w x y z a1 b1 c1 d1' }));
});
