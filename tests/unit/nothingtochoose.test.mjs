// Who has nothing to choose next term (idle in lib/store.js), what "What did you take" puts on top, a transfer's finished terms, and a yearlong class that goes on.
import './known.mjs'; import { onDay } from '../onday.mjs';
import test from 'node:test'; import assert from 'node:assert/strict'; import { readFileSync } from 'node:fs';
import { indexCore } from '../../site/js/lib/data.js'; import * as S from '../../site/js/lib/store.js'; import { openNeeds } from '../../site/js/lib/needs.js'; import { usual } from '../../site/js/components/took.js'; import { useSizes } from '../../site/js/lib/sizes.js';
import { audit } from '../../site/js/lib/requirements.js'; import { reqsView } from '../../site/js/components/reqs.js'; import { standing } from '../../site/js/lib/suggest.js'; import { termLoad } from '../../site/js/lib/rules.js';
const read = (f) => JSON.parse(readFileSync(new URL('../fixtures/' + f, import.meta.url), 'utf8')), D = indexCore(read('core.json')), X = D.next, sizes = read('enrollment.json').terms; S.useCatalog(D);
const me = (profile, more = {}) => S.migrate({ v: 1, profile, ...more }), text = (l) => l.map((x) => x.before + (x.text ?? '')).join('');

test('first term, away, graduated, not started yet: one sentence each, and nothing else is asked of them', onDay('2027-01-01', () => {
  const says = (s) => { const x = S.idle(s, X); assert.deepEqual(openNeeds(s, D), x, 'the line on the Schedule page is that sentence alone'); return text(x); }, gone = { start: '202503', grad: '202803' };
  assert.equal(says(me({ start: X, grad: '202903' })), 'My plan says Spring 2027 is your first term. YLS chooses your classes for it.');
  assert.equal(says(me({ ...gone, away: [X] })), 'My plan says you are away in Spring 2027.'); assert.equal(says(me({ start: '202303', grad: '202601' })), 'My plan says you graduated in Spring 2026.');
  assert.equal(says(me({ start: '202703', grad: '203001' })), 'My plan says you start in Fall 2027.'); assert.equal(says(me({ ...gone }, { plan: { [X]: [{ g: null, custom: 'Semester at another law school', kind: 'visit', u: 12 }] } })), 'My plan says you are at another law school in Spring 2027.');
  assert.match(text(S.idle(me({ start: '202303', grad: X }), '202703')), /you graduate in Spring 2027\./, 'not over yet');
}));
test('everyone else chooses: a 1L for spring, a transfer in the first term here, the last term, and who has not said their year', () => {
  for (const p of [{ start: '202603', grad: '202901' }, { start: X, grad: '202803', transfer: true }, { start: '202403', grad: X }, { start: '202503', grad: '202803', away: ['202703'] }, {}]) assert.equal(S.idle(me(p), X), null, JSON.stringify(p));
});
test('what was taken: without the class sizes of the term nothing is called common or large, and Criminal Law still leads', () => {
  const t = '202601', s = me({ start: '202503', grad: '202801' }), pool = [...D.byTerm.get(t)], top = (x) => usual(t, { D, state: x, pool }), crim = (o) => /^Criminal Law and Administration/.test(o.title), two = me({ start: '202403', grad: '202701' });
  useSizes(sizes); let x = top(s); assert.equal(x.heading, 'Common in the first-year spring'); assert.ok(crim(x.top[0]) && x.top.length > 5); assert.equal(top(two).heading, 'Largest classes that term');
  const { [t]: _, ...rest } = sizes; useSizes(rest); x = top(s); assert.equal(x.heading, ''); assert.ok(x.top.length && x.top.every(crim)); assert.deepEqual(top(two), { top: [], heading: '' }); useSizes(null); assert.equal(top(s).heading, '', 'while they are loading');
});
test('a transfer with an empty finished term is asked for it, whatever the first law school gave, and hears no alarm', onDay('2027-01-01', () => {
  for (const credit of [{ units: 28 }, {}]) { const s = me({ start: '202603', grad: '202801', transfer: true, credit }), a = audit(s, D), v = reqsView(s, D);
    assert.deepEqual(a.blank, ['202603']); assert.equal(a.headline.text, 'Add what you took in Fall 2026 to see where you stand.'); assert.doesNotMatch(JSON.stringify(v), /terms you have left/); assert.ok(standing(s, D).unknown); assert.match(a.terms[0].warnings.join(), /No courses entered for Fall 2026/); }
  const thin = me({ start: '202603', grad: '202801', transfer: true, credit: { units: 28 } }, { plan: { 202603: [{ g: 'evidence' }] } }); assert.deepEqual(audit(thin, D).blank, []); assert.match(termLoad(thin, D, audit(thin, D).terms).list.join(), /Fall 2026: 4 units/, 'their list of that term is judged too');
  assert.deepEqual(audit(me({ start: '202503', grad: '202801', credit: { units: 45 } }), D).blank, [], 'the running total of anyone else covers their terms');
}));
test('a yearlong class begun in the fall is named on the schedule of the spring until its second term is there', () => {
  const mh = 'mental-health-justice-clinic', plan = { 202603: [{ g: mh }, { g: mh + '-fieldwork' }] }, p = { start: '202503', grad: '202801' }, line = (x) => text(openNeeds(x, D)), crn = (g) => D.byTerm.get(X).find((o) => o.g === g).crn;
  const s = me(p, { plan }); assert.match(line(s), /^Mental Health Justice Clinic is yearlong\. Add its second term, Spring 2027\. /);
  assert.match(line(me(p, { plan: { 202603: [...plan[202603], { g: 'employment-and-labor-law' }] } })), /^Mental Health Justice Clinic and Employment and Labor Law are yearlong\. Add their second term, Spring 2027\./);
  assert.doesNotMatch(line(me(p, { plan, sched: { [X]: { active: 0, list: [{ name: 'A', picks: [crn(mh), crn(mh + '-fieldwork')] }] } } })), /yearlong/); assert.doesNotMatch(line(me({ ...p, away: [X] }, { plan })), /yearlong/);
});
