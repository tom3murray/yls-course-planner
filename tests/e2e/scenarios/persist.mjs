// What the browser does with the student's storage: asking it to keep it, and a full, blocked or emptied one.
import { assert, KEY, sample, seeded, stateOf } from '../helpers.mjs';
const count = () => { window.asked = 0; StorageManager.prototype.persist = async () => { window.asked++; return false; }; StorageManager.prototype.persisted = async () => false; };
const add = (page) => page.getByRole('button', { name: /^Add .* to my schedule/ }).first(), asked = (page) => page.evaluate(() => window.asked);
export default {
  async 'the browser is asked to keep the storage once, after the first class, and nothing shows'(t) {
    const s = await t.open(); await s.context.addInitScript(count); await s.goto('next'); await s.page.waitForTimeout(3500); assert.equal(await asked(s.page), 0, 'not on a first visit');
    for (let i = 0; i < 2; i++) { await add(s.page).click(); await s.page.waitForTimeout(200); } assert.equal(await asked(s.page), 1);
    await s.page.reload(); await t.ready(s.page); await s.page.waitForFunction(() => window.asked === 1, null, { timeout: 5000 }); await t.nav(s.page, 'plan'); await t.nav(s.page, ''); assert.equal(await asked(s.page), 1);
  },
  async 'another site on the same address fills the storage: the plan stays, a warning shows, and saving resumes'(t) {
    const s = await t.open({ state: seeded() }); await s.goto('next'); const had = await stateOf(s.page), note = s.page.getByRole('alert').filter({ hasText: 'not saving' });
    await s.page.evaluate(() => { let n = 1 << 20; for (let i = 0; n > 0; i++) try { localStorage.setItem('other-site.' + i, 'x'.repeat(n)); } catch { n >>= 1; } });
    await add(s.page).click(); await note.waitFor(); assert.deepEqual((await stateOf(s.page)).plan, had.plan, 'what was saved is untouched');
    await s.page.evaluate(() => { for (const k of Object.keys(localStorage)) if (k.startsWith('other-site.')) localStorage.removeItem(k); });
    await add(s.page).click(); await note.waitFor({ state: 'detached' }); const now = await stateOf(s.page), term = Object.keys(had.sched)[0], picks = (x) => x.sched[term].list[0].picks.length; assert.equal(picks(now), picks(had) + 2, 'both are saved now');
  },
  async 'storage that cannot be read opens every page and warns at the first change'(t) {
    const s = await t.open({ width: 390 }); await s.context.addInitScript(() => { const no = () => { throw new DOMException('no', 'SecurityError'); }; Storage.prototype.getItem = no; Storage.prototype.setItem = no; });
    for (const r of ['', 'next', 'plan', 'courses', 'course/' + sample().group, 'data']) { await s.goto(r); assert.doesNotMatch(await t.mainText(s.page), /went wrong|did not load/, r); }
    await s.goto('next'); await add(s.page).click(); await s.page.getByRole('alert').filter({ hasText: 'not saving' }).waitFor();
  },
  async 'storage emptied between two visits opens as a first visit, without an error'(t) {
    const s = await t.open({ state: seeded() }); await s.goto('plan'); await s.page.evaluate(() => localStorage.clear()); await s.page.reload(); await t.ready(s.page); assert.doesNotMatch(await t.mainText(s.page), /went wrong|did not load/);
    await t.nav(s.page, ''); assert.match(await t.mainText(s.page), /Start your/); assert.equal(await s.page.evaluate((k) => JSON.parse(localStorage.getItem(k) ?? '{}').plan?.['202703'], KEY), undefined);
  },
};
