import { lineOf, otherHalf } from '../../../site/js/lib/filters.js';
import { readFile } from 'node:fs/promises';
import { assert, seeded, sample, next, nextOfferings, data, stateOf, mainText, nav } from '../helpers.mjs';
import { fullName } from '../../../site/js/lib/planops.js';
import { meets, units, termLabel, ENROLL } from '../../../site/js/lib/format.js';

const sizes = JSON.parse(await readFile(new URL('../../../site/data/enrollment.json', import.meta.url), 'utf8')).terms; // term -> crn -> [enrolled, seats]

// Next semester's courses live in its active schedule, the other terms' in the plan.
const byTerm = async (page) => { const s = await stateOf(page), x = s.sched[next]; return { ...s.plan, [next]: s.plan[next] ?? (x?.list[x.active].picks ?? []).map((crn) => ({ crn, g: data.offering.get(`${next}-${crn}`)?.g })) }; };
// A closed dialog steps back in the history a moment later. A reload started before that would be canceled.
const closed = async (page) => { await page.waitForFunction(() => !document.querySelector('dialog[open]') && !history.state?.dlg); await page.waitForTimeout(100); };
const titles = (list) => (list ?? []).map((e) => e.g);

// A plan saved by an older version: courses marked with one of four words, and no order.
const OLD = { v: 1, profile: { start: '202603', grad: '202901', joint: false }, interest: { evidence: 'maybe', antitrust: 'must', 'family-law': 'no', 'business-organizations': 'want' }, notes: {}, sched: {}, bids: {}, plan: {}, plans: { active: 0, list: [{ name: 'My plan', plan: null }] }, prefs: {} };
const room = (s) => s.page.getByRole('region', { name: 'Want to take', exact: true }), onList = (s) => room(s).locator('strong').allInnerTexts();

