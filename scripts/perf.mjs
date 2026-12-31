// How fast the site opens and answers.  node scripts/perf.mjs [runs, default 5] [--site <another copy of site/>]
// Serves the site as GitHub Pages does (HTTP/2, gzip, ten minutes in the browser's cache) over one slow 4G line that the page
// and the service worker share, to a phone-sized Chrome with a 4x slower processor. Prints the median of each step, and fails
// over the limits below. Comparing two versions: run both on the same machine, one after the other.
import { createSecureServer } from 'node:http2';
import { execFileSync } from 'node:child_process';
import { createHash, X509Certificate } from 'node:crypto';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { readFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { extname, join, normalize, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { gzipSync } from 'node:zlib';
import { launch } from '../scraper/browser.mjs';

const LIMITS = { 'first visit: schedule usable': 1500, 'later visit: schedule usable': 600, 'search, slowest key': 100 }; // ms
const CPU = 4, RTT = 150, BYTES_PER_MS = 1.6e6 / 8 / 1000, args = process.argv.slice(2), RUNS = Number(args.find((a) => /^\d+$/.test(a)) ?? 5);
const root = args.includes('--site') ? resolve(args[args.indexOf('--site') + 1]) : fileURLToPath(new URL('../site/', import.meta.url));
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.woff2': 'font/woff2', '.svg': 'image/svg+xml', '.png': 'image/png', '.webmanifest': 'application/manifest+json' };
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

// ---- the line: every answer waits one round trip, then all share the bandwidth, the most urgent first
let build = 0, down = false, bytes = 0, queue = [], sending = false;
async function pump() {
  if (sending) return; sending = true;
  let free = performance.now();
  while (queue.length) {
    queue.sort((a, b) => a.urgency - b.urgency); const x = queue[0], part = x.body.subarray(x.at, x.at + 4096);
    if (x.res.destroyed) { queue.shift(); continue; }
    free = Math.max(free, performance.now() - 20) + part.length / BYTES_PER_MS; if (free > performance.now()) await wait(free - performance.now());
    x.at += part.length; bytes += part.length;
    if (x.at < x.body.length) x.res.write(part); else { x.res.end(part); queue.splice(queue.indexOf(x), 1); }
  }
  sending = false;
}
const zipped = new Map();
async function answer(q, res) {
  if (down) return q.stream.session.destroy();
  let p = normalize(decodeURIComponent(new URL(q.url, 'http://x').pathname)); if (p.endsWith('/')) p += 'index.html';
  await wait(RTT);
  try {
    if (!zipped.has(p)) { const b = await readFile(join(root, p)); zipped.set(p, ['.woff2', '.png'].includes(extname(p)) ? b : gzipSync(b)); }
    const body = zipped.get(p), etag = createHash('sha1').update(body).digest('hex') + (p.includes('/data/') ? build : ''), head = { 'content-type': TYPES[extname(p)] ?? 'application/octet-stream', 'cache-control': 'max-age=600', etag };
    if (q.headers['if-none-match'] === etag) { res.writeHead(304, head); return res.end(); }
    res.writeHead(200, { ...head, ...(!/woff2|png/.test(p) && { 'content-encoding': 'gzip' }) });
    queue.push({ res, body, at: 0, urgency: Number(/u=(\d)/.exec(q.headers.priority ?? '')?.[1] ?? 3) }); pump();
  } catch { res.writeHead(404); res.end(); }
}
const dir = mkdtempSync(join(tmpdir(), 'perf-'));
execFileSync('openssl', ['req', '-x509', '-newkey', 'ec', '-pkeyopt', 'ec_paramgen_curve:prime256v1', '-nodes', '-keyout', join(dir, 'key'), '-out', join(dir, 'cert'), '-subj', '/CN=localhost', '-days', '1'], { stdio: 'ignore' });
const key = readFileSync(join(dir, 'key')), cert = readFileSync(join(dir, 'cert')), server = createSecureServer({ key, cert }, answer);
const trusted = createHash('sha256').update(new X509Certificate(cert).publicKey.export({ type: 'spki', format: 'der' })).digest('base64'); // ignoring the error altogether would turn off the browser's cache
rmSync(dir, { recursive: true });
const sessions = new Set(); server.on('session', (s) => { sessions.add(s); s.on('close', () => sessions.delete(s)); });
await new Promise((r) => server.listen(0, '127.0.0.1', r));
const base = `https://127.0.0.1:${server.address().port}/?sw`;

// ---- in the page: `until(test)` is the time of the first frame drawn after test() holds; `act(do, test)` how long that took from do()
const inPage = () => {
  window.until = (test) => new Promise((done) => {
    const look = () => { if (!test()) return false; mo.disconnect(); requestAnimationFrame(() => { const c = new MessageChannel(); c.port1.onmessage = () => done(performance.now()); c.port2.postMessage(0); }); return true; };
    const mo = new MutationObserver(look); mo.observe(document, { subtree: true, childList: true, attributes: true, characterData: true }); look();
  });
  window.act = async (act, test) => { const t = performance.now(), end = window.until(test); act(); return (await end) - t; };
  window.usable = window.until(() => document.querySelector('html.ready [data-view=home] .week, html.ready [data-view=home] .next-mine table'));
};

const core = JSON.parse(await readFile(join(root, 'data/core.json'), 'utf8')), sized = core.offerings.filter((o) => o.t === core.next && o.m.length && o.cap >= 60).slice(0, 4).map((o) => o.crn); // a student with four classes
const student = JSON.stringify({ v: 1, sched: { [core.next]: { active: 0, list: [{ name: 'A', picks: sized }] } } });
const browser = await launch({ local: true, args: ['--ignore-certificate-errors-spki-list=' + trusted] }), times = new Map(), problems = [];
const note = (step, ms) => times.set(step, [...(times.get(step) ?? []), ms]);
async function visit(context, name) {
  const page = await context.newPage(), cdp = await context.newCDPSession(page); page.on('pageerror', (e) => problems.push(e.message));
  await cdp.send('Emulation.setCPUThrottlingRate', { rate: CPU }); await page.goto(base);
  note(`${name}: schedule usable`, await page.evaluate(() => window.usable));
  note(`${name}: first paint`, await page.evaluate(() => performance.getEntriesByName('first-contentful-paint')[0]?.startTime));
  return page;
}
try {
  for (let run = 0; run < RUNS; run++) {
    const context = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
    await context.addInitScript(([k, v]) => { localStorage.getItem(k) ?? localStorage.setItem(k, v); }, ['yls-planner.v1', student]); await context.addInitScript(inPage);
    bytes = 0; const page = await visit(context, 'first visit'); note('first visit: KB before usable', bytes / 1024);
    const step = async (name, act, test, arg) => note(name, await page.evaluate(([a, t, arg]) => window.act(() => (0, eval)(a)(arg), () => (0, eval)(t)(arg)), [String(act), String(test), arg]));
    const tab = (to) => document.querySelector(`.tabs a[data-nav=${to}]`).click();
    await step('Courses tab, at once', tab, () => document.querySelector('[data-view=next] .crow'), 'next');
    await page.evaluate(() => navigator.serviceWorker.ready); await wait(4000);
    let worst = 0; // each key until the list has answered and the screen shows it
    for (const q of ['a', 'ad', 'adm', 'tax', 'crim pro', '']) { worst = Math.max(worst, await page.evaluate((v) => { const i = document.querySelector('.search input'), c = document.querySelector('.count').textContent, l = document.querySelector('.vlist'); let hit = false; const mo = new MutationObserver(() => { hit = true; }); mo.observe(l, { childList: true, subtree: true }); return window.act(() => { i.value = v; i.dispatchEvent(new Event('input', { bubbles: true })); }, () => hit || document.querySelector('.count').textContent !== c); }, q)); if (q === 'a') note('search, first key', worst); await wait(250); }
    note('search, slowest key', worst);
    await step('open a class', () => document.querySelector('.offer-title').click(), () => document.querySelector('dialog[open]'));
    await page.keyboard.press('Escape'); await wait(500);
    await step('Schedule tab', tab, () => document.querySelector('[data-view=home] .week, [data-view=home] .next-mine table'), 'home'); await wait(500);
    await step('Courses tab', tab, () => document.querySelector('[data-view=next] .crow'), 'next'); await wait(500);
    await step('all YLS courses', () => document.querySelector('[data-go=long]').click(), () => document.querySelector('[data-view=courses] .crow')); await wait(2500);
    await step('open a course page', () => document.querySelector('.crow h2 a').click(), () => document.querySelector('[data-view=course] h1')); await wait(500);
    await step('My plan tab', tab, () => document.querySelector('[data-view=plan] h1'), 'plan');
    build++; // the site is built anew every few hours, so by the next visit the lists must be downloaded again
    await page.close(); await (await visit(context, 'later visit')).waitForTimeout(3500);
    for (const p of context.pages()) await p.close();
    down = true; for (const s of sessions) s.destroy(); await visit(context, 'offline'); down = false;
    await context.close();
  }
} finally { await browser.close(); server.close(); }
const median = (a) => a.toSorted((x, y) => x - y)[a.length >> 1];
console.table(Object.fromEntries([...times].map(([k, v]) => [k, { median: Math.round(median(v)), lowest: Math.round(Math.min(...v)), highest: Math.round(Math.max(...v)) }])));
console.log(`${RUNS} runs, CPU ${CPU}x slower, 1.6 Mbps, ${RTT} ms round trip. Times in ms.`);
const failures = [...problems, ...Object.entries(LIMITS).filter(([k, max]) => median(times.get(k)) > max).map(([k, max]) => `${k}: ${Math.round(median(times.get(k)))} ms is over ${max} ms`)];
if (failures.length) { console.error('FAILED\n' + failures.join('\n')); process.exitCode = 1; }
