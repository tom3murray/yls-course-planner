// What a student who does not see the screen, does not use a mouse, or changes how pages look relies on. The route-by-route
// checks of contrast, names, target size and focus rings are in audit-routes.mjs; this file adds dialogs, words and behavior.
import * as audit from '../audit.mjs';
import { assert, sample, seeded, nav, stateOf, next, nextOfferings, data, clashingPair } from '../helpers.mjs';
import { termLabel } from '../../../site/js/lib/format.js';
import { encodeShare, makeBackup } from '../../../site/js/lib/share.js';

const { group, prof } = sample(), used = seeded();
const [a, b] = clashingPair(), L = termLabel(next), later = '202703';
const routes = { home: '', next: 'next', courses: 'courses', plan: 'plan', changes: 'changes', course: `course/${group}`, 'course next term': `course/${a.g}`, prof: `prof/${prof}`, profs: 'profs', 'professors of a subject': 'profs/criminal-law', bid: 'bid', data: 'data', evals: 'evals', about: 'about' };
const links = async () => ({ 'shared schedule': 's/' + await encodeShare({ kind: 'schedule', term: next, crns: [a.crn, b.crn], name: 'A' }), 'shared plan': 's/' + await encodeShare({ kind: 'plan', start: used.profile.start, grad: used.profile.grad, plan: used.plan, profile: used.profile }) });
const focus = (page) => page.evaluate(() => { const e = document.activeElement; return `${e.localName}: ${(e.getAttribute('aria-label') ?? e.textContent).trim()}`; });
const press = async (page, ...keys) => { for (const k of keys) await page.keyboard.press(k); };
// Tab until the thing named has the focus, as a person without a mouse would.
async function tabTo(page, re, max = 60, key = 'Tab') { for (let i = 0; i < max; i++) { await page.keyboard.press(key); if (re.test(await focus(page))) return; } throw new Error(`Tab does not reach ${re}; the focus is on ${await focus(page)}`); }
// Everything the live areas say, in order.
const listen = (context) => context.addInitScript(() => {
  window.said = []; const live = (n) => (n.nodeType === 1 ? n : n.parentElement)?.closest('[role=status],[role=alert],[aria-live]');
  new MutationObserver((l) => { for (const m of l) { const e = live(m.target), t = e?.isConnected && e.textContent.trim(); if (t && window.said.at(-1) !== t) window.said.push(t); } }).observe(document, { subtree: true, childList: true, characterData: true });
});
const said = async (page, wait = 900) => { await page.waitForTimeout(wait); return page.evaluate(() => window.said.splice(0)); };

