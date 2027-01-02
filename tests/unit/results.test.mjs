// "Not in" and waitlists (lib/results.js), on the real catalog.
import test from 'node:test'; import assert from 'node:assert/strict'; import { readFileSync } from 'node:fs';
let raw = null; Object.defineProperty(globalThis, 'localStorage', { configurable: true, value: { getItem: () => raw, setItem: (k, v) => { raw = v; } } });
const S = await import('../../site/js/lib/store.js'), R = await import('../../site/js/lib/results.js'), { indexCore } = await import('../../site/js/lib/data.js'), { effectiveTerm } = await import('../../site/js/lib/planops.js'), { audit } = await import('../../site/js/lib/requirements.js'), { coursesIn } = await import('../../site/js/lib/relations.js'), { keeps, NONE, isClinic } = await import('../../site/js/lib/filters.js'), { sanitizeState } = await import('../../site/js/lib/share.js'), { settle } = await import('../../site/js/lib/nextterm.js');
const load = (f) => indexCore(JSON.parse(readFileSync(new URL(f, import.meta.url), 'utf8'))), D = load('../fixtures/core.json'), T = D.next, now = D.byTerm.get(T).filter((o) => !o.hid), by = (c) => D.offering.get(`${T}-${c}`), one = (re, f = () => true) => now.find((o) => re.test(o.title) && f(o));
// Written again here, so that a mistake in the app's own clash check would show.
const meet = (a, b) => a.m.some(([d, s, e]) => b.m.some(([d2, s2, e2]) => d === d2 && s < e2 && s2 < e));
const exams = (a, b) => { const fixed = (o) => ['SE', 'BS', 'US', 'SR'].includes(o.ex?.k) && o.ex.at >= 300 && !o.ex.e, end = (o) => o.ex.at + (o.ex.h ? o.ex.h * 60 : 180); return fixed(a) && fixed(b) && a.ex.s === b.ex.s && a.ex.at < end(b) && b.ex.at < end(a); };
const student = (picks, more = {}) => S.migrate({ ...S.blank(), profile: { start: '202603', grad: '202901', joint: false }, sched: { [T]: { active: 0, list: [{ name: 'A', picks }, { name: 'B', picks: [] }, { name: 'C', picks: [] }] } }, ...more });
const begin = (...a) => { S.useCatalog(D); S.replaceAll(student(...a)); }, mark = (o, v) => S.update('schedule', (s) => R.setResult(s, D, o, v)), list = () => S.get().sched[T].list[0];
let seed = 7; const rnd = (n) => { seed = (seed * 48271) % 2147483647; return seed % n; };

