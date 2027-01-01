// Statements first-time students found to be wrong, each against the real catalog.
import test from 'node:test'; import assert from 'node:assert/strict'; import { readFileSync } from 'node:fs';
import { indexCore } from '../../site/js/lib/data.js'; import { audit, tooFew } from '../../site/js/lib/requirements.js'; import { termLoad } from '../../site/js/lib/rules.js'; import { weeklyPapers } from '../../site/js/lib/says.js'; import { coursesOf } from '../../site/js/views/profs.js'; import { worksOfTerm } from '../../site/js/lib/usual.js'; import { usualLine } from '../../site/js/components/coursepane.js';
const D = indexCore(JSON.parse(readFileSync(new URL('../fixtures/core.json', import.meta.url)))), blank = { v: 1, profile: { start: '202603', grad: '202901' }, plan: {}, sched: {}, bids: {} };

test('a paper over both terms of a yearlong course counts with the units of both, whichever half carries the mark', () => {
  const g = 'race-inequality-and-the-law-directed-research'; for (const [a, b] of [[2, 3], [3, 2]]) for (const half of [0, 1]) {
    const e = [{ g, u: a }, { g, u: b }]; e[half].tag = 'saw'; const s = { ...blank, plan: { 202703: [e[0]], 202801: [e[1]] } }, i = audit(s, D).items.find((x) => x.id === 'saw');
    assert.notEqual(i.status, 'short', `${a} and ${b} units, mark on ${half}: ${i.text}`); assert.equal(tooFew(e[half], half ? '202801' : '202703', s, D), '');
  }
});
test('units without a confirmed seat are not spoken of as held', () => {
  const o = D.byTerm.get(D.next).filter((x) => x.en === 'open' && x.u === 4).slice(0, 2), s = { ...blank, sched: { [D.next]: { active: 0, list: [{ name: 'A', picks: o.map((x) => x.crn) }] } }, bids: { [D.next]: { order: [], status: { [o[0].crn]: 'in' } } } }, a = audit(s, D);
  const line = termLoad(s, D, a.terms, a.units).list.find((x) => x.startsWith('Spring 2027')); assert.match(line, /units if you get every class, \d more needed/);
});
test('weekly response papers are not called one paper with a due date', () => { assert.equal(weeklyPapers('Evaluation based on attendance, participation, and weekly response papers.'), true); assert.equal(weeklyPapers('Students write weekly response papers and a final paper.'), false); assert.equal(weeklyPapers('A paper is required.'), false); });
test('a professor who teaches only the advanced clinic next semester is listed with that one', () => {
  const p = D.profs.find((x) => x.name === 'James Forman'), now = coursesOf(p, D).filter((x) => x.now.length).map((x) => x.title); assert.ok(now.includes('Advanced Access to Law School'), now.join('; ')); assert.ok(!now.includes('Access to Law School'));
});
test('a paper written in a class with an exam is counted beside the exam', () => {
  const e = { g: 'constitutional-law-at-the-supreme-court' }; assert.equal(worksOfTerm([e], '202901', D), '1 exam'); assert.equal(worksOfTerm([{ ...e, tag: 'sp' }], '202901', D), '1 exam, 1 paper');
});
test('a course whose latest class has a paper is not summed up as having none', () => { assert.match(usualLine(D.group.get('constitutional-litigation-seminar'), D), /paper/); assert.doesNotMatch(usualLine(D.group.get('constitutional-litigation-seminar'), D), /no exam or paper/); });
