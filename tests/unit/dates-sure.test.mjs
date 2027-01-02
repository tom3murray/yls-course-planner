// A date, and the list of what is due next semester, move only for what is sure. Every requirement goes to the surest course, and each line names it with its term.
import { onDay } from '../onday.mjs';
import test from 'node:test'; import assert from 'node:assert/strict'; import { readFileSync } from 'node:fs';
import { useDates } from '../../site/js/lib/dates.js'; useDates({ certify: { 202603: '2026-08-01', 202703: '2027-08-01', 202803: '2028-08-01', 202903: '2029-08-01' } }); // as Yale's calendar gives them
import { indexCore } from '../../site/js/lib/data.js'; import { blank } from '../../site/js/lib/store.js';
import { assign, audit, clinicRule, dueNow } from '../../site/js/lib/requirements.js'; import { inTime, missing, reopened, reqsView, says } from '../../site/js/components/reqs.js'; import { ruleOf } from '../../site/js/lib/rules.js';
import { catchesOf } from '../../site/js/lib/catches.js'; import { openNeeds } from '../../site/js/lib/needs.js';
const terms = [2023, 2024, 2025, 2026].flatMap((y) => [`${y}03`, `${y + 1}01`]), X = '202701', offerings = [], groups = [];
const add = (id, o = {}, on = () => ({})) => { const off = terms.flatMap((t, k) => { const x = on(t, k); return x ? [{ id: `${t}-${id}`, t, crn: id, g: id, sec: '01', title: id, prof: ['Ann Bell'], u: 3, gm: 1, en: 'open', ev: 'Exam Required', req: [], m: [], ...o, ...x }] : []; }); offerings.push(...off); groups.push({ id, title: id, offered: off.map((o) => o.id) }); };
add('Plain'); add('Paper', { ev: 'Paper Required' }); add('Asked Paper', { ev: 'Paper Required', en: 'permission' }); add('Rare Paper', { ev: 'Paper Required' }, (t) => t === '202403' && {}); add('Wobbly Paper', { ev: 'Paper Required' }, (t, k) => ({ ev: k % 2 ? 'Paper Required' : 'Exam Required' }));
add('Culture', { req: ['ccc'] }); add('Asked Culture', { req: ['ccc'], en: 'permission' }); add('Once Culture', {}, (t) => ({ req: t === X ? ['ccc'] : [] })); add('Plain Clinic', { en: 'clinic', req: ['exp'] }); add('Culture Clinic', { en: 'clinic', req: ['exp', 'pr', 'ccc'] }); add('Ethics', { req: ['pr'] }); add('Asked Ethics', { req: ['pr'], en: 'permission' });
add('Criminal Law and Administration', { u: 4, req: ['crim'] });
const D = indexCore({ next: X, terms: terms.map((code) => ({ code, label: code, season: code.endsWith('01') ? 'spring' : 'fall', year: +code.slice(0, 4) })), offerings, groups, profs: [] });
const F2 = '202703', S2 = '202801', F3 = '202803', S3 = '202901', e = (g, tag) => ({ g, ...(tag && { tag }) }), fill = [{ g: null, custom: 'Classes', kind: 'class', u: 12 }];
const L1 = { start: '202603', grad: S3 }, L2 = { start: '202503', grad: S2 }, done2 = { 202601: fill, 202603: fill };
const mk = (plan = {}, profile = L1) => { const s = blank(); Object.assign(s.profile, profile); s.plan = structuredClone(plan); return s; }, view = (...a) => reqsView(mk(...a), D), row = (v, id) => v.rows.find((i) => i.id === id), item = (v, id) => v.items.find((i) => i.id === id);