// The builder, from an empty second version: a full schedule has Backups in its place.
const builder = async (p) => { await p.locator('.next-more > button').click(); await p.getByRole('button', { name: 'Try another version', exact: true }).click(); await p.getByRole('button', { name: 'Start empty' }).click(); await p.getByRole('button', { name: 'Build a schedule for me' }).first().click(); };
// How to open each dialog: [route, steps].
const dialogs = {
  'class details': ['', (p) => p.locator('.week-block').first().click()],
  'share': ['', async (p) => { await p.locator('.next-more > button').click(); await p.getByRole('button', { name: 'Share', exact: true }).click(); }],
  'schedule builder': ['', async (p) => { await builder(p); }],
  'backups': ['', async (p) => { await p.getByRole('button', { name: 'Find backups in case one is full' }).click(); await p.locator('.bk summary').first().click(); await p.locator('.bk-keep').first().click(); }],
  'builder when nothing fits': ['', async (p) => { await builder(p); for (const name of ['Monday', 'Tuesday', 'Wednesday', 'Thursday']) await p.getByRole('button', { name, exact: true }).click(); }],
  'builder with every kind of message': ['', async (p) => { await builder(p); const d = p.locator('dialog[open]'); for (let i = 0; i < 4 && await d.locator('.sg-pick button').count(); i++) await d.locator('.sg-pick button').first().click(); await d.getByLabel(/^Interested in/).fill('immigration, zzqqx'); await d.getByText('Papers, exams, units, class size').click(); await p.waitForTimeout(600); }],
  'add to plan': ['courses', async (p) => { await p.locator('.plan-it').first().click(); if (!(await p.locator('dialog[open]').count())) await p.locator('.plan-it.is-on').first().click(); }],
  'plan card': ['plan', (p) => p.locator(`[data-f="${later}|0"]`).click()],
  'add a course': ['plan', (p) => p.locator(`[data-f="${later}|add"]`).click()],
  'requirement': ['plan', async (p) => { if (await p.locator('.reqs-peek').isVisible()) await p.locator('.reqs-peek').click(); await p.locator('[data-f="req|saw"]').click(); }],
  'what I took': ['plan', async (p) => { const b = p.locator('[data-f="202603|add"]'); if (!(await b.isVisible())) await p.locator('[data-f="202603|peek"]').click(); await b.click(); }],
  'my dates': ['plan', (p) => p.locator('[data-f="top|dates"]').click()],
};
const tests = {};
for (const [name, [route, open]] of Object.entries(dialogs)) tests[`dialog: ${name}`] = async (t) => {
  for (const width of [1280, 360]) {
    const s = await t.open({ state: seeded(), width, height: 800 }), p = s.page; await s.goto(route); await open(p); await p.locator('dialog[open]').waitFor(); await p.waitForTimeout(400);
    const at = (l) => l.forEach((m) => t.note(`${width}: ${m}`));
    for (const colorScheme of ['light', 'dark']) { await p.emulateMedia({ colorScheme, reducedMotion: 'reduce' }); await p.waitForTimeout(200); at(await audit.contrast(p)); }
    at(await audit.semantics(p)); at(await audit.names(p)); at(await audit.touchTargets(p, width === 360 ? 39.5 : 23.5));
    assert.ok(await p.evaluate(() => document.querySelector('dialog[open]').contains(document.activeElement)), 'the focus is inside');
    if (width === 1280) at(await audit.focusVisible(p, 15));
    await press(p, 'Escape'); await p.waitForTimeout(150); assert.equal(await p.locator('dialog[open]').count(), 0, 'Escape closes it'); assert.doesNotMatch(await focus(p), /^body/, 'the focus goes back to the page');
  }
};

// Every page, a few at a time so that they run side by side.
const wide = '*{line-height:1.5!important;letter-spacing:.12em!important;word-spacing:.16em!important}p{margin-bottom:2em!important}';
for (const name of [...Object.keys(routes), 'shared schedule', 'shared plan']) tests[`page: ${name}: heading order, names, 24px targets, 200% and 400% zoom, wide text spacing`] = async (t) => {
  const s = await t.open({ state: seeded() }), p = s.page; await s.goto(routes[name] ?? (await links())[name]);
  for (const m of [...await audit.semantics(p), ...await audit.touchTargets(p, 23.5)]) t.note(m);
  for (const [width, height, css] of [[640, 400], [320, 256], [390, 844, wide]]) {
    if (css) await p.addStyleTag({ content: css }); await p.setViewportSize({ width, height }); await p.waitForTimeout(200); for (const m of await audit.structure(p, width)) t.note(`${css ? 'wide spacing, ' : ''}${width}px: ${m}`);
  }
};

