// The page shell (Back, dialogs, messages, long lists) and the first run.
import { assert, seeded, sample, next, data, stateOf, mainText } from '../helpers.mjs';

const at = (page) => page.evaluate(() => ({ hash: location.hash, open: document.querySelectorAll('dialog[open]').length, dlg: history.state?.dlg ?? 0, locked: document.documentElement.classList.contains('locked') }));
const back = async (page) => { await page.evaluate(() => history.back()); await page.waitForTimeout(250); };
const topRow = (page) => page.evaluate(() => { const r = [...document.querySelectorAll('.vlist-row')].find((x) => x.getBoundingClientRect().bottom > 0); return { key: r?.vkey, top: r?.getBoundingClientRect().top }; });

export default {
  async 'Back closes a dialog and stays on the page'(t) {
    const s = await t.open({ state: seeded() });
    await s.goto('courses'); await t.nav(s.page, 'next');
    const { a } = sample();
    await s.page.getByRole('searchbox', { name: 'Search classes' }).fill(a.title);
    const opener = s.page.locator(`article[data-id="${a.id}"]`).getByRole('button', { name: a.title, exact: true });
    await opener.click(); await s.page.getByRole('dialog').waitFor();
    assert.deepEqual(await at(s.page), { hash: '#/next', open: 1, dlg: 1, locked: true });
    await back(s.page);
    assert.deepEqual(await at(s.page), { hash: '#/next', open: 0, dlg: 0, locked: false });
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
  async 'Back returns to the same row of a long list'(t) {
    for (const width of [1280, 390]) {
      const s = await t.open({ width });
      await s.goto('profs');
      for (let i = 0; i < 12; i++) { await s.page.evaluate(() => scrollBy(0, 700)); await s.page.waitForTimeout(40); }
      const before = await topRow(s.page);
      await s.page.evaluate(() => [...document.querySelectorAll('.vlist-row')].find((x) => x.getBoundingClientRect().top > 200).querySelector('a').click());
      await s.page.waitForFunction(() => location.hash.startsWith('#/prof/')); await t.ready(s.page);
      await s.page.evaluate(() => history.back()); await t.ready(s.page); await s.page.waitForTimeout(500);
      const after = await topRow(s.page);
      assert.equal(after.key, before.key, `same row at ${width}`); assert.ok(Math.abs(after.top - before.top) < 4, `same place at ${width}: ${before.top} and ${after.top}`);
    }
  },
  async 'the front page works with no questions asked, on a laptop and a phone'(t) {
    const { a } = sample();
    for (const [width, height] of [[1280, 720], [390, 760]]) {
      const s = await t.open({ width, height }), at = `at ${width}`;
      await s.goto();
      assert.equal(await s.page.locator('h1').innerText(), `${data.nextTerm.label} schedule`);
      assert.equal(await s.page.locator('dialog[open]').count(), 0, 'nothing in the way ' + at);
      assert.doesNotMatch(await mainText(s.page), /which class are you in|when did you start/i);
      const week = await s.page.locator('main .week').first().boundingBox();
      assert.ok(week.y < height / 2, `the week starts on the first screen ${at}: ${week.y}`);
      if (width < 1000) await s.page.getByRole('button', { name: 'Add classes' }).click();
      await s.page.getByRole('searchbox', { name: 'Search classes' }).fill(a.title);
      await s.page.locator(`article[data-id="${a.id}"]`).getByRole('button', { name: /^Add .* to schedule A/ }).click();
      await s.page.waitForTimeout(200);
      const st = await stateOf(s.page);
      assert.deepEqual(st.sched[next].list[0].picks, [a.crn]); assert.equal(st.profile.start, null, 'nothing had to be answered');
      await s.page.reload(); await t.ready(s.page);
      assert.ok(await s.page.getByRole('table', { name: 'My classes' }).getByRole('button', { name: a.title, exact: true }).isVisible(), 'still there after a reload ' + at);
    }
  },
  async 'the header switches between the two spaces'(t) {
    for (const [width, bar] of [[1280, 'Main'], [390, 'Main, phone']]) {
      const s = await t.open({ width, state: seeded() }), nav = s.page.getByRole('navigation', { name: bar, exact: true });
      const current = async () => (await nav.locator('[aria-current=page]').allInnerTexts()).map((x) => x.trim());
      await s.goto();
      assert.deepEqual((await nav.getByRole('link').allInnerTexts()).map((x) => x.trim()), ['Next semester', 'Long-term plan'], 'only the two spaces');
      assert.deepEqual(await current(), ['Next semester']);
      await nav.getByRole('link', { name: 'Long-term plan' }).click(); await s.page.waitForFunction(() => location.hash === '#/plan'); await t.ready(s.page);
      assert.equal(await s.page.locator('h1').innerText(), 'Long-term plan'); assert.deepEqual(await current(), ['Long-term plan']);
      await s.page.locator('main').getByRole('navigation', { name: 'Long-term plan' }).getByRole('link', { name: 'Course ideas' }).click();
      await s.page.waitForFunction(() => location.hash === '#/courses'); await t.ready(s.page);
      assert.deepEqual(await current(), ['Long-term plan'], 'Course ideas belongs to the plan');
      await nav.getByRole('link', { name: 'Next semester' }).click(); await s.page.waitForFunction(() => location.hash === '#/'); await t.ready(s.page);
      assert.match(await s.page.locator('h1').innerText(), /schedule$/);
      await s.page.getByRole('button', { name: 'Menu' }).click();
      const menu = s.page.getByRole('navigation', { name: 'Menu' });
      assert.equal(await menu.getByRole('link').count(), 5); await menu.getByRole('link', { name: 'Professors' }).click();
      await s.page.waitForFunction(() => location.hash === '#/profs'); assert.ok(!(await menu.isVisible()), 'the menu closes');
    }
  },
  async 'the schedule names the clash and the class that is gone'(t) {
    const st = seeded(), { a, b, group } = sample(), title = data.group.get(group).title, s = await t.open({ state: st });
    await s.goto();
    const problems = (x) => x.page.getByRole('list', { name: 'Problems' });
    const text = await problems(s).innerText(); assert.ok(text.includes(a.title) && text.includes(b.title) && /meet at the same time/.test(text), text);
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
    const bar = s.page.locator('nav.bar'); assert.ok(await bar.isVisible());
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
    for (const r of ['', 'next', 'plan', 'courses', 'course/' + group, 'profs', 'prof/' + prof, 'bid', 'changes', 'data', 'about']) {
      await s.goto(r); seen[r || 'home'] = await s.page.evaluate(() => { const b = document.querySelector('main .page').getBoundingClientRect(); return `${Math.round(b.left)} ${Math.round(b.width)}`; });
    }
    assert.equal(new Set(Object.values(seen)).size, 1, JSON.stringify(seen));
  },
};
