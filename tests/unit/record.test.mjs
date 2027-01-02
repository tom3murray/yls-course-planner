// The recent record (site/js/lib/record.js, docs/RECORD.md): in which of the last four falls and springs a course ran. Small catalogs made here, then every real course counted again without the helpers of the site.
import test from 'node:test'; import assert from 'node:assert/strict'; import { readFileSync } from 'node:fs';
import { setClock } from '../../site/js/lib/format.js'; import { indexCore } from '../../site/js/lib/data.js'; import { counted, lately, makeRecord, notIn, ranWords, recordOf, runsWords, windowOf, withYears, word } from '../../site/js/lib/record.js'; import { conflict, seasonFor, unsureIn } from '../../site/js/lib/planops.js';
import { whoIn, sizeSaid } from '../../site/js/lib/usual.js'; import { useSizes } from '../../site/js/lib/sizes.js';
import { backtest } from '../../scripts/backtest.mjs';
const label = (c) => `${c.endsWith('03') ? 'Fall' : 'Spring'} ${c.slice(0, 4)}`, run = (from, n) => { const l = []; let y = +from.slice(0, 4), f = from.endsWith('03'); while (l.length < n) { l.push(`${y}${f ? '03' : '01'}`); if (f) y++; f = !f; } return l; };
const T8 = run('202303', 8), T28 = run('202303', 28), falls = (l) => l.filter((t) => t.endsWith('03')), springs = (l) => l.filter((t) => t.endsWith('01'));
/** courses: {id: [terms] or [[term, professors]]}. A course that runs every term, "always", keeps each term covered. */
const make = (terms, courses, { more = {}, posting, next = terms.at(-1) } = {}) => { setClock(Date.parse(`${next.slice(0, 4)}-12-01`), true); const offerings = [], groups = []; for (const [id, l] of Object.entries({ always: terms, ...courses })) { const off = l.map((x, i) => { const [t, prof = ['Ann Bell'], y = {}] = [x].flat(); return { id: `${t}-${id}${i}`, t, crn: id + i, g: id, sec: '01', title: id, prof: [prof].flat(), u: 3, req: [], m: [], ...y }; }); offerings.push(...off); groups.push({ id, title: id, offered: off.map((o) => o.id), ...more[id] }); }
  return indexCore({ next, checkedAt: '2999-01-01', /* read a moment ago */  terms: terms.map((code) => ({ code, label: label(code), season: code.endsWith('03') ? 'fall' : 'spring', year: +code.slice(0, 4) })), offerings, groups, profs: [...new Set(offerings.flatMap((o) => o.prof))].map((name) => ({ id: name, name })), ...(posting && { posting }) }); };
const say = (D, id) => { const g = D.group.get(id), r = g.record; return [runsWords(g, D), ranWords(g, D), r.fall.level, r.spring.level]; }, all = (D, id) => say(D, id).slice(0, 2);