export default {
  ...tests,
  async 'what has the focus is never under a bar'(t) {
    for (const [width, height] of [[1280, 800], [390, 740]]) for (const route of ['', 'next', 'courses', 'plan']) {
      const s = await t.open({ state: seeded(), width, height }); await s.goto(route); for (const m of await audit.focusInSight(s.page)) t.note(`${route || 'home'} at ${width}: ${m}`); await s.close();
    }
  },
  async 'the week reads in words, day by day'(t) {
    const s = await t.open({ state: seeded() }); await s.goto('');
    const text = await s.page.locator('.week-grid .week-sr').first().textContent(); assert.match(text, /^The weekClasses on (Mon|Tues|Wednes|Thurs|Fri)day.* between \d+:\d\d [AP]M and \d+:\d\d [AP]M\./);
    const days = await s.page.locator('.week-col').evaluateAll((l) => l.map((c) => [c.querySelector('h3')?.textContent ?? '', [...c.querySelectorAll('.week-block')].map((x) => x.getAttribute('aria-label'))]));
    for (const [head, blocks] of days) { if (!blocks.length) { assert.equal(head, '', 'an empty day has no heading'); continue; } const day = head.split(',')[0]; assert.match(head, new RegExp(`, ${blocks.length} class`)); for (const x of blocks) assert.match(x, new RegExp(`, ${day} \\d+:\\d\\d.* to \\d`), 'each class says its own day and time'); }
    assert.ok(days.some(([, l]) => l.some((x) => /Clashes with/.test(x))), 'a clash is said');
  },
  async 'a new page takes the focus to its heading, and Back to the link that was left'(t) {
    const s = await t.open({ state: seeded() }), p = s.page; await s.goto('');
    for (const [link, h1, title] of [['Courses', `${L} classes`], ['What changed', `What changed in ${L}`], ['Schedule', `${L} schedule`], ['Long term', 'All YLS courses'], ['My plan', 'My plan']]) {
      await p.locator('.top').getByRole('link', { name: link, exact: true }).focus(); await press(p, 'Enter'); await p.waitForFunction((x) => document.activeElement.localName === 'h1' && document.activeElement.textContent === x, h1);
      assert.match(await p.title(), new RegExp('^' + (title ?? h1))); assert.equal(await p.locator('.tabs a[aria-current=page]:visible').count(), 1, 'one tab is current');
    }
    await nav(p, 'courses'); const link = p.locator('.crow h2 a').nth(12), name = await link.textContent(); await link.focus(); await press(p, 'Enter'); await p.getByRole('link', { name: 'Full record and description' }).focus(); await press(p, 'Enter'); await p.waitForFunction((x) => document.activeElement.textContent === x && document.activeElement.localName === 'h1', name);
    await tabTo(p, /^a: Back/, 60, 'Shift+Tab'); await press(p, 'Enter'); await p.waitForFunction((x) => document.activeElement.localName === 'a' && document.activeElement.textContent === x, name);
  },
  async 'live areas speak after an action and only then'(t) {
    const s = await t.open({}), p = s.page; await listen(s.context); await s.goto('next'); assert.deepEqual(await said(p, 1500), [], 'nothing on arrival');
    const search = p.getByRole('searchbox', { name: 'Search classes' }); await search.focus(); await p.keyboard.type('evidence', { delay: 40 });
    const l = await said(p, 1600); assert.ok(l.length >= 1 && l.length <= 2, 'one count per search, not one per letter: ' + l); assert.match(l.at(-1), /class/);
    await search.fill(''); await said(p); const o = nextOfferings.find((x) => x.m.length && !x.u2 && !x.pair?.length); await search.fill(o.title); await said(p, 1300);
    const add = p.getByRole('button', { name: `Add ${o.title}` }).first(); await add.focus(); await press(p, 'Enter'); const added = await said(p); assert.equal(added.length, 1, String(added)); assert.match(added[0], /^Added .* to my schedule, now \d+ units?\./);
    await press(p, 'Enter'); const gone = await said(p); assert.match(gone[0], /removed.*Control Z undoes it.*Undo$/); assert.equal((await stateOf(p)).sched[next].list[0].picks.length, 0);
    await nav(p, 'courses'); assert.deepEqual((await said(p, 1500)).filter((x) => x !== 'Long term pages.'), [], 'the list of all years arrives quietly');
  },
  async 'Control Z takes back the last change, also when its message is gone'(t) {
    const s = await t.open({ state: seeded() }), p = s.page; await s.goto(''); const picks = async () => (await stateOf(p)).sched[next].list[0].picks, was = await picks();
    const rm = p.getByRole('button', { name: /^Remove / }).first(); await rm.focus(); await press(p, 'Enter'); assert.equal((await picks()).length, was.length - 1); await p.locator('.toast').waitFor({ state: 'detached', timeout: 15000 });
    await press(p, 'Control+z'); assert.deepEqual([...await picks()].sort(), [...was].sort()); await press(p, 'Control+z'); assert.deepEqual([...await picks()].sort(), [...was].sort(), 'only once');
  },
  async 'without a mouse: find a class, add it, read it in the week, remove it, undo'(t) {
    const s = await t.open({}), p = s.page; await s.goto(''); const picks = async () => (await stateOf(p))?.sched?.[next]?.list[0].picks ?? [];
    await press(p, 'Tab'); assert.match(await focus(p), /Skip to content/); await press(p, 'Enter'); await tabTo(p, /Add classes/); await press(p, 'Enter'); await p.waitForFunction(() => /classes$/.test(document.activeElement.textContent) && document.activeElement.localName === 'h1');
    await tabTo(p, /^input: /); const o = nextOfferings.find((x) => x.m.length && !x.u2 && !x.pair?.length && data.byTerm.get(next).filter((y) => y.title === x.title).length === 1); await p.keyboard.type(o.title); await p.waitForTimeout(300);
    await tabTo(p, new RegExp('^button: Add ' + o.title.replace(/[^\w ]/g, '.'))); await press(p, 'Enter'); assert.deepEqual(await picks(), [o.crn]);
    await tabTo(p, /View schedule/, 200); await press(p, 'Enter'); await p.waitForFunction(() => /schedule$/.test(document.activeElement.textContent)); await tabTo(p, /^button: .*[AP]M/); await press(p, 'Enter'); await p.locator('dialog[open]').waitFor(); await press(p, 'Escape'); await p.waitForTimeout(150); assert.match(await focus(p), /^button: .*[AP]M/);
    await tabTo(p, /^button: Remove /); await press(p, 'Enter'); assert.deepEqual(await picks(), []); assert.match(await focus(p), /^h1/, 'the last class is gone, so the page heading has the focus'); await press(p, 'Control+z'); assert.deepEqual(await picks(), [o.crn]);
  },
  async 'without a mouse: plan a course, move it in place of dragging, remove it, undo'(t) {
    const s = await t.open({ state: { v: 1, profile: { start: '202603', grad: '202901' } } }), p = s.page; await s.goto('plan'); const plan = async () => (await stateOf(p)).plan;
    await tabTo(p, /Add a course to Fall 2027/); await press(p, 'Enter'); await p.waitForFunction(() => document.activeElement.type === 'search'); await p.keyboard.type('evidence'); await p.waitForTimeout(300); await press(p, 'Enter'); await p.waitForTimeout(200);
    const [e] = (await plan())['202703']; assert.ok(e, 'Enter adds the first match'); const title = data.group.get(e.g).title; await press(p, 'Escape'); await p.waitForTimeout(200); assert.match(await focus(p), /Add \d+ or more units to Fall 2027/, 'a term under 12 units says what to do');
    await tabTo(p, new RegExp('^div: ' + title), 5, 'Shift+Tab'); await press(p, 'Enter'); await p.locator('dialog[open]').waitFor(); await tabTo(p, /^button: Fall 2028/); await press(p, 'Enter'); await p.waitForTimeout(200); assert.match(await focus(p), /^button: Fall 2028/, 'the window stays, and so does the focus'); await press(p, 'Escape'); await p.waitForTimeout(300);
    assert.deepEqual([(await plan())['202703']?.length ?? 0, (await plan())['202803'].map((x) => x.g)], [0, [e.g]]); assert.match(await focus(p), new RegExp('^div: ' + title), 'the focus is on the moved card'); assert.match(await p.locator('.toast').textContent(), /: Fall 2028\./);
    await press(p, 'Space'); await p.locator('dialog[open]').waitFor(); await tabTo(p, /^button: Remove$/); await press(p, 'Enter'); await p.waitForTimeout(200); assert.equal((await plan())['202803']?.length ?? 0, 0); assert.doesNotMatch(await focus(p), /^body/); await press(p, 'Control+z'); assert.deepEqual((await plan())['202803'].map((x) => x.g), [e.g]);
  },
  async 'without a mouse: meet a requirement and filter all courses'(t) {
    const s = await t.open({ state: { v: 1, profile: { start: '202603', grad: '202901' } } }), p = s.page; await s.goto('plan');
    await tabTo(p, /^button: Criminal Law/); await press(p, 'Enter'); await p.locator('dialog[open]').waitFor(); await tabTo(p, /^button: Take it in a later term/); await press(p, 'Enter'); await p.getByText('Offered regularly', { exact: true }).waitFor(); await tabTo(p, /^button: Add /); const what = (await focus(p)).slice(12); await press(p, 'Enter'); await p.waitForTimeout(200);
    assert.match(await focus(p), /^button: Remove /); await tabTo(p, /^button: Spring 2028/); await press(p, 'Enter'); assert.ok((await stateOf(p)).plan['202801'].length === 1, 'a year, one press each'); assert.match(await focus(p), /^button: Spring 2028/); await tabTo(p, /^button: No term yet/, 9, 'Shift+Tab'); await press(p, 'Enter'); await press(p, 'Escape'); await p.waitForTimeout(200);
    assert.match(await focus(p), /^button: Criminal Law.*Want to take: /, `the requirement now says so, after ${what}`);
    await nav(p, 'courses'); await tabTo(p, /^button: Filters/); await press(p, 'Enter'); await press(p, 'Tab'); assert.match(await focus(p), /^button: Fall/); await tabTo(p, /^button: .*Any requirement/); await press(p, 'Enter'); await press(p, 'Tab'); await press(p, 'Space'); assert.ok(await p.locator('#f-req').isVisible()); await press(p, 'Escape'); await p.waitForTimeout(200); assert.equal(await p.getByRole('button', { name: /^Remove filter/ }).count(), 1);
    await tabTo(p, /^button: Remove filter/); await press(p, 'Enter'); await p.waitForTimeout(150); assert.match(await focus(p), /^button: Filters/);
  },
  async 'without a mouse: leave a class out of the bid list and put it back'(t) {
    const s = await t.open({ state: seeded() }), p = s.page; await p.clock.setFixedTime(new Date(data.nextTerm.code.slice(0, 4) - 1 + '-10-01T16:00:00Z')); await s.goto('bid');
    const out = p.getByRole('button', { name: /^Leave out of this list/ }), n = await out.count(); assert.ok(n > 1, 'the list is open for ranking'); await out.first().focus(); await press(p, 'Enter'); await p.waitForTimeout(150);
    assert.equal(await out.count(), n - 1); assert.match(await focus(p), /^button: Leave out/); await tabTo(p, /^button: Put back/); await press(p, 'Enter'); await p.waitForTimeout(150); assert.equal(await out.count(), n); assert.match(await focus(p), /^button: Leave out/);
    for (const m of await audit.semantics(p)) t.note(m);
  },
  async 'high contrast: the current place, tab and choice stand out without our colors'(t) {
    const s = await t.open({ state: seeded(), forcedColors: 'active' }), p = s.page; await s.goto('next'); await p.getByRole('button', { name: /^Filters/ }).click(); await p.getByRole('button', { name: /^Fri/ }).click();
    const bg = (sel) => p.locator(sel).first().evaluate((e) => getComputedStyle(e).backgroundColor);
    for (const [on, off] of [['.switch [aria-current]', '.switch a:not([aria-current])'], ['.tabs [aria-current=page]', '.tabs[data-for=next] a:not([aria-current])'], ['.copts [aria-pressed=true]', '.copts [aria-pressed=false]']]) assert.notEqual(await bg(on), await bg(off), on);
  },
  async 'reduced motion: nothing moves'(t) {
    const s = await t.open({ state: seeded() }), p = s.page; await s.goto(''); await p.evaluate(() => { window.moved = []; document.addEventListener('animationstart', (e) => window.moved.push(e.animationName)); document.addEventListener('transitionrun', (e) => window.moved.push(e.propertyName)); });
    await nav(p, 'courses'); await p.locator('.plan-it').first().click(); await p.waitForTimeout(200); await press(p, 'Escape'); await nav(p, 'next'); await p.locator('.cadd').nth(8).click(); await p.waitForTimeout(300); assert.deepEqual(await p.evaluate(() => window.moved), []);
  },
  async 'a control that does its work and goes away hands the focus on'(t) { // found by tests/e2e/monkey.mjs
    const st = { ...seeded(), plans: { active: 0, list: [{ name: 'My plan', plan: null }, { name: 'Old idea', plan: {} }] } }, s = await t.open({ state: st }), p = s.page, mine = st.sched[next].list[0].picks, wide = nextOfferings.find((o) => o.u2 && o.m.length && !mine.includes(o.crn)), row = p.locator(`.crow[data-id="${next}-${wide.crn}"]`);
    const kept = async (what, re = /^(?!body)/) => { await p.waitForTimeout(200); assert.match(await focus(p), re, what); }, shut = async () => { await press(p, 'Escape'); await p.waitForFunction(() => !history.state?.dlg); };
    let free; const texts = new Promise((r) => { free = r; }); await p.route(`**/desc-${next}.json`, async (r) => { await texts; await r.continue(); }); // slow descriptions
    await s.goto('about'); await nav(p, 'bid'); assert.match(await focus(p), /^h1/); free(); await p.getByText('Reading course descriptions').waitFor({ state: 'detached' }); await kept('the bid list drawn again', /^h1: Bidding/);
    await nav(p, 'next/q=' + wide.crn); await row.locator('.cadd').click(); const ask = p.getByRole('dialog'); await p.waitForTimeout(300); if (await ask.count()) { await p.keyboard.press('Escape'); await ask.waitFor({ state: 'detached' }); } await row.locator('.offer-title').click(); const d = p.getByRole('dialog'); await d.locator('.unit-pick').focus(); await d.locator('.unit-pick').selectOption({ index: 1 }); await kept('units in the details', /^select/); await shut();
    await nav(p, 'plan'); await p.getByRole('button', { name: /^Add a course to Fall/ }).first().click(); await d.getByRole('button', { name: 'Show more' }).click(); await kept('Show more', /^button: Add /); await shut();
    await p.getByRole('button', { name: 'More', exact: true }).click(); await p.getByRole('button', { name: 'Delete My plan' }).click(); await kept('Delete My plan', /^h1/);
    await nav(p, ''); await p.locator('.next-more > button').click(); await p.getByRole('button', { name: 'Try another version' }).click(); await d.getByRole('button', { name: 'Start empty' }).click(); await kept('Start empty'); await p.getByRole('button', { name: /^Schedule A, / }).click(); await kept('the empty schedule goes when another is opened');
    await nav(p, 'data'); await p.setInputFiles('input[aria-label="Backup file"]', { name: 'b.json', mimeType: 'application/json', buffer: Buffer.from(makeBackup(seeded())) }); await p.getByRole('button', { name: 'Load it, and keep a copy of mine' }).click(); await kept('a backup');
  },
  async 'the focus stays on its row while a long list scrolls and is drawn again'(t) {
    const s = await t.open({ state: seeded() }), p = s.page; await s.goto('courses'); const at = () => p.evaluate(() => document.activeElement.closest('.crow')?.dataset.gid);
    await p.evaluate(() => scrollBy(0, 5600)); await p.waitForTimeout(200); await p.evaluate(() => [...document.querySelectorAll('.crow .plan-it')].find((e) => e.getBoundingClientRect().top > 300).focus()); const row = await at(); assert.ok(row);
    for (let i = 0; i < 4; i++) { await p.evaluate(() => scrollBy(0, 700)); await p.waitForTimeout(120); assert.equal(await at(), row, 'after screen ' + (i + 1)); }
    await p.evaluate(async () => { const m = await import('/js/components/vlist.js'); m.invalidateRows(); document.querySelector('.vlist').vlist.save(); scrollBy(0, -900); }); await p.waitForTimeout(150); assert.equal(await at(), row, 'and back');
  },
};
