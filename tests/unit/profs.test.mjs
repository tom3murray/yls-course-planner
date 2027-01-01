// What the list of professors says of each: every course once, a clinic as one line.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { indexCore } from '../../site/js/lib/data.js';
import { useSizes } from '../../site/js/lib/sizes.js';
import { coursesOf } from '../../site/js/views/profs.js';
const D = indexCore(JSON.parse(await readFile(new URL('../fixtures/core.json', import.meta.url), 'utf8')));
test('each professor has every course once, the latest first, and no half of a clinic by itself', () => {
  for (const p of D.profs) {
    const l = coursesOf(p, D); assert.ok(l.length, p.name); assert.equal(new Set(l.map((x) => x.title + x.part)).size, l.length, p.name);
    assert.equal(l.reduce((t, x) => (x.t > t ? x.t : t), ''), p.off.map((o) => o.t).sort().at(-1)); assert.ok(!l.some((x) => x.part === 1 && /fieldwork|seminar/i.test(x.title)), p.name);
  }
});
test('the size is that of their own latest class', () => {
  const p = D.profs.find((x) => x.name === 'Stephen Carter'), off = p.off.filter((o) => o.g === 'evidence' && o.t < D.next).sort((a, b) => a.t.localeCompare(b.t)); assert.ok(off.length > 1);
  useSizes(off.reduce((m, o, i) => ({ ...m, [o.t]: { [o.crn]: [50 + i, 150] } }), {}));
  try { const x = coursesOf(p, D).find((y) => y.ids.includes('evidence')); assert.equal(x.n, 50 + off.length - 1); assert.equal(x.at, off.at(-1).t); } finally { useSizes(null); }
});
