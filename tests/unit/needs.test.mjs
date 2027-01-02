// What is due this term, counted the same way in the checklist and its window (reqsView), on the Schedule page (openNeeds) and in a shared plan, and one course once in the plan.
import { onDay } from '../onday.mjs';
import test from 'node:test'; import assert from 'node:assert/strict'; import { readFileSync } from 'node:fs';
import { useDates } from '../../site/js/lib/dates.js'; useDates({ certify: { 202603: '2026-08-01', 202703: '2027-08-01', 202803: '2028-08-01', 202903: '2029-08-01' } }); // as Yale's calendar gives them
let raw = null; Object.defineProperty(globalThis, 'localStorage', { configurable: true, value: { getItem: () => raw, setItem: (k, v) => { raw = v; } } });
const { indexCore } = await import('../../site/js/lib/data.js'), S = await import('../../site/js/lib/store.js'), N = await import('../../site/js/lib/nextterm.js'), P = await import('../../site/js/lib/planops.js');
const { audit, dueNow } = await import('../../site/js/lib/requirements.js'), { openNeeds } = await import('../../site/js/lib/needs.js'), { reqsView, missing, progress, linedText, says } = await import('../../site/js/components/reqs.js'), { encodeShare, decodeShare } = await import('../../site/js/lib/share.js');
const codes = ['202401', '202403', '202501', '202503', '202601', '202603', '202701'], X = '202701';
const defs = { crim: ['Criminal Law and Administration', { u: 4, req: ['crim'] }], admin: ['Administrative Law', { u: 4 }], biz: ['Business Organizations', { u: 5 }], evid: ['Evidence', { u: 4, ev: 'Paper Required' }], cf: ['Law and Economy', { u: 3, gm: 3 }], choice: ['Graded or Not', { u: 2, gm: 2 }], ranged: ['Two or Three', { u: 2, u2: 3 }], group: ['Reading Group: Courts', { u: 1, gm: 3, req: ['rg'] }], ethics: ['Legal Ethics', { u: 2, req: ['pr'] }], sim: ['Trial Practice', { u: 2, req: ['exp'] }], research: ['Courts: Directed Research', { u: 2 }], cult: ['Race and Law', { u: 2, req: ['ccc'] }] };
const offerings = [], crn = {}; let n = 10000;
for (const [g, [title, x]] of Object.entries(defs)) for (const t of codes) for (const sec of g === 'crim' ? ['01', '02'] : ['01']) { const c = String(++n); offerings.push({ id: `${t}-${c}`, t, crn: c, g, sec, title, prof: ['Ann Bell'], m: [], gm: 1, req: [], ev: 'Exam Required', ...x }); if (t === X) crn[g] ??= c; }
const D = indexCore({ next: X, terms: codes.map((code) => ({ code, label: code, season: code.endsWith('01') ? 'spring' : 'fall', year: +code.slice(0, 4) })), offerings, groups: Object.entries(defs).map(([id, [title]]) => ({ id, title, offered: offerings.filter((o) => o.g === id).map((o) => o.id) })), profs: [] });
S.useCatalog(D);
const L1 = { start: '202603', grad: '202901', joint: false }, L2 = { start: '202503', grad: '202801', joint: false }, past = { 202601: [{ g: 'crim' }, { g: 'admin' }, { g: 'biz' }], 202603: [{ g: 'evid' }, { g: 'ethics' }, { g: 'sim' }, { g: 'cult' }, { g: 'choice' }] };
const make = (picks = [], { plan = {}, want = [], profile = L1 } = {}) => S.migrate({ v: 1, profile, plan: structuredClone(plan), interest: Object.fromEntries(want.map((g) => [g, 'want'])), sched: { [X]: { active: 0, list: [{ name: 'A', picks: picks.map((g) => crn[g]) }, { name: 'B', picks: [] }, { name: 'C', picks: [] }] } } });
const line = (s) => openNeeds(s, D).map((x) => x.before + (x.text ?? '')).join('');
// The number of graded units still missing, as each place tells it.
async function everywhere(s) {
  const of = (st) => { const row = reqsView(st, D).now?.rows.find((i) => i.id === 'graded2'); return row.status === 'short' ? row.need - row.have - row.planned : 0; };
  const data = await decodeShare(await encodeShare({ kind: 'plan', start: s.profile.start, grad: s.profile.grad, plan: N.whole(s, S.termsOf(s), D).plan, profile: s.profile, room: P.roomOf(s, D) })) ?? { ...s.profile, plan: {} }, theirs = S.blank(); Object.assign(theirs.profile, { start: data.start, grad: data.grad }, data.profile); theirs.plan = data.plan; // as views/shared.js reads a link
  const v = reqsView(s, D), window_ = [...v.rows, ...v.totals, ...v.settled].find((i) => i.id === 'graded2'); // what the window finds
  return { sidebar: of(s), window: +(missing(window_).match(/^\d+/)?.[0] ?? 0), schedule: +(line(s).match(/(\d+) (more )?graded/)?.[1] ?? 0), shared: of(theirs) };
}
const same = async (s, k, why) => assert.deepEqual(await everywhere(s), { sidebar: k, window: k, schedule: k, shared: k }, why);

