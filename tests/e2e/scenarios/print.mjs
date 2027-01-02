import { lineOf } from '../../../site/js/lib/filters.js';
import { assert, data, next, nextOfferings, stateOf } from '../helpers.mjs';
import { lastName } from '../../../site/js/lib/format.js';
import { roomOf } from '../../../site/js/lib/planops.js';
import { encodeShare } from '../../../site/js/lib/share.js';

const plan = { 202603: ['constitutional-law-i', 'contracts-i', 'procedure-i', 'torts-and-regulation-i'], 202703: ['evidence', 'administrative-law', 'antitrust', 'international-law'], 202801: ['professional-responsibility', 'federal-courts', 'trial-practice', 'federal-income-taxation'], 202803: ['securities-regulation', 'family-law', 'intellectual-property'], 202901: ['bankruptcy', 'constitutional-litigation-seminar'] };
const range = nextOfferings.find((o) => o.u2 && o.u2 > o.u && o.m.length && !o.pair), other = nextOfferings.find((o) => !o.u2 && o.m.length && !o.pair && o.g !== range.g), mine = [range, other];
const full = () => ({ v: 1, profile: { start: '202603', grad: '202901', joint: false }, sched: { [next]: { active: 0, list: [{ name: 'A', picks: mine.map((o) => o.crn) }, { name: 'B', picks: [] }, { name: 'C', picks: [] }] } },
  plan: { ...Object.fromEntries(Object.entries(plan).map(([t, l]) => [t, l.map((g) => ({ g }))])), [next]: [{ g: range.g, crn: range.crn, live: 1, u: range.u2 }] } });
const pages = async (p, format = 'Letter') => (await p.pdf({ format })).toString('latin1').match(/\/Type\s*\/Page\b/g).length;
const first = ['constitutional-law-i', 'contracts-i', 'procedure-i', 'torts-and-regulation-i', 'introduction-to-legal-analysis-and-writing'];
const picks = ['worker-and-immigrant-rights-advocacy-clinic-seminar', 'worker-and-immigrant-rights-advocacy-fieldwork', 'evidence', 'criminal-law-and-administration'].map((g) => data.offerings.find((o) => o.t === next && o.g === g));
/** Five or more courses in every term, a professor hoped for in each, papers, research, a list of wishes. more: two more in each term, and a long list. */
const crowded = (more) => {
  const hope = (g) => ({ g, prof: data.group.get(g).off.at(-1).prof[0] }), extra = ['immigration-law', 'copyright-law', 'environmental-law', 'employment-law', 'legal-assistance-immigrant-rights-clinic-seminar', 'international-business-transactions'].filter((g) => data.group.has(g));
  const s = { v: 1, profile: { start: '202603', grad: '202901', joint: false }, sched: { [next]: { active: 0, list: [{ name: 'A', picks: picks.map((o) => o.crn) }, { name: 'B', picks: [] }, { name: 'C', picks: [] }] } }, interest: {}, prefs: { room: [] },
    plan: { 202603: first.map((g) => ({ g })), [next]: picks.map((o) => ({ g: o.g, crn: o.crn, live: 1 })), 202703: ['administrative-law', 'business-organizations', 'federal-income-taxation', 'immigration-law', 'evidence'].map(hope), 202801: ['criminal-procedure-investigation', 'trial-practice', 'intellectual-property', 'worker-and-immigrant-rights-advocacy-clinic-seminar', 'worker-and-immigrant-rights-advocacy-fieldwork'].map(hope),
      202803: ['federal-courts', 'antitrust', 'first-amendment', 'securities-regulation'].map(hope).concat({ ...hope('international-law'), tag: 'sp' }), 202901: ['professional-responsibility', 'family-law', 'bankruptcy', 'constitutional-litigation-seminar'].map(hope).concat({ custom: 'Supervised research: the law of the administrative state in wartime', kind: 'research', u: 3, tag: 'saw', prof: 'Nicholas Parrillo' }) } };
  const wants = more ? [...data.groups].filter((g) => g.offered.length > 4 && !Object.values(s.plan).flat().some((e) => e.g === g.id)).slice(0, 12).map((g) => g.id) : ['copyright-law', 'environmental-law'];
  if (more) for (const t of ['202703', '202801', '202803', '202901']) s.plan[t].push(...extra.slice(4).map((g) => ({ g })));
  wants.forEach((g, i) => { s.interest[g] = 'want'; s.prefs.room.push({ g, season: ['fall', 'spring', 'either'][i % 3] }); }); return s;
};
const linkOf = (s) => encodeShare({ kind: 'plan', start: s.profile.start, grad: s.profile.grad, profile: s.profile, plan: s.plan, room: roomOf(s, data), by: 'Maya' });
const top = (p, sel) => p.locator(sel).first().evaluate((e) => e.getBoundingClientRect().top);

