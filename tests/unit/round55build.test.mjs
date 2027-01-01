// Round 55: the builder, its backups and the Schedule page give one answer. Counts of papers, interests that a kept class answers, why a backup fits no more, and what is left after a schedule is cleared.
import test from 'node:test'; import assert from 'node:assert/strict'; import { readFileSync } from 'node:fs';
import { indexCore } from '../../site/js/lib/data.js'; import * as S from '../../site/js/lib/store.js'; import * as R from '../../site/js/lib/results.js'; import { buildSchedules } from '../../site/js/lib/suggest.js'; import { workLine } from '../../site/js/lib/exams.js'; import { worksOfTerm } from '../../site/js/lib/usual.js';
import { conflicts, clashesWith, examIssues } from '../../site/js/lib/schedule.js'; import { makeSearch } from '../../site/js/lib/search.js'; import { interests } from '../../site/js/lib/interests.js';
const D = indexCore(JSON.parse(readFileSync(new URL('../fixtures/core.json', import.meta.url)))), T = D.next, now = D.byTerm.get(T), of = (c) => D.offering.get(`${T}-${c}`), known = T === '202701', one = (re) => now.find((o) => re.test(o.title) && !o.hid); S.useCatalog(D);
const search = makeSearch(D), read = interests({ D, S: search, onRead() {} }), plain = now.filter((o) => o.en !== 'clinic' && !o.hid && !o.yl && !o.req.includes('first') && o.m.length && o.u >= 2), meets = (a, b) => conflicts([a, b]).length || examIssues([a, b]).some((e) => e.k === 'overlap');
let seed = 55; const rnd = (k) => (seed = (seed * 16807) % 2147483647) % k, week = (from, units) => { const l = [...from]; for (let i = 0; i < 90 && l.reduce((n, o) => n + o.u, 0) < units; i++) { const o = plain[rnd(plain.length)]; if (!l.some((x) => x.g === o.g || meets(x, o))) l.push(o); } return l; };
const student = (l, more = {}) => S.migrate({ v: 1, profile: { start: '202603', grad: '202901' }, plan: {}, sched: { [T]: { active: 0, list: [{ name: 'A', picks: l.map((o) => o.crn) }, { name: 'B', picks: [] }, { name: 'C', picks: [] }] } }, ...more });
const swept = (s, l) => R.answers({ ...R.askFor(l[0], { D, state: s, read, search }), late: true }).get(l[0].crn);

