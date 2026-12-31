// Performance budget at phone speed: node scripts/perf.mjs
// Serves site/ gzipped (as GitHub Pages does), loads home, next, plan and courses in Chrome with a 4x slower CPU and
// a 4G-like network, and fails if a first load is over 200 KB or a filter response over 50 ms.
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { extname, join, normalize } from 'node:path';
import { fileURLToPath } from 'node:url';
import { gzipSync } from 'node:zlib';
import { launch } from '../scraper/browser.mjs';

const BUDGET_KB = 200, BUDGET_MS = 50, CPU = 4, NET = { offline: false, latency: 100, downloadThroughput: 9e6 / 8, uploadThroughput: 3e6 / 8 };
const root = fileURLToPath(new URL('../site/', import.meta.url));
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.woff2': 'font/woff2', '.svg': 'image/svg+xml', '.png': 'image/png', '.webmanifest': 'application/manifest+json' };
let sent = new Map();
const server = createServer(async (q, s) => {
  let p = normalize(decodeURIComponent(new URL(q.url, 'http://x').pathname)); if (p.endsWith('/')) p += 'index.html';
  try {
    let body = await readFile(join(root, p)); const zip = !['.woff2', '.png'].includes(extname(p));
    if (zip) body = gzipSync(body);
    sent.set(p, body.length);
    s.writeHead(200, { 'content-type': TYPES[extname(p)] ?? 'application/octet-stream', ...(zip && { 'content-encoding': 'gzip' }) }); s.end(body);
  } catch { s.writeHead(404); s.end(); }
});
await new Promise((r) => server.listen(Number(process.env.PORT ?? 0), '127.0.0.1', r));
const base = `http://127.0.0.1:${server.address().port}/`;

const browser = await launch({ local: true }), rows = [], failures = [];
try {
  for (const route of ['', 'next', 'plan', 'courses']) {
    const context = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, serviceWorkers: 'block' });
    const page = await context.newPage(), errors = [];
    page.on('pageerror', (e) => errors.push(e.message));
    const cdp = await context.newCDPSession(page);
    await cdp.send('Network.enable'); await cdp.send('Network.emulateNetworkConditions', NET); await cdp.send('Emulation.setCPUThrottlingRate', { rate: CPU });
    await page.addInitScript(() => {
      window.__long = [];
      new PerformanceObserver((l) => window.__long.push(...l.getEntries().map((e) => e.duration))).observe({ type: 'longtask', buffered: true });
      new MutationObserver((_, o) => {
        if (!document.querySelector('html.ready [data-view] h1')) return;
        o.disconnect();
        window.__ready = performance.now();
        window.__first = new Set(['index.html', location.pathname, ...performance.getEntriesByType('resource').map((e) => new URL(e.name).pathname)]);
        window.__files = [...window.__first];
      }).observe(document, { subtree: true, childList: true, attributes: true });
    });
    sent = new Map();
    await page.goto(base + '#/' + route, { waitUntil: 'load' });
    await page.waitForFunction(() => window.__ready, null, { timeout: 20000 });
    const { ready, files, long } = await page.evaluate(() => ({ ready: window.__ready, files: window.__files, long: window.__long }));
    const names = new Set(files.map((f) => (f === '/' || f === 'index.html' ? '/index.html' : f)));
    const kb = [...names].reduce((n, f) => n + (sent.get(f) ?? 0), 0) / 1024;
    await page.waitForTimeout(1500);

    // Type into the view's first search box and time each key until the screen has caught up.
    const times = await page.evaluate(async () => {
      const input = document.querySelector('[data-view] input[type=search], [data-view] input[type=text], [data-view] input:not([type])');
      if (!input) return null;
      const out = [], frame = () => new Promise((r) => requestAnimationFrame(() => setTimeout(r)));
      for (const value of ['a', 'ad', 'adm', 'admin', 'tax', 'crim pro', '']) {
        await frame();
        let changed = 0;
        const seen = new MutationObserver(() => { document.body.offsetHeight; changed = performance.now(); });
        seen.observe(document.querySelector('[data-view]'), { subtree: true, childList: true, attributes: true, characterData: true });
        const start = performance.now();
        input.value = value; input.dispatchEvent(new Event('input', { bubbles: true }));
        document.body.offsetHeight;
        const sync = performance.now() - start;
        await frame();
        // A debounced view changes later: wait for it.
        if (!changed) { await new Promise((r) => setTimeout(r, 300)); }
        seen.disconnect();
        out.push(Math.max(sync, changed ? changed - start : 0));
        await new Promise((r) => setTimeout(r, 200));
      }
      return out;
    });
    const filter = times && Math.max(...times);
    const name = route || 'home';
    rows.push({ view: name, 'first load KB (gzip)': +kb.toFixed(1), files: names.size, 'interactive ms': Math.round(ready), 'filter ms (worst)': filter == null ? '-' : +filter.toFixed(1), 'long tasks': long.length, 'longest ms': Math.round(Math.max(0, ...long)) });
    if (kb > BUDGET_KB) failures.push(`${name}: first load ${kb.toFixed(1)} KB is over ${BUDGET_KB} KB`);
    if (filter > BUDGET_MS) failures.push(`${name}: filter response ${filter.toFixed(1)} ms is over ${BUDGET_MS} ms`);
    if (errors.length) failures.push(`${name}: ${errors[0]}`);
    await context.close();
  }
} finally { await browser.close(); server.close(); }
console.table(rows);
console.log(`CPU ${CPU}x slower, ${(NET.downloadThroughput * 8 / 1e6).toFixed(0)} Mbps, ${NET.latency} ms latency. Budgets: ${BUDGET_KB} KB, ${BUDGET_MS} ms.`);
if (failures.length) { console.error('FAILED\n' + failures.join('\n')); process.exitCode = 1; }
