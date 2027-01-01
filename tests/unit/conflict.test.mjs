// Does a semester fit a course and the professor hoped for? Checked on every course in the real data against the offerings themselves, without the helpers of the site.
import test from 'node:test'; import assert from 'node:assert/strict'; import { readFileSync } from 'node:fs';
import { indexCore } from '../../site/js/lib/data.js'; import * as P from '../../site/js/lib/planops.js'; import { whoIn } from '../../site/js/lib/usual.js';
const D = indexCore(JSON.parse(readFileSync(new URL('../../site/data/core.json', import.meta.url)))), SIDES = ['fall', 'spring'], other = { fall: 'spring', spring: 'fall' };
const season = (t) => (t.endsWith('3') ? 'fall' : 'spring'),
  rec = (g) => { const was = D.groups.find((x) => x.id === g.was)?.off ?? []; return [...was.filter((o) => o.t < g.off[0].t), ...g.off]; }, // a divided class also ran while it was whole
  ran = (g, s, who) => new Set(rec(g).filter((o) => season(o.t) === s && (!who || o.prof.includes(who))).map((o) => o.t)).size;
const open = Array.from({ length: 5 }, (_, i) => P.addTerms(D.next, i + 1)), termsIn = (s) => open.filter((t) => season(t) === s);
const gid = (title) => D.groups.find((g) => g.title === title).id, at = (g, t, prof) => { const c = P.conflict(g, t, prof, D, open); return c && [c.level, c.short, c.better]; };

