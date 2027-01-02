// The parts of the tests stand in four places. One that is missing in a workflow would never run, and nobody would notice.
import test from 'node:test'; import assert from 'node:assert/strict'; import { readFileSync, readdirSync } from 'node:fs';
const at = (f) => readFileSync(new URL('../../' + f, import.meta.url), 'utf8'), words = (s) => s.split(/[\s,]+/).filter(Boolean);
test('every part of the tests runs in both workflows, and a part that says nothing counts as failed', () => {
  const sh = at('scripts/test.sh'), site = at('.github/workflows/site.yml'), parts = words(/PARTS="([^"]+)"/.exec(sh)[1]); assert.ok(parts.length > 3);
  for (const f of [site, at('.github/workflows/tests.yml')]) assert.deepEqual(words(/part: \[([^\]]+)\]/.exec(f)[1]), parts);
  for (const p of parts) { assert.match(sh, new RegExp(`^    ${p}\\)`, 'm')); assert.ok(site.includes(`${p}: '\${{ steps.run.outputs.${p} }}'`), p); } assert.deepEqual(words(/for p in ([^;]+);/.exec(site)[1]), parts);
});
test('every file of chaos tests belongs to a part', () => {
  const sh = at('scripts/test.sh'), helpers = ['server', 'world', 'events']; /* events: run by years */
  for (const f of readdirSync(new URL('../chaos/', import.meta.url)).filter((x) => x.endsWith('.mjs')).map((x) => x.slice(0, -4))) assert.ok(helpers.includes(f) || new RegExp(`\\b${f}\\b`).test(sh.slice(sh.indexOf('for part'))), f);
  assert.match(at('tests/chaos/years.mjs'), /events/);
});
