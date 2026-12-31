import { assert, seeded, sample, next, data, stateOf, mainText, nextOfferings } from '../helpers.mjs';
import { datesFor } from '../../../site/js/lib/bids.js';

// A student with these classes on schedules A, B and C.
const on = (...l) => ({ v: 1, profile: {}, sched: { [next]: { active: 0, list: ['A', 'B', 'C'].map((name, i) => ({ name, picks: l[i] ?? [] })) } } });
const picks = async (page, i) => { const s = (await stateOf(page))?.sched?.[next]; return [...(s?.list?.[i ?? s.active]?.picks ?? [])].sort(); };

// Everything behind "More" on the schedule page.
async function more(page, name) {
  await page.getByRole('button', { name: 'More', exact: true }).click();
  await page.locator('main').getByRole('button', { name, exact: true }).click();
}
const ratings = (page) => page.evaluate(() => [...document.querySelectorAll('interest-picker,[role=radiogroup],[role=radio],button')].filter((e) => e.localName !== 'button' || /^(must|want|maybe|not for me|rate.*|save .*)$/i.test((e.getAttribute('aria-label') ?? e.textContent).trim())).map((e) => e.outerHTML.slice(0, 80)));

export default {
  async 'the long-term plan asks one question and remembers the answer'(t) {
    const s = await t.open();
    await s.goto('plan');
    assert.match(await mainText(s.page), /Which class are you in\?/);
    await s.page.getByRole('button', { name: /^1L/ }).first().click();
    await s.page.getByRole('region', { name: data.nextTerm.label }).waitFor();
    const { profile } = await stateOf(s.page);
    assert.equal(profile.start, '202603'); assert.ok(profile.grad, 'graduation term set');
    await s.page.reload(); await t.ready(s.page);
    assert.doesNotMatch(await mainText(s.page), /Which class are you in/); assert.ok(await s.page.getByRole('region', { name: data.nextTerm.label }).isVisible());
  },
  async 'schedules are separate, only those in use show, and removal can be undone'(t) {
    const { a, b } = sample(), s = await t.open({ state: on([a.crn], [b.crn]) });
    await s.goto();
    const tabs = s.page.getByRole('group', { name: 'My schedules' }).getByRole('button'), shown = () => s.page.locator('.classes tbody .offer-title').allInnerTexts();
    assert.equal(await tabs.count(), 2); assert.deepEqual(await shown(), [a.title]);
    await tabs.nth(1).click(); assert.deepEqual(await shown(), [b.title]);
    await s.page.getByRole('button', { name: /^Remove / }).click(); assert.deepEqual([await picks(s.page, 0), await picks(s.page, 1)], [[a.crn], []]);
    await s.page.getByRole('button', { name: 'Undo' }).last().click(); assert.deepEqual(await picks(s.page, 1), [b.crn]);
    await more(s.page, 'Try another version'); await s.page.getByRole('button', { name: 'Start empty' }).click(); assert.equal(await tabs.count(), 3); assert.deepEqual(await picks(s.page, 2), []);
    await s.page.reload(); await t.ready(s.page); assert.equal(await tabs.nth(2).getAttribute('aria-pressed'), 'true', 'still open after a reload');
    await more(s.page, 'Delete Schedule C'); await more(s.page, 'Delete Schedule A'); assert.equal(await tabs.count(), 0, 'one schedule needs no tabs'); assert.deepEqual(await picks(s.page, 0), [b.crn]);
    await s.page.getByRole('button', { name: 'Undo' }).click(); assert.deepEqual([await picks(s.page, 0), await picks(s.page, 1)], [[a.crn], [b.crn]]);
  },
  async 'the schedule page has no rating control'(t) {
    const s = await t.open({ state: seeded() }), { a } = sample();
    await s.goto(); assert.deepEqual(await ratings(s.page), []);
    await s.page.locator('.classes').getByRole('button', { name: a.title, exact: true }).click(); await s.page.getByRole('dialog').waitFor();
    assert.deepEqual(await ratings(s.page), [], 'nor in the details of a class');
  },
  async 'class details opens, saves a note and returns focus'(t) {
    const { a } = sample();
    const s = await t.open({ state: on([a.crn]) });
    await s.goto();
    const title = s.page.locator('.classes').getByRole('button', { name: a.title, exact: true });
    await title.click();
    const dlg = s.page.getByRole('dialog', { name: a.title });
    await dlg.waitFor();
    await dlg.getByRole('textbox', { name: 'My note' }).fill('note from the test');
    await s.page.keyboard.press('Escape');
    await dlg.waitFor({ state: 'hidden' });
    await s.page.waitForTimeout(200);
    assert.equal((await stateOf(s.page)).notes[a.g], 'note from the test');
    assert.equal(await s.page.evaluate(() => document.activeElement?.textContent), a.title, 'focus returns to the title');
  },
  async 'schedule builder adds must courses around the current schedule and keeps a copy of it'(t) {
    const { a } = sample(), clash = (x, y) => x.m.some(([d, p, q]) => y.m.some(([e, r, u]) => d === e && p < u && r < q));
    const open = data.offerings.filter((o) => o.t === next && o.m.length && o.en === 'open' && !o.u2 && !o.pair?.length && !o.req.includes('first') && !o.hid), one = (o) => open.filter((x) => x.g === o.g).length === 1;
    const must = open.find((o) => o.g !== a.g && !/^Exam/.test(o.ev) && one(o) && !clash(o, a)), blocked = open.find((o) => o.g !== a.g && one(o) && clash(o, a));
    const state = (m) => ({ ...seeded(), plan: {}, interest: { [m.g]: 'must' }, sched: { [next]: { active: 0, list: [{ name: 'A', picks: [a.crn] }, { name: 'B', picks: [] }, { name: 'C', picks: [] }] } } });
    const build = async (m) => { const s = await t.open({ state: state(m) }); await s.goto(); await more(s.page, 'Build a schedule for me'); const dlg = s.page.getByRole('dialog'); await dlg.waitFor(); return { s, dlg, use: dlg.getByRole('button', { name: 'Use this schedule' }).first() }; };
    const { s, dlg, use } = await build(must);
    await use.waitFor().catch(async () => assert.fail('no schedule is proposed: ' + (await dlg.innerText()).slice(0, 300)));
    await use.click(); await s.page.waitForTimeout(300);
    const { active, list } = (await stateOf(s.page)).sched[next];
    assert.deepEqual(list[0].picks, [a.crn], 'schedule A is untouched'); assert.equal(active, 1);
    assert.ok(list[1].picks.includes(a.crn) && list[1].picks.includes(must.crn), `built around ${a.crn} with ${must.crn}: ${list[1].picks}`);
    if (!blocked) return;
    const no = await build(blocked); await no.use.waitFor(); assert.match(await no.dlg.innerText(), /Not in any of these: [^.]*\(clashes with/, 'a course on the list that cannot fit is named');
  },
  async 'the builder follows every choice at once, says so, shows sizes and grading, and remembers'(t) {
    const s = await t.open({ state: { ...on([]), profile: { start: '202603', grad: '202901' } } }), d = s.page.getByRole('dialog'), lead = d.locator('.sg-out p').first(); await s.goto();
    const start = () => s.page.getByRole('button', { name: 'Build a schedule for me' }).click(); await start(); await d.getByRole('button', { name: '2', exact: true }).click(); await d.getByRole('button', { name: 'Friday' }).click(); await d.getByRole('button', { name: /^Large/ }).click();
    assert.match(await lead.innerText(), /at most 2 exams, no class on Friday, and large graded classes\./);
    const cards = await d.locator('.sg-card').allInnerTexts(); assert.ok(cards.length); for (const c of cards) { assert.match(c, /No class on [^\n]*Friday/); assert.match(c, /\d units, (no exams|[12] exams?)/); assert.match(c, /Graded, \d+ enrolled in (Fall|Spring) 20\d\d/); }
    await s.page.keyboard.press('Escape'); await start(); assert.equal(await d.getByRole('button', { name: 'Friday' }).getAttribute('aria-pressed'), 'true');
    for (const name of ['Monday', 'Tuesday', 'Wednesday', 'Thursday']) await d.getByRole('button', { name }).click(); assert.match(await lead.innerText(), /^Nothing fits with/);
    await d.locator('.sg-out .row button').first().click(); await d.getByRole('button', { name: 'Use this schedule' }).first().click(); assert.ok((await picks(s.page)).length);
  },
  async 'bid page ranks the schedule until bidding closes, then asks for results'(t) {
    const s = await t.open({ state: seeded() }), on = (d) => s.page.clock.setFixedTime(new Date(d + 'T12:00:00'));
    const { start, end } = datesFor(next).find((x) => x.id === 'bidding'), add = datesFor(next).find((x) => x.id === 'adddrop');
    await on(start);
    await s.goto('bid');
    assert.match(await s.page.locator('h1').innerText(), /Bidding/);
    assert.match(await s.page.locator('.bid-now').innerText(), new RegExp('Submit .* by .*' + Number(end.slice(8))));
    const ranks = () => s.page.locator('.bid-rank').evaluateAll((l) => l.map((e) => e.parentElement.innerText.split('\n').slice(0, 3).join(' ')));
    const before = await ranks();
    assert.ok(before.length, 'some courses are ranked: ' + (await mainText(s.page)).slice(0, 200));
    const down = s.page.locator('button.bid-down:not([disabled])').first();
    if (await down.count()) { await down.click(); await s.page.waitForTimeout(200); assert.notDeepEqual(await ranks(), before, 'moving a course changes the order'); await s.page.reload(); await t.ready(s.page); assert.notDeepEqual(await ranks(), before, 'order survives reload'); }
    await on(add.start); await s.page.reload(); await t.ready(s.page);
    assert.equal((await ranks()).length, 0, 'no ranking after bidding'); assert.match(await s.page.locator('.bid-now').innerText(), /^Bidding is closed\. If you missed it, you can still add classes with open seats until /);
    assert.doesNotMatch(await mainText(s.page), /You are in/); await s.page.getByRole('button', { name: 'In', exact: true }).first().click(); assert.match(await mainText(s.page), /You are in \d/);
  },
  async 'two of my schedules can be compared and opened'(t) {
    const l = data.offerings.filter((o) => o.t === next && o.m.length), pick = (g) => l.find((o) => o.g === g).crn;
    const s = await t.open({ state: { v: 1, profile: { start: '202603', grad: '202901' }, sched: { [next]: { active: 0, list: [{ name: 'A', picks: [pick('evidence')] }, { name: 'B', picks: [pick('administrative-law')] }, { name: 'C', picks: [] }] } } } });
    await s.goto(); await s.page.getByRole('button', { name: 'Compare', exact: true }).click();
    const d = s.page.getByRole('dialog'); assert.match(await d.innerText(), /Evidence[\s\S]*Administrative Law/);
    await d.getByRole('button', { name: 'Open this one' }).click(); assert.equal((await stateOf(s.page)).sched[next].active, 1);
  },
  async 'a full schedule gets alternatives, another version starts from a copy, and a new page leaves nothing behind'(t) {
    const l = data.offerings.filter((o) => o.t === next && o.m.length && o.en === 'open' && !o.u2 && o.u >= 3), hit = (a, b) => a.m.some((x) => b.m.some((y) => x[0] === y[0] && x[1] < y[2] && y[1] < x[2])), full = [];
    for (const o of l) if (full.reduce((k, x) => k + x.u, 0) + o.u <= 16 && !full.some((x) => x.g === o.g || hit(x, o))) full.push(o);
    const s = await t.open({ state: on(full.map((o) => o.crn)) });
    await s.goto(); assert.match(await s.page.locator('.classes').innerText(), /\d+ (enrolled, \d+ seats )?in (Fall|Spring) 20\d\d/, 'enrollment shows on the first load');
    await more(s.page, 'Build a schedule for me'); const d = s.page.getByRole('dialog');
    assert.match(await d.locator('.sg-out p').first().innerText(), /Press a class above to keep it\./); assert.ok(await d.getByRole('button', { name: 'Use this schedule' }).count(), 'a full schedule gets alternatives');
    await s.page.keyboard.press('Escape'); await s.page.getByRole('button', { name: 'Try another version' }).click();
    await s.page.getByRole('button', { name: 'Start from a copy' }).click(); assert.deepEqual(await picks(s.page, 1), full.map((o) => o.crn).sort());
    await s.page.locator('.toast').waitFor(); await t.nav(s.page, 'about'); assert.equal(await s.page.locator('.toast').count(), 0);
  },
  async 'removing a class moves to the next one, Ctrl+Z brings it back in its color, and a switch clears the message'(t) {
    const l = [], hit = (a, b) => a.m.some((x) => b.m.some((y) => x[0] === y[0] && x[1] < y[2] && y[1] < x[2]));
    for (const o of nextOfferings) if (o.m.length && l.length < 4 && !l.some((x) => x.g === o.g || hit(x, o))) l.push(o);
    const s = await t.open({ state: on(l.map((o) => o.crn), [l[0].crn]) }); await s.goto();
    const dots = () => s.page.locator('.classes-dot').evaluateAll((d) => d.map((x) => x.className)), was = await dots(), rm = s.page.locator('.classes-x button');
    await rm.nth(1).click(); assert.deepEqual(await dots(), was.filter((_, i) => i !== 1)); assert.ok(await rm.nth(1).evaluate((b) => b === document.activeElement));
    await s.page.keyboard.press('Control+z'); assert.deepEqual(await dots(), was);
    await rm.nth(0).click(); await s.page.getByRole('button', { name: /^Schedule B/ }).click(); assert.equal(await s.page.locator('.toast').count(), 0);
  },
  async 'adding says what comes next, and the bar says when units are short'(t) {
    const pick = (f) => nextOfferings.find((o) => !o.u2 && !o.req.includes('first') && f(o)), ask = pick((o) => o.en === 'permission'), half = pick((o) => o.pair?.length === 1 && /seminar/i.test(o.title)), open = pick((o) => o.en === 'open' && o.m.length);
    const s = await t.open({ state: on([]) }), toast = s.page.locator('.toast'); await s.page.clock.setFixedTime(new Date('2026-12-31T12:00:00')); await s.goto('next');
    const add = async (o) => { await s.page.getByRole('searchbox').fill(o.title); await s.page.locator(`[data-id="${o.id}"] .cadd`).click(); };
    await add(ask); await toast.getByText(/^Added\. Ask the instructor for permission/).waitFor(); assert.match(await s.page.locator('.cbar').innerText(), /units? of at least 12/);
    await add(half); await toast.getByText('Added. It is taken together with its fieldwork.').waitFor(); await toast.getByRole('button', { name: 'Add fieldwork' }).click(); assert.ok((await picks(s.page)).includes(half.pair[0]));
    await s.page.getByRole('searchbox').fill(open.title); await s.page.locator(`[data-id="${open.id}"] .offer-title`).click(); await s.page.locator('.offer-main').click();
    await s.page.getByRole('dialog').waitFor({ state: 'hidden' }); await toast.getByText('Added to my schedule').waitFor(); assert.ok((await picks(s.page)).includes(open.crn));
  },
  async 'a class can be exchanged, and sharing names the schedule'(t) {
    const { a, b } = sample(), s = await t.open({ state: on([a.crn], [b.crn]) }); await s.goto();
    await s.page.getByRole('button', { name: 'Share', exact: true }).click(); await s.page.getByRole('dialog', { name: 'Share Schedule A' }).waitFor(); await s.page.keyboard.press('Escape');
    await s.page.locator('.week-block').first().click(); assert.equal(await s.page.getByRole('link', { name: 'Find another class at this time' }).getAttribute('href'), `#/next/at-${a.crn}`);
  },
};
