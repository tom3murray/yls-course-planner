import { assert, seeded, sample, next, data, stateOf, mainText } from '../helpers.mjs';
import { datesFor } from '../../../site/js/lib/bids.js';
import * as audit from '../audit.mjs';

const count = async (page) => (await page.locator('.next-count').innerText()).trim();
const rowOf = (page, o) => page.locator(`article[data-id="${o.id}"]`);
async function find(page, o) {
  await page.getByRole('searchbox', { name: 'Search classes' }).fill(o.title);
  await rowOf(page, o).waitFor();
  return rowOf(page, o);
}
const picks = async (page, i) => { const s = (await stateOf(page))?.sched?.[next]; return [...(s?.list?.[i ?? s.active]?.picks ?? [])].sort(); };

// Everything behind "More" on the schedule page.
async function more(page, name) {
  await page.getByRole('button', { name: 'More', exact: true }).click();
  await page.locator('main').getByRole('button', { name, exact: true }).click();
}
// Titles in the list, from top to bottom, for as many rows as are drawn.
const shownIds = (page) => page.locator('article[data-id]').evaluateAll((l) => l.map((e) => e.dataset.id));
const ratings = (page) => page.evaluate(() => [...document.querySelectorAll('interest-picker,[role=radiogroup],[role=radio],button')].filter((e) => e.localName !== 'button' || /^(must|want|maybe|not for me|rate.*|save .*)$/i.test((e.getAttribute('aria-label') ?? e.textContent).trim())).map((e) => e.outerHTML.slice(0, 80)));

