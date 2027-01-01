// Everything that must pass before shipping, run in parallel.  npm run check
// Add --live to also compare 10 random offerings with the public catalog (needs the network).
import { spawn } from 'node:child_process';
import { readFile, readdir } from 'node:fs/promises';
import { gzipSync } from 'node:zlib';
import { fileURLToPath } from 'node:url';
import { join } from 'node:path';
import { firstModules } from './preload.mjs';

const root = fileURLToPath(new URL('..', import.meta.url));
const run = (args) => new Promise((done) => {
  // Its own process group, so a browser left behind by a stopped test cannot keep this script waiting.
  const p = spawn(process.execPath, args, { cwd: root, stdio: ['ignore', 'pipe', 'pipe'], detached: true });
  let out = ''; p.stdout.on('data', (d) => (out += d)); p.stderr.on('data', (d) => (out += d));
  const stop = () => { try { process.kill(-p.pid, 'SIGKILL'); } catch { /* already gone */ } };
  const timer = setTimeout(() => { out += '\ntimed out after 170s'; stop(); }, 170000);
  p.on('exit', (code) => { clearTimeout(timer); setTimeout(() => { stop(); p.stdout.destroy(); p.stderr.destroy(); done({ ok: code === 0, out: out.trim() }); }, 200); });
});
const walk = async (d) => { const out = []; for (const e of await readdir(join(root, d), { withFileTypes: true })) out.push(...(e.isDirectory() ? await walk(`${d}/${e.name}`) : [`${d}/${e.name}`])); return out; };
const read = (f) => readFile(join(root, f));

async function syntax() {
  const files = [...await walk('site'), ...await walk('scripts'), ...await walk('scraper'), ...await walk('tests')].filter((f) => /\.m?js$/.test(f));
  const bad = (await Promise.all(files.map((f) => run(['--check', f])))).filter((r) => !r.ok);
  return { ok: !bad.length, out: bad.length ? bad.map((r) => r.out).join('\n') : `${files.length} files parse` };
}

// Product rules that can be read straight from the source.
async function rules() {
  const bad = [];
  for (const f of (await walk('site')).filter((f) => /\.(js|css|html)$/.test(f) && !f.startsWith('site/tools/'))) { // tools/ runs on Yale's pages, not ours
    const src = (await read(f)).toString();
    src.split('\n').forEach((line, i) => {
      const at = `${f}:${i + 1}`, code = line.replace(/^\s*(\/\/|\/\*|\*).*/, '');
      if (f.endsWith('.js')) {
        if (/(^|[^.\w])(alert|confirm|prompt)\s*\(|window\.(alert|confirm|prompt)\s*\(/.test(code) && !/function\s+(alert|confirm|prompt)/.test(code)) bad.push(`${at}: alert/confirm/prompt`);
        if (/\.(innerHTML|outerHTML)\s*\+?=|insertAdjacentHTML|document\.write\(/.test(code) && !f.endsWith('lib/desc.js')) bad.push(`${at}: writes HTML from a string`);
        for (const m of code.matchAll(/(?:^\s*(?:import|export)\b[^'"]*?\bfrom\s*|^\s*import\s*|\bimport\(\s*)['"]([^'"]+)['"]/g)) if (!/^\.\.?\//.test(m[1])) bad.push(`${at}: imports ${m[1]} (no dependencies in site/)`);
      }
      if (/—/.test(code.replace(/\[[^\]'"`]*—[^\]'"`]*\]/g, ''))) bad.push(`${at}: em dash in copy`);
    });
  }
  return { ok: !bad.length, out: bad.length ? bad.slice(0, 20).join('\n') : 'no rule violations' };
}

const LIMIT_KB = 132;
// What the first page needs before it can be used: the shell, its scripts and the coming term. The earlier terms follow later.
async function size() {
  const html = (await read('site/index.html')).toString(), files = ['index.html', 'data/next.json', ...await firstModules()];
  for (const m of html.matchAll(/(?:href|src)="((?:css|fonts)\/[^"]+)"(?! media="not all")/g)) files.push(m[1]); // those wait for the first screen
  let total = 0;
  for (const f of files) {
    let buf; try { buf = await read('site/' + f); } catch { return { ok: false, out: 'first load refers to a missing file: ' + f }; }
    total += f.endsWith('.woff2') ? buf.length : gzipSync(buf).length;
  }
  return { ok: total < LIMIT_KB * 1024, out: `first load ${(total / 1024).toFixed(0)} KB gzipped in ${files.length} files (limit ${LIMIT_KB})` };
}

const started = Date.now();
const live = process.argv.includes('--live');
const only = process.argv.slice(2).filter((a) => !a.startsWith('-')); // node scripts/check.mjs rules size: () => only those
const all = {
  syntax: () => syntax(), rules: () => rules(), size: () => size(),
  unit: () => run(['--import', './tests/clock.mjs', '--test', '--test-reporter=dot', 'tests/unit/*.test.mjs']),
  data: () => run(['tests/data-integrity.mjs', ...(live ? ['--live'] : [])]),
  chaos: () => run(['tests/chaos/run.mjs']),
  machine: () => run(['tests/chaos/machine.mjs']),
  mutations: () => run(['tests/chaos/mutations.mjs']),
  years: () => run(['tests/chaos/years.mjs']),
  offline: () => run(['tests/chaos/offline.mjs']),
  move: () => run(['tests/chaos/move.mjs']),
  smoke: () => run(['tests/smoke.mjs']),
  e2e: () => run(['tests/e2e/run.mjs']),
};
const jobs = Object.fromEntries(Object.entries(all).filter(([k]) => !only.length || only.includes(k)).map(([k, f]) => [k, f()]));
let failed = 0;
for (const [name, job] of Object.entries(jobs)) {
  const r = await job; if (!r.ok) failed++;
  const lines = r.out.split('\n');
  console.log(`\n== ${name}: ${r.ok ? 'ok' : 'FAILED'}\n${(r.ok ? lines.slice(-1) : lines.slice(-60)).join('\n')}`);
}
console.log(`\ncheck: ${failed ? failed + ' failed' : 'all passed'} in ${((Date.now() - started) / 1000).toFixed(1)}s`);
process.exit(failed ? 1 : 0);
