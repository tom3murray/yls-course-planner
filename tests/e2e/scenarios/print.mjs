import { lineOf } from '../../../site/js/lib/filters.js';
import { assert, data, next, nextOfferings, stateOf } from '../helpers.mjs';
import { encodeShare } from '../../../site/js/lib/share.js';

const plan = { 202603: ['constitutional-law-i', 'contracts-i', 'procedure-i', 'torts-and-regulation-i'], 202703: ['evidence', 'administrative-law', 'antitrust', 'international-law'], 202801: ['professional-responsibility', 'federal-courts', 'trial-practice', 'federal-income-taxation'], 202803: ['securities-regulation', 'family-law', 'intellectual-property'], 202901: ['bankruptcy', 'constitutional-litigation-seminar'] };
const range = nextOfferings.find((o) => o.u2 && o.u2 > o.u && o.m.length && !o.pair), other = nextOfferings.find((o) => !o.u2 && o.m.length && !o.pair && o.g !== range.g), mine = [range, other];
const full = () => ({ v: 1, profile: { start: '202603', grad: '202901', joint: false }, sched: { [next]: { active: 0, list: [{ name: 'A', picks: mine.map((o) => o.crn) }, { name: 'B', picks: [] }, { name: 'C', picks: [] }] } },
  plan: { ...Object.fromEntries(Object.entries(plan).map(([t, l]) => [t, l.map((g) => ({ g }))])), [next]: [{ g: range.g, crn: range.crn, live: 1, u: range.u2 }] } });
const pages = async (p) => (await p.pdf({ format: 'Letter' })).toString('latin1').match(/\/Type\s*\/Page\b/g).length;
const top = (p, sel) => p.locator(sel).first().evaluate((e) => e.getBoundingClientRect().top);

