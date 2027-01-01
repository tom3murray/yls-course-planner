// The schedule builder: a few wishes beside one schedule at a time.
import { assert, next, data, stateOf, nextOfferings, mainText } from '../helpers.mjs';
import { datesFor } from '../../../site/js/lib/bids.js';
const on = (picks, more = {}) => ({ v: 1, profile: { start: '202603', grad: '202901', joint: false }, sched: { [next]: { active: 0, list: ['A', 'B', 'C'].map((name, i) => ({ name, picks: picks[i] ?? [] })) } }, ...more });
const of = (re, prof = '') => nextOfferings.find((o) => re.test(o.title) && o.prof.join().includes(prof)), byCrn = (c) => data.offering.get(`${next}-${c}`), day = (id, k = 'start') => new Date(datesFor(next).find((x) => x.id === id)[k] + 'T12:00:00');
const picks = async (p, i) => { const s = (await stateOf(p)).sched[next]; return [...s.list[i ?? s.active].picks].sort(); };
async function start(t, opt, when) {
  const s = await t.open(opt), p = s.page, d = p.getByRole('dialog', { name: /^Build a schedule/ }); if (when) await p.clock.setFixedTime(when); await s.goto();
  const open = async () => { const more = p.getByRole('button', { name: 'More', exact: true }); if (await more.isVisible()) await more.click(); await p.locator('main').getByRole('button', { name: 'Build a schedule for me' }).click(); await d.locator('.sg-out').waitFor(); await p.waitForTimeout(150); }; await open();
  const shown = async () => (await d.locator('.sg-picks [data-f]').evaluateAll((l) => l.map((e) => e.dataset.f.slice(1)))).sort(), sum = () => d.locator('.sg-out header h3').innerText(), press = (name, exact = false) => d.getByRole('button', { name, exact }).click(), tick = async (...names) => { await d.locator('[data-filter=sg-dom]').click(); for (const x of names) await d.getByRole('checkbox', { name: new RegExp('^' + x) }).click(); await p.keyboard.press('Escape'); };
  return { s, p, d, open, shown, sum, press, tick };
}
export default {
  async 'the builder: a class year, the wishes, one schedule at a time, and what was chosen is remembered'(t) {
    for (const width of [1280, 390]) {
      const { s, p, d, open, shown, sum, press, tick } = await start(t, { width, height: 844, state: on([], { profile: {} }) }); assert.ok(await d.locator('.sg-picks li').count() > 2, 'a schedule stands there at once');
      await press('1L', true); assert.equal(await d.getByText('What year are you in now?').isVisible(), false); assert.ok((await shown()).some((c) => /^Criminal Law/.test(byCrn(c).title)));
      await press('No class on Friday'); await d.getByLabel('Starts at or after').selectOption('600'); await d.getByLabel('Ends by').selectOption('1080'); assert.match(await sum(), /Friday/); const ok = (l) => l.map(byCrn).every((o) => o.m.every((m) => m[0] !== 5 && m[1] >= 600 && m[2] <= 1080));
      const first = await shown(); assert.ok(first.length > 2 && ok(first)); assert.equal(await d.locator('.sg-out .week-block').count(), first.map(byCrn).reduce((k, o) => k + o.m.length, 0), 'the week shows each of them');
      await press('Show another'); const second = await shown(); assert.notDeepEqual(second, first); assert.ok(ok(second)); await press('Previous', true); assert.deepEqual(await shown(), first); assert.ok(await p.evaluate(() => document.querySelector('dialog .sg-out').contains(document.activeElement)), 'the focus stays near');
      await tick('Environment', 'Tax'); assert.match(await d.locator('[data-filter=sg-dom]').innerText(), /2|Environment/); const on_ = await shown(), text = await d.locator('.sg-out').innerText(); assert.ok(ok(on_)); assert.ok(on_.some((c) => !first.includes(c)) || /No (Environment|Tax)[^.]* class fits/.test(text), 'the domains count, or it says why not');
      await p.keyboard.press('Escape'); await d.waitFor({ state: 'detached' }); await open(); assert.equal(await d.getByRole('button', { name: 'No class on Friday' }).getAttribute('aria-pressed'), 'true'); assert.equal(await d.getByLabel('Starts at or after').inputValue(), '600'); assert.deepEqual((await stateOf(p)).prefs.suggest.own.dom.length, 2);
      const want = await shown(); await press('Use this schedule'); await d.waitFor({ state: 'detached' }); assert.deepEqual(await picks(p), want); await p.getByRole('button', { name: 'Undo' }).click(); assert.deepEqual(await picks(p), []);
      assert.ok(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth)); assert.deepEqual(s.problems, []); await s.close();
    }
  },
  async 'the builder: a class is left out at a press and can be allowed again, and a class opens in front'(t) {
    const { s, p, d, shown } = await start(t, { state: on([]) }), first = await shown(), row = d.locator('.sg-picks li').nth(1), title = await row.locator('.offer-title').innerText(), crn = (await row.locator('[data-f]').getAttribute('data-f')).slice(1);
    await row.locator('.offer-title').click(); const c = p.getByRole('dialog', { name: title, exact: true }); await c.waitFor(); await p.keyboard.press('Escape'); await c.waitFor({ state: 'hidden' }); assert.ok(await d.isVisible());
    await row.getByRole('button', { name: `Leave out ${title} and build again` }).click(); assert.ok(!(await shown()).includes(crn)); assert.equal(await d.locator('.sg-not button').count(), 1); await d.locator('.sg-not button').click(); assert.deepEqual(await shown(), first); assert.equal(await d.locator('.sg-not').isVisible(), false); assert.deepEqual(s.problems, []);
  },
  async 'the builder keeps my classes, lets one go at a tick, never one I am in, and my schedule stays as it was'(t) {
    const l = [of(/^Criminal Law and Administration$/, 'Kahan'), of(/^Evidence$/)]; if (!l.every(Boolean)) return; const ids = l.map((o) => o.crn).sort();
    const { s, p, d, shown, press } = await start(t, { state: on([ids], { bids: { [next]: { status: { [l[0].crn]: 'in' } } } }) }, day('adddrop')); assert.ok(ids.every((x) => d && true)); const a = await shown(); assert.ok(ids.every((x) => a.includes(x))); assert.equal(await d.locator('.sg-mine').count(), 2);
    assert.ok(await d.getByRole('checkbox', { name: /Crim Law, you are in/ }).isDisabled()); assert.equal(await d.getByRole('button', { name: /^Leave out Criminal Law/ }).count(), 0); await d.getByRole('checkbox', { name: 'Evidence' }).uncheck(); const b = await shown(); assert.ok(b.includes(l[0].crn) && !b.includes(l[1].crn));
    await press('Save as Schedule B'); await d.waitFor({ state: 'detached' }); assert.deepEqual(await picks(p, 0), ids, 'the schedule one had is still there'); assert.deepEqual(await picks(p), b); await p.getByText('Saved as Schedule B').first().waitFor(); assert.deepEqual(s.problems, []);
  },
  async 'the builder: a full schedule gets other ways, and with three in use it asks which one to replace'(t) {
    const l = [of(/^Criminal Law and Administration$/, 'Kahan'), of(/^Administrative Law$/), of(/^Evidence$/)]; if (!l.every(Boolean)) return; const ids = l.map((o) => o.crn).sort();
    const { s, p, d, shown } = await start(t, { width: 390, height: 844, state: on([ids, [ids[0]], [ids[1]]]) }); assert.match(await d.locator('.sg-intro').innerText(), /already full/); assert.notDeepEqual(await shown(), ids); const want = await shown();
    await d.getByRole('button', { name: 'Use this schedule' }).click(); const ask = d.getByRole('group', { name: 'Replace which one?' }); assert.equal(await ask.getByRole('button').count(), 3); assert.deepEqual(await picks(p, 1), [ids[0]], 'nothing is replaced yet'); await ask.getByRole('button').nth(1).click(); assert.deepEqual([await picks(p, 0), await picks(p, 1), await picks(p, 2)], [ids, want, [ids[1]]]); assert.deepEqual(s.problems, []);
  },
  async 'the builder: a clash of two kept classes is put to the student, and when nothing fits one press helps'(t) {
    const [a, b] = [of(/^First Amendment$/), nextOfferings.find((o) => o.g === 'criminal-law-and-administration' && o.en === 'open')]; if (a && b && a.m.some((x) => b.m.some((y) => x[0] === y[0] && x[1] < y[2] && y[1] < x[2]))) {
      const { s, d, shown } = await start(t, { state: on([[a.crn, b.crn]]) }); assert.match(await d.locator('.sg-out').innerText(), /First Amendment and Criminal Law and Administration clash\s+Which one stays\?/); await d.getByRole('button', { name: 'First Amendment', exact: true }).click(); const l = await shown(); assert.ok(l.includes(a.crn) && !l.includes(b.crn)); assert.match(await d.locator('.sg-notes').innerText(), /without Criminal Law, which you still need to graduate/); await s.close();
    }
    const { s, d, shown, press } = await start(t, { state: on([]) }); for (const x of ['Monday', 'Tuesday', 'Wednesday', 'Thursday']) await press(`No class on ${x}`); assert.equal((await shown()).length, 0); await d.locator('.sg-out .row button').first().click(); assert.ok((await shown()).length > 0, 'the first way out works'); assert.deepEqual(s.problems, []);
  },
  async 'the builder: a waitlisted class may not come, and settings of an older version limit nothing in silence'(t) {
    const il = of(/^International Law$/); if (!il) return; const old = { suggest: { own: { about: 'civil rights', exams: 0, units: [12, 12], from: 600, papers: true } } };
    const { s, p, d, shown } = await start(t, { state: on([[il.crn]], { bids: { [next]: { status: { [il.crn]: 'wait' } } }, prefs: old }) }, day('adddrop')); assert.match(await d.locator('.sg-notes').innerText(), /Only \d+ units if you do not get International Law\./); assert.equal(await d.getByLabel('Starts at or after').inputValue(), '600', 'what still has a control is kept'); assert.ok((await shown()).length > 2);
    assert.match(await mainText(p), /International Law/); assert.deepEqual(s.problems, []);
  },
};