test('must hold: new three falls ago and run each fall since is "Every fall so far"; run six falls and then stopped is "Not in the last 2 falls" and never dependable', () => {
  for (const terms of [T28, run('201903', 17)]) {
    const f = falls(terms), D = make(terms, { fresh: f.slice(-3), stopped: f.slice(-8, -2) }), at = terms.at(-1);
    assert.deepEqual(say(D, 'fresh'), ['Every fall so far (3 of 3 since first listed here)', 'Ran all 3 falls since first listed here', 'every', 'none'], at); assert.equal(D.group.get('fresh').record.regular, true);
    assert.deepEqual(say(D, 'stopped'), ['Not in the last 2 falls (2 of the last 4)', 'Ran 2 of the last 4 falls', 'past', 'none'], at); const r = D.group.get('stopped').record; assert.equal(r.regular, false); assert.equal(lately(r.fall), false); assert.equal(notIn(r.fall), 'Not in the last 2 falls');
  }
});
test('the words: every, most, some, not lately, and nothing in the window', () => {
  const f = falls(T28).slice(-4), pick = (...i) => i.map((k) => f[k]), D = make(T28, { four: f, three: pick(0, 1, 2), two: pick(0, 3), first: pick(0, 1), one: pick(3), past: pick(1), gone: falls(T28).slice(0, 5), never: [] });
  // each of these but "gone" has run before the window too, so that it is not new
  const E = make(T28, { four: [T28[0], ...f], three: [T28[0], ...pick(0, 1, 2)], two: [T28[0], ...pick(0, 3)], first: [T28[0], ...pick(0, 1)], one: [T28[0], ...pick(3)], past: [T28[0], ...pick(1)], gone: falls(T28).slice(0, 5) });
  const w = (id) => word(E.group.get(id).record.fall); assert.deepEqual(['four', 'three', 'two', 'first', 'one', 'past', 'gone'].map(w), ['Every fall', 'Most falls', 'Some falls', 'Not in the last 2 falls', 'Some falls', 'Not in the last 2 falls', '']);
  assert.equal(runsWords(E.group.get('gone'), E), 'Last listed for Fall 2027'); assert.equal(counted(E.group.get('gone').record.fall), 'Did not run in the last 4 falls'); assert.equal(runsWords(D.group.get('never'), D), 'No class on record');
  assert.equal(withYears(E.group.get('two').record.fall), `Ran 2 of the last 4 falls: ${f[0].slice(0, 4)} and ${f[3].slice(0, 4)}`); assert.equal(counted(E.group.get('four').record.fall), 'Ran 4 of the last 4 falls');
});
test('new: one chance or none yet, counted only from the first listing, and only when the catalog reaches further back', () => {
  const D = make(T8, { now: ['202701'], fall: ['202603'], both: ['202603', '202701'], old: ['202303'] });
  assert.deepEqual(all(D, 'now'), ['First listed here in Spring 2027', 'First listed here in Spring 2027']); assert.deepEqual([D.group.get('now').record.fall.of, D.group.get('now').record.spring.of], [0, 1]); assert.equal(D.group.get('now').record.regular, false);
  assert.deepEqual(all(D, 'both'), ['First listed here in Fall 2026', 'First listed here in Fall 2026']); assert.deepEqual(all(D, 'old'), ['Not in the last 3 falls (1 of the last 4)', 'Ran 1 of the last 4 falls'], 'the first term of the catalog says nothing about when a course began');
  assert.equal(unsureIn('now', '202801', D).short, 'First listed here in Spring 2027'); assert.equal(conflict('fall', '202801', null, D).long, 'First listed here in Fall 2026, not in spring so far.');
  const E = make(T8, { a: ['202503', '202603'], b: ['202503'], c: ['202501', '202503'] }); assert.equal(runsWords(E.group.get('a'), E), 'Every fall so far (2 of 2 since first listed here)'); assert.equal(ranWords(E.group.get('a'), E), 'Ran both falls since first listed here'); assert.equal(runsWords(E.group.get('b'), E), 'Some falls (1 of 2 since first listed here)'); assert.equal(E.group.get('c').record.fall.of, 4, 'first seen less than two school years into the record: it may be older, as Evidence is'); assert.equal(E.group.get('c').record.spring.level, 'past', 'not in the last two springs');
});
test('every other year: half of the falls, with the years, and no year is called a year off', () => {
  const D = make(T28, { alt: falls(T28).filter((_, i) => i % 2) }), g = D.group.get('alt'); assert.deepEqual(say(D, 'alt'), ['Some falls (2 of the last 4)', 'Ran 2 of the last 4 falls', 'some', 'none']);
  const next = (+T28.at(-1).slice(0, 4)); for (const y of [next, next + 1]) { assert.equal(conflict('alt', `${y}03`, null, D), null); assert.match(unsureIn('alt', `${y}03`, D).long, /^Ran 2 of the last 4 falls: \d{4} and \d{4}\. Fall \d{4} is not posted yet\.$/); } assert.equal(g.record.season, 'fall');
});
test('a yearlong course counts in the terms it is listed in, and is planned for the one it starts in', () => {
  const D = make(T8, { year: T8 }, { more: { year: { yl: { from: 'fall', u: [3, 3] } } } }); assert.equal(runsWords(D.group.get('year'), D), 'Every fall (4 of the last 4), every spring (4 of the last 4)'); assert.equal(seasonFor('year', D), 'fall'); assert.equal(conflict('year', '202801', null, D).level, 'year');
});
test('several sections in one term count once', () => { const D = make(T8, { many: falls(T8).flatMap((t) => [t, t, t]) }); assert.deepEqual(D.group.get('many').record.fall.terms, falls(T8)); assert.equal(D.group.get('many').record.fall.ran, 4); });
test('a divided course keeps the terms from before it was divided, and is not new', () => {
  const D = make(T8, { whole: T8.slice(0, 6), half: ['202603', '202701'] }, { more: { half: { was: 'whole' } } }); assert.equal(runsWords(D.group.get('half'), D), 'Every fall (4 of the last 4), every spring (4 of the last 4)'); assert.equal(D.group.get('half').record.fall.first, '');
});
test('a renamed course is one course: the real catalog joins the names before the count', () => {
  const names = new Map(); for (const o of real.offerings) { if (!names.has(o.g)) names.set(o.g, new Set()); names.get(o.g).add(o.title); } const two = real.groups.filter((g) => names.get(g.id)?.size > 1); assert.ok(two.length > 5, String(two.length));
  for (const g of two) for (const s of ['fall', 'spring']) assert.deepEqual(g.record[s].terms, windowOf(s, real).filter((t) => t >= g.record[s].first && real.offerings.some((o) => !o.none && o.t === t && (o.g === g.id || (o.g === g.was && o.t < g.off[0].t)))), g.id);
});
test('a term that is missing, empty or only partly posted does not count, and the words say so', () => {
  const miss = T8.filter((t) => t !== '202503'), D = make(miss, { f: falls(miss), two: ['202403', '202603'] }); assert.equal(ranWords(D.group.get('f'), D), 'Ran 3 of the last 3 falls on record'); assert.equal(runsWords(D.group.get('f'), D), 'Every fall (3 of the last 3 on record)');
  const empty = make(T8, { always: miss, f: falls(miss) }); assert.equal(ranWords(empty.group.get('f'), empty), 'Ran 3 of the last 3 falls on record');
  const long = T28.filter((t) => t !== '203503'), L = make(long, { f: falls(long) }); assert.equal(L.group.get('f').record.fall.of, 4); assert.match(ranWords(L.group.get('f'), L), /^Ran 4 of the last 4 falls on record$/, 'the fourth is from further back');
  const part = make(T8, { f: falls(T8).slice(0, 3) }, { next: '202603', posting: [{ code: '202701', label: 'Spring 2027', count: 3 }] }); assert.equal(part.group.get('always').record.spring.of, 3); assert.equal(part.group.get('always').record.spring.terms.at(-1), '202601');
  const thin = make(['202603', '202701'], { f: ['202603'] }); assert.equal(ranWords(thin.group.get('f'), thin), 'Ran in the one fall on record'); assert.equal(thin.group.get('f').record.regular, false, 'one fall is no habit');
  const none = makeRecord({ off: [] }, { terms: [] }); assert.deepEqual([none.fall.level, none.regular, runsWords({ record: none }, {})], ['none', false, 'No class on record']);
});
test('8 terms or 28: the window is the same four falls and four springs, and old terms change nothing in it', () => {
  const tail = T28.slice(-8); for (const mine of [['f', falls(tail)], ['s', springs(tail).slice(1)], ['m', [tail[0], tail[3], tail[4]]]]) { const a = make(T28, { x: [T28[0], ...mine[1]] }).group.get('x').record, b = make(tail, { x: mine[1] }).group.get('x').record; if (mine[1].includes(tail[0])) for (const s of ['fall', 'spring']) assert.deepEqual({ ...a[s], last: '' }, { ...b[s], last: '' }, mine[0]); }
  assert.deepEqual(windowOf('fall', make(T28, {})), falls(T28).slice(-4));
});
test('professors: those of the window, newest first, and nobody who taught nothing here in the last four terms', () => {
  const f = falls(T28), t = T28.at(-1), D = make(T28, { x: [[f.at(-6), 'Old Hand'], [f.at(-4), 'Gone Away'], [f.at(-3), 'Still Here'], [f.at(-1), 'New Face']], y: [[t, 'Still Here'], [t, 'Old Hand']] }), w = whoIn(D.group.get('x'), 'fall', D);
  assert.deepEqual(w.people.map((p) => p.text), ['New Face', 'Still Here']); assert.equal(conflict('x', '203703', 'Old Hand', D).short, 'Hand has not taught it in a fall lately'); assert.equal(conflict('x', '203703', 'Old Hand', D).long, `The catalog last lists Old Hand with it in ${label(f.at(-6))}. In fall it was taught by Face and Here.`);
  assert.equal(conflict('x', '203703', 'New Face', D), null);
});
test('class sizes: the latest class, always with its year, and an older one only where the window has none', () => {
  const f = falls(T28), D = make(T28, { x: [[f.at(-6), 'Ann Bell'], [f.at(-2), 'Ann Bell']] }), g = D.group.get('x'), crn = (o) => o.crn; useSizes({ [f.at(-6)]: { [crn(g.off[0])]: [80, 90] }, [f.at(-2)]: { [crn(g.off[1])]: [25, 30] } });
  assert.equal(sizeSaid(whoIn(g, 'fall', D).size), `25 enrolled in ${f.at(-2).slice(0, 4)}`); useSizes({ [f.at(-6)]: { [crn(g.off[0])]: [80, 90] } }); assert.equal(sizeSaid(whoIn(g, 'fall', D).size), `80 enrolled in ${f.at(-6).slice(0, 4)}`); useSizes(null);
});

