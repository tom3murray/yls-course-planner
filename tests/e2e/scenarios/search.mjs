// One search for the whole site: a way in by subject, what is close apart from what matches, and work that no list has.
import { assert, data, stateOf, next } from '../helpers.mjs';
const mine = { v: 1, profile: { start: '202603', grad: '202901' } }, field = (p) => p.locator('main input[type=search]'), D = data;
const all = (p, sel) => p.locator(sel).allInnerTexts().then((l) => l.map((x) => x.trim()));
export default {
  async 'search: a subject to look around in, on Courses and on Professors, and it goes away while something else is typed'(t) {
    for (const width of [1280, 390]) for (const view of ['courses', 'profs']) {
      const s = await t.open({ width, height: 844, state: mine }), p = s.page, pick = p.getByLabel('Interested in'); await s.goto(view); await pick.selectOption('Intellectual property'); assert.equal(await field(p).inputValue(), 'Intellectual property'); assert.equal(await p.evaluate(() => document.querySelector('main input[type=search]') !== document.activeElement), true, 'no keyboard comes up');
      if (view === 'courses') { const l = await all(p, 'article h2'); assert.match(l[0], /^Intellectual Property/); assert.ok(l.some((x) => /Copyright Law/.test(x)), l.join()); }
      await field(p).fill('evidence'); await pick.waitFor({ state: 'hidden' }); await field(p).fill(''); await pick.waitFor(); assert.equal(await pick.locator('option:checked').innerText(), 'Anything'); assert.ok(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth)); assert.deepEqual(s.problems, []); await s.close();
    }
  },
  async 'search: what is only close stands last, under Related, in both lists of courses and where a course is added'(t) {
    for (const view of ['courses', 'next']) { const s = await t.open({ state: mine, height: 3000 }), p = s.page; await s.goto(view); await field(p).fill('ip'); await p.waitForTimeout(600); const l = await all(p, 'article h2, .cpart'), at = l.findIndex((x) => /^Related to “ip”/.test(x)); assert.match(l[0], /^Intellectual Property/, view); if (view === 'courses') assert.ok(at > 0, l.join()); assert.deepEqual(s.problems, []); await s.close(); }
    const s = await t.open({ state: mine }), p = s.page; await s.goto('plan'); await p.getByRole('button', { name: /^Add a course to Fall 2027/ }).first().click(); const d = p.getByRole('dialog'); await d.getByLabel('Search courses').fill('criminal'); await d.getByRole('heading', { name: 'Related to “criminal”' }).waitFor(); assert.deepEqual(s.problems, []); await s.close();
  },
  async 'search: supervised research is added from Courses, and the search leads to the form'(t) {
    for (const width of [1280, 390]) {
      const s = await t.open({ width, height: 844, state: mine }), p = s.page; await s.goto('courses'); await field(p).fill('supervised research'); await p.getByRole('button', { name: /^Add supervised research/ }).click(); const d = p.getByRole('dialog'); await d.getByRole('button', { name: /^Add/ }).last().click(); await p.locator('.toast').getByText(/^Added Supervised research to/).waitFor();
      assert.match(JSON.stringify((await stateOf(p))), /Supervised research/); await p.locator('.toast').getByRole('button', { name: 'Undo' }).click(); assert.doesNotMatch(JSON.stringify([(await stateOf(p)).plan, (await stateOf(p)).prefs]), /Supervised research/); assert.deepEqual(s.problems, []); await s.close();
    }
  },
  async 'add a course: in a fall search what runs in fall comes before what runs only in spring, and what relates to the choices stands first'(t) {
    const ip = D.groups.find((g) => g.title === 'Copyright Law'), s = await t.open({ state: { ...mine, plan: { 202801: [{ g: ip.id, status: 'planned' }] } } }), p = s.page; await s.goto('plan'); await p.getByRole('button', { name: /^Add a course to Fall 2027/ }).first().click(); const d = p.getByRole('dialog');
    await d.getByRole('heading', { name: 'Related to what you chose' }).waitFor(); assert.equal((await all(p, 'dialog h3')).find((x) => !/^Want/.test(x)), 'Related to what you chose'); assert.ok(!(await all(p, 'dialog .pick-name')).includes('Copyright Law'));
    for (const q of ['tax', 'environmental', 'business']) { await d.getByLabel('Search courses').fill(q); await p.waitForTimeout(200); const l = await d.locator('.plan-pick').first().locator('li').evaluateAll((x) => x.map((e) => e.querySelector('.small').textContent)), only = l.map((x) => /^(Once, in \w+|[^,.]*)/.exec(x)?.[0] ?? x).map((x) => /spring/i.test(x) && !/fall/i.test(x)), first = only.indexOf(true); if (first >= 0) assert.ok(only.slice(first).every(Boolean), `${q}: ${only.map((x, i) => [x, l[i].split(',')[0].slice(0, 30)]).join(' | ')}`); }
    assert.deepEqual(s.problems, []); await s.close();
  },
  async 'professors: who teaches stands under a subject, and every one of them once'(t) {
    const s = await t.open({ state: mine, height: 20000 }), p = s.page; await s.goto('profs'); await p.locator('.prof-head').first().waitFor(); const heads = await all(p, '.prof-head'); assert.match(heads[0], /Teaching in /); assert.match(heads.at(-1), /^Not teaching in /); assert.ok(heads.length > 8); const n = heads.slice(0, -1).reduce((m, x) => m + Number(/\d+/.exec(x)[0]), 0); assert.equal(n, D.profs.filter((q) => q.off.some((o) => o.t === next)).length); assert.deepEqual(s.problems, []); await s.close();
  },
};
