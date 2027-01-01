// One search for the whole site: a way in by subject, what is close apart from what matches, and work that no list has.
import { assert, data, stateOf, next } from '../helpers.mjs';
const mine = { v: 1, profile: { start: '202603', grad: '202901' } }, field = (p) => p.locator('main input[type=search]'), D = data;
const all = (p, sel) => p.locator(sel).allInnerTexts().then((l) => l.map((x) => x.trim()));
export default {
  async 'search: a subject to look around in, on both lists of courses, and it stays at hand while something else is typed'(t) {
    for (const width of [1280, 390]) for (const view of ['courses', 'next']) {
      const s = await t.open({ width, height: 844, state: mine }), p = s.page, pick = p.getByLabel('Interested in'); await s.goto(view); await pick.selectOption('Intellectual property'); assert.equal(await field(p).inputValue(), 'Intellectual property'); assert.equal(await p.evaluate(() => document.querySelector('main input[type=search]') !== document.activeElement), true, 'no keyboard comes up');
      if (view === 'courses') { const l = await all(p, 'article h2'); assert.match(l[0], /^Intellectual Property/); assert.ok(l.some((x) => /Copyright Law/.test(x)), l.join()); }
      await field(p).fill('evidence'); await pick.locator('option:checked', { hasText: 'Any topic' }).waitFor({ state: 'attached' }); assert.ok(await pick.isVisible()); await pick.selectOption('Immigration'); assert.equal(await field(p).inputValue(), 'Immigration'); await field(p).fill(''); await pick.locator('option:checked', { hasText: 'Any topic' }).waitFor({ state: 'attached' }); assert.ok(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth)); assert.deepEqual(s.problems, []); await s.close();
    }
  },
  async 'search: a question leads to the page that answers it, and a 1L reads that clinics are open to them'(t) {
    for (const width of [1280, 390]) for (const view of ['courses', 'next']) {
      const s = await t.open({ width, height: 844, state: mine }), p = s.page, card = p.locator('.cpeople a'); await s.goto(view);
      for (const [q, href] of [['when can i add classes', '#/bid'], ['what happens if i am waitlisted', '#/bid/wait'], ['can a 1l do a clinic', '#/bid/clinic'], ['take-home', '#/next/work=exam'], ['1L requirements', '#/plan'], ['new york bar', 'https://law.yale.edu/about-yale-law-school/offices-services/registrar/transcripts-verification-and-bar-forms']]) { await field(p).fill(q); await p.locator(`.cpeople a[href="${href}"]`).waitFor(); assert.equal(await card.count(), 1); }
      await field(p).fill('study abroad'); await p.getByRole('button', { name: /^Add a term away/ }).waitFor(); await field(p).fill('evidence'); await p.locator('.cpeople').waitFor({ state: 'hidden' });
      await field(p).fill('can a 1l do a clinic'); await card.click(); await p.getByRole('heading', { level: 1, name: 'Bidding and add/drop' }).waitFor(); await p.waitForFunction(() => document.activeElement.textContent === 'If you want a clinic'); assert.ok(await p.evaluate(() => { const y = document.activeElement.getBoundingClientRect().top; return y >= 0 && y < innerHeight; })); assert.ok(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth)); assert.deepEqual(s.problems, []); await s.close();
    }
    const s = await t.open({ state: mine }), p = s.page; await s.goto('next/part=clinic'); if (/Spring/.test(await p.locator('h1').innerText())) await p.locator('.cpeople', { hasText: 'First-year students can begin clinics in spring' }).waitFor(); await s.close();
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
  async 'professors: every subject names who teaches it before anything is typed, and leads to them and back'(t) {
    for (const width of [1366, 390]) {
      const s = await t.open({ width, height: 844, state: mine }), p = s.page; await s.goto('profs'); const rows = p.locator('.prof-index a'); await rows.first().waitFor(); const l = await rows.allInnerTexts(); assert.ok(l.length > 15, l.join()); assert.match(l.at(-1), new RegExp(`^Everyone\\s+All ${D.profs.length} professors`)); assert.equal(await p.getByRole('heading', { name: 'My professors' }).count(), 0, 'no classes yet');
      const ip = rows.filter({ hasText: 'Intellectual property' }), named = (await ip.locator('span').innerText()).split(/, | and /)[0]; await ip.click(); await p.getByRole('heading', { level: 1, name: 'Intellectual property' }).waitFor(); assert.ok(await p.locator('.prof-row h3', { hasText: named }).first().isVisible(), named); assert.ok(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
      await p.locator('a.back').click(); await p.getByRole('heading', { level: 1, name: 'Professors' }).waitFor(); await rows.last().click(); await p.getByRole('heading', { level: 1, name: 'All professors' }).waitFor(); const order = p.getByLabel('Order'); assert.equal(await order.inputValue(), 'name'); await p.waitForFunction((n) => document.querySelectorAll('.prof-row h3 a').length === n, D.profs.length); // every one of them, once
      const sizes = () => p.locator('.prof-row').evaluateAll((x) => x.slice(0, 5).map((e) => Math.max(...[...e.querySelectorAll('.prof-n b')].map((b) => +b.textContent)))); await order.selectOption('big'); const big = await sizes(); assert.deepEqual(big, [...big].sort((a, b) => b - a)); assert.ok(big[0] > 90); assert.deepEqual(s.problems, []); await s.close();
    }
  },
  async 'professors: my own stand on top, with what they are likely to teach later, and a class of next semester is added from the page of its professor'(t) {
    const o = D.offerings.find((x) => x.t === next && x.g === 'evidence'), state = { ...mine, sched: { [next]: { active: 0, list: [{ name: 'A', picks: [o.crn] }] } }, plan: { 202703: [{ g: 'federal-courts', prof: 'Akhil Reed Amar' }] } };
    for (const width of [1366, 390]) {
      const s = await t.open({ width, height: 844, state }), p = s.page; await s.goto('profs'); await p.getByRole('heading', { name: 'My professors' }).waitFor(); assert.deepEqual(await all(p, '.prof-row h3 a'), [o.prof[0], 'Akhil Reed Amar']); assert.match(await p.locator('.prof-row').first().innerText(), /Spring 2028: Evidence/);
      await p.locator('.prof-row h3 a').first().click(); const box = p.locator('.prof-next'), picks = async () => (await stateOf(p)).sched[next].list[0].picks; await box.getByRole('button', { name: /^Remove Evidence/ }).press('Enter'); assert.deepEqual(await picks(), []); await box.getByRole('button', { name: /^Add Evidence/ }).waitFor(); assert.match(await p.evaluate(() => document.activeElement.textContent), /^Add/, 'the keyboard keeps its place'); await p.keyboard.press('Enter'); await box.getByRole('button', { name: /^Remove Evidence/ }).waitFor(); assert.deepEqual(await picks(), [o.crn]); assert.deepEqual(s.problems, []); await s.close();
    }
  },
  async 'search: the button under the filters, the kinds of course and the list have the same numbers'(t) {
    const num = (x) => +/\d+/.exec(x)[0]; for (const width of [1280, 390]) for (const [view, q] of [['courses', 'criminal justice'], ['courses', 'climate'], ['next', 'housing']]) {
      const s = await t.open({ width, height: 3000, state: mine }), p = s.page; await s.goto(view); await field(p).fill(q); await p.waitForTimeout(600); await p.waitForFunction(() => !/\+/.test(document.querySelector('.ckinds').textContent));
      const kinds = p.locator('.ckinds button'), n = (await kinds.allInnerTexts()).map((x) => num(x.replace(/\D*$/, ''))); assert.equal(n[0], n[1] + n[2] + n[3], `${q} ${n}`);
      for (const i of [1, 2]) { await kinds.nth(i).click(); await p.waitForTimeout(150); await p.getByRole('button', { name: /^Filters/ }).click(); const done = p.locator('.cdone'); assert.equal(num(await done.textContent()), n[i], `${q} ${view}`); width < 400 ? await done.click() : await p.getByRole('button', { name: /^Filters/ }).click(); assert.equal(await p.locator('article.crow').count(), n[0], 'the others stand below, and none is lost'); }
      assert.deepEqual(s.problems, []); await s.close();
    }
  },
  async 'search: what is listed says why, and no exam means none, also where a course is added'(t) {
    const s = await t.open({ state: mine, height: 3000 }), p = s.page; await s.goto('courses'); await field(p).fill('climate'); await p.locator('.crow', { hasText: 'Environmental Justice Policy Lab' }).locator('.cwhy strong').first().waitFor();
    await field(p).fill('clerkship'); await p.locator('.crow', { hasText: 'Administrative Law' }).getByText('Often advised before a clerkship').waitFor();
    await s.goto('next'); await field(p).fill('no exam'); await p.waitForTimeout(600); const l = await p.locator('article.crow').allTextContents(); assert.ok(l.length > 10 && l.every((x) => !/exam/i.test(x.replace(/no exam or paper|exam or paper/gi, ''))));
    await s.goto('plan'); await p.getByRole('button', { name: /^Add a course to Fall 2027/ }).first().click(); const d = p.getByRole('dialog'); await d.getByLabel('Search courses').fill('no exam'); await p.waitForTimeout(600);
    const m = await d.locator('.plan-pick li').allInnerTexts(); assert.ok(m.length > 10); for (const x of m) assert.doesNotMatch(x.replace(/exam or paper/gi, ''), /\bexam\b/i); assert.deepEqual(s.problems, []); await s.close();
  },
  async 'filters: credit/fail and what is not offered regularly are choices of a group, and a link keeps them'(t) {
    for (const [view, width] of [['next', 1280], ['courses', 390]]) {
      const s = await t.open({ state: mine, width, height: 844 }), p = s.page; await s.goto(view); await p.getByRole('button', { name: 'Filters', exact: true }).click(); const cf = p.getByRole('button', { name: /^Credit\/fail/ }), n = /\d+/.exec(await cf.innerText())[0]; await cf.click(); await p.waitForFunction((x) => document.querySelector('.ckinds .cnum').textContent === x, n);
      if (view === 'courses') { const reg = p.getByRole('button', { name: /^Regularly/ }); await reg.click(); await p.getByRole('button', { name: /^Not regularly/ }).click(); assert.equal(await reg.getAttribute('aria-pressed'), 'false', 'one or the other'); await p.locator('.cdone').click(); }
      await p.waitForTimeout(200); assert.match(p.url(), view === 'next' ? /work=cf/ : /when=rare.*work=cf|work=cf.*when=rare/); await p.reload(); await t.ready(p); const rows = await p.locator('article.crow').allTextContents(); assert.ok(rows.length > 3); for (const x of rows) assert.match(x, /credit\/fail/i); assert.deepEqual(s.problems, []); await s.close();
    }
  },
  async 'another class at this time: a thin list says how many fit and leads to all that fit the schedule'(t) {
    const o = D.offerings.find((x) => x.t === next && x.en === 'open' && x.m.length === 1 && x.m[0][0] === 5), sched = { [next]: { active: 0, list: [{ name: 'A', picks: [o.crn] }, { name: 'B', picks: [] }, { name: 'C', picks: [] }] } };
    for (const width of [1280, 390]) { const s = await t.open({ width, height: 844, state: { ...mine, sched } }), p = s.page; await s.goto('next/at-' + o.crn); const n = await p.locator('article.crow').count(), line = p.locator('.cthin'); assert.match(await line.innerText(), new RegExp(`^(Only ${n} |No class)`));
      const all = /all (\d+)/.exec(await line.innerText())[1]; await line.getByRole('link').click(); await t.ready(p); assert.equal(await p.locator('.ckinds .cnum').first().innerText(), all); assert.match(await p.locator('.cchips').innerText(), /Fits my schedule/); assert.equal(await line.isVisible(), false); assert.deepEqual(s.problems, []); await s.close(); }
  },
  async 'search: a list that only keeps what fits says which classes the 16 units leave out, and why nothing is left'(t) {
    const all = data.byTerm.get(next).filter((o) => !o.hid && o.en === 'open' && o.u === 4 && !o.u2 && o.m.length), picks = []; for (const o of all) if (picks.length < 4 && !picks.some((x) => x.g === o.g || x.m.some((a) => o.m.some((b) => a[0] === b[0] && a[1] < b[2] && b[1] < a[2])))) picks.push(o);
    const s = await t.open({ state: { ...mine, sched: { [next]: { active: 0, list: [{ name: 'A', picks: picks.map((o) => o.crn) }, { name: 'B', picks: [] }, { name: 'C', picks: [] }] } } } }), p = s.page; await s.goto('next/fit'); await p.getByText(/^Not shown: \d+ classes that would take you over 16 units/).waitFor();
    await s.goto('next'); await field(p).fill('clinic'); await p.getByRole('button', { name: /^Filters/ }).click(); await p.getByLabel(/^Fits my schedule/).check(); await p.getByText('Nothing in').waitFor(); assert.match(await p.locator('.cleft').innerText(), /^Not shown: \d+ classes that .*over 16 units.* that clash(es)? with your schedule/); assert.deepEqual(s.problems, []); await s.close();
  },
};
