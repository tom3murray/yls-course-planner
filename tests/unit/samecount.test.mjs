// One student, one number: units, classes, exams and what the degree still needs are counted alike on every page that shows them. 250 random students, and the words the pages print.
import test from 'node:test'; import assert from 'node:assert/strict'; import { readFileSync } from 'node:fs';
import { indexCore } from '../../site/js/lib/data.js'; import * as store from '../../site/js/lib/store.js'; import * as P from '../../site/js/lib/planops.js'; import { setResult } from '../../site/js/lib/results.js';
import { totals, withUnits, unitLine } from '../../site/js/lib/schedule.js'; import { workLine, workCount } from '../../site/js/lib/exams.js'; import { audit } from '../../site/js/lib/requirements.js'; import { encodeShare, decodeShare } from '../../site/js/lib/share.js';
import { makeICS } from '../../site/js/lib/ics.js'; import { compareRows } from '../../site/js/components/compare.js'; import { asLines, examLine } from '../../site/js/components/offer.js'; import { reqsView, summary } from '../../site/js/components/reqs.js';
import { visit, watched } from '../../site/js/lib/changelist.js'; import { holds } from '../../site/js/views/mydata.js'; import { readPlan } from '../../site/js/views/shared.js';
const D = indexCore(JSON.parse(readFileSync(new URL('../fixtures/core.json', import.meta.url)))), N = D.next, all = D.byTerm.get(N).filter((o) => !o.hid), of = (c) => D.offering.get(`${N}-${c}`), later = ['202703', '202801', '202803', '202901'];
let seed = 47; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647, any = (l) => l[Math.floor(rnd() * l.length)], times = (k, f) => Array.from({ length: k }, f);
const halves = (o) => [o, ...(o.pair ?? []).map(of).filter(Boolean)], clinics = all.filter((o) => o.pair?.length), choice = all.filter((o) => /option/i.test(o.ev)), loose = all.filter((o) => o.u2);
const some = () => [...new Set([...times(Math.floor(rnd() * 4), () => any(all)), ...(rnd() < 0.4 ? [any(choice)] : []), ...(rnd() < 0.3 ? [any(loose)] : []), ...(rnd() < 0.5 ? rnd() < 0.8 ? halves(any(clinics)) : [any(clinics)] : [])].map((o) => o.crn))];
function student() {
  store.replaceAll(store.blank()); store.useCatalog(D);
  store.update('plan', (s) => {
    const y = any([2024, 2025, 2026]); if (rnd() < 0.9) Object.assign(s.profile, { start: `${y}03`, grad: `${y + 3}01` });
    s.sched[N] = { active: Math.floor(rnd() * 3), list: ['A', 'B', rnd() < 0.3 ? 'Plan for bidding' : 'C'].map((name) => ({ name, picks: some() })) };
    for (const t of later) { const l = times(Math.floor(rnd() * 4), () => ({ g: any(D.groups).id })); if (rnd() < 0.3) for (const o of halves(any(clinics))) l.push({ g: o.g }); if (l.length) s.plan[t] = l; }
    if (rnd() < 0.25) s.plan[N] = [{ custom: 'Supervised research', kind: 'research', u: any([1, 2, 3]) }];
    for (const c of s.sched[N].list[s.sched[N].active].picks) { const o = of(c); if (o.u2 && rnd() < 0.5) (s.plan[N] ??= []).push({ g: o.g, crn: c, live: 1, u: o.u2 }); }
  });
  for (const c of [...store.picksOf(N)]) if (rnd() < 0.3) store.update('schedule', (s) => setResult(s, D, of(c), any(['in', 'wait', 'out'])));
  return store.get();
}
const num = (t) => t.match(/\d+(\.\d+)?/g)?.map(Number) ?? [];