// ---- the real catalog, counted again by hand
const real = indexCore(JSON.parse(readFileSync(new URL('../fixtures/core.json', import.meta.url))));
test('every real course: the word and the count are those of a recount from the listings alone', () => {
  const on = (code) => real.offerings.some((o) => o.t === code), terms = real.terms.map((t) => t.code).filter((t) => /0[13]$/.test(t) && on(t)).sort(), seen = new Set();
  for (const g of real.groups) for (const [s, end] of [['fall', '03'], ['spring', '01']]) {
    const whole = real.groups.find((x) => x.id === g.was), start = real.offerings.filter((o) => o.g === g.id).map((o) => o.t).sort()[0], ts = new Set(real.offerings.filter((o) => o.g === g.id || (whole && o.g === whole.id && o.t < start)).map((o) => o.t)), first = [...ts].sort()[0]; for (const t of ts) if (!real.offerings.some((o) => !o.none && o.t === t && (o.g === g.id || (o.g === whole?.id && o.t < start)))) ts.delete(t);
    let win = terms.filter((t) => t.endsWith(end)).slice(-4); const began = first >= win[0] && terms.indexOf(first) >= 4; if (began) win = win.filter((t) => t >= first); const n = win.filter((t) => ts.has(t)).length, two = win.slice(-2).some((t) => ts.has(t));
    const want = began && win.length < 2 ? 'new' : !n ? 'none' : n === win.length && n > 1 ? 'every' : n * 2 > win.length && n < win.length ? 'most' : two ? 'some' : 'past', r = g.record[s]; assert.deepEqual([r.ran, r.of, r.level], [n, win.length, want], `${g.id}, ${s}`); seen.add(want);
  }
  assert.equal(seen.size, 6);
});
test('the words are in the right order: held out terms, and how often courses at each word ran in them (scripts/backtest.mjs)', () => {
  const rows = backtest(real), share = (k) => { const l = rows.filter((r) => r.level === k); assert.ok(l.length > 20, k); return l.filter((r) => r.came).length / l.length; }; assert.ok(share('every') > share('most') && share('most') > share('some') && share('some') > share('past'), JSON.stringify(['every', 'most', 'some', 'past'].map(share)));
  assert.equal(new Set(rows.map((r) => r.term)).size, real.terms.filter((t) => /0[13]$/.test(t.code)).length - 4);
});
test('a course without a class in the last four school years is gone: under its own heading, and out of every count', () => {
  const D = make(T28, { old: [[T28.at(-9), 'Ann Bell']], late: [[T28.at(-8), 'Ann Bell']], now: [[T28.at(-1), 'Ann Bell']] }); assert.deepEqual(['old', 'late', 'now'].map((k) => D.group.get(k).record.gone), [true, false, false]);
});
test('a course divided before the catalog in core.json begins shows no class of the undivided one from after the division', () => {
  const D = make(T28, { whole: [[T28.at(-4), 'Ann Bell']], half: [[T28.at(-2), 'Ann Bell']] }), g = { ...D.group.get('half'), was: 'whole' }; assert.equal(recordOf(g, D).length, 2); assert.equal(recordOf({ ...g, since: T28[0] }, D).length, 1);
});
