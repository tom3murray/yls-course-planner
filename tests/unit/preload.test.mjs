// index.html asks for each start page's modules in advance. The list must be exactly what the page imports.
import test from 'node:test'; import assert from 'node:assert/strict'; import { readFileSync } from 'node:fs'; import { join } from 'node:path';
const js = new URL('../../site/js/', import.meta.url).pathname, html = readFileSync(join(js, '../index.html'), 'utf8');
const needs = (f, seen = new Set()) => { if (seen.has(f)) return seen; seen.add(f); for (const m of readFileSync(js + f, 'utf8').matchAll(/^\s*(?:(?:import|export)\b[^'"`;()=]*?\bfrom\s*|import\s*)['"](\.[^'"]+)['"]/gm)) needs(join(f, '..', m[1]), seen); return seen; };
const lists = new Function('return ' + /for\(const f of\((\{.*?\})\[/.exec(html)[1])(), shell = needs('app.js');
for (const [route, entries] of Object.entries({ '': ['views/next.js'], next: ['views/courses.js', 'components/offer.js'], plan: ['views/plan.js'] })) test(`#/${route} preloads what it imports`, () => {
  const want = new Set(entries.flatMap((e) => [...needs(e)]).filter((f) => !shell.has(f)));
  assert.deepEqual(lists[route].split(' ').map((f) => f + '.js').sort(), [...want].sort());
});
