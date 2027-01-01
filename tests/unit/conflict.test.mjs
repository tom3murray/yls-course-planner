// Does a semester fit a course and the professor hoped for? Checked on every course in the real data against the offerings themselves, without the helpers of the site.
import test from 'node:test'; import assert from 'node:assert/strict'; import { readFileSync } from 'node:fs';
import { indexCore } from '../../site/js/lib/data.js'; import * as P from '../../site/js/lib/planops.js'; import { whoIn } from '../../site/js/lib/usual.js';
const D = indexCore(JSON.parse(readFileSync(new URL('../../site/data/core.json', import.meta.url)))), SIDES = ['fall', 'spring'], other = { fall: 'spring', spring: 'fall' };
const season = (t) => (t.endsWith('3') ? 'fall' : 'spring'), ran = (g, s, who) => new Set(g.off.filter((o) => season(o.t) === s && (!who || o.prof.includes(who))).map((o) => o.t)).size;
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
    const c = P.conflict(g.id, s, null, D), here = ran(g, s), there = ran(g, other[s]), at = `${g.id}, ${s}: ${here} and ${there}`;
    assert.equal(!!c, here < 2 && there > here, at); if (!c) continue; n++; assert.equal(c.level, 'unlikely', at); assert.ok(c.long.includes(' may not run '), at);
    assert.ok(c.short.includes(s) ? /^Rarely/.test(c.short) && here === 1 : c.short.includes(other[s]), at);
    for (const t of termsIn(s)) { const b = P.conflict(g.id, t, null, D, open); assert.equal(b.short, c.short, at); assert.equal(P.rareIn(g.id, t, D), null, 'one warning, not two'); if (b.better) { assert.equal(season(b.better), other[s], at); assert.equal(P.conflict(g.id, b.better, null, D), null, at); assert.equal(P.rareIn(g.id, b.better, D), null, at); } }
  }
  assert.ok(n > 300, String(n));
});
test('every professor of every course: a warning only for a season in which they never taught it, and the better term fits them', () => {
  for (const g of D.groups) for (const who of new Set(g.off.flatMap((o) => o.prof))) for (const s of SIDES) for (const t of termsIn(s)) {
    const c = P.conflict(g.id, t, who, D, open), at = `${g.id}, ${who}, ${t}`; if (c?.level === 'prof') { assert.equal(ran(g, s, who), 0, at); assert.ok(ran(g, other[s], who) > 0, at); assert.ok(c.long.includes(who), at); }
    if (c?.better) assert.equal(P.conflict(g.id, c.better, who, D), null, at);
  }
});
test('next semester: only what the catalog says', () => {
  for (const g of D.groups) { const here = g.off.filter((o) => o.t === D.next), c = P.conflict(g.id, D.next, null, D); assert.equal(c?.level ?? null, here.length ? null : 'no', g.id); for (const o of here) for (const p of o.prof) assert.equal(P.conflict(g.id, D.next, p, D), null, g.id); }
});
test('real courses', { skip: D.next !== '202701' && 'written for Spring 2027' }, () => {
  assert.deepEqual(at(gid('Evidence'), '202703', 'Stephen Carter'), ['prof', 'Carter teaches it in spring', '202801']); assert.equal(at(gid('Evidence'), '202703'), null); assert.equal(at(gid('Evidence'), '202801', 'Stephen Carter'), null);
  assert.match(P.conflict(gid('Evidence'), '202703', 'Stephen Carter', D).long, /only in spring, in 4 of the last 4 springs\. Fall has been Kahan or Shechtman\.$/);
  assert.deepEqual(at(gid('Federal Courts'), '202801'), ['unlikely', 'Usually in fall', '202803']); assert.equal(at(gid('Federal Courts'), '202703'), null);
});
