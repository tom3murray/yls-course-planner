// What the plan takes from the record: yearlong courses hold two terms, a paper depends on the professor, units follow the professor.
import { data, assert, stateOf, next, nextOfferings } from '../helpers.mjs';
import { encodeShare } from '../../../site/js/lib/share.js';

const ELL = 'employment-and-labor-law', plan = { 202703: [{ g: 'antitrust', tag: 'saw', prof: 'Alvin Klevorick' }], 202801: [{ g: 'history-of-the-common-law', tag: 'sp' }, { g: ELL }], 202803: [{ g: 'business-organizations', prof: 'Roberta Romano' }] };
const me = { v: 1, profile: { start: '202603', grad: '202901', joint: false }, plan }, holds = async (p) => Object.entries((await stateOf(p)).plan).filter(([, l]) => l.some((e) => e.g === ELL)).map(([t]) => t).sort();
export default {
  async 'a class on dates of its own says so beside its time everywhere, and the list of clinics and the page agree on a yearlong one'(t) {
    const own = nextOfferings.filter((o) => o.own && !o.hid), o = own.find((x) => /^Contemporary Grid/.test(x.title)) ?? own[0], state = { v: 1, sched: { [next]: { active: 0, list: [{ name: 'A', picks: own.slice(0, 4).map((x) => x.crn) }, { name: 'B', picks: [] }, { name: 'C', picks: [] }] } } };
    if (!o) return; // a term without one
    for (const width of [1440, 360]) {
      const s = await t.open({ width, height: 900, state }), p = s.page, d = p.locator('dialog[open]').last(); await s.goto(); const first = own[0], row = p.locator('.classes > li', { hasText: first.title });
      assert.ok((await row.innerText()).includes(first.own.slice(0, 50))); assert.match(await p.locator('.week-loose').innerText(), /^On its own dates: /); assert.ok(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth)); if (process.env.SHOT) await p.screenshot({ path: `${process.env.SHOT}-${width}.png`, fullPage: true });
      await row.locator('.offer-title').click(); await d.locator('.offer-when').getByText(first.own).waitFor(); await p.keyboard.press('Escape');
      await p.getByRole('button', { name: 'More', exact: true }).click(); await p.getByText('Add to calendar', { exact: true }).click(); await d.getByText(first.own).waitFor(); await p.keyboard.press('Escape');
      await s.goto(`course/${o.g}`); await p.locator('.course-side').getByText(o.own).first().waitFor();
      const g = data.groups.find((x) => x.id === 'access-to-law-school-seminar'); if (g?.yl) { await s.goto('courses/q=access to law school'); const c = p.locator('.crow').filter({ hasText: /^Access to Law School/ }).first(); await c.waitFor(); assert.match(await c.innerText(), /4 units in each of two terms/); }
      assert.deepEqual(s.problems, []); await s.close();
    }
  },
  async 'how often a course runs is the same in Courses, in Add a course and beside its past terms'(t) {
    for (const width of [1440, 390]) {
      const s = await t.open({ width, height: 900, state: { ...me, plan: {} } }), p = s.page, d = p.locator('dialog[open]').last(), row = (x) => p.locator('.crow').filter({ hasText: x }).first(); await s.goto('courses'); const q = p.getByRole('searchbox').first();
      await q.fill('state postconviction'); await row('State Postconviction').waitFor(); assert.match(await row('State Postconviction').locator('.c-side').first().textContent(), /Gohara, before it was split$/);
      await q.fill('financial markets and corporate'); await row('Financial Markets and Corporate Law Clinic').waitFor(); const often = (await row('Financial Markets and Corporate Law Clinic').locator('.c-soon').textContent()).replace(/^Offered: /, ''); assert.equal(often, 'Most falls (3 of the last 4), some springs (1 of the last 4)');
      await s.goto('plan'); await p.getByRole('button', { name: 'Add a course to Fall 2027' }).click(); const f = d.getByRole('searchbox'), li = (n) => d.locator('.pick-body li').filter({ has: p.getByRole('button', { name: n, exact: true }) });
      await f.fill('financial markets'); await li('Financial Markets and Corporate Law Clinic').waitFor(); assert.ok((await li('Financial Markets and Corporate Law Clinic').innerText()).includes(often));
      await f.fill('antitrust'); await p.waitForTimeout(650); await li('Antitrust').getByRole('button', { name: 'Add Antitrust', exact: true }).click(); const who = li('Antitrust').getByRole('group', { name: /^Professor you hope for/ }).getByRole('button'); await who.first().waitFor(); assert.match(await who.nth(1).innerText(), /\d enrolled/);
      const names = (await who.allInnerTexts()).slice(1).map((x) => x.split(',')[0]); assert.ok(names.length > 1); for (const n of names) assert.equal((await li('Antitrust').innerText()).split(n).length, 2, `${n} stands once`); assert.deepEqual(s.problems, []); await s.close();
    }
  },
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
    assert.match(await row('saw').innerText(), /One graded paper/); assert.match(await row('sp').innerText(), /if the professor agrees/, 'Langbein, who gave an exam only, has left: it goes by Brunstad, who allows a paper'); assert.match(await p.locator('.plan-card', { hasText: 'Antitrust' }).innerText(), /Exam only with Klevorick/);
    const bus = p.locator('.plan-card', { hasText: 'Business Organizations' }); assert.match(await bus.innerText(), /\b5\b/); const total = await p.locator('.reqs-units strong').innerText();
    await row('saw').click(); await p.locator('dialog[open]').getByText('Exam only with Klevorick').waitFor(); await p.keyboard.press('Escape');
    await s.goto('s/' + await encodeShare({ kind: 'plan', start: me.profile.start, grad: me.profile.grad, plan, profile: me.profile })); const text = await p.locator('main').innerText();
    assert.match(text, /Business Organizations\s+5\s+units/); assert.match(text, new RegExp(total)); assert.match(text, /Yearlong since 2025, starts in fall/); await s.close();
  },
  async 'how one gets in says what is true of that term: a later fall, a yearlong clinic, a first-year course, and dropping a class'(t) {
    const IRC = 'legal-assistance-immigrant-rights-clinic', halves = t.data.offerings.filter((o) => o.t === t.data.next && o.g.startsWith(IRC)).map((o) => o.crn), state = { ...me, plan: {}, sched: { [t.data.next]: { active: 0, list: [{ name: 'A', picks: halves }] } } };
    for (const width of [1440, 390]) {
      const s = await t.open({ width, height: 900, state }), p = s.page, d = p.locator('dialog[open]').last(); await s.goto('plan');
      await p.locator('.plan-term', { hasText: 'Fall 2027' }).getByRole('button', { name: /^Add a course/ }).click(); await d.getByRole('searchbox').fill('immigrant rights'); const row = (text) => d.locator('li', { has: p.locator('.pick-name', { hasText: text }) });
      const irc = await row(/^Legal Assistance: Immigrant Rights Clinic$/).innerText(); assert.match(irc, /Needs the professor’s permission and an application/); assert.doesNotMatch(irc, /Bidding over/, 'that is about next semester');
      assert.match(await row(/^Worker and Immigrant Rights Advocacy Clinic$/).innerText(), /Yearlong, starts in spring/);
      await s.goto('next/q=immigrant rights'); await p.getByRole('button', { name: 'Legal Assistance: Immigrant Rights Clinic', exact: true }).first().click(); await d.getByText(/Open to JD and LLM students\. .*Not found in the description: hours a week/).waitFor(); await d.getByText(/To apply: “.*submit their CV.*”/).waitFor(); await p.keyboard.press('Escape');
      await s.goto('course/contracts-i'); await p.locator('.course-lede', { hasText: 'assigned by the school' }).waitFor(); assert.match(await p.locator('main').innerText(), /assigned by the school/); assert.doesNotMatch(await p.locator('main').innerText(), /open enrollment/i);
      await s.goto('course/federal-courts'); await p.locator('.course-secs').waitFor(); assert.match(await p.locator('.course-side').innerText(), /graded/); assert.deepEqual(s.problems, []); await s.close();
    }
  },
  async 'back-to-back classes with a walk between them say so, a short class has its start, and two numbers of places stand side by side'(t) {
    const of = (re) => nextOfferings.find((o) => re.test(o.title) && !/advanced/i.test(o.title)), walk = of(/Reentry Clinic/), near = nextOfferings.find((o) => o.g !== walk.g && o.m.length && o.m.some(([d, , b]) => walk.m.some(([e, c]) => d === e && c - b === 10)) && /^Criminal Procedure/.test(o.title)), short = nextOfferings.find((o) => o.m.length > 2 && o.m.some(([, a, b]) => b - a === 50) && /Legal Thought/.test(o.title));
    for (const width of [1440, 390]) { const s = await t.open({ width, height: 900, state: { v: 1, sched: { [next]: { active: 0, list: [{ name: 'A', picks: [walk, near, short].map((o) => o.crn) }, { name: 'B', picks: [] }, { name: 'C', picks: [] }] } } } }), p = s.page; await s.goto();
      const row = p.locator('.classes > li', { hasText: 'Reentry' }); await row.filter({ hasText: /Starts 10 minutes after Criminal Procedure/ }).waitFor(); assert.match(await row.innerText(), /a 10 to 15 minute walk from the Law School/); assert.doesNotMatch(await p.locator('main').innerText(), /Orange St/); assert.equal((await p.locator('.classes').innerText()).match(/minute walk/g).length, 1, 'once');
      await p.waitForLoadState('networkidle'); await p.evaluate(() => document.fonts.ready); await p.waitForTimeout(400); const [, a] = short.m.find(([, x, y]) => y - x === 50), b = p.locator(`[data-key$="/${a}"]`).first(); assert.match(await b.innerText(), /12:10/); assert.ok(await b.evaluate((e) => [...e.children].filter((x) => x.offsetHeight).every((x) => x.getBoundingClientRect().bottom <= e.getBoundingClientRect().bottom + 1)), 'nothing is cut');
      await row.locator('.offer-title').click(); await p.locator('dialog .offer-facts').getByText('4 seats in all. The description says “The clinic may accept up to 6 students.”').waitFor(); assert.deepEqual(s.problems, []); await s.close(); }
  },
};
