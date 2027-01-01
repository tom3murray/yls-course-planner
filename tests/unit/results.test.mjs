// "Not in", waitlists and replacements (lib/results.js), on the real catalog.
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

const check = (D, rounds) => {
  const T = D.next, now = D.byTerm.get(T).filter((o) => !o.hid && !o.req.includes('first')); let seen = 0, kindred = 0;
  for (let k = 0; k < rounds; k++) {
    const mine = []; for (let i = 0; i < 40 && mine.length < 3 + (k % 3); i++) { const o = now[rnd(now.length)]; if (!mine.some((x) => x.g === o.g || meet(x, o))) mine.push(o); }
    for (const target of mine) for (const v of ['wait', 'out']) {
      const s = student(mine.map((o) => o.crn)); R.setResult(s, D, target, v); const half = R.halvesOf(target, s, D), rest = mine.filter((x) => x !== target && !half.includes(x));
      const l = R.replacements({ D, state: s, target, max: 50 }), load = rest.reduce((n, o) => n + o.u, 0), gone = [target, ...half].reduce((n, o) => n + o.u, 0);
      for (const { o, also } of l) { seen++;
        for (const x of [o, ...also]) { for (const y of rest) { assert.ok(!meet(x, y), `${x.title} meets with ${y.title}`); assert.ok(!exams(x, y), `${x.title} has its exam with ${y.title}`); assert.notEqual(x.g, y.g); } assert.ok(x.crn !== target.crn); }
        assert.ok(load + [o, ...also].reduce((n, x) => n + x.u, 0) <= 16, 'at most 16 units'); assert.ok(!o.pair?.length || also.length === 1 && !meet(o, also[0]), 'both halves of a clinic'); }
      const most = (x) => [...rest, x.o, ...x.also].reduce((n, y) => n + (y.u2 ?? y.u), 0); if (load + gone >= 12 && l.some((x) => most(x) >= 12)) for (const x of l) assert.ok(most(x) >= 12 || x.o.g === target.g, 'twelve units again, but for another section');
      if (l[0] && isClinic(target) && isClinic(l[0].o)) kindred++;
      if (l[0]) { const t = structuredClone(s); R.replace(t, D, target, [l[0].o, ...l[0].also]); const p = t.sched[T].list[0].picks.map((c) => D.offering.get(`${T}-${c}`)); p.forEach((a, i) => p.slice(i + 1).forEach((b) => assert.ok(!meet(a, b) && !exams(a, b) || (rest.includes(a) && rest.includes(b)), 'nor once it is added'))); assert.ok(!p.includes(target)); }
    }
  }
  assert.ok(seen > rounds && kindred > 0, 'there is something to check');
};
test('no suggested replacement ever clashes with what stays, in class or in an exam, and the units stay in range', () => { check(D, 250); check(load('../../site/data/core.json'), 120); });

