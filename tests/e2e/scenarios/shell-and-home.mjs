import { readFileSync } from 'node:fs';
// The page shell (Back, dialogs, messages, long lists) and the first run.
import { assert, seeded, sample, next, nextOfferings, data, stateOf, mainText } from '../helpers.mjs';
import { brief } from '../../../site/js/lib/format.js';

const at = (page) => page.evaluate(() => ({ hash: location.hash, open: document.querySelectorAll('dialog[open]').length, dlg: history.state?.dlg ?? 0, locked: document.documentElement.classList.contains('locked') }));
const back = async (page) => { await page.evaluate(() => history.back()); await page.waitForTimeout(250); };
const topRow = (page) => page.evaluate(() => { const r = [...document.querySelectorAll('.vlist-row')].find((x) => x.getBoundingClientRect().bottom > 0); return { key: r?.vkey, top: r?.getBoundingClientRect().top }; });

const NEXT = (() => { const c = JSON.parse(readFileSync(new URL('../../../site/data/core.json', import.meta.url))); return c.terms.find((t) => t.code === c.next).label; })(); // the switch names the semester
export default {
  async 'Back closes a dialog and stays on the page'(t) {
    const s = await t.open({ state: seeded() });
    await s.goto('courses'); await t.nav(s.page, '');
    const { a } = sample(), opener = s.page.getByRole('list', { name: 'My classes' }).getByRole('button', { name: a.title, exact: true });
    await opener.click(); await s.page.getByRole('dialog').waitFor();
    assert.deepEqual(await at(s.page), { hash: '#/', open: 1, dlg: 1, locked: false }, 'the page beside it stays in use');
    await back(s.page);
    assert.deepEqual(await at(s.page), { hash: '#/', open: 0, dlg: 0, locked: false });
    // Closed another way, the dialog leaves nothing behind: one Back goes to the page before.
    await opener.click(); await s.page.getByRole('dialog').waitFor();
    await s.page.keyboard.press('Escape'); await s.page.waitForTimeout(250);
    assert.equal((await at(s.page)).dlg, 0);
    await back(s.page);
    assert.equal((await at(s.page)).hash, '#/courses');
  },
  async 'nested dialogs close one at a time and links leave no extra step'(t) {
    const s = await t.open();
    await s.goto('courses'); await t.nav(s.page, 'about');
    await s.page.evaluate(async () => {
      const d = await import(new URL('js/lib/dom.js', location.origin + location.pathname));
      d.dialog('First', 'one'); d.dialog('Second', d.h('a', { href: '#/data' }, 'My data page')); d.toast('Saved.', { label: 'Undo', onClick() {} });
    });
    assert.equal(await s.page.locator('dialog[aria-label=Second] .toast').count(), 1, 'the message can be reached inside the open dialog');
    await back(s.page); assert.deepEqual(await at(s.page), { hash: '#/about', open: 1, dlg: 1, locked: true });
    await back(s.page); assert.deepEqual(await at(s.page), { hash: '#/about', open: 0, dlg: 0, locked: false });
    await s.page.evaluate(async () => { const d = await import(new URL('js/lib/dom.js', location.origin + location.pathname)); d.dialog('Third', d.h('a', { href: '#/data' }, 'My data page')); });
    await s.page.getByRole('link', { name: 'My data page' }).click(); await t.ready(s.page);
    assert.deepEqual(await at(s.page), { hash: '#/data', open: 0, dlg: 0, locked: false });
    await back(s.page); assert.equal((await at(s.page)).hash, '#/about');
  },
  async 'a message waits while it has the focus'(t) {
    const s = await t.open();
    await s.goto('about');
    await s.page.clock.install();
    await s.page.evaluate(async () => { const d = await import(new URL('js/lib/dom.js', location.origin + location.pathname)); d.toast('Removed.', { label: 'Undo', onClick() {} }); });
    const undo = s.page.getByRole('button', { name: 'Undo' });
    await s.page.clock.runFor(6000); assert.equal(await undo.count(), 1);
    await undo.focus(); await s.page.clock.runFor(30000); assert.equal(await undo.count(), 1, 'kept while focused');
    await s.page.locator('main a').first().focus(); await s.page.clock.runFor(11000); assert.equal(await undo.count(), 0);
  },
  async 'a message covers no title, tab or fixed button, and the focus goes back after Undo'(t) {
    const st = { v: 1, profile: { start: '202603', grad: '202905' } }, hit = (p, sel) => p.evaluate((q) => { const r = document.querySelector('.toast').getBoundingClientRect(); return [...document.querySelectorAll(q)].filter((e) => { const b = e.getBoundingClientRect(); return b.height && b.left < r.right && b.right > r.left && b.top < r.bottom - 1 && b.bottom > r.top + 1; }).map((e) => e.className || e.localName); }, sel), fixed = '.top-in, .tabs, .cbar, dialog[open] .dialog-head, dialog[open] .plan-pickfoot';
    for (const [width, height] of [[390, 844], [1440, 900], [1280, 720]]) {
      const s = await t.open({ width, height, state: st }), p = s.page, toast = p.locator('.toast'); await s.goto('courses');
      const add = p.getByRole('button', { name: /^Add to plan/ }).first(), name = (await add.getAttribute('aria-label')).replace('Add to plan: ', ''); await add.focus(); await p.keyboard.press('Enter'); await toast.waitFor();
      assert.deepEqual(width > 760 ? (await hit(p, '.top-in, .tabs a')) : await hit(p, fixed), [], `courses at ${width}`); await toast.getByRole('button', { name: 'Undo' }).focus(); await p.keyboard.press('Enter'); await p.waitForTimeout(100);
      assert.equal(await p.evaluate(() => document.activeElement.getAttribute('aria-label')), 'Add to plan: ' + name, 'back to the button that was pressed');
      await t.nav(p, 'plan'); await p.getByRole('button', { name: /^Add a course/ }).first().click(); const d = p.getByRole('dialog'); await d.getByRole('button', { name: /^Add (?!research)/ }).first().click(); await d.getByRole('button', { name: /^Remove / }).first().waitFor(); assert.equal(await toast.count(), 0, 'its row says so'); await s.close();
    }
  },
  async 'Back returns to the same row of a long list'(t) {
    for (const width of [1280, 390]) {
      const s = await t.open({ width });
      await s.goto('profs/all');
      for (let i = 0; i < 12; i++) { await s.page.evaluate(() => scrollBy(0, 700)); await s.page.waitForTimeout(40); }
      const before = await topRow(s.page);
      await s.page.evaluate(() => [...document.querySelectorAll('.vlist-row')].find((x) => x.getBoundingClientRect().top > 200 && x.querySelector('a')).querySelector('a').click());
      await s.page.waitForFunction(() => location.hash.startsWith('#/prof/')); await t.ready(s.page);
      await s.page.evaluate(() => history.back()); await t.ready(s.page); await s.page.waitForTimeout(500);
      const after = await topRow(s.page);
      assert.equal(after.key, before.key, `same row at ${width}`); assert.ok(Math.abs(after.top - before.top) < 4, `same place at ${width}: ${before.top} and ${after.top}`);
    }
  },
  async 'the front page is the week, with one invitation to add classes'(t) {
    const { a } = sample();
    for (const [width, height] of [[1280, 720], [390, 760]]) {
      const s = await t.open({ width, height }), at = `at ${width}`, add = s.page.locator('main').getByRole('link', { name: 'Add classes', exact: true });
      await s.goto();
      assert.equal(await s.page.locator('h1').innerText(), `${data.nextTerm.label} schedule`);
      assert.equal(await s.page.locator('dialog[open]').count(), 0, 'nothing in the way ' + at);
      assert.doesNotMatch(await mainText(s.page), /which class are you in|when did you start/i);
      const week = await s.page.locator('main .week').first().boundingBox();
      assert.ok(week.y < height / 2, `the week starts on the first screen ${at}: ${week.y}`); assert.ok(week.width >= width - 34, `the week fills the page ${at}: ${week.width}`);
      assert.equal(await add.count(), 1, 'one invitation ' + at); assert.equal(await s.page.locator('main input[type=search]').count(), 0, 'no class list here');
      await add.click(); await s.page.waitForFunction(() => location.hash === '#/next'); await t.ready(s.page);
      const full = await t.open({ width, height, state: { v: 1, sched: { [next]: { active: 0, list: [{ name: 'A', picks: [a.crn] }] } } } }); await full.goto();
      assert.equal(await full.page.locator('main').getByRole('link', { name: 'Add classes', exact: true }).count(), 1, 'still one way to add ' + at);
      assert.ok(await full.page.getByRole('list', { name: 'My classes' }).getByRole('button', { name: a.title, exact: true }).isVisible());
      assert.equal((await stateOf(full.page)).sched[next].list[0].picks[0], a.crn);
    }
  },
  async 'the header is two places, each with its own tabs and colours, and each remembers its last tab'(t) {
    const { group } = sample();
    for (const width of [1280, 390]) {
      const s = await t.open({ width, state: seeded() }), sw = s.page.getByRole('navigation', { name: 'Next semester or long term' });
      const seen = () => s.page.evaluate(() => ({ space: document.documentElement.dataset.space, on: [...document.querySelectorAll('.switch [aria-current]')].map((a) => a.textContent), tab: [...document.querySelectorAll('.tabs [aria-current=page]')].map((a) => a.textContent.trim()).join(), tabs: [...document.querySelectorAll('.tabs a')].filter((a) => a.checkVisibility()).map((a) => a.textContent.trim()), band: getComputedStyle(document.querySelector('.top')).backgroundColor }));
      const to = async (link, hash) => { await link.click(); await s.page.waitForFunction((x) => location.hash === x, hash); await t.ready(s.page); return seen(); };
      const tab = (name) => s.page.locator('.tabs').getByRole('link', { name, exact: true });
      await s.goto(); const home = await seen();
      assert.deepEqual([home.space, home.on, home.tab, home.tabs], ['next', [NEXT], 'Schedule', ['Schedule', 'Courses', 'Catalog changes']]);
      const far = await to(sw.getByRole('link', { name: 'Long term' }), '#/courses');
      assert.deepEqual([far.space, far.on, far.tab, far.tabs], ['long', ['Long term'], 'Courses', ['Courses', 'My plan']]); assert.notEqual(far.band, home.band, 'the colours change');
      assert.equal((await to(tab('My plan'), '#/plan')).tab, 'My plan'); assert.equal(await s.page.locator('h1').innerText(), 'My plan');
      await to(sw.getByRole('link', { name: NEXT }), '#/'); assert.equal((await to(tab('Catalog changes'), '#/changes')).space, 'next');
      assert.equal((await to(sw.getByRole('link', { name: 'Long term' }), '#/plan')).tab, 'My plan', 'back on the last tab');
      // A course page belongs to the place it was opened from, also after a reload and after Back.
      await t.nav(s.page, 'course/' + group); assert.equal((await seen()).space, 'long'); await s.page.reload(); await t.ready(s.page); assert.equal((await seen()).space, 'long');
      await to(sw.getByRole('link', { name: NEXT }), '#/changes'); await t.nav(s.page, 'course/' + group); assert.deepEqual([(await seen()).space, (await seen()).tab], ['next', '']);
      await back(s.page); await back(s.page); await t.ready(s.page); assert.equal((await seen()).space, 'long', 'Back to the course as it was');
      await s.page.getByRole('button', { name: 'Menu' }).click();
      const menu = s.page.getByRole('navigation', { name: 'Menu' });
      assert.deepEqual((await menu.getByRole('link').allInnerTexts()).map((x) => x.trim()), ['Professors', 'New device or backup', 'About this site']);
      await menu.getByRole('link', { name: 'About this site' }).click();
      await s.page.waitForFunction(() => location.hash === '#/about'); assert.ok(!(await menu.isVisible()), 'the menu closes');
      await t.nav(s.page, 'courses'); assert.deepEqual(await (async () => { const x = await to(s.page.getByRole('main').getByRole('link', { name: 'Professors', exact: true }), '#/profs'); return [x.space, x.tab]; })(), ['long', '']);
    }
  },
  async 'two classes that clash: one press keeps one, and it can be undone'(t) {
    const { a, b } = sample(), list = [{ name: 'A', picks: [a.crn, b.crn] }];
    for (const width of [1280, 390]) {
      const s = await t.open({ width, state: { v: 1, sched: { [next]: { active: 0, list } } } }), p = s.page, picks = async () => (await stateOf(p)).sched[next].list[0].picks; await s.goto();
      const open = p.getByRole('list', { name: 'Problems' }).getByRole('button', { name: 'Choose one' }); await open.focus(); await p.keyboard.press('Enter');
      const d = p.getByRole('dialog', { name: 'Which one do you keep?' }); await d.waitFor(); assert.equal(await d.getByRole('button', { name: /^Keep this one/ }).count(), 2);
      assert.equal(await d.getByRole('link', { name: 'See other classes that fit' }).getAttribute('href'), '#/next/fit');
      await d.getByRole('button', { name: /^Keep this one/ }).first().press('Enter'); await p.waitForTimeout(200); assert.equal((await picks()).length, 1); assert.doesNotMatch((await p.locator('.next-issues li').allInnerTexts()).join(), /meet at the same time|clash|Choose one/i, 'the class that stays may still need another one first');
      assert.notEqual(await p.evaluate(() => document.activeElement.localName), 'body', 'the focus stays on the page');
      await p.getByRole('button', { name: 'Undo' }).click(); assert.equal((await picks()).length, 2);
      await p.locator('.week-clash').first().click(); await p.locator('dialog[open] .offer-notes').getByRole('button', { name: 'Choose one' }).click(); await d.waitFor(); await s.close();
    }
  },
  async 'the line under the units says what is due this term, then what the degree needs, and leads to the classes'(t) {
    const { a } = sample(), sched = { [next]: { active: 0, list: [{ name: 'A', picks: [a.crn] }] } }, empty = await t.open(); await empty.goto(); const first = empty.page.locator('.next-needs'); assert.match(await first.innerText(), /^See what you must take:/);
    await first.getByRole('button', { name: '1L' }).click(); await empty.page.locator('.next-needs', { hasText: 'You still need 9 graded units (not credit/fail) this term, and Criminal Law now or later.' }).waitFor(); assert.equal((await stateOf(empty.page)).profile.start, '202603'); await empty.page.locator('.toast').getByRole('button', { name: 'Undo' }).click(); await first.getByRole('button', { name: '2L' }).click(); await first.getByRole('link', { name: 'add your classes so far' }).waitFor();
    const none = await t.open({ state: { v: 1, sched } }), ask = none.page.locator('.next-needs'); await none.goto(); await ask.waitFor(); assert.match(await ask.innerText(), /^A 1L still needs .*Criminal Law.*Your year:/s); await ask.getByRole('button', { name: /^Other/ }).click(); await none.page.getByRole('heading', { name: 'Your time at YLS' }).waitFor();
    const s = await t.open({ state: { v: 1, sched, profile: { start: '202603', grad: '202901', joint: false } } }), line = s.page.locator('.next-needs'); await s.goto(); await line.waitFor();
    assert.match(await line.innerText(), /^You still need .*Criminal Law,? now or later\.$/); assert.match(await s.page.locator('.next-sum').innerText(), /units?, 12 to 16 needed/);
    await line.getByRole('link', { name: 'Criminal Law' }).click(); await s.page.getByRole('button', { name: /^Remove filter: Criminal/ }).waitFor();
    const past = [{ g: null, custom: 'Classes', kind: 'class', u: 14 }], two = await t.open({ state: { v: 1, sched, profile: { start: '202503', grad: '202801', joint: false }, plan: { 202601: past, 202603: past } } }); await two.goto(); await two.page.locator('.next-needs', { hasText: /^Finish one of your two papers by August 1, 2027\. Your degree also needs .*hands-on \(experiential\) work/ }).waitFor();
    const crim = nextOfferings.find((o) => /^Criminal Law and/.test(o.title) && o.en === 'open'), drop = await t.open({ state: { v: 1, sched: { [next]: { active: 0, list: [{ name: 'A', picks: [crim.crn] }] } }, profile: { start: '202603', grad: '202901', joint: false } } }); await drop.goto(); await drop.page.locator('.next-needs', { hasText: 'graded unit' }).waitFor();
    await drop.page.getByRole('button', { name: /^Remove Criminal Law/ }).click(); await drop.page.locator('.toast', { hasText: 'No longer met: Criminal Law' }).waitFor();
  },
  async 'letters twice as large: every class of the week can be read'(t) {
    const { a, b } = sample(), rest = []; for (const o of nextOfferings) if (o.m.length && rest.length < 3 && ![a, b, ...rest].some((x) => x.g === o.g || x.m.some(([d, s, e]) => o.m.some(([d2, s2, e2]) => d === d2 && s < e2 && s2 < e)))) rest.push(o);
    for (const width of [390, 1280]) {
      const s = await t.open({ width, state: { v: 1, sched: { [next]: { active: 0, list: [{ name: 'A', picks: [a, b, ...rest].map((o) => o.crn) }] } } } }), p = s.page; await s.goto();
      await p.evaluate(() => { // as a browser does that enlarges only the text
        const walk = (rules) => { for (const r of rules) { for (const k of ['font-size', 'line-height']) { const v = r.style?.getPropertyValue(k); if (/px/.test(v)) r.style.setProperty(k, `calc(2 * (${v}))`, r.style.getPropertyPriority(k)); } if (r.cssRules) walk(r.cssRules); } }; for (const x of document.styleSheets) walk(x.cssRules); if (innerWidth < 761) document.documentElement.toggleAttribute('data-big', true);
      }); await p.locator('.week[data-big]').waitFor(); await p.waitForTimeout(200);
      const cut = await p.evaluate(() => [...document.querySelectorAll('.week-block')].flatMap((b) => { const box = b.getBoundingClientRect(), t = b.querySelector('.week-title'), r = t.getBoundingClientRect(), out = [...b.children].filter((e) => e.checkVisibility()).some((e) => { const q = e.getBoundingClientRect(); return q.bottom > box.bottom + 1 || q.right > box.right + 1 || q.left < box.left - 1; }); return out || r.height < 20 ? [b.textContent] : []; }));
      assert.deepEqual(cut, [], `at ${width} px`); await s.close();
    }
  },
  async 'the schedule names the clash and the class that is gone'(t) {
    const st = seeded(), { a, b, group } = sample(), title = data.group.get(group).title, s = await t.open({ state: st });
    await s.goto();
    const problems = (x) => x.page.getByRole('list', { name: 'Problems' });
    const text = await problems(s).innerText(); assert.ok([a, b].every((o) => text.includes(brief(o.title))) && /meet at the same time|clash, in class/.test(text), text); assert.ok(await problems(s).getByRole('listitem').count() <= 3, 'two problems, then the number of others');
    st.sched[next].list[0].picks.push('99999'); st.plan[next] = [{ g: group, crn: '99999' }];
    const s2 = await t.open({ state: st }); await s2.goto();
    const gone = problems(s2).getByRole('listitem').filter({ hasText: 'no longer in the YLS catalog' });
    assert.ok((await gone.innerText()).includes(title), await problems(s2).innerText());
    const kept = async () => (await stateOf(s2.page)).sched[next].list[0].picks.includes('99999');
    assert.equal(await kept(), true, 'the pick is kept until the student removes it');
    await gone.getByRole('button', { name: 'Remove it' }).click(); await s2.page.waitForTimeout(200);
    assert.equal(await kept(), false); assert.equal(await gone.count(), 0);
  },
  async 'typing on a phone hides the bottom bar, and short windows fix nothing in place'(t) {
    const s = await t.open({ width: 390 });
    await s.goto('profs');
    const bar = s.page.locator('nav.tabs[data-for=long]'); assert.ok(await bar.isVisible());
    await s.page.getByRole('searchbox').first().focus(); assert.ok(!(await bar.isVisible()), 'hidden while typing');
    await s.page.evaluate(() => document.activeElement.blur()); assert.ok(await bar.isVisible());
    const low = await t.open({ width: 640, height: 400, state: seeded() });
    for (const r of ['', 'next', 'plan', 'courses', 'profs']) {
      await low.goto(r);
      const fixed = await low.page.evaluate(() => [...document.querySelectorAll('body *')].filter((e) => { const p = getComputedStyle(e).position, b = e.getBoundingClientRect(); return p === 'fixed' && b.height > 20 && b.width > 200 && !e.matches('.toasts'); }).map((e) => e.className));
      assert.deepEqual(fixed, [], `nothing fixed on ${r || 'home'}`);
    }
  },
  async 'every page has the same left edge and width'(t) {
    const s = await t.open({ width: 1680, state: seeded() }), { group, prof } = sample(), seen = {};
    for (const r of ['', 'next', 'plan', 'courses', 'course/' + group, 'profs', 'prof/' + prof, 'changes', 'data', 'about']) {
      await s.goto(r); seen[r || 'home'] = await s.page.evaluate(() => { const b = document.querySelector('main .page').getBoundingClientRect(); return `${Math.round(b.left)} ${Math.round(b.width)}`; });
    }
    assert.equal(new Set(Object.values(seen)).size, 1, JSON.stringify(seen));
  },
  async 'the Schedule tab does not wait for the styles of other pages, and they never show without them'(t) {
    const s = await t.open({ state: t.seeded() }), p = s.page; let free; const held = new Promise((r) => { free = r; }); await p.route('**/views/plan.css', async (r) => { await held; await r.continue(); });
    await p.goto(t.base, { waitUntil: 'commit' }); await p.locator('.classes').waitFor(); await p.locator('.switch a[data-go=long]').click(); await p.locator('.tabs a[data-nav=plan]').click(); await p.waitForTimeout(500); assert.equal(await p.locator('.plan-board').count(), 0, 'not yet'); free();
    await p.locator('.plan-board').waitFor({ timeout: 3000 }); assert.equal(await p.locator('.plan-board').evaluate((e) => getComputedStyle(e).display), 'grid'); assert.equal(await p.locator('link[data-href]').count(), 0);
  },
};
