// What the plan takes from the record: yearlong courses hold two terms, a paper depends on the professor, units follow the professor.
import { assert, stateOf } from '../helpers.mjs';
import { encodeShare } from '../../../site/js/lib/share.js';

const ELL = 'employment-and-labor-law', plan = { 202703: [{ g: 'antitrust', tag: 'saw', prof: 'Alvin Klevorick' }], 202801: [{ g: 'history-of-the-common-law', tag: 'sp' }, { g: ELL }], 202803: [{ g: 'business-organizations', prof: 'Roberta Romano' }] };
const me = { v: 1, profile: { start: '202603', grad: '202901', joint: false }, plan }, holds = async (p) => Object.entries((await stateOf(p)).plan).filter(([, l]) => l.some((e) => e.g === ELL)).map(([t]) => t).sort();
export default {
  async 'a yearlong course in the wrong term says so, and one press gives it both of its terms'(t) {
    for (const width of [1440, 390]) {
      const s = await t.open({ width, height: 900, state: me }), p = s.page, d = p.locator('dialog[open]').last(), card = p.locator('.plan-card', { hasText: 'Employment and Labor Law' }); await s.goto('plan');
      assert.match(await card.innerText(), /Yearlong since 2025, starts in fall/); await card.click(); await d.locator('[data-k="202703"]').click(); assert.deepEqual(await holds(p), ['202703', '202801']);
      assert.match(await d.locator('.hg-pick [aria-pressed=true]').innerText(), /Fall 2027\s+and Spring 2028/); assert.equal(await d.locator('[data-k="202801"].is-conflict').count(), 1); await d.getByRole('button', { name: 'Done' }).click();
      assert.match(await p.locator('.toast').innerText(), /Fall 2027 and Spring 2028/); assert.equal(await card.count(), 2); assert.match(await card.nth(1).innerText(), /Second term, from Fall 2027/); assert.doesNotMatch((await card.allInnerTexts()).join(), /Yearlong since 2025, starts in fall/);
      const units = p.getByLabel('Units for Employment and Labor Law'); await units.first().selectOption('1'); assert.equal(await units.nth(1).inputValue(), '3', 'four in all');
      await card.nth(1).click(); assert.match(await d.locator('.hg-pick [aria-pressed=true]').innerText(), /^Fall 2027/, 'one window for both terms'); await d.getByRole('button', { name: 'Remove', exact: true }).click(); assert.deepEqual(await holds(p), []);
      await p.locator('.toast').getByRole('button', { name: 'Undo' }).click(); assert.deepEqual(await holds(p), ['202703', '202801']); assert.deepEqual(s.problems, []); await s.close();
    }
  },
  async 'a paper counts only as far as the professor gives one, and units follow the professor, here and in a shared plan'(t) {
    const s = await t.open({ width: 1440, height: 900, state: me }), p = s.page; await s.goto('plan'); const row = (id) => p.locator(`[data-f="req|${id}"]`);
    assert.match(await row('saw').innerText(), /One graded paper/); assert.match(await row('sp').innerText(), /may count/); assert.match(await p.locator('.plan-card', { hasText: 'Antitrust' }).innerText(), /Exam only with Klevorick/);
    const bus = p.locator('.plan-card', { hasText: 'Business Organizations' }); assert.match(await bus.innerText(), /\b5\b/); const total = await p.locator('.reqs-units strong').innerText();
    await row('saw').click(); await p.locator('dialog[open]').getByText('Exam only with Klevorick').waitFor(); await p.keyboard.press('Escape');
    await s.goto('s/' + await encodeShare({ kind: 'plan', start: me.profile.start, grad: me.profile.grad, plan, profile: me.profile })); const text = await p.locator('main').innerText();
    assert.match(text, /Business Organizations\s+5\s+units/); assert.match(text, new RegExp(total)); assert.match(text, /Yearlong since 2025, starts in fall/); await s.close();
  },
};
