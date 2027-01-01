// Browser tests.  node tests/e2e/run.mjs [filter] [--jobs=4] [--port=N]
// Each file in scenarios/ exports default: { name: async (t) => {} }. Every scenario gets its own browser contexts.
import { readdir } from 'node:fs/promises';
import { launch } from '../../scraper/browser.mjs';
import * as help from './helpers.mjs';

const args = process.argv.slice(2);
const opt = (n, d) => args.find((a) => a.startsWith(`--${n}=`))?.split('=')[1] ?? d;
const filters = args.filter((a) => !a.startsWith('--')); // any of these
const dir = new URL('./scenarios/', import.meta.url);
const tests = [];
for (const f of (await readdir(dir)).filter((f) => f.endsWith('.mjs')).sort()) {
  for (const [name, fn] of Object.entries((await import(new URL(f, dir))).default)) tests.push({ name: `${f.replace('.mjs', '')}: ${name}`, fn });
}
const wanted = tests.filter((t) => !filters.length || filters.some((f) => t.name.includes(f)));
const server = await help.startServer(Number(opt('port', 0)));
const browser = await launch({ local: true });
const results = [], started = Date.now();
let at = 0;
async function worker() {
  while (at < wanted.length) {
    const { name, fn } = wanted[at++];
    const opened = [], notes = [], t0 = Date.now();
    const t = {
      ...help, browser, base: server.base,
      open: async (o) => { const s = await help.open(browser, o?.base ?? server.base, o); opened.push(s); return s; },
      note: (m) => notes.push(m), // a problem that should be reported without stopping the scenario
    };
    let error = null, timer;
    try { await Promise.race([fn(t), new Promise((_, no) => { timer = setTimeout(() => no(new Error('scenario timed out after 45s')), 45000); })]); }
    catch (e) { error = e.message.split('\n').slice(0, 4).join(' ').replace(/\x1b\[[0-9;]*m/g, '').slice(0, 400); }
    clearTimeout(timer);
    const problems = [...new Set(opened.flatMap((s) => s.problems))];
    for (const s of opened) await s.close().catch(() => {});
    results.push({ name, bad: [...(error ? [error] : []), ...notes, ...problems.slice(0, 5)], ms: Date.now() - t0 });
  }
}
try { await Promise.all(Array.from({ length: Number(opt('jobs', 4)) }, worker)); }
finally { await browser.close(); await server.stop(); }
results.sort((a, b) => a.name.localeCompare(b.name));
for (const r of results) if (r.bad.length) console.log(`FAIL ${r.name}\n  - ${r.bad.join('\n  - ')}`);
const failed = results.filter((r) => r.bad.length).length;
console.log(`e2e: ${results.length - failed} passed, ${failed} failed in ${((Date.now() - started) / 1000).toFixed(1)}s`);
process.exit(failed || !results.length ? 1 : 0);