test('graded units of the second term are the same number in all four places', async () => {
  await same(make(), 9, 'nothing chosen'); await same(make(['admin']), 5, 'a graded class'); await same(make(['admin', 'cf']), 5, 'credit/fail adds nothing'); await same(make(['admin', 'group']), 5, 'nor does a reading group');
  await same(make(['admin', 'choice']), 3, 'graded or credit/fail counts as graded'); await same(make(['admin', 'biz']), 0, 'exactly nine');
  await same(make(['ranged']), 7, 'a class of 2 to 3 units counts at its minimum'); await same(make(['ranged'], { plan: { [X]: [{ g: 'ranged', crn: crn.ranged, live: 1, u: 3 }] } }), 6, 'and as chosen once it is');
  await same(make([], { plan: { [X]: [{ g: 'crim' }] } }), 5, 'a class without a section yet');
});
test('a course without a term, or in another term, never meets the rule of this one', async () => {
  const s = make(['admin'], { want: ['biz', 'evid'] }); await same(s, 5, 'Want to take'); assert.equal(reqsView(s, D).now.rows[0].lined, undefined); assert.equal(linedText(reqsView(s, D).now.rows[0]), '');
  await same(make(['admin'], { plan: { 202703: [{ g: 'biz' }] } }), 5, 'a later term'); const b = make(['admin']); b.sched[X].list[1].picks = [crn.biz]; await same(b, 5, 'another version of the schedule');
});
test('a 1L is told first what the second term asks: graded units, and that Criminal Law can wait', () => {
  const v = reqsView(make(['admin', 'cf']), D); assert.match(v.now.title, /^For Spring 2027$/); assert.deepEqual(v.now.rows.map((i) => [i.label ?? i.name, i.note]), [['At least 9 graded units', '4 so far, 5 more']], 'only what has to be done in that term'); assert.equal(v.rows.find((i) => i.id === 'crim').note, 'Now or later', 'the first line of the degree');
  const later = reqsView(make(['admin'], { plan: { 202703: [{ g: 'crim' }] } }), D); assert.ok(!later.now.rows.some((i) => i.id === 'crim')); assert.equal(says(later.rows.find((i) => i.id === 'crim')), 'Planned: Criminal Law and Administration, Fall 2027');
  assert.equal(line(make(['admin'])), 'You still need 5 more graded units (not credit/fail) this term, and Criminal Law now or later.'); assert.equal(line(make()), 'You still need 9 graded units (not credit/fail) this term, and Criminal Law now or later.');
  assert.equal(line(make(['admin', 'biz'])), 'You still need Criminal Law, now or later.'); assert.equal(line(make(['crim'])), 'You still need 5 more graded units (not credit/fail) this term.'); assert.equal(line(make(['crim', 'biz'])), '', 'nine units, fewer than a term takes');
  const full = make(['crim', 'biz', 'evid']); assert.equal(line(full), 'Your classes meet the rules for this term. See My plan'); assert.equal(reqsView(full, D).now.text, 'Your classes meet the rules for this term.', 'My plan says the same');
  assert.equal(line(make(['admin'], { plan: { 202703: [{ g: 'crim' }] } })), 'You still need 5 more graded units (not credit/fail) this term.', 'planned for later is enough'); assert.equal(line(make(['admin'], { profile: { ...L1, credit: { crim: true } } })), 'You still need 5 more graded units (not credit/fail) this term.', 'or already taken');
  assert.equal(reqsView(make(['crim', 'biz']), D).now.text, '', '9 units are not a full term'); assert.match(reqsView(make(['crim', 'biz', 'cf']), D).now.text, /^Your classes meet the rules/);
});
test('the rules of the second term are only for the second term, and not for transfers', () => {
  assert.equal(dueNow(make([], { profile: L2, plan: past }), D).second, false); assert.equal(dueNow(make([], { profile: { ...L2, transfer: true }, plan: past }), D).second, false); assert.equal(reqsView(make([], { profile: { start: X, grad: '202903' } }), D).now, null, 'the school assigns the first term');
  const over = reqsView(make([], { profile: L2, plan: { ...past, 202601: [{ g: 'admin' }, { g: 'cf' }] } }), D); assert.ok(!over.now.rows.some((i) => i.id === 'graded2')); assert.ok(over.rows.some((i) => i.id === 'graded2' && i.over), 'a finished second term stays with the degree');
});
test('others are told what is due now: the date of the first paper, when it is near', onDay('2027-01-01', () => {
  const s = make([], { profile: L2, plan: past }), v = reqsView(s, D); assert.match(v.now.text, /^Finish one of your two papers by August 1, 2027, the other by the end of Spring 2028\.$/); assert.deepEqual(v.now.rows.map((i) => i.id), ['saw', 'sp']);
  assert.match(line(s), /^Finish one of your two papers by August 1, 2027\. Your degree also needs 6 units of hands-on \(experiential\) work\.$|^Finish one of your two papers by August 1, 2027\. Your degree also needs 4 units of hands-on \(experiential\) work\.$/);
  const ok = make([], { profile: L2, plan: { ...past, [X]: [{ g: null, custom: 'Paper', kind: 'research', tag: 'sp', u: 2 }] } }); assert.equal(reqsView(ok, D).now, null, 'one paper in time'); assert.match(line(ok), /^Your degree still needs .*Supervised Analytic Writing\.$/);
  assert.equal(reqsView(make([], { profile: L2 }), D).now, null, 'nothing is claimed while a finished term is empty'); assert.doesNotMatch(line(make([], { profile: L2 })), /degree|paper|unit/, 'it only asks for what is missing');
  const last = make([], { profile: { start: '202403', grad: X, joint: false }, plan: { ...past, 202501: past[202601], 202503: [{ g: 'evid' }] } }); assert.equal(reqsView(last, D).now, null, 'in the last term everything is due, and the headline says so');
}));
test('a first clinic next semester makes the second cross-cultural experience due', () => {
  const s = make(['admin'], { plan: { [X]: [{ g: null, custom: 'Externship fieldwork', kind: 'field', u: 2 }] } }); assert.ok(dueNow(s, D).items.some((i) => i.id === 'ccc')); assert.match(line(s), /5 more graded units \(not credit\/fail\) and cross-cultural competency \(a course on working across cultures\), due with your first externship this term, and Criminal Law now or later\.$/);
});
test('a student who has not said their year, but has classes, hears what a 1L needs', () => {
  const none = { start: null, grad: null, joint: false }, s = make(['admin'], { profile: none }), l = openNeeds(s, D); assert.equal(line(s), 'A 1L still needs 5 more graded units (not credit/fail) this term, and Criminal Law now or later. '); assert.equal(l.at(-1).ask, 'Your year:'); assert.deepEqual(openNeeds(make([], { profile: none }), D), [{ before: '', ask: 'See what you must take:' }]);
  assert.equal(line(make([], { profile: none })), '', 'nothing before the first class'); assert.equal(line(make(['crim', 'biz'], { profile: none })), ''); assert.equal(line(S.blank()), '');
});
test('a planned paper says that the professor must agree, also in a shared plan', () => {
  const s = make(['admin'], { plan: { 202703: [{ g: 'evid', tag: 'saw' }] } }), i = reqsView(s, D).rows.find((x) => x.id === 'saw'); assert.equal(progress(i), 'Planned, if the professor agrees'); assert.match(i.text, /counts only if the professor agrees/);
  const took = make(['admin'], { profile: L2, plan: { ...past, 202603: [{ g: 'evid', tag: 'saw' }, ...past[202603].slice(1)] } }), j = reqsView(took, D).rows.find((x) => x.id === 'saw'); assert.equal(progress(j), 'Done'); assert.doesNotMatch(j.text, /agrees/);
});

