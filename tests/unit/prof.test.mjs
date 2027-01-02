// What a professor's page says of the last falls and springs is what the course pages say.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { readFileSync } from 'node:fs';
import { useSizes } from '../../site/js/lib/sizes.js';
import { indexCore } from '../../site/js/lib/data.js';
import { whoIn } from '../../site/js/lib/usual.js';
import { halfOf } from '../../site/js/lib/planops.js';
import { taughtIn, yearsSaid } from '../../site/js/views/prof.js';
const D = indexCore(JSON.parse(await readFile(new URL('../fixtures/core.json', import.meta.url), 'utf8')));
const SIDES = ['fall', 'spring'];

// A professor's page lists what they taught under the title of that time, so for a divided course it may name the one it came from.
test('whoever a course page names for a fall or spring has that course on their own page', () => {
  let checked = 0;
  for (const s of SIDES) for (const g of D.groups) {
    const w = g.record[s].ran > 0 && whoIn(g, s, D), was = g.was && D.group.get(g.was); if (!w) continue;
    for (const name of w.people.flatMap((x) => x.names)) { const l = taughtIn(D.profs.find((x) => x.name === name), s, D); checked++; assert.ok(l.some((x) => x.g === g.id || x.g === halfOf(g.id, D)?.id || (was && [was.id, halfOf(was.id, D)?.id].includes(x.g))), `${name}: ${g.title} in ${s}`); }
  }
  assert.ok(checked > 50, String(checked));
});
test('one year with its enrollment is said once', () => {
  const size = { n: 13, t: '202503', when: '2025' }; assert.equal(yearsSaid({ terms: ['202503'], size }), '13 enrolled in 2025');
  assert.equal(yearsSaid({ terms: ['202603', '202503'], size }), '2026 and 2025. 13 enrolled in 2025'); assert.equal(yearsSaid({ terms: ['202603'], size }), '2026. 13 enrolled in 2025'); assert.equal(yearsSaid({ terms: ['202603'], size: null }), '2026');
});
test('a professor page names every term of the last four falls and springs in which they taught a course, and no other', () => {
  for (const p of D.profs) for (const s of SIDES) {
    const win = D.terms.map((t) => t.code).filter((t) => t.endsWith(s === 'fall' ? '03' : '01')).sort().slice(-4), l = taughtIn(p, s, D), ids = l.map((x) => x.g); assert.equal(new Set(ids).size, ids.length); for (const g of ids) assert.ok(!ids.includes(halfOf(g, D)?.id), `${p.name}: both halves of ${g}`);
    assert.deepEqual(l.map((x) => x.first), l.map((x) => x.first).sort(), p.name);
    for (const x of l) assert.deepEqual(x.terms, [...new Set(p.off.filter((o) => !o.none && win.includes(o.t) && (o.g === x.g || halfOf(o.g, D)?.id === x.g || halfOf(x.g, D)?.id === o.g)).map((o) => o.t))].sort().reverse(), `${p.name}: ${x.title}`);
    assert.deepEqual(new Set(l.flatMap((x) => x.terms)), new Set(p.off.filter((o) => !o.none && win.includes(o.t)).map((o) => o.t)), p.name);
  }
});
test('the size beside a course is that of a class of their own, in the year it names', () => {
  const E = JSON.parse(readFileSync(new URL('../fixtures/enrollment.json', import.meta.url))).terms; useSizes(E); let n = 0;
  try { for (const p of D.profs) for (const s of SIDES) for (const x of taughtIn(p, s, D)) if (x.size) { n++; for (const k of x.size.n.match(/\d+/g)) assert.ok(D.offerings.some((o) => o.t === x.size.t && o.prof.includes(p.name) && E[o.t]?.[o.crn]?.[0] === +k), `${p.name}: ${x.title}`); assert.ok(x.size.when.endsWith(x.size.t.slice(0, 4))); } } finally { useSizes(null); }
  assert.ok(n > 300, String(n));
});
