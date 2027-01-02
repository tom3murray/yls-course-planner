// The same facts on every page, a clinic as one class, and the way back after a change.
import { assert, data, next, stateOf } from '../helpers.mjs';
import { lineOf, otherHalf, wholeOf } from '../../../site/js/lib/filters.js';
const LAW = 'history-of-the-common-law', clinic = data.byTerm.get(next).find((o) => otherHalf(o, data) && lineOf(o, data) === o && !/^Advanced/.test(o.title)), half = otherHalf(clinic, data), name = wholeOf(clinic, data).title;
const law = data.byTerm.get(next).find((o) => o.g === 'criminal-law-and-administration' && o.prof.includes('Dan Kahan'));
const student = (plan, picks = []) => ({ v: 1, profile: { start: '202603', grad: '202901', joint: false }, interest: {}, notes: {}, bids: {}, prefs: {}, plan, sched: { [next]: { active: 0, list: [{ name: 'A', picks }, { name: 'B', picks: [] }, { name: 'C', picks: [] }] } } });
const drag = async (p, title, to) => {
  const a = await p.locator('.plan-card', { hasText: title }).first().boundingBox(), b = await p.locator(`[data-term="${to}"]`).boundingBox();
  await p.mouse.move(a.x + 40, a.y + 12); await p.mouse.down(); await p.mouse.move(a.x + 40, a.y + 50, { steps: 4 }); await p.mouse.move(b.x + 80, b.y + 60, { steps: 8 }); await p.waitForTimeout(250); await p.mouse.up();
};
const termOf = async (p, g) => Object.entries((await stateOf(p)).plan).find(([, l]) => l.some((e) => e.g === g))?.[0];

