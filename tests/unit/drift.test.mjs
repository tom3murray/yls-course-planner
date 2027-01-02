// What a plan, a list and the news say once the calendar has moved on.
import './known.mjs'; import test from 'node:test'; import assert from 'node:assert/strict';
let raw = null, at = null; Object.defineProperty(globalThis, 'localStorage', { configurable: true, value: { getItem: (k) => (k === 'yls-planner.v1' ? raw : k === 'yls-planner.v1.at' ? at : null), setItem: (k, v) => { if (k === 'yls-planner.v1') raw = v; if (k === 'yls-planner.v1.at') at = String(v); }, removeItem() {} } }); globalThis.dispatchEvent ??= () => true;
const lib = (f) => import('../../site/js/' + f), { indexCore } = await lib('lib/data.js'), S = await lib('lib/store.js'), P = await lib('lib/planops.js'), N = await lib('lib/nextterm.js'), { setClock } = await lib('lib/format.js'), { missingIn, useDates } = await lib('lib/dates.js'), { today } = await lib('lib/copied.js'), { nameAll } = await lib('lib/old.js');
const { encodeShare, decodeShare, makeBackup, readBackup } = await lib('lib/share.js'), { matcher } = await lib('lib/changes.js'), { watched, whyWords } = await lib('lib/changelist.js'), { runsWords, counted } = await lib('lib/record.js'), { dependsOn } = await lib('lib/requirements.js');
const noon = (day) => Date.parse(day + 'T17:00:00Z'), on = (day) => { setClock(0, true); setClock(noon(day), true); }, X = '202701', Y = '202703', Z = '202801', T = (code) => ({ code, label: code });
const O = (t, crn, g, x = {}) => ({ t, crn, g, title: g, prof: ['A B'], u: 3, req: [], m: [], ...x }), site = (next, off, more = {}) => indexCore({ next, terms: [...new Set([...off.map((o) => o.t), next])].sort().map(T), offerings: off, profs: [], groups: [...new Set(off.map((o) => o.g))].map((id) => ({ id, title: id, offered: off.filter((o) => o.g === id).map((o) => `${o.t}-${o.crn}`), ...more[id] })) });
const me = (x) => ({ ...S.blank(), profile: { start: '202603', grad: '202901', joint: false }, ...x }), sched = (...picks) => ({ active: 0, list: [{ name: 'A', picks }] }), names = (l) => l.map((e) => e.g ?? e.custom);
const open = (s, D, changed) => { raw = null; at = null; S.replaceAll(S.blank()); raw = JSON.stringify(s); at = changed ? String(noon(changed)) : null; S.useCatalog(D); return S.get(); };