test('250 random students: units, classes, exams and requirements agree on every page', async () => {
  let clinicsSeen = 0, eithers = 0, own = 0, shared = 0;
  for (let i = 0; i < 250; i++) {
    const s = structuredClone(student()), x = s.sched[N], os = store.picksOf(N, undefined, s).map(of), entries = s.plan[N], marks = s.bids[N]?.status, t = totals(withUnits(os, entries, marks), entries), at = JSON.stringify({ i, picks: x.list.map((l) => l.picks), active: x.active, entries, marks });
    if (t.count < os.length) clinicsSeen++; if (t.own) own++;
    // Units: Schedule, My plan, the degree check, Compare.
    const e = P.effectiveTerm(s, N, D).entries, listed = e.every((y) => !y.g || P.offeringOf(y, N, D)); if (!P.isAway(s, N)) { assert.equal(listed, true, at); assert.deepEqual([P.totalUnits(e, N, D), P.maxUnits(e, N, D)], [t.lo, t.hi], 'My plan: ' + at); }
    const a = audit(s, D).terms.find((y) => y.code === N); if (a && s.profile.start && s.profile.grad >= N) assert.deepEqual([a.lo, a.hi], [t.lo, t.hi], 'degree check: ' + at);
    const cols = x.list.map((l, k) => ({ i: k, os: l.picks.map(of), lost: 0 })), rows = new Map(compareRows(cols, { D, state: s, term: N }).map((r) => [r.id, r]));
    if (t.hi) assert.deepEqual(num(rows.get('units').cells[x.active].lead.split(/, .*waitlisted/)[0]), t.lo === t.hi ? [t.lo] : [t.lo, t.hi], 'Compare: ' + at);
    for (const c of cols) { const r = (id) => rows.get(id).cells[c.i], count = totals(c.os).count;
      // Classes: Schedule, its list, Compare. A clinic with its fieldwork is one.
      assert.equal(asLines(c.os, D).length, count, at); assert.equal(r('classes').items.length, count, at); assert.equal(r('sizes').items.length, count, at); const said = / in (\d+) class/.exec(unitLine(totals(c.os)).join(''))?.[1]; if (said) assert.equal(+said, count, at);
      // Exams: Compare, the rows of My classes and the calendar. "Exam or paper" is never one of the exams.
      const lines = c.os.map(examLine), either = lines.filter((y) => /, or a paper$/.test(y)).length, must = lines.filter((y) => /^Exam/.test(y)).length - either; if (either) eithers++;
      assert.equal(r('exams').lead, [must && `${must} exam${must === 1 ? '' : 's'}`, either && `${either} exam or paper`].filter(Boolean).join(', ') || 'No exams', at); assert.equal(workLine(c.os), r('exams').lead);
      assert.equal(r('exams').items.length, must + either, at); assert.equal(r('papers').items.length - either, workCount(c.os, true).find(([, w]) => /^papers?$/.test(w))?.[0] ?? 0, at);
      const ics = (makeICS(c.os, N) ?? '').replace(/\r\n /g, ''); assert.equal((ics.match(/SUMMARY:Exam.*or a paper/g) ?? []).length, c.os.filter((o) => o.ex && /option/i.test(o.ev)).length, at); }
    // Catalog changes, and the line of a backup.
    const has = watched(s, D), filled = x.list.filter((l) => l.picks.length), now = os.length ? t.count : filled.length ? totals(filled[0].picks.map(of)).count : 0; if (filled.length < 2) assert.equal(has.classes.length, now, 'Catalog changes: ' + at); assert.equal(has.classes.length, totals([...new Set(filled.flatMap((l) => l.picks))].map(of)).count, 'Catalog changes, all schedules: ' + at); assert.equal(has.scheds, filled.length, at);
    const back = holds(s, D), crns = [...new Set(filled.flatMap((l) => l.picks))]; if (crns.length) assert.equal(num(back)[0], totals(crns.map(of)).count, back); if (filled.length === 1) assert.equal(num(back)[0], now, back);
    const planned = Object.keys(s.plan).filter((y) => y > N).reduce((k, y) => k + s.plan[y].filter((z, _, l) => !P.isTucked(z, l, D)).length, 0); assert.equal(+(/(\d+) courses? planned for later/.exec(back)?.[1] ?? 0), planned, back);
    // A shared schedule, and a shared plan with what its owner still needs. A waitlist stays private, so those students are left out.
    if (os.length) { const d = await decodeShare(await encodeShare({ kind: 'schedule', term: N, crns: os.map((o) => o.crn), units: Object.fromEntries(withUnits(os, entries).flatMap((o, k) => (o === os[k] ? [] : [[o.crn, o.u]]))) })), l = d.crns.map(of), y = totals(withUnits(l, Object.entries(d.units ?? {}).map(([crn, u]) => ({ crn, u })))); assert.deepEqual([y.lo + t.own, y.hi + t.own, y.count], [t.lo, t.hi, t.count], 'shared schedule: ' + at); }
    if (s.profile.start && !Object.keys(marks ?? {}).length) { shared++;
      const plan = { ...s.plan, [N]: e }, d = await decodeShare(await encodeShare({ kind: 'plan', start: s.profile.start, grad: s.profile.grad, plan, profile: s.profile, room: P.roomOf(s, D) })), { theirs } = readPlan(d, D);
      const say = (z) => { const v = reqsView(z, D), { items } = audit(z, D); return [...v.rows, ...v.totals, ...v.settled].map((q) => `${q.id} ${q.status} ${q.have + q.planned}`).sort().concat(JSON.stringify(items.map((q) => [q.id, q.have, q.planned]))); };
      assert.deepEqual(say(theirs), say(s), 'shared plan: ' + at); for (const y of [N, ...later]) assert.deepEqual([P.totalUnits(theirs.plan[y], y, D), P.maxUnits(theirs.plan[y], y, D)], [P.totalUnits(P.effectiveTerm(s, y, D).entries, y, D), P.maxUnits(P.effectiveTerm(s, y, D).entries, y, D)], at); }
  }
  assert.ok(clinicsSeen > 50 && eithers > 100 && own > 30 && shared > 50, JSON.stringify({ clinicsSeen, eithers, own, shared }));
});
test('a first visit to Catalog changes stays a first visit for the whole evening', () => {
  store.replaceAll(store.blank()); const t0 = Date.parse('2027-01-02T20:00:00Z'), go = (min) => { visit(store, [], { checkedAt: '2027-01-02T00:00:00Z' }, t0 + min * 6e4); return store.get().prefs.changes.again; };
  assert.deepEqual([go(0), go(10), go(90), go(24 * 60), go(24 * 60 + 5)], [false, false, false, true, true]);
});
