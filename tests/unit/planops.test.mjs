import test from 'node:test'; import assert from 'node:assert/strict';
import { indexCore } from '../../site/js/lib/data.js'; import * as S from '../../site/js/lib/store.js'; const { blank } = S; import * as P from '../../site/js/lib/planops.js';
const T = (code) => ({ code, label: code, season: code.endsWith('03') ? 'fall' : 'spring', year: +code.slice(0, 4) });
const O = (t, crn, g, x = {}) => ({ id: t + '-' + crn, t, crn, g, title: g, prof: ['A B'], u: 3, req: [], m: [], ...x });
const off = [O('202603', '1', 'constitutional-law-i', { u: 4, req: ['first'] }), O('202603', '2', 'fallonly'), O('202701', '3', 'springy', { u: 2, u2: 4 }), O('202701', '4', 'biz'), O('202701', '5', 'biz', { u: 4 })];
const G = (id, fall, spring) => ({ id, title: id, offered: off.filter((o) => o.g === id).map((o) => o.id), fc: { fall, spring } });
const D = indexCore({ next: '202701', terms: [T('202603'), T('202701')], offerings: off, groups: [G('constitutional-law-i', .8, .03), G('fallonly', .8, .03), G('springy', .03, .8), G('biz', .8, .8)], profs: [] });
const terms = ['202603', '202701', '202703', '202801', '202803', '202901'];
const state = (x) => ({ ...blank(), profile: { start: '202603', grad: '202901', joint: false }, ...x });

