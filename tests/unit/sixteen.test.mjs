// Sixteen small texts that were true for most students and false for a few: each case as it was found.
import './known.mjs'; import test from 'node:test'; import assert from 'node:assert/strict'; import { readFileSync } from 'node:fs';
let raw = null; Object.defineProperty(globalThis, 'localStorage', { configurable: true, value: { getItem: (k) => (k === 'yls-planner.v1' ? raw : null), setItem: (k, v) => { if (k === 'yls-planner.v1') raw = v; }, removeItem() {} } }); globalThis.dispatchEvent ??= () => true; globalThis.matchMedia ??= () => ({ matches: false });
const lib = (f) => import('../../site/js/' + f), { indexCore } = await lib('lib/data.js'), S = await lib('lib/store.js'), { makeSearch } = await lib('lib/search.js'), { audit } = await lib('lib/requirements.js'), { doubtWords } = await lib('lib/degree.js'), { useDates } = await lib('lib/dates.js'), { lacks } = await lib('lib/lacks.js'), { missing } = await lib('components/reqs.js');
const core = () => JSON.parse(readFileSync(new URL('../fixtures/core.json', import.meta.url))), D = indexCore(core()), N = D.next, s = makeSearch(D), ids = (l) => l.map((g) => g.id);
const me = (x = {}) => ({ ...S.blank(), profile: { start: '202503', grad: '202801', joint: false }, ...x }), sched = (...picks) => ({ active: 0, list: [{ name: 'A', picks }, { name: 'B', picks: [] }, { name: 'C', picks: [] }] });

