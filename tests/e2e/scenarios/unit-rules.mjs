// The rules that go by units in My plan: credit/fail, electives not chosen yet, a move past 12 to 16 units, and Move where a window says to move.
import { assert, data, stateOf } from '../helpers.mjs';
const first = ['constitutional-law-i', 'contracts-i', 'procedure-i', 'torts-and-regulation-i', 'introduction-to-legal-analysis-and-writing'].map((g) => ({ g })), me = (plan) => ({ v: 1, profile: { start: '202603', grad: '202901', joint: false }, plan: { 202603: first, ...plan } });
const own = (u, custom = 'A class') => ({ g: null, custom, kind: 'class', u }), dlg = (p) => p.locator('dialog[open]').last(), row = (p, id) => p.locator(`[data-f="req|${id}"]`);
export default {
  async 'unit rules: a 1L reads how much may be credit/fail without opening anything, and the limits are always the same'(t) {
    if (data.nextTerm.code !== '202701') return;
    for (const width of [1366, 390]) {
      const s = await t.open({ state: me({}), width, height: 844 }), p = s.page; await s.goto('plan'); assert.match(await row(p, 'graded').innerText(), /Credit\/fail units\s+15 left\. At least 51 units must be graded/);
      await p.locator('.reqs summary', { hasText: 'Unit limits' }).click(); assert.equal(await p.locator('.reqs-rules .reqs-row').count(), 6);
      await row(p, 'graded').click(); await dlg(p).getByText(/That leaves room for 15 credit\/fail/).waitFor(); await dlg(p).getByRole('link', { name: 'See credit/fail courses' }).click(); await p.waitForFunction(() => location.hash.startsWith('#/courses')); await p.getByRole('button', { name: /Credit\/fail/ }).first().waitFor(); assert.deepEqual(s.problems, []); await s.close();
    }
  },
  async 'unit rules: electives not chosen yet hold the units, and a class that is added takes their place'(t) {
    if (data.nextTerm.code !== '202701') return;
    for (const width of [1366, 390]) {
      const s = await t.open({ state: me({}), width, height: 844 }), p = s.page; await s.goto('plan'); await p.locator('[data-f="202703|add"]').click(); const box = dlg(p).locator('.pick-block'), units = async () => ((await stateOf(p)).plan['202703'] ?? []).find((e) => !e.g)?.u; await box.getByRole('button', { name: /^Add/ }).click();
      assert.equal(await units(), 14, 'what every term needs to reach 83'); await box.getByRole('combobox').selectOption('13'); assert.equal(await units(), 13);
      await dlg(p).getByRole('searchbox').fill('Evidence'); await dlg(p).getByRole('button', { name: 'Add Evidence', exact: true }).click(); assert.equal(await units(), 9); assert.match(await dlg(p).locator('.pick-total').innerText(), /^13 of 12 to 16/);
      await dlg(p).getByRole('button', { name: 'Remove Evidence', exact: true }).click(); assert.equal(await units(), 13); await dlg(p).getByRole('button', { name: 'Done' }).click(); assert.match(await p.locator('[data-term="202703"]').innerText(), /Electives, not chosen yet/); assert.deepEqual(s.problems, []); await s.close();
    }
  },
  async 'unit rules: a move that leaves a term outside 12 to 16 units says so in its message'(t) {
    if (data.nextTerm.code !== '202701') return;
    const s = await t.open({ state: me({ 202703: [own(10), { g: 'immigration-law' }], 202803: [own(14, 'Another')] }) }), p = s.page; await s.goto('plan'); await p.locator('[data-term="202703"] .plan-card', { hasText: 'Immigration' }).click();
    await dlg(p).getByRole('button', { name: /^Fall 2028/ }).click(); await dlg(p).getByRole('button', { name: 'Done' }).click(); await p.locator('.toast', { hasText: 'Now Fall 2027 has 10 units and Fall 2028 has 17 units, and the rule is 12 to 16.' }).waitFor();
    assert.match(await row(p, 'load').innerText(), /Fall 2028 has 17 units, and 16 is the most/); assert.match(await p.locator('[data-term="202803"] .plan-sum').innerText(), /17 units, over the maximum of 16/); await s.close();
  },
  async 'unit rules: a cross-cultural course after the first clinic is moved from the window that says so'(t) {
    if (data.nextTerm.code !== '202701') return;
    const s = await t.open({ state: me({ 202703: [{ g: null, custom: 'Externship', kind: 'field', u: 3 }], 202803: [{ g: 'immigration-law' }] }) }), p = s.page; await s.goto('plan'); await row(p, 'ccc').click();
    await dlg(p).getByRole('searchbox').fill('immigration law'); await p.waitForTimeout(400); const li = await dlg(p).locator('.pick-body li', { hasText: 'Immigration Law' }).first().innerText(); assert.match(li, /Too late\. Needed by Fall 2027/); assert.doesNotMatch(li, /second time counts/);
    await dlg(p).getByRole('button', { name: 'Move Immigration Law' }).click(); await dlg(p).getByRole('button', { name: /^Fall 2027/ }).click(); await dlg(p).getByRole('button', { name: 'Done' }).click(); await row(p, 'ccc').getByText(/Immigration Law, Fall 2027/).first().waitFor(); assert.deepEqual(s.problems, []); await s.close();
  },
  async 'unit rules: a term away is found from the top of My plan and from a search, and says when one graduates'(t) {
    if (data.nextTerm.code !== '202701') return;
    for (const width of [1366, 390]) {
      const s = await t.open({ state: me({ 202803: [{ g: 'evidence' }] }), width, height: 844 }), p = s.page; await s.goto('plan'); await p.getByRole('button', { name: 'Change my year or a term away' }).waitFor();
      await p.locator('[data-f="202803|add"]').click(); await dlg(p).getByRole('searchbox').fill('semester away'); await dlg(p).getByRole('button', { name: 'Choose a term away' }).click();
      await dlg(p).getByText(/you would graduate in Fall 2029/).waitFor(); assert.ok(await dlg(p).getByRole('checkbox', { name: 'Fall 2028' }).isChecked()); await dlg(p).getByRole('button', { name: 'Save' }).click();
      await p.locator('.toast', { hasText: 'Fall 2028 is left empty, and you graduate in Fall 2029. What you had there is in Want to take.' }).waitFor(); assert.match(await p.locator('.plan-room').innerText(), /Evidence/);
      await p.getByRole('button', { name: 'Change Fall 2028, a term away' }).click(); await dlg(p).getByRole('checkbox', { name: 'Fall 2028' }).click(); await dlg(p).getByRole('button', { name: 'Save' }).click(); assert.deepEqual((({ grad, away }) => ({ grad, away }))((await stateOf(p)).profile), { grad: '202901', away: [] }); assert.deepEqual(s.problems, []); await s.close();
    }
  },
  async 'unit rules: a class that uses up the credit/fail units says so at once, on every page'(t) {
    if (data.nextTerm.code !== '202701') return; const state = me({ 202803: [{ g: null, custom: 'Externship', kind: 'field', u: 15 }] }), too = { hasText: /credit\/fail units? too many\. At least 51 units must be graded/ };
    const s = await t.open({ state }), p = s.page; await s.goto('next/work=cf'); await p.getByRole('button', { name: /^Add .* to my schedule/ }).first().click(); await p.locator('.toast', too).waitFor(); await s.close();
    const s2 = await t.open({ state }), q = s2.page; await s2.goto('plan'); await q.locator('[data-f="202703|add"]').click(); await dlg(q).getByRole('searchbox').fill('Federal Courts'); await dlg(q).getByRole('button', { name: 'Add Federal Courts', exact: true }).click(); await dlg(q).locator('.pick-misfit', too).waitFor(); await s2.close();
  },
  async 'unit rules: what a course counts for and the dates of the papers stay once they are planned, and an extra course lessens the doubt'(t) {
    if (data.nextTerm.code !== '202701') return; const paper = (u, tag) => ({ g: null, custom: `Paper ${tag}`, kind: 'research', u, tag });
    for (const width of [1366, 390]) {
      const s = await t.open({ state: me({ 202703: [{ g: 'international-adjudication-and-advanced-topics-in-international-law' }], 202801: [{ g: 'trial-practice' }, paper(3, 'saw')], 202803: [paper(2, 'sp')], 202901: [{ g: 'advocacy-in-international-arbitration' }, { g: 'negotiating-professionally-how-to-make-elegant-trades' }] }), width, height: 844 }), p = s.page; await s.goto('plan');
      if (width < 500 && (await p.locator('.reqs-peek').getAttribute('aria-expanded')) === 'false') await p.locator('.reqs-peek').click(); await p.locator('.reqs-due', { hasText: 'Finish one of your two papers by August 1, 2028, the other by the end of Spring 2029.' }).waitFor(); await p.locator('[data-f="req|met"]').click(); await row(p, 'exp').getByText(/^Planned, with one to spare/).waitFor();
      await row(p, 'exp').click(); await dlg(p).getByText(/enough even if one of these courses falls through/).waitFor(); assert.match(await dlg(p).locator('li', { hasText: 'Advocacy in International Arbitration' }).innerText(), /Offered only once/); await p.keyboard.press('Escape');
      await p.locator('[data-term="202801"] .plan-card', { hasText: 'Trial Practice' }).click(); await dlg(p).locator('summary', { hasText: 'Counts for experiential units' }).waitFor(); await p.keyboard.press('Escape');
      await p.locator('[data-f="202703|add"]').click(); await dlg(p).getByRole('searchbox').fill('trial practice'); await dlg(p).locator('.pick-body li', { hasText: 'Trial Practice' }).first().getByText('Counts for experiential units').waitFor(); assert.deepEqual(s.problems, []); await s.close();
    }
  },
};
