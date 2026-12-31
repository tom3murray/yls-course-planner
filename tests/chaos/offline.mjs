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
  const st = { v: 1, core: null, edit: null, age: 0, down: false, holdWorker: null, holdData: null }; // edit: changes the course list; age: how old the answers say they are, in days
  const srv = createServer(async (q, s) => {
    let p = new URL(q.url, 'http://x').pathname; if (p.endsWith('/')) p += 'index.html';
    if (st.down) return q.socket.destroy();
    const v = st.v; if (p === '/sw.js') await st.holdWorker; if (p.startsWith('/data/')) await st.holdData;
    try {
      let b = await readFile(join(root, p)); if (/\/(core|next)\.json$/.test(p)) { if (st.core) b = st.core; if (st.edit) { const j = JSON.parse(b); st.edit(j); b = Buffer.from(JSON.stringify(j)); } }
      if (p.endsWith('.js') && p !== '/sw.js') b = `(globalThis.__v ??= new Set()).add(${v});\n` + b;
      const tag = `"${v}-${b.length}"`, head = { date: new Date(Date.now() - st.age * 864e5).toUTCString(), 'content-type': TYPE[extname(p)] ?? 'text/plain', 'cache-control': 'max-age=600', etag: tag };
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
// The class list, with the first class under another name in the list the server has now. `shown` waits for that name.
const NEW = 'Aaa a new name', rename = (j) => { j.offerings.filter((o) => o.t === j.next && !/directed|fieldwork/i.test(o.title)).slice(0, 1).forEach((o) => { o.title = NEW; }); };
const list = (w) => w.url + '#/next', find = (p) => p.locator('.search input').fill('Aaa a new'), shown = (p) => p.locator('.crow', { hasText: NEW }).count();
const hold = (w) => { let free; w.st.holdData = new Promise((r) => { free = r; }); return free; };
const cases = {
  'a saved list opens at once, however slow the network': async (w, p) => { await p.goto(list(w)); await h1(p); await settled(p); const free = hold(w), t = Date.now(); await p.reload(); await h1(p); await p.goto(w.url + '#/'); await h1(p); assert.ok(Date.now() - t < 2400, `${Date.now() - t} ms, so it waited for the network`); free(); },
  'a newer list takes its place while nobody has touched the page': async (w, p) => { await p.goto(list(w)); await h1(p); await settled(p); w.st.edit = rename; await p.reload(); await h1(p); await p.waitForTimeout(1500); await find(p); await p.waitForTimeout(300); assert.equal(await shown(p), 1); assert.equal(await p.locator('.update-note').count(), 0); },
  'a newer list never moves a page in use': async (w, p) => { await p.goto(list(w)); await h1(p); await settled(p); w.st.edit = rename; const free = hold(w); await p.reload(); await h1(p); await p.locator('.search input').click(); free(); await p.waitForSelector('.update-note'); await find(p); await p.waitForTimeout(300); assert.equal(await shown(p), 0); await p.locator('.update-note .primary').click(); await p.waitForTimeout(300); await h1(p); await find(p); await p.waitForTimeout(300); assert.equal(await shown(p), 1); },
  'a list saved more than a day ago waits for the newest': async (w, p) => { w.st.age = 2; await p.goto(list(w)); await h1(p); await settled(p); w.st.age = 0; w.st.edit = rename; await p.addInitScript(() => new MutationObserver((_, o) => { if (document.querySelector('html.ready main h1')) { o.disconnect(); document.body.dispatchEvent(new Event('pointerdown', { bubbles: true })); } }).observe(document, { subtree: true, childList: true })); await p.reload(); await h1(p); await find(p); await p.waitForTimeout(300); assert.equal(await shown(p), 1); },
  'first visit, then offline without a reload': async (w, p) => { await p.goto(w.url); await h1(p); await settled(p); w.st.down = true; await go(p, 'data'); assert.deepEqual(await versions(p), [1]); },
  'deploy during the first visit': async (w, p) => {
    let free; w.st.holdWorker = new Promise((r) => { free = r; }); await p.goto(w.url); await h1(p); await p.waitForTimeout(500); w.st.v = 2; free();
    await p.waitForSelector('.update-note', { timeout: 10000 }); await p.reload(); await h1(p); await go(p, 'data'); assert.deepEqual(await versions(p), [2]);
  },
  'deploy during a later visit': async (w, p) => { await p.goto(w.url); await h1(p); await settled(p); await p.reload(); await h1(p); w.st.v = 2; await p.waitForSelector('.update-note', { timeout: 10000 }); await go(p, 'data'); assert.deepEqual(await versions(p), [1]); await p.reload(); await h1(p); assert.deepEqual(await versions(p), [2]); },
  'broken course list': async (w, p) => { await p.goto(w.url); await h1(p); await settled(p); for (const bad of ['<html>Sign in</html>', '{"terms":[],"offerings":[]}', '{"terms":[{"co']) { w.st.core = Buffer.from(bad); await p.reload(); await h1(p); assert.doesNotMatch(await p.innerText('main'), /did not load/i); } w.st.down = true; await p.reload(); await h1(p); },
  'a saved version that was thrown away is saved again': async (w, p) => { await p.goto(w.url); await h1(p); await settled(p); const count = () => p.evaluate(async () => { const k = (await caches.keys()).find((n) => /code-/.test(n)); return k ? (await (await caches.open(k)).keys()).length : 0; }), had = await count(); assert.ok(had > 20);
    await p.evaluate(async () => { const k = (await caches.keys()).find((n) => /code-/.test(n)); await caches.delete(k); await caches.open(k); }); await p.reload(); await h1(p); for (let i = 0; i < 40 && (await count()) < had; i++) await p.waitForTimeout(200); assert.equal(await count(), had); assert.equal(await p.locator('.update-note').count(), 0); w.st.down = true; await p.reload(); await h1(p); },
};
let failed = 0;
for (const [name, fn] of Object.entries(cases)) {
  const w = await host(), c = await browser.newContext(), p = await c.newPage();
  try { await fn(w, p); console.log('ok   ', name); } catch (e) { failed++; console.log('FAIL ', name, e.message.slice(0, 600)); } finally { await c.close(); w.stop(); }
}
await browser.close(); process.exit(failed ? 1 : 0);