export default {
  async 'My plan on paper: every term before the checklist, on one page, also from a phone'(t) {
    for (const width of [1280, 390]) { const s = await t.open({ width, height: 844, state: full() }), p = s.page; await s.goto('plan'); assert.equal(await pages(p), 1, `one page at ${width}`);
      await p.emulateMedia({ media: 'print' }); assert.equal(await p.locator('.plan-term:visible').count(), 6, 'finished terms too'); assert.ok(await p.getByText('Contracts I', { exact: true }).isVisible());
      assert.ok(await top(p, '.reqs-units') < await top(p, '.plan-term')); assert.ok(await top(p, '.plan-term[data-term="202901"]') < await top(p, '.reqs-h')); assert.ok(await p.getByText('Supervised Analytic Writing').first().isVisible(), 'the checklist is there, folded or not');
      assert.equal(await p.locator('select:visible').count(), 0, 'no control on paper'); }
  },
  async 'with Other rules open the paper names every rule, and no page is blank'(t) {
    for (const width of [1280, 390]) { const s = await t.open({ width, height: 844, state: full() }), p = s.page; await s.goto('plan'); if (width < 500) await p.locator('.reqs-peek').click(); await p.locator('.reqs details summary').click();
      assert.ok(await pages(p) <= 2); await p.emulateMedia({ media: 'print' }); const rules = await p.locator('.reqs-rules .reqs-name').evaluateAll((l) => l.map((e) => [e.firstChild.textContent, e.getBoundingClientRect().height > 0])); assert.ok(rules.length >= 4); assert.ok(rules.every(([name, on]) => name && on));
      const text = await p.locator('.reqs-rules').innerText(); assert.match(text, /Take at least \d+ units in regular classes and clinics\.[^]*?\d+ planned/); assert.doesNotMatch(text, /(\d+) of (\d+)/); }
  },
  async 'a shared plan on paper is one page too, with the years under each other and the checklist last'(t) {
    const me = full(), s = await t.open(), p = s.page; await s.goto('s/' + await encodeShare({ kind: 'plan', start: me.profile.start, grad: me.profile.grad, plan: me.plan, by: 'Maya' })); assert.equal(await pages(p), 1);
    await p.emulateMedia({ media: 'print' }); const tops = await p.locator('.shared-year').evaluateAll((l) => l.map((e) => e.getBoundingClientRect().top)); assert.equal(tops.length, 3); assert.ok(tops[0] < tops[1] && tops[1] < tops[2]); assert.ok(tops[2] < await top(p, '.reqs-h'));
  },
  async 'every printed page says what it is, its source and its date, and a long record is whole'(t) {
    const long = [...data.profs].sort((a, b) => b.off.length - a.off.length)[0], s = await t.open(), p = s.page;
    for (const route of ['prof/' + long.id, 'course/evidence', '']) { await s.goto(route); await p.emulateMedia({ media: 'print' }); await p.evaluate(() => dispatchEvent(new Event('beforeprint')));
      assert.match(await p.locator('.paper').innerText(), /YLS Course Planner[^]*Printed \w+ \d+, \d{4}[^]*unofficial[^]*catalog as of \w+ \d+, \d{4}/, route);
      if (/prof/.test(route)) assert.equal(await p.locator('.past tbody tr:visible').count(), long.off.filter((o) => !(lineOf(o, data) !== o && long.off.includes(lineOf(o, data)))).length, 'no row waits behind a button'); await p.emulateMedia({ media: null }); assert.equal(await p.locator('.paper').isVisible(), false); }
  },
  async 'a shared schedule keeps the units the sender chose, also in the copy, and a choice the reader made stays'(t) {
    const a = await t.open({ state: full() }); await a.goto(); const said = (await a.page.locator('.next-sum strong').innerText()).trim(); await a.page.locator('.next-more > button').click(); await a.page.getByRole('button', { name: 'Share', exact: true }).click();
    const box = a.page.locator('dialog input[readonly]'); await box.waitFor(); await a.page.getByLabel(/^Your name/).fill('Maya'); await a.page.waitForTimeout(300); const url = await box.inputValue();
    await a.page.keyboard.press('Escape'); await a.page.locator('.next-more > button').click(); await a.page.getByRole('button', { name: 'Share', exact: true }).click(); assert.equal(await a.page.getByLabel(/^Your name/).inputValue(), 'Maya', 'the name is not asked twice');
    const b = await t.open({ width: 390, height: 844 }), p = b.page; await p.goto(url); await t.ready(p); assert.equal((await p.locator('.next-sum strong').innerText()).trim(), said); assert.match(await p.locator('.shared-what').innerText(), /Maya’s stays as it is/);
    await p.getByRole('button', { name: 'Copy to my schedule' }).click(); assert.doesNotMatch(await p.locator('main').innerText(), /stays as it is/); assert.equal((await stateOf(p)).plan[next].find((e) => e.crn === range.crn).u, range.u2);
    await t.nav(p, ''); assert.equal((await p.locator('.next-sum strong').innerText()).trim(), said);
    const own = { v: 1, profile: {}, sched: { [next]: { active: 0, list: [{ name: 'A', picks: [range.crn] }, { name: 'B', picks: [] }, { name: 'C', picks: [] }] } }, plan: { [next]: [{ g: range.g, crn: range.crn, live: 1, u: range.u }] } }, c = await t.open({ state: own });
    await c.page.goto(url); await t.ready(c.page); await c.page.getByRole('button', { name: 'Copy as a new schedule' }).click(); await c.page.getByText('Copied to Schedule B. Yours has not changed.').waitFor(); assert.equal((await stateOf(c.page)).plan[next].find((e) => e.crn === range.crn).u, range.u);
  },
  async 'the way back to a friend’s schedule stands under More'(t) {
    const link = await encodeShare({ kind: 'schedule', term: next, crns: [other.crn], by: 'Maya' }), s = await t.open({ state: full() }), p = s.page; await s.goto(); await p.locator('.next-more > button').click(); assert.equal(await p.getByRole('button', { name: 'Maya’s schedule' }).count(), 0);
    await t.nav(p, 's/' + link); await t.nav(p, ''); await p.locator('.next-more > button').click(); await p.getByRole('button', { name: 'Maya’s schedule' }).click(); await p.getByRole('heading', { name: /^Maya’s/ }).waitFor();
  },
  async 'copying a plan says how many courses arrive and where, and then leads to one’s own plan'(t) {
    const link = await encodeShare({ kind: 'plan', start: '202603', grad: '202901', by: 'Maya', plan: { [next]: [{ g: other.g, crn: other.crn }], 202703: [{ g: 'evidence' }, { g: 'antitrust' }] } });
    const own = { v: 1, profile: { start: '202603', grad: '202901' }, plan: { 202703: [{ g: 'evidence' }] } }, s = await t.open({ state: own }), p = s.page; await s.goto('s/' + link); await p.getByRole('button', { name: 'Copy into my plan' }).click();
    const d = p.getByRole('dialog', { name: 'Copy into my plan' }); assert.match(await d.innerText(), /2 courses you do not have yet will be added, 1 of them to your Spring 2027 schedule\. Nothing of yours is removed\./);
    await d.getByRole('button', { name: 'Add to my plan' }).click(); await p.getByText('Added 2 courses to your plan.').waitFor(); assert.equal(await p.getByRole('button', { name: 'Copy into my plan' }).count(), 0); assert.equal(await p.locator('main .btn.primary:visible').innerText(), 'Open my plan');
    await p.locator('.toast').getByRole('button', { name: 'Undo' }).click(); assert.equal(await p.getByRole('button', { name: 'Copy into my plan' }).count(), 1);
  },
};
