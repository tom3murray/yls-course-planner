// A term away, units of electives not chosen yet, and the notice at the moment a limit breaks: one answer from every page.
import test from 'node:test'; import assert from 'node:assert/strict'; import { readFile } from 'node:fs/promises';
let raw = null; Object.defineProperty(globalThis, 'localStorage', { configurable: true, value: { getItem: () => raw, setItem: (k, v) => { raw = v; } } }); globalThis.dispatchEvent ??= () => true;
const { indexCore } = await import('../../site/js/lib/data.js'); const S = await import('../../site/js/lib/store.js'); const N = await import('../../site/js/lib/nextterm.js'); const P = await import('../../site/js/lib/planops.js');
const { addPlan, setActivePlan } = await import('../../site/js/lib/plans.js'); const { saveDates } = await import('../../site/js/components/dates.js'); const { reopened, reqsView } = await import('../../site/js/components/reqs.js'); const { ownMatches, runsInto, UNDECIDED } = await import('../../site/js/lib/own.js'); const { summary } = await import('../../site/js/components/reqs.js'); const { audit, tagFor } = await import('../../site/js/lib/requirements.js'); const { creditFail } = await import('../../site/js/lib/rules.js'); const { countsAs, shownNotes } = await import('../../site/js/lib/plannotes.js'); const { cleanPlan } = await import('../../site/js/lib/share.js');
const D = indexCore(JSON.parse(await readFile(new URL('../fixtures/core.json', import.meta.url), 'utf8'))), LATER = [1, 2, 3, 4].map((n) => P.addTerms(D.next, n)), [A, , C] = LATER;
const START = P.classChoices(D.next)[0], own = (u, kind, custom = kind) => ({ g: null, custom, kind, u }), hold = (u) => own(u, 'class', UNDECIDED), me = (plan = {}) => ({ ...S.blank(), profile: { start: START.start, grad: START.grad, joint: false }, plan });
const begin = (plan) => { S.replaceAll(me(plan)); S.useCatalog(D); }, units = (t) => P.totalUnits(S.get().plan[t], t, D), items = (s) => reqsView(s, D).items, says = (a, b) => reopened(items(me(a)), items(me(b)));

