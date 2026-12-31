// The offline copy (site/sw.js) across a deploy and a broken course list.  node tests/chaos/offline.mjs
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { extname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { launch } from '../../scraper/browser.mjs';
const root = fileURLToPath(new URL('../../site/', import.meta.url)), TYPE = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.svg': 'image/svg+xml', '.png': 'image/png', '.woff2': 'font/woff2', '.webmanifest': 'application/manifest+json' };
/** Serves site/ the way GitHub Pages does (cached for ten minutes). `v` stamps every script, so a mix of versions shows. */
async function host() {
  const st = { v: 1, core: null, down: false, holdWorker: null };
  const srv = createServer(async (q, s) => {
    let p = new URL(q.url, 'http://x').pathname; if (p.endsWith('/')) p += 'index.html';
    if (st.down) return q.socket.destroy();
    const v = st.v; if (p === '/sw.js') await st.holdWorker;
    try {
      let b = await readFile(join(root, p)); if (p === '/data/core.json' && st.core) b = st.core;
      if (p.endsWith('.js') && p !== '/sw.js') b = `(globalThis.__v ??= new Set()).add(${v});\n` + b;
      const tag = `"${v}-${b.length}"`, head = { 'content-type': TYPE[extname(p)] ?? 'text/plain', 'cache-control': 'max-age=600', etag: tag };
      if (q.headers['if-none-match'] === tag) { s.writeHead(304, head); return s.end(); }
      s.writeHead(200, head); s.end(b);
    } catch { s.writeHead(404); s.end(); }
  });
  await new Promise((r) => srv.listen(0, '127.0.0.1', r));
  return { st, url: `http://127.0.0.1:${srv.address().port}/?sw`, stop: () => { srv.closeAllConnections(); srv.close(); } };
}
const browser = await launch({ local: true }), h1 = (p) => p.waitForSelector('html.ready main h1', { timeout: 8000 }), versions = (p) => p.evaluate(() => [...globalThis.__v]);
const settled = async (p) => { await p.evaluate(() => navigator.serviceWorker.ready); await p.waitForTimeout(1200); };
const go = async (p, r) => { await p.evaluate((x) => { location.hash = '#/' + x; }, r); await p.waitForSelector(`[data-view="${r}"] h1`, { timeout: 8000 }); };
const cases = {
  'first visit, then offline without a reload': async (w, p) => { await p.goto(w.url); await h1(p); await settled(p); w.st.down = true; await go(p, 'data'); assert.deepEqual(await versions(p), [1]); },
  'deploy during the first visit': async (w, p) => {
    let free; w.st.holdWorker = new Promise((r) => { free = r; }); await p.goto(w.url); await h1(p); await p.waitForTimeout(500); w.st.v = 2; free();
    await p.waitForSelector('.update-note', { timeout: 10000 }); await p.reload(); await h1(p); await go(p, 'data'); assert.deepEqual(await versions(p), [2]);
  },
  'deploy during a later visit': async (w, p) => { await p.goto(w.url); await h1(p); await settled(p); await p.reload(); await h1(p); w.st.v = 2; await p.waitForSelector('.update-note', { timeout: 10000 }); await go(p, 'data'); assert.deepEqual(await versions(p), [1]); await p.reload(); await h1(p); assert.deepEqual(await versions(p), [2]); },
  'broken course list': async (w, p) => { await p.goto(w.url); await h1(p); await settled(p); for (const bad of ['<html>Sign in</html>', '{"terms":[],"offerings":[]}', '{"terms":[{"co']) { w.st.core = Buffer.from(bad); await p.reload(); await h1(p); assert.doesNotMatch(await p.innerText('main'), /did not load/i); } w.st.down = true; await p.reload(); await h1(p); },
};
let failed = 0;
for (const [name, fn] of Object.entries(cases)) {
  const w = await host(), c = await browser.newContext(), p = await c.newPage();
  try { await fn(w, p); console.log('ok   ', name); } catch (e) { failed++; console.log('FAIL ', name, e.message.slice(0, 600)); } finally { await c.close(); w.stop(); }
}
await browser.close(); process.exit(failed ? 1 : 0);
