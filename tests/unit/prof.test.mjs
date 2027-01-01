// The estimate on a professor's page and the one on the course page are the same answer.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { indexCore } from '../../site/js/lib/data.js';
import { nextTermCode, seasonOf } from '../../site/js/lib/format.js';
import { whoIn } from '../../site/js/lib/usual.js';
import { teachesNext } from '../../site/js/views/prof.js';
const D = indexCore(JSON.parse(await readFile(new URL('../fixtures/core.json', import.meta.url), 'utf8')));
const later = [nextTermCode(D.next), nextTermCode(nextTermCode(D.next))];

test('whoever a course page names for a later fall or spring has that course on their own page', () => {
  let checked = 0;
  for (const t of later) for (const g of D.groups) {
    const s = seasonOf(t); if ((g.fc?.[s] ?? 0) < 0.25 || D.groups.some((x) => x.was === g.id)) continue;
    const w = whoIn(g, s, D, t); if (!w || w.kind === 'many') continue;
    for (const name of w.people.flatMap((x) => x.names)) { const p = D.profs.find((x) => x.name === name), l = teachesNext(p, t, D); checked++; assert.ok(l.some((x) => x.g === g.id || g.title.startsWith(x.title)), `${name}: ${g.title} in ${t}`); }
  }
  assert.ok(checked > 50, String(checked));
});
test('a professor page never says more than the course page', () => {
  for (const p of D.profs) for (const t of later) for (const x of teachesNext(p, t, D)) {
    const g = D.group.get(x.g), w = whoIn(g, seasonOf(t), D, t); assert.ok(g.fc[seasonOf(t)] >= 0.25); assert.equal(x.size, w.size);
    if (w.kind === 'many') assert.match(x.who, /^One of several/); else assert.ok(w.people.some((y) => y.names.includes(p.name)));
  }
});
