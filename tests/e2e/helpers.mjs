// Shared pieces of the browser harness: server, contexts that record every problem, seeded state.
import { datesFor } from '../../site/js/lib/bids.js';
import { spawn } from 'node:child_process';
import { createServer } from 'node:net';
import { readFile } from 'node:fs/promises';
import { indexCore } from '../../site/js/lib/data.js';
import { nextTermCode } from '../../site/js/lib/format.js';
import assert from 'node:assert/strict';
export { assert };

const root = new URL('../../', import.meta.url), shift = Math.round(Date.now() - (performance.timeOrigin + performance.now())); // the real time comes from performance
export const KEY = 'yls-planner.v1';
export const data = indexCore(JSON.parse(await readFile(new URL('site/data/core.json', root), 'utf8')));

const freePort = () => new Promise((ok) => { const s = createServer(); s.listen(0, '127.0.0.1', () => { const { port } = s.address(); s.close(() => ok(port)); }); });
export async function startServer(port, env) {
  port ||= await freePort();
  const proc = spawn(process.execPath, ['--import', './tests/clock.mjs', 'scripts/serve.mjs', String(port)], { cwd: root, env: { ...process.env, ...env }, stdio: ['ignore', 'pipe', 'inherit'] });
  await new Promise((ok, no) => { proc.stdout.once('data', ok); proc.once('exit', (c) => no(new Error('server exited ' + c))); });
  return { base: `http://127.0.0.1:${port}/`, stop: () => new Promise((ok) => { if (proc.exitCode !== null || proc.signalCode !== null) return ok(); proc.once('exit', ok); proc.kill(); }) };
}

// A fresh browser context. `problems` collects console errors, page errors and failed requests.
export async function open(browser, base, opts = {}) {
  const { state, raw, width = 1280, height = 800, scheme = 'light', ...rest } = opts;
  const phone = width <= 480;
  const context = await browser.newContext({ viewport: { width, height }, colorScheme: scheme, ...(phone ? { hasTouch: true, isMobile: true } : {}), reducedMotion: 'reduce', ...rest });
  context.setDefaultTimeout(5000);
  await context.addInitScript((from) => { const Real = Date; globalThis.Date = class Date extends Real { constructor(...a) { if (a.length) super(...a); else super(Real.now() + from); } static now() { return Real.now() + from; } }; }, shift); // the frozen day of tests/clock.mjs
  const seed = raw ?? (state ? JSON.stringify(state) : null);
  if (seed !== null) await context.addInitScript(([k, v]) => { try { if (!sessionStorage.getItem('seeded')) { sessionStorage.setItem('seeded', '1'); localStorage.setItem(k, v); } } catch {} }, [KEY, seed]);
  const problems = [];
  const watch = (page) => {
    // Closing a dialog takes its history entry off again (lib/dom.js). That step back is asynchronous, and a browser drops a reload that starts
    // in the same few milliseconds (ERR_ABORTED), and goes back from another address that was opened in them. A person cannot be that fast, so wait for the step as a person would.
    const reload = page.reload.bind(page);
    const settled = () => page.waitForFunction(() => !history.state?.dlg || document.querySelector('dialog[open]'), null, { timeout: 3000 }).catch(() => {}), goto = page.goto.bind(page);
    page.reload = async (o) => { await settled(); return reload(o); }; page.goto = async (u, o) => { if (page.url().startsWith(base)) await settled(); return goto(u, o); };
    page.on('console', (m) => { if (m.type() === 'error') problems.push('console: ' + m.text().slice(0, 200) + (m.location()?.url ? ' @ ' + m.location().url.replace(base, '') : '')); });
    page.on('pageerror', (e) => problems.push('page error: ' + e.message.slice(0, 200) + ' ' + (e.stack?.split('\n')[1]?.trim() ?? '').replace(base, '')));
    page.on('requestfailed', (r) => { const t = r.failure()?.errorText; if (t !== 'net::ERR_ABORTED') problems.push(`request failed: ${r.url().replace(base, '')} ${t}`); });
    page.on('response', (r) => { if (r.status() >= 400) problems.push(`HTTP ${r.status()}: ${r.url().replace(base, '')}`); });
  };
  context.on('page', watch);
  const page = await context.newPage();
  const goto = async (route = '') => { await page.goto(base + '#/' + route); await ready(page); };
  return { context, page, problems, goto, close: () => context.close() };
}

