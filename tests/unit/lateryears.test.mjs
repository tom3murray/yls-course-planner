// What the lists and the record say once years have passed: sizes that stopped, a fall without its spring, a course that changed, a waitlisted class that is gone.
import test from 'node:test'; import assert from 'node:assert/strict'; import { readFileSync } from 'node:fs';
import { indexCore } from '../../site/js/lib/data.js'; import { noSize, useSizes } from '../../site/js/lib/sizes.js'; import { matcher } from '../../site/js/lib/changes.js'; import { answer, whyWords } from '../../site/js/lib/changelist.js';
import { describe } from '../../site/js/lib/changewords.js'; import { LONG, countsFor, countsNot, longFilters, unitsThen } from '../../site/js/lib/longfilters.js'; import { wholeOf } from '../../site/js/lib/filters.js'; import { clinicKey } from '../../site/js/components/reqs.js';
import { windowOf } from '../../site/js/lib/record.js'; import { stop } from '../../site/js/lib/format.js'; import { shownYears, historyOf } from '../../site/js/components/history.js';
const src = (f) => readFileSync(new URL('../../site/' + f, import.meta.url), 'utf8');
const world = (codes, next, of) => indexCore({ next, terms: codes.map((code) => ({ code, label: code })), offerings: Object.entries(of).flatMap(([g, l]) => l.map(([t, x], i) => ({ id: `${t}-${g}${i}`, t, crn: g + i, g, title: g, prof: ['A B'], u: 3, req: [], m: [], en: 'open', ev: '', cap: 60, ...x }))), groups: Object.keys(of).map((id) => ({ id, title: id })), profs: [] });
const CODES = ['203103', '203201', '203203', '203301', '203303', '203401', '203403', '203501', '203503', '203601', '203603'];

test('the record shows every semester that "Ran 2 of the last 4 springs" counts, also while the coming fall has no spring yet', () => {
  for (const next of ['203603', '203601']) { const D = world(CODES.filter((t) => t <= next), next, { x: [['203201'], ['203601']], all: CODES.filter((t) => t <= next).map((t) => [t]) }), rows = historyOf(D.group.get('x'), D).reverse(), k = shownYears(rows, D), seen = rows.slice(0, k).flatMap((r) => [r.fall?.t, r.spring?.t]); for (const side of ['fall', 'spring']) { const w = windowOf(side, D); assert.equal(w.length, 4); assert.ok(w.every((t) => seen.includes(t)), `${next} ${side}`); } assert.equal(k, 5, next); }
});
test('without a number a class says what is true, and nothing once sizes have stopped', () => {
  const D = world(CODES, '203603', { old: [['203501'], ['203603']], fresh: [['203603']] }), [past, now] = D.group.get('old').off, [fresh] = D.group.get('fresh').off;
  try { useSizes({ 203503: { z: [9, 0] } }); assert.deepEqual([past, now, fresh].map((o) => noSize(o, D)), ['Size not recorded', 'Past enrollment not known', 'Past enrollment not known']);
    useSizes({ 203103: { z: [9, 0] } }); assert.deepEqual([past, now, fresh].map((o) => noSize(o, D)), ['', '', '']); } finally { useSizes(null); }
});
test('units and requirements: what a course usually was, or was the last time, and the row says why', () => {
  const D = world(CODES, '203603', { x: [['203303', { req: ['pr'] }], ['203403', { req: ['pr'] }], ['203503', { req: ['pr'] }], ['203601', { u: 4 }]], once: [['203303', { req: ['pr'], u: 2 }], ['203403'], ['203503']] });
  const rows = D.groups.map((g) => ({ key: g.id, g, latest: g.off.at(-1), terms: new Set(g.off.map((o) => o.t)) })), f = longFilters({ D, state: {}, where: () => null }), ids = (x) => f.pick(rows, { ...LONG, ...x }).yes.map((r) => r.key).join(' '), [x, once] = D.groups;
  assert.equal(ids({ units: [3] }), 'x once'); assert.equal(ids({ units: [4] }), 'x'); assert.equal(ids({ units: [2] }), '', 'an old class alone does not do'); assert.equal(f.tally(rows, LONG).units[3], 2);
  assert.equal(unitsThen(x, [3], D), '', 'the row says 3 units'); assert.equal(unitsThen(x, [4], D), '4 units in Spring 2036');
  assert.equal(ids({ req: ['pr'] }), 'x'); assert.equal(countsFor(x, 'pr'), 'usually'); assert.equal(countsNot(x, 'pr'), 'Usually counts toward Professional responsibility (ethics), but did not in Spring 2036.'); assert.equal(countsFor(once, 'pr'), '');
});
test('a class on the waitlist is the student’s own, also when it is off the schedule', () => {
  const D = world(CODES, '203603', { x: [['203603']] }), state = { sched: { 203603: { active: 0, list: [{ picks: ['1'], out: ['2'] }] } }, bids: { 203603: { status: { 1: 'wait', 2: 'wait', 3: 'out' } } }, plan: {}, interest: {} }, why = matcher(state, D), e = (crn) => ({ t: '203603', crn, kind: 'removed' });
  assert.deepEqual(['1', '2', '3', '4'].map((c) => why(e(c))), ['pick', 'wait', null, null]); assert.equal(whyWords(e('2'), 'wait', state, D), 'On your waitlist');
  const has = { scheds: 1, classes: [1], plan: [], absent: [] }; assert.equal(answer(has, ['wait'], 'May 1'), '1 change on your waitlist since May 1'); assert.equal(answer(has, ['pick', 'plan'], 'May 1'), '2 changes on your schedule and in your plan since May 1');
});
test('names that end in a period, clinics with a dash, and exams without a day', () => {
  assert.equal(stop('Uma Diop, Jr.'), 'Uma Diop, Jr.'); assert.equal(stop('Ann Lee'), 'Ann Lee.');
  const half = (title, crn, pair) => ({ id: `t-${crn}`, t: 't', crn, title, u: 2, m: [], req: [], pair: [pair] }), s = half('Housing Clinic - Seminar', '1', '2'), f = half('Housing Clinic - Fieldwork', '2', '1'), D = { offering: new Map([s, f].map((x) => [x.id, x])) };
  assert.equal(wholeOf(s, D).title, 'Housing Clinic'); assert.equal(clinicKey(s.title), clinicKey('Housing Clinic: Fieldwork'));
  const say = (was, now) => describe({ kind: 'changed', field: 'exam', was, now }), oral = 'Oral Exam, date not posted';
  assert.equal(say('not posted', oral), 'has an oral exam. Its date is not posted.'); assert.equal(say(undefined, 'Self-Scheduled, date not posted'), 'has an exam (Self-Scheduled). Its date is not posted.');
  assert.equal(say(oral, 'May 5, 2036'), 'has an exam date: May 5, 2036.'); assert.equal(say('May 5, 2036', oral), 'no longer has an exam date. It was May 5, 2036.');
});
test('the lists: no size filter in either view once sizes are old, and "most often" goes by how often', () => {
  const s = src('js/views/courses.js'); assert.match(s, /\n  \]\)\.filter\(\(g\) => !aged \|\| g\[0\] !== 'size'\)/); assert.match(s, /const GROUPS = \(next \? \[/); assert.match(s, /b\.w - a\.w \|\| b\.n - a\.n/);
  assert.ok(!/once its classes are listed/.test(src('js/views/about.js')));
});
