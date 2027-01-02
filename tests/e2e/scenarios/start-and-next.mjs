import { yearAsk } from '../../../site/js/lib/dates.js';
import { stageDays, assert, seeded, sample, next, data, stateOf, mainText, nextOfferings, clashingPair } from '../helpers.mjs';
import { encodeShare } from '../../../site/js/lib/share.js';
import { nextTermCode } from '../../../site/js/lib/format.js';
import { clashesWith } from '../../../site/js/lib/schedule.js';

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
  async 'who has nothing to choose next term is offered nothing: a first term, a term away, after graduation. What is on the schedule stays'(t) {
    const { a } = sample(), back = (x, k) => `${+x.slice(0, 4) - k}${x.slice(4)}`, end = nextTermCode(nextTermCode(nextTermCode(next))), me = { start: back(next, 1), grad: end, joint: false };
    const gone = { start: back(next, 4), grad: back(next, 1), joint: false }, offers = (p) => p.locator('main').getByText(/Add classes|Start your|Build a schedule/).locator('visible=true').count();
    for (const [profile, says] of [[{ start: next, grad: back(next, -3), joint: false }, /your first term\. YLS chooses/], [{ ...me, away: [next] }, /you are away in/], [gone, /you graduated in/]]) {
      let s = await t.open({ state: { profile }, width: 390 }); await s.goto(); await s.page.getByText(says).waitFor(); assert.equal(await offers(s.page), 0); assert.equal(await s.page.locator('.week').isVisible(), false);
      s = await t.open({ state: { ...on([a.crn]), profile } }); await s.goto(); await s.page.getByText(says).waitFor(); assert.ok(await s.page.locator('.week').isVisible()); await s.page.getByRole('button', { name: 'More' }).click(); await s.page.locator('main').getByRole('button', { name: 'Print', exact: true }).waitFor(); assert.equal(await offers(s.page), 0); await s.page.keyboard.press('Escape');
      await s.page.getByRole('button', { name: /^Remove / }).click(); assert.deepEqual(await picks(s.page), []); await s.page.locator('.week').waitFor({ state: 'hidden' }); await s.page.getByRole('button', { name: 'Undo' }).click(); await s.page.locator('.week').waitFor(); assert.deepEqual(await picks(s.page), [a.crn]);
    }
    const s = await t.open({ state: { profile: me } }); await s.goto(); await s.page.getByText('Start your').waitFor(); assert.equal(await s.page.getByRole('link', { name: 'Add classes' }).locator('visible=true').count(), 1);
  },
  async 'what did you take: a term without class sizes has one list, without headings that call a class common or large'(t) {
    const { terms } = await (await fetch(t.base + 'data/enrollment.json')).json(), spring = [...data.terms].map((x) => x.code).filter((x) => x < next && x.endsWith('01') && Object.values(terms[x] ?? {}).some((r) => r[0] > 0)).at(-1); if (!spring) return; const start = `${+spring.slice(0, 4) - 1}03`;
    for (const known of [true, false]) {
      const s = await t.open({ state: { profile: { start, grad: null, joint: false } } }), p = s.page; if (!known) await p.route('**/enrollment.json*', async (r) => { const x = await (await r.fetch()).json(); delete x.terms[spring]; await r.fulfill({ json: x }); });
      await s.goto('plan'); await p.locator(`[data-f="${spring}|add"]`).click(); const list = p.locator('.plan-pick'); await list.waitFor(); await p.waitForTimeout(400);
      assert.match(await list.locator('li:not(.plan-sep)').first().innerText(), /^Criminal Law and Administration/); assert.equal(await list.locator('h3').count(), known ? 2 : 0);
    }
  },
  async 'a class one waits for stays in sight on the schedule after another is taken for now, and goes back with one press'(t) {
    const o = nextOfferings.find((x) => /^Evidence$/.test(x.title)), tax = nextOfferings.find((x) => /^Federal Income Tax/.test(x.title)); if (!o || !tax) return; const s = await t.open({ state: { ...on([o.crn]), profile: { start: '202603', grad: '202901', joint: false }, bids: { [next]: { status: { [o.crn]: 'wait' }, swap: { [o.crn]: tax.crn } } }, sched: { [next]: { active: 0, list: [{ name: 'A', picks: [tax.crn], out: [o.crn] }] } } } }), p = s.page; await p.clock.setFixedTime(new Date(stageDays('adddrop').start + 'T12:00:00'));
    await s.goto(); const line = p.locator('.next-missed li'); await line.waitFor(); assert.match(await line.innerText(), /^Waitlisted: Evidence/);
    await line.getByRole('button', { name: 'Put back Evidence' }).click(); await line.waitFor({ state: 'hidden' }); assert.ok((await picks(p)).includes(o.crn));
  },
  async 'the long-term plan asks one question and remembers the answer'(t) {
    const s = await t.open();
    await s.goto('plan');
    assert.ok((await mainText(s.page)).includes(yearAsk().text));
    await s.page.getByRole('button', { name: /^1L/ }).first().click();
    await s.page.getByRole('region', { name: data.nextTerm.label }).waitFor();
    const { profile } = await stateOf(s.page);
    assert.equal(profile.start, '202603'); assert.ok(profile.grad, 'graduation term set');
    await s.page.reload(); await t.ready(s.page);
    assert.ok(!(await mainText(s.page)).includes(yearAsk().text)); assert.ok(await s.page.getByRole('region', { name: data.nextTerm.label }).isVisible());
  },
  async 'schedules are separate, only those in use show, and removal can be undone'(t) {
    const { a, b } = sample(), s = await t.open({ state: on([a.crn], [b.crn]) });
    await s.goto();
    const tabs = s.page.getByRole('group', { name: 'My schedules' }).getByRole('button'), shown = () => s.page.locator('.classes .offer-title').allInnerTexts();
    assert.equal(await tabs.count(), 2); assert.deepEqual(await shown(), [a.title]);
    await tabs.nth(1).click(); assert.deepEqual(await shown(), [b.title]);
    await s.page.getByRole('button', { name: /^Remove / }).click(); assert.deepEqual([await picks(s.page, 0), await picks(s.page, 1)], [[a.crn], []]);
    await s.page.getByRole('button', { name: 'Undo' }).last().click(); assert.deepEqual(await picks(s.page, 1), [b.crn]);
    await more(s.page, 'Try another version'); await s.page.getByRole('button', { name: 'Start empty' }).click(); assert.equal(await tabs.count(), 3); assert.deepEqual(await picks(s.page, 2), []);
    await s.page.reload(); await t.ready(s.page); assert.equal(await tabs.nth(2).getAttribute('aria-pressed'), 'true', 'still open after a reload');
    await more(s.page, 'Delete Schedule C'); await more(s.page, 'Delete Schedule A'); await tabs.first().waitFor({ state: 'detached' }); assert.equal(await tabs.count(), 0, 'one schedule needs no tabs'); assert.deepEqual(await picks(s.page, 0), [b.crn]);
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
  async '"Not in" takes a clinic and its fieldwork off the schedule, and an old link to Bidding opens the schedule'(t) {
    const clinic = nextOfferings.find((o) => o.en === 'clinic' && o.pair?.length === 1 && o.m.length && !/^Advanced/.test(o.title)), crim = nextOfferings.find((o) => /^Criminal Law and Admin/.test(o.title) && o.en === 'open'), s = await t.open({ state: on([clinic.crn, clinic.pair[0], crim.crn]) }), p = s.page;
    await p.clock.setFixedTime(new Date(stageDays('adddrop').start + 'T12:00:00')); await s.goto('bid'); assert.match(await p.locator('h1').innerText(), / schedule$/);
    await p.getByLabel('Your seat in ' + clinic.title).selectOption({ label: 'Not in' }); assert.deepEqual(await picks(p), [crim.crn]); assert.equal(await p.evaluate(() => document.activeElement.textContent), 'Put back');
    assert.match(await p.locator('.next-sum').innerText(), new RegExp(`^${crim.u} units`)); assert.equal(await p.locator('.week-block').count(), crim.m.length); assert.match(await p.locator('.next-missed').innerText(), /Not in: .* and its fieldwork/);
    await p.getByRole('button', { name: 'Put back' }).click(); await p.getByText('is back on your schedule').first().waitFor(); assert.equal((await picks(p)).length, 3); await p.getByRole('button', { name: 'Undo' }).click(); assert.deepEqual(await picks(p), [crim.crn]);
    await p.getByRole('button', { name: `Remove ${clinic.title} from this list` }).click(); assert.equal(await p.locator('.next-missed').isVisible(), false);
  },
  async 'each class on the schedule asks "Got a seat?" once results are out, and a waitlisted one is never counted as sure'(t) {
    const pick = (re) => nextOfferings.find((o) => re.test(o.title) && o.en === 'open'), ev = pick(/^Evidence$/), admin = pick(/^Administrative Law$/), crim = pick(/^Criminal Law and Admin/), day = (id) => new Date(stageDays(id).start + 'T12:00:00');
    const s = await t.open({ state: { ...on([ev.crn, admin.crn, crim.crn]), profile: { start: '202603', grad: '202901' } } }), p = s.page, seat = p.getByLabel('Your seat in Evidence'), needs = p.locator('.next-needs');
    await p.clock.setFixedTime(day('bidding')); await s.goto(); await p.locator('.next-step', { hasText: /./ }).waitFor(); assert.equal(await p.locator('.seat-pick').count(), 0, 'not while bidding is open');
    await p.clock.setFixedTime(day('adddrop')); await p.reload(); await t.ready(p); await seat.waitFor(); assert.equal(await p.locator('.seat-pick').count(), 3); await p.locator('.next-sum', { hasText: '12 units. Your classes meet the rules for this term.' }).waitFor(); assert.equal(await needs.isVisible(), false, 'said once, beside the units'); for (const [i, o] of [ev, admin, crim].entries()) { const [, a, b] = o.m[0], at = (m) => `${Math.floor(m / 60) % 12 || 12}:${String(m % 60).padStart(2, '0')}`; assert.match(await p.locator('.classes li', { hasText: o.title }).locator('.classes-name p').first().innerText(), new RegExp(`${at(a)}.*–${at(b)}`), `start and end in the list, ${i}`); }
    await seat.focus(); await seat.selectOption({ label: 'Waitlisted' }); await needs.getByText(/^(Without the class you are waitlisted for, you have|You have no confirmed seat yet)/).waitFor(); assert.match(await p.locator('.next-sum').innerText(), /^12 units, 4 of them waitlisted/); assert.equal(await seat.evaluate((e) => e === document.activeElement), true); assert.equal(await p.locator('.week-block.is-wait[aria-label$=", waitlisted"]').count(), ev.m.length); assert.equal(await p.locator('.week-block.is-wait[aria-label$=", not confirmed"]').count(), 0, 'a class without an answer stays one without an answer');
    await t.nav(p, 'next'); assert.match(await mainText(p), /12 units, 4 of them waitlisted/); await t.nav(p, 'plan'); assert.match(await mainText(p), /12 units, 4 of them waitlisted/); assert.doesNotMatch(await mainText(p), /meet the rules for this term/);
    await t.nav(p, ''); await p.reload(); await t.ready(p); await seat.waitFor(); assert.equal(await seat.inputValue(), 'wait', 'kept');
    await seat.selectOption({ label: 'Not in' }); await p.getByText('Evidence is off your schedule').first().waitFor(); assert.equal(await p.evaluate(() => document.activeElement.textContent), 'Put back'); assert.ok(!(await picks(p)).includes(ev.crn));
    await p.getByRole('button', { name: 'Undo' }).click(); assert.ok((await picks(p)).includes(ev.crn)); assert.equal(await seat.inputValue(), 'wait');
  },
  async 'another class at this time is a swap, without a clash note, and can be undone'(t) {
    const pick = (re) => nextOfferings.find((o) => re.test(o.title) && o.en === 'open'), ev = pick(/^Evidence$/), crim = pick(/^Criminal Law and Admin/), s = await t.open({ state: on([ev.crn, crim.crn]) }), p = s.page;
    await s.goto('next/at-' + crim.crn); const row = p.locator('.crow').first(); assert.deepEqual([...new Set(await p.locator('.crow .cadd').allTextContents())], ['Swap']); assert.doesNotMatch(await p.locator('.cnote').allTextContents().then((l) => l.join()), /Clash/);
    const color = async (x) => { await p.locator('.week-block').first().waitFor(); return p.locator(`.week-block[data-title="${x.title}"]`).first().evaluate((e) => e.className.match(/week-t\d/)[0]); };
    await row.locator('.cadd').click(); await t.ready(p); assert.equal(new URL(p.url()).hash, '#/'); const now = await picks(p); assert.ok(now.length === 2 && now.includes(ev.crn) && !now.includes(crim.crn)); const was = await color(ev);
    await p.getByRole('button', { name: 'Undo' }).click(); assert.deepEqual(await picks(p), [ev.crn, crim.crn].sort()); await p.reload(); await t.ready(p); assert.equal(await color(ev), was, 'the same color after a reload');
  },
  async 'the schedule and a class say what stage enrollment is in'(t) {
    const s = await t.open({ state: on([]) }), to = (d) => s.page.clock.setFixedTime(new Date(d + 'T12:00:00')), { start, end } = stageDays('adddrop'), o = nextOfferings.find((x) => x.en === 'limited' && x.m.length);
    for (const [day, words] of [[end, /^You can add classes with free seats until .*Bidding is over\./], [stageDays('bidding').start, /^Bidding is open\. Submit your list by /]]) {
      await to(day); await s.goto(); await s.page.reload(); await t.ready(s.page); await s.page.locator('.next-step', { hasText: /./ }).waitFor(); assert.match(await s.page.locator('.next-step').innerText(), words);
    }
    await to(start); await s.goto('next/en=limited'); await s.page.getByRole('searchbox').fill(o.title); await s.page.locator('.offer-title', { hasText: o.title }).first().click(); const way = s.page.locator('.offer-stage'); await way.locator('strong').waitFor();
    assert.match(await way.innerText(), /Bidding is over\.|You can still apply/);
  },
  async 'exam or paper, a clinic with its fieldwork and the name of the schedule are the same on every page'(t) {
    const crim = nextOfferings.find((o) => /^criminal law and adm/i.test(o.title) && o.m.length), ok = (l, o) => l.every((x) => x.g !== o.g && !x.m.some((m) => o.m.some((n) => m[0] === n[0] && m[1] < n[2] && n[1] < m[2])));
    const byCrn = (c) => data.offering.get(`${next}-${c}`), seminar = nextOfferings.find((o) => o.pair?.length === 1 && o.m.length && ok([crim], o) && byCrn(o.pair[0]) && [byCrn(o.pair[0])].some((f) => !f.m.length && /fieldwork/i.test(f.title) && f.pair?.[0] === o.crn) && nextOfferings.filter((x) => /paper option/i.test(x.ev) && ok([crim, o], x)).length > 1), A = [crim];
    for (const o of nextOfferings) if (A.length < 3 && /paper option/i.test(o.ev) && ok([...A, seminar], o)) A.push(o); const field = byCrn(seminar.pair[0]), ids = [...A, seminar, field].map((o) => o.crn);
    const state = (active) => ({ v: 1, sched: { [next]: { active, list: [{ name: 'A', picks: ids }, { name: 'B', picks: [crim.crn] }, { name: 'C', picks: [] }] } } });
    for (const width of [1280, 390]) {
      const s = await t.open({ width, height: 844, state: state(0) }), p = s.page; await s.goto(); assert.equal(await p.locator('.week-loose').innerText(), `No set time: ${field.title}`); await p.getByRole('button', { name: 'Schedule A, 4 classes' }).waitFor();
      await p.getByRole('button', { name: 'Compare', exact: true }).click(); assert.equal(await p.locator('[data-row=exams] .cmp-lead').first().innerText(), '1 exam, 2 exam or paper'); assert.equal(await p.locator('[data-row=classes] td').first().locator('li').count(), 4); await p.keyboard.press('Escape');
      await p.getByRole('button', { name: 'More' }).first().click(); await p.getByText('Add to calendar').click(); const d = p.getByRole('dialog', { name: 'Add Schedule A to calendar' }); assert.ok((await d.innerText()).includes(`${field.title}, no set time`));
      const [file] = await Promise.all([p.waitForEvent('download'), d.getByRole('button', { name: 'Download calendar file' }).click()]); assert.match(file.suggestedFilename(), /^yls-(spring|fall)-\d{4}-schedule-a\.ics$/); await p.keyboard.press('Escape');
      await s.goto('changes'); await p.locator('main', { hasText: /your 2 schedules|changes? to your schedules/i }).waitFor(); assert.match(await p.locator('main').innerText(), /on your 2 schedules|your 2 schedules|changes? to your schedules/i); await s.goto(''); await s.goto('changes'); assert.doesNotMatch(await p.locator('main').innerText(), /last visit/, 'still the first visit');
    }
    const link = 's/' + await encodeShare({ kind: 'schedule', term: next, crns: ids, name: 'A' }); // the very schedule one has, opened by someone who is on another one
    for (const active of [0, 1, 2]) { const s = await t.open({ width: active ? 390 : 1280, height: 844, state: state(active) }); await s.goto(link); await s.page.getByRole('button', { name: 'Compare', exact: true }).click(); const text = await s.page.getByRole('dialog', { name: 'Compare with my schedule' }).innerText(); assert.ok(text.includes(`You share ${crim.title}.`) && text.includes('Schedule B'), text); }
  },
  async 'two classes with one short name never read the same on the week, in Compare and on paper'(t) {
    const con = nextOfferings.filter((o) => /^Advanced Constitutional Law: /.test(o.title) && o.m.length).slice(0, 2); if (con.length < 2) return; const who = con.map((o) => o.prof[0].split(' ').at(-1)), state = { v: 1, sched: { [next]: { active: 0, list: [{ name: 'A', picks: con.map((o) => o.crn) }, { name: 'B', picks: [con[0].crn] }, { name: 'C', picks: [] }] } } };
    for (const width of [390, 1280]) {
      const s = await t.open({ width, height: 844, state }), p = s.page, seen = async () => { await p.waitForTimeout(200); const l = (await p.locator('.week-block').evaluateAll((b) => b.map((x) => x.querySelector('.week-title').textContent.replace(/\u00ad/g, '') + ' | ' + x.textContent.replace(/\u00ad/g, '')))); return l; };
      await s.goto(); const ok = (l) => { const names = new Set(l.map((x) => x.split(' | ')[0])); assert.ok(names.size >= 2, l.join('\n')); for (const x of l) assert.ok(who.some((w) => x.includes(w)), x); }; ok(await seen());
      if (width > 400) { await p.emulateMedia({ media: 'print' }); await p.evaluate(() => dispatchEvent(new Event('beforeprint'))); ok(await seen()); await p.evaluate(() => dispatchEvent(new Event('afterprint'))); await p.emulateMedia({ media: 'screen' }); }
      await p.getByRole('button', { name: 'Compare', exact: true }).click(); const d = p.locator('dialog[open]'); await d.locator('tr[data-row=classes]').waitFor(); for (const w of who) assert.ok((await d.locator('tr[data-row=classes]').innerText()).includes(w)); for (const x of await d.locator('tr[data-row=exams] li').allInnerTexts()) assert.match(x, /\(\w+\)/); assert.deepEqual(s.problems, []); await s.close();
    }
  },
  async 'two of my schedules can be compared and opened'(t) {
    const l = data.offerings.filter((o) => o.t === next && o.m.length), pick = (g) => l.find((o) => o.g === g).crn;
    const s = await t.open({ state: { v: 1, profile: { start: '202603', grad: '202901' }, sched: { [next]: { active: 0, list: [{ name: 'A', picks: [pick('evidence')] }, { name: 'B', picks: [pick('administrative-law')] }, { name: 'C', picks: [] }] } } } });
    await s.goto(); await s.page.getByRole('button', { name: 'Compare', exact: true }).click();
    const d = s.page.getByRole('dialog'); await d.locator('.cmp').waitFor(); assert.match(await d.innerText(), /Evidence[\s\S]*Administrative Law/);
    assert.match(await d.locator('[data-row=sizes]').innerText(), /\d+ enrolled .*(Spring|Fall) 20\d\d/); assert.match(await d.locator('[data-row=exams]').innerText(), /1 exam/);
    const same = d.locator('.cmp-same'); assert.match(await same.locator('summary').innerText(), /^The same in both: .*papers/); assert.equal(await same.locator('dl').isVisible(), false, 'what is equal is folded');
    await same.locator('summary').click(); assert.match(await same.locator('[data-row=papers]').innerText(), /None/);
    assert.match(await d.locator('.cmp-foot').innerText(), /In use now/);
    await d.getByRole('button', { name: 'Use this one' }).click(); assert.equal((await stateOf(s.page)).sched[next].active, 1);
    await s.page.locator('.toast').getByText('Now on Schedule B.').waitFor(); await s.page.getByRole('button', { name: 'Undo' }).click(); assert.equal((await stateOf(s.page)).sched[next].active, 0);
  },
  async 'three schedules are compared at once on a computer, and two at a time on a phone'(t) {
    const l = nextOfferings.filter((o) => o.gm === 1 && o.m.length && !o.req.includes('first')).filter((o, i, a) => a.findIndex((x) => x.g === o.g) === i), state = on([l[0].crn, l[1].crn], [l[1].crn, l[2].crn, l[3].crn], [l[4].crn]);
    const show = async (o) => { const s = await t.open({ state, ...o }); await s.goto(); await s.page.getByRole('button', { name: 'Compare', exact: true }).click(); await s.page.locator('.cmp').waitFor(); return s.page; };
    const heads = (p) => p.locator('.cmp-name').allInnerTexts(), big = await show({}); assert.deepEqual(await heads(big), ['Schedule A', 'Schedule B', 'Schedule C']); assert.equal(await big.getByRole('button', { name: /^Use this one/ }).count(), 2);
    for (const width of [390, 360]) {
      const p = await show({ width, height: 780 }); assert.deepEqual(await heads(p), ['Schedule A', 'Schedule B']);
      await p.getByRole('button', { name: 'B and C' }).click(); assert.deepEqual(await heads(p), ['Schedule B', 'Schedule C']); assert.ok(await p.getByRole('button', { name: 'B and C' }).evaluate((e) => e === document.activeElement));
      assert.equal(await p.evaluate(() => { const d = document.querySelector('dialog'); return Math.max(d.scrollWidth - d.clientWidth, document.documentElement.scrollWidth - innerWidth); }), 0, 'nothing scrolls sideways');
      assert.ok(await p.locator('.cmp-size').evaluateAll((e) => e.length > 0 && e.every((x) => x.getClientRects().length === 1 && x.getBoundingClientRect().right <= innerWidth)), 'a size and its term stay on one line');
      assert.ok(await p.getByRole('button', { name: 'Use this one: Schedule C' }).evaluate((b) => b.getBoundingClientRect().bottom <= innerHeight), 'the action is always in reach');
      await p.getByRole('button', { name: 'Use this one: Schedule C' }).click(); assert.equal((await stateOf(p)).sched[next].active, 2);
    }
  },
  async 'a new or different schedule starts with the whole class list, and the same one keeps the filters'(t) {
    const { a, b } = sample(), s = await t.open({ state: on([a.crn]) }), p = s.page, box = p.getByRole('searchbox'), count = p.locator('.cstatus .count'); await s.goto('next');
    const dirty = async () => { await box.fill('zzzz'); await p.waitForTimeout(500); assert.match(await count.innerText(), /^0 of/); }, add = async () => { await p.locator('.next-open:visible, .week-empty a').first().click(); await box.waitFor(); await p.waitForTimeout(150); };
    const whole = async (why) => { assert.equal(await box.inputValue(), '', why); assert.match(await count.innerText(), /^\d+ classes$/, why); assert.equal(new URL(p.url()).hash, '#/next', why); };
    await dirty(); await t.nav(p, ''); await add(); assert.equal(await box.inputValue(), 'zzzz', 'the same schedule keeps the search');
    await t.nav(p, ''); await p.locator('.next-more > button').click(); await p.getByRole('button', { name: 'Try another version' }).click(); await p.getByRole('button', { name: 'Start empty' }).click(); await add(); await whole('a new schedule');
    await dirty(); await t.nav(p, ''); await p.getByRole('button', { name: /^Schedule A/ }).click(); await p.goBack(); await t.ready(p); await whole('Back, on a different schedule');
    await dirty(); await t.nav(p, ''); await p.getByRole('button', { name: /^Schedule B/ }).click(); await t.nav(p, 'next/at-' + b.crn); assert.match(await p.locator('.cchips').innerText(), /At the same time as/, 'a link that asks for something still gets it');
  },
  async 'my classes say what needs permission or has limited enrollment'(t) {
    const of = (en) => nextOfferings.find((o) => o.en === en && !o.req.includes('first')), l = ['permission', 'limited', 'open', 'clinic'].map(of), s = await t.open({ state: on(l.map((o) => o.crn)) }); await s.goto();
    const row = (o) => s.page.locator('.classes > li').filter({ has: s.page.locator(`[data-f="o${o.crn}"]`) });
    assert.match(await row(l[0]).innerText(), /Needs the professor’s permission|ask the professor/); assert.match(await row(l[1]).innerText(), /Limited seats/); assert.doesNotMatch(await row(l[2]).innerText(), /permission|limited/i);
    const how = row(l[3]).locator('.classes-how'); await how.getByText(/./).waitFor({ timeout: 8000 }); assert.equal((await row(l[3]).innerText()).match(/\bask\b/gi)?.length ?? 0, /\bask\b/i.test(await how.innerText()) ? 1 : 0, 'said once');
    const week = s.page.locator('.week-block'), marked = await week.evaluateAll((e) => e.map((x) => x.getAttribute('aria-label')));
    assert.ok(marked.every((x) => !/not confirmed/.test(x)), 'before the first answer no seat is known, so the week marks none as less sure than another');
  },
  async 'dashed means no confirmed seat: the week says so, and from the first answer on only "In" is solid'(t) {
    const of = (re) => nextOfferings.find((o) => re.test(o.title) && o.en === 'open' && o.m.length), ev = of(/^Evidence$/), crim = of(/^Criminal Law and Admin/), limited = nextOfferings.find((o) => o.en === 'limited' && o.m.length && !o.hid && !clashesWith(o, [ev, crim]).length);
    for (const width of [1366, 390]) {
      const s = await t.open({ width, height: 844, state: on([ev.crn, crim.crn]) }), p = s.page, key = p.locator('.week-key'), dashed = () => p.locator('.week-block.is-wait').evaluateAll((l) => [...new Set(l.map((e) => e.dataset.title))].sort()); await p.clock.setFixedTime(new Date(stageDays('adddrop').start + 'T12:00:00')); await s.goto();
      const seat = (o) => p.getByLabel(`Your seat in ${o.title}`), held = p.getByText('We cannot see who has a seat.'); await seat(ev).waitFor(); await p.waitForTimeout(300); assert.deepEqual(await dashed(), []); assert.equal(await key.count(), 0, 'nothing to explain'); assert.ok(await held.isVisible());
      await seat(ev).selectOption({ label: 'In' }); assert.deepEqual(await dashed(), [crim.title]); assert.equal(await key.innerText(), 'Dashed: no confirmed seat yet');
      await seat(crim).selectOption({ label: 'In' }); assert.deepEqual(await dashed(), []); assert.equal(await key.count(), 0); assert.equal(await held.count(), 0, 'every seat is known'); await s.close();
    }
    // A class with limited seats is no exception: one dashed class beside solid ones without a seat would call those sure.
const s = await t.open({ width: 390, height: 844, state: on([ev.crn, limited.crn]) }), p = s.page; await p.clock.setFixedTime(new Date(stageDays('adddrop').start + 'T12:00:00')); await s.goto(); await p.locator('.seat-pick').first().waitFor(); assert.equal(await p.locator('.week-block.is-wait').count(), 0);
    await p.locator('.seat-pick').first().selectOption({ label: 'In' }); assert.ok(await p.locator('.week-block.is-wait').count() > 0); await s.close();
  },
  async 'seats: the needs and My plan count confirmed ones, a link and a page on paper say they are a plan, and "In my plan" counts a course once'(t) {
    const of = (re, prof = '') => nextOfferings.find((o) => re.test(o.title) && o.prof.join().includes(prof)), ev = of(/^Evidence$/), admin = of(/^Administrative Law$/), crim = of(/^Criminal Law and Administration$/, 'Kahan'); if (![ev, admin, crim].every(Boolean)) return;
    for (const width of [1440, 390]) {
      const s = await t.open({ width, height: 844, state: { ...on([ev, admin, crim].map((o) => o.crn)), profile: { start: '202603', grad: '202901', joint: false } } }), p = s.page, paper = async () => { await p.evaluate(() => dispatchEvent(new Event('beforeprint'))); return p.locator('.paper').textContent(); }; await p.clock.setFixedTime(new Date(stageDays('adddrop').start + 'T12:00:00')); await s.goto();
      const seat = (o) => p.getByLabel(`Your seat in ${o.title}`); await seat(ev).waitFor(); assert.match(await paper(), /A plan, not proof of a seat in any class\./);
      await seat(ev).selectOption({ label: 'In' }); await seat(admin).selectOption({ label: 'Waitlisted' }); const said = 'Your confirmed seats make 4 of at least 12 units.'; await p.locator('.next-needs').getByText(said).waitFor(); assert.match(await p.locator('.next-needs').innerText(), /You still need 5 more graded units .* and Criminal Law now or later\.$/); assert.match(await paper(), /No confirmed seat yet in Administrative Law and Criminal Law and Administration\./);
      await t.nav(p, 'plan'); await p.getByText(said).waitFor(); await p.getByText('4 with a confirmed seat, 5 more').waitFor(); assert.equal(await p.locator('.plan-card').getByText('No confirmed seat yet').count(), 1);
      await t.nav(p, 'next/plan=1'); await p.locator('.crow').first().waitFor(); assert.equal(await p.locator('.crow').count(), 3, 'the other section of Criminal Law is not in the plan'); assert.deepEqual(s.problems, []); await s.close();
      const r = await t.open({ width, height: 844 }); await r.goto('s/' + await encodeShare({ kind: 'schedule', term: next, crns: [ev.crn, admin.crn], by: 'Maya', on: '2027-01-01' })); await r.page.getByText('A plan, not proof of a seat in any class.').waitFor(); assert.match(await mainText(r.page), /free seats/); await r.close();
    }
  },
  async 'what a class usually needs first stands in its row, not among the problems, and the head counts the exams'(t) {
    const o = nextOfferings.find((x) => /^Corporate Taxation/.test(x.title)) ?? nextOfferings.find((x) => x.en === 'open' && data.group.get(x.g).pre?.length), s = await t.open({ state: on([o.crn]) }), p = s.page; await s.goto();
    await p.locator('.classes-how', { hasText: /Usually needs/ }).waitFor(); assert.equal(await p.locator('.next-issues li').count(), 0); assert.match(await p.locator('.next-mine header p').innerText(), /^(\d+|No) exam/);
  },
  async 'a class that clashes is added under Courses, and the choice opens right there'(t) {
    const [a, b] = clashingPair(); for (const width of [1280, 390]) {
      const s = await t.open({ width, state: on([a.crn]) }), p = s.page; await s.goto('next/q=' + b.crn); await p.locator(`.crow[data-id="${b.id}"] .cadd`).click(); const d = p.getByRole('dialog'); await p.waitForTimeout(400); if (await d.count()) await p.keyboard.press('Escape');
      await p.locator('.cbar').getByRole('button', { name: /^Clash: choose one/ }).click(); await d.getByRole('button', { name: `Keep this one: ${b.title}` }).first().click(); await p.waitForTimeout(300); assert.ok(!(await picks(p)).includes(a.crn)); assert.equal(await p.locator('.cbar').getByRole('button').count(), 0, 'and the line goes');
    }
  },
  async 'a full schedule gets alternatives, another version starts from a copy, and a new page leaves nothing behind'(t) {
    const l = data.offerings.filter((o) => o.t === next && o.m.length && o.en === 'open' && !o.u2 && o.u >= 3), hit = (a, b) => a.m.some((x) => b.m.some((y) => x[0] === y[0] && x[1] < y[2] && y[1] < x[2])), full = [];
    for (const o of l) if (full.reduce((k, x) => k + x.u, 0) + o.u <= 16 && !full.some((x) => x.g === o.g || hit(x, o))) full.push(o);
    const s = await t.open({ state: on(full.map((o) => o.crn)) });
    await s.goto(); assert.match(await s.page.locator('.classes').innerText(), /\d+ enrolled(, \d+ seats)? in (Fall|Spring) 20\d\d/, 'enrollment shows on the first load');
    await s.page.locator('.next-more > button').click(); assert.equal(await s.page.getByRole('button', { name: 'Build a schedule for me' }).count(), 1, 'the way back to the builder stays'); await s.page.keyboard.press('Escape');
    await more(s.page, 'Try another version');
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
    await add(ask); await toast.getByText(/^Added(, now [\d to]+ units?)?\. (Ask the professor for permission|Bidding is over\. Ask the professor if a place is still free)/).waitFor(); assert.match(await s.page.locator('.cbar').innerText(), /units? of at least 12/);
    await add(half); await toast.getByText(/^Added.*\. It is taken together with its fieldwork\./).waitFor(); await toast.getByRole('button', { name: 'Add fieldwork' }).click(); assert.ok((await picks(s.page)).includes(half.pair[0]));
    if (data.offering.get(`${next}-${half.pair[0]}`).u2) await s.page.getByRole('dialog', { name: 'How many units?' }).getByRole('button', { name: 'Decide later' }).click();
    await s.page.getByRole('searchbox').fill(open.title); await s.page.locator(`[data-id="${open.id}"] .offer-title`).click(); await s.page.locator('.offer-main').click(); await s.page.getByRole('button', { name: /^Remove from my schedule/ }).waitFor(); // the panel stays and says so
    assert.ok((await picks(s.page)).includes(open.crn));
  },
  async 'a class can be exchanged, and sharing names the schedule'(t) {
    const { a, b } = sample(), s = await t.open({ state: on([a.crn], [b.crn]) }); await s.goto();
    await more(s.page, 'Share'); await s.page.getByRole('dialog', { name: 'Share Schedule A' }).waitFor(); await s.page.keyboard.press('Escape');
    await s.page.locator('.week-block').first().click(); assert.equal(await s.page.getByRole('link', { name: 'Find another class at this time' }).getAttribute('href'), `#/next/at-${a.crn}`);
  },
  async 'the open question about units leads to its answer, and a class opens beside a page that keeps its left edge'(t) {
    const o = nextOfferings.find((x) => x.u2 && x.m.length && !x.req.includes('first')), s = await t.open({ state: on([o.crn]), width: 1440, height: 900 }), p = s.page; await s.goto();
    await p.locator('.next-sum button').click(); const pick = p.locator(`[data-f="u${o.crn}"]`); assert.ok(await pick.evaluate((e) => e === document.activeElement)); await pick.selectOption(String(o.u2)); await p.locator('.next-sum button').waitFor({ state: 'detached' });
    await t.nav(p, 'next'); const left = () => p.locator('.crow h2').first().evaluate((e) => e.getBoundingClientRect().left), was = await left(), top = await p.evaluate(() => scrollY); await p.locator('.crow .offer-title').nth(1).click(); await p.locator('dialog.side').waitFor(); assert.equal(await left(), was); assert.ok(Math.abs(await p.evaluate(() => scrollY) - top) <= 1, 'the page does not move');
    assert.match(await p.locator('.offer-facts li').first().innerText(), /enrolled|No past enrollment/);
  },
  async 'what speaks against a class is said on every page: fall starters only, too many units, another section'(t) {
    const all = data.offerings.filter((o) => o.t === next), second = all.find((o) => o.yl && o.en === 'limited' && data.group.get(o.g).yl?.from === 'fall'), crim = all.filter((o) => o.g === 'criminal-law-and-administration'), a = crim.find((o) => o.en === 'open'), b = crim.find((o) => o.en === 'permission');
    if (second) {
      const s = await t.open({ state: on([second.crn]) }), p = s.page, says = /Only if you took it in fall/i; await s.goto(''); await p.locator('.next-issues').getByText(says).waitFor();
      await s.goto('prof/' + data.profs.find((x) => x.name === second.prof[0]).id); await p.getByText(says).first().waitFor(); await p.emulateMedia({ media: 'print' }); assert.ok(await p.getByText(says).first().isVisible(), 'on paper, too'); await p.emulateMedia({ media: 'screen' });
      await s.goto('course/' + second.g); await p.getByText(says).first().waitFor(); await s.goto('courses/next'); await p.locator('.crow').first().waitFor();
    }
    if (a && b) {
      const s = await t.open({ state: on([a.crn]) }), p = s.page; await s.goto('course/' + a.g); await p.getByRole('button', { name: /^Swap/ }).click(); await p.waitForFunction((c) => { const x = JSON.parse(localStorage.getItem('yls-planner.v1')).sched; return Object.values(x)[0].list[0].picks.join() === c; }, b.crn);
    }
    const full = []; for (const o of all) if (o.en === 'open' && o.m.length && !o.u2 && o.u > 3 && !o.req.length && full.reduce((n, x) => n + x.u, 0) < 17 && !full.some((x) => x.g === o.g || x.m.some((m) => o.m.some((n) => m[0] === n[0] && m[1] < n[2] && n[1] < m[2])))) full.push(o);
    const s = await t.open({ state: { ...on(full.map((o) => o.crn)), profile: { start: '202603', grad: '202901' } } }); await s.goto(''); await s.page.getByText(/over the maximum of 16/).first().waitFor(); await s.page.waitForTimeout(600); assert.doesNotMatch(await s.page.locator('main').innerText(), /meet the rules/);
  },
  async 'classes under a new number: the schedule follows, and one line says so until it is read'(t) {
    const [a, b] = t.nextOfferings.filter((o) => o.m.length && o.u && !o.pair && !o.yl).slice(0, 2), state = { v: 1, sched: { [t.next]: { active: 0, list: [{ name: 'A', picks: ['99991', b.crn] }], g: { 99991: a.g, [b.crn]: b.g } } } };
    const s = await t.open({ state, width: 390, height: 844 }), p = s.page; await p.route(/data\/(core|next)\.json/, async (r) => { if (r.request().method() === 'HEAD') return r.continue(); const x = await r.fetch(), j = await x.json(); j.terms.find((y) => y.code === j.next).moved = { 99991: a.crn }; await r.fulfill({ response: x, json: j }); });
    await s.goto(''); const line = p.locator('.changes-line', { hasText: 'new number' }); assert.match(await line.innerText(), new RegExp(`CRN ${a.crn}\\. Your schedule has it\\.`)); assert.deepEqual((await t.stateOf(p)).sched[t.next].list[0].picks, [a.crn, b.crn]); assert.equal(await p.getByText('no longer in the YLS catalog').count(), 0);
    await p.reload(); await t.ready(p); assert.equal(await line.count(), 1); await line.getByRole('button', { name: 'Got it' }).click(); assert.equal(await line.count(), 0); await p.reload(); await t.ready(p); assert.equal(await line.count(), 0);
  },
};