test('what was planned for a term is a question once it has begun, whenever the plan was last changed', () => {
  const D = site(Z, [O(X, '10001', 'a'), O(Y, '10002', 'b'), O(Z, '10003', 'c')]), s = () => me({ plan: { [X]: [{ g: 'a' }, { g: null, custom: 'Journal', u: 1 }] } }), look = (x) => [names(P.effectiveTerm(x, X, D).entries), names(P.askedIn(x, X, D))]; on('2027-11-01');
  for (const d of ['2027-06-20', '2027-04-01', undefined]) { assert.deepEqual(look(open(s(), D, d)), [[], ['a', 'Journal']], String(d)); const b = readBackup(makeBackup(s(), new Date(), d ? noon(d) : 0)); assert.equal(P.askedIn(today(b.state, D), X, D).length, 2, 'a backup: ' + d); }
  const w = me({ sched: { [X]: sched('10001') }, bids: { [X]: { status: { 10001: 'wait' } } }, plan: { [X]: [{ g: 'a', crn: '10001', live: 1 }] } }); assert.deepEqual(look(open(w, D, '2027-06-20')), [[], ['a']], 'the schedule goes by its marks, whenever it was changed');
  open(s(), D); S.update('plan', (x) => N.edit(x, Y, D, (l) => l.push({ g: 'b' }))); assert.deepEqual([names(P.effectiveTerm(S.get(), Y, D).entries), P.askedIn(S.get(), Y, D)], [['b'], []], 'typed in for a finished term, it was taken');
});
test('a note written on a page with an older list, after the term was over, does not make a plan a record', () => {
  const off = [O(X, '10001', 'a'), O(Y, '10002', 'bankruptcy'), O(Z, '10003', 'c')], before = site(X, [off[0]]), after = site(Z, off); on('2027-01-10'); open(me({ plan: { [Y]: [{ g: 'bankruptcy', u: 3 }] } }), before, '2027-01-10');
  on('2028-01-15'); S.setNote('a', 'hello'); assert.ok(Math.abs(+at - noon('2028-01-15')) < 6e4); S.useCatalog(after); assert.deepEqual([names(P.effectiveTerm(S.get(), Y, after).entries), names(P.askedIn(S.get(), Y, after))], [[], ['bankruptcy']]);
});
test('a class that was canceled and left on the schedule is asked about by name, and is never taken by itself', async () => {
  const before = site(X, [O(X, '10001', 'law-of-the-moon'), O(X, '10002', 'b')]), after = site(Y, [O(X, '10002', 'b'), O(Y, '10003', 'c')]); on('2027-01-10'); open(me({}), before); S.togglePick(X, '10001'); S.togglePick(X, '10002'); S.update('bids', (s) => { s.bids[X] = { status: { 10001: 'in', 10002: 'in' } }; });
  on('2027-06-25'); S.useCatalog(after); const s = S.get(); assert.deepEqual(names(P.effectiveTerm(s, X, after).entries), ['b']); const [e] = P.askedIn(s, X, after); assert.equal(e.g, 'law-of-the-moon'); assert.ok(P.canceled(e, X, after));
  const was = globalThis.fetch; globalThis.fetch = async () => ({ ok: true, json: async () => ({}) }); try { await nameAll(after, [e.g]); } finally { globalThis.fetch = was; } assert.equal(P.titleOf(e, after), 'Law of the Moon');
  S.update('plan', (x) => N.answer(x, X, after, [e], false)); assert.deepEqual([P.askedIn(S.get(), X, after), names(P.effectiveTerm(S.get(), X, after).entries)], [[], ['b']]);
});
test('what was planned and not confirmed travels in a shared plan as just that, and an older page does not read it as taken', async () => {
  const plan = { [X]: [{ g: 'a', crn: '10001' }, { g: 'b', ask: 1 }], [Y]: [{ g: null, custom: 'Journal', u: 1, ask: 1 }] }, d = await decodeShare(await encodeShare({ kind: 'plan', start: '202603', grad: '202901', plan, on: '2027-12-30' }));
  assert.deepEqual([d.plan, d.on, d.by], [{ [X]: [{ g: 'a', crn: '10001' }, { g: 'b', ask: 1 }], [Y]: [{ u: 1, custom: 'Journal', ask: 1 }] }, '2027-12-30', undefined]);
  const text = Buffer.from((await encodeShare({ kind: 'plan', plan, by: 'Ann', room: [{ g: 'c', season: 'fall' }] })).slice(1), 'base64url'), { inflateRawSync } = await import('node:zlib'), a = JSON.parse(inflateRawSync(text)); assert.deepEqual(a[3], { [X]: [['a', '10001']] }, 'the place an older page reads'); assert.equal(a[7], 'Ann'); assert.equal(a.length, 10);
  globalThis.matchMedia ??= () => ({ matches: false }); const { readPlan } = await lib('views/shared.js'), D = site(Z, [O(X, '10001', 'a'), O(X, '10004', 'b'), O(Z, '10003', 'c')]); on('2028-01-02'); const { theirs } = readPlan(d, D); assert.deepEqual([names(P.effectiveTerm(theirs, X, D).entries), names(P.askedIn(theirs, X, D))], [['a'], ['b']]);
});
test('Compare plans shows a term that has begun when one version holds something not confirmed there', async () => {
  const { planRows } = await lib('components/compareplans.js'), D = site(Y, [O(X, '10001', 'a'), O(X, '10004', 'b'), O(Y, '10003', 'c')]); on('2027-07-15'); const s = (l) => me({ plan: { [X]: l }, sched: { [X]: { ...sched('10001'), done: 1 } } }), a = { g: 'a', crn: '10001' }, by = (...x) => planRows(x, D).find((r) => r.id === X);
  const r = by(s([a, { g: 'b', ask: 1 }]), s([a])); assert.equal(r.same, false); assert.deepEqual(r.cells.map((c) => c.items.map((x) => [x.text, x.sub])), [[['b', 'Planned, not confirmed'], ['a', '']], [['a', '']]]); assert.match(r.cells[0].lead, /^3 units/, 'it counts for nothing'); assert.equal(by(s([a]), s([a])), undefined);
});
test('a row of the record says its window', () => {
  const t = ['202303', '202401', '202403', '202501', '202503', '202601', '202603', X], D = site(X, [...t.map((c, i) => O(c, '10009' + i, 'every')), O('202503', '10005', 'once')]); on('2027-01-10');
  assert.equal(runsWords(D.group.get('every'), D), 'Every fall (4 of the last 4), every spring (4 of the last 4)'); for (const g of D.groups) assert.doesNotMatch(runsWords(g, D), /\(\d of \d\)/); assert.equal(counted(D.group.get('once').record.spring), 'Did not run in the 2 springs since first listed here');
});
test('a new section of a course already taken is no news of the schedule; a moved exam of the running term is', () => {
  const D = site(Y, [O(X, '10001', 'taken'), O(Y, '10002', 'mine'), O(Y, '10007', 'taken')]), s = me({ sched: { [X]: { ...sched('10001'), done: 1 }, [Y]: sched('10002') }, plan: { [X]: [{ g: 'taken', crn: '10001' }] }, interest: { taken: 'want' } }), e = (t, crn, g, kind, field) => ({ t, crn, g, kind, field }); on('2027-07-01'); const why = matcher(s, D);
  assert.equal(why(e(Y, '10007', 'taken', 'added')), null); assert.equal(why(e(Y, '10008', 'mine', 'added')), 'section'); assert.equal(why(e(X, '10001', 'taken', 'changed', 'exam')), 'pick'); assert.equal(why(e(X, '10009', 'taken', 'added')), null);
});
test('the seminar and the fieldwork that the catalog ties together are one clinic, under whatever names', () => {
  const c = { en: 'clinic', u: 2 }, off = (pair) => [O(Y, '10001', 'x', { ...c, title: 'Housing and Community Development: Seminar', ...(pair && { pair: ['10002'] }) }), O(Y, '10002', 'y', { ...c, title: 'Housing Clinic: Fieldwork' })], D = (pair) => site(Y, off(pair), { x: { title: 'Housing and Community Development: Seminar', no: 1 }, y: { title: 'Housing Clinic: Fieldwork', no: 2 } });
  assert.ok(P.clinicPair('x', Z, ['y'], me({}), D(false))); for (const [a, b] of [['x', 'y'], ['y', 'x']]) assert.equal(P.clinicPair(a, Z, [b], me({}), D(true)), null);
});
test('what is missing from a list goes by the date: not yet, not so far, and then it did not run', () => {
  for (const [t, days] of [[Y, [['2027-06-10', 'yet'], ['2027-07-10', 'sofar'], ['2027-09-03', 'sofar'], ['2027-09-04', 'never']]], [Z, [['2027-10-21', 'yet'], ['2027-10-22', 'sofar'], ['2028-01-26', 'sofar'], ['2028-01-27', 'never']]]]) for (const [day, want] of days) assert.equal(missingIn(t, day), want, `${t} on ${day}`);
  const say = (day) => { on(day); const D = site(Y, [O('202603', '10001', 'a'), O(Y, '10002', 'b')]), c = P.conflict('a', Y, null, D, [], me({})); assert.equal(dependsOn({ g: 'a' }, Y, me({}), D).text, c.short); return c.short; };
  assert.deepEqual(['2027-06-10', '2027-07-10', '2027-09-10'].map(say), ['Not listed yet', 'Not in the list so far', 'Did not run in Fall 2027']);
});
test('a list that nobody reads any more says nothing about the days since', () => {
  const offs = [O('202603', '10001', 'a'), O(Y, '10002', 'b')], say = (day, read) => { on(day); const D = site(Y, offs); useDates({ checkedAt: read }); return P.conflict('a', Y, null, D, [], me({})).short; };
  assert.deepEqual(['2027-06-26', '2027-09-20', '2029-03-01'].map((d) => say(d, '2027-06-12T12:00:00Z')), ['Not listed yet', 'Not listed yet', 'Not listed yet']);
  assert.equal(say('2027-09-20', '2027-09-20T12:00:00Z'), 'Did not run in Fall 2027'); useDates({});
});
test('a course that next semester does not offer adds no units there, on any page', () => {
  on('2027-07-10'); const D = site(Y, [O('202603', '10001', 'a'), O(Y, '10002', 'b')]), l = [{ g: 'a' }, { g: 'b', crn: '10002' }]; assert.equal(P.totalUnits(l, Y, D), 3); assert.equal(P.maxUnits(l, Y, D), 3);
  on('2027-06-10'); assert.equal(P.totalUnits(l, Y, D), 6, 'as long as classes are still being listed it is only not there yet');
});
test('a canceled class on the schedule is no seat: it is said once, in one way, and its units do not count', async () => {
  const { openNeeds, seatNeeds } = await lib('lib/needs.js'), D = site(X, [O(X, '10002', 'b'), O(X, '10003', 'c'), O(X, '10005', 'd')]); on('2027-01-20');
  const s = (status) => me({ sched: { [X]: sched('10001', '10002', '10003', '10005') }, bids: { [X]: { status } }, plan: { [X]: [{ g: 'moon', crn: '10001', live: 1, u: 3 }] } }), text = (x) => openNeeds(x, D).map((p) => p.before + (p.text ?? '')).join('');
  for (const status of [{}, { 10003: 'wait' }]) assert.doesNotMatch(text(s(status)), /moon|not in the list/i); assert.match(text(s({ 10003: 'wait' })), /you have 6 of at least 12 units/); assert.match(seatNeeds(s({ 10003: 'wait' }), D), /you have 6 of/);
  assert.equal(dependsOn({ g: 'moon', crn: '10001', live: 1 }, X, s({}), { ...D, group: new Map([...D.group, ['moon', { id: 'moon', off: [] }]]) }).text, 'No longer in the catalog');
});
test('a term away: the Schedule says so, and what is saved there is no part of the plan on Catalog changes', async () => {
  const { openNeeds } = await lib('lib/needs.js'), D = site(Y, [O(Y, '10002', 'b'), O(Y, '10003', 'c')]), s = (away) => me({ profile: { start: '202603', grad: '202901', away }, plan: { [Y]: [{ g: 'b' }] } }), e = { t: Y, crn: '10002', g: 'b', kind: 'added' }; on('2027-07-15');
  const see = (x) => [matcher(x, D)(e), watched(x, D).plan.length, /^My plan says you are away in Fall 2027\./.test(openNeeds(x, D).map((p) => p.before + (p.text ?? '')).join(''))]; assert.deepEqual(see(s([])), ['plan', 1, false]); assert.deepEqual(see(s([Y])), [null, 0, true]);
});
test('a first-year student who puts many electives in the first term keeps the units that the school assigns', async () => {
  const { audit } = await lib('lib/requirements.js'), six = ['a', 'b', 'c', 'd', 'e', 'f'], D = site(Y, [O(Y, '1', 'contracts', { req: ['first'], u: 4 }), ...six.map((g, i) => O(Y, String(10 + i), g))]); on('2027-07-10');
  const units = (l) => audit(me({ profile: { start: Y, grad: '203001' }, plan: { [Y]: l.map((g) => ({ g })) } }), D).items.find((i) => i.id === 'units'), all = (i) => i.have + i.planned;
  assert.deepEqual([[], six.slice(0, 2), six].map((l) => all(units(l))), [17, 17, 17]); assert.equal(all(units(['contracts', ...six.slice(0, 5)])), 19, 'a list with the assigned courses is taken as it stands');
});
test('two versions of a plan: what waits for a section next semester, and how work is graded, are differences too', async () => {
  const { planRows } = await lib('components/compareplans.js'), D = site(Y, [O(Y, '1', 'a'), O(Y, '2', 'a'), O(Y, '3', 'b')]), s = (plan) => me({ profile: { start: '202503', grad: '202901' }, plan }), same = (p, q, t) => planRows([s(p), s(q)], D).find((r) => r.id === t).same; on('2027-07-15');
  assert.deepEqual([same({ [Y]: [{ g: 'a' }] }, {}, Y), same({ [Y]: [{ g: 'a' }] }, { [Y]: [{ g: 'a' }] }, Y)], [false, true]);
  const paper = (gr) => ({ [Z]: [{ g: null, custom: 'Supervised research', kind: 'research', u: 2, ...(gr && { gr }) }] }); assert.deepEqual([same(paper('g'), paper('cf'), Z), same(paper('g'), paper('g'), Z)], [false, true]);
});
test('before bidding, who taught a course is counted over the same falls as how often it ran', async () => {
  const { recent } = await lib('lib/usual.js'), falls = ['202303', '202403', '202503', '202603', Y], off = [...falls.map((t, i) => O(t, String(i), 'a')), ...['202401', '202501', '202601', X].map((t) => O(t, '9', 'b'))], D = site(Y, off), g = D.group.get('a');
  for (const day of ['2027-06-20', '2027-09-20']) { on(day); const d = indexCore({ ...D, terms: D.terms, offerings: off, groups: [...D.group.values()].map(({ id, title }) => ({ id, title })), profs: [], next: Y }), c = d.group.get('a'); assert.deepEqual([c.record.fall.terms, recent(c, 'fall', d).map((o) => o.t)], [falls.slice(1), falls.slice(1)], day); }
});
test('a class planned after graduation does not go on the schedule', () => {
  const D = site(Z, [O(Y, '1', 'a'), O(Z, '2', 'b')]), put = (grad) => { open(me({ profile: { start: '202503', grad }, plan: { [Z]: [{ g: 'b' }] } }), D); on('2027-11-01'); S.update('plan', (x) => N.settle(x, D)); return S.get().sched[Z]?.list?.flatMap((l) => l.picks) ?? []; };
  assert.deepEqual([put('202801'), put('202703')], [['2'], []]);
});
test('going back after a switch of versions brings back what the other version planned for next semester', async () => {
  const V = await lib('lib/plans.js'), before = site(X, [O(X, '10001', 'x')]), D = site(Y, [O(X, '10001', 'x'), O(Y, '10002', 'a'), O(Y, '10003', 'b')]), g = () => (S.get().plan[Y] ?? []).map((e) => e.g), want = () => P.roomOf(S.get(), D).map((e) => e.g);
  on('2027-05-10'); open(me({ profile: { start: '202503', grad: '202901' }, plan: { [Y]: [{ g: 'a' }] } }), before); V.addPlan('Plan B', (s) => { s.plan = { [Y]: [{ g: 'b' }] }; });
  on('2027-06-21'); S.useCatalog(D); S.update('next semester', (x) => N.settle(x, D)); const other = S.get().plans.list.findIndex((x, i) => i !== S.get().plans.active), home = S.get().plans.active, undo = V.setActivePlan(other);
  assert.deepEqual([g(), want()], [[], ['a']]); undo(); assert.equal(S.get().plans.active, home); V.setActivePlan(other); assert.deepEqual(want(), ['a']);
});
test('a yearlong course keeps the units of each term when its first term becomes the next semester', () => {
  const off = [O(X, '10001', 'x'), O(Y, '10002', 'long', { yl: 1, u: 1, u2: 2 })], D = site(Y, off, {}), g = D.group.get('long'); g.yl = { u: 3, from: 'fall' };
  for (const [a, b] of [[1, 2], [2, 1]]) { on('2027-06-21'); open(me({ profile: { start: '202503', grad: '202901' }, plan: { [Y]: [{ g: 'long', u: a }], [Z]: [{ g: 'long', u: b }] } }), D); S.update('next semester', (x) => N.settle(x, D)); assert.deepEqual([P.effectiveTerm(S.get(), Y, D).entries[0].u, S.get().plan[Z][0].u], [a, b]); }
});
