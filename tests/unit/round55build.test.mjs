// Round 55: the builder and the Schedule page give one answer. Counts of papers, and what is left after a schedule is cleared.
import test from 'node:test'; import assert from 'node:assert/strict'; import { readFileSync } from 'node:fs';
import { indexCore } from '../../site/js/lib/data.js'; import * as S from '../../site/js/lib/store.js'; import * as R from '../../site/js/lib/results.js'; import { build } from '../../site/js/lib/suggest.js'; import { workLine } from '../../site/js/lib/exams.js'; import { worksOfTerm } from '../../site/js/lib/usual.js';
import { conflicts, clashesWith, examIssues } from '../../site/js/lib/schedule.js';
const D = indexCore(JSON.parse(readFileSync(new URL('../fixtures/core.json', import.meta.url)))), T = D.next, now = D.byTerm.get(T), of = (c) => D.offering.get(`${T}-${c}`); S.useCatalog(D);
const plain = now.filter((o) => o.en !== 'clinic' && !o.hid && !o.yl && !o.req.includes('first') && o.m.length && o.u >= 2), meets = (a, b) => conflicts([a, b]).length || examIssues([a, b]).some((e) => e.k === 'overlap');
let seed = 55; const rnd = (k) => (seed = (seed * 16807) % 2147483647) % k, week = (from, units) => { const l = [...from]; for (let i = 0; i < 90 && l.reduce((n, o) => n + o.u, 0) < units; i++) { const o = plain[rnd(plain.length)]; if (!l.some((x) => x.g === o.g || meets(x, o))) l.push(o); } return l; };
const student = (l, more = {}) => S.migrate({ v: 1, profile: { start: '202603', grad: '202901' }, plan: {}, sched: { [T]: { active: 0, list: [{ name: 'A', picks: l.map((o) => o.crn) }, { name: 'B', picks: [] }, { name: 'C', picks: [] }] } }, ...more });

test('papers are counted alike on the cards of the builder, the Schedule page and My plan: 600 random weeks, and every schedule built', () => {
  let papers = 0; const same = (l, write) => { const a = workLine(l, true, write), b = worksOfTerm(l.map((o) => ({ g: o.g, crn: o.crn })), T, D, write), bare = (t) => t.replace(/^No exams(, )?/, '').replace(/ \(.*?\)/, ''); papers += /paper/.test(a); assert.equal(bare(a), b, l.map((o) => `${o.title}: ${o.ev}`).join()); };
  for (let i = 0; i < 600; i++) { const l = week([], 8 + rnd(8)); same(l, l.filter((o) => /paper option/i.test(o.ev) && rnd(2)).map((o) => o.crn)); }
  for (const seen = []; seen.length < 20;) { const { r } = build({ D, state: student([]), seen }); seen.push(r); same(r.crns.map(of)); }
  assert.ok(papers > 300, papers); for (const f of ['suggest', 'seats']) { const t = readFileSync(new URL(`../../site/js/components/${f}.js`, import.meta.url), 'utf8'); for (const [, arg] of t.matchAll(/work(?:Count|Line)\(\w+, ([^,]+),/g)) assert.match(arg, /^true/, `${f}.js counts the papers too`); }
});
test('clearing a schedule takes the answers that taking off each class would take, and "Waitlisted" stays', () => {
  const [a, b, c, d] = week([], 16), s = student([a, b, c]); s.sched[T].list[1].picks = [b.crn]; for (const [o, v] of [[a, 'wait'], [b, 'in'], [c, 'out']]) R.setResult(s, D, o, v); R.setResult(s, D, d, 'in');
  R.cleared(s, T, 0); assert.deepEqual(s.sched[T].list[0].picks, []); assert.equal(s.sched[T].list[0].out, undefined); assert.deepEqual(s.bids[T].status, { [a.crn]: 'wait', [b.crn]: 'in' }, 'in the other schedule one is still in'); R.cleared(s, T, 1); assert.deepEqual(s.bids[T].status, { [a.crn]: 'wait' });
});
