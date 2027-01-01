// What the degree requirements list shows (site/js/components/reqs.js).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { indexCore } from '../../site/js/lib/data.js';
import { blank } from '../../site/js/lib/store.js';
import { reqsView, missing } from '../../site/js/components/reqs.js';

const D = indexCore(JSON.parse(readFileSync(new URL('../fixtures/core.json', import.meta.url))));
const start = +D.next.slice(0, 4) - (D.next.endsWith('01') ? 1 : 0) + '03', at = (n) => +start.slice(0, 4) + n;
const state = (plan = {}, profile = {}) => { const s = blank(); s.profile = { start, grad: at(3) + '01', joint: false, ...profile }; s.plan = plan; return s; };
const ids = (l) => l.map((i) => i.id);

test('a first-year student sees a short list without the unit counters or a separate paper deadline', () => {
  const v = reqsView(state(), D);
  for (const id of ['crim', 'pr', 'exp', 'saw', 'sp']) assert.ok(ids(v.left).includes(id), id);
  for (const id of ['units', 'classroom', 'afterfirst', 'graded', 'writingdeadline']) assert.ok(!ids(v.left).includes(id), id);
  assert.ok(ids(v.totals).includes('graded'));
  assert.match(v.left.find((i) => i.id === 'saw').sub, /^This paper or your other one is due by /, 'the deadline is told with the paper');
});
test('a paper planned after the deadline gets its own row', () => {
  const v = reqsView(state({ [at(3) + '01']: [{ g: null, custom: 'Paper', kind: 'research', tag: 'saw', u: 3 }] }), D);
  assert.ok(ids(v.left).includes('writingdeadline')); assert.ok(!ids(v.left).includes('saw'));
});
test('every requirement is in exactly one place, and unused limits are nowhere', () => {
  const v = reqsView(state({ [at(1) + '03']: [{ g: null, custom: 'Economics', kind: 'outside', u: 14 }] }), D), all = [...v.left, ...v.totals, ...v.over, ...v.settled];
  assert.equal(new Set(ids(all)).size, all.length); assert.deepEqual(ids(v.over), ['outside']); assert.ok(!ids(all).includes('student'));
});
test('the checklist keeps its order, and marks as urgent only what has little time left', () => {
  const v = reqsView(state(), D); assert.deepEqual(ids(v.rows), ['crim', 'pr', 'exp', 'ccc', 'saw', 'sp']); assert.ok(v.rows.every((i) => !i.urgent)); assert.match(v.rows[4].sub, /other one is due by /); assert.match(v.papers.text, /^Finish either of these two papers by /);
  const y = +start.slice(0, 4), late = state({}, { start: y - 2 + '03', grad: D.next, credit: { units: 71 } }), w = reqsView(late, D);
  assert.ok(w.rows.find((i) => i.id === 'pr').urgent);
});
test('the number still to plan is the number of open lines, and a passed deadline waits for the finished terms', () => {
  const y = +start.slice(0, 4), third = { start: y - 2 + '03', grad: D.next }, plan = Object.fromEntries([`${y - 1}01`, `${y - 1}03`, `${y}01`, `${y}03`].map((t) => [t, [{ g: null, custom: 'A class', kind: 'class', u: 12 }]]));
  for (const [s, gone] of [[state({}, third), false], [state(plan, third), true], [state(), false]]) {
    const v = reqsView(s, D), saw = v.rows.find((i) => i.id === 'saw'); assert.equal(v.left.length + v.over.length, v.rows.filter((i) => ['short', 'over'].includes(i.status)).length);
    assert.equal(saw.late, gone); assert.equal(/was due/.test(saw.sub), gone); assert.equal(!!v.papers?.late, gone); if (gone) assert.match(saw.help, /Written already\? Count it or mark it as done below\. If not, ask the registrar/);
  }
});
test('a finished second term asks for a class of that term, and nothing wanted counts for it', () => {
  const y = +start.slice(0, 4), t = `${y}01`, s = state({ [t]: [{ g: null, custom: 'A graded class', kind: 'outside', u: 8 }] }, { start: `${y - 1}03`, grad: `${y + 2}01` });
  const i = reqsView(s, D).rows.find((x) => x.id === 'graded2'); assert.equal(i.term, t); assert.equal(i.lined, undefined); assert.match(i.name, /^Graded units in Spring/); assert.match(missing(i), /^Add another Spring \d+ course$/);
});
test('an open line says what is missing in a few words', () => {
  const v = reqsView(state(), D), of = (x, id) => missing(x.rows.find((i) => i.id === id));
  assert.deepEqual(v.rows.map(missing), ['One course', 'One ethics course, 2 units or more', '6 more units', 'One more course', 'One graded paper, 3 units', 'One more paper, 2 units']);
  const paper = (t, u) => state({ [t]: [{ g: null, custom: 'Paper', kind: 'research', tag: 'saw', u }] });
  assert.equal(of(reqsView(paper(at(1) + '03', 2), D), 'saw'), '1 more unit'); assert.match(of(reqsView(paper(at(3) + '01', 3), D), 'writingdeadline'), /^Planned for Spring \d+, due by August 1, /);
  assert.equal(reqsView(paper(at(1) + '03', 3), D).papers, null, 'a paper in time ends the reminder');
});
