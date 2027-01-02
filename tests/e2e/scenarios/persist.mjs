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
  async 'on an iPhone the Schedule says that the browser may delete the plan, until there is a copy; Chrome and an app on the Home Screen say less'(t) {
    const iphone = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.5 Mobile/15E148 Safari/604.1', line = (s) => s.page.getByText(/may delete it if you do not come back/);
    const s = await t.open({ state: seeded(), userAgent: iphone, width: 390 }); await s.goto(''); await line(s).waitFor(); if (process.env.SHOT) await s.page.screenshot({ path: process.env.SHOT + 'schedule.png', fullPage: true });
    await line(s).getByRole('link').click(); await s.page.getByText(/also keep the link in an email/).waitFor(); if (process.env.SHOT) await s.page.screenshot({ path: process.env.SHOT + 'data.png', fullPage: true });
    await s.page.evaluate(async () => (await import('./js/lib/copied.js')).markCopy('link')); await s.goto(''); await s.page.reload(); await t.ready(s.page); await s.page.waitForTimeout(500); assert.equal(await line(s).count(), 0);
    const c = await t.open({ state: seeded() }); await c.goto(''); await c.page.waitForTimeout(500); assert.equal(await line(c).count(), 0);
    const app = await t.open({ userAgent: iphone, width: 390 }); await app.context.addInitScript(() => { navigator.standalone = true; }); await app.goto('data'); await app.page.getByText(/Nothing is saved in this app yet/).waitFor(); await t.nav(app.page, ''); await app.page.getByRole('link', { name: 'Bring it here' }).waitFor(); assert.equal(await c.page.getByRole('link', { name: 'Bring it here' }).count(), 0);
  },
  async 'a page older than what is saved says so, changes nothing, and offers a reload'(t) {
    const state = { ...seeded(), v: 2, later: { a: 1 } }, s = await t.open({ state }); await s.goto('next'); await add(s.page).click(); const note = s.page.getByRole('alert').filter({ hasText: 'out of date' }); await note.waitFor(); if (process.env.SHOT) await s.page.screenshot({ path: process.env.SHOT + 'old.png' }); await s.page.waitForTimeout(200); assert.doesNotMatch(await s.page.evaluate(() => [...document.querySelectorAll('.toast,[role=status],[aria-live]')].map((e) => e.textContent).join()), /Added|removed/, 'nothing says that it was done');
    assert.deepEqual(await stateOf(s.page), JSON.parse(JSON.stringify(state))); await note.getByRole('button', { name: 'Reload' }).click(); await t.ready(s.page); assert.deepEqual(await stateOf(s.page), JSON.parse(JSON.stringify(state)));
  },
  async 'what cannot be read is said, and can be downloaded as it is'(t) {
    const s = await t.open(); await s.goto(''); await s.page.evaluate((k) => localStorage.setItem(k, '{"v":1,"notes":{"evid'), KEY); await s.page.reload(); await t.ready(s.page); const note = s.page.getByRole('alert').filter({ hasText: 'could not be read' }); await note.waitFor();
    const [file] = await Promise.all([s.page.waitForEvent('download'), note.getByRole('button', { name: 'Download' }).click()]); assert.equal(file.suggestedFilename(), 'yls-planner-saved.txt'); assert.deepEqual(s.problems, []);
  },
  async 'closing the window of a class never undoes the note that another tab wrote'(t) {
    const g = sample().group, s = await t.open({ state: seeded() }); await s.goto('next'); const p = s.page; await p.locator('.offer-title').first().click(); const box = p.locator('#offer-note'); await box.waitFor();
    const other = await s.context.newPage(); await other.goto(p.url()); await t.ready(other); await other.evaluate(async () => { const S = await import('./js/lib/store.js'), D = S.catalog(); for (const x of D.groups) S.get().notes[x.id] ?? 0; S.update('note', (s) => { for (const x of D.groups) s.notes[x.id] = 'from tab two'; }); });
    await p.waitForFunction(() => document.querySelector('#offer-note').value === 'from tab two'); await p.keyboard.press('Escape'); await p.waitForTimeout(700); assert.ok(Object.values((await stateOf(p)).notes).every((x) => x === 'from tab two'), g);
  },
  async 'storage emptied while the page is open: the plan can be brought back, with what was added since'(t) {
    const s = await t.open({ state: seeded() }); await s.goto('next'); const p = s.page, had = await stateOf(p), note = p.getByRole('alert').filter({ hasText: 'storage was emptied' }); await p.evaluate(() => localStorage.clear());
    await add(p).click(); await note.waitFor(); if (process.env.SHOT) await p.screenshot({ path: process.env.SHOT + 'gone.png' }); const term = Object.keys(had.sched)[0], one = (await stateOf(p)).sched[term].list[0].picks; assert.equal(one.length, 1, 'nothing comes back unasked');
    await note.getByRole('button', { name: 'Bring it back' }).click(); await note.waitFor({ state: 'detached' }); const now = await stateOf(p); assert.deepEqual([...now.sched[term].list[0].picks].sort(), [...new Set([...had.sched[term].list[0].picks, ...one])].sort()); assert.deepEqual([now.plan, now.notes, now.interest, now.profile], [had.plan, had.notes, had.interest, had.profile]); assert.deepEqual(s.problems, []);
  },
  async 'Delete everything deletes it, and a second tab neither keeps nor offers it'(t) {
    const s = await t.open({ state: seeded() }); await s.goto('plan'); const o = await s.context.newPage(); await o.goto(s.page.url().replace('#/plan', '#/data')); await t.ready(o); await o.evaluate(() => { localStorage.setItem('other-site.x', '1'); window.before = 1; });
    await o.getByRole('button', { name: 'Delete everything on this device' }).click(); await o.locator('.data-confirm').getByRole('button', { name: 'Delete everything on this device' }).click(); await o.waitForFunction(() => !window.before); await t.ready(o); await o.waitForTimeout(400);
    const left = await o.evaluate((k) => ({ s: localStorage.getItem(k), id: localStorage.getItem(k + '.id'), others: localStorage.getItem('other-site.x') }), KEY); assert.ok(left.id.startsWith('-'), left.id); assert.equal(left.others, '1'); if (left.s) assert.deepEqual([JSON.parse(left.s).sched, JSON.parse(left.s).plan, JSON.parse(left.s).notes], [{}, {}, {}]);
    await s.page.evaluate(() => document.dispatchEvent(new Event('visibilitychange'))); await s.page.waitForTimeout(300); assert.equal(await s.page.getByText('storage was emptied').count(), 0); assert.deepEqual(await s.page.evaluate(async () => (await import('./js/lib/store.js')).get().sched), {});
  },
  async 'Start over in one tab is not taken for an accident by another'(t) {
    const s = await t.open({ state: seeded() }); await s.goto('plan'); const other = await s.context.newPage(); await other.goto(s.page.url().replace('#/plan', '#/data')); await t.ready(other);
    await other.evaluate(async (k) => { const S = await import('./js/lib/store.js'); S.replaceAll(S.blank()); localStorage.removeItem(k); }, KEY); await s.page.waitForTimeout(600); await s.page.evaluate(() => document.dispatchEvent(new Event('visibilitychange'))); await s.page.waitForTimeout(200); assert.equal(await s.page.getByText('storage was emptied').count(), 0); assert.equal(await s.page.evaluate(async () => Object.keys((await import('./js/lib/store.js')).get().plan).length), 0);
  },
};
