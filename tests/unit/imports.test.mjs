// A page whose module asks for a name that another module no longer exports does not open at all. Publishing runs this, so such a version never goes live.
import test from 'node:test'; import assert from 'node:assert/strict'; import { readFileSync, readdirSync } from 'node:fs'; import { dirname, join, normalize } from 'node:path'; import { fileURLToPath } from 'node:url';
const root = fileURLToPath(new URL('../../site/js/', import.meta.url)), files = readdirSync(root, { recursive: true }).filter((f) => f.endsWith('.js')), text = new Map(files.map((f) => [f, readFileSync(join(root, f), 'utf8')]));
const exported = (f) => { const s = text.get(f), out = new Set(); for (const m of s.matchAll(/export\s+(?:async\s+)?(?:function\*?|const|let|class)\s+([\w$]+)/g)) out.add(m[1]); for (const m of s.matchAll(/export\s*\{([^}]*)\}/g)) for (const x of m[1].split(',')) out.add(x.trim().split(/\s+as\s+/).pop()); return out; };
const all = (f) => { const out = exported(f); for (const m of text.get(f).matchAll(/export\s*\*\s*from\s*'([^']+)'/g)) for (const x of all(normalize(join(dirname(f), m[1])))) out.add(x); for (const line of text.get(f).split('\n')) if (/^export (const|let) /.test(line)) for (const x of line.matchAll(/, ([\w$]+)(?= = |,|;|$)/g)) out.add(x[1]); return out; };
test('every name a module imports is exported by the module it names', () => {
  let n = 0; for (const [f, s] of text) for (const m of s.matchAll(/import\s*\{([^}]*)\}\s*from\s*'(\.[^']+)'/g)) { const to = normalize(join(dirname(f), m[2])); assert.ok(text.has(to), `${f}: no file ${to}`); const has = all(to); for (const x of m[1].split(',').map((v) => v.trim().split(/\s+as\s+/)[0]).filter(Boolean)) { n++; assert.ok(has.has(x), `${f} asks ${to} for ${x}`); } }
  assert.ok(n > 300, String(n));
});
