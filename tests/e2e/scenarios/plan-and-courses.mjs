import { assert, seeded, sample, next, data, stateOf, mainText } from '../helpers.mjs';

// Next semester's courses live in its active schedule, the other terms' in the plan.
const byTerm = async (page) => { const s = await stateOf(page), x = s.sched[next]; return { ...s.plan, [next]: s.plan[next] ?? (x?.list[x.active].picks ?? []).map((crn) => ({ crn, g: data.offering.get(`${next}-${crn}`)?.g })) }; };
const titles = (list) => (list ?? []).map((e) => e.g);

export default {
  async 'three year plan: add, move, undo and remove a course'(t) {
    const s = await t.open();
    await s.goto('plan');
    await s.page.getByRole('button', { name: /Fall 2026/ }).first().click();
    await s.page.getByRole('button', { name: 'Add a course to Spring 2027' }).click();
    const dlg = s.page.getByRole('dialog');
    await dlg.getByRole('searchbox', { name: 'Search courses' }).fill('corporate taxation');
    await dlg.getByRole('listitem').filter({ hasText: 'Corporate Taxation' }).first().getByRole('button', { name: 'Add Corporate Taxation' }).click();
    await s.page.keyboard.press('Escape');
    const g = 'corporate-taxation';
    assert.ok(titles((await byTerm(s.page))['202701']).includes(g), 'added to spring 2027');
    assert.ok((await stateOf(s.page)).sched['202701'].list[0].picks.length, 'the board and the active schedule are one thing');
    const spring = s.page.getByRole('region', { name: 'Spring 2027' }), openCard = () => spring.getByRole('button', { name: /^Corporate Taxation/ }).click();
    await openCard();
    await s.page.getByRole('button', { name: 'Move to another term' }).click();
    await s.page.getByRole('dialog').getByRole('button', { name: /Fall 2027/ }).click();
    assert.match(await s.page.evaluate(() => document.activeElement.textContent), /Corporate Taxation/, 'focus follows the moved card');
    let p = await byTerm(s.page);
    assert.ok(titles(p['202703']).includes(g) && !titles(p['202701']).includes(g), 'moved to fall 2027');
    await s.page.getByRole('button', { name: 'Undo' }).last().click();
    p = await byTerm(s.page);
    assert.ok(titles(p['202701']).includes(g), 'undo moves it back');
    await openCard();
    await s.page.getByRole('dialog').getByRole('button', { name: 'Remove' }).click();
    assert.ok(!titles((await byTerm(s.page))['202701']).includes(g), 'removed');
    await s.page.reload(); await t.ready(s.page);
    assert.ok(!titles((await byTerm(s.page))['202701']).includes(g), 'removal survives reload');
  },
  async 'interest triage on Courses works from the keyboard'(t) {
    const s = await t.open();
    await s.goto('courses');
    await s.page.locator('article').first().waitFor();
    await s.page.keyboard.press('/');
    assert.equal(await s.page.evaluate(() => document.activeElement?.type), 'search', '/ focuses search');
    await s.page.keyboard.press('ArrowDown');
    const first = await s.page.evaluate(() => document.activeElement?.closest('[data-gid]')?.dataset.gid);
    assert.ok(first, 'arrow down focuses the first course');
    await s.page.keyboard.press('1');
    await s.page.waitForTimeout(250);
    assert.equal((await stateOf(s.page)).interest[first], 'must', 'key 1 marks must');
    const second = await s.page.evaluate(() => document.activeElement?.closest('[data-gid]')?.dataset.gid);
    assert.notEqual(second, first, 'focus moves on');
    await s.page.keyboard.press('2');
    await s.page.waitForTimeout(250);
    assert.equal((await stateOf(s.page)).interest[second], 'want');
    await s.page.keyboard.press('k');
    await s.page.keyboard.press('0');
    await s.page.waitForTimeout(250);
    const st = (await stateOf(s.page)).interest;
    assert.ok(Object.keys(st).length < 2, 'key 0 clears a mark: ' + JSON.stringify(st));
    await s.page.keyboard.press('Enter');
    await s.page.waitForFunction(() => location.hash.startsWith('#/course/'));
  },
  async 'course page shows history and adds to the plan'(t) {
    const { group } = sample();
    const s = await t.open({ state: { ...seeded(), plan: {} } });
    await s.goto('course/' + group);
    assert.equal(await s.page.locator('h1').innerText(), data.groups.find((g) => g.id === group).title);
    assert.match(await mainText(s.page), /Who teaches it/);
    await s.page.getByRole('button', { name: /^Add/ }).filter({ hasText: /Add/ }).and(s.page.locator('.btn.primary')).first().click();
    await s.page.waitForTimeout(200);
    assert.ok(Object.values((await stateOf(s.page)).plan).flat().some((e) => e.g === group), 'saved to the plan');
  },
  async 'professor page is reachable from the professor list'(t) {
    const { prof } = sample(), name = data.profs.find((p) => p.id === prof).name;
    const s = await t.open();
    await s.goto('profs');
    await s.page.getByRole('searchbox').first().fill(name);
    await s.page.getByRole('link', { name: new RegExp(name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')) }).first().click();
    await s.page.waitForFunction((n) => document.querySelector('h1')?.textContent === n, name);
    assert.match(await mainText(s.page), /Courses taught/);
  },
  async 'changes page renders'(t) {
    const s = await t.open({ state: seeded() });
    await s.goto('changes');
    assert.match(await s.page.locator('h1').innerText(), /changes|changed/i);
    const box = s.page.getByRole('checkbox').first();
    if (await box.count()) await box.click();
    assert.ok((await mainText(s.page)).length > 40);
  },
  async 'a hoped-for professor in a later term is saved'(t) {
    const s = await t.open({ state: { v: 1, profile: { start: '202603', grad: '202901' }, plan: { 202703: [{ g: 'evidence' }] } } });
    await s.goto('plan'); await s.page.locator('[data-f="202703|0"]').click();
    const box = s.page.getByLabel('Professor you hope for'); await box.selectOption({ index: 1 }); const name = await box.inputValue();
    await s.page.getByRole('button', { name: 'Done' }).click(); await s.page.reload(); await t.ready(s.page);
    assert.match(await s.page.locator('[data-f="202703|0"]').innerText(), new RegExp('Hoping for ' + name));
  },
};