test('whatever is added to a later term takes its units from the electives, and two of them are one', () => {
  for (const add of [{ g: 'evidence' }, own(3, 'research'), own(12, 'field')]) { begin({ [A]: [hold(14)] }); S.update('plan', (s) => N.edit(s, A, D, (l) => { l.push(add); })); assert.equal(units(A), 14, JSON.stringify(add)); }
  begin({ [A]: [hold(4)] }); S.update('plan', (s) => N.edit(s, A, D, (l) => { l.push(own(12, 'field')); })); assert.deepEqual(S.get().plan[A].map((e) => e.custom), ['field'], 'nothing is left of them');
  begin({ [A]: [hold(5), { g: 'evidence' }] }); S.update('plan', (s) => N.edit(s, A, D, (l) => { l.push(hold(3)); })); assert.deepEqual(S.get().plan[A].filter((e) => !e.g).map((e) => e.u), [8]);
  S.update('plan', (s) => N.edit(s, A, D, (l) => { l[0].u = 6; })); assert.equal(S.get().plan[A][0].u, 6, 'the student can change them'); S.update('plan', (s) => N.edit(s, A, D, (l) => { l.splice(1, 1); })); assert.equal(S.get().plan[A][0].u, 6, 'taking a class out leaves them');
});
test('electives not chosen yet count no more once their term is next', () => {
  const s = me({ [D.next]: [hold(14), own(1, 'student')] }); assert.deepEqual(P.effectiveTerm(s, D.next, D).entries.map((e) => e.custom), ['student']);
});
test('a term away: what stood there waits in Want to take, yearlong courses in one piece, and Undo brings all back', () => {
  const g = D.groups.find((x) => x.yl && !P.halfOf(x.id, D) && (x.yl.from ?? 'fall') === (C.endsWith('03') ? 'fall' : 'spring')); begin({ [C]: [{ g: 'evidence' }, hold(6)] });
  if (g) S.update('plan', P.together(D, (s) => N.edit(s, C, D, (l) => { l.push({ g: g.id, start: 1 }); }), N.edit)); const was = structuredClone(S.get().plan);
  const undo = saveDates({ D, store: S }, { start: START.start, grad: P.addTerms(START.grad, 1), away: [C] }), s = S.get(), room = P.roomOf(s, D).map((e) => e.g ?? e.custom);
  assert.ok(room.includes('evidence')); assert.ok(!room.includes(UNDECIDED)); if (g) { assert.equal(room.filter((x) => x === g.id).length, 1); assert.ok(!Object.entries(s.plan).some(([t, l]) => t > D.next && l.some((e) => e.g === g.id))); }
  assert.equal(items(s).find((i) => i.id === 'terms').planned + items(s).find((i) => i.id === 'terms').have, 6); undo(); assert.deepEqual(S.get().plan, was); assert.equal(P.roomOf(S.get(), D).length, 0);
});
test('a search for a term away leads to it', () => { for (const q of ['another law school', 'semester away', 'term away', 'away', 'abroad', 'study abroad', 'leave of absence']) assert.deepEqual(ownMatches(q).map((x) => x.kind), ['away'], q); });
test('a term at another law school: on time, twelve units, only if the dean agrees, and Undo or a leave takes it back', () => {
  begin({ [C]: [{ g: 'evidence' }, hold(6)] }); const was = structuredClone(S.get()), dates = { start: START.start, grad: START.grad, joint: false, transfer: false };
  const undo = saveDates({ D, store: S }, { ...dates, away: [], visits: [C] }), s = S.get(), v = reqsView(s, D), by = (id) => v.items.find((i) => i.id === id); assert.equal(s.profile.visits, undefined, 'the plan holds it, not the profile');
  assert.deepEqual(s.plan[C], [own(12, 'visit', P.KINDS.visit)]); assert.ok(P.roomOf(s, D).some((e) => e.g === 'evidence')); assert.equal(P.isHere(s, C), false); assert.equal(by('terms').have + by('terms').planned, 6, 'one year elsewhere counts'); assert.equal(by('visit').planned, 12);
  assert.equal(by('graded').cf, 12, 'nobody knows yet how it is graded'); assert.match(creditFail(by('graded')).long, /We do not know how Semester at another law school will be graded, so we count it as credit\/fail/); assert.ok(!by('classroom').courses.some((c) => c.on && c.term === C));
  assert.deepEqual(shownNotes(s.plan[C][0], C, s, D), [{ text: 'Counts only if the dean agrees' }]); assert.deepEqual(cleanPlan(s.plan)[C], s.plan[C].map(({ g, ...e }) => e), 'a link and a backup keep it');
  saveDates({ D, store: S }, { ...dates, grad: P.addTerms(START.grad, 1), away: [C], visits: [] }); assert.ok(!S.get().plan[C]?.length); assert.ok(!P.roomOf(S.get(), D).some((e) => e.kind === 'visit')); S.replaceAll(s); undo(); assert.deepEqual(S.get().plan[C], was.plan[C]);
});
test('the limits of a term elsewhere hold in the plan: 24 units, one year, no courses here beside it, no paper', () => {
  const visit = (u = 12, x) => ({ ...own(u, 'visit'), ...x }), at = (plan, t) => audit(me(plan), D).terms.find((x) => x.code === t).warnings.join(' '), item = (plan, id) => audit(me(plan), D).items.find((i) => i.id === id);
  assert.equal(at({ [A]: [visit()] }, A), ''); assert.match(at({ [A]: [visit(), { g: 'evidence' }] }, A), /cannot be enrolled here and at another school/); const three = { [A]: [visit()], [LATER[1]]: [visit()], [C]: [visit()] };
  assert.equal(item(three, 'visit').status, 'over'); assert.match(at(three, C), /Only one year/); assert.equal(at(three, LATER[1]), ''); assert.equal(item(three, 'terms').status, 'short');
  assert.equal(item({ [A]: [visit(12, { tag: 'saw' })] }, 'saw').status, 'short'); assert.match(item({ [A]: [visit(12, { tag: 'saw' })] }, 'saw').courses[0].why, /another law school cannot count/);
});
test('the limits of a course outside the Law School hold in the plan as in its form: one a term, and neither paper', () => {
  const e = own(12, 'outside'), t = audit(me({ [C]: [e] }), D).terms.find((x) => x.code === C).warnings; assert.match(t.join(), /^12 units are more than one course/); assert.ok(runsInto(e, C, me(), D).some((w) => t.includes(w)), 'said in the form too');
  assert.doesNotMatch(audit(me({ [C]: [own(4, 'outside')] }), D).terms.find((x) => x.code === C).warnings.join(), /one course/);
  for (const kind of ['outside', 'language', 'group', 'student', 'visit']) for (const tag of ['saw', 'sp']) { const x = { ...own(3, kind), tag }; assert.equal(tagFor(x), undefined, kind); assert.equal(countsAs(x), ''); assert.equal(items(me({ [C]: [x] })).find((i) => i.id === tag).status, 'short'); }
  assert.equal(countsAs({ ...own(3, 'research'), tag: 'saw' }), 'Marked as Supervised Analytic Writing'); assert.equal(countsAs({ g: 'evidence', tag: 'sp' }), 'Marked as Substantial Paper');
});
test('a plan that is complete but for the dean says so', () => {
  const u = { need: 83, have: 17, planned: 66 }; assert.equal(summary({ units: u, open: [], rest: [], visit: '202803' }), 'All planned, but Fall 2028 needs the dean’s permission');
});
test('the window of credit/fail units names the classes where one may choose, and a graded paper is none', () => {
  const g = reqsView(me({ [C]: [{ ...own(3, 'research', 'My SAW'), tag: 'saw' }, own(2, 'research', 'On tariffs')] }), D).items.find((i) => i.id === 'graded'); assert.match(creditFail(g).long, /You have not marked On tariffs graded or credit\/fail yet, so we count it as credit\/fail\./); assert.doesNotMatch(creditFail(g).long, /My SAW/);
});
test('a change that breaks the credit/fail allowance or a limit says so, once, and only then', () => {
  const field = (u) => ({ [C]: [own(u, 'field')] }); assert.doesNotMatch(says(field(3), field(15)), /credit\/fail/); assert.match(says(field(12), field(16)), /1 credit\/fail unit too many\. At least 51 units must be graded\./);
  assert.match(says(field(16), { ...field(16), [A]: [own(2, 'reading')] }), /3 credit\/fail units too many/); assert.doesNotMatch(says(field(17), field(16)), /credit\/fail/, 'better than before');
  assert.match(says({ [A]: [own(4, 'group')] }, { [A]: [own(5, 'group')] }), /Only 4 count toward the 83/); assert.doesNotMatch(says({ [A]: [own(5, 'group')] }, { [A]: [own(5, 'group'), { g: 'evidence' }] }), /Only 4 count/);
});
const START_STATE = { profile: { start: '202603', grad: '202901' }, plan: {}, sched: {}, interest: {}, bids: {}, prefs: {} };
test('a course over two terms is not started right before a term away without a word', () => {
  const g = D.groups.find((x) => x.yl && !x.yl.from && P.conflict(x.id, '202801', null, D, [], { ...START_STATE }) === null); assert.ok(g);
  assert.match(P.conflict(g.id, '202801', null, D, [], { ...START_STATE, profile: { ...START_STATE.profile, away: ['202803'] } }).short, /^You are away in Fall 2028$/);
});
test('a term away leaves a yearlong course alone that starts next semester, in every version of the plan, and Undo works', () => {
  const g = D.groups.find((x) => x.yl?.from === (D.next.endsWith('03') ? 'fall' : 'spring') && D.offerings.some((o) => o.t === D.next && o.g === x.id)), crn = D.offerings.find((o) => o.t === D.next && o.g === g.id).crn;
  begin({ [A]: [{ g: 'evidence' }] }); S.update('schedule', P.together(D, (s) => N.edit(s, D.next, D, (l) => { l.push({ g: g.id, crn, start: 1 }); }), N.edit)); const was = structuredClone(S.get()), has = (t) => N.entriesOf(S.get(), t, D).some((e) => e.g === g.id); assert.ok(has(D.next) && has(A));
  const undo = saveDates({ D, store: S }, { start: START.start, grad: P.addTerms(START.grad, 1), away: [A] }); assert.ok(has(D.next), 'the seat stays'); assert.ok(S.get().plan[A].some((e) => e.g === g.id)); assert.ok(!S.get().plan[A].some((e) => e.g === 'evidence')); assert.ok(!P.roomOf(S.get(), D).some((e) => e.g === g.id));
  undo(); assert.deepEqual(S.get().plan, was.plan); assert.deepEqual(S.get().sched, was.sched);
  addPlan('Plan B'); const b = structuredClone(S.get()); saveDates({ D, store: S }, { start: START.start, grad: P.addTerms(START.grad, 1), away: [A] }); assert.ok(has(D.next)); setActivePlan(0); assert.ok(has(D.next) && has(A), 'the other version keeps both terms'); assert.ok(S.get().plan[A].some((e) => e.g === 'evidence')); setActivePlan(1); assert.ok(has(D.next)); assert.ok(b.plan[A].length);
});
