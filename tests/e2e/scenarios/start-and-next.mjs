import { assert, seeded, sample, next, data, stateOf, mainText } from '../helpers.mjs';

const count = async (page) => (await page.locator('.next-count, main [role=status]').first().innerText()).trim();
const rowOf = (page, o) => page.locator(`article[data-id="${o.id}"]`);
async function find(page, o) {
  await page.getByRole('searchbox', { name: 'Search courses' }).fill(o.title);
  await rowOf(page, o).waitFor();
  return rowOf(page, o);
}
const picks = async (page, i) => { const s = (await stateOf(page))?.sched?.[next]; return [...(s?.list?.[i ?? s.active]?.picks ?? [])].sort(); };

export default {
  async 'first visit asks when you started and remembers the answer'(t) {
    const s = await t.open();
    await s.goto();
    await s.page.getByRole('button', { name: /1L in/ }).or(s.page.getByRole('button', { name: /Fall 2026/ })).first().click();
    await s.page.waitForFunction(() => /Your course plan/.test(document.querySelector('h1')?.textContent));
    assert.equal((await stateOf(s.page)).profile.start, '202603');
    assert.ok((await stateOf(s.page)).profile.grad, 'graduation term set');
    await s.page.reload(); await t.ready(s.page);
    assert.match(await mainText(s.page), /Your course plan/);
  },
  async 'search understands shorthand and filters narrow the list'(t) {
    const s = await t.open();
    await s.goto('next');
    const all = await count(s.page), box = s.page.getByRole('searchbox', { name: 'Search courses' });
    const t0 = Date.now();
    await box.fill('crim pro');
    await s.page.getByRole('article').filter({ hasText: /Criminal Procedure/i }).first().waitFor();
    assert.ok(Date.now() - t0 < 1500, 'search is quick');
    await box.fill('zzzzqqq');
    await s.page.getByText(/Nothing in .* matches/).waitFor();
    await box.fill('');
    await s.page.getByRole('button', { name: '15 seats or fewer' }).first().click();
    await s.page.waitForTimeout(200);
    assert.notEqual(await count(s.page), all, 'quick filter changes the count');
    await s.page.getByRole('button', { name: 'Clear all' }).click();
    await s.page.waitForTimeout(200);
    assert.equal(await count(s.page), all, 'clear all restores the list');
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
    const tabs = s.page.getByRole('group', { name: 'Candidate schedules' }).getByRole('button');
    assert.equal(await tabs.count(), 3);
    await (await find(s.page, a)).getByRole('button', { name: /^Add .* to schedule A/ }).click();
    await tabs.nth(1).click();
    await (await find(s.page, b)).getByRole('button', { name: /^Add .* to schedule B/ }).click();
    assert.deepEqual(await picks(s.page, 0), [a.crn]);
    assert.deepEqual(await picks(s.page, 1), [b.crn]);
    await rowOf(s.page, b).getByRole('button', { name: /^Added: remove/ }).click();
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
  async 'schedule builder proposes schedules from must and want courses'(t) {
    const s = await t.open({ state: seeded() });
    await s.goto('next');
    await s.page.getByRole('button', { name: /build.*schedule|suggest.*schedule/i }).first().click();
    const dlg = s.page.getByRole('dialog');
    await dlg.waitFor();
    const go = dlg.getByRole('button', { name: /^(build|find|make|suggest|show)/i }).first();
    if (await go.count()) await go.click();
    await s.page.waitForTimeout(1500);
    const use = dlg.getByRole('button', { name: /use|apply|save|copy|put/i }).first();
    assert.ok(await use.count(), 'a proposed schedule can be used: ' + (await dlg.innerText()).slice(0, 200));
    await use.click();
    await s.page.waitForTimeout(300);
    assert.ok((await stateOf(s.page)).sched[next].list.some((l) => l.picks.length), 'picks saved');
  },
  async 'bid page ranks the schedule'(t) {
    const s = await t.open({ state: seeded() });
    await s.goto('bid');
    assert.match(await s.page.locator('h1').innerText(), /Bidding/);
    const rankTab = s.page.getByRole('button', { name: 'Ranked selections' });
    if (await rankTab.count()) await rankTab.click();
    const ranks = () => s.page.locator('[aria-label^="Rank "]').evaluateAll((l) => l.map((e) => e.parentElement.innerText.split('\n').slice(0, 3).join(' ')));
    const before = await ranks();
    assert.ok(before.length, 'some courses are ranked: ' + (await mainText(s.page)).slice(0, 200));
    const down = s.page.locator('button.bid-down:not([disabled])').first();
    if (await down.count()) { await down.click(); await s.page.waitForTimeout(200); assert.notDeepEqual(await ranks(), before, 'moving a course changes the order'); await s.page.reload(); await t.ready(s.page); assert.notDeepEqual(await ranks(), before, 'order survives reload'); }
  },
  async 'on a phone the active requirement filter is in view, and removing it restores the list'(t) {
    const s = await t.open({ width: 390, height: 844 });
    await s.goto('next/crim');
    const chip = s.page.getByRole('button', { name: /Remove filter: Meets/ }), b = await chip.boundingBox();
    assert.ok(b.x >= 0 && b.x + b.width <= 390, 'chip is on screen'); const few = await count(s.page);
    await chip.click(); await s.page.waitForTimeout(200); assert.notEqual(await count(s.page), few);
  },
  async 'two of my schedules can be compared and opened'(t) {
    const l = data.offerings.filter((o) => o.t === next && o.m.length), pick = (g) => l.find((o) => o.g === g).crn;
    const s = await t.open({ state: { v: 1, profile: { start: '202603', grad: '202901' }, sched: { [next]: { active: 0, list: [{ name: 'A', picks: [pick('evidence')] }, { name: 'B', picks: [pick('administrative-law')] }, { name: 'C', picks: [] }] } } } });
    await s.goto('next'); await s.page.getByRole('button', { name: 'Compare schedules' }).click();
    const d = s.page.getByRole('dialog'); assert.match(await d.innerText(), /Evidence[\s\S]*Administrative Law/);
    await d.getByRole('button', { name: 'Open', exact: true }).click(); assert.equal((await stateOf(s.page)).sched[next].active, 1);
  },
};
