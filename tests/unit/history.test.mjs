// The history of a course must be the record itself: every fall and spring, every class, every professor, every enrollment, nothing twice and nothing added.
// Checked on every course against the offerings and the enrollment file, without the helpers of the site. That core.json is a true copy of the catalog is checked by tests/data-integrity.mjs.
import test from 'node:test'; import assert from 'node:assert/strict'; import { readFileSync } from 'node:fs';
import { indexCore } from '../../site/js/lib/data.js'; import { sizeOf, useSizes } from '../../site/js/lib/sizes.js'; import { historyOf } from '../../site/js/components/history.js'; import { recordOf, regularity, regularWords } from '../../site/js/lib/regular.js'; import { whoLine } from '../../site/js/components/addplan.js';
const J = (f) => JSON.parse(readFileSync(new URL('../../site/data/' + f, import.meta.url))), D = indexCore(J('core.json')), E = J('enrollment.json').terms;
const main = D.terms.map((t) => t.code).filter((t) => /0[13]$/.test(t)).sort(), side = (t) => (t.endsWith('3') ? 'fall' : 'spring'), cells = (g) => historyOf(g, D).flatMap((r) => [r.fall, r.spring]).filter(Boolean);
const whole = (g) => D.groups.find((x) => x.id === g.was), ids = (l) => l.map((o) => o.t + o.crn).sort();

test('every course has every fall and spring since our records begin, each once, in its own school year and column', () => {
  for (const g of D.groups) {
    const rows = historyOf(g, D); assert.deepEqual(cells(g).map((c) => c.t).sort(), main, g.id); assert.deepEqual(rows.map((r) => r.year), [...rows.map((r) => r.year)].sort());
    for (const r of rows) for (const s of ['fall', 'spring']) if (r[s]) { const y = +r.year.slice(0, 4); assert.equal(r[s].t, s === 'fall' ? `${y}03` : `${y + 1}01`, g.id); assert.equal(r.year, `${y}–${String(y + 1).slice(2)}`); assert.equal(r[s].next, r[s].t === D.next); }
  }
});
test('every class of the catalog stands in the history of its course, in its term, and only there; a divided class also shows its time before', () => {
  const seen = new Map();
  for (const g of D.groups) for (const c of cells(g)) for (const o of c.off) { assert.equal(o.t, c.t, g.id); if (o.g === g.id) { assert.ok(!seen.has(o), g.id); seen.set(o, g.id); } else { assert.equal(o.g, whole(g)?.id, g.id); assert.ok(o.t < g.off[0].t, g.id); } }
  assert.equal(seen.size, D.offerings.length); let divided = 0;
  for (const g of D.groups) if (g.was && whole(g)) { divided++; const gone = whole(g).off.filter((o) => o.t < g.off[0].t); assert.ok(gone.length, g.id); assert.deepEqual(ids(cells(g).flatMap((c) => c.off)), ids([...gone, ...g.off])); } assert.ok(divided > 5, String(divided));
});
test('the number beside a class is the one in the enrollment file, and the coming term has none', () => {
  useSizes(E); try { let n = 0; for (const g of D.groups) for (const c of cells(g)) for (const o of c.off) { const s = sizeOf(o, D)?.n ?? null; if (c.next) assert.equal(s, null, o.id); else { assert.equal(s, E[o.t]?.[o.crn]?.[0] ?? null, o.id); if (s != null) n++; } } assert.ok(n > 1000, String(n)); } finally { useSizes(null); }
});
test('the words and the estimate count the semesters that the history shows', () => {
  for (const g of D.groups) {
    const r = regularity(g, D), on = cells(g).filter((c) => c.off.length), w = regularWords(g, D); for (const s of ['fall', 'spring']) assert.deepEqual([r[s].ran, r[s].of], [on.filter((c) => side(c.t) === s).length, main.filter((t) => side(t) === s).length], g.id);
    assert.equal(/^Offered once/.test(w), on.length === 1, g.id); assert.deepEqual(ids(recordOf(g, D)), ids(on.flatMap((c) => c.off)), g.id);
    for (const s of ['fall', 'spring']) if (/No \w+ class on record/.test(whoLine(g, s, D)[0] ?? '')) assert.equal(r[s].ran, 0, `${g.id}, ${s}`);
  }
});
test('after the next term is posted, last semester without numbers is still offered, and a term after the coming one is not shown', () => {
  const off = (t) => ({ id: t + '-1', t, crn: '1', g: 'x', title: 'X', prof: ['A B'], req: [] }), T = ['202603', '202701', '202703', '202801'], N = indexCore({ next: '202703', terms: T.map((code) => ({ code })), offerings: T.map(off), groups: [{ id: 'x', title: 'X' }], profs: [] });
  assert.deepEqual(historyOf(N.group.get('x'), N).map((r) => [r.year, r.fall?.t ?? null, r.spring?.t ?? null]), [['2026–27', '202603', '202701'], ['2027–28', '202703', null]]);
});
