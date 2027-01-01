// Work that is not a class in the catalog: found by a search, kept in the term it was added from, its limits said first, and the same total on every page.
import { assert, data, next, nav, mainText, stateOf } from '../helpers.mjs';

const y = +next.slice(0, 4) - (next.endsWith('01') ? 1 : 0), F = (n) => y + n + '03', S = (n) => y + n + 1 + '01', name = (t) => `${t.endsWith('03') ? 'Fall' : 'Spring'} ${t.slice(0, 4)}`;
const first = ['constitutional-law-i', 'contracts-i', 'procedure-i', 'torts-and-regulation-i', 'introduction-to-legal-analysis-and-writing'].map((g) => ({ g }));
const second = { v: 1, profile: { start: F(-1), grad: S(1), joint: false }, plan: { [F(-1)]: first, [S(-1)]: [{ g: 'criminal-law-and-administration' }, { g: 'property' }, { g: 'evidence' }], [F(0)]: [{ g: 'administrative-law' }, { g: 'antitrust' }, { g: 'federal-income-taxation' }] } };
const pane = (p) => p.locator('dialog[open]').last(), find = async (p, q) => { await pane(p).getByRole('searchbox').fill(q); await p.waitForTimeout(200); };

export default {
  async 'a 2L plans a supervised paper: a search finds it, its term is kept, and what is too late is said first'(t) {
    if (data.nextTerm.season !== 'spring') return;
    for (const width of [1440, 390]) {
      const s = await t.open({ state: second, width, height: 844 }), p = s.page; await s.goto('plan'); await p.getByRole('button', { name: `Add a course to ${name(F(1))}` }).click(); await pane(p).locator('.pick-body li').first().waitFor();
      await find(p, 'supervised research'); await pane(p).getByRole('button', { name: 'Add Supervised research' }).click(); const f = p.getByRole('dialog', { name: 'Add research, a journal or other work' }); await f.waitFor();
      assert.equal(await f.getByLabel('Term').inputValue(), F(1)); await f.getByText(/At most 10 units of supervised work/).waitFor();
      await f.getByRole('spinbutton', { name: 'Units' }).fill('7'); await f.getByText(/At most 6 units of supervised research and reading are allowed/).waitFor();
      await f.getByLabel('Counts for').selectOption('saw'); assert.equal(await f.getByLabel('Graded or credit/fail?').isVisible(), false, 'this paper is always graded'); assert.equal(await f.getByRole('spinbutton', { name: 'Units' }).inputValue(), '7', 'a typed number stays'); await f.getByLabel('Counts for').selectOption('sp'); await f.getByText(/Until you decide/).waitFor(); await f.getByLabel('Graded or credit/fail?').selectOption('g'); await f.getByRole('spinbutton', { name: 'Units' }).fill('2'); await f.getByText(/is too late for the first/).waitFor();
      await f.getByLabel('Supervising professor, if you know').fill('Ann Bell'); await f.getByRole('button', { name: 'Add', exact: true }).click(); await p.locator(`[data-term="${F(1)}"]`).getByText('Supervisor: Ann Bell').waitFor();
      assert.deepEqual((await stateOf(p)).plan[F(1)], [{ g: null, custom: 'Supervised research', u: 2, kind: 'research', prof: 'Ann Bell', tag: 'sp', gr: 'g' }]);
    }
  },
  async 'research over two terms, graded or not, is counted as the student says and can be changed on its card'(t) {
    if (data.nextTerm.season !== 'spring') return;
    for (const width of [1440, 390]) {
      const s = await t.open({ state: second, width, height: 844 }), p = s.page; await s.goto('plan'); await p.locator(`[data-f="${next}|own"]`).click(); const f = p.getByRole('dialog', { name: 'Add research, a journal or other work' }), units = f.getByRole('spinbutton');
      await f.getByLabel('Counts for').selectOption('saw'); assert.equal(await units.first().inputValue(), '3'); await f.getByLabel(/^Continue it in/).check(); assert.deepEqual([await units.nth(0).inputValue(), await units.nth(1).inputValue()], ['2', '1']);
      await f.getByLabel('Counts for').selectOption(''); await f.getByLabel('Graded or credit/fail?').selectOption('cf'); await f.getByRole('button', { name: 'Add', exact: true }).click(); const plan = async () => Object.entries((await stateOf(p)).plan).flatMap(([k, l]) => l.filter((e) => e.kind === 'research').map((e) => [k >= next, e.u, e.gr ?? '']));
      await p.locator('.toast', { hasText: /^Added Supervised research to .* and / }).waitFor(); const l = await plan(); assert.equal(l.length, 2); assert.ok(l.every((x) => x[2] === 'cf'));
      await p.locator('.plan-card', { hasText: 'Supervised research' }).first().click(); await pane(p).getByLabel('Graded or credit/fail?').selectOption('g'); await pane(p).getByRole('button', { name: 'Done' }).click(); assert.deepEqual((await plan()).map((x) => x[2]), ['g', 'cf']);
      await s.goto(''); await p.locator('.next-own', { hasText: /^Includes Supervised research \(\d units?\) from My plan\.$/ }).waitFor(); assert.deepEqual(s.problems, []); await s.close();
    }
  },
  async 'a search in Add a course never leaves a match out in silence'(t) {
    const s = await t.open({ state: { ...second, plan: { ...second.plan, [F(1)]: [{ g: 'legal-assistance-immigrant-rights-clinic-seminar' }, { g: 'legal-assistance-immigrant-rights-clinic-fieldwork' }] } } }), p = s.page; await s.goto('plan');
    await p.getByRole('button', { name: new RegExp(`to ${name(S(1))}$`) }).click(); await pane(p).locator('.pick-body li').first().waitFor();
    await find(p, 'immigrant rights'); const text = await pane(p).locator('.pick-body').innerText(); assert.match(text, /Advanced Legal Assistance: Immigrant Rights Clinic/); assert.match(text, /(^|\n)Legal Assistance: Immigrant Rights Clinic/);
    await find(p, 'contracts'); await pane(p).getByText(/First-year class, assigned by the school: .*Contracts I/).waitFor();
    await pane(p).getByRole('button', { name: 'Done' }).click(); await p.getByRole('button', { name: /^Substantial Paper/ }).click(); await pane(p).locator('.pick-body li').first().waitFor(); await pane(p).getByText(/small ones first/).first().waitFor();
    await find(p, 'evidence'); await pane(p).getByText(/Exam only: .*Evidence/).waitFor(); await find(p, 'immigrant rights'); await pane(p).getByText(/The catalog does not say that it has a paper, so ask the professor: .*Immigrant Rights/).waitFor();
  },
  async 'a 3L who lacks one unit in the last term: one unit of research, counted on both pages'(t) {
    const o = data.offerings.filter((x) => x.t === next && !x.hid && x.u && !x.u2 && !x.pair && !x.yl && !x.req.includes('first')), sum = (l) => l.reduce((n, x) => n + x.u, 0), c = []; for (const x of o) if (sum(c) + x.u <= 11 && sum(c) + x.u !== 10 && !c.some((z) => z.g === x.g)) c.push(x); assert.equal(sum(c), 11);
    const state = { v: 1, profile: { start: F(-2), grad: next, joint: false, credit: { units: 71 } }, plan: {}, sched: { [next]: { active: 0, list: [{ name: 'A', picks: c.map((x) => x.crn) }] } } };
    const s = await t.open({ state }), p = s.page; await s.goto('plan'); const col = p.locator(`[data-term="${next}"]`); assert.match(await col.innerText(), /11 units of at least 12/);
    assert.equal(await col.getByRole('link', { name: /^Add 1 or more units/ }).getAttribute('href'), '#/next/units=1');
    await col.getByRole('button', { name: /^Add research or other work/ }).click(); await pane(p).getByRole('spinbutton', { name: 'Units' }).fill('1'); await pane(p).getByRole('button', { name: 'Add', exact: true }).click(); await col.getByText('Supervised research').waitFor();
    assert.match(await col.innerText(), /\n12 units/); await nav(p, ''); assert.match(await mainText(p), /12 units/); assert.doesNotMatch(await mainText(p), /of at least 12/);
  },
};