test('never a warning where the site itself puts a course, nor for the professors it names there', () => {
  let asked = 0, warned = 0, named = 0;
  for (const g of D.groups) {
    const own = P.seasonFor(g.id, D); if (P.conflict(g.id, own, null, D)) warned++; 
    for (const s of SIDES) { if (own === s) for (const t of termsIn(s)) { asked++; if (P.conflict(g.id, t, null, D, open)) warned++; }
      for (const t of [s, ...termsIn(s)]) for (const x of whoIn(g, s, D, t)?.people ?? []) for (const n of x.names) { named++; assert.notEqual(P.conflict(g.id, t, n, D)?.level, 'prof', `${g.id}, ${t}, ${n}`); } }
  }
  assert.ok(asked > 700 && named > 1000); assert.equal(warned, 0);
});
test('every course, both seasons: a warning means the record is thinner here than there, and a course of every fall and spring has none', () => {
  let n = 0;
  for (const g of D.groups) for (const s of SIDES) {
    if (g.yl) continue; // yearlong courses have rules of their own (yearlong.test.mjs)
    const c = P.conflict(g.id, s, null, D), here = ran(g, s), there = ran(g, other[s]), at = `${g.id}, ${s}: ${here} and ${there}`;
    assert.equal(!!c, here < 2 && there > here, at); if (!c) continue; n++; assert.equal(c.level, 'unlikely', at); assert.ok(c.long.includes(' may not run '), at);
    assert.ok(c.short.includes(s) ? /^Rarely/.test(c.short) && here === 1 : c.short.includes(other[s]), at);
    for (const t of termsIn(s)) { const b = P.conflict(g.id, t, null, D, open); assert.equal(b.short, c.short, at); assert.equal(P.rareIn(g.id, t, D), null, 'one warning, not two'); if (b.better) { assert.equal(season(b.better), other[s], at); assert.equal(P.conflict(g.id, b.better, null, D), null, at); assert.equal(P.rareIn(g.id, b.better, D), null, at); } }
  }
  assert.ok(n > 300, String(n));
});
test('every professor of every course: a warning whenever they teach it only or mostly and last in the other season, never else, and the better term fits them', () => {
  const kinds = { only: 0, mostly: 0 };
  for (const g of D.groups) for (const who of new Set(rec(g).flatMap((o) => o.prof))) for (const s of SIDES) for (const t of [s, ...termsIn(s)]) {
    const c = P.conflict(g.id, t, who, D, open), at = `${g.id}, ${who}, ${t}`, here = ran(g, s, who), there = ran(g, other[s], who);
    const lately = rec(g).filter((o) => season(o.t) === s).map((o) => o.t).sort().at(-1), last = rec(g).some((o) => o.t === lately && o.prof.includes(who)), named = whoIn(g, s, D, t)?.people.some((x) => x.names.includes(who));
    const want = there > 0 && (!here || (here === 1 && there > 1 && !last)) && !named; // four falls and four springs: once is rarely
    if (!['unlikely', 'year'].includes(c?.level)) assert.equal(c?.level === 'prof', want, `${at}: ${here} here, ${there} there`);
    if (c?.level === 'prof') { kinds[here ? 'mostly' : 'only']++; assert.ok(c.long.startsWith(who), at); assert.equal(/mostly/.test(c.short), here > 0, at); const counts = [...c.long.matchAll(/(\d+) of the last \d+ (fall|spring)s/g)]; for (const [, n, x] of counts) assert.equal(+n, ran(g, x, who), at); if (!counts.length) assert.equal(there, 1, at);
      const rest = new Set(rec(g).filter((o) => season(o.t) === s).flatMap((o) => o.prof).filter((p) => p !== who)); assert.equal(/taught by/.test(c.long), rest.size > 0, at); const more = c.long.match(/ and (\d+) others\.$/); if (rest.size > 3) assert.equal(+more[1], rest.size - 2, at); }
    if (c?.better) assert.equal(P.conflict(g.id, c.better, who, D), null, at);
  }
  assert.ok(kinds.only > 300 && kinds.mostly > 50, JSON.stringify(kinds));
});
test('the sentences: whole, without a gap, a doubled word or a name cut from a list without saying so', () => {
  for (const g of D.groups) for (const who of [null, ...new Set(g.off.flatMap((o) => o.prof))]) for (const t of ['fall', 'spring', D.next, ...open]) {
    const c = P.conflict(g.id, t, who, D, open), r = !who && /^\d/.test(t) && P.rareIn(g.id, t, D); for (const x of [c, r]) if (x) { const at = `${g.id}, ${who}, ${t}: ${x.short} | ${x.long}`;
      assert.match(x.long, /^[A-Z].*\.$/, at); assert.doesNotMatch(x.short + ' ' + x.long, /undefined|null|NaN|  |\.\.|, ,|,\.| (\w+) \1 |\b1 (falls|springs)\b|\b1 others/, at); assert.ok(x.short.length < 60 && !x.short.endsWith('.'), at); }
    if (c?.level === 'no' && who && /not with/.test(c.long)) { const all = new Set(g.off.filter((o) => o.t === t).flatMap((o) => o.prof)); if (all.size > 3) assert.match(c.long, /and \d+ others, not with/); else for (const p of all) assert.ok(c.long.includes(p), c.long); }
  }
});
test('two professors of one course with the same last name are told apart, and a semester that the student has no more is not offered', () => {
  const o = (t, p) => ({ id: t + '-1', t, crn: '1', g: 'x', title: 'X', prof: [p], req: [], u: 3 }), core = { terms: ['202303', '202401', '202403', '202501', '202503', '202601', '202603', '202701'].map((code) => ({ code })), next: '202701', groups: [{ id: 'x', title: 'X', fc: { fall: 0.8, spring: 0.8 } }],
    offerings: ['202303', '202403', '202503', '202603'].map((t) => o(t, 'George Priest')).concat(['202401', '202501', '202601', '202701'].map((t) => o(t, 'Claire Priest'))), profs: [{ id: 'g', name: 'George Priest' }, { id: 'c', name: 'Claire Priest' }] }, T = indexCore(core);
  assert.equal(P.conflict('x', '202703', 'Claire Priest', T).short, 'Claire Priest teaches it in spring'); assert.equal(P.conflict('x', '202703', 'Claire Priest', T, ['202703', '202803']).better, null); assert.equal(P.conflict('x', '202703', 'Claire Priest', T, ['202703', '202801']).better, '202801');
  assert.equal(P.conflict('x', 'spring', 'George Priest', T).better, 'fall'); assert.equal(P.conflict('x', 'spring', 'George Priest', T, ['202801']).better, null, 'no fall is left'); assert.equal(P.conflict('x', 'fall', 'Claire Priest', T, ['202703']).better, 'spring', 'next semester is a spring');
  for (const k of ['either', 'room', '', null, undefined, '202603', '202702']) assert.equal(P.conflict('x', k, 'Claire Priest', T), null, String(k)); for (const g of D.groups) assert.equal(P.rareIn(g.id, 'room', D), null);
});
test('next semester: only what the catalog says', () => {
  for (const g of D.groups) { const here = g.off.filter((o) => o.t === D.next), c = P.conflict(g.id, D.next, null, D); assert.equal(c?.level ?? null, !here.length ? 'no' : g.yl?.from === other[season(D.next)] ? 'year' : null, g.id); if (!c) for (const o of here) for (const p of o.prof) assert.equal(P.conflict(g.id, D.next, p, D), null, g.id); }
});
test('real courses', { skip: D.next !== '202701' && 'written for Spring 2027' }, () => {
  assert.deepEqual(at(gid('Evidence'), '202703', 'Stephen Carter'), ['prof', 'Carter teaches it in spring', '202801']); assert.equal(at(gid('Evidence'), '202703'), null); assert.equal(at(gid('Evidence'), '202801', 'Stephen Carter'), null);
  assert.match(P.conflict(gid('Evidence'), '202703', 'Stephen Carter', D).long, /only in spring, in 4 of the last 4 springs\. In fall it was taught by Kahan and Shechtman\.$/);
  assert.deepEqual(at(gid('Criminal Law and Administration'), '202703', 'Dan Kahan'), ['prof', 'Kahan mostly teaches it in spring', '202801']); assert.equal(at(gid('Advanced Housing Clinic Fieldwork: Eviction Defense'), '202703'), null);
  assert.deepEqual(at(gid('Federal Courts'), '202801'), ['unlikely', 'Usually in fall', '202803']); assert.equal(at(gid('Federal Courts'), '202703'), null);
});