// The app is ready when the current view has drawn its heading and the loading text is gone.
export async function ready(page) {
  await page.waitForFunction(() => document.querySelector('main h1') && !/Loading the course list/.test(document.querySelector('main').textContent), null, { timeout: 8000 })
    .catch(() => {});
  await page.waitForLoadState('networkidle').catch(() => {});
  await page.waitForTimeout(120);
}
export const nav = async (page, route) => { await page.evaluate((r) => { location.hash = '#/' + r; }, route); await ready(page); };
export const stateOf = (page) => page.evaluate((k) => { try { return JSON.parse(localStorage.getItem(k)); } catch { return null; } }, KEY);
export const mainText = (page) => page.locator('main').innerText();

// ---- data picks
export const next = data.next;
export const nextOfferings = data.offerings.filter((o) => o.t === next && !o.hid);
/** First and last day of a stage of the coming term: 'bidding', 'results' (bidding is over, add/drop has not begun) or 'adddrop'. */
export const stageDays = (id) => { const { bid, add } = datesFor(next), after = (d) => new Date(Date.parse(d + 'T12:00:00Z') + 864e5).toISOString().slice(0, 10), [start, end] = id === 'bidding' ? bid : id === 'adddrop' ? add : [after(bid[1]), bid[1]]; return { start, end }; };
const overlap = (a, b) => a.m.some(([d, s, e]) => b.m.some(([d2, s2, e2]) => d === d2 && s < e2 && s2 < e));
export function clashingPair() {
  for (const a of nextOfferings) { if (!a.m.length) continue; const b = nextOfferings.find((x) => x.crn !== a.crn && x.g !== a.g && overlap(a, x)); if (b) return [a, b]; }
}
export const sample = () => {
  const popular = [...data.groups].sort((a, b) => b.offered.length - a.offered.length)[0].id;
  const [a, b] = clashingPair();
  const prof = [...data.profs].sort((x, y) => y.offered.length - x.offered.length)[0].id;
  return { group: popular, prof, a, b };
};
// A well-used student: long titles, a clash, a three-year plan, interests and notes.
export function seeded() {
  const long = [...nextOfferings].filter((o) => o.m.length).sort((x, y) => y.title.length - x.title.length).slice(0, 3);
  const { a, b, group } = sample();
  const groups = [...new Set([...long, a, b].map((o) => o.g))];
  const plan = {}, t1 = nextTermCode(next), t2 = nextTermCode(t1), before = data.terms.at(-2).code, start = +before.slice(4) === 3 ? before : data.terms.at(-3).code; // a student in the first year, whichever term comes next
  [next, t1, t2].forEach((t) => { plan[t] = [...long.map((o) => ({ g: o.g })), { g: group }, { g: 'custom', custom: 'A very long custom course title that should wrap on a small phone screen', u: 3 }]; });
  plan[before] = [{ g: a.g }];
  return {
    v: 1, profile: { start, grad: `${+start.slice(0, 4) + 3}01`, joint: false },
    interest: Object.fromEntries(groups.map((g, i) => [g, ['must', 'want', 'maybe', 'no'][i % 4]])),
    notes: { [group]: 'Ask around about this one.' },
    sched: { [next]: { active: 0, list: [{ name: 'A', picks: [a.crn, b.crn, ...long.map((o) => o.crn)] }, { name: 'B', picks: [] }, { name: 'C', picks: [] }] } },
    bids: {}, plan, prefs: {},
  };
}