test('a first paper that is not certain leaves the date of the second where it was', () => {
  for (const g of ['Wobbly Paper', 'Rare Paper', 'Asked Paper']) for (const [one, two] of [['saw', 'sp'], ['sp', 'saw']]) {
    const v = view({ [F2]: [e(g, one)] }), other = row(v, two), wd = item(v, 'writingdeadline'); assert.equal(wd.sure, false, g); assert.equal(other.due, 'August 1, 2028', g); assert.ok(!inTime(other, F3), g); assert.doesNotMatch(missing(other), /Spring 2029/, g);
    assert.equal(v.papers.text, `Finish one of your two papers by August 1, 2028, the other by the end of Spring 2029. ${g} is not certain to be the first.`); assert.match(ruleOf(wd).text, /by August 1, 2028\.$/); assert.equal(ruleOf(wd).why, 'Not certain'); assert.equal(ruleOf(wd).met, false);
  }
  const ok = view({ [F2]: [e('Paper', 'saw')] }); assert.ok(inTime(row(ok, 'sp'), F3), 'a sure one frees the other'); assert.match(row(ok, 'sp').sub, /^Due by the end of Spring 2029, once your first paper is done by August 1, 2028$/); assert.match(ruleOf(item(ok, 'writingdeadline')).text, /by August 1, 2028\.$/); assert.ok(['', 'If the professor agrees'].includes(ruleOf(item(ok, 'writingdeadline')).why));
  const second = view({ [F2]: [e('Asked Paper', 'saw')], [S2]: [e('Paper', 'sp')] }); assert.equal(item(second, 'writingdeadline').sure, true, 'either of the two can be the first'); assert.equal(second.papers.text, 'Finish one of your two papers by August 1, 2028, the other by the end of Spring 2029.', 'the dates stay until one paper is done');
});
test('the first paper stays due next semester until it is sure, and a term away brings its date nearer', onDay('2027-01-01', () => {
  const now = (plan, p = L2) => dueNow(mk({ ...done2, ...plan }, p), D).items.map((i) => i.id); assert.deepEqual(now({}), ['writingdeadline']); assert.deepEqual(now({ [X]: [e('Asked Paper', 'saw')] }), ['writingdeadline']); assert.deepEqual(now({ [X]: [e('Paper', 'saw')] }), []);
  const s = mk({ ...done2, [X]: [e('Asked Paper', 'saw')] }, L2), v = reqsView(s, D); assert.deepEqual(v.now.rows.map((i) => i.id), ['saw', 'sp']); assert.match(openNeeds(s, D).map((x) => x.before + (x.text ?? '')).join(''), /^Finish one of your two papers by August 1, 2027\./);
  assert.deepEqual(now({}, { start: '202503', grad: F3 }), [], 'Fall 2027 is still ahead'); assert.deepEqual(now({}, { start: '202503', grad: F3, away: [F2] }).concat(reqsView(mk(done2, { start: '202503', grad: F3, away: [F2] }), D).now ? ['said'] : []), reqsView(mk(done2, { start: '202503', grad: F3, away: [F2] }), D).items.find((i) => i.id === 'writingdeadline').pen <= S2 ? ['writingdeadline', 'said'] : []);
}));
test('the list for next semester never holds what can wait or is planned for later', () => {
  for (const profile of [L1, L2, { start: '202403', grad: X }, { ...L1, transfer: true }, { ...L2, away: [F2] }]) for (const plan of [{}, { [F2]: [e('Criminal Law and Administration'), e('Culture'), e('Paper', 'saw')] }, { [X]: [e('Plain Clinic')], [F2]: [e('Culture'), e('Paper', 'sp')] }]) {
    const v = view({ ...(profile.start < '202603' ? done2 : {}), ...plan }, profile); for (const i of v.now?.rows ?? []) { assert.ok(!['crim', 'torts', 'pr', 'exp'].includes(i.id), i.id); assert.ok(i.status === 'short' || i.id === 'graded2' || i.courses.some((c) => c.on && c.term === X), `${i.id}: ${says(i)}`); }
  }
  const v = view({ [F2]: [e('Criminal Law and Administration')] }); assert.equal(says(row(v, 'crim')), 'Planned: Criminal Law and Administration, Fall 2027');
});
test('each requirement goes to the surest course', () => {
  const on = (plan, id) => row(view(plan), id).courses.filter((c) => c.on).map((c) => c.title), why = (plan, id) => row(view(plan), id).courses.find((c) => !c.on)?.why;
  assert.deepEqual(on({ [F2]: [e('Culture Clinic')], [S2]: [e('Culture')] }, 'ccc'), ['Culture'], 'a clinic one may not get into'); assert.equal(why({ [F2]: [e('Culture Clinic')], [S2]: [e('Culture')] }, 'ccc'), 'May need an application, so Culture counts instead');
  assert.deepEqual(on({ [F2]: [e('Asked Culture')], [S2]: [e('Culture')] }, 'ccc'), ['Culture']); assert.deepEqual(on({ [F2]: [e('Once Culture')], [S2]: [e('Culture')] }, 'ccc'), ['Culture']); assert.deepEqual(on({ [F2]: [e('Asked Ethics')], [S2]: [e('Ethics')] }, 'pr'), ['Ethics']);
  const late = view({ [F2]: [e('Plain Clinic')], [S2]: [e('Culture')] }); assert.equal(row(late, 'ccc').status, 'short', 'a clinic that does not supply it still sets the date'); assert.equal(says(row(late, 'ccc')), 'Culture, Spring 2028, is too late. Due by your first clinic in Fall 2027');
  assert.equal(row(view({ [F2]: [e('Culture Clinic')], [S2]: [e('Plain Clinic')], [F3]: [e('Culture')] }), 'ccc').courses.find((c) => c.on).title, 'Culture Clinic', 'too late if the first one falls through');
  const x = (id, req, term = F2) => ({ id, req, u: 3, term }), sure = x('sure', ['pr', 'exp']), weak = x('weak', ['pr']), six = x('six', ['exp']); six.u = 6;
  assert.equal(assign([weak, sure, six], X).get(sure), 'exp'); assert.equal(assign([weak, sure, six], X, { weak: (y) => y === weak }).get(sure), 'pr', 'ethics rests on the course that is certain when the units allow it');
});
test('every line that rests on a course names it with its term', () => {
  const v = view({ [F2]: [e('Culture Clinic'), e('Wobbly Paper', 'saw')], [S2]: [e('Asked Ethics'), e('Plain Clinic')] });
  for (const i of v.rows.filter((i) => i.id !== 'graded')) for (const c of i.courses?.filter((c) => c.on).slice(0, 1) ?? []) { assert.ok(says(i).includes(c.title), says(i)); assert.match(says(i), /(Spring|Fall) 20\d\d/, i.id); }
  assert.match(says(row(view({ [S2]: [e('Plain Clinic')] }), 'exp')), /^\d more units? of hands-on work\. So far /);
});
test('what a dropped course takes with it is said as such, and a date only when it is new', () => {
  const items = (plan) => view(plan).items, met = { [F2]: [e('Culture'), e('Plain Clinic')] };
  assert.match(reopened(items(met), items({ [F2]: [e('Plain Clinic')] })), /^No longer met: Cross-cultural competency\. It is due by your first clinic in Fall 2027\.$/);
  assert.equal(reopened(items({ [S2]: [e('Culture')] }), items({ [S2]: [e('Culture')], [F2]: [e('Plain Clinic')] })), 'Culture, Spring 2028, is too late. Due by your first clinic in Fall 2027.');
  assert.match(reopened(items({}), items({ [F2]: [e('Plain Clinic')] })), /^Cross-cultural competency is due by your first clinic in Fall 2027\.$/);
  assert.match(reopened(items({ [F2]: [e('Paper', 'saw')], [F3]: [e('Paper', 'sp')] }), items({ [F3]: [e('Paper', 'sp')] })), /^No longer met: Supervised Analytic Writing\. The paper you have left, in Fall 2028, is too late to be your first\. That one is due by August 1, 2028\.$/);
});
test('the rule that a first clinic brings is said before it is added', () => {
  const rule = (plan, g = 'Plain Clinic', t = F2, p = L1) => clinicRule([g], t, mk(plan, p), D), text = 'First clinic: take a cross-cultural course by the same term';
  assert.equal(rule({}), text); assert.equal(rule({ [S2]: [e('Culture')] }), text, 'a later course does not help'); assert.equal(rule({ [F2]: [e('Culture')] }), ''); assert.equal(rule({ [X]: [e('Plain Clinic')] }), '', 'not the first'); assert.equal(rule({}, 'Culture Clinic'), ''); assert.equal(rule({}, 'Plain'), ''); assert.equal(rule({}, 'Plain Clinic', F2, { ...L1, credit: { ccc: true } }), '');
  const before = mk(), after = mk({ [F2]: [e('Plain Clinic')] }); assert.equal(audit(before, D).items.find((i) => i.id === 'ccc').by, undefined); assert.equal(audit(after, D).items.find((i) => i.id === 'ccc').by, F2, 'and is what the checklist then says');
  assert.ok(catchesOf(D.offering.get(`${X}-Plain Clinic`), { D, state: mk() }).some((x) => x.text === text), 'the classes of next semester say it on every page');
});
