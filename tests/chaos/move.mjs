// A move to another web address (docs/MOVING.md), from end to end: two servers, and a visitor of the old one.
// node tests/chaos/move.mjs [--old=<folder with the site as it was before the move>] [part of a name]
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { extname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { launch } from '../../scraper/browser.mjs';
import { writeMoved } from '../../scripts/moved.mjs';
import { encodeShare, readBackup } from '../../site/js/lib/share.js';
const site = fileURLToPath(new URL('../../site/', import.meta.url)), before = process.argv.find((a) => a.startsWith('--old='))?.slice(6) ?? site, only = process.argv.slice(2).find((a) => !a.startsWith('-')) ?? '';
const BASE = '/yls-course-planner/', KEY = 'yls-planner.v1', TYPE = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.svg': 'image/svg+xml', '.png': 'image/png', '.woff2': 'font/woff2', '.webmanifest': 'application/manifest+json' };
/** Serves a folder under BASE the way GitHub Pages does: cached for ten minutes, 404.html for what is not there. */
async function host(folder) {
  const st = { folder }, srv = createServer(async (q, s) => {
    let p = new URL(q.url, 'http://x').pathname; if (p.endsWith('/')) p += 'index.html'; const send = (code, b, type) => { s.writeHead(code, { 'content-type': type, 'cache-control': 'max-age=600' }); s.end(b); };
    try { if (!p.startsWith(BASE)) throw 0; send(200, await readFile(join(st.folder, p.slice(BASE.length))), TYPE[extname(p)] ?? 'text/plain'); } catch { send(404, await readFile(join(st.folder, '404.html')).catch(() => 'not found'), 'text/html'); }
  });
  await new Promise((r) => srv.listen(0, '127.0.0.1', r)); return { st, url: `http://127.0.0.1:${srv.address().port}${BASE}`, stop: () => { srv.closeAllConnections(); srv.close(); } };
}
const core = JSON.parse(await readFile(join(site, 'data/core.json'), 'utf8')), next = core.next, groups = core.groups.map((g) => g.id), crns = core.offerings.filter((o) => o.t === next).map((o) => o.crn);
const later = (t, n) => { const k = (+t.slice(0, 4)) * 2 + (t.endsWith('03') ? 1 : 0) + n; return `${Math.floor(k / 2)}0${k % 2 ? 3 : 1}`; };
// Words that do not compress well, as real notes do not.
const words = (n, seed = 1) => { let x = seed; return Array.from({ length: n }, () => { x = (x * 48271) % 2147483647; return x.toString(36); }).join(' '); };
/** A student with `plans` versions of a plan and `notes` notes of `size` words. */
function student({ plans = 1, notes = 2, size = 8 } = {}) {
  const plan = (k) => Object.fromEntries([1, 2, 3, 4].map((n) => [later(next, n), [0, 1, 2, 3].map((i) => ({ g: groups[(k * 40 + n * 7 + i) % groups.length], u: 3 }))]));
  return { v: 1, profile: { start: later(next, -1), grad: null, joint: false }, interest: {}, notes: Object.fromEntries(groups.slice(0, notes).map((g, i) => [g, words(size, i + 1)])), sched: { [next]: { active: 0, list: [{ name: 'A', picks: crns.slice(0, 4) }, { name: 'B', picks: crns.slice(5, 8) }, { name: 'C', picks: [] }] } }, bids: {},
    plan: plan(0), plans: { active: 0, list: Array.from({ length: plans }, (_, k) => ({ id: `Plan ${k}`, name: `Plan ${k}`, plan: k ? plan(k) : null })) }, prefs: {} };
}
const CHANGED = Date.now() - 864e5;
const saved = (p, k = KEY) => p.evaluate((x) => localStorage.getItem(x), k), at = (p, w) => p.waitForURL((u) => u.href.startsWith(w.url), { timeout: 10000 }), h1 = (p, text) => p.waitForFunction((t) => document.querySelector('main h1')?.textContent === t, text, { timeout: 10000 }), press = (p, name) => p.getByRole('button', { name, exact: true }).click();
const MOVED = 'The course planner has moved', BRING = 'Bring your planner to this device', HERE = 'Your planner is on this device';
/** What the student chose, as both places hold it. */
const gist = (text) => { const s = JSON.parse(text); return { notes: s.notes, picks: s.sched[next]?.list.map((l) => l.picks), start: s.profile.start, plans: s.plans.list.map((x, i) => Object.entries(i === s.plans.active ? s.plan : x.plan).filter(([t]) => t > next).map(([t, l]) => [t, l.map((e) => e.g)])) }; };
/** Saves a plan at the old address, without opening the site. */
const seed = async (p, w, text) => { await p.goto(w.url + 'sw.js'); await p.evaluate(([k, t, c]) => { localStorage.setItem(k, t); localStorage.setItem(k + '.at', c); }, [KEY, typeof text === 'string' ? text : JSON.stringify(text), CHANGED]); };
const browser = await launch({ local: true });

const cases = {
  'an old visitor with the offline copy and a large plan': async ({ a, b, p, move }) => {
    const big = student({ plans: 6, notes: 60, size: 60 }); await seed(p, a, big); await p.goto(a.url + '?sw'); await p.waitForSelector('html.ready main h1'); await p.evaluate(() => navigator.serviceWorker.ready); await p.waitForTimeout(1500); await p.reload(); await p.waitForSelector('html.ready main h1');
    assert.ok(await p.evaluate(() => !!navigator.serviceWorker.controller)); const had = gist(await saved(p)); move();
    await p.goto(a.url + '?sw'); await p.waitForSelector('html.ready main h1'); await p.waitForSelector('.update-note', { timeout: 15000 }); // the saved copy opens once more, and offers a reload
    await p.evaluate(() => { location.hash = '#/plan'; }); await p.waitForSelector('[data-view="plan"] h1'); // and still works until then
    await p.locator('.update-note .primary').click(); await at(p, b); await h1(p, BRING); assert.doesNotMatch(p.url(), /data\/./); await press(p, 'Load it on this device'); await h1(p, HERE);
    assert.deepEqual(gist(await saved(p)), had); assert.ok(Math.abs(+(await saved(p, KEY + '.at')) - CHANGED) < 2 * 864e5);
    await p.goto(a.url); await p.waitForSelector('#do button'); assert.deepEqual(gist(await saved(p)), had); assert.deepEqual(await p.evaluate(async () => [(await navigator.serviceWorker.getRegistrations()).length, (await caches.keys()).filter((n) => n.startsWith('ylscp-')).length]), [0, 0]);
  },
  'closed and opened again, without pressing Reload': async ({ a, b, c, p, move }) => {
    await seed(p, a, student()); await p.goto(a.url + '?sw'); await p.waitForSelector('html.ready main h1'); await p.evaluate(() => navigator.serviceWorker.ready); await p.waitForTimeout(1500); move();
    await p.goto(a.url + '?sw'); await p.waitForTimeout(4000); const q = await c.newPage(); await p.close(); await q.goto(a.url); await at(q, b); await h1(q, BRING);
  },
  'a new visitor, without a plan': async ({ a, b, p, move }) => { move(); await p.goto(a.url + '#/courses'); await at(p, b); await p.waitForSelector('[data-view="courses"] h1'); assert.equal(new URL(p.url()).hash.slice(0, 9), '#/courses'); },
  'links sent by others open at the new address, whole': async ({ a, b, p, move }) => {
    move(); const s = await encodeShare({ kind: 'schedule', term: next, crns: crns.slice(0, 4), name: 'A', by: 'Sam' });
    for (const hash of [`#/s/${s}`, `#/course/${groups[3]}`, `#/data/${await encodeShare({ kind: 'backup', state: student() })}`]) { const seen = []; const on = (f) => seen.push(f.url()); p.on('framenavigated', on); await p.goto(a.url + hash); await at(p, b); await p.waitForSelector('main h1'); p.off('framenavigated', on); assert.ok(seen.includes(b.url + hash), hash.slice(0, 30)); assert.doesNotMatch(await p.innerText('main h1'), /could not/); }
  },
  'a link from a classmate, while a plan waits here': async ({ a, b, p, move }) => {
    await seed(p, a, student()); move(); const hash = `#/s/${await encodeShare({ kind: 'schedule', term: next, crns: crns.slice(0, 4), name: 'A' })}`;
    await p.goto(a.url + hash); await press(p, 'Open the link'); await at(p, b); await p.waitForSelector('[data-view="s"] h1'); assert.equal(new URL(p.url()).hash, hash);
    await p.goto(a.url + hash); await press(p, 'Bring my plan to the new address'); await at(p, b); await h1(p, BRING); await p.goto(a.url + hash); await at(p, b); await p.waitForSelector('[data-view="s"] h1'); // once it has been sent, links go straight on
  },
  'again years later: newer work at the new address stays': async ({ a, b, p, move }) => {
    await seed(p, a, student()); move(); await p.goto(a.url); await at(p, b); await h1(p, BRING); await press(p, 'Load it on this device'); await h1(p, HERE);
    await p.evaluate(async (k) => { const s = JSON.parse(localStorage.getItem(k)); s.notes = { newer: 'Written at the new address' }; localStorage.setItem(k, JSON.stringify(s)); localStorage.setItem(k + '.at', Date.now()); }, KEY); const now = gist(await saved(p));
    await p.goto(a.url); await h1(p, MOVED); assert.match(await p.innerText('#say'), /was sent to the new address on/); await press(p, 'Open the new address'); await at(p, b); await p.waitForSelector('html.ready main h1'); assert.deepEqual(gist(await saved(p)), now);
    await p.goto(a.url); await press(p, 'Bring it again'); await at(p, b); await h1(p, BRING); assert.match(await p.innerText('.data-confirm'), /older than what is on this device/); assert.equal(await p.innerText('.data-confirm .btn.primary'), 'Leave this device as it is'); assert.deepEqual(gist(await saved(p)), now);
  },
  'a little is also brought: a class year alone, or the classes of a semester that is over': async ({ a, b, p, move }) => {
    const blank = { v: 1, profile: { start: null, grad: null, joint: false }, interest: {}, notes: {}, sched: {}, bids: {}, plan: {}, prefs: {} }, past = core.terms.map((t) => t.code).filter((t) => t < next).at(-1), picks = core.offerings.filter((o) => o.t === past).slice(0, 3).map((o) => o.crn); move();
    for (const x of [{ profile: { start: later(next, -1), grad: null, joint: false } }, { sched: { [past]: { active: 0, list: [{ name: 'A', picks }, { name: 'B', picks: [] }, { name: 'C', picks: [] }] } } }]) { await seed(p, a, { ...blank, ...x }); await p.goto(a.url); await at(p, b); await h1(p, BRING); await p.waitForSelector('.data-confirm'); }
    await seed(p, a, { ...blank, plans: { active: 0, list: [{ id: 'My plan', name: 'My plan', plan: null }] } }); await p.goto(a.url); await at(p, b); await p.waitForSelector('[data-view="home"] h1'); // nothing of theirs: straight on
  },
  'a semester ended between the last visit and the move: it is settled as it would be without a move': async ({ a, b, p, move }) => {
    const past = core.terms.map((t) => t.code).filter((t) => t < next).at(-1), ps = core.offerings.filter((o) => o.t === past).slice(0, 5).map((o) => o.crn), s = student({ plans: 2 });
    s.sched = { [past]: { active: 0, list: [{ name: 'A', picks: ps }, { name: 'B', picks: [] }, { name: 'C', picks: [] }] } }; s.bids = { [past]: { status: { [ps[0]]: 'in', [ps[1]]: 'in', [ps[2]]: 'wait' } } }; s.plan[past] = [{ custom: 'Supervised research', u: 2 }];
    const settled = async () => { await p.goto(b.url + '#/plan'); await p.waitForSelector('[data-view="plan"] h1'); await p.waitForTimeout(500); const x = JSON.parse(await saved(p)); return { sched: x.sched, bids: x.bids, plan: x.plan, plans: x.plans, profile: x.profile, asks: (await p.innerText('main')).split(/\nSaved (?:only )?in this browser/)[0] }; };
    await seed(p, b, s); const stayed = await settled(); assert.ok(stayed.sched[past].done && stayed.plan[past].length > 1, 'the semester was settled'); await p.evaluate(() => localStorage.clear());
    await seed(p, a, s); move(); await p.goto(a.url); await at(p, b); await h1(p, BRING); await press(p, 'Load it on this device'); await h1(p, HERE); assert.deepEqual(await settled(), stayed);
  },
  'the plan changed at the old address after it was sent': async ({ a, b, p, move }) => { await seed(p, a, student()); move(); await p.goto(a.url); await at(p, b); await h1(p, BRING); await seed(p, { url: a.url }, student({ notes: 5 })); await p.goto(a.url); await at(p, b); await h1(p, BRING); },
  'on a phone': async ({ a, b, c, move }) => {
    const s = student({ plans: 2, notes: 12, size: 20 }), m = await browser.newContext({ viewport: { width: 360, height: 640 }, isMobile: true, hasTouch: true }), q = await m.newPage();
    try { await seed(q, a, s); move(); await q.goto(a.url); await at(q, b); await h1(q, BRING); await press(q, 'Load it on this device'); await h1(q, HERE); assert.deepEqual(gist(await saved(q)).notes, s.notes); await q.goto(a.url); await q.waitForSelector('#do button'); assert.ok(await q.evaluate(() => document.documentElement.scrollWidth <= innerWidth)); } finally { await m.close(); }
  },
  'the longest plan a link can hold, and one that is too long': async ({ a, b, p, move }) => {
    await seed(p, a, student({ notes: 150, size: 150 })); move(); const seen = []; p.on('framenavigated', (f) => seen.push(f.url().length));
    await p.goto(a.url); await at(p, b); await h1(p, BRING); await press(p, 'Load it on this device'); await h1(p, HERE); assert.equal(Object.keys(JSON.parse(await saved(p)).notes).length, 150); assert.ok(Math.max(...seen) > 130000, `${Math.max(...seen)} characters of address`);
    const huge = student({ notes: 300, size: 185 }); await seed(p, { url: a.url }, huge); await p.goto(a.url); await p.waitForSelector('#do button'); assert.match(await p.innerText('#say'), /too large/);
    const [d] = await Promise.all([p.waitForEvent('download'), press(p, 'Download my plan')]), path = await d.path(); assert.equal(Object.keys(readBackup(await readFile(path, 'utf8')).state.notes).length, 300);
    await press(p, 'Load the file at the new address'); await at(p, b); await p.waitForSelector('#backup'); await p.locator('input[type=file]').setInputFiles({ name: 'b.json', mimeType: 'application/json', buffer: await readFile(path) }); await press(p, 'Load it, and keep a copy of mine'); await p.waitForFunction((k) => Object.keys(JSON.parse(localStorage.getItem(k)).notes).length === 300, KEY);
  },
  'saved data that cannot be read, or is from newer code': async ({ a, p, move }) => { move(); for (const text of ['{"v":1,"notes":{"torts":"half a fi', '{"v":2,"future":1}']) { await seed(p, a, text); await p.goto(a.url); await p.waitForSelector('#do button'); const [d] = await Promise.all([p.waitForEvent('download'), press(p, 'Download my plan')]); assert.equal(await readFile(await d.path(), 'utf8'), text); assert.equal(await saved(p), text); } },
  'storage is blocked': async ({ a, b, c, p, move }) => { move(); await c.addInitScript(() => { for (const k of ['localStorage', 'sessionStorage', 'caches', 'indexedDB']) Object.defineProperty(window, k, { get() { throw new DOMException('blocked', 'SecurityError'); } }); }); await p.goto(a.url + '#/plan'); await at(p, b); await p.waitForSelector('[data-view="plan"] h1'); },
  'storage is full': async ({ a, b, p, move }) => { await seed(p, a, student()); move(); await p.goto(a.url + 'sw.js'); await p.evaluate(() => { let t = 'x'.repeat(1 << 20); for (let i = 0; t; i++) try { localStorage.setItem('fill' + i, t); } catch { t = t.slice(0, t.length >> 1); } }); await p.goto(a.url); await at(p, b); await h1(p, BRING); },
  'no JavaScript, and an address that never was': async ({ a, b, move }) => { move(); const c = await browser.newContext({ javaScriptEnabled: false }), q = await c.newPage(); try { for (const x of ['', 'some/old/page']) { await q.goto(a.url + x); assert.equal(await q.innerText('h1'), MOVED); await q.locator('a').click(); await at(q, b); } } finally { await c.close(); } },
  'an old browser that cannot compress': async ({ a, b, c, p, move }) => { await seed(p, a, student()); move(); await c.addInitScript(() => { delete window.CompressionStream; }); await p.goto(a.url); await at(p, b); await h1(p, BRING); },
};
let failed = 0; const off = (await readFile(join(site, 'sw.js'))).equals(await readFile(new URL('../../scripts/sw-off.js', import.meta.url))); // the switch must be publishable
for (const [name, fn] of Object.entries(cases)) {
  if (!name.includes(only) || (off && /offline copy|without pressing/.test(name))) continue; const a = await host(before), b = await host(site), dir = await mkdtemp(join(tmpdir(), 'moved-')), c = await browser.newContext(), p = await c.newPage(); await writeMoved(b.url, dir);
  const errors = []; c.on('page', (q) => q.on('pageerror', (e) => errors.push(e.message))); p.on('pageerror', (e) => errors.push(e.message));
  try { await fn({ a, b, c, p, move: () => { a.st.folder = dir; } }); assert.deepEqual(errors, []); console.log('ok   ', name); } catch (e) { failed++; console.log('FAIL ', name, e.message.slice(0, 700), p.isClosed() ? '' : p.url().slice(0, 120)); } finally { await c.close(); a.stop(); b.stop(); await rm(dir, { recursive: true }); }
}
await browser.close(); process.exit(failed ? 1 : 0);
