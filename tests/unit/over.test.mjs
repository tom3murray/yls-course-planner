// "Finished" is a matter of the calendar, not of which semester the site plans: it moves on in June and October, and exams end in May and December.
import './known.mjs'; import test from 'node:test'; import assert from 'node:assert/strict';
import { audit, dependsOn } from '../../site/js/lib/requirements.js'; import { progress, reqsView, takenText } from '../../site/js/components/reqs.js';
import { nextTermCode, setClock } from '../../site/js/lib/format.js'; import { termOver, lastDay, TERM_DATES } from '../../site/js/lib/dates.js'; import { indexCore } from '../../site/js/lib/data.js';
import { blank, termsOf } from '../../site/js/lib/store.js'; import * as P from '../../site/js/lib/planops.js'; import { matcher, newsFor } from '../../site/js/lib/changes.js'; import { publishedChanges } from '../../scripts/changes.mjs';
const on = (day) => setClock(0, true) && setClock(Date.parse(day + 'T17:00:00Z'), true);
const O = (t, crn, g, x = {}) => ({ t, crn, g, title: g, prof: ['A B'], u: 3, req: [], m: [], ...x }), T = (code) => ({ code, label: code });
const site = (next, offerings) => indexCore({ next, terms: [...new Set(offerings.map((o) => o.t))].sort().map(T), offerings, profs: [], groups: [...new Set(offerings.map((o) => o.g))].map((id) => ({ id, title: id, offered: offerings.filter((o) => o.g === id).map((o) => `${o.t}-${o.crn}`) })) });
const both = [['202703', '202801', '2027-10-20', '2027-12-22', '2027-12-23'], ['202801', '202803', '2028-04-20', '2028-05-17', '2028-05-18']]; // running, planned, a day after the switch, the last exam day, the day after

