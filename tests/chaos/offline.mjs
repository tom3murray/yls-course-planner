// The offline copy (site/sw.js) across deploys, good and bad, years away, and a broken course list.  node tests/chaos/offline.mjs [part of a name]
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { extname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { launch } from '../../scraper/browser.mjs';
const root = fileURLToPath(new URL('../../site/', import.meta.url)), TYPE = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.svg': 'image/svg+xml', '.png': 'image/png', '.woff2': 'font/woff2', '.webmanifest': 'application/manifest+json' };
const files = new Map(), file = (p) => { if (!files.has(p)) files.set(p, readFile(join(root, p))); return files.get(p); }; // read once: an edit during the run is no deploy
/** Serves site/ the way GitHub Pages does (cached for ten minutes). `v` stamps every script, so a mix of versions shows. */
async function host() {
  const st = { v: 1, core: null, edit: null, age: 0, down: false, holdWorker: null, holdData: null, miss: null, portal: false, worker: null, js: null, keep: 600 }; // edit: changes the course list; age: how old the answers say they are, in days; miss: an address that is not there; portal: a sign-in page for every address; worker: another sw.js; js: changes a script; keep: how many seconds the browser may keep a file without asking
  const srv = createServer(async (q, s) => {
    let p = new URL(q.url, 'http://x').pathname; if (p.endsWith('/')) p += 'index.html';
    if (st.down) return q.socket.destroy();
    if (st.portal) { s.writeHead(200, { 'content-type': 'text/html' }); return s.end('<!doctype html><title>Sign in</title><h1>Sign in to this network</h1>'); }
    if (st.miss?.test(p)) { s.writeHead(404, { 'content-type': 'text/html' }); return s.end('<h1>404</h1>'); }
    const v = st.v; if (p === '/sw.js') await st.holdWorker; if (p.startsWith('/data/')) await st.holdData;
    try {
      let b = await file(p); if (/\/(core|next)\.json$/.test(p)) { if (st.core) b = st.core; if (st.edit) { const j = JSON.parse(b); st.edit(j); b = Buffer.from(JSON.stringify(j)); } }
      if (p === '/sw.js') b = st.worker ?? b; else if (p.endsWith('.js')) b = st.js?.(p, String(b)) ?? b;
      if (p.endsWith('.js') && p !== '/sw.js') b = `(globalThis.__v ??= new Set()).add(${v});\n` + b;
      const tag = `"${v}-${b.length}"`, head = { date: new Date(Date.now() - st.age * 864e5).toUTCString(), 'content-type': TYPE[extname(p)] ?? 'text/plain', 'cache-control': 'max-age=' + st.keep, etag: tag };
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
const built = (j) => { rename(j); j.builtAt = j.checkedAt = '2030-01-01T00:00:00Z'; }; // as a later build has it
const list = (w) => w.url + '#/next', find = (p) => p.locator('.search input').fill('Aaa a new'), shown = (p) => p.locator('.crow', { hasText: NEW }).count();
const hold = (w) => { let free; w.st.holdData = new Promise((r) => { free = r; }); return free; };
const note = (p) => p.locator('.update-note').count(), PLAN = JSON.stringify({ v: 1, notes: { 'a-course': 'My own words' }, later: 'a field of newer code' });
const keep = (p) => p.evaluate((t) => localStorage.setItem('yls-planner.v1', t), PLAN), kept = async (p) => { const s = JSON.parse(await p.evaluate(() => localStorage.getItem('yls-planner.v1'))); assert.equal(s.notes['a-course'], 'My own words'); };
/** As if the last visit had been so many days ago: what the worker noted gets older, and the worker starts anew. */
async function later(p, days) {
  await p.evaluate(async (ms) => {
    const meta = await caches.open('ylscp-meta'), [key] = await meta.keys(), s = await (await meta.match(key)).json(); if (s.checked) s.checked -= ms; await meta.put(key, new Response(JSON.stringify(s)));
    const data = await caches.open('ylscp-data-v1'); for (const k of await data.keys()) { const r = await data.match(k), h = new Headers(r.headers); h.set('date', new Date(Date.parse(h.get('date')) - ms).toUTCString()); await data.put(k, new Response(await r.blob(), { headers: h })); }
  }, days * 864e5);
  const s = await p.context().newCDPSession(p); await s.send('ServiceWorker.enable'); await s.send('ServiceWorker.stopAllWorkers'); await s.detach();
}
/** A tab left open for so many days, looked at again. */
const wake = (p, days) => p.evaluate((ms) => { const now = Date.now; Date.now = () => now() + ms; document.dispatchEvent(new Event('visibilitychange')); }, days * 864e5);
const start = async (w, p, url = w.url) => { await p.goto(url); await h1(p); await settled(p); }, again = async (p) => { await p.reload(); await h1(p); };
const FONT = /\.woff2$/, shape = (j) => { j.offerings.push({ ...j.offerings[0], t: '209902', crn: '1' }); }, copes = (f, t) => (f.endsWith('/lib/data.js') ? t.replace('d.byTerm.get(o.t).push(o)', 'd.byTerm.get(o.t)?.push(o)') : t); // a list that the code of today cannot open, and the code that can
const OFF = await readFile(new URL('../../scripts/sw-off.js', import.meta.url)), keep2 = async (w, p) => { await start(w, p); await keep(p); await p.evaluate(() => new Promise((ok) => { const r = indexedDB.open('mine', 1); r.onupgradeneeded = () => r.result.createObjectStore('kept'); r.onsuccess = () => { r.result.close(); ok(); }; })); await again(p); };
if (OFF.equals(await file('/sw.js'))) { console.log('The service worker is switched off (scripts/sw-off.js), so there is no offline copy to test.'); await browser.close(); process.exit(0); }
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
  'a deploy that changes the worker too is announced in an open tab': async (w, p) => {
    await start(w, p); await again(p); await settled(p); await p.waitForTimeout(3000); w.st.v = 2; w.st.worker = Buffer.from(await file('/sw.js') + '\n// changed\n'); w.st.keep = 0;
    await p.evaluate(async () => { await (await navigator.serviceWorker.getRegistration()).update(); }); await p.waitForTimeout(6000); await wake(p, 1); await p.waitForTimeout(6000); assert.ok(await note(p), 'never told'); },
  'a page opened while a changed worker is installed stays one version': async (w, p, c) => {
    await start(w, p); await again(p); await settled(p); await p.waitForTimeout(3000); w.st.v = 2; w.st.keep = 0; w.st.worker = Buffer.from(await file('/sw.js') + '\n// changed\n'); const free = hold(w); // a slow course list, for which the installation waits
    await p.evaluate(() => { navigator.serviceWorker.getRegistration().then((r) => r.update()); }); await p.waitForTimeout(1200);
    const q = await c.newPage(); await q.goto(w.url); await h1(q); await q.waitForTimeout(500); free(); await q.waitForTimeout(6000); await go(q, 'about'); assert.equal((await versions(q)).length, 1); },
  'broken course list': async (w, p) => { await p.goto(w.url); await h1(p); await settled(p); for (const bad of ['<html>Sign in</html>', '{"terms":[],"offerings":[]}', '{"terms":[{"co']) { w.st.core = Buffer.from(bad); await p.reload(); await h1(p); assert.doesNotMatch(await p.innerText('main'), /did not load/i); } w.st.down = true; await p.reload(); await h1(p); },
  'a saved version that was thrown away is saved again': async (w, p) => { await p.goto(w.url); await h1(p); await settled(p); const count = () => p.evaluate(async () => { const k = (await caches.keys()).find((n) => /code-/.test(n)); return k ? (await (await caches.open(k)).keys()).length : 0; }), had = await count(); assert.ok(had > 20);
    await p.evaluate(async () => { const k = (await caches.keys()).find((n) => /code-/.test(n)); await caches.delete(k); await caches.open(k); }); await p.reload(); await h1(p); for (let i = 0; i < 40 && (await count()) < had; i++) await p.waitForTimeout(200); assert.equal(await count(), had); assert.equal(await p.locator('.update-note').count(), 0); w.st.down = true; await p.reload(); await h1(p); },
  'a missing file holds nobody on old code for more than a week': async (w, p) => { await start(w, p); w.st.v = 2; w.st.miss = FONT; await again(p); await p.waitForTimeout(2500); await again(p); assert.deepEqual(await versions(p), [1]); await later(p, 8); await again(p); await go(p, 'data'); assert.deepEqual(await versions(p), [2]); await p.waitForTimeout(2500); assert.equal(await note(p), 0); w.st.miss = null; await again(p); await p.waitForTimeout(3000); w.st.down = true; await again(p); assert.deepEqual(await versions(p), [2]); },
  'a deploy that cannot open never takes the place of a copy that does': async (w, p) => { await start(w, p); w.st.v = 2; w.st.miss = /lib\/dom\.js$/; await later(p, 30); await again(p); assert.deepEqual(await versions(p), [1]); },
  'a first visit while a file is missing': async (w, p) => { w.st.miss = FONT; await start(w, p); assert.equal(await note(p), 0); w.st.miss = null; await again(p); await p.waitForTimeout(3500); w.st.down = true; await again(p); },
  'offline for months': async (w, p) => { await start(w, p); await keep(p); await later(p, 90); w.st.down = true; await again(p); await go(p, 'data'); await kept(p); },
  'a sign-in page for every address': async (w, p) => {
    await start(w, p); await keep(p); w.st.portal = true; for (let i = 0; i < 3; i++) { await again(p); await p.waitForTimeout(2500); } assert.deepEqual(await versions(p), [1]);
    await later(p, 30); await p.reload(); await p.waitForSelector('text=Sign in to this network'); await p.waitForTimeout(2000); w.st.portal = false; w.st.down = true; await again(p); w.st.down = false; w.st.v = 2; await again(p); assert.deepEqual(await versions(p), [2]); await kept(p);
  },
  'back after a year, with another shape of data': async (w, p) => { await start(w, p); await keep(p); w.st.v = 2; w.st.edit = shape; w.st.js = copes; await later(p, 365); await again(p); assert.deepEqual(await versions(p), [2]); await go(p, 'data'); await p.waitForTimeout(2000); assert.equal(await note(p), 0); await kept(p); },
  'old code that cannot open the newest list gets the newest code': async (w, p) => { await start(w, p); await keep(p); w.st.v = 2; w.st.edit = shape; w.st.js = copes; await later(p, 3); await p.reload(); await p.waitForFunction(() => globalThis.__v?.has(2), null, { timeout: 8000 }); await h1(p); assert.deepEqual(await versions(p), [2]); assert.doesNotMatch(await p.innerText('main'), /did not load|went wrong/i); await kept(p); },
  'a list that no code can open does not reload for ever': async (w, p) => { await start(w, p); w.st.edit = shape; await later(p, 3); let n = 0; p.on('load', () => n++); await p.reload(); await p.waitForTimeout(5000); assert.ok(n <= 2, `${n} loads`); assert.match(await p.innerText('main'), /did not load/i); },
  'a clock that was wrong': async (w, p) => { await start(w, p); w.st.v = 2; w.st.miss = FONT; await later(p, -400); await again(p); assert.deepEqual(await versions(p), [2]); },
  'a saved version of which a part was thrown away': async (w, p) => {
    await start(w, p); const size = () => p.evaluate(async () => (await (await caches.open((await caches.keys()).find((n) => /code-/.test(n)))).keys()).length), had = await size(), drop = () => p.evaluate(async () => { const c = await caches.open((await caches.keys()).find((n) => /code-/.test(n))); for (const k of await c.keys()) if (/views\/|lib\/s/.test(k.url)) await c.delete(k); });
    await drop(); await again(p); for (let i = 0; i < 40 && (await size()) < had; i++) await p.waitForTimeout(200); assert.equal(await size(), had); await drop(); w.st.v = 2; await again(p); await go(p, 'data'); assert.equal((await versions(p)).length, 1, 'two versions in one page');
  },
  'storage that is full': async (w, p) => { await start(w, p, list(w)); await later(p, 8); const s = await p.context().newCDPSession(p); await s.send('Storage.overrideQuotaForOrigin', { origin: new URL(w.url).origin, quotaSize: 1 }); w.st.v = 2; w.st.edit = rename; await again(p); await p.waitForTimeout(1500); await find(p); await p.waitForTimeout(300); assert.equal(await shown(p), 1); },
  'a tab from the first visit, left open for months': async (w, p) => { w.st.keep = 0; await start(w, p, list(w)); await p.locator('.search input').click(); await wake(p, 1); await p.waitForTimeout(1500); assert.equal(await note(p), 0, 'nothing is new'); w.st.edit = built; await wake(p, 90); await p.waitForSelector('.update-note'); await p.locator('.update-note .primary').click(); await p.waitForTimeout(1500); await h1(p); await find(p); await p.waitForTimeout(300); assert.equal(await shown(p), 1); },
  'no worker: a tab left open for months': async (w, _, c) => {
    w.st.keep = 0; const q = await c.browser().newContext({ serviceWorkers: 'block' }), p = await q.newPage(); try {
      await p.goto(list(w)); await h1(p); w.st.edit = built; await wake(p, 1); await p.waitForTimeout(1500); await find(p); await p.waitForTimeout(300); assert.equal(await shown(p), 1, 'an untouched page takes the new list');
      w.st.edit = null; await wake(p, 30); await p.waitForSelector('.update-note'); assert.equal(await shown(p), 1, 'a page in use stays as it is');
      await p.locator('.update-note .btn:not(.primary)').click(); await wake(p, 1); await p.waitForTimeout(1000); assert.equal(await note(p), 0, 'asked again too soon'); await wake(p, 8); await p.waitForSelector('.update-note');
    } finally { await q.close(); }
  },
  'an update never reloads a page with text being typed or a dialog open': async (w, p) => {
    await start(w, p, list(w)); await again(p); let n = 0; p.on('load', () => n++); await find(p); await p.evaluate(() => { const d = document.createElement('dialog'); d.id = 'mine'; document.body.append(d); d.showModal(); }); w.st.v = 2; w.st.edit = rename; await wake(p, 30);
    await p.waitForSelector('.update-note', { state: 'attached' }); await p.waitForTimeout(3000); assert.equal(n, 0); assert.equal(await p.locator('.search input').inputValue(), 'Aaa a new'); assert.ok(await p.locator('#mine').evaluate((d) => d.open)); assert.deepEqual(await versions(p), [1]);
  },
  'messages of another version are let pass': async (w, p) => { await start(w, p); await again(p); const bad = []; p.on('pageerror', (e) => bad.push(e.message)); let n = 0; p.on('load', () => n++); await p.evaluate(() => { for (const m of [null, 'x', { type: 'of-the-future' }]) { navigator.serviceWorker.controller.postMessage(m); navigator.serviceWorker.dispatchEvent(new MessageEvent('message', { data: m })); } }); await p.waitForTimeout(1500); assert.deepEqual(bad, []); assert.equal(n, 0); assert.equal(await note(p), 0); await again(p); },
  'the worker switched off (scripts/sw-off.js)': async (w, p, c) => {
    w.st.keep = 0; await keep2(w, p); const q = await c.newPage(); await q.goto(w.url); await h1(q); const was = await p.evaluate(() => localStorage.getItem('yls-planner.v1')); let n = 0; for (const x of [p, q]) x.on('load', () => n++);
    w.st.worker = OFF; w.st.v = 2; await again(p); await p.waitForTimeout(5000); await h1(p); await h1(q); assert.ok(n <= 3, `${n} loads`); // the one above, and one more for each page
    for (const x of [p, q]) { assert.deepEqual(await versions(x), [2]); assert.equal(await x.evaluate(() => !!navigator.serviceWorker.controller), false); }
    assert.deepEqual(await p.evaluate(() => caches.keys()), []); assert.equal(await p.evaluate(() => localStorage.getItem('yls-planner.v1')), was); assert.match(was, /My own words/);
    assert.equal(await p.evaluate(() => new Promise((ok) => { const r = indexedDB.open('mine'); r.onsuccess = () => ok(r.result.objectStoreNames.contains('kept')); })), true); n = 0; w.st.v = 3; await again(p); await p.waitForTimeout(3000); assert.equal(n, 1); assert.deepEqual(await versions(p), [3]);
  },
};
let failed = 0;
for (const [name, fn] of Object.entries(cases).filter(([n]) => n.includes(process.argv[2] ?? ''))) {
  const w = await host(), c = await browser.newContext(), p = await c.newPage();
  p.setDefaultTimeout(20000); let timer;
  try { await Promise.race([fn(w, p, c), new Promise((_, no) => { timer = setTimeout(no, 45e3, new Error('took more than 45 s')); })]); console.log('ok   ', name); } catch (e) { failed++; console.log('FAIL ', name, e.message.slice(0, 600)); } finally { clearTimeout(timer); await c.close(); w.stop(); }
}
await browser.close(); process.exit(failed ? 1 : 0);
