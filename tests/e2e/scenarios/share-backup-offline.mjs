import { readFile } from 'node:fs/promises';
import { assert, data, seeded, next, nextOfferings, stateOf, mainText } from '../helpers.mjs';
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
    assert.match(await b.page.locator('h1').innerText(), /Shared Spring 2027 schedule/);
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
  },
  async 'Share also moves everything to the student’s own device, which says what will happen and loses nothing'(t) {
    const a = await t.open({ state: seeded() }); await a.goto('plan'); await a.page.getByRole('button', { name: 'Share plan' }).click(); await shareLink(a);
    await a.page.getByRole('button', { name: 'My other device' }).click(); const box = a.page.getByLabel('Link to move your data'); await box.waitFor(); const url = await box.inputValue(); assert.match(url, /#\/data\/1/);
    assert.equal(await a.page.getByLabel(/^Your name/).isVisible(), false); await a.page.getByRole('button', { name: 'Someone else' }).click(); assert.match(await shareLink(a), /#\/s\//);
    const b = await t.open({ width: 390, height: 844 }), p = b.page; await p.goto(url); await t.ready(p); assert.equal(await p.locator('h1').innerText(), 'Bring your planner to this device'); assert.equal(new URL(p.url()).hash, '#/data', 'the private link leaves the address');
    assert.match(await mainText(p), /On this device now\s+Nothing yet/); assert.equal(await stateOf(p), null, 'nothing changes before the answer');
    await p.getByRole('button', { name: 'Load it on this device' }).click(); await p.getByRole('link', { name: 'Open my schedule' }).waitFor(); assert.deepEqual((await stateOf(p)).notes, seeded().notes); assert.equal(await p.getByRole('button', { name: 'Bring it back' }).count(), 0, 'there was nothing to keep');
    // A device with its own classes: they are named, kept, and come back after a reload.
    const own = { v: 1, profile: { start: null, grad: null }, sched: { [next]: { active: 0, list: [{ name: 'A', picks: [nextOfferings[3].crn] }, { name: 'B', picks: [] }, { name: 'C', picks: [] }] } } }, c = await t.open({ state: own }), q = c.page;
    await q.goto(url); await t.ready(q); assert.match(await mainText(q), /On this device now\s+1 class for Spring 2027\./); await q.getByRole('button', { name: 'Load it, and keep a copy of mine' }).click(); assert.deepEqual(activePicks(await stateOf(q)), activePicks(seeded()));
    await q.reload(); await t.ready(q); await q.getByRole('button', { name: 'Bring it back' }).click(); assert.deepEqual(activePicks(await stateOf(q)), [nextOfferings[3].crn]);
    await q.getByRole('button', { name: 'Bring it back' }).click(); assert.deepEqual(activePicks(await stateOf(q)), activePicks(seeded()), 'and the other way round'); assert.deepEqual([...a.problems, ...b.problems, ...c.problems], []);
  },
  async 'a friend compares a shared schedule with their own in one press: both weeks, the classes both have, and when both are free'(t) {
    const [x, y, z] = [...new Map(nextOfferings.filter((o) => o.m.length).map((o) => [o.g, o])).values()], link = 's/' + await encodeShare({ kind: 'schedule', term: next, crns: [x.crn, y.crn], by: 'Maya' });
    const state = { v: 1, profile: { start: null, grad: null }, sched: { [next]: { active: 0, list: [{ name: 'A', picks: [z.crn, x.crn] }, { name: 'B', picks: [] }, { name: 'C', picks: [] }] } } };
    for (const width of [1280, 390]) { const s = await t.open({ width, height: 844, state }); await s.goto(link); await s.page.getByRole('button', { name: 'Compare' }).click(); const d = s.page.getByRole('dialog', { name: 'Compare with my schedule' });
      assert.equal(await d.locator('.sg-week').count(), 2); assert.equal(await d.locator('.shared-same').innerText(), `You share ${x.title}.`); assert.equal(await d.getByText('Both', { exact: true }).count(), 2); assert.match(await d.innerText(), /Maya’s[^]*Mine[^]*When you are both free/);
      const dots = await d.locator('li:has(strong) .classes-dot').evaluateAll((l) => l.map((e) => e.className)); assert.equal(dots[0], dots[1], 'one color for the class both have'); assert.ok(await d.evaluate((e) => e.scrollWidth <= e.clientWidth + 1)); await s.close(); }
  },
  async 'My plan, a shared plan and a schedule print from a button, and paper has a heading for every year'(t) {
    const printed = (s) => s.page.evaluate(() => { window.prints = 0; window.print = () => { window.prints += document.querySelector('dialog[open]') ? 100 : 1; }; }), count = (s) => s.page.waitForFunction(() => window.prints).then((x) => x.jsonValue());
    const a = await t.open({ state: seeded() }); await a.goto('plan'); await printed(a); await a.page.getByRole('button', { name: 'Print', exact: true }).click(); assert.equal(await count(a), 1);
    await a.page.getByRole('button', { name: 'Share plan' }).click(); const url = await shareLink(a); await printed(a); await a.page.getByRole('button', { name: 'Print or save as PDF' }).click(); assert.equal(await count(a), 1, 'the page prints, not the window over it');
    await a.goto(); await a.page.locator('.next-more > button').click(); await a.page.getByRole('button', { name: 'Share', exact: true }).click(); await printed(a); await a.page.getByRole('button', { name: 'Print or save as PDF' }).click(); assert.equal(await count(a), 1);
    const b = await t.open(); await b.page.goto(url); await t.ready(b.page); await printed(b); await b.page.getByRole('button', { name: 'Print', exact: true }).click(); assert.equal(await count(b), 1);
    for (const s of [a, b]) { if (s === a) await s.goto('plan'); await s.page.setViewportSize({ width: 740, height: 1000 }); await s.page.emulateMedia({ media: 'print' }); const { years, wide, row } = await s.page.evaluate(() => { const y = [...document.querySelectorAll('.plan-year,.shared-year')]; return { years: y.map((e) => e.querySelector('h2').textContent), wide: document.documentElement.scrollWidth - innerWidth, row: y.every((e) => { const [p, q] = [...e.children].filter((x) => !x.matches('h2,header')); return !q || Math.abs(p.getBoundingClientRect().top - q.getBoundingClientRect().top) < 2; }) }; });
      assert.deepEqual(years, ['1L', '2L', '3L']); assert.ok(wide <= 0, 'nothing is cut off'); assert.ok(row, 'fall beside spring'); }
  },
  async 'evaluations open Yale’s page of one class, and a saved page is read in this browser only'(t) {
    const past = data.offerings.find((x) => x.t < '202603' && x.ev && x.en === 'open' && x.prof.length === 1 && data.offerings.some((y) => y.t === next && y.g === x.g && y.prof[0] === x.prof[0] && !y.hid)), now = data.offerings.find((y) => y.t === next && y.g === past.g && y.prof[0] === past.prof[0] && !y.hid);
    const s = await t.open({ state: { v: 1, sched: { [next]: { active: 0, list: [{ name: 'A', picks: [now.crn] }] } } } }), p = s.page; let asked = 0; await s.context.route(/oce\.law\.yale\.edu/, (r) => { asked++; return r.abort(); });
    const page = (o) => `https://oce.law.yale.edu/CourseEvaluations_review.aspx?crn=${o.crn}&termCode=${o.t}`, hrefs = (sel) => p.locator(sel).evaluateAll((l) => l.map((a) => a.href)), isPast = (h) => data.offerings.some((o) => o.t < next && page(o) === h);
    await s.goto('evals'); const mine = await hrefs('.evals-row a'); assert.equal(mine.length, 1, 'the class on the schedule has its link before a search'); assert.ok(isPast(mine[0]));
    assert.equal(await p.getByRole('button', { name: 'Choose the saved page' }).isVisible(), false, 'the rest is folded'); assert.doesNotMatch(await mainText(p), /script|console/i);
    await p.getByRole('searchbox').fill(past.prof[0]); await p.locator(`.evals-row a[href="${page(past)}"]`).waitFor(); for (const x of await hrefs('.evals-row a')) assert.ok(data.offerings.some((o) => page(o) === x && o.t < next && o.prof.includes(past.prof[0])), 'only finished classes of that professor');
    await p.getByRole('searchbox').fill('zzzzqq'); await p.getByText('No finished class since').waitFor();
    for (const r of ['course/' + past.g, 'prof/' + data.profs.find((x) => x.name === past.prof[0]).id]) { await t.nav(p, r); await p.locator(`[data-view=${r.split('/')[0]}] .evals-line a[target=_blank]`).first().waitFor(); const l = await hrefs('.evals-line a[target=_blank]'); assert.ok(l.length > 0 && l.length <= 3 && l.every(isPast), r); }
    await t.nav(p, 'evals'); await p.locator('.evals-how summary').click(); assert.match(await mainText(p), /could not test this with a real page/); assert.match(await p.locator('.evals-sample').innerText(), /invented numbers/);
    const table = (rows) => `<table><tr><th>Title</th></tr>${rows}</table><img src="https://oce.law.yale.edu/x.png"><script>window.ran = 1</script>`, file = (html, name = 'list.html', mimeType = 'text/html') => ({ name, mimeType, buffer: Buffer.from(html) }), put = (f) => p.getByLabel('Evaluations file').setInputFiles(f);
    const row = (o, n) => `<tr><td><a href="CourseEvaluations_review.aspx?crn=${o.crn}&amp;termCode=${o.t}">Invented</a></td><td>Invented</td><td>Fall</td><td>x</td><td>4.1</td><td>${n}</td><td>92%</td></tr>`;
    await put(file(table(''))); await p.getByText('no list of classes that we can read').waitFor();
    await put(file('From: saved', 'list.mhtml', 'multipart/related')); await p.getByText('saved the page as a single file').waitFor();
    await put(file(table(row({ crn: '1', t: '201003' }, '4.6')))); await p.getByText('None of them is a class in this planner').waitFor();
    await put(file(`bplist00\u0001\u0002WebMainResource<!DOCTYPE html><html><body>${table(row(past, '4.6'))}</body></html>\u0000\u0003text/html`, 'list.webarchive', '')); await p.getByText('Ratings of 2 classes are loaded').waitFor();
    assert.equal(await p.locator('.evals-sample').isVisible(), false, 'no invented numbers beside real ones');
    await p.getByRole('searchbox').fill(past.prof[0]); await p.locator('.evals-row').getByText('Professor 4.6 of 5, 92% recommend').waitFor();
    assert.equal(await p.evaluate(() => window.ran), undefined); assert.equal(asked, 0, 'nothing is loaded from Yale'); assert.ok(!JSON.stringify(await stateOf(p)).includes('4.6'));
    await t.nav(p, 'prof/' + data.profs.find((x) => x.name === past.prof[0]).id); await p.getByRole('columnheader', { name: 'Rating' }).waitFor();
    assert.deepEqual(s.problems, []);
  },
  async 'a copy says when it is out of date, on its page and in My plan'(t) {
    const s = await t.open({ state: seeded() }), p = s.page, kept = p.locator('.plan-kept'); await s.goto('plan'); assert.match(await kept.innerText(), /^Saved only in this browser\. Keep a copy$/);
    await t.nav(p, 'data'); await p.getByRole('button', { name: 'Make my link' }).click(); await p.locator('.data-move input').waitFor(); assert.doesNotMatch(await p.locator('.data-move input').inputValue(), /copied/); await t.nav(p, 'plan'); assert.match(await kept.innerText(), /is up to date/);
    await p.evaluate(async () => { const m = await import(new URL('js/lib/store.js', location.origin + location.pathname)); m.setNote('evidence', 'Changed'); }); await p.getByText('lacks your latest changes').waitFor();
    await p.getByRole('link', { name: 'Make a new copy' }).click(); await p.getByText('You have changed things here since').waitFor(); await p.getByRole('button', { name: 'Download backup' }).click(); await p.getByText('Nothing has changed since.').waitFor();
    const n = await t.open({ width: 390, height: 844 }); await n.goto('data'); assert.match(await mainText(n.page), /Nothing is saved on this device yet/); assert.equal(await n.page.getByRole('button', { name: 'Make my link' }).count(), 0);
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