test('"Not in" counts nowhere, comes back to where it was, and its fieldwork follows', () => {
  const clinic = now.find((o) => o.en === 'clinic' && o.pair?.length === 1 && o.req.includes('pr')), field = by(clinic.pair[0]), admin = one(/^Administrative Law$/);
  begin([clinic.crn, field.crn, admin.crn]); const pr = () => audit(S.get(), D).items.find((x) => x.id === 'pr').status, was = pr();
  S.update('units', (s) => { s.plan[T] = [{ g: clinic.g, crn: clinic.crn, live: 1, tag: 'pr' }]; }); const undo = mark(clinic, 'out');
  assert.deepEqual([S.picksOf(T), list().out.sort()], [[admin.crn], [clinic.crn, field.crn].sort()]); assert.deepEqual(effectiveTerm(S.get(), T, D).entries.map((e) => e.g), [admin.g]); assert.ok(!coursesIn(S.get(), D).some((x) => x.g === clinic.g)); assert.notEqual(pr(), was);
  S.update('plan', (s) => settle(s, D)); assert.deepEqual(S.picksOf(T), [admin.crn], 'My plan does not bring it back');
  undo(); assert.deepEqual(S.picksOf(T), [clinic.crn, field.crn, admin.crn]); assert.equal(list().out, undefined);
  mark(field, 'out'); assert.deepEqual(S.picksOf(T), [admin.crn], 'from either half'); mark(clinic, 'in'); assert.deepEqual([...S.picksOf(T)].sort(), [clinic.crn, field.crn, admin.crn].sort()); assert.equal(S.get().bids[T].status[field.crn], 'in');
  mark(clinic, 'out'); S.update('schedule', (s) => R.forget(s, D, clinic)); assert.deepEqual([S.picksOf(T), list().out, S.get().bids[T].status], [[admin.crn], undefined, {}]);
});
test('adding a class again takes the mark away, and an older save with the mark is put right', () => {
  const admin = one(/^Administrative Law$/), ev = one(/^Evidence$/); begin([admin.crn, ev.crn], { bids: { [T]: { status: { [admin.crn]: 'out' } } } });
  assert.deepEqual([S.picksOf(T), list().out], [[ev.crn], [admin.crn]]); S.togglePick(T, admin.crn); assert.deepEqual([S.picksOf(T), list().out, S.get().bids[T].status], [[ev.crn, admin.crn], undefined, {}]);
  mark(admin, 'out'); const s = sanitizeState(JSON.parse(raw)); assert.deepEqual(s.sched[T].list[0].out, [admin.crn], 'a backup keeps it'); mark(admin, 'in'); S.togglePick(T, admin.crn); assert.deepEqual(S.get().bids[T].status, {}, 'a class taken off is no longer one I am in');
});
test('a class on a waitlist stays until another takes its place, then waits, and can return', () => {
  const admin = one(/^Administrative Law$/), ev = one(/^Evidence$/); begin([ev.crn, admin.crn]); mark(admin, 'wait'); assert.deepEqual(S.picksOf(T), [ev.crn, admin.crn]);
  const o = one(/^Federal Income Tax/); S.update('schedule', (s) => R.replace(s, D, admin, [o])); assert.deepEqual([S.picksOf(T), list().out], [[ev.crn, o.crn], [admin.crn]]);
  mark(admin, 'in'); assert.ok(S.picksOf(T).includes(admin.crn));
});
test('"another class at this time" drops the other half of a clinic along with it', () => {
  const c = now.find((o) => o.en === 'clinic' && o.pair?.length === 1 && o.m.length), f = { ...by(c.pair[0]), m: [[5, 600, 700]] }, x = { ...one(/^Evidence$/), m: [c.m[0], [5, 610, 650]], ex: undefined };
  assert.equal(keeps(x, { ...NONE, at: c.crn }, { picks: [c, f], swap: c }), true); assert.equal(keeps(x, { ...NONE, at: c.crn }, { picks: [c, { ...f, crn: '99999', id: 'z', g: 'z', m: [[5, 600, 700]] }], swap: c }), false);
});
test('a class keeps its color through reloads, and when others leave and return', async () => {
  const { tones } = await import('../../site/js/components/week.js').catch(() => ({})), { tonesFor } = await import('../../site/js/lib/tones.js'), l = now.filter((o) => o.m.length).slice(0, 5); begin(l.map((o) => o.crn));
  const of = () => Object.fromEntries(tonesFor(S.picksOf(T).map(by), S.get().sched[T].c)), was = of(); assert.equal(new Set(Object.values(was)).size, new Set(l.map((o) => o.g)).size);
  S.togglePick(T, l[0].crn); S.replaceAll(JSON.parse(raw)); const rest = of(); for (const g in rest) assert.equal(rest[g], was[g]); S.togglePick(T, l[0].crn); assert.deepEqual(of()[l[0].g], was[l[0].g]); if (tones) assert.deepEqual(Object.fromEntries(tones(S.picksOf(T).map(by))), of());
});
// ---- a waitlisted class is never counted as sure. The Schedule page, My plan and the checklist give one answer (lib/waiting.js).
test('a waitlisted class is named in every total, and the rules of the term do not rest on it in silence', async () => {
  const { totals, withUnits, unitLine } = await import('../../site/js/lib/schedule.js'), { openNeeds } = await import('../../site/js/lib/needs.js'), { confirmed, waitText } = await import('../../site/js/lib/waiting.js'), { dependsOn, reqsView } = await import('../../site/js/components/reqs.js');
  const ev = one(/^Evidence$/), admin = one(/^Administrative Law$/), crim = one(/^Criminal Law and Administration/, (o) => o.en === 'open'), all = [ev, admin, crim], line = (s) => unitLine(totals(withUnits(all, s.plan[T], s.bids[T]?.status))).join(''), says = (s) => openNeeds(s, D).map((x) => x.before + (x.text ?? '')).join('');
  const s = student(all.map((o) => o.crn)); assert.match(line(s), /^12 units in 3 classes$/); assert.match(says(s), /meet the rules for this term/); assert.equal(confirmed(s, D), null);
  s.bids = { [T]: { status: { [ev.crn]: 'wait', [admin.crn]: 'in', [crim.crn]: 'in' } } }; assert.equal(line(s), '12 units, 4 of them waitlisted'); assert.equal(waitText(s, D, { lo: 12, hi: 12 }), ', 4 of them waitlisted');
  assert.match(says(s), /^Your confirmed seats make 8 of at least 12 units\. You still need 1 more graded unit \(not credit\/fail\) this term\.$/); assert.doesNotMatch(says(s), /meet the rules/); assert.equal(reqsView(s, D).now.text, 'Your confirmed seats make 8 of at least 12 units.'); assert.equal(reqsView(s, D).now.rows[0].note, '8 with a confirmed seat, 1 more', 'My plan has the same number');
  assert.deepEqual(dependsOn({ g: ev.g, crn: ev.crn }, T, s, D), { k: 'in', text: 'Waitlisted' });
  s.bids[T].status[ev.crn] = 'in'; assert.match(says(s), /meet the rules for this term/); assert.match(line(s), /in 3 classes$/);
  const few = (lo, waitLo, hi = lo, waitHi = waitLo) => unitLine({ lo, hi, waitLo, waitHi, count: 2 }).join(''); assert.equal(few(8, 4), '8 units of at least 12, 4 of them waitlisted'); assert.equal(few(17, 4), '17 units, 4 of them waitlisted, over the maximum of 16'); assert.equal(few(3, 3), '3 units of at least 12, all waitlisted'); assert.equal(few(12, 3, 13, 4), '12 to 13 units, 3 to 4 of them waitlisted');
});
const E51 = JSON.parse(readFileSync(new URL('../fixtures/enrollment.json', import.meta.url))).terms, known = T === '202701', with51 = async () => { const [{ useSizes }, { makeSearch }] = await Promise.all(['sizes', 'search'].map((f) => import(`../../site/js/lib/${f}.js`))); useSizes(E51); const search = makeSearch(D); return { search }; };
const pro = (re, name) => now.find((o) => re.test(o.title) && o.prof.join().includes(name)), CRIM = /^Criminal Law and/;
test('"Not in" says when a class leaves more than one schedule, and the seats stand beside the last enrollment', { skip: !known }, async () => {
  await with51(); const { roomWords } = await import('../../site/js/lib/sizes.js'), kahan = pro(CRIM, 'Kahan'), s = student([kahan.crn]); assert.match(R.offText(kahan, s), / is off your schedule$/); s.sched[T].list[1].picks = [kahan.crn]; assert.match(R.offText(kahan, s), / is off all your schedules$/);
  assert.equal(roomWords(kahan, D), '34 enrolled in Spring 2026', '150 is what Yale gives most open classes');
});
test('the answer to "Got a seat?" can be given once bidding is over and corrected until the term is over, also where the dates are not known', async () => {
  const { came, lastDay } = await import('../../site/js/lib/dates.js'), addDays = (d, n) => new Date(Date.parse(d + 'T12:00:00Z') + n * 864e5).toISOString().slice(0, 10), blank = student([]), said = student([now[0].crn], { bids: { [T]: { status: { [now[0].crn]: 'wait' } } } }), kept = came.enroll;
  const end = came.enroll[T].bidding[1], done = addDays(came.enroll[T].adddrop[1], 20); assert.equal(R.canAnswer(blank, T, end), false, 'bidding is still open'); assert.equal(R.canAnswer(blank, T, addDays(end, 1)), true); assert.equal(R.canAnswer(blank, T, done), true, 'after add/drop'); const past = addDays(lastDay(T), 1); assert.equal(R.canAnswer(blank, T, past), false, 'nobody is asked about a term that is over'); assert.equal(R.canAnswer(said, T, past), true);
  came.enroll = {}; try { assert.equal(R.canAnswer(blank, T, addDays(end, -40)), false); assert.equal(R.canAnswer(said, T, addDays(end, -40)), true, 'an answer that is there can be corrected'); assert.equal(R.canAnswer(blank, T, done), true); } finally { came.enroll = kept; }
});
