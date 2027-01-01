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
// ---- backups (components/backups.js). Backups and Bidding ask with the same words and get the same classes.
test('the first backups are the same however many are asked for, and the one that was kept comes first while it fits', () => {
  const l = [one(/^Evidence$/), one(/^Administrative Law$/), one(/^Criminal Law and/, (o) => o.en === 'open')], s = student(l.map((o) => o.crn)), [ev, admin] = l, ask = (target, max) => R.replacements({ ...R.askFor(target, { D, state: s }), max });
  for (const o of l) { const five = ask(o, 5).map((x) => x.o.crn); assert.ok(five.length > 3); assert.deepEqual(ask(o, 3).map((x) => x.o.crn), five.slice(0, 3)); }
  const x = ask(ev, 5)[3]; assert.equal(R.backupOf(ev, s, D), null); R.keepBackup(s, ev, x.o); assert.equal(R.backupOf(ev, s, D).o, x.o); assert.equal(ask(ev, 3)[0].o, x.o); assert.equal(ask(ev, 3)[0].mine, true); assert.ok(!ask(admin, 9).some((y) => y.mine));
  R.setResult(s, D, ev, 'out'); assert.equal(R.backupOf(ev, s, D).o, x.o, 'it is there when the class is lost'); R.replace(s, D, ev, [x.o, ...x.also]); assert.ok(S.picksOf(T, undefined, s).includes(x.o.crn)); assert.equal(R.standIn(ev, s, D), x.o);
  const t = student(l.map((o) => o.crn)); R.keepBackup(t, ev, x.o); t.sched[T].list[0].picks.push(now.find((o) => o.g !== x.o.g && o.m.some((m) => x.o.m.some((y) => y[0] === m[0] && y[1] < m[2] && m[1] < y[2]))).crn); assert.equal(R.backupOf(ev, t, D), null); assert.equal(R.lapsed(ev, t, D), x.o, 'a backup that fits no more is named');
  R.keepBackup(t, ev, null); assert.equal(t.sched[T].list[0].backup, undefined);
});
test('what a backup changes is counted from both weeks, and a file or link carries the backup', async () => {
  const { freeDays, totals } = await import('../../site/js/lib/schedule.js'), { sanitizeState } = await import('../../site/js/lib/share.js'), l = [one(/^Evidence$/), one(/^Administrative Law$/), one(/^Criminal Law and/, (o) => o.en === 'open')], s = student(l.map((o) => o.crn)), was = JSON.stringify(s);
  for (const o of l) for (const x of R.replacements({ D, state: s, target: o, max: 9 })) { const list = [...l.filter((y) => y !== o), x.o, ...x.also], { says } = R.instead(o, [x.o, ...x.also], { D, state: s }), text = says.join('. '), [a, b] = [freeDays(l), freeDays(list)], n = totals(list);
    assert.equal(/units in all/.test(text), n.lo !== totals(l).lo || n.hi !== totals(l).hi, text); assert.equal(/Class on/.test(text), a.some((d) => !b.includes(d)), text); assert.equal(/day free/.test(text), b.some((d) => !a.includes(d)), text); }
  assert.equal(JSON.stringify(s), was, 'nothing is changed by looking'); R.keepBackup(s, l[0], l[1]); assert.deepEqual(sanitizeState(JSON.parse(JSON.stringify(s))).sched[T].list[0].backup, { [l[0].crn]: l[1].crn });
});
// ---- round 51: what a first-year student reads in Backups
const E51 = JSON.parse(readFileSync(new URL('../../site/data/enrollment.json', import.meta.url))).terms, known = T === '202701', with51 = async () => { const [{ useSizes }, { makeSearch }, { interests }] = await Promise.all(['sizes', 'search', 'interests'].map((f) => import(`../../site/js/lib/${f}.js`))); useSizes(E51); const search = makeSearch(D); return { search, read: interests({ D, S: search, onRead() {} }) }; };
const pro = (re, name) => now.find((o) => re.test(o.title) && o.prof.join().includes(name)), CRIM = /^Criminal Law and/;
test('another section of a required course is the first answer, and one that does not fit is named with the reason, once', { skip: !known }, async () => {
  const { search } = await with51(), [kahan, bell, admin, tax, elect] = [pro(CRIM, 'Kahan'), pro(CRIM, 'Bell'), one(/^Administrative Law$/), one(/^Federal Income Tax/), one(/^Election Law/)];
  const s = student([kahan, admin, tax].map((o) => o.crn)), l = R.replacements({ ...R.askFor(kahan, { D, state: s, search }), late: true }); assert.equal(l[0].o, bell); assert.match(l[0].why, /^Another section/); assert.deepEqual(R.sectionsOut({ D, state: s, target: kahan }), []); assert.equal(R.backupName(bell, D), 'Criminal Law and Administration (Bell)');
  const c = student([kahan, admin, tax, elect].map((o) => o.crn)), ask = { ...R.askFor(kahan, { D, state: c, search }), late: true }; assert.ok(meet(bell, elect)); assert.deepEqual(R.sectionsOut(ask), ['The section with Bell clashes with Election Law']); const other = R.replacements(ask)[0]; assert.equal(other.o.en, 'open'); assert.notEqual(other.why, '');
  const twelve = student([kahan, admin, tax].map((o) => o.crn)); assert.equal(R.replacements({ D, state: twelve, target: kahan, late: true })[0].o, bell, 'also where its units are one fewer, which the window says');
});
test('no class is the first backup for two, and once bidding is over the first one is open to anyone unless a requirement rests on it', { skip: !known }, async () => {
  const { search } = await with51(), plain = now.filter((o) => o.en !== 'clinic' && !o.req.includes('first') && o.m.length && o.u >= 2); let n = 0, open = 0;
  for (let k = 0; k < 40; k++) {
    const mine = []; for (let i = 0; i < 60 && mine.reduce((m, o) => m + o.u, 0) < 12; i++) { const o = plain[rnd(plain.length)]; if (!mine.some((x) => x.g === o.g || meet(x, o) || exams(x, o))) mine.push(o); }
    const s = student(mine.map((o) => o.crn)), all = R.answers({ ...R.askFor(mine[0], { D, state: s, search }), late: true }), first = mine.map((o) => [o, all.get(o.crn)[0]]).filter(([, x]) => x);
    assert.equal(new Set(first.map(([, x]) => x.o.g)).size, first.length, 'a class takes one place'); for (const [o, x] of first) { n++; open += x.o.en === 'open'; assert.ok(x.o.en === 'open' || x.o.g === o.g || x.counts.length, `${x.o.title} for ${o.title}`); }
    for (const o of mine) assert.deepEqual(R.replacements({ ...R.askFor(o, { D, state: s, search }), late: true }).map((x) => x.o.crn), all.get(o.crn).slice(0, 3).map((x) => x.o.crn), 'Backups and Bidding name the same classes');
  }
  assert.ok(n > 100 && open > n / 2);
});
test('an interest reaches every class that Courses has under it, and the same subject comes before another one', { skip: !known }, async () => {
  const { search, read } = await with51(), l = [one(/^International Law$/), pro(CRIM, 'Kahan'), one(/^Administrative Law$/), one(/^Election Law/)], s = student(l.map((o) => o.crn), { prefs: { suggest: { own: { about: 'civil rights' } } } }), ask = { ...R.askFor(l[0], { D, state: s, search, read }), late: true };
  assert.ok(ask.liked.has(l[3].crn), 'Election Law is a civil rights class on Courses'); const five = R.replacements({ ...ask, max: 5 }); assert.match(five[0].why, /international and human rights law/); assert.ok(five.some((x) => x.liked === 'civil rights' && /Matches “civil rights”/.test(x.why))); const wills = five.findIndex((x) => /^Wills/.test(x.o.title)); assert.ok(wills < 0 || wills > five.findIndex((x) => x.liked));
});
test('a backup with fewer units says what is left when a waitlisted class fails too', { skip: !known }, () => {
  const [intl, kahan, admin, elect] = [one(/^International Law$/), pro(CRIM, 'Kahan'), one(/^Administrative Law$/), one(/^Election Law/)], social = one(/^Social Movements/), s = student([intl, kahan, admin, elect].map((o) => o.crn), { bids: { [T]: { status: { [intl.crn]: 'wait' } } } });
  assert.match(R.instead(elect, [social], { D, state: s }).says.join('. '), /^14 units in all, not 15\. Only 10 if you do not get International Law either/); assert.doesNotMatch(R.instead(intl, [social], { D, state: s }).says.join('. '), /Only/, 'the lost class is not counted twice');
});
// ---- round 53: the first answer is the one a student would take
test('a class with a paper is replaced by one with a paper, and the same days come before a longer week', { skip: !known }, async () => {
  const { search } = await with51(), [kahan, admin, prop, found, hist, elect] = [pro(CRIM, 'Kahan'), one(/^Administrative Law$/), one(/^Property and Regulation/), one(/^Foundations of American/), one(/^American Legal History/), one(/^Election Law/)], ask = (l, target, more = {}) => R.replacements({ ...R.askFor(target, { D, state: student(l.map((o) => o.crn), more), search }), late: true, max: 5 });
  const writes = (o) => /paper/i.test(o.ev); for (const [l, o] of [[[kahan, prop, found], found], [[hist, kahan, admin], hist], [[elect, kahan, admin], elect]]) assert.ok(writes(ask(l, o)[0].o), `${ask(l, o)[0].o.title} for ${o.title}`);
  assert.ok(writes(ask([hist, kahan, admin], admin, { prefs: { suggest: { own: { papers: true } } } })[0].o), 'also for an exam, when the student asked for papers');
  const week = ask([kahan, prop, found], prop); assert.ok(!week[0].o.m.some(([d]) => d > 3), 'no Thursday for a student who has none');
});
test('a class that clashes with a backup kept for another class is not the first answer', { skip: !known }, async () => {
  const { search } = await with51(), l = [pro(CRIM, 'Kahan'), one(/^Property and Regulation/), one(/^Foundations of American/)], hit = (a, b) => meet(a, b) || exams(a, b); let moved = 0;
  for (const o of l) for (const other of l) if (o !== other) { const s = student(l.map((x) => x.crn)), first = (x) => R.replacements({ ...R.askFor(x, { D, state: s, search }), late: true, max: 99 }), was = first(other).find((x) => x.o.g !== other.g).o;
    for (const k of first(o).filter((x) => x.o.g !== was.g && hit(x.o, was)).slice(0, 5)) { R.keepBackup(s, o, k.o); const now = first(other); if (now[0].o.g === other.g) continue; moved++; assert.ok(!hit(now[0].o, k.o) || now.every((x) => hit(x.o, k.o)), `${now[0].o.title} beside ${k.o.title}`); } }
  assert.ok(moved > 3);
});
test('when another section fits after one change, the change is named with what it costs', { skip: !known }, () => {
  const [kahan, bell, romano, tax] = [pro(CRIM, 'Kahan'), pro(CRIM, 'Bell'), pro(/^Business Organizations/, 'Romano'), one(/^Federal Income Tax/)], says = (l, more) => R.sectionsOut({ D, state: student(l.map((o) => o.crn), more), target: kahan });
  const ok = 'The section with Bell clashes with Business Organizations. Business Organizations with Sanga leaves room for it', perm = '. The section with Bell needs the professor’s permission'; assert.equal(bell.en, 'permission');
  assert.deepEqual(says([kahan, romano]), [ok + perm]); assert.deepEqual(says([kahan, romano, tax]), [`${ok}, but clashes with Federal Income Taxation${perm}`]);
  assert.deepEqual(says([kahan, romano], { bids: { [T]: { status: { [romano.crn]: 'in' } } } }), ['The section with Bell clashes with Business Organizations'], 'a seat one has is not given up');
});
test('"Not in" says when a class leaves more than one schedule, and the seats stand beside the last enrollment', { skip: !known }, async () => {
  await with51(); const { roomWords } = await import('../../site/js/lib/sizes.js'), kahan = pro(CRIM, 'Kahan'), s = student([kahan.crn]); assert.match(R.offText(kahan, s), / is off your schedule$/); s.sched[T].list[1].picks = [kahan.crn]; assert.match(R.offText(kahan, s), / is off all your schedules$/);
  assert.equal(roomWords(kahan, D), '34 enrolled in Spring 2026', '150 is what Yale gives most open classes');
});
test('a class that waits beside the schedule is no replacement for another one', { skip: !known }, () => {
  const [kahan, romano, tax] = [pro(CRIM, 'Kahan'), pro(/^Business Organizations/, 'Romano'), one(/^Federal Income Tax/)], s = student([kahan, romano, tax].map((o) => o.crn)); R.setResult(s, D, tax, 'wait'); R.replace(s, D, tax, [one(/^Federal Courts/)]); R.setResult(s, D, kahan, 'out');
  const l = R.replacements({ D, state: s, target: kahan, max: 99 }); assert.ok(l.length > 3 && !l.some((x) => x.o === tax));
});
// ---- round 54
test('a kept backup stays when another class is lost, and is named as long as nothing it meets is in its way', { skip: !known }, () => {
  const l = [pro(CRIM, 'Kahan'), one(/^International Law$/), one(/^Comparative Law/), one(/^Research Methods in Foreign/)], [, intl, comp] = l, fil = one(/^Federal Indian/), s = student(l.map((o) => o.crn)); R.keepBackup(s, comp, fil); assert.equal(R.backupOf(comp, s, D)?.o, fil);
  R.setResult(s, D, intl, 'out'); assert.equal(R.backupOf(comp, s, D)?.o, fil, 'too few units now, and still the backup'); assert.equal(R.lapsed(comp, s, D), null); const first = R.replacements({ ...R.askFor(comp, { D, state: s }), late: true }); assert.equal(first[0].o, fil); assert.equal(first[0].mine, true); assert.equal(new Set(first.map((x) => x.o.crn)).size, first.length, 'named once');
});
test('a backup that leaves too few units without a waitlisted class comes after every one that does not', { skip: !known }, async () => {
  const { search } = await with51(), [crim, ev, admin, intl] = [pro(CRIM, 'Kahan'), one(/^Evidence$/), one(/^Administrative Law$/), one(/^International Law$/)], s = student([crim, ev, admin, intl].map((o) => o.crn), { bids: { [T]: { status: { [crim.crn]: 'in', [ev.crn]: 'wait' } } } });
  const l = R.replacements({ ...R.askFor(admin, { D, state: s, search }), late: true, max: 99 }).filter((x) => x.o.u >= 2), thin = l.map((x) => R.instead(admin, [x.o, ...x.also], { D, state: s }).says.some((t) => /^Only \d+ if you do not get Evidence/.test(t)));
  assert.ok(thin.includes(true) && thin.includes(false)); assert.equal(thin.indexOf(true), thin.filter((x) => !x).length, l.map((x, i) => `${+thin[i]} ${x.o.title}`).join());
});