// ---- one course, once
const load = (...a) => S.replaceAll(make(...a)), plan = () => S.get().plan, units = () => { const u = audit(S.get(), D).items[0]; return u.have + u.planned; }, where = (g) => Object.entries(N.whole(S.get(), S.termsOf(), D).plan).filter(([, l]) => l.some((e) => e.g === g)).map(([t]) => t);
test('a class added to next semester leaves the later term it was planned for, and the units stay right', () => {
  load(['admin'], { plan: { 202801: [{ g: 'evid', tag: 'sp' }, { g: 'biz' }] } }); const before = units(), undo = S.togglePick(X, crn.evid);
  assert.deepEqual(where('evid'), [X]); assert.equal(undo.from, '202801'); assert.equal(units(), before); assert.equal(plan()[X].find((e) => e.g === 'evid').tag, 'sp', 'what the student noted goes along'); assert.deepEqual(plan()['202801'], [{ g: 'biz' }]);
  undo(); assert.deepEqual(where('evid'), ['202801']); assert.equal(units(), before); assert.equal(S.togglePick(X, crn.cf).from, undefined, 'a class planned nowhere else just joins');
});
test('taken off the schedule it returns to its term, also after My plan was open, and removed in My plan it is gone', () => {
  load(['admin'], { plan: { 202801: [{ g: 'evid', tag: 'sp' }] } }); S.togglePick(X, crn.evid); S.update('next semester', (s) => N.settle(s, D)); S.togglePick(X, crn.cf); S.togglePick(X, crn.evid); assert.deepEqual(where('evid'), ['202801']); assert.equal(plan()['202801'][0].tag, 'sp');
  S.togglePick(X, crn.evid); S.update('plan', (s) => N.edit(s, X, D, (l) => { l.splice(l.findIndex((e) => e.g === 'evid'), 1); })); assert.deepEqual(where('evid'), []);
  load(['admin'], { plan: { 202801: [{ g: 'evid' }] } }); S.togglePick(X, crn.evid, 1); assert.deepEqual(where('evid'), ['202801'], 'another version of the schedule is not the plan yet'); S.setActive(X, 1); assert.deepEqual(where('evid'), [X]); S.setActive(X, 0); assert.deepEqual(where('evid'), ['202801']);
});
test('a repeat on purpose stays, and so does work that is taken again', () => {
  load(['evid']); S.update('plan', (s) => N.edit(s, '202801', D, (l) => { l.push({ g: 'evid' }); })); assert.deepEqual(where('evid'), [X, '202801']); S.togglePick(X, crn.admin); assert.deepEqual(where('evid'), [X, '202801'], 'a later change leaves it alone');
  load([], { plan: { 202703: [{ g: 'research' }] } }); S.togglePick(X, crn.research); assert.deepEqual(where('research'), [X, '202703']);
  load(['evid'], { plan: { 202801: [{ g: 'evid' }] } }); assert.deepEqual(where('evid'), [X, '202801'], 'saved data is not rewritten when it loads');
});
test('a 2L with a first clinic, the last semester, and finished terms that are missing', onDay('2027-01-01', () => {
  const two = make(['admin'], { profile: L2, plan: { 202601: [{ g: 'crim' }, { g: 'admin' }], 202603: [{ g: 'ethics' }], [X]: [{ g: null, custom: 'Externship fieldwork', kind: 'field', u: 2 }] } });
  assert.match(line(two), /^You still need cross-cultural competency \(a course on working across cultures\), due with your first externship this term\. Finish one of your two papers by August 1, 2027\. Your degree also needs 6 units of hands-on \(experiential\) work\.$/);
  assert.equal(line(make([], { profile: L2 })), 'To see what you still need, add what you took in your finished terms.');
  const last = { start: '202403', grad: '202701', joint: false }, done = { crim: true, pr: true, ccc: true, saw: true, sp: true, exp: 6, asOf: X }, at = (credit, picks) => make(picks, { profile: { ...last, credit } });
  assert.match(line(at({ ...done, units: 75, graded: 51 }, ['admin'])), /^To graduate this term you still need 4 more units\.$/);
  assert.match(line(at({ ...done, units: 60, graded: 51 }, ['admin'])), /^To graduate this term you still need 19 more units.*\. That is more than fits under the 16-unit limit\. See My plan$/);
  assert.equal(line(at({ ...done, units: 71, graded: 51 }, ['admin', 'biz', 'evid'])), 'Nothing blocks graduation this term. See My plan');
  assert.equal(line(make([], { profile: { start: '202703', grad: '203001', joint: false } })), 'My plan says you start in Fall 2027.');
}));
test('a class that started under a later Bulletin gets the sums and no verdict', async () => {
  const { useDegree, olderRules } = await import('../../site/js/lib/degree.js'), { summary } = await import('../../site/js/components/reqs.js'), file = { numbers: {}, dropped: [], added: [] }, { came } = await import('../../site/js/lib/dates.js'), was = came.degree;
  const credit = { crim: true, pr: true, ccc: true, saw: true, sp: true, exp: 6, asOf: X, units: 71, graded: 51 }, s = make(['admin', 'biz', 'evid'], { profile: { start: '202403', grad: '202701', joint: false, credit } }), OK = /Nothing blocks|cover the degree|On track|Everything|meet the rules/;
  const one = make(['crim', 'admin', 'biz'], { profile: L1 }), every = () => [s, one, make(['admin'], { profile: L2, plan: { 202601: past[202601] } })].map((x) => JSON.stringify([line(x), audit(x, D), reqsView(x, D).sum])).join(' ');
  for (const [year, old] of [[2024, ''], [2023, '2023-24']]) { useDegree({ ...file, year }); assert.equal(olderRules('202403'), old); assert.equal(OK.test(line(s)), !old); assert.equal(audit(s, D).items[0].planned, 13, 'the sums stay'); assert.match(reqsView(s, D).sum, old ? /^All of these are planned/ : /^Everything you need is planned/); }
  assert.doesNotMatch(every(), OK); useDegree({ ...file, year: 2026 }); assert.match(every(), /classes meet the rules/); assert.equal(olderRules('202701'), '', 'a transfer in spring joins that year'); assert.equal(olderRules(undefined), ''); came.degree = was;
});
test('no page says that nothing is missing while a rule is not known to hold, or a needed class has no seat', async () => {
  const { useDegree, noVerdict } = await import('../../site/js/lib/degree.js'), { came, ruleNews } = await import('../../site/js/lib/dates.js'), was = came.degree, news = { ...ruleNews }, file = { numbers: {}, dropped: [], added: [], year: 2026 };
  const credit = { crim: true, pr: true, ccc: true, saw: true, sp: true, exp: 6, asOf: X, units: 71, graded: 51 }, s = make(['admin', 'biz', 'evid'], { profile: { start: '202403', grad: '202701', joint: false, credit } }), OK = /Nothing blocks|Everything/, every = (x) => JSON.stringify([line(x), audit(x, D).headline, reqsView(x, D).sum]);
  const rule = { id: 'law', title: 'Law and Technology', text: 'One course.', source: 'x', from: '202403', need: 1 };
  try {
    useDegree(file); assert.match(every(s), OK);
    for (const set of [{ more: { since: '2026-12-01', see: 'x' } }, { changed: [{ what: '83 units to graduate', page: 'x', see: 'x', since: '2026-12-01' }] }]) { Object.assign(ruleNews, { more: undefined, changed: [] }, set); assert.doesNotMatch(every(s), OK); }
    Object.assign(ruleNews, { more: undefined, changed: [{ what: 'at most 40% Honors in classes of more than 15', page: 'x', see: 'x' }] }); assert.match(every(s), OK, 'a rule about Honors asks nothing of the degree'); Object.assign(ruleNews, { changed: [] });
    useDegree({ ...file, added: [rule] }); assert.ok(noVerdict('202403')); assert.doesNotMatch(every(s), OK, 'a requirement that the site cannot check');
    useDegree({ ...file, added: [{ ...rule, titles: ['Law and Technology Seminar'], by: 'courses' }] }); assert.match(audit(s, D).headline.text, /^To graduate in Spring 2027 you still need Law and Technology \(1 more course\)\./); assert.match(line(s), /^To graduate this term you still need Law and Technology\.$/);
    useDegree({ ...file, added: [{ ...rule, titles: ['Evidence'], by: 'courses' }] }); assert.match(every(s), OK, 'met by a course of the plan');
    useDegree(file); const wait = { ...s, bids: { [X]: { status: { [crn.admin]: 'in', [crn.biz]: 'wait', [crn.evid]: 'in' } } } };
    assert.match(audit(wait, D).headline.text, /^Your courses cover the degree by Spring 2027\. Not certain yet: your seat in [^.]+\.$/); assert.doesNotMatch(every(wait), /Nothing blocks/);
  } finally { came.degree = was; Object.assign(ruleNews, { more: undefined }, news); }
});
test('who took Criminal Law in the first term is sent to Torts, as My plan says, and never to Criminal Law', async () => {
  const { came } = await import('../../site/js/lib/dates.js'), was = { ...came }, c = JSON.parse(readFileSync(new URL('../fixtures/core.json', import.meta.url))), R = indexCore(c); S.useCatalog(R); Object.assign(came, { first: c.first });
  const at = (...first) => S.migrate({ v: 1, profile: { start: '202403', grad: '202701', joint: false, credit: { pr: true, ccc: true, saw: true, sp: true, exp: 6, asOf: '202603', units: 67, graded: 51 } }, plan: { 202403: [...c.first['202403'].set, ...first].map((g) => ({ g })), 202603: [{ g: 'evidence' }] } }), say = (s) => openNeeds(s, R).map((x) => x.before + (x.text ?? '')).join('');
  try {
    const one = at('criminal-law-and-administration'); assert.equal(audit(one, R).items.find((i) => i.id === 'crim').fit, 'torts');
    assert.match(say(one), /Torts/); assert.doesNotMatch(say(one), /Criminal/); assert.ok(openNeeds(one, R).every((x) => x.key !== 'crim'), 'and no link to a list of Criminal Law');
    assert.match(say(at()), /the one of Criminal Law and Torts that you have not taken/); assert.match(say(at('torts-and-regulation-i')), /still need .*Criminal Law/);
  } finally { Object.assign(came, was); S.useCatalog(D); }
});
test('what is said of a finished plan, of fewer papers, and of a dropped cross-cultural rule', async () => {
  const { useDegree } = await import('../../site/js/lib/degree.js'), { clinicRule } = await import('../../site/js/lib/requirements.js'), { creditFail } = await import('../../site/js/lib/rules.js'), { came } = await import('../../site/js/lib/dates.js'), was = came.degree, file = { numbers: {}, dropped: [], added: [], year: 2026 };
  const credit = { crim: true, pr: true, ccc: true, saw: true, sp: true, exp: 6, asOf: '202603', units: 84, graded: 60 }, grad = make([], { profile: { start: '202303', grad: '202603', joint: false, credit }, plan: { 202603: [{ g: 'evid' }] } });
  assert.match(creditFail({ status: 'done', have: 54, planned: 13, need: 51 }).long, /^You have taken 54 units graded/);
  try {
    useDegree(file); assert.equal(audit(grad, D).headline.text, 'Your courses cover the degree.'); const s = make([], { profile: L2, plan: { 202601: past[202601], 202603: past[202603] } }); assert.ok(audit(s, D).items.some((i) => i.id === 'writingdeadline')); const clinic = D.groups.find((g) => /clinic/i.test(g.title));
    useDegree({ ...file, dropped: [['sp', '202303'], ['ccc', '202303']] }); assert.ok(!audit(s, D).items.some((i) => i.id === 'writingdeadline'), 'one paper has no first one'); if (clinic) assert.equal(clinicRule([clinic.id], X, s, D), '');
  } finally { came.degree = was; }
});
test('what a course counts for: by every class, or by some', async () => {
  const { countsLine } = await import('../../site/js/components/reqs.js'), of = (id, ...tags) => { const off = tags.map((req, i) => ({ id: `${codes[i]}-${9 + i}0000`, t: codes[i], crn: `${9 + i}0000`, g: id, sec: '01', title: id, prof: ['Ann Bell'], u: 3, m: [], gm: 1, req, ev: 'Exam Required' })); return indexCore({ next: X, terms: codes.map((code) => ({ code })), offerings: off, groups: [{ id, title: id, offered: off.map((o) => o.id) }], profs: [] }); }, say = (...tags) => { const d = of('x', ...tags); return countsLine(d.group.get('x'), d); };
  assert.equal(say(['exp'], ['exp']), 'Counts for experiential units.'); assert.equal(say(['ccc'], [], ['ccc'], []), 'May count for cross-cultural competency.', 'also when the latest class was not marked');
  assert.equal(say(['exp'], ['exp', 'ccc'], ['exp']), 'Counts for experiential units. May count for cross-cultural competency.'); assert.equal(say(['exp', 'pr'], ['exp']), 'Counts for experiential units. May count for professional responsibility instead of experiential units.');
  assert.equal(say(['ccc'], [], [], [], []), '', 'not in the last four terms it ran');
});
test('nobody is sent to look for a class that counts when YLS tags none', async () => {
  const bare = indexCore({ next: X, terms: D.terms.map(({ code }) => ({ code })), offerings: offerings.map((o) => (o.t === X ? { ...o, req: o.req.filter((r) => !['pr', 'exp', 'ccc'].includes(r)) } : o)), groups: D.groups.map((g) => ({ id: g.id, title: g.title, offered: g.off.map((o) => o.id) })), profs: [] }), { gaps } = await import('../../site/js/lib/requirements.js');
  const s = make(['admin'], { profile: L2, plan: { 202601: past[202601], 202603: [{ g: 'evid' }] } }), ids = ['pr', 'exp', 'ccc'], items = reqsView(s, bare).items.filter((i) => ids.includes(i.id));
  for (const i of items) { assert.equal(i.status, 'short'); assert.match(missing(i), /YLS tags no class for this now$/); assert.match(i.text, /YLS tags no class for this now\.$/); assert.equal(i.need_key, null); }
  assert.ok(!gaps(s, bare).some((g) => ids.includes(g.key))); assert.ok(gaps(s, D).some((g) => g.key === 'pr')); assert.ok(!openNeeds(s, bare).some((x) => ids.includes(x.key))); assert.doesNotMatch(missing(reqsView(s, D).items.find((i) => i.id === 'pr')), /tags/);
});
const { bothOf } = await import('../../site/js/components/pick.js');
test('a course meets one of four requirements, and the cross-cultural one besides', () => {
  const say = (...l) => bothOf(l.map((id) => ({ id })));
  assert.equal(say('exp', 'ccc'), 'experiential units and cross-cultural competency'); assert.equal(say('pr', 'exp'), 'professional responsibility or experiential units'); assert.equal(say('pr', 'exp', 'ccc'), 'professional responsibility or experiential units, and cross-cultural competency'); assert.equal(say('ccc'), 'cross-cultural competency');
});
test('a doubt about the rules that has waited for months does not hide a new one, and two notes are the most', async () => {
  const { ruleNotes } = await import('../../site/js/components/reqs.js'), { ruleNews } = await import('../../site/js/lib/dates.js'), was = { ...ruleNews }, more = { since: '2026-12-01', see: 'x' }, changed = [{ what: '83 units to graduate', page: 'the Bulletin', see: 'x', since: '2026-06-01' }];
  try {
    Object.assign(ruleNews, { more, changed }); const l = ruleNotes('202503').map(([x]) => x); assert.equal(l.length, 2); assert.match(l[0], /does not know of it yet/); assert.match(l[1], /83 units to graduate/);
    assert.equal(ruleNotes('203503').length, 2); Object.assign(ruleNews, { more, changed: [] }); assert.equal(ruleNotes('202503').length, 1); Object.assign(ruleNews, { more: undefined, changed }); assert.equal(ruleNotes('202503').length, 1);
  } finally { Object.assign(ruleNews, { more: undefined }, was); }
});