test('marks that are not "In" do not hide a clash: every class on the schedule counts', () => {
  const admin = one(/^Administrative Law$/), crim = one(/^Criminal Law and Administration/, (o) => o.en === 'open'), ai = now.filter((o) => o !== admin && meet(o, crim) && o.g !== crim.g); assert.ok(ai.length);
  const s = student([admin.crn, crim.crn]); R.setResult(s, D, admin, 'out'); const l = R.replacements({ D, state: s, target: admin, max: 99 }).map((x) => x.o); assert.ok(l.length > 3); assert.ok(!l.some((o) => ai.includes(o)));
});
test('the same course first, then the requirement that was lost; a clinic for a clinic', () => {
  const crim = now.filter((o) => /^Criminal Law and Administration/.test(o.title)), s = student([crim[0].crn]); R.setResult(s, D, crim[0], 'out'); if (crim[1]) assert.equal(R.replacements({ D, state: s, target: crim[0] })[0].o.g, crim[0].g);
  const ethics = now.find((o) => o.req.includes('pr') && !isClinic(o) && o.en !== 'clinic'); const e = student([ethics.crn]); R.setResult(e, D, ethics, 'out'); assert.ok(R.replacements({ D, state: e, target: ethics })[0].o.req.includes('pr'));
  const clinic = now.find((o) => o.en === 'clinic' && o.pair?.length && !/^Advanced/.test(o.title)), c = student([clinic.crn, clinic.pair[0]]); R.setResult(c, D, clinic, 'out'); const l = R.replacements({ D, state: c, target: clinic, late: false });
  assert.ok(isClinic(l[0].o)); assert.ok(l.some((x) => x.o.en === 'open' || x.o.wl), 'and something that can simply be added'); assert.ok(!l.some((x) => /^Advanced/.test(x.o.title)));
});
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
  const { o, also } = R.replacements({ D, state: S.get(), target: admin })[0]; S.update('schedule', (s) => R.replace(s, D, admin, [o, ...also])); assert.deepEqual([S.picksOf(T), list().out], [[ev.crn, o.crn], [admin.crn]]); assert.equal(R.standIn(admin, S.get(), D), o);
  mark(admin, 'in'); assert.ok(S.picksOf(T).includes(admin.crn)); assert.equal(R.standIn(admin, S.get(), D), null);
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
test('a lost paper class gives way to classes with a paper, and an interest comes before the rest', () => {
  const paper = now.find((o) => /^Paper Required/.test(o.ev) && o.gm === 1 && o.saw !== 0 && o.m.length && o.en === 'limited'), s = student([paper.crn], { plan: { [T]: [{ g: paper.g, crn: paper.crn, live: 1, tag: 'saw' }] } }); R.setResult(s, D, paper, 'out');
  const l = R.replacements({ D, state: s, target: paper }); assert.ok(l.length); for (const x of l) { assert.equal(x.paper, 'saw', x.o.title); assert.match(x.o.ev, /paper/i); }
  const admin = one(/^Administrative Law$/), e = student([admin.crn]); R.setResult(e, D, admin, 'out'); const plain = R.replacements({ D, state: e, target: admin, max: 99 }), want = plain.filter((x) => !x.counts.length).at(-1).o;
  const first = R.replacements({ D, state: e, target: admin, max: 99, liked: new Map([[want.crn, 'tax']]) }), at = (k) => k.findIndex((x) => x.o === want); assert.ok(at(first) < at(plain)); assert.equal(first[at(first)].liked, 'tax');
});
test('when nothing can replace a class the reason is true, and so is what would make one fit', () => {
  const [crim, admin, ev, intl, biz] = [one(/^Criminal Law and/, (o) => o.en === 'open'), one(/^Administrative Law$/), one(/^Evidence$/), one(/^International Law$/), one(/^Business Organizations/, (o) => /Romano/.test(o.prof))], s = student([crim, admin, ev, intl, biz].map((o) => o.crn)); R.setResult(s, D, biz, 'out'); R.setResult(s, D, ev, 'wait'); R.setResult(s, D, crim, 'in');
  assert.equal(R.replacements({ D, state: s, target: biz }).length, 0); const m = /^Your other classes make 16 units, the maximum\. Without Evidence, (\d+) classes would fit\.$/.exec(R.whyNone({ D, state: s, target: biz })); assert.ok(m, 'the waitlisted class is the one to do without');
  const t = structuredClone(s); R.setResult(t, D, ev, 'out'); R.forget(t, D, ev); assert.ok(R.replacements({ D, state: t, target: biz, max: 999 }).length >= 1);
});
test('the same subject and the same interest come before the rest, nothing clashes, and another section that was lost never comes', async () => {
  const { makeSearch } = await import('../../site/js/lib/search.js'), search = makeSearch(D), ai = one(/^Regulating Artificial/), rest = [one(/^Federal Income Tax/), one(/^International Law$/), one(/^Criminal Law and/, (o) => o.en === 'open')], s = student([ai, ...rest].map((o) => o.crn)); R.setResult(s, D, ai, 'out');
  const near = search.alike([ai.g]), liked = new Map(search.well(T, 'technology').map((o) => [o.crn, 'technology'])), few = student([ai.crn]); R.setResult(few, D, ai, 'out'); assert.ok(liked.has(R.replacements({ D, state: few, target: ai, near, liked, late: false })[0].o.crn), 'the interest leads where a class on it fits');
  for (const x of R.replacements({ D, state: s, target: ai, near, liked, max: 99 })) assert.ok(!rest.some((y) => meet(x.o, y) || exams(x.o, y)), x.o.title);
  const biz = now.filter((o) => /^Business Organizations/.test(o.title)), b = student([biz[0].crn]); R.setResult(b, D, biz[0], 'out'); assert.equal(R.replacements({ D, state: b, target: biz[0] })[0].o, biz[1]); R.setResult(b, D, biz[1], 'out'); for (const target of [...biz, ai]) assert.ok(!R.replacements({ D, state: b, target, max: 999 }).some((x) => biz.includes(x.o)));
});
const E51 = JSON.parse(readFileSync(new URL('../../site/data/enrollment.json', import.meta.url))).terms, known = T === '202701', with51 = async () => { const [{ useSizes }, { makeSearch }] = await Promise.all(['sizes', 'search'].map((f) => import(`../../site/js/lib/${f}.js`))); useSizes(E51); const search = makeSearch(D); return { search }; };
const pro = (re, name) => now.find((o) => re.test(o.title) && o.prof.join().includes(name)), CRIM = /^Criminal Law and/;
// ---- round 53: the first answer is the one a student would take
test('a class with a paper is replaced by one with a paper, and the same days come before a longer week', { skip: !known }, async () => {
  const { search } = await with51(), [kahan, admin, prop, found, hist, elect] = [pro(CRIM, 'Kahan'), one(/^Administrative Law$/), one(/^Property and Regulation/), one(/^Foundations of American/), one(/^American Legal History/), one(/^Election Law/)], ask = (l, target, more = {}) => R.replacements({ ...R.askFor(target, { D, state: student(l.map((o) => o.crn), more), search }), late: true, max: 5 });
  const writes = (o) => /paper/i.test(o.ev); for (const [l, o] of [[[kahan, prop, found], found], [[hist, kahan, admin], hist], [[elect, kahan, admin], elect]]) assert.ok(writes(ask(l, o)[0].o), `${ask(l, o)[0].o.title} for ${o.title}`);
  assert.ok(writes(ask([hist, kahan, admin], admin, { prefs: { suggest: { own: { papers: true } } } })[0].o), 'also for an exam, when the student asked for papers');
  const week = ask([kahan, prop, found], prop); assert.ok(!week[0].o.m.some(([d]) => d > 3), 'no Thursday for a student who has none');
});
test('"Not in" says when a class leaves more than one schedule, and the seats stand beside the last enrollment', { skip: !known }, async () => {
  await with51(); const { roomWords } = await import('../../site/js/lib/sizes.js'), kahan = pro(CRIM, 'Kahan'), s = student([kahan.crn]); assert.match(R.offText(kahan, s), / is off your schedule$/); s.sched[T].list[1].picks = [kahan.crn]; assert.match(R.offText(kahan, s), / is off all your schedules$/);
  assert.equal(roomWords(kahan, D), '34 enrolled in Spring 2026', '150 is what Yale gives most open classes');
});
test('a class that waits beside the schedule is no replacement for another one', { skip: !known }, () => {
  const [kahan, romano, tax] = [pro(CRIM, 'Kahan'), pro(/^Business Organizations/, 'Romano'), one(/^Federal Income Tax/)], s = student([kahan, romano, tax].map((o) => o.crn)); R.setResult(s, D, tax, 'wait'); R.replace(s, D, tax, [one(/^Federal Courts/)]); R.setResult(s, D, kahan, 'out');
  const l = R.replacements({ D, state: s, target: kahan, max: 99 }); assert.ok(l.length > 3 && !l.some((x) => x.o === tax));
});
test('a domain chosen in the builder reaches the replacements, and another section of the lost course still comes first', { skip: !known }, async () => {
  const { search } = await with51(), [kahan, bell, admin, tax] = [pro(CRIM, 'Kahan'), pro(CRIM, 'Bell'), one(/^Administrative Law$/), one(/^Federal Income Tax/)], s = student([kahan, admin, tax].map((o) => o.crn), { prefs: { suggest: { own: { dom: ['tax'] } } } });
  const ask = { ...R.askFor(kahan, { D, state: s, search }), late: true }; assert.ok(ask.liked.has(one(/^Corporate Taxation/).crn)); assert.equal(R.replacements(ask)[0].o, bell);
});
