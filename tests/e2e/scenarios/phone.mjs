// What only a phone does: css/phone.css and lib/phone.js.
import { assert, nav, stateOf, next, nextOfferings, seeded } from '../helpers.mjs';

const touch = async (page) => { const c = await page.context().newCDPSession(page); return (type, x, y) => c.send('Input.dispatchTouchEvent', { type, touchPoints: type === 'touchEnd' ? [] : [{ x, y }] }); };
const tests = {
  async 'a dialog is a sheet that a swipe closes, and Back still leaves the page alone'(t) {
    const s = await t.open({ width: 390, height: 664 }), p = s.page; await s.goto('next'); await p.locator('.crow .offer-title').first().tap();
    const d = p.locator('dialog'); await d.waitFor(); await p.waitForTimeout(500); const box = await d.boundingBox(); assert.equal(Math.round(box.width), 390); assert.equal(Math.round(box.y + box.height), 664, 'it stands on the bottom edge');
    const send = await touch(p), pull = async (by) => { await send('touchStart', 120, box.y + 24); for (let i = 1; i <= 6; i++) { await send('touchMove', 120, box.y + 24 + (by * i) / 6); await p.waitForTimeout(40); } await send('touchEnd'); };
    await pull(30); await p.waitForTimeout(400); assert.equal(await d.count(), 1, 'a small pull springs back'); assert.equal(Math.round((await d.boundingBox()).y), Math.round(box.y));
    await pull(260); await d.waitFor({ state: 'detached' }); assert.equal(await p.evaluate(() => location.hash), '#/next');
  },
  async 'the dates and the way to backups on the schedule never catch each other’s taps'(t) {
    const pick = (re) => nextOfferings.find((o) => re.test(o.title) && o.en === 'open').crn, picks = [/^Evidence$/, /^Criminal Law and Admin/, /^Property and Reg/, /^Federal Income/].map(pick), state = { v: 1, sched: { [next]: { active: 0, list: [{ name: 'A', picks }] } } };
    for (const width of [360, 390]) {
      const s = await t.open({ width, height: 664, state }), p = s.page; await s.goto(); await p.locator('.next-step [data-f=backup]').waitFor();
      const hits = await p.evaluate(() => [...document.querySelectorAll('.next-step>*')].map((e) => { const r = e.getBoundingClientRect(); let wrong = 0; for (let y = r.top + 1; y < r.bottom; y += 3) for (const x of [0.1, 0.5, 0.9]) if (document.elementFromPoint(r.left + r.width * x, y) !== e) wrong++; return [wrong, r.height]; }));
      assert.equal(hits.length, 3, 'the dates, Got a seat? and Find backups'); for (const [wrong, height] of hits) { assert.equal(wrong, 0, `${width} px`); assert.ok(height >= 44); } await s.close();
    }
  },
  async 'filters open in a sheet, and the list below keeps its place unless a filter changed'(t) {
    const s = await t.open({ width: 390, height: 664 }), p = s.page; await s.goto('next'); const all = await p.locator('.count').innerText();
    await p.getByRole('button', { name: 'Filters' }).tap(); const d = p.getByRole('dialog', { name: 'Filters' }); await d.getByRole('button', { name: /^Exam \d+$/ }).tap(); await d.getByRole('button', { name: /^Show \d+ classes/ }).tap(); await d.waitFor({ state: 'detached' });
    assert.notEqual(await p.locator('.count').innerText(), all); await p.getByRole('button', { name: 'Filters (1)' }).tap(); await d.getByRole('button', { name: /^Exam \d+$/, pressed: true }).waitFor(); // a second look shows what is on
  },
  async 'a tap on the words of a choice ticks it, not only a tap on its box'(t) {
    for (const [view, key, words] of [['next', 'units', '3 units'], ['courses', 'units', '3 units'], ['courses', 'plan', 'Taken']]) {
      const s = await t.open({ width: 390, height: 844 }), p = s.page; await s.goto(view); await p.getByRole('button', { name: 'Filters' }).tap(); await p.locator(`[data-filter=${key}]`).tap(); await p.locator(`#f-${key} label span`, { hasText: words }).first().tap();
      assert.equal(await p.locator(`[data-filter=${key}] .tick-words`).innerText(), words); assert.ok(await p.locator(`#f-${key}`).isVisible(), 'the list stays open'); await s.close();
    }
  },
  async 'with one filter open, a tap on another one opens that one: nothing moves away under the finger, and nothing else is ticked'(t) {
    for (const view of ['next', 'courses']) {
      const s = await t.open({ width: 390, height: 844 }), p = s.page; await s.goto(view); await p.getByRole('button', { name: 'Filters' }).tap(); const keys = await p.locator('[data-filter]').evaluateAll((l) => l.map((e) => e.dataset.filter)), at = (k) => p.locator(`[data-filter=${k}]`);
      const tap = async (k) => { await at(k).scrollIntoViewIfNeeded(); const r = await at(k).boundingBox(); await p.touchscreen.tap(r.x + 20, r.y + r.height / 2); }, close = () => p.locator('[data-filter][aria-expanded=true]').evaluateAll((l) => l.forEach((b) => b.click()));
      for (const a of keys) for (const b of keys) if (a !== b) { await tap(a); await tap(b); assert.equal(await at(b).getAttribute('aria-expanded'), 'true', `${view}: ${a}, then ${b}`); assert.equal(await p.locator('.cfilters input:checked').count(), 0); await close(); }
      assert.deepEqual(s.problems, []); await s.close();
    }
  },
  async 'the list keeps its place after a look at the schedule, and its own tab goes to the top'(t) {
    const s = await t.open({ width: 390, height: 664 }), p = s.page; await s.goto('next'); for (const y of [2300, 2500]) { await p.evaluate((y) => scrollTo(0, y), y); await p.waitForTimeout(400); }
    const seen = () => p.evaluate(() => [...document.querySelectorAll('.crow')].filter((e) => { const r = e.getBoundingClientRect(); return r.top > 0 && r.bottom < innerHeight; }).map((e) => e.dataset.id));
    assert.ok(await p.evaluate(() => document.querySelector('.top').getBoundingClientRect().bottom) <= 0, 'the top row is out of the way'); const at = await seen();
    const id = at[1]; await p.locator(`article[data-id="${id}"] .cadd`).tap(); await p.getByRole('link', { name: 'View schedule' }).tap(); await p.locator('.next-open').tap(); await p.locator(`article[data-id="${at[0]}"]`).waitFor(); await p.waitForTimeout(1200);
    assert.ok((await seen()).some((x) => at.includes(x)), 'the same classes are on screen'); assert.equal((await stateOf(p)).sched[next].list[0].picks.length, 1);
    await p.locator('.tabs [data-nav=next]').tap(); await p.waitForTimeout(300); assert.equal(await p.evaluate(() => scrollY), 0);
  },
  async 'no small print in the week, no field that makes iOS zoom, no keyboard before a tap'(t) {
    for (const width of [360, 430]) {
      const state = seeded(); state.profile = { start: '202503', grad: '202801' }; const s = await t.open({ width, height: 740, state }), p = s.page;
      const small = (sel, min) => p.evaluate(([sel, min]) => [...document.querySelectorAll(sel)].filter((e) => e.checkVisibility() && parseFloat(getComputedStyle(e).fontSize) < min).map((e) => e.className + ' ' + getComputedStyle(e).fontSize), [sel, min]);
      await s.goto(''); assert.deepEqual(await small('.week *', 12), []); assert.deepEqual(await small('input,select,textarea', 16), []);
      for (const r of ['next', 'courses', 'plan', 'bid', 'data']) { await nav(p, r); assert.deepEqual(await small('input,select,textarea', 16), [], r); }
      await nav(p, 'plan'); await p.getByRole('button', { name: /^Add a course/ }).first().tap(); await p.getByRole('dialog').getByRole('searchbox').waitFor(); assert.notEqual(await p.evaluate(() => document.activeElement.localName), 'input');
    }
  },
  async 'a class in the week says when it ends, on a phone too'(t) {
    const pick = (re) => nextOfferings.find((o) => re.test(o.title) && o.en === 'open'), l = [pick(/^Evidence$/), pick(/^Criminal Law and Admin/), pick(/^Property and Reg/)], state = { v: 1, sched: { [next]: { active: 0, list: [{ name: 'A', picks: l.map((o) => o.crn) }] } } };
    for (const width of [390, 340]) { const s = await t.open({ width, height: 844, state }); await s.goto(''); await s.page.locator('.week-start').first().waitFor();
      for (const b of await s.page.locator('.week-start').all()) { assert.match((await b.innerText()).replace(/\n/g, ''), /^\d+:\d\d–\d+:\d\d$/, String(width)); assert.ok(await b.evaluate((e) => e.scrollWidth <= e.clientWidth + 1), 'nothing is cut off'); } await s.close(); }
  },
  async 'no sheet can be pushed sideways'(t) {
    const state = seeded(); const s = await t.open({ width: 390, height: 844, state }), p = s.page, d = p.locator('dialog[open]'), still = async (what) => { await d.waitFor(); await p.waitForTimeout(250); assert.deepEqual(await d.evaluate((e) => { e.scrollLeft = 50; return [e.scrollLeft, e.scrollWidth - e.clientWidth]; }), [0, 0], what); await p.keyboard.press('Escape'); await p.waitForFunction(() => !history.state?.dlg); };
    await s.goto('plan'); await p.locator('.plan-card').last().tap(); await still('a course'); await p.getByRole('button', { name: /^Add a course to/ }).first().tap(); await still('the picker'); await nav(p, 'next'); await p.locator('.crow .offer-title').first().tap(); await still('a class');
  },
  async 'a search goes to the top of the screen when the keyboard opens, and stays there at each letter'(t) {
    for (const view of ['next', 'courses']) {
      const s = await t.open({ width: 390, height: 664 }), p = s.page;
      await p.addInitScript(() => { const v = new EventTarget(); let h = null; for (const [k, f] of Object.entries({ height: () => h ?? innerHeight, width: () => innerWidth, offsetTop: () => 0, scale: () => 1 })) Object.defineProperty(v, k, { get: f }); Object.defineProperty(window, 'visualViewport', { value: v }); window.keyboard = (px) => { h = innerHeight - px; v.dispatchEvent(new Event('resize')); }; });
      await s.goto(view); await p.locator('.crow .cadd').first().tap(); await p.locator('.toast').waitFor(); const f = p.locator('main input[type=search]'), top = async () => Math.round((await f.boundingBox()).y);
      await f.tap(); await p.evaluate(() => window.keyboard(270)); await p.waitForTimeout(200); assert.equal(await top(), 8, view); assert.equal(await p.locator('.toast').count(), 0, 'the message does not cover the results');
      await p.keyboard.type('crim pro', { delay: 20 }); await p.waitForTimeout(300); assert.equal(await top(), 8, view); assert.ok((await p.locator('.crow').first().boundingBox()).y < 260, 'the first result is above the keyboard');
      await p.evaluate(() => window.keyboard(0)); await p.waitForTimeout(200); assert.equal(await top(), 8, 'and nothing jumps when it closes'); await s.close();
    }
  },
  async 'a message leaves when it is pushed down, or after a scroll, unless it asks something'(t) {
    const s = await t.open({ width: 390, height: 664 }), p = s.page, send = await touch(p), box = p.locator('body>.toasts .toast'), pull = async (x, y, by) => { await send('touchStart', x, y); for (let i = 1; i <= 8; i++) { await send('touchMove', x, y + (by * i) / 8); await p.waitForTimeout(20); } await send('touchEnd'); await p.waitForTimeout(200); };
    await s.goto('next'); await p.locator('.cadd', { hasText: 'Add' }).first().tap(); let r = await box.boundingBox(); await pull(120, r.y + 20, 10); assert.equal(await box.count(), 1, 'a small push springs back'); await pull(120, r.y + 20, 50); assert.equal(await box.count(), 0);
    await p.locator('.cadd', { hasText: 'Add' }).first().tap(); await box.waitFor(); for (let i = 0; i < 2; i++) await pull(195, 430, -260); assert.equal(await box.count(), 0);
    await nav(p, 'courses'); await p.locator('.crow', { hasText: 'Business Organizations' }).first().locator('.cadd').tap(); await p.locator('.toast .cask').waitFor(); for (let i = 0; i < 2; i++) await pull(195, 400, -260); assert.equal(await box.count(), 1, 'the question waits');
  },
  async 'letters set larger in the browser are larger here, and the menu of the schedule stays on the screen'(t) {
    const s = await t.open({ width: 390, height: 664, state: seeded() }), p = s.page; await p.addInitScript(() => document.addEventListener('DOMContentLoaded', () => { document.documentElement.style.fontSize = '20px'; }));
    await s.goto(''); await p.locator('html[data-big]').waitFor(); await p.locator('.next-more button').first().tap(); const r = await p.locator('.next-menu').boundingBox(); assert.ok(r.x >= 0 && r.x + r.width <= 390, `${r.x}, ${r.width} wide`); assert.equal(await p.evaluate(() => document.documentElement.scrollWidth), 390);
  },
};
export default tests;