export default {
  async 'the long-term plan asks one question and remembers the answer'(t) {
    const s = await t.open();
    await s.goto('plan');
    assert.match(await mainText(s.page), /Which class are you in\?/);
    await s.page.getByRole('button', { name: /Fall 2026/ }).first().click();
    await s.page.getByRole('region', { name: data.nextTerm.label }).waitFor();
    const { profile } = await stateOf(s.page);
    assert.equal(profile.start, '202603'); assert.ok(profile.grad, 'graduation term set');
    await s.page.reload(); await t.ready(s.page);
    assert.doesNotMatch(await mainText(s.page), /Which class are you in/); assert.ok(await s.page.getByRole('region', { name: data.nextTerm.label }).isVisible());
  },
  async 'search understands shorthand and filters narrow the list'(t) {
    const s = await t.open();
    await s.goto('next');
    const all = await count(s.page), box = s.page.getByRole('searchbox', { name: 'Search classes' });
    const t0 = Date.now();
    await box.fill('crim pro');
    await s.page.getByRole('article').filter({ hasText: /Criminal Procedure/i }).first().waitFor();
    assert.ok(Date.now() - t0 < 1500, 'search is quick');
    await box.fill('zzzzqqq');
    await s.page.getByText(/Nothing in .* matches/).waitFor();
    await box.fill('');
    assert.equal(await count(s.page), all);
  },
  async 'filters show how many are on, and Clear filters restores the list'(t) {
    const s = await t.open(), add = s.page.getByRole('region', { name: 'Add classes' });
    await s.goto('next');
    const all = await count(s.page), button = add.getByRole('button', { name: /^Filters/ }), clear = add.getByRole('button', { name: 'Clear filters' }), panel = add.getByRole('group', { name: 'Filters' });
    assert.equal(await button.innerText(), 'Filters'); assert.ok(!(await clear.isVisible()), 'nothing to clear yet'); assert.ok(!(await panel.isVisible()));
    // One way to filter: outside the panel there are no other filter controls.
    const outside = await add.evaluate((el) => [...el.querySelectorAll('button,select,input')].filter((e) => !e.closest('article') && e.checkVisibility()).map((e) => e.getAttribute('aria-label') ?? e.textContent));
    assert.deepEqual(outside, ['Search classes', 'Filters']);
    await button.click();
    await panel.getByRole('button', { name: 'Tuesday' }).click(); await panel.getByRole('button', { name: 'Exam', exact: true }).click(); await s.page.waitForTimeout(200);
    assert.match(await button.innerText(), /^Filters\s*2$/); assert.equal(await button.getAttribute('aria-label'), 'Filters, 2 on');
    const want = data.offerings.filter((o) => o.t === next && !o.req.includes('first') && o.m.length && o.m.every((m) => m[0] === 2) && /exam/i.test(o.ev ?? '')).map((o) => o.id);
    assert.ok(want.length, 'the data has such classes'); assert.equal(await count(s.page), `${want.length} of ${all}`);
    const rows = await shownIds(s.page); assert.ok(rows.length && rows.every((id) => want.includes(id)), 'only classes that pass: ' + rows);
    await s.page.waitForTimeout(500); await s.page.reload(); await t.ready(s.page);
    assert.equal(await count(s.page), `${want.length} of ${all}`, 'filters are still on after a reload'); assert.ok(await clear.isVisible(), 'and can be seen and cleared with the panel shut');
    await clear.click(); await s.page.waitForTimeout(200);
    assert.equal(await count(s.page), all); assert.equal(await button.innerText(), 'Filters'); assert.ok(!(await clear.isVisible()));
  },
  async 'the schedule page has no rating control'(t) {
    const s = await t.open({ state: seeded() }), { a } = sample();
    await s.goto('courses'); assert.ok((await ratings(s.page)).length, 'ratings are found where they belong');
    await s.goto('next');
    await s.page.getByRole('region', { name: 'Add classes' }).getByRole('button', { name: /^Filters/ }).click();
    assert.deepEqual(await ratings(s.page), []);
    await (await find(s.page, a)).getByRole('button', { name: a.title, exact: true }).click(); await s.page.getByRole('dialog').waitFor();
    assert.deepEqual(await ratings(s.page), [], 'nor in the details of a class');
  },
  async 'on a phone, Add classes opens the list, adds a class and goes back to the week'(t) {
    const s = await t.open({ width: 360, height: 740 }), { a } = sample();
    await s.goto();
    const list = s.page.getByRole('searchbox', { name: 'Search classes' }), open = s.page.getByRole('button', { name: 'Add classes' });
    assert.ok(!(await list.isVisible()), 'the week has the page to itself');
    await open.click(); const sheet = s.page.getByRole('dialog', { name: 'Add classes' }); await sheet.waitFor();
    const box = await sheet.boundingBox(); assert.ok(box.x === 0 && box.y === 0 && box.width === 360 && box.height === 740, 'the list has the whole screen: ' + JSON.stringify(box));
    await sheet.getByRole('button', { name: /^Filters/ }).click();
    for (const m of [...await audit.structure(s.page, 360), ...await audit.touchTargets(s.page)]) t.note('[list and filters] ' + m);
    await sheet.getByRole('button', { name: /^Filters/ }).click();
    const row = await find(s.page, a);
    await row.getByRole('button', { name: a.title, exact: true }).click();
    const details = s.page.getByRole('dialog', { name: a.title }); await details.waitFor();
    for (const m of [...await audit.structure(s.page, 360), ...await audit.touchTargets(s.page)]) t.note('[details] ' + m);
    await s.page.evaluate(() => history.back()); await details.waitFor({ state: 'hidden' });
    assert.ok(await sheet.isVisible(), 'Back closes the details and keeps the list'); assert.equal(await list.inputValue(), a.title, 'and the search');
    await row.getByRole('button', { name: /^Add .* to schedule A/ }).click();
    await row.getByRole('button', { name: /^Remove .* from schedule A/ }).waitFor();
    await s.page.evaluate(() => history.back()); await sheet.waitFor({ state: 'hidden' });
    assert.equal(await s.page.evaluate(() => location.hash), '#/', 'Back returns to the week');
    assert.ok(await s.page.locator('.week-block').first().isVisible(), 'the class is on the week'); assert.deepEqual(await picks(s.page), [a.crn]);
    await open.click(); await sheet.waitFor(); assert.ok(await list.isVisible(), 'the list opens again');
    await sheet.getByRole('button', { name: 'Close' }).click(); await sheet.waitFor({ state: 'hidden' }); assert.ok(await open.isVisible());
  },
  async 'adding two overlapping courses shows the clash and survives reload'(t) {
    const { a, b } = sample();
    const s = await t.open();
    await s.goto('next');
    await (await find(s.page, a)).getByRole('button', { name: /^Add .* to schedule/ }).click();
    const rb = await find(s.page, b);
    await rb.getByText(/Clashes with/).waitFor().catch(async () => assert.fail('row does not warn about the clash before adding: ' + await rb.innerText()));
    await rb.getByRole('button', { name: /^Add .* to schedule/ }).click();
    await s.page.getByText(/meet at the same time/).first().waitFor();
    assert.deepEqual(await picks(s.page), [a.crn, b.crn].sort());
    await s.page.waitForTimeout(700);
    await s.page.reload(); await t.ready(s.page);
    assert.deepEqual(await picks(s.page), [a.crn, b.crn].sort());
    assert.match(await mainText(s.page), /meet at the same time/);
  },
  async 'schedules A, B and C are separate and removal can be undone'(t) {
    const { a, b } = sample();
    const s = await t.open();
    await s.goto('next');
    const tabs = s.page.getByRole('group', { name: 'My schedules' }).getByRole('button');
    assert.equal(await tabs.count(), 3);
    await (await find(s.page, a)).getByRole('button', { name: /^Add .* to schedule A/ }).click();
    await tabs.nth(1).click();
    await (await find(s.page, b)).getByRole('button', { name: /^Add .* to schedule B/ }).click();
    assert.deepEqual(await picks(s.page, 0), [a.crn]);
    assert.deepEqual(await picks(s.page, 1), [b.crn]);
    await rowOf(s.page, b).getByRole('button', { name: /^Remove .* from schedule B/ }).click();
    assert.deepEqual(await picks(s.page, 1), []);
    await s.page.getByRole('button', { name: 'Undo' }).last().click();
    assert.deepEqual(await picks(s.page, 1), [b.crn]);
    await tabs.nth(0).click();
    assert.match(await rowOf(s.page, b).innerText(), /Clashes with/);
    await tabs.nth(2).click();
    assert.deepEqual(await picks(s.page, 2), []);
  },
  async 'course dialog opens, saves a note and returns focus'(t) {
    const { a } = sample();
    const s = await t.open();
    await s.goto('next');
    const title = (await find(s.page, a)).getByRole('button', { name: a.title, exact: true });
    await title.click();
    const dlg = s.page.getByRole('dialog', { name: a.title });
    await dlg.waitFor();
    await dlg.getByRole('textbox', { name: 'My note' }).fill('note from the test');
    await s.page.keyboard.press('Escape');
    await dlg.waitFor({ state: 'hidden' });
    await s.page.waitForTimeout(200);
    assert.equal((await stateOf(s.page)).notes[a.g], 'note from the test');
    assert.equal(await s.page.evaluate(() => document.activeElement?.textContent), a.title, 'focus returns to the title');
  },
  async 'schedule builder adds must courses around the current schedule and keeps a copy of it'(t) {
    const { a } = sample(), clash = (x, y) => x.m.some(([d, p, q]) => y.m.some(([e, r, u]) => d === e && p < u && r < q));
    const open = data.offerings.filter((o) => o.t === next && o.m.length && o.en === 'open' && !o.u2 && !o.pair?.length && !o.req.includes('first') && !o.hid), one = (o) => open.filter((x) => x.g === o.g).length === 1;
    const must = open.find((o) => o.g !== a.g && one(o) && !clash(o, a)), blocked = open.find((o) => o.g !== a.g && one(o) && clash(o, a));
    const state = (m) => ({ ...seeded(), plan: {}, interest: { [m.g]: 'must' }, sched: { [next]: { active: 0, list: [{ name: 'A', picks: [a.crn] }, { name: 'B', picks: [] }, { name: 'C', picks: [] }] } } });
    const build = async (m) => { const s = await t.open({ state: state(m) }); await s.goto('next'); await more(s.page, 'Build a schedule for me'); const dlg = s.page.getByRole('dialog'); await dlg.waitFor(); return { s, dlg, use: dlg.getByRole('button', { name: 'Use this schedule' }).first() }; };
    const { s, dlg, use } = await build(must);
    await use.waitFor().catch(async () => assert.fail('no schedule is proposed: ' + (await dlg.innerText()).slice(0, 300)));
    await use.click(); await s.page.waitForTimeout(300);
    const { active, list } = (await stateOf(s.page)).sched[next];
    assert.deepEqual(list[0].picks, [a.crn], 'schedule A is untouched'); assert.equal(active, 1);
    assert.ok(list[1].picks.includes(a.crn) && list[1].picks.includes(must.crn), `built around ${a.crn} with ${must.crn}: ${list[1].picks}`);
    if (!blocked) return;
    const no = await build(blocked); // a must that clashes with the schedule: say so and offer a way out
    const fix = no.dlg.locator('.sg-blocks button').first(); await fix.waitFor(); await fix.click(); await no.use.waitFor();
  },
  async 'bid page ranks the schedule until bidding closes, then asks for results'(t) {
    const s = await t.open({ state: seeded() }), on = (d) => s.page.clock.setFixedTime(new Date(d + 'T12:00:00'));
    const { start, end } = datesFor(next).find((x) => x.id === 'bidding'), add = datesFor(next).find((x) => x.id === 'adddrop');
    await on(start);
    await s.goto('bid');
    assert.match(await s.page.locator('h1').innerText(), /Bidding/);
    assert.match(await s.page.locator('.bid-now').innerText(), new RegExp('Submit .* by .*' + Number(end.slice(8))));
    const ranks = () => s.page.locator('[aria-label^="Rank "]').evaluateAll((l) => l.map((e) => e.parentElement.innerText.split('\n').slice(0, 3).join(' ')));
    const before = await ranks();
    assert.ok(before.length, 'some courses are ranked: ' + (await mainText(s.page)).slice(0, 200));
    const down = s.page.locator('button.bid-down:not([disabled])').first();
    if (await down.count()) { await down.click(); await s.page.waitForTimeout(200); assert.notDeepEqual(await ranks(), before, 'moving a course changes the order'); await s.page.reload(); await t.ready(s.page); assert.notDeepEqual(await ranks(), before, 'order survives reload'); }
    await on(add.start); await s.page.reload(); await t.ready(s.page);
    assert.equal((await ranks()).length, 0, 'no ranking after bidding'); assert.match(await s.page.locator('.bid-now').innerText(), /^Add and drop classes by /);
    assert.doesNotMatch(await mainText(s.page), /You are in/); await s.page.getByRole('button', { name: 'In', exact: true }).first().click(); assert.match(await mainText(s.page), /You are in \d/);
  },
  async 'two of my schedules can be compared and opened'(t) {
    const l = data.offerings.filter((o) => o.t === next && o.m.length), pick = (g) => l.find((o) => o.g === g).crn;
    const s = await t.open({ state: { v: 1, profile: { start: '202603', grad: '202901' }, sched: { [next]: { active: 0, list: [{ name: 'A', picks: [pick('evidence')] }, { name: 'B', picks: [pick('administrative-law')] }, { name: 'C', picks: [] }] } } } });
    await s.goto('next'); await more(s.page, 'Compare schedules');
    const d = s.page.getByRole('dialog'); assert.match(await d.innerText(), /Evidence[\s\S]*Administrative Law/);
    await d.getByRole('button', { name: 'Open this one' }).click(); assert.equal((await stateOf(s.page)).sched[next].active, 1);
  },
  async 'a full schedule offers no options, an empty one starts from A, and a preview or a new page leaves nothing behind'(t) {
    const l = data.offerings.filter((o) => o.t === next && o.m.length && o.en === 'open' && !o.u2 && o.u >= 3), hit = (a, b) => a.m.some((x) => b.m.some((y) => x[0] === y[0] && x[1] < y[2] && y[1] < x[2])), full = [];
    for (const o of l) if (full.reduce((k, x) => k + x.u, 0) + o.u <= 16 && !full.some((x) => x.g === o.g || hit(x, o))) full.push(o);
    const s = await t.open({ state: { v: 1, profile: {}, sched: { [next]: { active: 0, list: [{ name: 'A', picks: full.map((o) => o.crn) }, { name: 'B', picks: [] }, { name: 'C', picks: [] }] } } } });
    await s.goto('next'); assert.match(await s.page.locator('.classes').innerText(), /\d+ (enrolled, \d+ seats )?in (Fall|Spring) 20\d\d/, 'enrollment shows on the first load');
    await more(s.page, 'Build a schedule for me'); const d = s.page.getByRole('dialog');
    assert.equal((await d.locator('.sg p').first().innerText()).trim(), 'Your schedule is already full. Remove a class or raise the most units.'); assert.deepEqual(await d.locator('.sg button').allInnerTexts(), ['Change what we use']);
    await s.page.keyboard.press('Escape'); await s.page.getByRole('button', { name: /^Schedule B/ }).click();
    const hours = () => s.page.locator('.week-hours').innerText(), was = await hours(), late = data.offerings.find((o) => o.t === next && !o.req.includes('first') && o.m.some((m) => m[2] > 1140));
    if (late) { await (await find(s.page, late)).hover(); await s.page.locator('.week-ghost').first().waitFor(); assert.equal(await hours(), was, 'the hours stay put'); await s.page.mouse.move(5, 5); }
    await s.page.getByRole('button', { name: 'Start from a copy of schedule A' }).click(); assert.deepEqual(await picks(s.page, 1), full.map((o) => o.crn).sort());
    await s.page.locator('.toast').waitFor(); await t.nav(s.page, 'about'); assert.equal(await s.page.locator('.toast').count(), 0);
  },
};