test('class years come from the next term', () => {
  assert.deepEqual(P.classChoices('202701').map((c) => [c.label, c.start, c.grad]), [['1L', '202603', '202901'], ['2L', '202503', '202801'], ['3L', '202403', '202701']]);
  assert.equal(P.classChoices('202703')[0].start, '202703');
  assert.deepEqual(P.yearsOf(terms).map((y) => [y.label, y.terms.length]), [['1L', 2], ['2L', 2], ['3L', 2]]);
  assert.equal(P.yearsOf(terms.slice(2), true)[0].label, '2L');
});
test('a posted term is a fact, a later one goes by the record, and the better term is open and fits', () => {
  const c = (g, t, prof) => P.conflict(g, t, prof, D, terms);
  assert.equal(c('springy', '202701'), null); const n = c('fallonly', '202701'); assert.deepEqual([n.level, n.short, n.better], ['no', 'Not listed in Spring 2027', '202703']);
  const e = c('springy', '202703'); assert.deepEqual([e.level, e.short, e.better], ['unlikely', 'Offered once, in spring', '202801']); assert.equal(c('springy', 'fall').better, 'spring');
  assert.equal(c('fallonly', '202603'), null, 'a finished term is a record'); assert.equal(c('biz', 'either'), null); assert.equal(c('nothing', '202703'), null);
  assert.equal(c('biz', '202701', 'C D').short, 'D is not listed in Spring 2027'); assert.equal(c('biz', '202701', 'A B'), null);
});
test('units respect the range and the chosen section', () => {
  assert.equal(P.unitsOf({ g: 'springy' }, '202701', D).v, 2); assert.equal(P.unitsOf({ g: 'springy', u: 9 }, '202701', D).v, 4);
  assert.equal(P.unitsOf({ g: 'biz', crn: '5' }, '202701', D).v, 4); assert.equal(P.unitsOf({ g: null, custom: 'x', u: 3 }, '202703', D).v, 3);
});
test('Want to take: old marks but "no" are on it by title, placed courses are not, and nothing is written until the student changes it', () => {
  const s = state({ interest: { springy: 'must', fallonly: 'want', biz: 'maybe', x: 'no' }, plan: { 202703: [{ g: 'fallonly' }] } }), before = JSON.stringify(s), g = () => P.roomOf(s, D).map((e) => e.g ?? e.custom);
  assert.deepEqual(g(), ['biz', 'springy']); assert.equal(P.isSaved(s, 'x'), false); assert.equal(JSON.stringify(s), before);
  P.editRoom(s, D, (l) => { l.unshift(...l.splice(1, 1)); }); assert.deepEqual(g(), ['springy', 'biz']);
  P.editRoom(s, D, (l) => { l.splice(1, 0, { g: null, custom: 'Own paper', kind: 'research', u: 3 }); l[0].prof = 'A B'; }); assert.deepEqual(g(), ['springy', 'Own paper', 'biz']); assert.equal(P.roomOf(s, D)[0].prof, 'A B');
  s.plan['202703'] = []; assert.deepEqual([...g()].sort(), ['Own paper', 'biz', 'fallonly', 'springy'], 'an old mark returns when its course leaves the term');
  P.editRoom(s, D, (l) => { l.splice(0, l.length); }); assert.deepEqual(s.interest, { x: 'no' }); assert.equal(s.prefs.room, undefined);
  s.prefs.room = [null, 5, { g: 7 }, { custom: '' }, { g: 'gone', prof: 9 }, { custom: 'Fine', u: 'x', kind: 'odd' }]; assert.deepEqual(P.roomOf(s, D), [{ g: null, custom: 'Fine', season: 'either' }], 'damaged data is skipped');
});
test('a course on the list keeps its place while it is on the schedule, and one taken before can be put on it again', () => {
  const s = state({ interest: { biz: 'want', springy: 'want' } }), g = () => P.roomOf(s, D).map((e) => e.g); P.editRoom(s, D, (l) => { l.reverse(); }); assert.deepEqual(g(), ['springy', 'biz']);
  s.sched['202701'] = { active: 0, list: [{ name: 'A', picks: ['3'] }] }; assert.deepEqual(g(), ['biz']); P.editRoom(s, D, (l) => { l[0].prof = 'A B'; }); s.sched = {}; assert.deepEqual(g(), ['springy', 'biz']);
  s.plan['202603'] = [{ g: 'fallonly' }]; s.interest.fallonly = 'must'; assert.deepEqual(g(), ['springy', 'biz']); delete s.interest.fallonly; P.editRoom(s, D, (l) => { l.push({ g: 'fallonly' }); }); assert.deepEqual(g(), ['springy', 'biz', 'fallonly']);
});
test('where a course is: a term ahead, a term taken, or a place on the list', () => {
  const s = state({ interest: { biz: 'want', springy: 'want' }, plan: { 202603: [{ g: 'constitutional-law-i' }], 202703: [{ g: 'fallonly' }] } }), at = P.whereIn(s, D);
  assert.deepEqual(['constitutional-law-i', 'fallonly', 'biz', 'springy', 'nothing'].map(at), [{ term: '202603', taken: true }, { term: '202703' }, { want: true, room: true, season: 'spring', rank: 1 }, { want: true, room: true, season: 'spring', rank: 2 }, null]);
  S.replaceAll(s); assert.equal(P.whereInPlan('biz'), null, 'no catalog yet'); S.useCatalog(D); assert.deepEqual(P.whereInPlan('biz'), { want: true, room: true, season: 'spring', rank: 1 });
  S.update('x', (x) => { x.plan['202801'] = [{ g: 'biz' }]; }); assert.deepEqual(P.whereInPlan('biz'), { term: '202801' }); assert.deepEqual(P.whereInPlan('springy'), { want: true, room: true, season: 'spring', rank: 1 }); S.undo(); assert.equal(P.whereInPlan('biz').room, true);
});
test('Want to take: three groups by semester, the catalog decides first, a choice stays through a term and an older tab', () => {
  const s = state({ interest: { biz: 'want', springy: 'want', fallonly: 'want' }, prefs: { room: [{ g: 'springy' }, { g: 'fallonly', prof: 'A B' }, { g: 'biz' }] } }), by = () => Object.fromEntries(Object.entries(P.wantOf(s, D)).map(([k, l]) => [k, l.map((x) => x.e.g ?? x.e.custom)]));
  assert.deepEqual(by(), { fall: ['fallonly'], spring: ['springy', 'biz'].filter((g) => P.seasonFor(g, D) === 'spring'), either: ['biz'].filter((g) => P.seasonFor(g, D) === 'either') });
  P.editRoom(s, D, (l) => { P.putIn(l, l.splice(2, 1)[0], 'fall', 0); P.putIn(l, { g: null, custom: 'Paper' }, 'spring'); }); assert.deepEqual(by(), { fall: ['biz', 'fallonly'], spring: ['springy', 'Paper'], either: [] }); assert.deepEqual(s.prefs.season, { springy: 'spring', biz: 'fall', fallonly: 'fall', 'own:Paper': 'spring' }); assert.ok(s.prefs.room.every((e) => !('season' in e)));
  s.prefs.room.reverse(); s.interest.gone = 'want'; assert.deepEqual(by().fall, ['fallonly', 'biz'], 'an older tab changes the order, not the semester');
  const e = P.leaveRoom(s, 'fallonly', D); assert.deepEqual(e, { g: 'fallonly', prof: 'A B' }); assert.ok(!('fallonly' in s.prefs.season) && !s.interest.fallonly);
});
test('addToWant adds, moves between semesters, leaves a planned course alone and can be undone', () => {
  S.replaceAll(state({ plan: { 202703: [{ g: 'fallonly' }] } })); S.useCatalog(D); const undo = P.addToWant('springy'); assert.equal(P.whereInPlan('springy').season, 'spring'); P.addToWant('springy', 'either'); assert.equal(P.whereInPlan('springy').season, 'either'); S.undo(); undo(); assert.equal(P.whereInPlan('springy'), null);
  P.addToWant('fallonly', 'spring'); assert.deepEqual(P.whereInPlan('fallonly'), { term: '202703' });
});
test('picker ranks saved courses and season, hides first-term courses', () => {
  const r = P.rankFor('202703', state({ interest: { biz: 'must' } }), D).map((x) => x.g.id); assert.equal(r[0], 'biz'); assert.ok(!r.includes('constitutional-law-i')); assert.ok(!r.includes('springy'));
});

test('units prefer the listing of that term, and a choice of sections gives a range', () => {
  const o = [O('202603', '1', 'g', { u: 3 }), O('202701', '2', 'g', { u: 4 }), O('202701', '3', 'g', { u: 5 })], E = indexCore({ next: '202701', terms: [T('202603'), T('202701')], offerings: o, profs: [], groups: [{ id: 'g', title: 'g', offered: o.map((x) => x.id) }] });
  assert.equal(P.unitsOf({ g: 'g' }, '202603', E).v, 3); const u = P.unitsOf({ g: 'g' }, '202701', E); assert.deepEqual([u.v, u.max], [4, 5]); const s = state({ plan: { 202701: [{ g: 'g' }, { g: null, custom: 'x', u: 4 }] } }); assert.equal(P.termUnits(s, '202701', E).text, '8–9 units'); assert.equal(P.rangeText(1), '1 unit');
});
