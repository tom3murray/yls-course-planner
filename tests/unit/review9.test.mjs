// Points found by the two independent reviews of January 2, 2027.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { indexCore } from '../../site/js/lib/data.js';
import { makeRecord, record, ranWords, runsWords } from '../../site/js/lib/record.js';
import { conflict, unsureIn } from '../../site/js/lib/planops.js';
import { audit, wantedFor } from '../../site/js/lib/requirements.js';
import { useDegree } from '../../site/js/lib/degree.js';
import { migrate } from '../../site/js/lib/store.js';
import { reqsView } from '../../site/js/components/reqs.js';
import { readDegree } from '../../scripts/degree.mjs';
import { readYear } from '../../scraper/calendar.mjs';
const json = (f) => JSON.parse(readFileSync(new URL('../fixtures/' + f, import.meta.url), 'utf8')), rules = () => json('degree-rules.json'), D = indexCore(json('core.json'));
const plan = (x = {}) => migrate({ profile: { start: '202503', grad: '202801', joint: false }, interest: {}, plan: {}, sched: {}, bids: {}, prefs: {}, ...x });

test('a course gets no warning for a season that has not come since it began', () => {
  const g = D.groups.find((x) => { const r = record(x, D); return !r.fall.of && r.spring.ran; }); assert.ok(g);
  assert.equal(conflict(g.id, '202703', null, D, [], plan()), null); assert.equal(unsureIn(g.id, '202703', D, plan()).short, 'No fall since first listed here');
});
test('one chance beside a counted season is said, and not only when the course began', () => {
  const l = D.groups.filter((g) => { const r = record(g, D); return r.fall.level === 'new' && r.fall.ran && r.spring.ran && r.spring.level !== 'new'; }); assert.ok(l.length);
  for (const g of l) { assert.match(ranWords(g, D), /^Ran in the one fall since first listed here and /); assert.match(runsWords(g, D), /^Ran in the one fall since first listed here, /); }
});
test('"including this one" only when the count includes it', () => {
  const g = D.groups.find((x) => record(x, D).spring.ran > 1 && D.byTerm.get(D.next).some((o) => o.g === x.id)), then = { ...g, off: g.off.filter((o) => o.t !== D.next), record: undefined };
  assert.match(ranWords(g, D, true), /this one/); assert.doesNotMatch(ranWords(then, D, true), /this one/);
});
test('while the next list still grows, a course in it ran then, and one that is missing is not counted as absent', () => {
  const open = { ...D, covered: D.covered.filter((t) => t !== D.next) }, here = D.groups.find((x) => x.off.length === 1 && x.off[0].t === D.next && !x.was && !x.since), not = D.groups.find((x) => { const r = record(x, D).spring; return r.ran === 3 && r.of === 4 && !x.off.some((o) => o.t === D.next); });
  assert.equal(makeRecord(here, open).spring.ran, 1); assert.equal(makeRecord(not, open).spring.ran, makeRecord(not, open).spring.of);
});
test('any requirement can be dropped without breaking My plan', () => {
  try { for (const rule of ['criminal', 'professionalResponsibility', 'experiential', 'crossCultural', 'analyticWriting', 'substantialPaper', 'secondTermGraded', 'graded', 'scheduled', 'afterFirstTerm', 'terms']) {
    const f = rules(); f.dropped = [{ rule }]; const degree = readDegree(f), d = indexCore({ ...json('core.json'), degree }); useDegree(degree); for (const s of [plan(), plan({ profile: {} }), plan({ interest: { evidence: 'maybe' }, plan: { 202603: [{ g: 'torts' }] } })]) { wantedFor(s, d, audit(s, d).items); assert.ok(reqsView(s, d), rule); }
  } } finally { useDegree(readDegree(rules())); }
});
test('a number far from the known one is taken for a slip', () => { const f = rules(); f.numbers.exp.is[0].is = 60; assert.throws(() => readDegree(f), /"exp" must be a number from 3 to 13/); });
test('calendar rows for another group do not move the dates of J.D. students, and two days for one date are not believed', () => {
  const row = (a, b) => `${a} ${b}\n`, year = (extra) => readYear('Fall Term\n' + extra + row('25 Aug. Wed.', 'Fall term begins. Add/drop period begins') + row('3 Sept. Fri.', 'Add/drop period ends') + row('24-26 Nov. Wed.-Fri.', 'Thanksgiving break. No classes') + row('3 Dec. Fri.', 'Classes end') + row('8 Dec. Wed.', 'Examination period begins') + row('21 Dec. Tues.', 'Examination period ends'), 2027);
  const plain = year(''); assert.equal(plain.terms['202703']?.start, '2027-08-25', plain.notes.join());
  assert.deepEqual(year(row('20 Aug. Fri.', 'Classes begin for LL.M. students')).terms, plain.terms); assert.equal(year(row('20 Aug. Fri.', 'Classes begin')).terms['202703'], undefined);
});
