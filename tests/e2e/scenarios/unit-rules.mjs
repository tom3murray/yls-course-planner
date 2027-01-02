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
  async 'unit rules: the word credit/fail explains itself on the schedule, in a class and in My plan, in the same words'(t) {
    if (data.nextTerm.code !== '202701') return;
    for (const width of [1366, 390]) {
      const s = await t.open({ state: me({}), width, height: 844 }), p = s.page, tip = p.locator('.term-tip:popover-open'), says = /^You pass or fail, without a grade\..*ask the registrar.*51 units must be graded, 9 of them/;
      await s.goto(''); await p.locator('.next-needs .term', { hasText: 'credit/fail' }).click(); assert.match(await tip.innerText(), says); await p.keyboard.press('Escape');
      await s.goto('next'); await p.getByRole('searchbox').first().fill('First Amendment'); await p.locator('.offer-title', { hasText: /^First Amendment$/ }).first().click(); const word = p.locator('.offer-facts .term', { hasText: 'Credit/fail' }); await word.focus(); await p.keyboard.press('Enter'); assert.match(await tip.innerText(), says); await p.keyboard.press('Escape'); assert.equal(await p.locator('.offer-facts').count(), 1, 'only the sentence closes');
      await s.goto('plan'); await row(p, 'graded').click(); assert.match(await dlg(p).innerText(), /You pass or fail, without a grade\.[\s\S]*That leaves room for 15/); assert.deepEqual(s.problems, []); await s.close();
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
      await p.locator('.toast', { hasText: 'Fall 2028 is left empty, and you graduate in Fall 2029. Evidence is now in Want to take.' }).waitFor(); assert.match(await p.locator('.plan-room').innerText(), /Evidence/);
      await p.getByRole('button', { name: 'Change Fall 2028, a term away' }).click(); await dlg(p).getByRole('checkbox', { name: 'Fall 2028' }).click(); await dlg(p).getByRole('button', { name: 'Save' }).click(); assert.deepEqual((({ grad, away }) => ({ grad, away }))((await stateOf(p)).profile), { grad: '202901', away: [] }); assert.deepEqual(s.problems, []); await s.close();
    }
  },
  async 'unit rules: a term away with units at another law school keeps graduation, asks the dean, and holds its limits'(t) {
    if (data.nextTerm.code !== '202701') return;
    for (const width of [1366, 390]) {
      const s = await t.open({ state: me({ 202803: [{ g: 'evidence' }] }), width, height: 844 }), p = s.page; await s.goto('plan'); await p.locator('[data-f="202803|add"]').click(); await dlg(p).getByRole('searchbox').fill('study abroad'); await dlg(p).getByRole('button', { name: 'Choose a term away' }).click();
      const q = dlg(p).getByRole('group', { name: 'Fall 2028: with or without units?' }); await q.getByRole('radio', { name: 'With, at another law school' }).click(); const note = dlg(p).getByText(/You would still graduate in Spring 2029\. You must ask the dean/); await note.waitFor(); assert.equal(await q.getByRole('radio', { name: /^With,/ }).evaluate((x) => x === document.activeElement && x.checked), true, 'the focus stays'); assert.match(await note.innerText(), /does not say whether a law school abroad counts/);
      await dlg(p).getByRole('button', { name: 'Save' }).click(); await p.locator('.toast', { hasText: 'Fall 2028 is at another law school, if the dean agrees. Evidence is now in Want to take.' }).waitFor();
      const term = p.getByRole('region', { name: 'Fall 2028' }); assert.match(await term.innerText(), /Counts only if the dean agrees[\s\S]*To register for this term, finish one of your two papers by August 1, 2028\./); assert.equal(await term.getByText('Add a course').count(), 0); assert.equal((await stateOf(p)).profile.grad, '202901');
      await p.getByRole('button', { name: 'Change Fall 2028, a term at another law school' }).click(); assert.ok(await dlg(p).getByRole('radio', { name: /^With,/ }).isChecked()); await dlg(p).getByRole('checkbox', { name: 'Fall 2028' }).click(); await dlg(p).getByRole('button', { name: 'Save' }).click(); const x = await stateOf(p); assert.equal(x.plan[202803]?.length ?? 0, 0); assert.equal(x.profile.grad, '202901'); assert.deepEqual(s.problems, []); await s.close();
    }
  },
  async 'unit rules: a joint degree in a second version leaves the first as it is, takes credit there, and unticking brings the dates back'(t) {
    if (data.nextTerm.code !== '202701') return;
    for (const width of [1366, 390]) {
      const start = me({ 202703: [{ g: 'evidence' }] }); Object.assign(start.profile, { away: ['202801'], grad: '202903' });
      const s = await t.open({ state: start, width, height: 844 }), p = s.page, top = p.locator('.plan-top'), dates = () => p.getByRole('button', { name: /^Change my year/ }).click(), box = () => dlg(p).getByRole('checkbox', { name: 'Plan for a joint degree' }), save = () => dlg(p).getByRole('button', { name: 'Save' }).click();
      await s.goto('plan'); await p.getByRole('button', { name: 'More', exact: true }).click(); await p.getByText('Try another version').click(); await dates(); await box().check(); await dlg(p).getByRole('checkbox', { name: 'Fall 2027' }).check(); await box().uncheck(); await box().check(); assert.ok(await dlg(p).getByRole('checkbox', { name: 'Fall 2027' }).isChecked(), 'a second thought costs nothing'); await save();
      await p.locator('.toast', { hasText: 'Evidence is now in Want to take.' }).waitFor(); await p.locator('[data-f="202703|there"]').selectOption('12'); await p.getByRole('region', { name: 'Fall 2027' }).getByText('At your other school, 12 units').waitFor(); assert.equal(await p.locator('[data-f="202801|there"]').count(), 0, 'twelve is the most');
      await p.getByRole('button', { name: 'My plan', exact: true }).click(); await top.getByText(/to Fall 2029/).waitFor(); await p.getByRole('button', { name: 'Plan B', exact: true }).click(); await top.getByText(/to Spring 2030/).waitFor();
      await dates(); await box().uncheck(); await save(); await top.getByText(/to Fall 2029/).waitFor(); const x = await stateOf(p); assert.deepEqual([x.profile.joint, x.profile.away, x.plan[202703]?.length ?? 0], [false, ['202801'], 0], 'the leave from before stays'); assert.deepEqual(s.problems, []); await s.close();
    }
  },
  async 'unit rules: the limits open in sight, and work outside the Law School offers no paper'(t) {
    if (data.nextTerm.code !== '202701') return;
    for (const width of [1366, 390]) {
      const s = await t.open({ state: me({ 202803: [{ g: null, custom: 'Economics', kind: 'outside', u: 12, tag: 'saw' }] }), width, height: 844 }), p = s.page; await s.goto('plan'); const peek = p.locator('.reqs-peek'); if (width < 760 && (await peek.getAttribute('aria-expanded')) === 'false') await peek.click();
      await p.locator('[data-f="req|more"]').click(); await p.waitForTimeout(500); const seen = await p.locator('.reqs-rules li').last().evaluate((x) => { const r = x.getBoundingClientRect(), y = document.elementFromPoint(r.left + 20, r.top + r.height / 2); return r.bottom <= innerHeight && x.contains(y); }); assert.ok(seen, `${width}: the last limit is in sight`);
      const term = p.getByRole('region', { name: 'Fall 2028' }), text = await term.innerText(); assert.match(text, /12 units are more than one course/); assert.doesNotMatch(text, /Counts as/); await term.locator('.plan-card').click(); const use = await dlg(p).getByLabel('Counts for').innerText(); assert.doesNotMatch(use, /Supervised Analytic Writing|Substantial Paper/); assert.deepEqual(s.problems, []); await s.close();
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
      await row(p, 'exp').click(); await dlg(p).getByText(/enough even if one of these courses falls through/).waitFor(); assert.match(await dlg(p).locator('li', { hasText: 'Advocacy in International Arbitration' }).innerText(), /(Not in the last \d|Did not run in the last 4) springs/); await p.keyboard.press('Escape');
      await p.locator('[data-term="202801"] .plan-card', { hasText: 'Trial Practice' }).click(); await dlg(p).locator('summary', { hasText: 'Counts for experiential units' }).waitFor(); await p.keyboard.press('Escape');
      await p.locator('[data-f="202703|add"]').click(); await dlg(p).getByRole('searchbox').fill('trial practice'); await dlg(p).locator('.pick-body li', { hasText: 'Trial Practice' }).first().getByText('Counts for experiential units').waitFor(); assert.deepEqual(s.problems, []); await s.close();
    }
  },
};
