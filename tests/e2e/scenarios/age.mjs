// What a student sees when the site, its copy on the device, or the clock of the device is old or wrong.
import { assert, data, seeded, next } from '../helpers.mjs';
import { nextTermCode, termLabel } from '../../../site/js/lib/format.js';
import { lastDay } from '../../../site/js/lib/dates.js';

const day = 864e5, read = Date.parse(data.checkedAt), later = (n) => new Date(read + n * day), over = new Date(Date.parse(lastDay(next) + 'T12:00:00Z') + 5 * day);
const top = (p) => p.locator('.age'), set = async (p, at) => p.clock.setFixedTime(at);

export default {
  async 'a term that is over invites to no classes and asks about no seats'(t) {
    for (const state of [undefined, seeded()]) { const s = await t.open({ state }), p = s.page; await set(p, over); await s.goto(''); await p.waitForTimeout(400); const text = await p.locator('main').innerText(); assert.doesNotMatch(text, /Add classes|Start your|Build a schedule|Got a seat/); assert.equal((await p.locator('.classes-x button').count()) > 0, !!state, 'the classes stay'); }
  },
  async 'the site says its age in proportion: nothing for a week, then a line, then that it is out of date on every page'(t) {
    const s = await t.open({ state: seeded(), width: 390, height: 844 }), p = s.page, at = async (when, route) => { await set(p, when); await s.goto(route); await p.reload(); await t.ready(p); await p.waitForTimeout(300); return (await top(p).count()) ? top(p).innerText() : ''; };
    assert.equal(await at(later(3), ''), ''); assert.match(await at(later(9), ''), /^This course list is from .* \d{4}\. See YLS:Courses/); assert.equal(await top(p).evaluate((e) => e.matches('.is-out')), false);
    for (const route of ['', 'next', 'courses', 'plan', 'about']) { const text = await at(over, route); assert.match(text, /^This site is out of date\./, route); assert.ok(text.includes(termLabel(next)), route); }
    const tell = top(p).locator('a', { hasText: 'tell us' }); assert.match(await at(later(31), ''), /Please tell us that it stopped updating\.$/); assert.match(await tell.getAttribute('href'), /\/issues$/); await at(later(9), ''); assert.equal(await tell.count(), 0);
    await at(new Date(over.getTime() + 730 * day), ''); assert.doesNotMatch(await p.locator('main').innerText(), new RegExp(termLabel(nextTermCode(next)) + ' schedule'));
  },
  async 'a device whose clock is years wrong is put right by the server, and sees no false alarm'(t) {
    const own = await t.startServer(0, { SEND_DATE: '1' });
    try { for (const off of [900, -900]) { const s = await t.open({ base: own.base }); await set(s.page, new Date(Date.now() + off * day)); await s.page.goto(own.base + '#/next'); await t.ready(s.page); await s.page.waitForTimeout(500); assert.equal(await top(s.page).locator('strong').count(), 0, String(off)); assert.doesNotMatch(await s.page.locator('main').innerText(), /-\d+ (day|hour)|in the future/); } } finally { await own.stop(); }
  },
  async 'a clock that is a few days off shows the day of the server, on a first visit and with the saved copy'(t) {
    const own = await t.startServer(0, { SEND_DATE: '1' }), day = (p) => p.evaluate(() => import('./js/lib/format.js').then((m) => m.yaleDay())), now = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/New_York' });
    try { for (const off of [4, -4]) {
      const s = await t.open({ base: own.base }), p = s.page; await set(p, new Date(Date.now() + off * 864e5)); await p.goto(own.base + '?sw'); await t.ready(p); assert.equal(await day(p), now.format(Date.now()), `first visit, ${off}`);
      await p.evaluate(() => navigator.serviceWorker.ready); await p.reload(); await t.ready(p); await p.waitForTimeout(800); await p.reload(); await t.ready(p); await p.waitForTimeout(500); assert.ok(await p.evaluate(() => !!navigator.serviceWorker.controller)); assert.equal(await day(p), now.format(Date.now()), `later visit, ${off}`);
    } } finally { await own.stop(); }
  },
  async 'a copy on the device that is months old opens without a connection and says that it is out of date'(t) {
    const own = await t.startServer(0, { SEND_DATE: '1' });
    try {
      const s = await t.open({ base: own.base, state: seeded() }), p = s.page; await p.goto(own.base + '?sw'); await t.ready(p); await p.evaluate(() => navigator.serviceWorker.ready); await p.reload(); await t.ready(p); await p.waitForTimeout(800);
      await own.stop(); await set(p, over); await p.goto(own.base + '?sw#/next'); await p.reload(); await t.ready(p); await p.waitForTimeout(600); s.problems.length = 0;
      assert.match(await top(p).innerText(), /^This site is out of date\./); assert.ok(await p.locator('.crow').count() > 3, 'the old list still opens');
    } finally { await own.stop(); }
  },
  async 'when the scripts do not run, a plain message with the way to YLS:Courses shows itself'(t) {
    const s = await t.open({ width: 390, height: 844 }), p = s.page; await p.route('**/js/app.js', (r) => r.fulfill({ contentType: 'text/javascript', body: 'let x = ;' })); await p.goto(t.base); const line = p.locator('.slow');
    assert.equal(await line.isVisible(), false); await p.waitForTimeout(12500); assert.ok(await line.isVisible()); assert.match(await line.innerText(), /Reload the page/); assert.equal(await line.locator('a').getAttribute('href'), 'https://courses.law.yale.edu/'); s.problems.length = 0;
  },
};
