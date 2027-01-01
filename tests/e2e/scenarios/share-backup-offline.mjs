import { readFile } from 'node:fs/promises';
import { assert, seeded, next, nextOfferings, stateOf, mainText } from '../helpers.mjs';
import { encodeShare } from '../../../site/js/lib/share.js';

async function shareLink(s) {
  const input = s.page.getByRole('dialog').locator('input[readonly]').first();
  await input.waitFor();
  await s.page.waitForFunction(() => document.querySelector('dialog input[readonly]')?.value.includes('#/s/'));
  return input.inputValue();
}
const activePicks = (st) => [...st.sched[next].list[st.sched[next].active].picks].sort();

export default {
  async 'schedule share link opens in a fresh browser and copies'(t) {
    const a = await t.open({ state: seeded() });
    await a.goto(); await a.page.locator('.next-more > button').click(); await a.page.getByRole('button', { name: 'Share', exact: true }).click();
    const url = await shareLink(a);
    assert.ok(url.length < 2000, 'link is short enough to paste: ' + url.length);
    assert.ok(!url.includes('Ask around'), 'notes are not in the link');
    const b = await t.open();
    await b.page.goto(url); await t.ready(b.page);
    assert.match(await b.page.locator('h1').innerText(), /classmate.s Spring 2027 schedule/i);
    await b.page.getByRole('button', { name: 'Copy to my schedule' }).click();
    assert.deepEqual(activePicks(await stateOf(b.page)), activePicks(seeded()));
    assert.deepEqual((await stateOf(b.page)).notes, {});
  },
  async 'a shared schedule says what the site is to someone new, and never replaces your own classes without asking'(t) {
    const link = 's/' + await encodeShare({ kind: 'schedule', term: next, crns: nextOfferings.slice(0, 2).map((o) => o.crn), name: 'A' }), old = seeded(), lists = async (s) => (await stateOf(s.page)).sched[next].list.map((x) => x.picks);
    const n = await t.open({ width: 390, height: 844 }); await n.goto(link); assert.match(await n.page.locator('main').innerText(), /free, unofficial site/); assert.equal(await n.page.getByRole('button', { name: 'Compare' }).count(), 0, 'nothing to compare with yet');
    await n.page.getByRole('button', { name: 'Copy to my schedule' }).click(); await n.page.locator('main').getByRole('link', { name: 'Open my schedule' }).click(); await n.page.waitForFunction(() => location.hash === '#/');
    const s = await t.open({ state: old }), copy = s.page.getByRole('button', { name: 'Copy as a new schedule' }), mine = old.sched[next].list[0].picks, theirs = nextOfferings.slice(0, 2).map((o) => o.crn);
    await s.goto(link); assert.doesNotMatch(await s.page.locator('main').innerText(), /free, unofficial site/); assert.equal(await s.page.getByRole('button', { name: 'Compare' }).count(), 1);
    await copy.click(); assert.deepEqual(await lists(s), [mine, theirs, []], 'an empty schedule takes the copy'); await s.page.getByRole('button', { name: 'Undo' }).click(); assert.deepEqual(await lists(s), [mine, [], []]);
    const full = structuredClone(old); full.sched[next].list = full.sched[next].list.map((x, i) => ({ ...x, picks: [nextOfferings[5 + i].crn] })); const f = await t.open({ state: full }); await f.goto(link); const before = await lists(f);
    await f.page.getByRole('button', { name: 'Copy to my schedule' }).click(); await f.page.getByRole('dialog', { name: 'Which schedule should it replace?' }).waitFor(); assert.deepEqual(await lists(f), before, 'nothing changes before the choice');
  },
  async 'plan share link opens in a fresh browser and copies'(t) {
    const a = await t.open({ state: seeded() });
    await a.goto('plan'); await a.page.getByRole('button', { name: 'Share plan' }).click();
    const url = await shareLink(a);
    assert.ok(url.length < 2000, 'link is short enough to paste: ' + url.length);
    const b = await t.open();
    await b.page.goto(url); await t.ready(b.page);
    assert.match(await b.page.locator('h1').innerText(), /Shared law school plan/);
    await b.page.getByRole('button', { name: 'Copy into my plan' }).click();
    const plan = (await stateOf(b.page)).plan, want = (await stateOf(a.page)).plan;
    assert.ok(want[next]?.length >= seeded().plan[next].length, 'next semester is in the plan and in the link');
    for (const [term, list] of Object.entries(want)) assert.equal(plan[term]?.length, term < next ? undefined : list.length, `term ${term}: finished terms are not copied, the others completely`);
  },
  async 'the sender can put a name on the link, and a copied plan asks for the reader’s own year'(t) {
    const a = await t.open({ state: seeded() }); await a.goto('plan'); await a.page.getByRole('button', { name: 'Share plan' }).click(); const plain = await shareLink(a), before = await stateOf(a.page);
    await a.page.getByLabel(/^Your name/).fill('Maya <b>'); await a.page.waitForFunction((u) => document.querySelector('dialog input[readonly]').value !== u, plain); const url = await shareLink(a); assert.deepEqual(await stateOf(a.page), before, 'the name is kept only in the link');
    const b = await t.open({ width: 390, height: 844 }); await b.page.goto(url); await t.ready(b.page); assert.equal(await b.page.locator('h1').innerText(), 'Maya <b>’s law school plan');
    await b.page.getByRole('button', { name: 'Copy into my plan' }).click(); assert.equal((await stateOf(b.page)).profile.start, null, 'the year of the sender is not taken over');
    await b.page.getByRole('link', { name: 'Open my plan' }).click(); await b.page.getByRole('heading', { name: 'What year of law school are you in now?' }).waitFor();
    await a.page.getByRole('link', { name: 'Move everything to it' }).click(); await a.page.getByRole('button', { name: 'Move to another device' }).waitFor();
  },
  async 'backup file restores everything in another browser'(t) {
    const a = await t.open({ state: seeded() });
    await a.goto('data');
    const [dl] = await Promise.all([a.page.waitForEvent('download'), a.page.getByRole('button', { name: 'Download backup' }).click()]);
    const buffer = await readFile(await dl.path());
    assert.ok(!/eval/i.test(buffer.toString().replace(/"evals?[A-Za-z]*":(\{\}|null|false)/g, '')), 'backup holds no evaluations');
    const b = await t.open();
    await b.goto('data');
    const pick = (file) => b.page.getByLabel('Backup file').setInputFiles({ name: 'b.json', mimeType: 'application/json', buffer: file });
    await pick(Buffer.from('this is not a backup'));
    await b.page.waitForTimeout(300);
    assert.equal(await stateOf(b.page), null, 'a bad file changes nothing');
    await pick(buffer);
    await b.page.waitForTimeout(300);
    const confirm = b.page.locator('.data-confirm button').first();
    if (await confirm.count()) await confirm.click();
    await b.page.waitForTimeout(300);
    const got = await stateOf(b.page), want = seeded();
    for (const [term, x] of Object.entries(want.sched)) { const { g, c, ...rest } = got?.sched?.[term] ?? {}; assert.deepEqual(rest, x, `sched.${term} restored`); }
    for (const k of ['profile', 'interest', 'notes', 'plan']) for (const [kk, v] of Object.entries(want[k])) assert.deepEqual(got?.[k]?.[kk], v, `${k}.${kk} restored`);
  },
  async 'second visit works with the server gone'(t) {
    const own = await t.startServer();
    try {
      const s = await t.open({ base: own.base, state: seeded() });
      await s.page.goto(own.base + '?sw'); await t.ready(s.page);
      const sw = await s.page.evaluate(() => Promise.race([navigator.serviceWorker.ready.then(() => true), new Promise((r) => setTimeout(() => r(false), 4000))]));
      assert.ok(sw, 'no service worker is registered, so the site cannot open offline');
      await s.page.reload(); await t.ready(s.page);
      await s.page.goto(own.base + '?sw#/courses'); await s.page.getByText('Fall 2023 to').waitFor();
      await s.page.waitForTimeout(800);
      await own.stop();
      s.problems.length = 0;
      for (const route of ['', 'next', 'plan', 'courses']) {
        await s.page.goto(own.base + '?sw#/' + route); await s.page.reload(); await t.ready(s.page);
        assert.ok(!/did not load|went wrong/i.test(await mainText(s.page)), `#/${route} offline: ` + (await mainText(s.page)).slice(0, 120));
      }
    } finally { await own.stop(); }
  },
};