test('units, the label ccc and a semester in a search are read as what they are', () => {
  for (const q of ['1 unit', '4 credits', 'three units']) assert.ok(s.offerings(N, q).length > 5, q);
  const n = s.offerings(N, '4 units'); assert.ok(n.every((o) => (o.u2 || o.u) >= 4)); assert.deepEqual(s.offerings(N, 'four credits'), n);
  assert.deepEqual(ids(s.groups('ccc')), ids(s.groups('cross-cultural competency'))); assert.ok(s.groups('ccc').length > 5);
  for (const q of ['evidence spring', 'evidence in the fall', 'evidence spring 2027']) assert.deepEqual(ids(s.groups(q)), ids(s.groups('evidence')), q);
  assert.match(s.groups('decline and fall')[0].title, /Decline and Fall/); assert.match(s.groups('rise and fall')[0].title, /Rise and Fall/);
});
test('a reading group is found as Yale shortens it and written out', () => {
  const c = core(), x = c.offerings.find((o) => o.t === N && !o.pair && !o.hid); for (const y of [...c.groups.filter((g) => g.id === x.g), ...c.offerings.filter((o) => o.g === x.g)]) y.title = 'RdgGrp: Lyre and Law';
  const t = makeSearch(indexCore(c)); for (const q of ['reading groups', 'reading group lyre', 'RdgGrp: Lyre and Law']) assert.ok(ids(t.groups(q)).includes(x.g), q);
});
test('income tax is found under a title that does not begin with it', () => {
  const c = core(), id = c.groups.find((g) => /^federal income tax/i.test(g.title) && c.offerings.some((o) => o.t === N && o.g === g.id)).id; for (const x of [...c.groups.filter((g) => g.id === id), ...c.offerings.filter((o) => o.g === id)]) x.title = 'Introduction to Federal Income Taxation';
  const t = makeSearch(indexCore(c)); for (const q of ['income tax', 'fit', 'fed tax']) assert.ok(ids(t.groups(q)).includes(id), q);
});
test('a class on the schedule under an unknown label is asked about, not overlooked', () => {
  const c = core(), o = c.offerings.find((x) => x.t === N && x.u === 3 && !x.req.length && !x.pair && !x.yl && !x.hid && x.m.length); o.unk = ['pr']; const E = indexCore(c), i = (x) => audit(x, E).items.find((y) => y.id === 'pr');
  const on = i(me({ sched: { [N]: sched(o.crn) } })), off = i(me()); assert.equal(on.status, 'short'); assert.equal(missing(on), `Ask if ${on.newLabel} counts. We could not read Yale’s label for it`); assert.equal(off.newLabel, undefined); assert.doesNotMatch(missing(off) ?? '', /label/);
});
test('the credit/fail window says when Yale has changed the rules', async () => {
  const { ruleNews } = await lib('lib/dates.js'); assert.equal(doubtWords('202503'), ''); Object.assign(ruleNews, { more: { since: '2026-12-01' } }); assert.match(doubtWords('202503'), /^Yale has changed/); Object.assign(ruleNews, { more: undefined });
});
test('a class taken off the schedule says that it is back in its later term', () => {
  const o = D.byTerm.get(N).find((x) => !x.yl && !x.pair && !x.hid && x.u >= 2), later = '202703', has = () => (S.get().plan[later] ?? []).some((e) => e.g === o.g); raw = null; S.replaceAll(S.blank()); S.useCatalog(D); S.update('profile', (x) => { x.profile.start = '202503'; x.profile.grad = '202801'; }); S.update('plan', (x) => { x.plan[later] = [{ g: o.g }]; });
  S.togglePick(N, o.crn); assert.equal(has(), false); const r = S.togglePick(N, o.crn); assert.equal(has(), true); assert.equal(r.also, 'What you had planned for Fall 2027 is back in My plan.');
});
test('another section of a finished term is a difference between two devices', () => {
  const two = D.groups.map((g) => g.off.filter((o) => o.t < N && !o.pair && !o.yl)).map((l) => l.filter((o) => o.t === l[0]?.t)).find((l) => l.length > 1 && l[0].prof.join() !== l[1].prof.join()), at = (o) => me({ plan: { [o.t]: [{ g: o.g, crn: o.crn }] } });
  assert.match(lacks(at(two[0]), at(two[1]), D).join(), /your professor, units or grading/); assert.deepEqual(lacks(at(two[0]), at(two[0]), D), []);
});
test('a semester is ignored everywhere in a search, and words around a number of units are left alone', async () => {
  assert.deepEqual(s.wantsDesc('sanctions spring'), s.wantsDesc('sanctions')); assert.deepEqual(ids(s.groups('in the fall')).sort(), ids(s.groups('fall')).sort()); assert.ok(s.groups('in the fall').length < 20);
  const five = s.offerings(N, '5 units'); assert.ok(five.length && five.every((o) => o.u <= 5 && (o.u2 || o.u) >= 5)); for (const q of ['3 or 4 units', 'more than 2 units', 'under 3 units']) assert.ok(s.offerings(N, q).length < 20, q);
});
test('a term that still holds a question, or the running one with nothing in it, gives no verdict on the degree', async () => {
  const P = await lib('lib/planops.js'), { setClock } = await lib('lib/format.js'), { openNeeds } = await lib('lib/needs.js'), on = (d) => { setClock(0, true); setClock(Date.parse(d + 'T17:00:00Z'), true); }, l = D.byTerm.get('202603').filter((o) => !o.pair && !o.yl && !o.hid && o.u === 3).slice(0, 3), all = D.byTerm.get('202603') ? ['202503', '202601', '202603'] : [];
  const st = (marks) => me({ sched: { 202603: { ...sched(...l.map((o) => o.crn)), g: Object.fromEntries(l.map((o) => [o.crn, o.g])) } }, bids: { 202603: { status: marks } } }); on('2027-01-10');
  assert.ok(P.notEntered(st({ [l[0].crn]: 'in' }), D).includes('202603'), 'one of three is marked'); assert.ok(!P.notEntered(st(Object.fromEntries(l.map((o) => [o.crn, 'in']))), D).includes('202603'));
  on('2027-01-10'); assert.ok(!P.notEntered(me(), D).includes(N), 'still to be planned'); on('2027-02-20'); assert.ok(P.notEntered(me(), D).includes(N), 'running, and closed for add/drop'); assert.equal(openNeeds(me(), D).map((p) => p.before + (p.text ?? '')).join(''), 'To see what you still need, add your classes so far.'); on('2027-01-01');
});
test('Schedule speaks of no term away, and of no move to a term that is over', async () => {
  const { before, turnOf } = await lib('components/turn.js'), st = (away = []) => { const x = me({ sched: { 202603: sched('1') } }); x.profile.away = away; x.prefs = { term: '202603' }; return x; };
  assert.deepEqual([before(st(), D), before(st(['202603']), D)], [['202603'], []]); assert.equal(turnOf(st(), D, '2027-01-10').moved, '202603'); assert.equal(turnOf(st(), D, '2027-06-10')?.moved ?? null, null);
});
test('a professor who is listed for the coming term has not been away', async () => {
  const P = await lib('lib/planops.js'); for (const o of D.byTerm.get(N).filter((x) => x.prof.length === 1 && !x.hid)) assert.doesNotMatch(P.conflict(o.g, '202801', o.prof[0], D)?.short ?? '', /has not taught it in a spring/, o.title);
});
test('the first term is the school’s until it is over, also with a class that the student added', async () => {
  const { setClock } = await lib('lib/format.js'), on = (d) => { setClock(0, true); setClock(Date.parse(d + 'T17:00:00Z'), true); }, off = D.byTerm.get('202603'), x = off.find((o) => o.req.includes('first') && !o.hid), c = core(); c.offerings = c.offerings.filter((o) => o.t <= '202603'); c.terms = c.terms.filter((t) => t.code <= '202603'); c.next = '202603';
  const F = indexCore(c), all = (plan) => audit({ ...S.blank(), profile: { start: '202603', grad: '202901', joint: false }, plan }, F).items.find((i) => i.id === 'units'); on('2026-08-01');
  const none = all({}), one = all({ 202603: [{ g: x.g, crn: x.crn }] }); assert.ok(none.have + none.planned > 10); assert.equal(one.have + one.planned, none.have + none.planned); on('2027-01-01');
});
test('one question that is open holds no more units than the classes it asks about', async () => {
  const l = D.byTerm.get('202603').filter((x) => !x.pair && !x.yl && !x.hid && x.u === 3 && !x.u2 && x.req.length === 0).slice(0, 4), full = (t, n) => ({ [t]: [...Array(n)].map((_, i) => ({ g: null, custom: `Class ${i}`, u: 4, kind: 'class' })) });
  const st = me({ profile: { start: '202403', grad: '202701', joint: false }, plan: { ...full('202501', 4), ...full('202503', 3), ...full('202601', 3), ...full('202701', 4) }, sched: { 202603: { ...sched(...l.map((o) => o.crn)), g: Object.fromEntries(l.map((o) => [o.crn, o.g])) } } }), h = audit(st, D).headline; assert.match(h.text, /^Fall 2026 is not confirmed\. Even .* you would be \d+ units? short\.$/); assert.equal(h.tone, 'warn');
});
test('a class that goes on for those who began, and a clinic that chose before bidding, need no step on the schedule', async () => {
  const { seatStep } = await lib('lib/bids.js'), o = { t: N, crn: '1', g: 'x', en: 'clinic', yl: 1, title: 'X Clinic' }, E = { next: N, group: new Map([['x', { id: 'x', yl: { from: 'fall' }, off: [] }]]), offering: new Map(), byTerm: new Map(), groups: [] };
  assert.equal(seatStep(o, 'bidding', undefined, 'Application', '', E), ''); assert.equal(seatStep({ ...o, yl: 0 }, 'bidding', undefined, 'Application', '', E), 'Send an application');
  assert.equal(seatStep({ ...o, yl: 0 }, 'bidding', undefined, 'Application', 'Selection takes place before limited-enrollment course bidding.'), '');
});
test('“and” before a number of units is no range', () => { const n = s.offerings(N, 'no exam and 2 units'); assert.ok(n.length > 3); assert.ok(n.every((o) => o.u <= 2 && (o.u2 || o.u) >= 2)); assert.ok(s.offerings(N, 'between 2 and 3 units').length < 20); });
test('units over a limit are no graded units of the degree', () => {
  const plan = { 202603: [], 202701: [{ g: null, custom: 'Arabic', kind: 'language', u: 6 }], 202703: [{ g: null, custom: 'Arabic II', kind: 'language', u: 6 }] }, i = audit(me({ plan }), D).items.find((x) => x.id === 'graded'); assert.equal(i.have + i.planned, 6);
});
test('nobody is told that nothing blocks graduation while the graded units are unknown', () => {
  const st = me({ profile: { start: '202403', grad: '202701', joint: false, credit: { units: 71, asOf: '202701', crim: true, pr: true, exp: 6, ccc: true, saw: true, sp: true, torts: true } }, plan: { 202701: [{ g: null, custom: 'Class', kind: 'class', u: 12, gr: 1 }] } }), a = audit(st, D), g = a.items.find((x) => x.id === 'graded');
  if (g.status === 'short') { assert.equal(g.unknown, true); assert.notEqual(a.headline?.tone, 'ok'); assert.doesNotMatch(a.headline?.text ?? '', /^Nothing blocks/); } assert.ok(g);
});
test('units over a limit do not come back as earlier credit once a total is typed', () => {
  const own = (kind, u) => ({ g: null, custom: `${kind} ${u}`, kind, u }), of = (a, b) => audit(me({ profile: { start: '202403', grad: '202701', joint: false, credit: { units: 73, asOf: '202701' } }, plan: { ...a, 202701: [own('class', 12), ...b] } }), D).items.find((x) => x.id === 'units');
  const four = of({ 202403: [own('student', 2)], 202501: [own('student', 2)], 202503: [own('student', 2)], 202601: [own('student', 2)] }, []); assert.ok(four.have + four.planned < 83, `${four.have} + ${four.planned}`);
});
test('a title is found by words from its middle, with or without a leading The', () => {
  const c = core(), x = c.offerings.find((o) => o.t === N && !o.pair && !o.hid); for (const y of [...c.groups.filter((g) => g.id === x.g), ...c.offerings.filter((o) => o.g === x.g)]) y.title = 'The Art of Argument';
  const t = makeSearch(indexCore(c)); for (const q of ['art of argument', 'The Art of Argument']) assert.ok(ids(t.groups(q)).includes(x.g), q);
  assert.match(s.groups('the admin')[0].title, /^Administrative Law/, 'a short word after "the" is no title');
});
test('a course that the finished list does not have is no exam in My plan', async () => {
  const { worksOfTerm } = await lib('lib/usual.js'), g = D.groups.find((x) => /^Evidence$/.test(x.title)), off = g.off; try { const k = worksOfTerm([{ g: g.id }], N, D); assert.match(k, /exam/); g.off = off.filter((o) => o.t !== N); assert.equal(worksOfTerm([{ g: g.id }], N, D), ''); } finally { g.off = off; }
});
test('units over a limit are no credit/fail units, and what is only planned takes nothing from what was earned', () => {
  const arabic = (n, u) => ({ g: null, custom: `Arabic ${n}`, kind: 'language', u }), i = audit(me({ plan: { 202603: [], 202701: [arabic(1, 6)], 202703: [arabic(2, 6)] } }), D).items.find((x) => x.id === 'graded'); assert.equal(i.cf, 0);
  const g = audit(me({ profile: { start: '202403', grad: '202701', joint: false }, plan: { 202501: [arabic(1, 6)], 202701: [arabic(2, 4)] } }), D).items.find((x) => x.id === 'graded'); assert.deepEqual([g.have, g.planned], [6, 0]);
});
test('when the class list has stopped, terms that the calendar has closed are not entered', async () => {
  const P = await lib('lib/planops.js'), { setClock } = await lib('lib/format.js'); setClock(0, true); setClock(Date.parse('2027-10-10T17:00:00Z'), true); assert.deepEqual(P.notEntered(me({ profile: { start: '202503', grad: '202801', joint: false } }), D), ['202601', '202603', '202701', '202703']);
  const h = audit(me({ plan: {}, profile: { start: '202503', grad: '202801', joint: false } }), D).headline; assert.match(h.text, /to see where you stand\.$/); setClock(0, true); setClock(Date.parse('2027-01-01T17:00:00Z'), true);
});
test('a paper that is not marked yet, and units not chosen yet, make nobody short', () => {
  const l = D.byTerm.get('202603').filter((x) => !x.pair && !x.yl && !x.hid && x.u === 3 && !x.u2 && x.req.length === 0).slice(0, 1), own = (n, tag) => ({ g: null, custom: `Class ${n}${tag ?? ''}`, u: n, kind: 'class', ...(tag && { tag }) });
  const st = me({ profile: { start: '202403', grad: '202701', joint: false }, plan: { 202501: [{ g: 'criminal-law-and-administration' }, { g: 'torts-and-regulation' }, own(8), own(2, 'pr')], 202503: [own(6, 'exp'), own(10)], 202601: [own(16)], 202701: [own(16)], 202603: [own(13), { g: l[0].g, crn: l[0].crn, ask: 1 }] }, sched: { 202603: { ...sched(), done: 1 } } }), h = audit(st, D).headline;
  assert.doesNotMatch(h.text, / short\.$/, h.text);
});
test('a required course that the last term does not list is never said to fit', () => {
  const own = (n, tag) => ({ g: null, custom: `Class ${n}${tag ?? ''}`, u: n, kind: 'class', gr: 1, ...(tag && { tag }) });
  const at = { profile: { start: '202403', grad: '202701', joint: false }, plan: { 202403: [{ g: 'criminal-law-and-administration' }, own(11)], 202501: [own(14)], 202503: [own(14)], 202601: [own(14)], 202603: [own(14)], 202701: [own(4)] } };
  const t = audit(me(at), D).headline.text; assert.match(t, /Torts and Regulation/); assert.match(t, /Torts and Regulation is not in the Spring 2027 list so far, so ask the registrar now\./); assert.doesNotMatch(t, /can fit/);
});