test('a term is over the day after its last exam, and without a calendar at the end of December, May or August', () => {
  assert.ok(!termOver('202703', '2027-12-22')); assert.ok(termOver('202703', '2027-12-23'));
  assert.equal(TERM_DATES['204003'], undefined); assert.deepEqual(['204003', '204001', '204002'].map(lastDay), ['2040-12-31', '2040-05-31', '2040-08-31']); assert.ok(!termOver('204001', '2040-05-31')); assert.ok(termOver('204001', '2040-06-01'));
});
test('a term the site has moved on from is running until then, and over after, in both halves of the year', () => {
  for (const [t, next, mid, last, after] of both) { const D = { next }; for (const day of [mid, last]) { on(day); assert.deepEqual([P.isRunning(t, D), P.isOver(t, D)], [true, false], t + ' on ' + day); } on(after); assert.deepEqual([P.isRunning(t, D), P.isOver(t, D)], [false, true]); }
});
test('a change to a class that is running still reaches its student, and nobody else’s does', () => {
  for (const [t, next, mid, , after] of both) { const D = site(next, [O(t, '1', 'mine'), O(t, '2', 'other'), O(next, '3', 'later')]), s = blank(); s.sched[t] = { active: 0, done: 1, list: [{ name: 'A', picks: ['1'] }, { name: 'B', picks: ['2'] }] }; s.plan[t] = [{ g: 'mine', crn: '1' }, { g: 'other', crn: '2', ask: 1 }]; s.interest.other = 'yes';
    const e = (crn, g, term = t) => ({ at: '2027-11-02T12:00:00Z', t: term, crn, g, title: g, kind: 'changed', field: 'exam', now: 'x' }), all = [e('1', 'mine'), e('2', 'other'), e('3', 'later', next)];
    on(mid); assert.deepEqual(all.map(matcher(s, D)), ['pick', null, null]); assert.deepEqual(newsFor(all, s, D).map((x) => x.g), ['mine', 'later']); on(after); assert.deepEqual(newsFor(all, s, D).map((x) => x.g), ['later']); }
});
test('the list of changes keeps those of the running term made after add/drop', () => {
  const c = { crn: '1', title: 'Evidence', instructors: 'Ann Able', uLo: 3, uHi: 3, status: 2, reqs: [], meets: [] }, raws = ['202703', '202801'].map((term) => ({ term, label: term, courses: [c], exams: [] }));
  const own = [['202703', '2027-08-30'], ['202703', '2027-11-02'], ['202801', '2027-10-25'], ['202701', '2027-11-02']].map(([t, d]) => ({ at: d + 'T17:00:00.000Z', t, crn: '1', title: 'Evidence', kind: 'changed', field: 'exam', was: 'a', now: 'b' }));
  const l = (running) => publishedChanges({ own, yls: [], raws, next: '202801', running }).map((e) => e.t + ' ' + e.at.slice(0, 10)); assert.deepEqual(l({ 202703: '2027-09-03' }), ['202703 2027-11-02', '202801 2027-10-25']); assert.deepEqual(l(), ['202801 2027-10-25']);
});
test('a plan can be twenty terms long, and is as short as before for everyone else', () => {
  const s = blank(); s.profile = { start: '202603', grad: '203601', joint: true }; assert.equal(termsOf(s).at(-1), '203601'); assert.equal(termsOf(s).length, 20);
  s.profile = { start: '202603', grad: null, joint: false }; assert.equal(termsOf(s).length, 6);
});
test('a class that is running is "Taking now", and its units are neither taken nor planned', () => {
  for (const [t, next, mid, , after] of both) { const D = site(next, [O(t, '1', 'ethics', { req: ['pr'] }), O(t, '2', 'other'), O(next, '3', 'later')]), s = blank(); s.profile = { start: '202603', grad: '202901', joint: false }; s.sched[t] = { active: 0, done: 1, list: [{ name: 'A', picks: ['1', '2'] }] }; s.plan[t] = [{ g: 'ethics', crn: '1' }, { g: 'other', crn: '2' }];
    const look = () => { const i = audit(s, D).items, pr = i.find((x) => x.id === 'pr'); return [pr.status, progress(pr), pr.text.split(':')[0], takenText(i[0], s, D).includes('6 taking now')]; };
    on(mid); assert.deepEqual(look(), ['ontrack', 'Taking now', 'Taking now', true]); on(after); assert.deepEqual(look(), ['done', 'Done', 'Taken', false]); }
});
test('the date of the first paper has passed when it has, whichever term is planned', () => {
  const s = blank(); s.profile = { start: '202603', grad: '202901', joint: false }; const wd = (next) => audit(s, site(next, [O(next, '3', 'later')])).items.find((i) => i.id === 'writingdeadline'), view = (next) => reqsView(s, site(next, [O(next, '3', 'later')]));
  on('2028-06-15'); assert.deepEqual([wd('202803').due, wd('202803').passed], ['August 1, 2028', false]); on('2028-08-01'); assert.equal(wd('202803').passed, false); on('2028-08-02'); assert.equal(wd('202803').passed, true); assert.equal(wd('202801').passed, true);
  on('2028-06-15'); assert.doesNotMatch(JSON.stringify(view('202803')), /was due|Was due/);
});
test('until bidding opens, a course that is missing from the new term is not listed yet, and nobody is told to move it', () => {
  for (const [next, early, later] of [['202703', '2027-06-05', '2027-07-01'], ['202801', '2027-10-15', '2027-10-25']]) { const ran = ['202303', '202401', '202403', '202501', '202503', '202601'], off = [...ran.map((t, i) => O(t, '5' + i, 'mine')), O(next, '3', 'later')];
    on(early); let D = site(next, off), c = P.conflict('mine', next, null, D, [nextTermCode(next), nextTermCode(nextTermCode(next))], blank()); assert.deepEqual([c.short, c.better], ['Not listed yet', null]); assert.ok(!D.covered.includes(next)); assert.equal(dependsOn({ g: 'mine' }, next, blank(), D).text, 'Not listed yet');
    on(later); D = site(next, off); c = P.conflict('mine', next, null, D, [], blank()); assert.equal(c.short, 'Not in the list so far'); assert.ok(D.covered.includes(next)); }
});
test('a shared plan: a term that had begun is its owner’s record, one that was only planned then counts for nothing', async () => {
  globalThis.matchMedia ??= () => ({ matches: false }); const { readPlan } = await import('../../site/js/views/shared.js'), D = site('202801', [O('202701', '1', 'a'), O('202703', '2', 'b'), O('202801', '3', 'c')]), plan = { 202603: [{ g: 'a' }], 202701: [{ g: 'a', crn: '1' }], 202703: [{ g: 'b', crn: '2' }], 202801: [{ g: 'c', crn: '3' }] };
  on('2027-10-20'); const held = (on_, next) => { const { theirs } = readPlan({ start: '202603', grad: '202901', plan: structuredClone(plan), on: on_, next }, D); return ['202603', '202701', '202703', '202801'].map((t) => P.effectiveTerm(theirs, t, D).entries.length); };
  assert.deepEqual(held('2027-02-10'), [1, 0, 0, 1], 'made during the term, before they had confirmed it'); assert.deepEqual(held('2027-07-10'), [1, 1, 0, 1]); assert.deepEqual(held('2027-06-10', '202703'), [1, 1, 0, 1], 'the link says which term was next'); assert.deepEqual(held('2027-10-18', '202801'), [1, 1, 1, 1]); assert.deepEqual(held('2027-10-10', '202703'), [1, 1, 0, 1]); assert.deepEqual(held(undefined), [1, 0, 0, 1], 'an old link, made before January 2027');
});