export default {
  async 'My plan on paper: every term before the checklist, on one page, also from a phone'(t) {
    for (const width of [1280, 390]) { const s = await t.open({ width, height: 844, state: full() }), p = s.page; await s.goto('plan'); assert.equal(await pages(p), 1, `one page at ${width}`);
      await p.emulateMedia({ media: 'print' }); assert.equal(await p.locator('.plan-term:visible').count(), 6, 'finished terms too'); assert.ok(await p.getByText('Contracts I', { exact: true }).isVisible());
      assert.ok(await top(p, '.reqs-units') < await top(p, '.plan-term')); assert.ok(await top(p, '.plan-term[data-term="202901"]') < await top(p, '.sheet-reqs')); assert.ok(await p.locator('.sheet-reqs').getByText('Supervised Analytic Writing').isVisible(), 'the requirements are there, folded or not');
      assert.equal(await p.locator('select:visible').count(), 0, 'no control on paper'); }
  },
  async 'a full plan is one page too, Letter and A4, and the fullest two, with page 1 in use'(t) {
    for (const width of [1280, 390]) for (const [more, most] of [[false, 1], [true, 2]]) { const me = crowded(more), s = await t.open({ width, height: 844, state: me }), p = s.page;
      for (const route of ['plan', 's/' + await linkOf(me)]) { await s.goto(route); await p.locator('li', { hasText: '121 enrolled' }).first().waitFor(); for (const format of ['Letter', 'A4']) assert.equal(await pages(p, format), most, `${route.slice(0, 4)} ${width} ${format}`); } } // three pages meant a heading alone on the first
  },
  async 'the requirements on paper name the course and its term, and the graded units'(t) {
    const s = await t.open({ state: crowded() }), p = s.page; await s.goto('plan'); await p.emulateMedia({ media: 'print' }); const row = (id) => p.locator(`.sheet-reqs [data-id="${id}"]`).innerText();
    assert.match(await p.locator('.reqs-units').innerText(), /units, 83 needed/); assert.match(await row('pr'), /Planned[^]*Professional Responsibility, Spring 2029/); assert.match(await row('exp'), /Worker and Immigrant Rights Advocacy Clinic, Spring 2027 and Spring 2028/, 'a clinic with its fieldwork once');
    assert.match(await row('graded'), /\d+ of at least 51 graded units in your plan|\d+ graded units, at least 51 needed/); assert.match(await row('saw'), /if the professor agrees: Supervised research, Spring 2029/); const all = await p.locator('.sheet-reqs').innerText(); assert.doesNotMatch(all, /[Oo]pen it|choose it here/); const ids = await p.locator('.sheet-reqs [data-id]').evaluateAll((l) => l.map((e) => e.dataset.id)); assert.equal(new Set(ids).size, ids.length); assert.ok(ids.length >= 11);
    assert.equal(await p.locator('button:visible, .reqs-row:visible').count(), 0, 'no button on paper');
  },
  async 'a shared plan says of every course and term what My plan says'(t) {
    for (const more of [false, true]) { const me = crowded(more), s = await t.open({ state: me }), p = s.page, squash = (l) => l.map((x) => x.replace(/\s+/g, ' ').trim());
      const read = (sel, drop = '') => p.locator(sel).evaluateAll((l, drop) => l.map((e) => { const c = e.cloneNode(true); if (drop) c.querySelectorAll(drop).forEach((x) => x.remove()); return c.textContent; }), drop).then(squash);
      await s.goto('plan'); await p.locator('li', { hasText: '121 enrolled' }).first().waitFor(); await p.waitForTimeout(400); const cards = await read('.plan-board li, .plan-wants li', 'select,.plan-print:not(.plan-u),.plan-move,.plan-grip'), sums = await read('.plan-sum'), warns = await read('.plan-term > footer p'), reqs = await read('.sheet-reqs');
      await s.goto('s/' + await linkOf(me)); await p.locator('li', { hasText: '121 enrolled' }).first().waitFor(); await p.waitForTimeout(400); const short = (x) => { for (const e of data.profs) if (x.includes(e.name)) x = x.replaceAll(e.name, lastName(e.name)); return x; }; // the reader gets whole names
      assert.deepEqual((await read('.shared-board li, .shared-wants li')).map(short), cards.map(short)); assert.deepEqual(await read('.shared-board header .small'), sums); assert.deepEqual(await read('.shared-warn'), warns); assert.deepEqual(await read('.sheet-reqs'), reqs); }
  },
  async 'a shared schedule counts and warns like the owner’s own page, and its paper has every time'(t) {
    const list = [{ name: 'A', picks: picks.map((o) => o.crn) }, { name: 'B', picks: [] }, { name: 'C', picks: [] }], s = await t.open({ state: { v: 1, profile: {}, plan: {}, sched: { [next]: { active: 0, list } } } }), p = s.page; await s.goto(); await p.locator('.next-issues li').first().waitFor(); await p.waitForTimeout(400);
    const facts = async () => [(await p.locator('.next-sum').innerText()).trim(), await p.locator('.next-issues p').evaluateAll((l) => l.map((e) => e.firstChild.textContent.trim()).filter((x) => /same time|clash/.test(x))), (await p.locator('.next-mine header p').innerText()).trim()], mine = await facts(); assert.equal(mine[1].length, 1); assert.match(mine[0], /^1\d units/);
    const paper = async () => { await p.emulateMedia({ media: 'print' }); assert.equal(await p.locator('button:visible:not(.offer-title):not(.week-block), .top:visible, .foot:visible').count(), 0); assert.ok(await p.locator('.next-issues p').first().isVisible()); for (const x of await p.locator('p:has(> .classes-crn)').allInnerTexts()) assert.match(x, /\d (AM|PM)\s*\. CRN \d+/); assert.equal(await pages(p), 1); await p.emulateMedia({ media: null }); }; await paper();
    await s.goto('s/' + await encodeShare({ kind: 'schedule', term: next, crns: picks.map((o) => o.crn), by: 'Maya' })); await p.waitForTimeout(400); assert.deepEqual(await facts(), mine); await paper();
  },
  async 'a schedule on paper has every clash, the dates, what is still needed and the waitlist, on one page'(t) {
    const five = ['22426', '22317', '22242', '22030', '22518'], s = await t.open({ state: { v: 1, profile: { start: '202603', grad: '202901' }, plan: {}, bids: { [next]: { status: { 22030: 'wait' } } }, sched: { [next]: { active: 0, list: [{ name: 'A', picks: five, paper: ['22426'] }, { name: 'B', picks: [] }, { name: 'C', picks: [] }] } } } }), p = s.page;
    await s.goto(); await p.getByRole('button', { name: '1 more' }).waitFor(); assert.equal(await p.locator('.next-issues li:visible').count(), 3, 'two and the button'); await p.getByText('You still need').waitFor(); for (const f of ['Letter', 'A4']) assert.equal(await pages(p, f), 1, f);
    await p.emulateMedia({ media: 'print' }); await p.evaluate(() => dispatchEvent(new Event('beforeprint'))); assert.equal(await p.locator('.next-issues li:visible').count(), 3, 'three clashes'); const all = await p.locator('body').innerText();
    for (const x of [/Classes run January 19 to April 26\. Add or drop January 14 to 26./, /A plan, not proof of a seat in any class\. Waitlisted for /, /You still need\b[^.]*\bCriminal Law/, /Waitlisted|4 of them waitlisted/, /Choose the paper, not the exam/, /Credit\/fail/]) assert.match(all, x); assert.doesNotMatch(all, /1 more/);
  },
  async 'a shared plan on paper is one page too, with the years under each other and the checklist last'(t) {
    const me = full(), s = await t.open(), p = s.page; await s.goto('s/' + await encodeShare({ kind: 'plan', start: me.profile.start, grad: me.profile.grad, plan: me.plan, by: 'Maya' })); assert.equal(await pages(p), 1);
    await p.emulateMedia({ media: 'print' }); const tops = await p.locator('.shared-year').evaluateAll((l) => l.map((e) => e.getBoundingClientRect().top)); assert.equal(tops.length, 3); assert.ok(tops[0] < tops[1] && tops[1] < tops[2]); assert.ok(tops[2] < await top(p, '.sheet-reqs'));
  },
  async 'every printed page says what it is, its source and its date, and a long record is whole'(t) {
    const long = [...data.profs].sort((a, b) => b.off.length - a.off.length)[0], s = await t.open(), p = s.page;
    for (const route of ['prof/' + long.id, 'course/evidence', '']) { await s.goto(route); await p.emulateMedia({ media: 'print' }); await p.evaluate(() => dispatchEvent(new Event('beforeprint')));
      assert.match(await p.locator('.paper').innerText(), /YLS Course Planner[^]*Printed \w+ \d+, \d{4}[^]*unofficial[^]*catalog as of \w+ \d+, \d{4}/, route);
      if (/prof/.test(route)) assert.equal(await p.locator('.past tbody tr:visible').count(), long.off.filter((o) => !(lineOf(o, data) !== o && long.off.includes(lineOf(o, data)))).length, 'no row waits behind a button'); await p.emulateMedia({ media: null }); assert.equal(await p.locator('.paper').isVisible(), false); }
  },
  async 'a shared schedule keeps the units the sender chose, also in the copy, and a choice the reader made stays'(t) {
    const a = await t.open({ state: full() }); await a.goto(); const said = (await a.page.locator('.next-sum strong').innerText()).trim(); await a.page.locator('.next-more > button').click(); await a.page.getByRole('button', { name: 'Share', exact: true }).click();
    const box = a.page.locator('dialog input[readonly]'); await box.waitFor({ state: 'attached' }); await a.page.getByLabel(/^Your name/).fill('Maya'); await a.page.waitForTimeout(300); const url = await box.inputValue();
    await a.page.keyboard.press('Escape'); await a.page.locator('.next-more > button').click(); await a.page.getByRole('button', { name: 'Share', exact: true }).click(); assert.equal(await a.page.getByLabel(/^Your name/).inputValue(), 'Maya', 'the name is not asked twice');
    const b = await t.open({ width: 390, height: 844 }), p = b.page; await p.goto(url); await t.ready(p); assert.equal((await p.locator('.next-sum strong').innerText()).trim(), said); assert.match(await p.locator('.shared-what').innerText(), /is a free, unofficial site, run by students/);
    await p.getByRole('button', { name: 'Copy all to my schedule' }).click(); await p.locator('main').getByRole('link', { name: 'Open my schedule' }).waitFor(); assert.equal((await stateOf(p)).plan[next].find((e) => e.crn === range.crn).u, range.u2);
    await t.nav(p, ''); assert.equal((await p.locator('.next-sum strong').innerText()).trim(), said);
    const own = { v: 1, profile: {}, sched: { [next]: { active: 0, list: [{ name: 'A', picks: [range.crn] }, { name: 'B', picks: [] }, { name: 'C', picks: [] }] } }, plan: { [next]: [{ g: range.g, crn: range.crn, live: 1, u: range.u }] } }, c = await t.open({ state: own });
    await c.page.goto(url); await t.ready(c.page); await c.page.getByRole('button', { name: 'Copy as a new schedule' }).click(); await c.page.getByText('Copied to Schedule B. It is now open. Your own has not changed.').waitFor(); assert.equal((await stateOf(c.page)).plan[next].find((e) => e.crn === range.crn).u, range.u);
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