export default {
  async 'after a move that does not fit, the message leads back to the term the course came from, and Control Z goes back one change at a time'(t) {
    const g = data.groups.find((x) => x.id === LAW) ?? data.groups.find((x) => /^History of the Common Law/.test(x.title)), s = await t.open({ state: student({ 202801: [{ g: g.id }], 202703: [{ g: 'evidence' }] }), width: 1440, height: 900 }), p = s.page; await s.goto('plan');
    await drag(p, g.title, '202703'); const toast = p.locator('.toast'); await toast.getByRole('button', { name: 'Back to Spring 2028' }).waitFor(); assert.equal(await toast.getByRole('button').count(), 1, 'one way back, not two'); assert.equal(await termOf(p, g.id), '202703');
    await toast.getByRole('button').click(); assert.equal(await termOf(p, g.id), '202801');
    await drag(p, 'Evidence', '202803'); await toast.getByText(/Moved Evidence/).waitFor(); await drag(p, 'Evidence', '202901'); await toast.getByText(/to Spring 2029/).waitFor(); assert.equal(await termOf(p, 'evidence'), '202901');
    await p.keyboard.press('Control+z'); assert.equal(await termOf(p, 'evidence'), '202803'); await p.keyboard.press('Control+z'); assert.equal(await termOf(p, 'evidence'), '202703'); await p.keyboard.press('Control+z'); assert.equal(await termOf(p, 'evidence'), '202703');
  },
  async 'a move says how often the course ran there, a card says who taught it last, and Undo stays on the page once the message is gone'(t) {
    const hist = data.groups.find((x) => x.id === 'american-legal-history');
    const s = await t.open({ state: student({ 202703: [{ g: 'evidence' }], 202801: [{ g: hist.id }] }), width: 1440, height: 900 }), p = s.page, undo = p.locator('.plan-undo'); await s.goto('plan'); assert.equal(await undo.isVisible(), false);
    assert.match(await p.locator('.plan-card').filter({ hasText: hist.title }).innerText(), /Witt and James in 2027, 33 enrolled in 2025/);
    await drag(p, 'Evidence', '202801'); const toast = p.locator('.toast'); await toast.getByText(/Ran 4 of the last 4 springs\. Carter in 2027, 121 enrolled in 2026\./).waitFor(); assert.equal(await undo.isVisible(), true, 'it stands still while the message comes and goes');
    await p.mouse.move(5, 5); await toast.waitFor({ state: 'detached', timeout: 15000 }); await p.getByRole('button', { name: 'Undo: Moved Evidence to Spring 2028' }).click(); assert.equal(await termOf(p, 'evidence'), '202703');
    await toast.getByText('Undone. Evidence is back in Fall 2027.').waitFor(); assert.equal(await undo.isVisible(), false); assert.equal(await p.evaluate(() => document.activeElement.tagName), 'H1');
  },
  async 'on a phone a tap anywhere on Move opens the window, also beside a choice of units'(t) {
    const s = await t.open({ state: student({ 202801: [{ g: 'american-legal-history' }] }), width: 390, height: 844 }), p = s.page; await s.goto('plan'); const word = p.locator('.has-units .plan-move'); await word.scrollIntoViewIfNeeded();
    assert.ok(await word.evaluate((e) => { const r = e.getBoundingClientRect(); return [0.05, 0.3, 0.5, 0.7, 0.95].every((k) => document.elementFromPoint(r.x + r.width / 2, r.y + r.height * k) === e); }), 'the units box covers no part of it');
    await word.tap(); await p.getByRole('dialog').getByRole('heading', { name: 'When do you want to take it?' }).waitFor();
  },
  async 'a clinic is one class on the schedule, in its details and on its page, and one press removes both halves'(t) {
    const s = await t.open({ state: student({}, [clinic.crn, half.crn]) }), p = s.page; await s.goto(''); const rows = p.getByRole('list', { name: 'My classes' }).getByRole('listitem');
    await rows.getByRole('button', { name, exact: true }).waitFor(); assert.equal(await rows.count(), 1); assert.match(await rows.innerText(), /Seminar and fieldwork/); if (wholeOf(clinic, data).req.includes('nodrop')) assert.match(await rows.innerText(), /cannot be dropped/); assert.match(await p.locator('.next-sum').innerText(), /^4 units/);
    await rows.getByRole('button', { name, exact: true }).click(); const d = p.getByRole('dialog', { name, exact: true }); await d.getByText(/^Seminar: /).waitFor(); assert.match(await d.innerText(), /4 units, seminar and fieldwork\s+Seminar: .*2 units\s+Fieldwork: no set time, 2 units/); await p.keyboard.press('Escape');
    await rows.getByRole('button', { name: `Remove ${name}` }).click(); assert.deepEqual((await stateOf(p)).sched[next].list[0].picks, []); await p.locator('.toast').getByRole('button', { name: 'Undo' }).click(); assert.equal((await stateOf(p)).sched[next].list[0].picks.length, 2);
    await t.nav(p, 'course/' + half.g); await p.getByRole('heading', { level: 1, name, exact: true }).waitFor(); await p.locator('.course-side').getByText(/Ask the clinic|apply|bidding/i).first().waitFor();
  },
  async 'a shared plan gives the same line for each course as My plan'(t) {
    const plan = { 202703: [{ g: 'evidence', prof: 'Dan Kahan' }, { g: 'antitrust' }], 202801: [{ g: 'administrative-law' }, { g: 'professional-responsibility' }, { g: 'criminal-law-and-administration', prof: 'Dan Kahan' }] }, s = await t.open({ state: student(plan, [law.crn]), width: 1440 }), p = s.page; await s.goto('plan');
    await p.locator('.plan-sub', { hasText: '34 enrolled' }).first().waitFor(); const numbers = (l) => l.map((x) => x.replace(/^.*?units? · /, '').replace(/ · .*/, '').match(/\d+/g)?.join()), cards = numbers(await p.locator('.plan-term:not(.taken) .plan-sub:not(.plan-print)').allInnerTexts()); assert.ok(cards.length === 6);
    const { encodeShare } = await import('../../../site/js/lib/share.js'); await t.nav(p, 's/' + await encodeShare({ kind: 'plan', start: '202603', grad: '202901', plan: { ...plan, [next]: [{ g: law.g, crn: law.crn }] } }));
    await p.locator('.shared-board li', { hasText: '34 enrolled' }).first().waitFor(); assert.deepEqual(numbers(await p.locator('.shared-board .panel:not(.is-past) .shared-says').allInnerTexts()).sort(), cards.sort());
  },
  async 'next semester on the course page, in the pane and in the window says how one gets in now'(t) {
    const s = await t.open({ state: student({}, [law.crn]), width: 1440, height: 900 }), p = s.page, said = /You can (still )?add (this class|classes)|Bidding (runs|is)|Add\/drop ended/; await s.goto('course/administrative-law'); await p.locator('.course-side').getByText(said).waitFor();
    await t.nav(p, 'courses'); await p.getByRole('searchbox').fill('Administrative Law'); await p.locator('.crow', { hasText: 'Jolls' }).first().click(); await p.locator('.course-pane .way').getByText(said).waitFor(); await p.keyboard.press('Escape'); await p.waitForFunction(() => !history.state?.dlg);
    await t.nav(p, 'plan'); await p.locator('.plan-card', { hasText: 'Criminal Law' }).click(); await p.locator('.hg-now .way').getByText(said).waitFor();
  },
};