export default {
  async 'what was only planned for a term is asked once, with one press each, and counts only after Yes'(t) {
    const l = data.offerings.filter((o) => o.t === '202603' && !o.hid && o.u === 3 && !/clinic|fieldwork/i.test(o.title)).slice(0, 2), ask = [...l.map((o) => ({ g: o.g, crn: o.crn, ask: 1 })), { g: null, custom: 'A paper on tax', kind: 'research', u: 2, ask: 1 }];
    for (const width of [390, 1280]) { const s = await t.open({ width, height: 844, state: { v: 1, profile: { start: '202503', grad: '202801' }, plan: { 202603: ask }, sched: { 202603: { active: 0, done: 1, list: [{ name: 'A', picks: [] }] } } } }), p = s.page; await s.goto('plan');
      const col = p.locator('[data-term="202603"]'), yes = (x) => col.getByRole('button', { name: `Yes, ${x}` }), no = (x) => col.getByRole('button', { name: `No, not ${x}` }), rec = async () => (await stateOf(p)).plan['202603']?.filter((e) => !e.ask).map((e) => e.g ?? e.custom) ?? [];
      await col.getByText('You planned these for Fall 2026. Which did you take? They count once you answer.').waitFor(); assert.equal(await col.locator('.plan-card:visible').count(), 0); assert.deepEqual(await rec(), []);
      if (process.env.SHOT) await col.screenshot({ path: `${process.env.SHOT}ask${width}.png` }); await col.getByRole('button', { name: 'All of them' }).click(); await col.locator('.plan-asked').waitFor({ state: 'detached' }); assert.equal((await rec()).length, 3); await p.getByRole('button', { name: 'Undo', exact: true }).first().click(); await yes('A paper on tax').waitFor(); assert.deepEqual(await rec(), []);
      await yes('A paper on tax').click(); await col.locator('.plan-card', { hasText: 'A paper on tax' }).waitFor(); assert.deepEqual(await rec(), ['A paper on tax']);
      const [a, b] = l.map((o) => data.group.get(o.g).title); await no(a).click(); await no(a).waitFor({ state: 'detached' }); await p.getByRole('button', { name: 'Keep in Want to take' }).click(); await room(s).getByText(a).first().waitFor(); await col.getByText('You planned this for Fall 2026. Did you take it?').waitFor();
      await no(b).click(); await col.locator('.plan-asked').waitFor({ state: 'detached' }); await p.getByRole('button', { name: 'Undo', exact: true }).first().click(); await yes(b).waitFor(); await p.reload(); await yes(b).waitFor(); assert.deepEqual(await rec(), ['A paper on tax']);
      const said = new RegExp(`${b.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}[^]*Planned, not confirmed`); assert.doesNotMatch(await col.innerText(), /not confirmed/); await p.emulateMedia({ media: 'print' }); assert.match(await col.innerText(), said, 'on paper'); assert.equal(await col.getByRole('button', { name: /^Yes/ }).count(), 0); await p.emulateMedia({ media: 'screen' });
      const url = await p.evaluate(async () => { const { encodeShare } = await import('./js/lib/share.js'), s = JSON.parse(localStorage.getItem('yls-planner.v1')); return encodeShare({ kind: 'plan', start: s.profile.start, grad: s.profile.grad, plan: s.plan, on: '2027-01-02' }); }); await s.goto('s/' + url); const there = p.locator('.shared-terms section.panel', { hasText: 'Fall 2026' }); await there.waitFor(); assert.match(await there.innerText(), /^Fall 2026\s*2 units/); assert.match(await there.innerText(), said, 'in a shared plan'); }
  },
  async 'two schedules of a semester that is over: nothing counts unasked, and one press says which it was'(t) {
    const l = data.offerings.filter((o) => o.t === '202603' && !o.hid && o.u === 3 && !o.u2 && !o.pair && !/clinic|fieldwork/i.test(o.title)).filter((o, i, a) => a.findIndex((x) => x.g === o.g) === i), crns = l.slice(0, 5).map((o) => o.crn);
    for (const width of [1280, 390]) {
      const s = await t.open({ width, height: 844, state: { v: 1, profile: { start: '202503', grad: '202801' }, plan: {}, sched: { 202603: { active: 1, list: [{ name: 'A', picks: crns.slice(0, 3) }, { name: 'B', picks: crns.slice(2) }] } } } }), p = s.page; await s.goto('');
      const line = p.locator('.turn-line.is-new'); await line.getByRole('link', { name: 'Confirm your Fall 2026 classes' }).waitFor(); if (process.env.SHOT) await p.screenshot({ path: `${process.env.SHOT}turn${width}.png` }); await line.getByRole('link', { name: 'Confirm your Fall 2026 classes' }).click();
      const col = p.locator('[data-term="202603"]'), rec = async () => ((await stateOf(p)).plan['202603'] ?? []).filter((e) => !e.ask).map((e) => e.crn).sort(), ask = col.locator('.plan-asked'); await ask.waitFor(); await ask.scrollIntoViewIfNeeded(); assert.deepEqual(await rec(), []); assert.equal(await ask.locator('li').count(), 5); assert.deepEqual(await ask.locator('.row .btn').allInnerTexts(), ['All of Schedule B', 'All of Schedule A']);
      if (process.env.SHOT) await col.screenshot({ path: `${process.env.SHOT}which${width}.png` }); assert.ok(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
      await ask.getByRole('button', { name: 'All of Schedule A, in Fall 2026' }).click(); await ask.waitFor({ state: 'detached' }); assert.deepEqual(await rec(), crns.slice(0, 3).sort()); await p.getByRole('button', { name: 'Undo', exact: true }).first().click(); await ask.waitFor(); assert.deepEqual(await rec(), []); assert.equal(await ask.locator('li').count(), 5); assert.deepEqual(s.problems, []);
    }
  },
  async 'the page of a past semester has the units of My plan, and a waitlisted class counts only once the student says so'(t) {
    const [a, b] = data.offerings.filter((o) => o.t === '202603' && !o.hid && o.u === 3 && !o.u2 && !o.pair && !/clinic|fieldwork/i.test(o.title)), s = await t.open({ state: { v: 1, profile: { start: '202503', grad: '202801' }, plan: {}, sched: { 202603: { active: 0, list: [{ name: 'A', picks: [a.crn, b.crn] }] } }, bids: { 202603: { status: { [a.crn]: 'in', [b.crn]: 'wait' } } } } }), p = s.page;
    const col = p.locator('[data-term="202603"]'), same = async (n) => { await nav(p, 'plan'); assert.match(await col.locator('.plan-sum').textContent(), new RegExp(`^${n} units`)); await nav(p, 'term/202603'); assert.equal(await p.locator('.next-sum').innerText(), `${n} units`); return p.locator('.turn-line').innerText(); };
    await s.goto('plan'); assert.match(await same(3), /^Waitlisted when add\/drop ended: /); await nav(p, 'plan'); await col.getByRole('button', { name: /^Yes, / }).click(); assert.doesNotMatch(await same(6), /Waitlisted/); assert.equal(await p.locator('.week-block.is-wait').count(), 0);
  },
  async 'without any class sizes no heading and no order speaks of them'(t) {
    const s = await t.open({ width: 1280, height: 900 }), p = s.page; await p.route('**/data/enrollment.json', (r) => r.fulfill({ contentType: 'application/json', body: '{}' })); await s.goto('courses'); await p.locator('.crow').first().waitFor();
    assert.deepEqual(await p.locator('.csort option').allTextContents(), ['Most often offered first', 'Name']); assert.match(await p.locator('.cpart').first().innerText(), /^Classes that ran every or most years/); assert.doesNotMatch(await p.locator('main').innerText(), /Most taken|students a year|Class sizes here stop/);
    const size = p.locator('#course-filters legend', { hasText: /^Class size/ }); for (const view of ['courses', 'next']) { await nav(p, view); await p.getByRole('button', { name: /^Filters/ }).click(); await p.locator('#course-filters legend').first().waitFor(); assert.equal(await size.count(), 0, view); } assert.doesNotMatch(await p.locator('main').innerText(), /past enrollment/i);
  },
  async 'on a phone the units of a class stand on one line beside a class with a choice of units'(t) {
    const l = nextOfferings.filter((o) => !o.hid && o.m.length && !o.pair && !o.req.includes('first')), u2 = l.find((o) => o.u2), o = l.find((x) => !x.u2 && x.u === 3 && x.g !== u2.g), s = await t.open({ width: 390, height: 844, state: { v: 1, sched: { [next]: { active: 0, list: [{ name: 'A', picks: [u2.crn, o.crn] }] } } } }), p = s.page; await s.goto('');
    const u = p.locator('.classes li', { hasText: o.title }).locator('.classes-u'); await u.waitFor(); assert.ok(await u.evaluate((e) => e.getBoundingClientRect().height < 30), await u.innerText());
  },
  async 'the terms of a course just added stand above the foot of the window'(t) {
    for (const [width, height] of [[390, 844], [1280, 700]]) { const s = await t.open({ width, height, state: { v: 1, profile: { start: '202603', grad: '202901' }, plan: {}, sched: {} } }), p = s.page; await s.goto('plan'); await p.locator('[data-f="req|pr"]').click(); const d = p.locator('dialog[open]'), add = d.locator('.pick-body [data-add]'); await add.nth(5).waitFor();
      for (const n of [2, 4]) { const b = add.nth(n), name = (await b.getAttribute('aria-label')).slice(4); await b.evaluate((e) => { const box = e.closest('dialog'); box.scrollTop += e.getBoundingClientRect().bottom + 4 - box.querySelector('.plan-pickfoot').getBoundingClientRect().top; }); // the lowest place where it can be pressed
        await b.click(); const when = d.getByRole('group', { name: `When to take ${name}`, exact: true }); await when.waitFor(); const [low, foot] = [await when.evaluate((e) => e.getBoundingClientRect().bottom), await d.locator('.plan-pickfoot').evaluate((e) => e.getBoundingClientRect().top)]; assert.ok(low <= foot + 1, `${name} at ${width}: ${low} of ${foot}`); await p.waitForTimeout(650); } }
  },
  async 'a print of a term at another law school says what to settle before it'(t) {
    const s = await t.open({ state: { v: 1, profile: { start: '202603', grad: '202901' }, plan: { 202803: [{ g: null, custom: 'Semester in Chicago', kind: 'visit', u: 12 }] }, sched: {} } }), p = s.page; await s.goto('plan'); await p.emulateMedia({ media: 'print' });
    assert.match(await p.locator('.sheet-reqs').innerText(), /Before Fall 2028, get the dean’s permission[^.]*ask the registrar whether your first paper keeps its date and how the units are graded\./);
  },
  async 'three year plan: add, move, undo and remove a course'(t) {
    const s = await t.open();
    await s.goto('plan');
    await s.page.getByRole('button', { name: /^1L/ }).first().click();
    await s.page.getByRole('button', { name: 'Add a course to Fall 2027' }).click();
    const dlg = s.page.getByRole('dialog');
    await dlg.getByRole('searchbox', { name: 'Search courses' }).fill('corporate taxation');
    await dlg.getByRole('button', { name: 'Add Corporate Taxation', exact: true }).click();
    await dlg.getByRole('button', { name: 'Done' }).click();
    const g = 'corporate-taxation', fall = s.page.getByRole('region', { name: 'Fall 2027' }), openCard = () => fall.getByRole('button', { name: /^Corporate Taxation/ }).click();
    assert.ok(titles((await byTerm(s.page))['202703']).includes(g), 'added to fall 2027');
    await openCard();
    await s.page.getByRole('dialog').getByRole('button', { name: /Spring 2028/ }).click(); await s.page.getByRole('button', { name: 'Done' }).click(); await closed(s.page);
    assert.match(await s.page.evaluate(() => document.activeElement.textContent), /Corporate Taxation/, 'focus follows the moved card');
    let p = await byTerm(s.page);
    assert.ok(titles(p['202801']).includes(g) && !titles(p['202703']).includes(g), 'moved to spring 2028');
    await s.page.locator('.toast').getByRole('button', { name: 'Undo' }).last().click();
    p = await byTerm(s.page);
    assert.ok(titles(p['202703']).includes(g) && !titles(p['202801']).includes(g), 'undo moves it back');
    await openCard();
    await s.page.getByRole('dialog').getByRole('button', { name: 'Remove' }).click();
    assert.ok(!titles((await byTerm(s.page))['202703']).includes(g), 'removed');
    await closed(s.page); await s.page.reload(); await t.ready(s.page);
    assert.ok(!titles((await byTerm(s.page))['202703']).includes(g), 'removal survives reload');
  },
  async 'next semester on the plan is the schedule, and is edited there'(t) {
    const { a } = sample(), s = await t.open({ state: { v: 1, profile: { start: '202603', grad: '202901' } } });
    await s.goto('plan');
    const spring = s.page.getByRole('region', { name: data.nextTerm.label });
    await spring.getByRole('link', { name: `Make your ${data.nextTerm.label} schedule` }).click(); await s.page.waitForFunction(() => location.hash === '#/'); await t.ready(s.page);
    await nav(s.page, 'next'); await s.page.getByRole('searchbox', { name: 'Search classes' }).fill(a.title);
    await s.page.locator(`article[data-id="${a.id}"]`).getByRole('button', { name: /^Add .* to my schedule/ }).click();
    await nav(s.page, 'plan');
    assert.ok((await spring.innerText()).includes(a.title), 'the board shows what is on the schedule'); assert.ok(titles((await byTerm(s.page))[next]).includes(a.g));
    // there and back: to the classes, over to the week, and home to the same term
    await spring.getByRole('link', { name: new RegExp(`^Add a course to ${data.nextTerm.label}`) }).click(); await s.page.waitForFunction(() => location.hash.startsWith('#/next')); await t.ready(s.page); const back = s.page.getByRole('link', { name: 'Back to My plan' }); await back.waitFor();
    // it opens the whole list, also when the last visit ended in a search; and the order says that one's own classes stand first
    const box = s.page.locator('main input[type=search]'); await box.fill('land use'); await nav(s.page, 'plan'); await spring.getByRole('link', { name: /^Add a course to/ }).click(); await s.page.waitForFunction(() => location.hash === '#/next'); await t.ready(s.page); assert.equal(await box.inputValue(), '');
    assert.equal(await s.page.locator('.csort option:checked').textContent(), 'My classes, then largest'); await back.waitFor();
    await nav(s.page, ''); await back.click(); await spring.getByRole('link', { name: 'See my schedule' }).waitFor(); await s.page.waitForFunction(() => document.activeElement?.closest('.plan-term.next')); assert.equal(await s.page.locator('.plan-back').count(), 0);
    await nav(s.page, 'next'); assert.equal(await back.count(), 0, 'only after a trip from My plan');
  },
  async 'a requirement asks which course, not when: it goes on Want to take, and its row then offers the semester and the year'(t) {
    for (const [width, height] of [[1280, 800], [390, 844]]) {
      const s = await t.open({ width, height, state: { v: 1, profile: { start: '202603', grad: '202901' } } }); await s.goto('plan');
      const reqs = s.page.getByRole('region', { name: 'Degree requirements' }), dlg = s.page.getByRole('dialog'), row = (n) => reqs.getByRole('button', { name: n });
      if (width < 700) assert.equal(await row('Degree requirements').getAttribute('aria-expanded'), 'true', 'nothing is planned yet, so the list is open');
      await row(/^Criminal Law Now or later/).click(); await dlg.getByRole('heading', { name: `${data.nextTerm.label} classes` }).waitFor(); await dlg.getByRole('button', { name: 'Take it in a later term' }).click(); await dlg.getByRole('heading', { name: 'Ran every or most years' }).waitFor();
      assert.doesNotMatch(await dlg.innerText(), /When will you/); assert.equal(await dlg.getByRole('button', { name: /^(Fall|Spring) 20/ }).count(), 0, 'no term to choose');
      await dlg.getByRole('button', { name: 'Add Criminal Law and Administration' }).click(); await dlg.getByText('Chosen, but not in a term yet').waitFor(); assert.equal(await dlg.locator('.pick-total .icon').count(), 0, 'no tick before it has a term'); const chips = await dlg.getByRole('group', { name: 'When to take Criminal Law and Administration' }).getByRole('button').allInnerTexts(); assert.equal(chips[0], 'No term yet'); assert.deepEqual(chips.slice(-4), ['Fall 2027', 'Spring 2028', 'Fall 2028', 'Spring 2029'], 'every term, one press'); await dlg.getByRole('button', { name: 'Done' }).click(); await closed(s.page);
      let x = await stateOf(s.page); assert.equal(x.interest['criminal-law-and-administration'], 'want'); assert.equal(x.prefs.season['criminal-law-and-administration'], 'either'); assert.ok(!Object.values(x.plan).some((l) => l.some((e) => /criminal/.test(e.g))), 'no term is chosen');
      const crim = row(/^Criminal Law Want to take: Criminal Law and Administration\. Not in a term yet/); await crim.waitFor(); assert.ok(await crim.evaluate((e) => e === document.activeElement), 'the focus is back on the line'); assert.ok(await crim.evaluate((e) => { const r = e.getBoundingClientRect(); return r.top >= 0 && r.bottom <= innerHeight; }), 'on the screen');
      assert.match(await reqs.innerText(), /17 of 83 units/, 'no units are counted'); assert.equal(await crim.getAttribute('data-s'), 'short', 'without a term it is still open');
      await row(/^Experiential units/).click(); const rare = dlg.locator('summary', { hasText: /^Ran less often, or newly listed \(\d+\)/ }); await rare.waitFor(); assert.equal(await rare.locator('..').getAttribute('open'), null);
      await dlg.getByRole('searchbox').fill('housing clinic'); await dlg.getByRole('button', { name: 'Add Housing Clinic', exact: true }).click(); x = await stateOf(s.page); assert.deepEqual(x.prefs.room.slice(1).map((e) => e.g), ['housing-clinic-seminar', 'housing-clinic-fieldwork'], 'both halves');
      await dlg.getByRole('searchbox').fill(''); await dlg.getByRole('button', { name: 'Add Trial Practice', exact: true }).click(); await dlg.getByText('Chosen, but not in a term yet').waitFor(); await dlg.getByRole('button', { name: 'Done' }).click(); await closed(s.page); await row(/^Experiential units Want to take: 2 courses\. Not in a term yet/).click();
      const when = dlg.getByRole('group', { name: 'When to take Trial Practice' }); await when.getByRole('button', { name: 'Spring 2028' }).click(); x = await stateOf(s.page); assert.ok(x.plan['202801'].some((e) => e.g === 'trial-practice') && !x.interest['trial-practice'], 'one press gives it a year'); await dlg.getByText('In Spring 2028').waitFor(); await when.getByRole('button', { name: 'No term yet' }).click(); x = await stateOf(s.page); assert.ok(x.interest['trial-practice'], 'back on the list'); assert.ok(!x.plan['202801']?.length);
      await dlg.getByRole('button', { name: 'Remove Trial Practice', exact: true }).click(); assert.match(await dlg.innerText(), /Still needed: 2 more units/);
      await dlg.getByRole('button', { name: 'Done' }).click(); await closed(s.page); await row(/^Experiential units Want to take: Housing Clinic\. 2 more units needed/).waitFor();
    }
  },
  async 'a surer paper takes over, its late terms say why, and the older course stays'(t) {
    for (const width of [1280, 390]) {
      const s = await t.open({ width, height: 844, state: { v: 1, profile: { start: '202603', grad: '202901' }, plan: { 202703: [{ g: 'criminal-procedure-adjudication', tag: 'saw' }] } } }), p = s.page, dlg = p.locator('dialog[open]'), row = (k) => p.locator(`[data-f="req|${k}"]`); await s.goto('plan'); if (width < 700) await p.locator('.reqs-peek').click();
      assert.match(await row('saw').innerText(), /Criminal Procedure: Adjudication may count/); assert.doesNotMatch(await row('sp').innerText(), /Spring 2029/, 'a paper that may not count moves no date'); await p.getByText('Finish one of your two papers by August 1, 2028, the other by the end of Spring 2029. Criminal Procedure: Adjudication is not certain to be the first.').filter({ visible: true }).waitFor(); await row('saw').click(); await dlg.getByRole('button', { name: 'Find a surer course' }).click(); await dlg.getByRole('button', { name: 'Add A paper without a course' }).click();
      const when = dlg.getByRole('group', { name: 'When to take a paper without a course' }); assert.deepEqual(await when.getByRole('button').allInnerTexts(), ['No term yet', 'Spring 2027', 'Fall 2027', 'Spring 2028']); await when.getByText('Fall 2028 and Spring 2029 come too late for your first paper. One of the two is due by August 1, 2028.').waitFor(); await dlg.getByText('Choose a term, and your new choice counts').waitFor();
      await when.getByRole('button', { name: 'Spring 2028' }).click(); await dlg.getByText('Planned, if the professor agrees').waitFor(); assert.equal(await dlg.locator('.pick-total .icon').count(), 0); assert.match(await dlg.locator('.reqs-list li', { hasText: 'Adjudication' }).innerText(), /Stays in your plan\. A surer paper counts instead/);
      await dlg.getByRole('button', { name: 'Done' }).click(); await closed(p); assert.match(await row('saw').innerText(), /Planned, if the professor agrees/); assert.equal((await stateOf(p)).plan['202703'].length, 1); assert.equal(await p.getByText(/change its mark|Only one Supervised/).count(), 0); assert.deepEqual(s.problems, []); await s.close();
    }
  },
  async 'in a requirement Enter adds nothing, and a course counts for what the student asked'(t) {
    const s = await t.open({ state: { v: 1, profile: { start: '202603', grad: '202901' } } }), p = s.page, dlg = p.locator('dialog[open]'), row = (k) => p.locator(`[data-f="req|${k}"]`), q = dlg.getByRole('searchbox'); await s.goto('plan'); await row('exp').click();
    await q.fill('criminal'); await p.keyboard.press('Enter'); assert.ok(!Object.keys((await stateOf(p)).interest ?? {}).length); assert.ok(await dlg.locator('.pick-body .pick-name').first().evaluate((e) => e === document.activeElement), 'the first result has the focus');
    await q.fill('prosecution externship'); await dlg.getByText('Counts here or for professional responsibility, not both').waitFor(); await dlg.locator('[data-add]').first().click(); await dlg.getByText('Still needed: 3 more units').waitFor(); await dlg.getByRole('button', { name: 'Done' }).click(); await closed(p); assert.match(await row('exp').innerText(), /Want to take: Prosecution Externship/); assert.match(await row('pr').innerText(), /One ethics course/);
    await row('pr').click(); await q.fill('prosecution externship'); await dlg.getByRole('button', { name: 'Count Prosecution Externship and Instruction here' }).click(); await dlg.getByText('Chosen, but not in a term yet').waitFor(); await dlg.getByRole('button', { name: 'Done' }).click(); await closed(p); assert.match(await row('pr').innerText(), /Want to take: Prosecution/); assert.match(await row('exp').innerText(), /6 more units/);
  },
  async 'graded units of the second term: what is added goes on the schedule, and every page counts the same'(t) {
    const of = (x) => data.byTerm.get(next).find((o) => o.g === x), admin = of('administrative-law'), evidence = of('evidence');
    for (const width of [1280, 390]) {
      const s = await t.open({ width, height: 844, state: { v: 1, profile: { start: '202603', grad: '202901' }, sched: { [next]: { active: 0, list: [{ name: 'A', picks: [admin.crn] }] } }, plan: { 202801: [{ g: 'evidence' }] }, interest: { 'federal-courts': 'want', property: 'want' } } }), dlg = s.page.getByRole('dialog'); await s.goto('plan');
      const row = s.page.getByRole('button', { name: /^At least 9 graded units/ }), total = async () => +(await s.page.locator('.reqs-units strong').innerText()).match(/^\d+/)[0], before = await total(); assert.match(await row.innerText(), /4 so far, 5 more/, 'Want to take counts for nothing here'); await row.click();
      await dlg.getByText('Still needed: 5 more units').waitFor(); await dlg.getByRole('searchbox').fill('evidence'); await dlg.getByRole('button', { name: 'Add Evidence', exact: true }).click(); await dlg.getByText('Still needed: 1 more unit').waitFor();
      let x = await stateOf(s.page); assert.ok(x.sched[next].list[0].picks.includes(evidence.crn), 'on the schedule'); assert.ok(!x.plan['202801']?.length, 'and no longer in the later term'); await dlg.getByRole('button', { name: 'Remove Evidence', exact: true }).click(); x = await stateOf(s.page); assert.deepEqual(x.plan['202801'].map((e) => e.g), ['evidence'], 'back where it was');
      await dlg.getByRole('button', { name: 'Add Evidence', exact: true }).click(); await dlg.getByRole('button', { name: 'Done' }).click(); await closed(s.page); await s.page.getByRole('button', { name: /^At least 9 graded units 8 so far, 1 more/ }).waitFor(); assert.equal(await total(), before, 'one course, counted once');
      await nav(s.page, ''); await s.page.locator('.next-needs', { hasText: 'You still need 1 more graded unit (not credit/fail) this term, and Criminal Law now or later.' }).waitFor(); await s.close();
    }
  },
  async 'a class added in Courses leaves the later term it was planned for, and says so'(t) {
    const s = await t.open({ state: { v: 1, profile: { start: '202603', grad: '202901' }, plan: { 202801: [{ g: 'evidence' }] } } }); await s.goto('next'); await s.page.getByRole('searchbox').first().fill('evidence'); await s.page.getByRole('button', { name: /^Add Evidence/ }).first().click();
    await s.page.getByText('Moved here from Spring 2028 in your plan.').waitFor(); await nav(s.page, 'plan'); assert.equal(await s.page.locator('.plan-card', { hasText: 'Evidence' }).count(), 1);
  },
  async 'a third-year student counts a paper already written, and adds one without a course'(t) {
    const g = data.offerings.find((o) => o.t === '202603' && /^Paper/.test(o.ev ?? '') && o.gm === 1 && o.u >= 2 && !o.req.length);
    const s = await t.open({ state: { v: 1, profile: { start: '202403', grad: next }, plan: { 202603: [{ g: g.g, crn: g.crn }] } } }); await s.goto('plan'); const dlg = s.page.getByRole('dialog');
    await s.page.getByRole('button', { name: /^Substantial Paper One more paper/ }).click(); await dlg.getByRole('button', { name: `Count ${g.title}` }).click(); await closed(s.page);
    assert.equal((await stateOf(s.page)).plan['202603'][0].tag, 'sp'); await s.page.getByRole('button', { name: /^Substantial Paper Done/ }).waitFor();
    await s.page.getByRole('button', { name: /^Supervised Analytic Writing/ }).click(); await dlg.getByRole('button', { name: 'Add A paper without a course' }).click(); await dlg.getByText(`In ${data.nextTerm.label}`).waitFor(); await dlg.getByText(/it counts only if the professor agrees/).waitFor();
    await dlg.getByRole('heading', { name: `${data.nextTerm.label} classes with a paper` }).waitFor(); for (const x of await dlg.locator('.pick-body .pick-name').allInnerTexts()) assert.ok(data.byTerm.get(next).some((o) => data.group.get(o.g).title.includes(x.trim())), x);
    await dlg.getByRole('button', { name: 'Done' }).click(); await closed(s.page); assert.equal((await stateOf(s.page)).plan[next][0].tag, 'saw'); await s.page.getByRole('button', { name: /^Supervised Analytic Writing Planned/ }).waitFor();
  },
  async 'a paper after the date of the first one says that it is too late, and regular courses lead'(t) {
    const y = +next.slice(0, 4), last = `${y + 1}01`, g = data.groups.find((x) => x.off.at(-1)?.t === next && /^Paper/.test(x.off.at(-1).ev ?? '') && x.off.at(-1).gm === 1 && x.off.at(-1).u >= 3 && !x.off.at(-1).req.length), past = (term) => [{ g: null, custom: `Classes of ${term}`, kind: 'class', u: 12 }];
    const s = await t.open({ state: { v: 1, profile: { start: `${y - 2}03`, grad: last }, plan: { [`${y - 1}01`]: past('spring'), [`${y - 1}03`]: past('fall'), [last]: [{ g: g.id }] } } }); await s.goto('plan'); const dlg = s.page.getByRole('dialog');
    await s.page.getByRole('button', { name: /^Supervised Analytic Writing One graded paper/ }).click(); const mine = dlg.locator('.plan-have li', { hasText: g.title }); assert.match(await mine.innerText(), new RegExp(`Too late for your first paper, due by August 1, ${y}`));
    assert.equal(await dlg.locator('.pick-body h3').first().innerText(), 'Paper courses that ran every or most years'); for (const n of ['Too late for your first paper', 'Ran less often, or newly listed, but listed']) assert.equal(await dlg.locator('details', { hasText: n }).getAttribute('open'), null, n);
    await dlg.getByRole('searchbox').fill('critical race theory'); await dlg.locator('.pick-body').getByText(/^Too late for your first paper, due by/).first().waitFor();
    await dlg.getByRole('button', { name: `Count ${g.title}` }).click(); await closed(s.page); await s.page.getByRole('button', { name: new RegExp(`^First writing requirement on time Spring ${y + 1} is too late: due by August 1, ${y}`) }).click(); await dlg.getByRole('button', { name: 'Choose an earlier paper' }).click(); await dlg.getByRole('heading', { name: 'Substantial Paper' }).waitFor(); // the next step
  },
  async 'in the last term a requirement leads to the classes listed for it'(t) {
    const s = await t.open({ state: { v: 1, profile: { start: `${+next.slice(0, 4) - 3}03`, grad: next } } }), p = s.page; await s.goto('plan');
    await p.getByRole('button', { name: /^Cross-cultural competency/ }).click(); await p.waitForFunction(() => location.hash === '#/next/req=ccc'); await p.locator('article[data-crn], .crow').first().waitFor();
    const want = new Set(data.byTerm.get(next).filter((o) => o.req.includes('ccc')).map((o) => lineOf(o, data))).size; /* a clinic and its fieldwork are one line */ assert.ok(want > 5); const shown = +(await p.getByRole('button', { name: /^All \d+/ }).innerText()).match(/\d+/)[0], left = +((await p.locator('.cleft').innerText().catch(() => '')).match(/\d+/)?.[0] ?? 0); assert.equal(shown + left, want, 'those one cannot take are left out, and counted');
    await p.goBack(); await p.getByRole('button', { name: /^Cross-cultural competency/ }).waitFor();
  },
  async 'a third-year student moves a clinic, marks a requirement as done and chooses units on the term'(t) {
    const o = (term, re) => { const x = data.byTerm.get(term).find((y) => re.test(y.title)); return { g: x.g, crn: x.crn }; };
    const plan = { 202501: [o('202501', /^Criminal Law and/)], 202503: [o('202503', /^Housing Clinic: Seminar/), o('202503', /^Is There an American/)], 202601: [o('202601', /^Administrative Law/)], 202603: [o('202603', /^Lowenstein/), o('202603', /^Antitrust/)] };
    for (const width of [1280, 390]) {
      const s = await t.open({ width, height: 844, state: { v: 1, profile: { start: '202403', grad: next }, plan } }); await s.goto('plan');
      const reqs = s.page.getByRole('region', { name: 'Degree requirements' }), dlg = s.page.getByRole('dialog'), row = (n) => reqs.getByRole('button', { name: n });
      if (width < 700) await row('Degree requirements').click();
      if (width > 700) assert.equal(await row(/^Experiential units Done/).count(), 0, 'what is done waits in a fold'); await row(/^Done/).click();
      await row(/^Experiential units Done/).click(); await dlg.getByRole('button', { name: /^Count Lowenstein .* for professional responsibility/ }).click(); await dlg.getByRole('button', { name: /^Count Lowenstein .* for experiential units/ }).waitFor(); await dlg.getByRole('button', { name: 'Close' }).click(); await closed(s.page);
      await row(/^Professional responsibility Done/).waitFor(); await row(/^Experiential units 4 more units/).waitFor();
      await row(/Cross-cultural competency Ask the registrar/).click(); assert.match(await dlg.innerText(), /comes after your first clinic or placement \(Housing Clinic: Seminar, Fall 2025\)/); await dlg.getByRole('button', { name: /^Mark as done/ }).click(); await dlg.getByRole('button', { name: 'Close' }).click(); await closed(s.page); await row(/^Cross-cultural competency Done/).waitFor();
      const fall = s.page.getByRole('region', { name: 'Fall 2025' }); await fall.getByLabel(/^Units for Is There an American/).selectOption('4'); assert.equal((await stateOf(s.page)).plan['202503'][1].u, 4); assert.match(await fall.innerText(), /6 units/);
    }
  },
  async 'past terms are entered one after another, with the other half of a clinic offered'(t) {
    const s = await t.open({ state: { v: 1, profile: { start: '202403', grad: next } } }); await s.goto('plan'); const dlg = s.page.getByRole('dialog');
    assert.doesNotMatch(await s.page.locator('main').innerText(), /was due/); await s.page.getByRole('button', { name: 'Add what I took in Spring 2025' }).click(); assert.match(await dlg.locator('.plan-pick li:not(.plan-sep)').first().innerText(), /^Criminal Law and Administration/);
    await dlg.getByRole('button', { name: 'Next term: Fall 2025' }).click(); await dlg.getByRole('heading', { name: 'What did you take in Fall 2025?' }).waitFor();
    await s.page.keyboard.type('Housing Clinic: Seminar'); await s.page.keyboard.press('Enter'); assert.equal(await dlg.getByRole('searchbox').evaluate((e) => e === document.activeElement && e.value), '', 'ready for the next class'); await dlg.getByRole('button', { name: /^Add Housing Clinic: Fieldwork, 2 units/ }).click(); await dlg.getByRole('button', { name: 'Remove Housing Clinic: Fieldwork' }).waitFor();
    assert.equal((await stateOf(s.page)).plan['202503'].length, 2); await dlg.getByRole('button', { name: 'Done' }).click(); await closed(s.page); await s.page.getByRole('button', { name: /^Cross-cultural competency Done/ }).waitFor();
  },
  async 'a pasted transcript fills the past terms, and its grades are never shown, kept or sent'(t) {
    const text = ['Name: Jordan Sample', 'Spring 2025', 'LAW 21277 Evidence 4.00 H Stephen Carter', 'LAW 21763 International Law 4.00 LP', 'LAW 99999 Something Nobody Lists 2.00 HP', 'Fall 2025', 'LAW 20331 Corporate Taxation 5.00 P'].join('\n');
    for (const width of [1280, 390]) {
      const s = await t.open({ width, height: 844, state: { v: 1, profile: { start: '202403', grad: next } } }); await s.goto('plan'); const dlg = s.page.getByRole('dialog'), asked = [];
      await s.page.getByRole('button', { name: 'Add what I took in Spring 2025' }).click(); await dlg.getByRole('button', { name: 'Paste a list or transcript' }).click(); const box = dlg.getByLabel('Your past classes'); await box.waitFor(); s.page.on('request', (r) => asked.push(r.url() + (r.postData() ?? '')));
      const paste = (x) => box.evaluate((el, x) => { const d = new DataTransfer(); d.setData('text/plain', x); el.dispatchEvent(new ClipboardEvent('paste', { clipboardData: d, bubbles: true, cancelable: true })); }, x);
      await paste('nothing here\nat all'); await dlg.getByText(/^No past classes found/).waitFor(); await paste(text); await dlg.getByText('Found 3 classes').waitFor();
      const seen = await dlg.innerText(); assert.match(seen, /Something Nobody Lists\s*Not listed in Spring 2025/); assert.doesNotMatch(seen, /\b(H|LP|HP|P)\b|Jordan/);
      await dlg.getByLabel(/^International Law/).uncheck(); await dlg.getByRole('button', { name: 'Add 2 classes' }).click(); await closed(s.page); const x = await stateOf(s.page);
      assert.deepEqual([x.plan['202501'].map((e) => e.g), x.plan['202503'].map((e) => [e.g, e.u])], [['evidence'], [['corporate-taxation', 5]]]); assert.doesNotMatch(JSON.stringify(x), /Jordan|Nobody|"(H|LP|HP|P)"/); assert.ok(!asked.some((u) => /Jordan|Evidence|21277/.test(u)));
      await s.page.locator('.toast').getByRole('button', { name: 'Undo' }).click(); assert.ok(!(await stateOf(s.page)).plan['202501']?.length);
    }
  },
  async 'the same list pasted twice adds nothing, and says so'(t) {
    const s = await t.open({ state: { v: 1, profile: { start: '202403', grad: next } } }), p = s.page, dlg = p.getByRole('dialog'); let was;
    for (const said of ['2 classes added to your plan.', 'Your plan already has all of these.']) {
      await s.goto('plan'); await p.locator('[data-f="202501|add"]').click(); await dlg.getByRole('button', { name: 'Paste a list or transcript' }).click(); await dlg.getByLabel('Your past classes').fill('Spring 2025\nEvidence\nFall 2025\nCorporate Taxation'); await dlg.getByRole('button', { name: 'Find my classes' }).click(); await dlg.getByRole('button', { name: 'Add 2 classes' }).click();
      await p.locator('.toast', { hasText: said }).waitFor(); const now = (await stateOf(p)).plan; if (was) assert.deepEqual(now, was); was = now;
    }
  },
  async 'a class with a choice of units that comes from a later term: the message and its Undo come after the question'(t) {
    const o = data.byTerm.get(next).find((x) => x.u2 && !x.pair?.length && !x.hid && !data.group.get(x.g).yl && data.byTerm.get(next).filter((y) => y.g === x.g).length === 1), later = String(+next.slice(0, 4) + 1) + '03'; if (!o) return;
    for (const answer of ['Decide later', 'Close', new RegExp(`^${o.u} unit`)]) {
      const s = await t.open({ state: { v: 1, profile: { start: '202603', grad: '202901' }, plan: { [later]: [{ g: o.g }] } } }), p = s.page; await s.goto('next'); await p.getByRole('searchbox').fill(o.title); await p.getByRole('button', { name: /^Add .* to my schedule/ }).first().click();
      await p.getByRole('dialog', { name: 'How many units?' }).getByRole('button', { name: answer }).click(); const toast = p.locator('.toast', { hasText: /^Moved here from / }); await toast.waitFor(); await toast.getByRole('button', { name: 'Undo' }).click(); const x = await stateOf(p); assert.deepEqual([x.plan[later].map((e) => e.g), x.sched[next]?.list[0].picks ?? []], [[o.g], []]); await s.close();
    }
  },
  async 'a wrong first answer about the year is one press to take back, or to change later'(t) {
    const s = await t.open(); await s.goto('plan'); const year = (n) => s.page.getByRole('button', { name: new RegExp('^' + n) }); await year('3L').click(); assert.equal(await s.page.locator('.toast:visible').count(), 0, 'the page shows the years, and its own Undo'); await s.page.locator('.plan-undo').click(); await s.page.getByRole('heading', { name: 'What year of law school are you in now?' }).waitFor(); assert.equal((await stateOf(s.page)).profile.start, null);
    await year('3L').click(); await s.page.getByRole('button', { name: 'Torts', exact: true }).click(); await s.page.getByRole('button', { name: 'Change my year' }).click(); await s.page.getByRole('dialog').locator('.dates-card').nth(1).click(); await s.page.getByRole('dialog').getByRole('button', { name: 'Save' }).click(); await closed(s.page);
    const x = await stateOf(s.page); assert.deepEqual([x.profile.start, Object.keys(x.plan)], ['202503', ['202503']], 'the assigned courses of the wrong year are gone'); assert.doesNotMatch(await s.page.locator('main').innerText(), /outside your dates/);
  },
  async 'a transfer student says so first, and a shared plan shows their units and checklist'(t) {
    const s = await t.open({ width: 390, height: 844 }); await s.goto('plan'); const dlg = s.page.getByRole('dialog');
    await s.page.getByLabel(/I transferred to YLS/).check(); await s.page.getByRole('button', { name: /^2L/ }).click(); await dlg.getByLabel('Total units').fill('28');
    const at = () => dlg.getByLabel(/I transferred to YLS/).evaluate((e) => Math.round(e.getBoundingClientRect().top)), y = await at(); await dlg.getByLabel(/I transferred to YLS/).click(); assert.ok(Math.abs(await at() - y) <= 1, 'the choice stays under the finger'); await dlg.getByLabel(/I transferred to YLS/).click();
    await dlg.getByRole('button', { name: 'Show my plan' }).click(); await closed(s.page); const x = await stateOf(s.page); assert.deepEqual([x.profile.start, x.profile.transfer, x.profile.credit.units], ['202603', true, 28]);
    const link = await s.page.evaluate(async (st) => (await import('./js/lib/share.js')).encodeShare({ kind: 'plan', start: st.profile.start, grad: st.profile.grad, profile: st.profile, plan: { 202703: [{ g: 'evidence' }] } }), x);
    const b = await t.open(); await b.goto('s/' + link); const text = await mainText(b.page); assert.match(text, /32 of 83 units/); assert.match(text, /Includes 28 units from the first law school/); await b.page.getByRole('button', { name: /^Experiential units/ }).click(); await b.page.getByRole('dialog', { name: 'Experiential units' }).waitFor();
  },
  async 'a second plan from an older version can still be opened and deleted'(t) {
    const list = [{ name: 'My plan', plan: null }, { name: 'Tax', plan: { 202703: [{ g: 'corporate-taxation' }] } }], s = await t.open({ state: { v: 1, profile: { start: '202603', grad: '202901' }, plan: { 202703: [{ g: 'evidence' }] }, plans: { active: 0, list } } });
    await s.goto('plan'); const fall = s.page.getByRole('region', { name: 'Fall 2027' }); assert.match(await fall.innerText(), /Evidence/);
    const tab = (name) => s.page.getByRole('group', { name: 'My plans' }).getByRole('button', { name, exact: true }); await tab('Tax').click(); assert.match(await fall.innerText(), /Corporate Taxation/); assert.equal(await tab('Tax').getAttribute('aria-pressed'), 'true');
    await s.page.getByRole('button', { name: 'More', exact: true }).click(); await s.page.getByRole('button', { name: 'Delete Tax' }).click(); assert.match(await fall.innerText(), /Evidence/); assert.equal(await s.page.getByRole('group', { name: 'My plans' }).count(), 0);
    await s.page.locator('.toast').getByRole('button', { name: 'Undo' }).click(); assert.match(await fall.innerText(), /Corporate Taxation/, 'a deleted plan comes back whole');
  },
  async 'a what if: a version of the plan leaves the first one alone, its list included, has a name, and goes again'(t) {
    for (const width of [1440, 390]) {
      const s = await t.open({ width, height: 844, state: { v: 1, profile: { start: '202603', grad: '202901' }, interest: { evidence: 'want' }, plan: { 202801: [{ g: 'administrative-law' }] } } }), p = s.page; await s.goto('plan');
      assert.equal(await p.locator('.plan-versions').count(), 0, 'one plan: nothing about versions'); const more = async (name) => { await p.getByRole('button', { name: 'More', exact: true }).click(); await p.getByRole('button', { name, exact: true }).click(); }, tab = (name) => p.getByRole('group', { name: 'My plans' }).getByRole('button', { name, exact: true }), units = () => p.locator('.reqs').first().innerText();
      const before = (await stateOf(p)).plan; await more('Try another version'); await p.getByText('Started Plan B, a copy. My plan stays as it is.').waitFor();
      await p.locator('.plan-room .plan-card', { hasText: 'Evidence' }).click(); await p.getByRole('dialog').getByRole('button', { name: 'Fall 2028' }).click(); await p.keyboard.press('Escape'); await p.getByRole('region', { name: 'Fall 2028' }).getByText('Evidence').waitFor(); const b = await units();
      await tab('My plan').click(); await p.locator('.plan-room .plan-card', { hasText: 'Evidence' }).waitFor(); assert.deepEqual((await stateOf(p)).plan, before); assert.notEqual(await units(), b); assert.equal(await p.locator('.plan-undo').isVisible(), false, 'Undo belongs to the version it was made in');
      await tab('Plan B').click(); assert.equal(await p.locator('.plan-undo').isVisible(), true); await more('Rename'); await p.getByLabel('Name', { exact: true }).fill('Tax and business'); await p.keyboard.press('Enter'); await tab('Tax and business').waitFor();
      await p.reload(); await tab('Tax and business').waitFor(); assert.equal(await tab('Tax and business').getAttribute('aria-pressed'), 'true'); assert.ok(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth)); await s.close();
    }
  },
  async 'a class that goes on the schedule is not counted a second time in the other version'(t) {
    const tax = data.byTerm.get(next).find((o) => o.g === 'federal-income-taxation'), s = await t.open({ state: { v: 1, profile: { start: '202603', grad: '202901' }, plan: {}, plans: { active: 0, list: [{ name: 'My plan', plan: null }, { name: 'Shared plan', plan: { 202703: [{ g: tax.g }] } }] }, sched: { [next]: { active: 0, list: [{ name: 'A', picks: [tax.crn] }] } } } }), p = s.page;
    await s.goto('plan'); const sum = () => p.locator('.reqs').first().innerText().then((x) => /^[\d–]+ of 83/m.exec(x)[0]), mine = await sum(); await p.getByRole('button', { name: 'Shared plan', exact: true }).click(); assert.equal(await sum(), mine); assert.equal(await p.getByText(/^Repeats /).count(), 0);
  },
  async 'a classmate’s plan: what I have in another term is not added twice, and kept as its own version it leaves my list alone'(t) {
    const { encodeShare } = await import('../../../site/js/lib/share.js'), link = 's/' + await encodeShare({ kind: 'plan', start: '202603', grad: '202901', by: 'Ana', plan: { 202703: [{ g: 'antitrust' }, { g: 'administrative-law' }] }, room: [{ g: 'evidence', season: 'fall' }] });
    const s = await t.open({ state: { v: 1, profile: { start: '202603', grad: '202901' }, interest: { 'family-law': 'want' }, plan: { 202801: [{ g: 'administrative-law' }] } } }), p = s.page; await s.goto(link); await p.getByRole('button', { name: 'Copy into my plan' }).click(); const d = p.getByRole('dialog'); await d.getByText('1 course you do not have yet will be added. 1 course will join your list').waitFor();
    await d.getByRole('button', { name: 'Keep it as a second plan' }).click(); let x = await stateOf(p); assert.deepEqual([Object.keys(x.interest), x.plan['202703'].length, x.plan['202801'] ?? []], [['evidence'], 2, []]); await p.getByRole('link', { name: 'Open my plan' }).click(); const tab = (name) => p.getByRole('group', { name: 'My plans' }).getByRole('button', { name, exact: true }); await tab('Ana’s plan').waitFor();
    await tab('My plan').click(); x = await stateOf(p); assert.deepEqual([Object.keys(x.interest), x.plan['202703'] ?? [], x.plan['202801'].length], [['family-law'], [], 1]);
    await t.nav(p, link); await p.getByRole('button', { name: 'Copy into my plan' }).click(); await d.getByRole('button', { name: 'Add to my plan' }).click(); x = await stateOf(p); assert.deepEqual([x.plan['202703'].map((e) => e.g), x.plan['202801'].map((e) => e.g)], [['antitrust'], ['administrative-law']]);
  },
  async 'Undo on My plan stays: after the picker, another page and a reload'(t) {
    const s = await t.open({ state: { v: 1, profile: { start: '202603', grad: '202901' }, plan: {} } }), p = s.page, undo = p.locator('.plan-undo'); await s.goto('plan'); assert.equal(await undo.isVisible(), false);
    await p.getByRole('button', { name: 'Add a course to Fall 2028' }).click(); const d = p.getByRole('dialog'); await d.getByRole('searchbox').fill('Evidence'); await d.getByRole('button', { name: 'Add Evidence', exact: true }).click(); await d.getByRole('button', { name: 'Done' }).click(); await p.getByRole('button', { name: 'Undo: Added Evidence to Fall 2028' }).waitFor();
    await t.nav(p, 'courses'); await t.nav(p, 'plan'); assert.equal(await undo.isVisible(), true); await p.reload(); await p.getByRole('button', { name: 'Undo: Added Evidence to Fall 2028' }).click(); assert.equal((await stateOf(p)).plan['202803']?.length ?? 0, 0); await p.getByText('Undone: Added Evidence to Fall 2028.').waitFor(); assert.equal(await undo.isVisible(), false);
  },
  async '"Want to take" is found from the message that names it, and from a term by who has no year yet'(t) {
    for (const width of [1440, 390]) {
      const s = await t.open({ width, height: 844, state: { v: 1, profile: { start: '202603', grad: '202901' }, plan: {} } }), p = s.page; await s.goto('courses'); await p.getByRole('searchbox').fill('Evidence'); await p.getByRole('button', { name: 'Add to plan: Evidence', exact: true }).click();
      await p.locator('.toast').getByRole('link', { name: 'Want to take' }).click(); const card = p.locator('.plan-room .plan-card', { hasText: 'Evidence' }); await card.waitFor(); await p.waitForFunction(() => document.activeElement?.matches('.plan-room .plan-card')); assert.ok(await card.evaluate((e) => { const r = e.getBoundingClientRect(); return r.top > 60 && r.bottom < innerHeight - 60; }), 'in sight');
      await p.getByRole('button', { name: 'Add a course to Fall 2028' }).click(); const d = p.getByRole('dialog'); await d.getByRole('searchbox').fill('Antitrust'); await d.getByRole('button', { name: 'No year yet?' }).click(); await p.getByRole('dialog', { name: 'Add to Want to take' }).getByRole('button', { name: 'Add Antitrust', exact: true }).waitFor(); assert.equal(await d.getByRole('button', { name: 'No year yet?' }).count(), 0); await s.close();
    }
  },
  async 'a second-year student records a past year: search, Enter, the professor and the units'(t) {
    for (const width of [1280, 390]) {
      const s = await t.open({ width, height: 800, state: { v: 1, profile: { start: '202503', grad: '202801' } } });
      await s.goto('plan');
      for (const term of ['Spring 2026', 'Fall 2026']) assert.ok(await s.page.getByRole('button', { name: `Add what I took in ${term}` }).isVisible(), `${term} at ${width}`);
      assert.equal((await stateOf(s.page)).plan['202503'].length, 5, 'the five required classes are there');
      await s.page.getByRole('button', { name: 'Add what I took in Spring 2026' }).click();
      const dlg = s.page.getByRole('dialog'), pick = data.byTerm.get('202601').filter((o) => !o.u2 && o.prof.length === 1 && data.byTerm.get('202601').filter((x) => x.g === o.g).length === 1).slice(0, 2);
      await dlg.getByRole('searchbox').waitFor(); if (width < 700) await dlg.getByRole('searchbox').tap(); // on a phone the keyboard waits for a tap
      for (const o of pick) { await s.page.keyboard.type(o.title); await s.page.keyboard.press('Enter'); await dlg.getByRole('button', { name: `Remove ${o.title}`, exact: true }).waitFor(); }
      const open = data.byTerm.get('202601').find((o) => o.u2 === o.u + 1 && !pick.includes(o) && data.byTerm.get('202601').filter((x) => x.g === o.g).length === 1);
      await dlg.getByRole('searchbox').fill(open.title); await dlg.getByRole('button', { name: `Add ${open.title}, ${open.prof.join(', ')}`, exact: true }).click();
      await dlg.getByLabel(`Units for ${open.title}`, { exact: true }).selectOption(String(open.u2));
      await dlg.getByRole('button', { name: 'Done' }).click();
      assert.deepEqual((await stateOf(s.page)).plan['202601'].map((e) => [e.crn, e.u]), [...pick.map((o) => [o.crn, undefined]), [open.crn, open.u2]]);
      assert.ok((await s.page.getByRole('region', { name: 'Spring 2026' }).innerText()).includes(`${pick[0].u + pick[1].u + open.u2} units`), 'the units add up');
      assert.equal(await s.page.getByRole('button', { name: 'Add what I took in Fall 2025' }).count(), 0, 'a complete first term asks for nothing');
      const first = s.page.getByRole('region', { name: 'Fall 2025' }); if (width < 700) await first.getByRole('button', { name: 'Show 5 courses' }).click();
      await first.getByRole('button', { name: /^Contracts I/ }).click(); await s.page.getByRole('dialog').getByRole('button', { name: 'Remove' }).click(); await closed(s.page);
      await first.getByRole('button', { name: 'Add 1 required class' }).click();
      assert.equal((await stateOf(s.page)).plan['202503'].length, 5, 'one click brings them back');
    }
  },
  async 'courses saved in older versions are on the list, and one can be placed, set aside and removed'(t) {
    const old = { evidence: 'maybe', antitrust: 'must', 'family-law': 'no' }, s = await t.open({ state: { v: 1, profile: { start: '202603', grad: '202901' }, interest: old } });
    await s.goto('courses'); const row = s.page.locator('article[data-gid="evidence"]'), dlg = s.page.getByRole('dialog'); await row.waitFor(); await row.getByRole('button', { name: /^In plan: .*Want to take in fall or spring/ }).waitFor();
    const typed = () => s.page.evaluate(() => document.activeElement?.type === 'search');
    await s.page.locator('main h1').focus(); for (const k of ['/', 'j']) await s.page.keyboard.press(k); assert.ok(!(await typed()), 'single keys do nothing outside the list');
    await s.page.locator('article').first().focus(); await s.page.keyboard.press('/'); assert.ok(await typed(), '/ in the list goes to the search');
    const press = async (name) => { await row.getByRole('button').click(); await dlg.getByRole('button', { name }).click(); if (name !== 'Remove from plan') await dlg.getByRole('button', { name: 'Done' }).click(); await closed(s.page); }, now = async () => { const x = await stateOf(s.page); return [x.interest.evidence, (x.plan['202703'] ?? []).some((e) => e.g === 'evidence')]; };
    await press(/^Fall 2027/); assert.deepEqual(await now(), [undefined, true]); await s.page.locator('.toast').getByRole('button', { name: 'Undo' }).click(); assert.deepEqual(await now(), ['maybe', false], 'Undo brings the old mark back');
    await press(/^Fall 2027/); await press('Either'); assert.deepEqual(await now(), ['want', false]); await press('Remove from plan'); assert.deepEqual(await now(), [undefined, false]);
    await nav(s.page, 'plan'); assert.match(await s.page.getByRole('region', { name: 'Want to take', exact: true }).innerText(), /Antitrust/); assert.equal((await stateOf(s.page)).interest['family-law'], 'no');
  },
  async 'Add to plan asks nothing: the course goes to its semester, Change shows both semesters, and Undo takes it back'(t) {
    for (const width of [1280, 390]) {
      const s = await t.open({ width, height: 844 }), dlg = s.page.getByRole('dialog'), add = s.page.getByRole('button', { name: 'Add to plan: Evidence' }), at = async () => { const x = await stateOf(s.page); return x.interest.evidence ? x.prefs.season.evidence : null; }; await s.goto('course/evidence');
      await add.click(); assert.equal(await s.page.locator('dialog[open]').count(), 0); assert.equal(await at(), 'either'); await s.page.getByText('Added to Want to take. Which semester?').waitFor(); await s.page.locator('.toast').getByRole('button', { name: 'Undo' }).click(); assert.equal(await at(), null);
      await add.click(); await s.page.getByRole('button', { name: /^Change my plan/ }).click(); await dlg.locator('.hg').getByText(/enrolled/).first().waitFor(); assert.match(await dlg.getByRole('row', { name: /^2024–25/ }).innerText(), /Kahan\s+16 enrolled\s+Stephen Carter\s+116 enrolled/, 'who and how many, fall beside spring'); assert.match(await dlg.getByRole('row', { name: /^2023–24/ }).innerText(), /Did not run/); await dlg.getByRole('button', { name: 'Any spring' }).click(); await dlg.getByRole('button', { name: 'Done' }).click(); await closed(s.page); assert.equal(await at(), 'spring'); assert.equal((await stateOf(s.page)).profile.start, null, 'no class year is asked');
      await nav(s.page, 'plan'); assert.match(await s.page.getByRole('region', { name: 'Want to take: Spring' }).innerText(), /Evidence/);
    }
  },
  async 'a class of next semester can be moved out of the plan and removed from its sheet, and dragged between semesters'(t) {
    const o = data.group.get('evidence').off.find((x) => x.t === next), s = await t.open({ width: 1440, height: 1100, state: { ...OLD, interest: { antitrust: 'want' }, sched: { [next]: { active: 0, list: [{ name: 'A', picks: [o.crn] }] } } } }); await s.goto('plan');
    const { mouse } = s.page, spring = s.page.getByRole('region', { name: data.nextTerm.label }), dlg = s.page.getByRole('dialog'), group = (n) => s.page.getByRole('region', { name: `Want to take: ${n}` }), picks = async () => { const x = (await stateOf(s.page)).sched[next]; return x.list[x.active].picks; }, card = spring.getByRole('button', { name: /^Evidence/ });
    await card.click(); assert.equal(await dlg.getByRole('button', { name: /^Spring 2027/ }).getAttribute('aria-pressed'), 'true', 'where it is now'); assert.match(await dlg.locator('.hg-hope').innerText(), /Carter[^]*(AM|PM)/, 'with its professor and time'); await dlg.getByRole('button', { name: 'Any spring' }).click(); await dlg.getByRole('button', { name: 'Done' }).click(); await closed(s.page); assert.deepEqual(await picks(), []); assert.match(await group('Spring').innerText(), /Evidence/); await s.page.locator('.toast').getByRole('button', { name: 'Undo' }).click(); assert.deepEqual(await picks(), [o.crn]);
    await card.click(); await dlg.getByRole('button', { name: 'Remove from my schedule' }).click(); await closed(s.page); assert.deepEqual(await picks(), []); await s.page.locator('.toast').getByRole('button', { name: 'Undo' }).click(); assert.deepEqual(await picks(), [o.crn]);
    const drag = async (from, to) => { const a = await from.boundingBox(), b = await to.boundingBox(); await mouse.move(a.x + 40, a.y + 10); await mouse.down(); await mouse.move(a.x + 50, a.y + 14); await mouse.move(b.x + 60, b.y + b.height - 12, { steps: 5 }); await mouse.up(); };
    await drag(card, group('Fall')); assert.deepEqual(await picks(), []); assert.match(await group('Fall').innerText(), /Evidence/); assert.equal((await stateOf(s.page)).prefs.season.evidence, 'fall');
    await drag(group('Fall').getByRole('button', { name: /^Evidence/ }), group('Either')); assert.match(await group('Either').innerText(), /Antitrust[^]*Evidence/); await drag(group('Either').getByRole('button', { name: /^Evidence/ }), spring); assert.deepEqual(await picks(), [o.crn], 'and back on the schedule');
    const toast = await s.page.locator('.toast').boundingBox(), bar = await s.page.evaluate(() => parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--top-h'))); assert.ok(toast.y + toast.height <= bar + 1, 'the message covers nothing of the page');
  },
  async 'every past offering shows all its facts on the course page, and the details name each term, professor and enrollment'(t) {
    const g = data.groups.map((x) => data.group.get(x.id)).filter((x) => x.off.filter((o) => o.t === next).length === 1 && x.off.some((o) => sizes[o.t]?.[o.crn]?.[0] > 15 && o.t >= '202503' && o.ev && o.prof.length)).sort((x, y) => y.off.length - x.off.length)[0];
    const offer = g.off.find((o) => o.t === next), past = g.off.filter((o) => sizes[o.t]?.[o.crn]);
    assert.ok(past.length > 2, 'the data has a course with a past');
    for (const [where, width] of [['page', 1280], ['page', 1100], ['details', 1280], ['page', 390], ['details', 390]]) {
      const s = await t.open({ width, height: 900 }), label = `${where} at ${width}`; let root = s.page.locator('main');
      if (where === 'page') await s.goto('course/' + g.id);
      else {
        await s.goto('next');
        await s.page.getByRole('searchbox', { name: 'Search classes' }).fill(g.title);
        await s.page.locator(`article[data-id="${offer.id}"]`).getByRole('button', { name: offer.title, exact: true }).click();
        root = s.page.getByRole('dialog', { name: offer.title });
      }
      if (where === 'details') { // who and how many, and the rest is one press away
        const list = root.locator('.offer-past'), size = sizes[past.at(-1).t][past.at(-1).crn][0]; await list.getByText(new RegExp(`^${size} enrolled`)).first().waitFor(); assert.match(await list.innerText(), /(Fall|Spring) \d{4}/); assert.ok(await root.getByRole('link', { name: 'Course page' }).isVisible()); await s.close(); continue;
      }
      const record = root.locator('.course-record'); // no fact waits behind a button, also on a phone
      await record.getByText(/^\d+ enrolled$/).first().waitFor(); assert.ok(await record.locator('.course-facts').first().isVisible(), label);
      const usual = (await root.locator('.course-lede p').first().innerText()).replace(/\s+/g, ' '); assert.match(usual, /^Usually /); // what most classes had is said once, and a class says only what was different
      for (const fold of await record.locator('.hg-many summary').all()) await fold.click();
      assert.equal(await root.getByRole('table').count(), 1, 'the history is told once, ' + label);
      assert.equal(await record.locator('.hg-class').count(), g.off.length, 'every offering is there, ' + label);
      for (const o of g.off) {
        const box = record.locator(`[data-id="${o.id}"]`), text = ((await box.innerText()) + (o.t === next ? ' ' + await root.locator('.course-secs').innerText() : '')).replace(/\s+/g, ' '), [n, cap] = sizes[o.t]?.[o.crn] ?? [], seats = o.cap ?? cap, at = `${o.id}, ${label}: ${text}`, has = (re, what) => assert.match(text, re, `${what} ${at}`), told = (fact, any, what) => { const own = text.match(any); assert.ok(own ? own.some((x) => fact.test(x.trim())) : fact.test(usual), `${what} ${at} | ${usual}`); };
        for (const p of o.prof) assert.ok(text.includes(o.prof.length > 2 ? p.split(' ').at(-1) : p), 'professor ' + at);
        told(new RegExp(`(^|\\D )${units(o).replace('–', ' to ')}`), /[\d to]+ units?/g, 'units'); assert.ok(text.includes(o.m.length ? meets(o.m) : 'No set time'), 'meets ' + at);
        told(!o.ev ? /no exam/i : /exam/i.test(o.ev) ? /exam/i : /paper/i, /(no )?(exam|paper)[a-z ]*/gi, 'work'); told(new RegExp(o.en === 'clinic' ? 'clinic' : ENROLL[o.en], 'i'), /clinic|open enrollment|limited seats|professor’s permission/gi, 'type');
        if (o.t >= '202503') told(o.gm === 3 ? /credit\/fail/i : o.hl === 1 || n > 15 ? /at most 40% get Honors/i : /Honors/, /[^.,]*Honors|credit\/fail/gi, 'limit'); // it began in Fall 2025
        if (o.t !== next && n != null) has(new RegExp(`\\b${n} enrolled`), 'enrolled'); if (seats) told(new RegExp(`\\b${seats} seats?`), /\d+ seats?/g, 'seats');
      }
      const sideways = await s.page.evaluate(() => { const d = [...document.querySelectorAll('dialog[open] .dialog-body')].at(-1) ?? document.documentElement; return d.scrollWidth - d.clientWidth; });
      assert.ok(sideways <= 1, `nothing is cut off at the side, ${label}: ${sideways}px`);
    }
  },
  async 'the course page says how to get into a clinic and whether one can leave it, in the words of the pane'(t) {
    const s = await t.open({ width: 1440, height: 900 }), p = s.page, id = 'media-freedom-and-information-access-clinic', title = data.group.get(id).title; await s.goto('courses');
    await p.getByRole('searchbox').first().fill(title); await p.locator(`.crow[data-gid="${id}"] h2 a`).first().click();
    const line = p.locator('.pane-facts p').filter({ hasText: /permission.*application/ }); await line.waitFor(); const said = (await line.innerText()).trim(); assert.match(said, /No-drop class\. Its description says from when\./);
    await nav(p, 'course/' + id); const side = p.locator('.course-side'); await side.getByText(said.replace(/^.*?\. /, ''), { exact: true }).waitFor(); await side.getByText(/Ask .* if a place is still free|The description says how|Put it on your list/).waitFor(); // for next semester it says what one can still do
  },
  async 'course page adds to the schedule when listed, and to the plan when not'(t) {
    const all = data.groups.map((x) => data.group.get(x.id)), here = (x) => x.off.filter((o) => o.t === next).length;
    const listed = all.find((x) => here(x) === 1 && !x.off.at(-1).pair?.length), other = all.find((x) => !here(x) && x.off.length > 2);
    const s = await t.open({ state: { v: 1, profile: { start: '202603', grad: '202901' } } }), main = s.page.locator('main');
    await s.goto('course/' + other.id);
    assert.equal(await s.page.locator('h1').innerText(), fullName(other, data));
    assert.equal(await main.locator('.btn.primary').count(), 1, 'one primary button');
    await main.getByRole('button', { name: /^Add to plan/ }).click(); await main.getByRole('button', { name: /^Change my plan/ }).click(); await s.page.getByRole('dialog').getByRole('button', { name: /^(Fall|Spring) \d{4}/ }).last().click(); await s.page.getByRole('button', { name: 'Done' }).click(); await closed(s.page);
    assert.ok(Object.entries((await stateOf(s.page)).plan).some(([k, l]) => k > next && l.some((e) => e.g === other.id)), 'saved to a later term');
    await nav(s.page, 'course/' + listed.id);
    assert.equal(await main.locator('.btn.primary').count(), 1, 'one primary button');
    await main.getByRole('button', { name: 'Add to schedule' }).click(); await s.page.waitForTimeout(200);
    assert.deepEqual((await stateOf(s.page)).sched[next].list[0].picks, [listed.off.at(-1).crn]);
    assert.match(await mainText(s.page), /On your schedule/);
  },
  async 'professor page is reachable from the professor list'(t) {
    const { prof } = sample(), name = data.profs.find((p) => p.id === prof).name;
    const s = await t.open();
    await s.goto('profs');
    await s.page.getByRole('searchbox').first().fill(name);
    await s.page.getByRole('link', { name: new RegExp(name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')) }).first().click();
    await s.page.waitForFunction((n) => document.querySelector('h1')?.textContent === n, name);
    const table = s.page.getByRole('table', { name: `Classes taught by ${name}` }); await table.waitFor();
    const all = s.page.getByRole('button', { name: /^Show all \d+$/ }); if (await all.count()) await all.click();
    assert.equal(await table.locator('tbody tr').count(), data.prof.get(prof).off.filter((o, _, l) => !(/fieldwork/i.test(o.title) && l.includes(otherHalf(o, data)))).length, 'every class they taught, a clinic and its fieldwork as one');
    assert.deepEqual((await table.locator('thead th').allTextContents()), ['Class', 'Term', 'Units', 'Meets', 'Exam or paper', 'How to enroll', 'Grading', 'Enrolled', 'Seats']);
    assert.ok((await table.locator('tbody .past-term').allTextContents()).every((x) => /\d{4}/.test(x)), 'the term is on every row');
    await table.locator('tbody th > a').first().click(); await s.page.locator('.course-record .hg-who a').first().waitFor();
    await s.page.locator('.course-record .hg-who a').first().click(); await s.page.getByRole('table', { name: /^Classes taught by/ }).waitFor();
    await s.page.getByRole('link', { name: 'Back' }).click(); await s.page.locator('.course-record .hg-who a').first().waitFor();
  },
  async 'the sheet of a planned course shows its history and the choice together, folds long lists of sections, and opens at its top'(t) {
    for (const [width, height] of [[1280, 720], [390, 844], [320, 568]]) {
      const s = await t.open({ width, height, state: { v: 1, profile: { start: '202603', grad: '202901' }, plan: { 202703: [{ g: 'evidence', prof: 'Stephen Carter' }] } } }), dlg = s.page.getByRole('dialog'); await s.goto('plan'); await s.page.locator('[data-f="202703|0"]').click(); await dlg.getByText(/enrolled/).first().waitFor();
      const at = await dlg.evaluate((d) => { const box = (q) => d.querySelector(q).getBoundingClientRect(); return { top: d.scrollTop, over: d.scrollWidth - d.clientWidth, ask: box('h3').top, fact: box('.hg-lately').bottom, row: box('.hg-past tr:nth-child(2)').bottom, choice: box('.hg-ahead:nth-of-type(2)'), foot: box('.plan-edit-foot').top }; });
      assert.equal(at.top, 0); assert.ok(at.over <= 0); assert.ok(at.ask < 200 && at.fact < 340, 'the record and the question come first'); if (height > 600) assert.ok(at.choice.bottom <= at.row && at.choice.bottom <= at.foot + 1, 'the whole choice in sight, above the record');
      assert.match(await dlg.locator('.hg-pick [aria-pressed=true]').innerText(), /^Fall 2027/);
    }
    const s = await t.open({ width: 390, height: 844 }); await s.goto('course/contracts-i'); const grid = s.page.locator('.hg').first(), folded = grid.locator('summary').first(); await grid.getByText(/\d to \d+ enrolled/).first().waitFor();
    assert.match(await folded.innerText(), /6 sections/); assert.equal(await grid.getByText(/Did not run in the last/).count(), 1, 'a season without a class says so once'); const rows = () => grid.locator('details').first().locator('.hg-class:visible').count(); assert.equal(await rows(), 0); await folded.click(); assert.equal(await rows(), 6);
  },
  async 'a hoped-for professor in a later term is saved'(t) {
    const s = await t.open({ state: { v: 1, profile: { start: '202603', grad: '202901' }, plan: { 202703: [{ g: 'evidence' }] } } });
    await s.goto('plan'); await s.page.locator('[data-f="202703|0"]').click();
    const name = 'Dan Kahan', dlg = s.page.getByRole('dialog'), who = dlg.getByLabel('Professor you hope for'), pick = (v) => who.selectOption(v), marked = () => dlg.locator('.hg-past mark').allInnerTexts(); await who.focus(); await pick('Stephen Carter'); assert.ok((await marked()).every((x) => x === 'Stephen Carter')); assert.equal(await dlg.locator('.hg-pick [aria-pressed=true] .hg-why').innerText(), 'Carter has not taught it in a fall lately', 'what speaks against a semester stands in its choice'); await pick(''); assert.deepEqual(await marked(), []); await pick(name); assert.equal(await who.evaluate((e) => e === document.activeElement), true, 'the focus stays'); assert.ok((await marked()).length);
    await s.page.getByRole('button', { name: 'Done' }).click(); await closed(s.page); await s.page.reload(); await t.ready(s.page);
    assert.match(await s.page.locator('[data-f="202703|0"]').innerText(), new RegExp('Hoping for ' + name.split(' ').at(-1)));
  },
  async 'Want to take: an old plan opens with its courses in the same order, and Move up, Move down and Move to work by keyboard'(t) {
    const s = await t.open({ state: OLD }); await s.goto('plan'); const box = room(s), dlg = s.page.getByRole('dialog'), units = await s.page.locator('.reqs-units strong').innerText();
    assert.deepEqual(await onList(s), ['Antitrust', 'Business Organizations', 'Evidence']); assert.deepEqual((await stateOf(s.page)).interest, OLD.interest, 'opening the page changes nothing');
    await box.getByRole('button', { name: /^Evidence/ }).focus(); await s.page.keyboard.press('Enter'); await dlg.locator('summary', { hasText: /^Options/ }).click(); await dlg.getByRole('button', { name: 'Move up' }).focus(); await s.page.keyboard.press('Enter'); await s.page.keyboard.press('Enter'); await dlg.getByText('1 of 3 for any fall or spring', { exact: true }).waitFor();
    assert.equal(await dlg.getByRole('button', { name: 'Move up' }).getAttribute('aria-disabled'), 'true'); await s.page.keyboard.press('Enter'); const prof = 'Stephen Carter'; await dlg.getByLabel('Professor you hope for').selectOption(prof);
    await dlg.getByRole('button', { name: 'Done' }).click(); await closed(s.page); assert.deepEqual(await onList(s), ['Evidence', 'Antitrust', 'Business Organizations']); await s.page.reload(); await t.ready(s.page); assert.deepEqual(await onList(s), ['Evidence', 'Antitrust', 'Business Organizations']);
    await box.getByRole('button', { name: /^Evidence/ }).click(); await dlg.getByRole('button', { name: /^Fall 2027/ }).click(); await dlg.getByRole('button', { name: 'Done' }).click(); await closed(s.page); const fall = s.page.getByRole('region', { name: 'Fall 2027' });
    assert.match(await fall.innerText(), new RegExp('Evidence[^]*Hoping for ' + prof.split(' ').at(-1))); assert.deepEqual(await onList(s), ['Antitrust', 'Business Organizations']); assert.notEqual(await s.page.locator('.reqs-units strong').innerText(), units, 'it counts once it has a term');
    await fall.getByRole('button', { name: /^Evidence/ }).click(); await dlg.getByRole('button', { name: /^Any fall/  }).click(); await dlg.getByRole('button', { name: 'Done' }).click(); await closed(s.page); assert.deepEqual(await onList(s), ['Evidence', 'Antitrust', 'Business Organizations']); assert.equal(await s.page.locator('.reqs-units strong').innerText(), units, 'and not on the list');
    assert.match(await s.page.evaluate(() => document.activeElement.textContent), /^Evidence/); await box.getByRole('button', { name: /^Antitrust/ }).click(); await dlg.getByRole('button', { name: 'Remove' }).click(); await closed(s.page);
    await s.page.locator('.toast').getByRole('button', { name: 'Undo' }).click(); assert.deepEqual(await onList(s), ['Evidence', 'Antitrust', 'Business Organizations']); assert.equal((await stateOf(s.page)).interest['family-law'], 'no');
  },
  async 'a semester that does not fit the course or the professor says so on the card, during a drag, after the drop and in the shared plan'(t) {
    const plan = { 202703: [{ g: 'evidence', prof: 'Stephen Carter' }], 202801: [{ g: 'secured-transactions' }, { g: 'antitrust' }] }, s = await t.open({ width: 1366, height: 1100, state: { v: 1, profile: { start: '202603', grad: '202901' }, plan, interest: { 'secured-transactions': 'no' } } }); await s.goto('plan');
    const { mouse } = s.page, term = (n) => s.page.getByRole('region', { name: n, exact: true }), card = (n) => s.page.locator('.plan-card').filter({ hasText: n }).first(), where = async () => Object.entries((await stateOf(s.page)).plan).filter(([, l]) => l.some((e) => e.g === 'secured-transactions')).map(([k]) => k), toast = s.page.locator('.toast');
    assert.match(await card('Evidence').innerText(), /Carter has not taught it in a fall lately/); assert.match(await card('Secured Transactions').innerText(), /Did not run in the last 4 springs/); assert.equal(await card('Antitrust').locator('.plan-clash').count(), 0);
    const lift = async (c, to) => { const a = await c.boundingBox(), b = await to.boundingBox(); await mouse.move(a.x + 40, a.y + 10); await mouse.down(); await mouse.move(b.x + b.width / 2, b.y + b.height - 30, { steps: 5 }); }, hint = (n) => term(n).locator('.plan-hint');
    await lift(card('Secured Transactions'), term('Spring 2029')); assert.match(await hint('Spring 2029').innerText(), /Did not run in the last 4 springs$/); assert.equal(await hint('Fall 2027').count() + await hint('Fall 2028').count(), 0);
    await mouse.up(); assert.equal(await s.page.locator('.plan-hint').count(), 0); assert.deepEqual(await where(), ['202901']); assert.match(await toast.innerText(), /Moved Secured Transactions to Spring 2029\. Did not run in the last 4 springs\./);
    await toast.getByRole('button', { name: 'Move to Fall 2028' }).click(); assert.deepEqual(await where(), ['202803']); await toast.getByRole('button', { name: 'Undo' }).click(); assert.deepEqual(await where(), ['202801'], 'Undo goes back to the start');
    await lift(card('Secured Transactions'), s.page.getByRole('region', { name: 'Want to take', exact: true })); await mouse.up(); // the list was empty
    await lift(card('Antitrust'), term('Fall 2027')); await mouse.up(); assert.doesNotMatch(await toast.innerText(), /Usually|Rarely/);
    const spring = s.page.getByRole('region', { name: 'Want to take: Spring' }); await spring.scrollIntoViewIfNeeded(); assert.match(await spring.innerText(), /Secured Transactions[^]*Did not run in the last 4 springs/); await spring.getByRole('button', { name: /^Secured Transactions/ }).click();
    const dlg = s.page.getByRole('dialog'); assert.match(await dlg.getByRole('button', { name: /^Spring 2028/ }).innerText(), /Did not run in the last 4 springs/); await dlg.getByRole('button', { name: /^Spring 2028/ }).click(); await dlg.getByRole('button', { name: 'Done' }).click(); await closed(s.page); assert.match(await toast.innerText(), /Spring 2028\. Did not run in the last 4 springs\./);
    await toast.getByRole('button', { name: /^Move to Fall/ }).click(); assert.equal((await where())[0].slice(4), '03'); assert.equal(await card('Secured Transactions').locator('.plan-clash').count(), 0);
    const code = await s.page.evaluate(async (p) => (await import(new URL('js/lib/share.js', location.origin + location.pathname))).encodeShare({ kind: 'plan', start: '202603', grad: '202901', plan: p }), plan); await s.goto('s/' + code);
    const text = await s.page.locator('.shared-terms').innerText(); assert.match(text, /Evidence[^]*Carter has not taught it in a fall lately[^]*Secured Transactions[^]*Did not run in the last 4 springs/); assert.equal(await s.page.locator('.shared-terms .plan-clash').count(), 2);
  },
  async 'Want to take: dragging with a mouse reorders, gives a term and takes it away'(t) {
    const s = await t.open({ width: 1440, height: 1100, state: OLD }); await s.goto('plan'); const { mouse } = s.page, card = (n) => s.page.locator('.plan-card').filter({ hasText: n }).first(), mid = async (l) => { const b = await l.boundingBox(); return [b.x + b.width / 2, b.y + b.height / 2, b]; };
    const drag = async (from, x, y, drop = true) => { const [a, b] = await mid(from); await mouse.move(a, b); await mouse.down(); await mouse.move(a + 9, b + 3); await mouse.move(x, y, { steps: 5 }); if (drop) await mouse.up(); };
    let [x, , b] = await mid(card('Antitrust')); await drag(card('Evidence'), x, b.y + 4); assert.deepEqual(await onList(s), ['Evidence', 'Antitrust', 'Business Organizations']); assert.equal(await s.page.locator('dialog[open]').count(), 0, 'letting go does not open the course');
    const spring = s.page.getByRole('region', { name: 'Spring 2028' }); let y; [x, y] = await mid(spring); await drag(card('Antitrust'), x, y); assert.match(await spring.innerText(), /Antitrust/); assert.deepEqual(await onList(s), ['Evidence', 'Business Organizations']);
    [x, , b] = await mid(card('Business Organizations')); await drag(card('Antitrust'), x, b.y + 4); assert.deepEqual(await onList(s), ['Evidence', 'Antitrust', 'Business Organizations']); assert.doesNotMatch(await spring.innerText(), /Antitrust/);
    [x, y] = await mid(s.page.getByRole('region', { name: 'Fall 2026' })); await drag(card('Evidence'), x, y); assert.equal((await onList(s)).length, 3, 'a finished term takes nothing');
    [x, y] = await mid(spring); await drag(card('Evidence'), x, y, false); await s.page.keyboard.press('Escape'); await mouse.up(); assert.equal((await onList(s)).length, 3, 'Escape puts it back'); assert.equal(await s.page.locator('.plan-ghost').count(), 0);
    await card('Evidence').click(); await s.page.getByRole('dialog', { name: 'Evidence' }).waitFor();
  },
  async 'Want to take: on a phone Move opens the choice of terms, a finger drags after a short press, and otherwise scrolls'(t) {
    const s = await t.open({ width: 390, height: 844, state: OLD }); await s.goto('plan'); const cdp = await s.context.newCDPSession(s.page), card = (n) => s.page.locator('.plan-card').filter({ hasText: n }).first();
    const touch = (type, x, y) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: type === 'touchEnd' ? [] : [{ x, y }] }), at = async (l) => { const b = await l.boundingBox(); return { x: b.x + 16, y: b.y + b.height / 2, b }; };
    await card('Evidence').scrollIntoViewIfNeeded(); await s.page.evaluate(() => scrollBy(0, 160)); await s.page.waitForTimeout(150); let a = await at(card('Evidence')), to = await at(card('Antitrust'));
    assert.equal(await s.page.locator('.plan-grip:visible').count(), 0); await card('Evidence').getByText('Move', { exact: true }).tap(); await s.page.getByRole('dialog').getByRole('heading', { name: 'When do you want to take it?' }).waitFor(); await s.page.getByRole('dialog').getByRole('button', { name: 'Done' }).tap(); await closed(s.page); a = await at(card('Evidence')); to = await at(card('Antitrust'));
    await touch('touchStart', a.x, a.y); await s.page.waitForTimeout(450); for (const k of [0.3, 0.6, 1]) await touch('touchMove', a.x, a.y + (to.b.y + 5 - a.y) * k); await touch('touchEnd'); assert.deepEqual(await onList(s), ['Evidence', 'Antitrust', 'Business Organizations'], 'after a short press');
    a = await at(card('Business Organizations')); to = await at(card('Evidence')); await touch('touchStart', 200, a.y); await s.page.waitForTimeout(450); for (const k of [0.3, 0.6, 1]) await touch('touchMove', 200, a.y + (to.b.y + 5 - a.y) * k); await touch('touchEnd'); assert.deepEqual(await onList(s), ['Business Organizations', 'Evidence', 'Antitrust'], 'after a short press');
    a = await at(card('Antitrust')); const y = await s.page.evaluate(() => scrollY); await touch('touchStart', 200, a.y); for (const d of [20, 60, 120, 180]) await touch('touchMove', 200, a.y + d); await touch('touchEnd'); await s.page.waitForTimeout(200); assert.ok(await s.page.evaluate(() => scrollY) < y - 60, 'a quick swipe scrolls'); assert.deepEqual(await onList(s), ['Business Organizations', 'Evidence', 'Antitrust']); assert.equal(await s.page.locator('dialog[open]').count(), 0);
  },
  async 'on a phone the terms wait at the top edge while a course is dragged, and take it; the card and its sheet say who teaches it'(t) {
    const s = await t.open({ width: 390, height: 844, state: OLD }); await s.goto('plan'); const { mouse } = s.page, bar = s.page.locator('.plan-bar'), card = (n) => s.page.locator('.plan-card').filter({ hasText: n }).first(), fall = s.page.getByRole('region', { name: 'Fall 2027' });
    await s.page.waitForFunction(() => /\d enrolled/.test(document.querySelector('.plan-room .plan-sub')?.textContent)); assert.match(await card('Evidence').innerText(), /^Evidence\s+4[^]*Carter in Spring 2027, \d+ enrolled in 2026|^Evidence\s+4[^]*Carter in Spring 2027, \d+ enrolled/);
    const drag = async (n, to) => { const g = card(n); await g.scrollIntoViewIfNeeded(); const a = await g.boundingBox(); assert.equal(await bar.count(), 0, 'only while dragging'); await mouse.move(a.x + 8, a.y + 20); await mouse.down(); await mouse.move(a.x + 40, a.y - 10, { steps: 3 }); const b = await bar.locator(`[data-to="${to}"]`).boundingBox(); await mouse.move(b.x + 20, b.y + 20, { steps: 4 }); const y = await s.page.evaluate(() => scrollY); await s.page.waitForTimeout(150); assert.equal(await s.page.evaluate(() => scrollY), y, 'the page holds still'); await mouse.up(); assert.equal(await bar.count(), 0); };
    await drag('Evidence', '202703');  assert.match(await fall.innerText(), /Evidence[^]*\d+ enrolled[^]*4 units of (at least )?1\d|4 units of (at least )?1\d[^]*Evidence[^]*\d/);
    await card('Evidence').click(); const dlg = s.page.getByRole('dialog'), both = dlg.locator('.hg-both'); assert.match(await both.innerText(), /Fall\s+Spring[^]*enrolled/); await dlg.getByRole('button', { name: 'Fall 2028' }).waitFor(); assert.equal(await both.locator('[aria-pressed=true]').innerText(), 'Fall 2027'); await dlg.getByRole('button', { name: 'Done' }).click(); await closed(s.page);
    await drag('Evidence', 'room');  assert.ok((await onList(s)).includes('Evidence')); assert.equal((await stateOf(s.page)).prefs.season.evidence, 'fall');
  },
  async 'My plan is clear at a glance: one first step, one total, one line on a card, and nothing about years in the last semester'(t) {
    const y = +next.slice(0, 4), L = data.nextTerm.label, past = (n) => [{ g: null, custom: `Classes of ${n}`, kind: 'class', u: 14 }];
    for (const width of [1440, 390]) {
      const go = async (state) => { const s = await t.open({ width, height: 844, state }); await s.goto('plan'); return s; }; let s = await go({ v: 1, profile: { start: '202603', grad: '202901' } }), p = s.page; assert.deepEqual(await p.locator('main .btn.primary').allInnerTexts(), [`Make your ${L} schedule`], 'a 1L starts with next semester'); await s.close();
      s = await go({ v: 1, profile: { start: '202503', grad: '202801' } }); p = s.page; assert.equal(await p.locator('main .btn.primary').getAttribute('aria-label'), 'Add what I took in Spring 2026', 'a 2L first says what was taken'); await s.close();
      const plan = { 202601: past('spring'), 202603: past('fall'), 202703: [{ g: 'federal-courts' }, { g: 'business-organizations' }], 202801: [{ g: 'secured-transactions' }] };
      s = await go({ ...OLD, profile: { start: '202503', grad: '202801' }, plan }); p = s.page; await p.waitForFunction(() => /\d enrolled/.test(document.querySelector('.plan-room .plan-sub')?.textContent));
      const total = p.locator('.reqs-units strong'), sum = async () => +/(\d+)(?= of| units)/.exec(await total.innerText())[1] /* the upper end: a repeat may not count */, before = await sum(); assert.equal(await p.getByText(/of 83 units/).count(), 1, 'one total'); assert.ok((await total.boundingBox()).y < 260, 'near the top');
      for (const c of await p.locator('.plan-card').all()) assert.ok(await c.locator('.plan-sub:visible').count() <= 1, 'one line'); assert.match(await p.locator('[data-f="202801|0"]').innerText(), /Did not run in the last 4 springs/, 'a conflict still stands on the card');
      const old = p.getByRole('region', { name: 'Fall 2025' }); if (width < 700) { assert.equal(await old.count(), 0); await p.getByRole('button', { name: 'Show 3 finished terms' }).click(); } assert.ok(await old.isVisible());
      await p.locator('[data-f="202801|0"]').click(); await p.getByRole('dialog').getByRole('button', { name: 'Remove' }).click(); await closed(p); assert.equal(await sum(), before - 3, 'it follows the plan'); await s.close();
      s = await go({ ...OLD, profile: { start: `${y - 3}03`, grad: next } }); p = s.page; const list = room(s), text = await list.innerText(); assert.doesNotMatch(text, /year|Either|Nothing here/); assert.equal(await list.getByRole('button', { name: /^Add a course/ }).count(), 0);
      await list.getByRole('button', { name: /^Evidence/ }).click(); await p.getByRole('dialog').getByRole('button', { name: new RegExp('^' + L) }).click(); await p.getByRole('dialog').getByRole('button', { name: 'Done' }).click(); await closed(p); assert.ok(!(await onList(s)).includes('Evidence')); assert.match(await p.getByRole('region', { name: L }).innerText(), /Evidence/); await s.close();
    }
  },
  async 'on a laptop a course held at the edge of the screen does not slide into another term'(t) {
    const s = await t.open({ width: 1366, height: 640, state: { ...OLD, profile: { start: '202503', grad: '202801' }, plan: { 202703: [{ g: 'federal-courts' }] } } }), p = s.page, { mouse } = p; await s.goto('plan'); const spring = p.locator('[data-term="202801"]'), y = () => p.evaluate(() => scrollY), where = async () => Object.entries((await stateOf(p)).plan).filter(([, l]) => l.some((e) => e.g === 'federal-courts')).map(([k]) => k);
    await p.evaluate(() => { const r = document.querySelector('[data-term="202801"]').getBoundingClientRect(); scrollTo(0, Math.max(0, r.bottom + 4 - innerHeight)); }); const a = await p.locator('[data-f="202703|0"]').boundingBox(), b = await spring.boundingBox();
    await mouse.move(a.x + 40, a.y + 10); await mouse.down(); await mouse.move(b.x + 80, b.y + b.height - 30, { steps: 6 }); const was = await y(); await p.waitForTimeout(700); assert.equal(await y(), was, 'a term that is all in view holds still'); assert.match(await spring.getAttribute('class'), /over/); await mouse.up(); assert.deepEqual(await where(), ['202801']);
    const c = await p.locator('[data-f="202801|0"]').boundingBox(); await mouse.move(c.x + 40, c.y + 10); await mouse.down(); await mouse.move(c.x + 40, 634, { steps: 6 }); await p.waitForTimeout(900); assert.ok(await y() > was, 'the last pixels still move the page'); await p.keyboard.press('Escape'); await mouse.up(); assert.deepEqual(await where(), ['202801']);
  },
  async 'Want to take: courses are added from the plan, and offered first where a term has space'(t) {
    const s = await t.open({ state: { ...OLD, interest: {} } }); await s.goto('plan'); const dlg = s.page.getByRole('dialog'), box = room(s); assert.ok((await box.boundingBox()).height < 60, 'empty, it is one line'); assert.match(await box.innerText(), /Courses without a year/);
    await box.getByRole('button', { name: 'Add a course to Want to take' }).click(); for (const [q, n] of [['evidence', 'Evidence'], ['antitrust', 'Antitrust']]) { await dlg.getByRole('searchbox').fill(q); await dlg.getByRole('button', { name: `Add ${n}`, exact: true }).click(); } await dlg.getByRole('button', { name: 'Done' }).click(); await closed(s.page);
    assert.deepEqual(await onList(s), ['Evidence', 'Antitrust']); await s.page.getByRole('button', { name: 'Add a course to Fall 2027' }).click(); assert.equal(await dlg.locator('.pick-body h3').first().innerText(), 'Want to take');
    const offered = await dlg.locator('.plan-pick').first().locator('strong').allInnerTexts(), ran = ['evidence', 'antitrust'].filter((g) => ['every', 'most'].includes(data.group.get(g).record.fall.level)).map((g) => data.group.get(g).title); assert.ok(ran.length > 0); assert.deepEqual([...offered].sort(), ['Antitrust', 'Evidence']);
    await dlg.getByRole('button', { name: `Add ${ran[0]}`, exact: true }).click(); await dlg.getByRole('button', { name: 'Done' }).click(); await closed(s.page); assert.ok(!(await onList(s)).includes(ran[0]));
  },
  async 'adding to a term shows the units, the limit, and what a course counts for, and takes a course out again'(t) {
    for (const width of [1440, 390]) {
      const s = await t.open({ width, height: 844, state: { v: 1, profile: { start: '202603', grad: '202901' } } }), dlg = s.page.getByRole('dialog'), q = dlg.getByRole('searchbox'), total = dlg.locator('.pick-total'); await s.goto('plan'); await s.page.getByRole('button', { name: 'Add a course to Fall 2027' }).click();
      assert.match(await total.innerText(), /No courses yet, 12 to 16 units a term/); await q.fill('professional responsibility'); await dlg.getByText('Counts for professional responsibility').first().waitFor();
      for (const n of ['Professional Responsibility', 'Federal Courts', 'Antitrust', 'Administrative Law']) { await q.fill(n); await dlg.getByRole('button', { name: `Add ${n}`, exact: true }).click(); } assert.match(await total.innerText(), /^15 of 12 to 16 units/); // Professional Responsibility usually carries 3, though one class next semester has 2
      await q.fill('Evidence'); await dlg.getByRole('button', { name: 'Add Evidence', exact: true }).click(); assert.match(await total.innerText(), /^19 units, over the maximum of 16/); await dlg.getByRole('button', { name: 'Remove Evidence', exact: true }).click(); assert.match(await total.innerText(), /^15 of/); assert.equal((await stateOf(s.page)).plan['202703'].length, 4);
    }
  },
  async 'on a phone the folded requirements show no part of a list'(t) {
    const past = (u) => [{ g: null, custom: 'Classes', kind: 'class', u }], s = await t.open({ width: 390, height: 844, state: { v: 1, profile: { start: '202503', grad: '202801' }, plan: { 202601: past(14), 202603: past(14) } } }); await s.goto('plan');
    const rows = s.page.locator('.reqs-body .reqs-row:visible'); await s.page.locator('.reqs-peek').click(); await nav(s.page, 'courses'); await nav(s.page, 'plan'); assert.equal(await rows.count(), 0, 'folded, and it stays as it was left'); assert.equal(await s.page.locator('.reqs-now .reqs-row:visible').count(), 2, 'the paper that is due soon shows without a press'); await s.page.locator('.reqs').getByText(/^Finish one of your two papers by/).waitFor(); const peek = s.page.locator('.reqs-peek'), n = +(await s.page.locator('.reqs-sum').innerText()).match(/^\d+ units and (\d+) requirements still needed, and 1 more is not certain$/, 'the second term is met only if its classes were graded')[1]; await peek.click(); assert.equal(await s.page.locator('.reqs-row[data-s=short]:visible').count(), n, 'the sentence counts every open line');
  },
  async 'in a picker a course unfolds its history in its row, a term says what does not fit it, and the search field stays where it is'(t) {
    for (const width of [1440, 390]) {
      const s = await t.open({ width, height: 844, state: { ...OLD, prefs: { room: [{ g: 'evidence', prof: 'Stephen Carter' }] } } }), p = s.page, dlg = p.getByRole('dialog'); await s.goto('plan'); await p.getByRole('button', { name: 'Add a course to Fall 2027' }).click(); const q = dlg.getByRole('searchbox'), y = async () => Math.round((await q.boundingBox()).y), field = await (await q.waitFor(), y());
      const li = (n) => dlg.locator('.pick-body li').filter({ has: p.getByRole('button', { name: n, exact: true }) }), open = dlg.locator('.pick-body .hg'); await li('Evidence').getByText('Carter has not taught it in a fall lately').waitFor(); assert.ok((await dlg.locator('.pick-body ul').first().locator('li').first().locator('.pick-misfit').count()) === 0, 'what fits comes first');
      await dlg.getByRole('button', { name: 'Evidence', exact: true }).dblclick(); await open.waitFor(); assert.match(await open.innerText(), /Did not run[^]*Stephen Carter[^]*enrolled/); await p.waitForTimeout(650); await li('Antitrust').locator('.small').first().click(); assert.equal(await open.count(), 1, 'one at a time'); assert.equal(await li('Antitrust').locator('.hg').count(), 1); assert.equal(await p.locator('dialog[open]').count(), 1);
      const top = (await li('Antitrust').boundingBox()).y; await p.keyboard.press('Escape'); assert.equal(await open.count(), 0); assert.equal(await dlg.count(), 1, 'Escape goes back to the list first'); assert.ok(Math.abs((await li('Antitrust').boundingBox()).y - top) < 2, 'the same place');
      await li('Antitrust').getByRole('button', { name: 'Antitrust', exact: true }).click(); await li('Antitrust').getByRole('button', { name: 'Add Antitrust' }).click(); await li('Antitrust').getByText('Added').first().waitFor(); assert.equal(await open.count(), 1, 'the history stays open'); assert.ok((await stateOf(p)).plan['202703'].some((e) => e.g === 'antitrust'));
      for (const x of ['law', 'zzzz', 'tax', '']) { await q.fill(x); assert.ok(Math.abs(await y() - field) < 2, `the field after "${x}"`); } assert.deepEqual(s.problems, []); await s.close();
    }
    const s = await t.open({ height: 800, state: OLD }), dlg = s.page.getByRole('dialog'); await s.goto('plan'); await s.page.locator('.reqs-row').filter({ hasText: 'Experiential' }).click(); const q = dlg.getByRole('searchbox'); await dlg.evaluate((d) => { d.scrollTop = 900; }); await q.focus(); const y = (await q.boundingBox()).y;
    for (const k of ['l', 'a', 'w', 'z', 'z', 'Backspace', 'Backspace']) { await s.page.keyboard.press(k); assert.ok(Math.abs((await q.boundingBox()).y - y) < 2, 'the field after ' + k); }
  },
  async 'adding to a term: exam or paper, what a course is about, a choice of professor, and no Torts for someone who took it'(t) {
    for (const width of [1440, 390]) {
      const s = await t.open({ width, height: 844, state: { v: 1, profile: { start: '202603', grad: '202905' } } }), p = s.page, dlg = p.getByRole('dialog'); await s.goto('plan'); await p.getByRole('button', { name: 'Add a course to Fall 2027' }).click();
      const li = (n) => dlg.locator('.pick-body li').filter({ has: p.getByRole('button', { name: n, exact: true }) }), biz = li('Business Organizations'); await biz.waitFor(); assert.match(await biz.innerText(), /4 units, exam[^]*\d+ enrolled/); assert.equal(await li('Torts and Regulation').count(), 0);
      await biz.getByRole('button', { name: 'Business Organizations', exact: true }).click(); await biz.getByRole('button', { name: 'Read all' }).click(); assert.match(await biz.locator('.desc').innerText(), /business/i); assert.equal(await biz.locator('.hg').count(), 1, 'its history is there too'); await p.keyboard.press('Escape');
      await p.waitForTimeout(650); await biz.getByRole('button', { name: 'Add Business Organizations' }).click(); const who = biz.getByRole('group', { name: /^Professor you hope for/ }).getByRole('button'), second = who.nth(1), name = (await second.innerText()).split(',')[0]; await second.click(); assert.equal(await second.getAttribute('aria-pressed'), 'true');
      const e = (await stateOf(p)).plan['202703'].find((x) => x.g === 'business-organizations'); assert.ok(e.prof.endsWith(name)); await biz.getByText(new RegExp(`Hoping for .*${name}`)).waitFor(); await who.first().click(); assert.equal((await stateOf(p)).plan['202703'][0].prof, undefined);
      await dlg.getByRole('searchbox').fill('torts'); await li('Torts and Regulation').getByText('You took Torts and Regulation I in Fall 2026').waitFor(); assert.deepEqual(s.problems, []); await s.close();
    }
  },
  async 'a shared plan and a printed one carry the list, the hoped-for professor, and the supervisor, and the paper says of a course what the page says'(t) {
    const st = { ...OLD, prefs: { room: [{ g: 'evidence', prof: 'Hoped Person' }] }, plan: { 202703: [{ g: 'antitrust', prof: 'Some Professor' }, { g: null, custom: 'My paper', kind: 'research', u: 3, tag: 'saw' }] } }; delete (st.interest = { ...OLD.interest }).antitrust;
    const s = await t.open({ state: st }); await s.goto('plan'); const dlg = s.page.getByRole('dialog'), fall = s.page.getByRole('region', { name: 'Fall 2027' });
    await fall.getByRole('button', { name: /^My paper/ }).click(); await dlg.getByLabel('Supervisor').fill('Paper Person'); await dlg.getByRole('button', { name: 'Done' }).click(); await closed(s.page); assert.match(await fall.innerText(), /Supervisor: Paper Person/); assert.doesNotMatch(await fall.innerText(), /estimate/, 'the card stays short');
    await s.page.emulateMedia({ media: 'print' }); const paper = await mainText(s.page); for (const x of [/Hoping for Some Professor/, /Supervisor: Paper Person/, /Want to take[^]*Evidence[^]*Hoping for Hoped Person[^]*Business Organizations/]) assert.match(paper, x); assert.doesNotMatch(paper, /\(estimate\)/, 'one wording on the page, on paper and in a shared plan'); await s.page.emulateMedia({ media: 'screen' });
    await s.page.getByRole('button', { name: 'Share plan' }).click(); const url = await dlg.locator('input[readonly]').inputValue(), b = await t.open(); await b.goto(url.split('#/')[1]); const text = await mainText(b.page);
    for (const x of [/Hoping for Some Professor/, /Supervisor: Paper Person/, /Want to take[^]*Evidence[^]*Hoping for Hoped Person[^]*Business Organizations[^]*Romano in Spring 2027, \d+ enrolled/]) assert.match(text, x);
    await b.page.getByRole('button', { name: 'Copy into my plan' }).click(); await b.page.getByText(/joined your list “Want to take”/).waitFor(); assert.deepEqual((await stateOf(b.page)).prefs.room.map((e) => e.g), ['evidence', 'business-organizations']);
    await b.page.locator('.toast').getByRole('button', { name: 'Undo' }).click(); assert.equal((await stateOf(b.page)).prefs.room, undefined);
  },
  async 'a student who started in Fall 2023 or 2024 gets the first-term courses of that year, also in a plan saved before'(t) {
    const five = ['constitutional-law-i', 'contracts-i', 'procedure-i', 'torts-and-regulation-i', 'introduction-to-legal-analysis-and-writing'].map((g) => ({ g })), first = (s, y) => s.page.getByRole('region', { name: `Fall ${y}` });
    const a = await t.open({ state: { v: 1, profile: { start: '202303', grad: '202801' }, plan: { 202303: five } } }); await a.goto('plan'); assert.match(await first(a, 2023).innerText(), /16 units[^]*Criminal Law/); assert.doesNotMatch(await first(a, 2023).innerText(), /Torts/);
    for (const width of [1280, 390]) { const b = await t.open({ width, height: 844, state: { v: 1, profile: { start: '202403', grad: next }, plan: { 202403: five } } }); await b.goto('plan'); await first(b, 2024).getByRole('button', { name: 'Torts', exact: true }).click(); assert.match(await first(b, 2024).innerText(), /17 units/); await b.page.reload(); await t.ready(b.page); assert.equal((await stateOf(b.page)).plan['202403'].length, 5, 'the choice stays'); assert.equal(await first(b, 2024).getByRole('button', { name: 'Criminal Law', exact: true }).count(), 0); }
  },
  async 'in the last semester an open requirement leads to real classes, and the course page has the professor to hope for'(t) {
    const s = await t.open({ width: 1280, height: 760, state: { v: 1, profile: { start: '202403', grad: '202701' }, plan: { 202501: [{ g: 'evidence' }] } } }), p = s.page;
    await s.goto('plan'); await p.getByRole('button', { name: /^Experiential units/ }).click(); await p.waitForFunction(() => location.hash === '#/next/req=exp'); await p.getByRole('button', { name: 'Remove filter Experiential' }).or(p.getByRole('button', { name: /Experiential/ })).first().waitFor();
    const r = await t.open({ width: 1280, height: 760, state: { v: 1, profile: { start: '202503', grad: '202801' }, plan: { 202801: [{ g: 'business-organizations' }] } } }), q = r.page;
    await r.goto('course/business-organizations'); await q.getByRole('button', { name: /Change my plan|In plan/ }).first().click(); await q.locator('[data-k=hope]').selectOption('Roberta Romano'); await q.locator('dialog[open]').getByRole('button', { name: 'Done' }).click();
    assert.equal(await q.evaluate(() => JSON.parse(localStorage['yls-planner.v1']).plan['202801'][0].prof), 'Roberta Romano');
  },
  async 'what rests on an application says so, a removal names what it opens again, and next semester is the schedule'(t) {
    for (const width of [1440, 390]) {
      const s = await t.open({ width, height: 844, state: { v: 1, profile: { start: '202603', grad: '202901' }, plan: { '202703': [{ g: 'prosecution-externship-and-instruction' }], '202803': [{ g: 'criminal-law-and-administration' }] } } }), p = s.page, dlg = p.locator('dialog[open]'), toast = p.locator('.toast'), row = (k) => p.locator(`[data-f="req|${k}"]`);
      await s.goto('plan'); if (width < 700) await p.locator('.reqs-peek').click(); await row('pr').getByText('Planned, if you get in').waitFor(); await row('ccc').getByText('One more course, by your first externship in Fall 2027').waitFor(); assert.match(await p.locator('.reqs-sum').innerText(), /units and \d requirements still needed, and \d more (is|are) not certain$/); assert.equal(await p.getByText(/May need an application|Students are chosen before bidding/).count(), 1);
      await p.locator('.plan-card').filter({ hasText: 'Prosecution' }).click(); await dlg.getByRole('button', { name: 'Remove' }).click(); await toast.getByText('No longer met: Professional responsibility.').waitFor(); await toast.getByRole('button', { name: 'Undo' }).click(); await row('pr').getByText('Planned, if you get in').waitFor(); await closed(p);
      await p.locator('.plan-room .plan-add').click(); await dlg.getByRole('searchbox').fill('professional responsibility'); await dlg.locator('[data-add]').first().click(); const two = dlg.locator('.pick-when button').filter({ hasText: /^Spring 2027, / }); if (!await two.count()) await dlg.locator('.pick-when button').filter({ hasText: /^Spring$/ }).click(); assert.ok(await two.count() > 1, 'each section is a choice'); await two.first().click();
      assert.equal(await dlg.getByText('Choose a section').count(), 0); await dlg.getByRole('button', { name: 'Done' }).click(); await closed(p); assert.equal((await stateOf(p)).sched[next].list[0].picks.length, 1, 'on the schedule at once'); await p.getByRole('link', { name: 'Keep a copy' }).waitFor();
      const r = await t.open({ width, height: 844, state: { v: 1, profile: { start: '202603', grad: '202901' }, plan: { [next]: [{ g: 'criminal-law-and-administration' }] } } }); await r.goto(''); await r.page.getByText(/Choose a section of Criminal Law and Administration/).waitFor(); await r.goto('plan'); await r.page.locator('[data-f="req|crim"]').click(); await r.page.locator('dialog[open]').getByRole('button', { name: /^Spring 2027.*Kahan/ }).click();
      await r.page.locator('dialog[open]').getByRole('button', { name: 'Done' }).click(); await closed(r.page); assert.equal(await r.page.getByText('Choose a section').count(), 0);
    }
  },
};