test('papers are counted alike on the cards of the builder, the Schedule page and My plan: 600 random weeks, and every schedule built', () => {
  let papers = 0; const same = (l, write) => { const a = workLine(l, true, write), b = worksOfTerm(l.map((o) => ({ g: o.g, crn: o.crn })), T, D, write), bare = (t) => t.replace(/^No exams(, )?/, '').replace(/ \(.*?\)/, ''); papers += /paper/.test(a); assert.equal(bare(a), b, l.map((o) => `${o.title}: ${o.ev}`).join()); };
  for (let i = 0; i < 600; i++) { const l = week([], 8 + rnd(8)); same(l, l.filter((o) => /paper option/i.test(o.ev) && rnd(2)).map((o) => o.crn)); }
  for (const papers of [false, true]) for (const exams of [null, 1]) for (const r of buildSchedules({ D, state: student([]), choices: { closed: true, papers, exams } })) same(r.crns.map(of), r.papers);
  assert.ok(papers > 300, papers); for (const f of ['suggest', 'seats']) { const t = readFileSync(new URL(`../../site/js/components/${f}.js`, import.meta.url), 'utf8'); for (const [, arg] of t.matchAll(/work(?:Count|Line)\(\w+, ([^,]+),/g)) assert.equal(arg, 'true', `${f}.js counts the papers too`); }
});
test('a class the student has does not meet an interest, and a related one that fits is offered', { skip: !known }, () => {
  const adv = one(/^Advanced Constitutional Law: Federalism/), cyber = one(/^Cybersecurity Policy/), go = (w) => buildSchedules({ D, state: student([adv]), keep: [adv.crn], topics: read(w), choices: { closed: true } });
  const a = go('national security'); assert.ok(a.length && !a.some((r) => r.line.includes('Related to'))); assert.equal(a.missed[0].akin, 0); assert.equal(a.missed[0].kin, true); assert.ok(a.asks.some((y) => y.o === cyber));
  const b = go('constitutional law'); assert.equal(b.missed[0].had, adv); assert.ok(b.missed[0].akin > 0); assert.ok(!b.some((r) => r.line.includes('For “constitutional law”') || r.line.includes('Goes without “constitutional law”')));
});
test('a lost class on what the student typed gives way to a class on the same, limited seats or not, and one open to anyone comes before those', { skip: !known }, () => {
  const fit = one(/^Federal Income Tax/), gift = one(/^Estate and Gift/); let n = 0;
  for (let i = 0; i < 40; i++) { const l = week([fit], 13), s = student(l, { prefs: { suggest: { own: { about: 'tax' } } } }), all = swept(s, l), x = all.find((y) => y.o === gift); if (!x || x.against.length || [gift, ...l.slice(1)].reduce((k, o) => k + (o.gm === 3 ? 0 : o.u), 0) < 9) continue; n++; // 9 graded units are required, and come first
    assert.ok(all[0].liked === 'tax', `${all[0].o.title} before ${gift.title}`); } assert.ok(n > 10, n);
  for (const w of ['constitutional law', 'international law', 'civil rights']) for (let i = 0; i < 15; i++) { const on = plain.filter((o) => read(w)[0].crns.includes(o.crn)), l = week([on[rnd(on.length)]], 13), [first] = swept(student(l, { prefs: { suggest: { own: { about: w } } } }), l); assert.ok(!first || first.o.en === 'open' || first.o.g === l[0].g || first.liked || first.counts.length, first?.o.title); }
});
test('a backup that fits no more says why, and the reason is true', () => {
  let n = 0; const kinds = new Set();
  for (let i = 0; i < 400; i++) {
    const l = week([], 9 + rnd(8)), o = l[0], x = plain[rnd(plain.length)], s = student(l); if (x === o) continue; R.keepBackup(s, o, x); const why = R.whyLapsed(o, s, D), rest = l.slice(1), names = (k) => k.every((y) => why.includes(y.title)); assert.equal(!!why, !!R.lapsed(o, s, D)); if (!why) continue; n++; kinds.add(why.split(' ').slice(0, 2).join(' '));
    if (/^clashes/.test(why)) { const c = clashesWith(x, rest); assert.ok(c.length && names(c), why); } else if (/^has its exam/.test(why)) assert.ok(examIssues([x, ...rest]).some((e) => e.k === 'overlap' && (e.a === x || e.b === x)), why); else if (/^would make/.test(why)) assert.equal(+why.match(/[\d.]+/)[0], [x, ...rest].reduce((k, y) => k + y.u, 0)); else if (/already$/.test(why)) assert.ok(rest.some((y) => y.g === x.g), why); else assert.match(why, /^(usually needs|covers the same subject as|is already taken|no longer fits)/);
  }
  assert.ok(n > 100 && kinds.size > 3, `${n} ${[...kinds]}`);
});
test('a backup with limited seats stays when the interest it came from is cleared', { skip: !known }, () => {
  const fit = one(/^Federal Income Tax/), gift = one(/^Estate and Gift/), s = student([fit]); delete s.prefs.suggest; gift.wl && Object.assign(gift, { wl: 0 }); R.keepBackup(s, fit, gift); assert.equal(R.backupOf(fit, s, D)?.o, gift); assert.equal(R.whyLapsed(fit, s, D), ''); gift.wl = 1;
});
test('clearing a schedule takes the answers that taking off each class would take, and "Waitlisted" stays', () => {
  const [a, b, c, d] = week([], 16), s = student([a, b, c]); s.sched[T].list[1].picks = [b.crn]; for (const [o, v] of [[a, 'wait'], [b, 'in'], [c, 'out']]) R.setResult(s, D, o, v); R.setResult(s, D, d, 'in');
  R.cleared(s, T, 0); assert.deepEqual(s.sched[T].list[0].picks, []); assert.equal(s.sched[T].list[0].out, undefined); assert.deepEqual(s.bids[T].status, { [a.crn]: 'wait', [b.crn]: 'in' }, 'in the other schedule one is still in'); R.cleared(s, T, 1); assert.deepEqual(s.bids[T].status, { [a.crn]: 'wait' });
});
