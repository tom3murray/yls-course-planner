import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { indexCore } from '../../site/js/lib/data.js';
import { teachers, likelyTeacher } from '../../site/js/lib/profhist.js';

const core = indexCore(JSON.parse(readFileSync(new URL('../../site/data/core.json', import.meta.url))));

// The data as it looked before `term` was listed.
function before(term) {
  const offerings = core.offerings.filter((o) => o.t < term), ids = new Set(offerings.map((o) => o.id));
  const cut = (x) => x.map((r) => ({ ...r, offered: r.offered.filter((i) => ids.has(i)) })).filter((r) => r.offered.length);
  return indexCore({ terms: core.terms.filter((t) => t.code < term), next: core.next, offerings, groups: cut(core.groups), profs: cut(core.profs) });
}
function backtest() {
  const full = indexCore(structuredClone(core));
  const r = { total: 0, said: 0, hit: 0, lastHit: 0, sure: 0, sureHit: 0 };
  for (const t of core.terms.slice(-3)) {
    const D = before(t.code);
    for (const g of D.groups) {
      const truth = new Set(full.group.get(g.id).off.filter((o) => o.t === t.code).flatMap((o) => o.prof));
      if (!truth.size || !g.off.some((o) => o.prof.length)) continue;
      r.total++;
      const last = g.off.filter((o) => o.prof.length).at(-1);
      if (last.prof.some((n) => truth.has(n))) r.lastHit++;
      const p = likelyTeacher(g, t.season, D);
      if (!p) continue;
      r.said++; const ok = p.names.some((n) => truth.has(n)); if (ok) r.hit++;
      if (p.p >= 0.7) { r.sure++; if (ok) r.sureHit++; }
    }
  }
  return r;
}
const pct = (a, b) => `${a}/${b} = ${Math.round((100 * a) / b)}%`;

test('predicts the teacher of recurring courses in hidden terms', () => {
  const r = backtest();
  console.log(`teacher backtest: when it names someone ${pct(r.hit, r.said)}; names someone for ${pct(r.said, r.total)}; p>=0.7 ${pct(r.sureHit, r.sure)}; last-teacher baseline ${pct(r.lastHit, r.total)}`);
  assert.ok(r.hit / r.said > 0.8);
});

const mk = (rows) => {
  const offerings = rows.map(([t, prof], i) => ({ id: t + '-' + i, t, prof, g: 'g' }));
  const names = [...new Set(rows.flatMap((r) => r[1]))];
  return indexCore({
    terms: ['202303', '202401', '202403', '202501'].map((c) => ({ code: c, season: c.endsWith('03') ? 'fall' : 'spring' })), next: '202501', offerings,
    groups: [{ id: 'g', offered: offerings.map((o) => o.id) }],
    profs: names.map((n) => ({ id: n.toLowerCase(), name: n, offered: offerings.filter((o) => o.prof.includes(n)).map((o) => o.id) })),
  });
};

test('teachers counts terms once, and likelyTeacher explains itself', () => {
  const D = mk([['202401', ['Ada']], ['202401', ['Ada']], ['202501', ['Ada']]]), g = D.group.get('g');
  assert.deepEqual(teachers(g, D)[0], { id: 'ada', name: 'Ada', times: 2, terms: ['202401', '202501'], last: '202501', fall: 0, spring: 2 });
  assert.equal(likelyTeacher(g, 'spring', D).why, 'Taught it in 2 of the last 2 springs');
});

test('says nothing when history is split or missing', () => {
  const split = mk([['202401', ['Ada']], ['202401', ['Bo']]]);
  assert.equal(likelyTeacher(split.group.get('g'), 'spring', split), null);
  const none = mk([['202401', []]]);
  assert.equal(likelyTeacher(none.group.get('g'), 'spring', none), null);
});

test('a teaching team is named in catalog order, not alphabetically', () => {
  const D = mk([['202401', ['Zoe', 'Ada']], ['202501', ['Zoe', 'Ada']]]), x = likelyTeacher(D.group.get('g'), 'spring', D);
  assert.equal(x.name, 'Zoe and Ada'); assert.equal(x.id, 'zoe');
  const big = mk([['202501', ['Zoe', 'Ada', 'Mo', 'Bo']]]); assert.equal(likelyTeacher(big.group.get('g'), 'spring', big).name, 'Zoe, Ada, and 2 others');
});
