// Browsers that lack something, change the page, or take something away: docs/LONGTERM.md, Browsers.
import { assert, seeded } from '../helpers.mjs';
// Colors, popover and the rest as a browser of early 2023 sees them.
const old = async (s) => {
  await s.context.route(/\.css$/, async (r) => { const a = await r.fetch(); await r.fulfill({ response: a, body: (await a.text()).replaceAll('light-dark(', 'not-known(').replaceAll(':popover-open', ':not-known') }); });
  await s.context.route(/\/(\?.*)?$|term\.js$/, async (r) => { const a = await r.fetch(); await r.fulfill({ response: a, body: (await a.text()).replace(' popover ', ' ').replace("popover: 'auto'", '') }); });
  await s.context.addInitScript(() => { for (const k of ['showPopover', 'hidePopover', 'togglePopover', 'popover']) delete HTMLElement.prototype[k]; delete Element.prototype.checkVisibility; delete window.requestIdleCallback; for (const k of ['toSorted', 'toReversed', 'toSpliced', 'with']) delete Array.prototype[k]; });
};
// Google Translate: every text gives way to <font><font>text</font></font>, also what is drawn later.
const translate = () => {
  const one = (n) => { if (!n.data.trim() || /^(SCRIPT|STYLE|TEXTAREA|FONT)$/.test(n.parentNode?.nodeName ?? 'SCRIPT')) return; const a = document.createElement('font'), b = document.createElement('font'); b.textContent = n.data; a.append(b); n.replaceWith(a); };
  const all = (r) => { if (r.nodeType === 3) return one(r); if (r.nodeType !== 1) return; const w = document.createTreeWalker(r, 4), l = []; while (w.nextNode()) l.push(w.currentNode); l.forEach(one); };
  all(document.body); new MutationObserver((l) => { for (const m of l) for (const n of m.addedNodes) if (n.isConnected) all(n); }).observe(document.body, { subtree: true, childList: true });
};
const paint = (e) => { const c = getComputedStyle(e); return [c.backgroundColor, c.color]; };
export default {
  async 'a browser without light-dark() and popover: light colors, also on a dark device, and a menu that opens and closes'(t) {
    const s = await t.open({ state: seeded(), scheme: 'dark' }), p = s.page; await old(s); await s.goto('');
    assert.deepEqual(await p.locator('.btn.primary:visible').first().evaluate(paint), ['rgb(0, 53, 107)', 'rgb(255, 255, 255)']); assert.deepEqual((await p.locator('body').evaluate(paint)), ['rgb(255, 255, 255)', 'rgb(20, 24, 31)']);
    await p.locator('.classes .offer-title').first().click(); assert.equal((await p.locator('dialog[open]').evaluate(paint))[0], 'rgb(255, 255, 255)'); await p.keyboard.press('Escape');
    const menu = p.locator('#more'); assert.equal(await menu.isVisible(), false); await p.locator('.top-menu').click(); await menu.waitFor(); await p.keyboard.press('Escape'); assert.equal(await menu.isVisible(), false);
    await p.locator('.top-menu').click(); await p.mouse.click(300, 600); assert.equal(await menu.isVisible(), false, 'a press elsewhere closes it'); await p.locator('.top-menu').click(); await menu.getByText('Professors').click(); await p.locator('[data-view=profs] h1').waitFor(); assert.equal(await menu.isVisible(), false);
    await s.goto(''); const word = p.locator('.term').first(), tip = p.locator('.term-tip[data-open]'); await word.click(); assert.ok((await tip.innerText()).length > 20); await p.keyboard.press('Escape'); assert.equal(await tip.count(), 0);
  },
  async 'a browser that is too old for the scripts reads so at once'(t) {
    const s = await t.open({ width: 390 }), p = s.page; await s.context.addInitScript(() => { delete window.structuredClone; }); await p.goto(t.base); await p.getByText('This browser is too old for the planner.').waitFor({ timeout: 2000 });
    assert.equal(await p.locator('main a').getAttribute('href'), 'https://courses.law.yale.edu/'); await p.waitForTimeout(500); assert.equal(await p.locator('main h1').count(), 0); s.problems.length = 0;
  },
  async 'a translated page: Add adds, and the row opens only when it is pressed itself'(t) {
    const s = await t.open(), p = s.page; await s.goto('next'); await p.evaluate(translate); const row = p.locator('.crow').nth(1), crn = await row.getAttribute('data-id');
    await row.locator('.cadd font font').click(); await p.waitForTimeout(600); assert.equal(await p.locator('dialog[open]').count(), 0); assert.deepEqual(Object.values((await t.stateOf(p)).sched)[0].list[0].picks.map((c) => crn.slice(0, 7) + c), [crn]);
    await row.locator('.cadd font font').last().click(); await p.waitForTimeout(600); assert.equal(await p.locator('dialog[open]').count(), 0); assert.deepEqual(Object.values((await t.stateOf(p)).sched)[0].list[0].picks, []);
    await row.locator('h2 font').last().click(); await p.locator('dialog[open]').waitFor();
  },
  async 'every kind of storage refused, even to be asked for: the pages open, and the first change warns'(t) {
    const s = await t.open({ width: 390, base: t.base }), p = s.page; await s.context.addInitScript(() => { const no = { configurable: true, get() { throw new DOMException('The operation is insecure.', 'SecurityError'); } }; for (const k of ['localStorage', 'sessionStorage', 'indexedDB', 'caches']) Object.defineProperty(window, k, no); Object.defineProperty(Navigator.prototype, 'serviceWorker', no); });
    for (const r of ['', 'next', 'plan', 'data']) { await p.goto(t.base + '?sw#/' + r); await t.ready(p); assert.ok(await p.locator('main h1').count(), r); }
    await p.goto(t.base + '?sw#/next'); await t.ready(p); await p.locator('.cadd').first().click(); await p.getByRole('alert').filter({ hasText: 'not saving' }).waitFor();
  },
  async 'a window that cannot be fetched says so'(t) {
    const s = await t.open({ state: seeded() }), p = s.page; await s.goto(''); await p.route('**/components/share.js', (r) => r.abort()); await p.locator('.next-more>button').click(); await p.locator('.next-menu button', { hasText: 'Share' }).click(); await p.locator('.toast').filter({ hasText: 'This did not load. Check your connection' }).waitFor(); s.problems.length = 0;
  },
  async 'a page left open for days speaks of today, but not under an open window'(t) {
    const day = (d, n = 0) => new Date(Date.parse(d + 'T15:00:00Z') + n * 864e5), s = await t.open({ state: seeded() }), p = s.page, step = () => p.locator('.next-step').innerText();
    await p.clock.install({ time: day(t.stageDays('adddrop').start, -2) }); await p.goto(t.base); await t.ready(p); await p.clock.runFor(5000); await p.locator('.next-step').filter({ hasText: /\bfrom\b/ }).waitFor(); const then = await step();
    await p.locator('.classes .offer-title').first().click(); await p.locator('dialog[open]').waitFor(); await p.clock.setSystemTime(day(t.stageDays('adddrop').start, 3)); const wake = async () => { await p.evaluate(() => document.dispatchEvent(new Event('visibilitychange'))); await p.waitForTimeout(300); await p.clock.runFor(3000); };
    await wake(); assert.equal(await p.locator('dialog[open]').count(), 1); assert.equal(await step(), then); await p.keyboard.press('Escape'); await wake(); await p.locator('.next-step').filter({ hasText: /\buntil\b/ }).waitFor();
  },
};
