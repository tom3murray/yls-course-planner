// The Courses page: next term's classes (#/next) and every course (#/courses).
import { stageDays, assert, clashingPair, data, nav, next, nextOfferings, stateOf } from '../helpers.mjs';
import { fullName } from '../../../site/js/lib/planops.js';
import { encodeShare } from '../../../site/js/lib/share.js';

const mine = { v: 1, profile: { start: '202603', grad: '202901' } }, L = data.nextTerm.label;
const sched = (...picks) => ({ ...mine, sched: { [next]: { active: 0, list: [{ name: 'A', picks }, { name: 'B', picks: [] }, { name: 'C', picks: [] }] } } });
// Ticks choices of one filter, by the start of their words, and closes its list.
const field_ = (p) => p.locator('main').getByRole('searchbox').first();
const tick = async (p, key, ...words) => { const b = p.locator(`[data-filter=${key}]`); await b.click(); for (const w of words) await p.locator(`#f-${key}`).getByRole('checkbox', { name: new RegExp('^' + w) }).click(); await p.keyboard.press('Escape'); };
const search = (s) => s.page.locator('main input[type=search]');

export default {
  async 'next term: a clinic and its fieldwork are one line, added, undone and removed together, and advanced clinics come last'(t) {
    const o = nextOfferings.find((x) => /: Seminar$/.test(x.title) && x.pair?.length === 1 && data.offering.get(`${next}-${x.pair[0]}`).pair?.[0] === x.crn), f = data.offering.get(`${next}-${o.pair[0]}`), name = o.title.replace(': Seminar', ''), both = [o.crn, f.crn].sort();
    for (const width of [1280, 390]) {
      const s = await t.open({ width, height: 844, state: mine }), p = s.page, row = p.locator(`article[data-id="${o.id}"]`), picks = async () => [...((await stateOf(p)).sched?.[next]?.list[0].picks ?? [])].sort(); await s.goto('next/part=clinic'); await p.getByRole('heading', { name: 'Advanced clinics, for students who took the first one' }).waitFor({ state: 'attached' });
      await search(s).fill(name); await row.waitFor(); assert.equal(await p.locator(`article[data-id="${f.id}"]`).count(), 0); assert.equal(await row.locator('h2').innerText(), name); assert.match(await row.innerText(), new RegExp(`${o.u + f.u} units, seminar and fieldwork`));
      await row.getByRole('button', { name: new RegExp('^Add ' + name) }).click(); const toast = p.locator('.toast'); await toast.getByText('Added, seminar and fieldwork').waitFor(); assert.deepEqual(await picks(), both); await toast.getByRole('button', { name: 'Undo' }).click(); assert.deepEqual(await picks(), []);
      await row.locator('.offer-title').click(); const d = p.getByRole('dialog', { name, exact: true }); await d.getByRole('button', { name: /^Add to/ }).click(); await p.waitForFunction(() => /^Remove|^Added/.test(document.querySelector('.offer-main')?.textContent ?? 'Added')); assert.deepEqual(await picks(), both, 'from the details too');
      if (width > 500) await p.keyboard.press('Escape'); await row.getByRole('button', { name: new RegExp('^Remove ' + name) }).click(); assert.deepEqual(await picks(), []); assert.deepEqual(s.problems, []); await s.close();
    }
  },
  async 'how to enroll: while bidding is ahead the filter finds the clinics whose rows say so, and shows apart those that say nothing'(t) {
    const s = await t.open({ state: mine }), p = s.page, bid = stageDays('bidding'); await p.clock.setFixedTime(new Date(bid.start + 'T16:00:00Z')); await s.goto('next/en=permission&part=clinic'); await p.getByRole('heading', { name: 'These do not say how to enroll' }).waitFor({ state: 'attached' });
    const l = await p.locator('.vlist-row').evaluateAll((rows) => rows.map((r) => (r.querySelector('.cpart') ?? r.querySelector('.c-size')).textContent)), cut = l.indexOf('These do not say how to enroll'), said = l.slice(0, cut).filter((x) => !/^Advanced clinics/.test(x));
    assert.ok(said.length > 10); const at = /permission|Only if you (were in the clinic before|took it in (fall|spring))/i; assert.ok(said.every((x) => at.test(x)), said.find((x) => !at.test(x))); assert.ok(l.slice(cut + 1).every((x) => /Ask the clinic how to enroll|Only if you (were in the clinic before|took it in)/.test(x))); await s.close();
  },
  async 'how to enroll: once bidding is over a clinic says that applications are closed and whom to ask, and the filter asks the same'(t) {
    for (const width of [1280, 390]) {
      const s = await t.open({ width, height: 844, state: mine }), p = s.page, res = stageDays('results'); await p.clock.setFixedTime(new Date(res.start + 'T16:00:00Z')); await s.goto('next/en=application&part=clinic'); await p.waitForFunction(() => location.hash === '#/next/en=permission&part=clinic');
      await p.locator('.c-way', { hasText: /^bidding over, ask the clinic$/i }).filter({ visible: true }).first().waitFor(); const l = await p.locator('.crow').evaluateAll((rows) => rows.map((r) => r.querySelector('.c-way')?.textContent ?? r.textContent)), ok = /^Bidding over, ask the (clinic|professor)$|^Only if you (were in the clinic before|took it in (fall|spring))$|^Students were chosen before bidding$|^Apply by /;
      assert.ok(l.length > 20); assert.ok(l.every((x) => ok.test(x)), l.find((x) => !ok.test(x))); assert.equal(await p.getByRole('heading', { name: 'These do not say how to enroll' }).count(), 0); assert.deepEqual(s.problems, []); await s.close();
    }
  },
  async 'another section: what it clashes with is said before, one press puts it in the place of the other, and each leads to the other'(t) {
    const real = (o) => o.m.length && o.en !== 'clinic' && !o.pair?.length && !o.u2 && !o.req.includes('first'), meet = (a, b) => a.m.some(([d, x, y]) => b.m.some(([e, v, z]) => d === e && x < z && v < y)); let a, b, c;
    for (a of nextOfferings.filter(real)) if ((b = nextOfferings.find((o) => real(o) && o.g === a.g && o !== a)) && (c = nextOfferings.find((o) => real(o) && o.g !== a.g && meet(o, b) && !meet(o, a)))) break;
    if (!b || !c) return; const words = `Another section is on your schedule, and this one clashes with ${c.title}`;
    for (const width of [1280, 390]) {
      const s = await t.open({ width, height: 844, state: sched(a.crn, c.crn) }), p = s.page, row = (o) => p.locator(`article[data-id="${o.id}"]`), picks = async () => (await stateOf(p)).sched[next].list[0].picks; await s.goto('next'); await search(s).fill(b.title);
      await row(b).getByText(words).waitFor(); const swap = row(b).locator('.cadd'); await swap.getByText('Swap', { exact: true }).or(swap.filter({ hasText: /^Swap$/ })).first().waitFor(); assert.match(await swap.getAttribute('aria-label'), /^Swap .*section for /);
      await row(b).locator('.offer-title').click(); const d = p.locator('dialog[open]'); await d.locator('.offer-notes').getByText(`Clashes with ${c.title}.`).waitFor(); assert.match(await d.locator('.offer-main').innerText(), /^Swap with .*section$/);
      await d.locator('.offer-other').first().click(); await d.getByRole('button', { name: /^Remove from/ }).waitFor(); assert.equal(await p.locator('dialog[open]').count(), 1); assert.match(await d.locator('.offer-other').first().innerText(), /^Also with /); await p.keyboard.press('Escape'); await d.waitFor({ state: 'detached' });
      await swap.click(); await p.locator('.toast').getByText(`${b.title} is now with`).waitFor(); assert.deepEqual([...await picks()].sort(), [b.crn, c.crn].sort()); await row(a).getByText('Another section is on your schedule', { exact: true }).waitFor(); await p.locator('.toast').getByRole('button', { name: 'Undo' }).click(); assert.deepEqual([...await picks()].sort(), [a.crn, c.crn].sort()); assert.deepEqual(s.problems, []); await s.close();
    }
  },
  async 'the times of every class are in full at every width, also beside the words that say why a search found it'(t) {
    for (const width of [360, 390, 600, 761, 880, 901, 1024, 1100]) {
      const s = await t.open({ width, height: 2400, state: mine }), p = s.page; await s.goto(''); for (const route of ['next/q=corporate', 'next/part=clinic', 'next/sort=name']) {
        await nav(p, 'about'); await nav(p, route); await p.locator('.crow').first().waitFor(); const bad = await p.evaluate(() => [...document.querySelectorAll('.crow')].flatMap((r) => { const R = r.getBoundingClientRect(), B = r.querySelector('.cadd').getBoundingClientRect(), dy = innerWidth < 761 ? 8 : 3; return [...r.querySelectorAll('.c-when>span>span,.c-prof')].filter((e) => [...e.getClientRects()].some((x) => x.right > R.right + 1 || (x.right > B.left + 1 && x.top < B.bottom - dy && x.bottom > B.top + dy && innerWidth > 760)) || e.scrollWidth > e.clientWidth + 1 && getComputedStyle(e).overflowX !== 'visible').map((e) => e.textContent); }));
        assert.deepEqual(bad, [], `${width} ${route}`);
      }
      await s.close();
    }
  },
  async 'with a size asked for, a row on a phone names a class of that size first'(t) {
    const s = await t.open({ width: 390 }), p = s.page; await s.goto('courses/size=small'); await p.locator('.crow').first().waitFor();
    const rows = await p.locator('.crow').evaluateAll((l) => l.map((r) => [r.getAttribute('aria-label'), [...r.querySelectorAll('.c-brief')].filter((x) => x.offsetParent && /enrolled/.test(x.textContent)).map((x) => x.textContent)])); assert.ok(rows.length > 10 && rows.some(([n]) => n.startsWith('Property')));
    assert.deepEqual(rows.filter(([, l]) => l.length && !l.some((x) => +/^\d+/.exec(x)[0] <= 15)), []);
  },
  async 'filters on a phone: an open list stays under the title and the button, and a start of 10 AM holds'(t) {
    for (const view of ['next', 'courses']) {
      const s = await t.open({ width: 390, height: 664, state: mine }), p = s.page; await s.goto(view); await p.locator('.cfilter-btn').tap(); const d = p.locator('dialog[open]'); await d.waitFor(); for (const b of await p.locator('[data-filter]').all()) await b.evaluate((e) => e.click());
      const over = await p.evaluate(async () => { const d = document.querySelector('dialog'), bad = new Set(); for (let y = 0; y <= d.scrollHeight - d.clientHeight; y += 30) { d.scrollTop = y; for (const k of ['.dialog-head', '.cdone']) { const box = d.querySelector(k), r = box.getBoundingClientRect(); for (let x = r.left + 20; x < r.right - 10; x += 15) for (const at of [0.3, 0.5, 0.8]) { const e = document.elementFromPoint(x, r.top + r.height * at); if (e && !box.contains(e) && e !== d) bad.add(k + ' ' + e.className); } } } return [...bad]; }); assert.deepEqual(over, [], view);
      if (view === 'next') { await p.getByLabel('Starts at or after').selectOption('600'); await p.locator('.cdone').tap(); await p.waitForFunction(() => location.hash === '#/next/from=600'); const early = new Set(nextOfferings.filter((o) => o.m.some((m) => m[1] < 600)).map((o) => o.id)); assert.ok(early.size); assert.ok((await p.locator('.crow').evaluateAll((l) => l.map((e) => e.dataset.id))).every((id) => !early.has(id))); await p.getByRole('button', { name: 'Remove filter: Starts at 10 AM or later' }).waitFor(); }
      assert.deepEqual(s.problems, []); await s.close();
    }
  },
  async 'a topic: why a course was found, when its title does not show it'(t) {
    const s = await t.open({ state: mine }), p = s.page; await s.goto('courses'); await search(s).fill('corporate'); assert.match(await p.locator('.crow').first().innerText(), /Business Organizations[^]*The main course on corporate law/);
    await p.getByRole('heading', { name: 'Mentioned in the description' }).waitFor(); assert.ok(await p.locator('.cwhy strong', { hasText: /corporate/i }).count() > 0); await search(s).fill('evidence'); await p.waitForTimeout(300); assert.equal(await p.locator('.cwhy', { hasText: /corporate/i }).count(), 0); assert.deepEqual(s.problems, []); await s.close();
  },
  async 'next term: add from the list, see the clash in words, the bar and the details'(t) {
    const [a, b] = clashingPair();
    for (const width of [1280, 390]) {
      const s = await t.open({ width, height: width > 500 ? 800 : 844, state: sched() }); await s.goto('next');
      assert.equal(await s.page.locator('h1').innerText(), `${L} classes`);
      const bar = s.page.getByRole('region', { name: 'My schedule' }), row = (o) => s.page.locator(`article[data-id="${o.id}"]`);
      assert.match(await bar.innerText(), /No classes yet/);
      await search(s).fill(a.title); await row(a).getByRole('button', { name: /^Add / }).click();
      if (a.u2) await s.page.getByRole('dialog', { name: 'How many units?' }).getByRole('button', { name: 'Decide later' }).click(); assert.deepEqual((await stateOf(s.page)).sched[next].list[0].picks, [a.crn]); assert.match(await bar.innerText(), /^\d.*units? of at least 12/);
      assert.equal((await row(a).locator('.cadd').innerText()).trim(), 'Remove');
      await search(s).fill(b.title); await row(b).getByText(`Clashes with ${a.title}`).waitFor();
      await row(b).locator('.offer-title').click(); await s.page.getByRole('dialog', { name: b.title }).waitFor(); await s.page.keyboard.press('Escape');
      assert.ok(await s.page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), 'nothing sticks out');
      await bar.getByRole('link', { name: 'View schedule' }).click(); await s.page.waitForFunction(() => location.hash === '#/');
    }
  },
  async 'filters narrow the list, have names, stay while the page is open, and come off one by one'(t) {
    const s = await t.open({ state: sched() }); await s.goto('next'); const count = async () => parseInt(await s.page.locator('main .count').innerText(), 10), all = await count();
    await s.page.getByRole('button', { name: 'Filters' }).click(); await s.page.getByRole('button', { name: /^Exam \d+$/ }).click(); const exam = await count();
    await tick(s.page, 'units', '3 units'); const both = await count(); assert.ok(both < exam && exam < all);
    await nav(s.page, ''); await nav(s.page, 'next'); assert.equal(await count(), both, 'kept on the way back');
    await s.page.getByRole('button', { name: 'Remove filter: 3 units' }).click(); assert.equal(await count(), exam);
    await s.page.getByRole('button', { name: 'Remove filter: Exam' }).click(); assert.equal(await count(), all);
    await nav(s.page, 'next/pr'); assert.ok(await s.page.getByRole('button', { name: 'Remove filter: Professional responsibility' }).isVisible()); assert.equal(await s.page.evaluate(() => location.hash), '#/next/req=pr');
    await nav(s.page, 'next/units=2.3&small=1'); assert.equal(await s.page.locator('[data-filter=units] .tick-words').innerText(), '2 units, 3 units'); assert.equal(await s.page.getByRole('button', { name: /^Remove filter/ }).count(), 3, 'an old link with two units still works'); assert.equal(await s.page.evaluate(() => location.hash), '#/next/units=2.3&size=small');
  },
  async 'one filter takes several values: the list stays open, says the choice in words, and works by keyboard'(t) {
    for (const [width, route] of [[1280, 'courses'], [390, 'courses'], [1280, 'next']]) {
      const s = await t.open({ width, height: 844, state: mine }), p = s.page; await s.goto(route); const count = async () => parseInt(await p.locator('main .count').innerText(), 10); await p.locator('.cfilter-btn').click();
      const btn = p.locator('[data-filter=units]'), list = p.locator('#f-units'); await btn.focus(); await p.keyboard.press('ArrowDown'); await list.waitFor(); await p.keyboard.press('ArrowDown'); await p.keyboard.press('Space'); const one = await count(); await p.keyboard.press('ArrowDown'); await p.keyboard.press('Space');
      assert.ok(await list.isVisible(), 'stays open'); assert.ok(await count() > one, 'two values widen'); assert.equal(await p.getByRole('button', { name: 'Units 2 units, 3 units' }).count(), 1); assert.match(await list.locator('label').nth(1).innerText(), /2 units\s*\d+/);
      await p.keyboard.press('Escape'); assert.ok(!await list.isVisible()); assert.equal(await p.evaluate(() => document.activeElement.dataset.filter), 'units'); assert.equal(await p.locator('dialog[open]').count(), width < 700 ? 1 : 0, 'Escape closes the list, not the sheet');
      if (width < 700) await p.locator('.cdone').click(); await p.waitForFunction((r) => location.hash === `#/${r}/units=2.3`, route); await p.getByRole('button', { name: 'Remove filter: 3 units' }).click(); assert.equal(await count(), one); assert.deepEqual(s.problems, []); await s.close();
    }
  },
  async 'filters: the number beside a choice is the number of rows it gives, and size, when and how regularly need one press'(t) {
    for (const [view, width, l] of [['next', 1280, ['15 or fewer', 'Paper']], ['next', 390, ['16 to 30']], ['courses', 1280, ['Less often, or newly listed', 'Spring', '15 or fewer', 'Every or most years']], ['courses', 390, ['Listed for']]]) {
      const s = await t.open({ width, height: 844, state: mine }), p = s.page; await s.goto(view); await p.locator('.cfilter-btn').click(); await p.waitForTimeout(600);
      for (const x of l) { const b = p.locator('.cfilters').getByRole('button', { name: new RegExp('^' + x) }), n = /\d+$/.exec((await b.innerText()).trim())[0]; await b.click(); assert.equal(await b.getAttribute('aria-pressed'), 'true'); await p.waitForFunction((n) => document.querySelector('.ckinds .cnum').textContent === n, n); if (x === 'Less often, or newly listed') assert.match(await p.locator('.crow .c-soon').first().innerText(), /some|not lately|first listed in/i); }
      if (view === 'courses' && width > 700) assert.equal(await p.getByRole('button', { name: /^Less often, or newly listed/ }).getAttribute('aria-pressed'), 'false', 'one or the other');
      assert.deepEqual(s.problems, []); await s.close();
    }
  },
  async 'filters: what a student cannot take is no answer to a filter, the list says so, and a search still finds it'(t) {
    const o = nextOfferings.find((x) => x.yl && data.group.get(x.g).yl?.from === 'fall'), s = await t.open({ state: mine }), p = s.page; await s.goto('next/en=open.limited'); await p.getByText(/^Not shown: \d+ class(es)? only for students/).waitFor();
    assert.equal(await p.locator('.crow', { hasText: 'Only if you' }).count(), 0); if (next.endsWith('01') && o) { await nav(p, `next/units=${Math.min(4, o.u)}`); await search(s).fill(o.title); await p.getByText(/^Not shown: \d+ class(es)? only/).waitFor(); await p.getByRole('button', { name: /^Remove filter/ }).click(); await p.locator(`.crow[data-id="${o.id}"]`).waitFor(); }
  },
  async 'long term: when it has run, its rows agree, "every or most years" narrows, and Spring shows and judges by spring classes'(t) {
    const s = await t.open({ state: mine }), p = s.page; await s.goto('courses'); await p.locator('.cfilter-btn').click(); assert.equal(await p.locator('#course-filters legend').nth(1).innerText(), 'When it has run');
    const count = async () => parseInt(await p.locator('main .count').innerText(), 10); const press = (x) => p.locator('.cfilters').getByRole('button', { name: new RegExp('^' + x) }).click(); await press('Fall'); const fall = await count(); for (const x of await p.locator('.crow .c-soon').allTextContents()) assert.match(x, /fall|^First listed here in Spring/i); // a new course has had one fall since first listed here, and then its first semester is named
    const reg = p.getByRole('button', { name: /^Every or most years/, includeHidden: true }); await reg.click(); const often = await count(); assert.ok(often < fall && often > 0); await press('Spring'); assert.ok(await count() > often); await p.waitForFunction(() => location.hash === '#/courses/when=fall.spring&reg=1'); await nav(p, 'courses/when=spring.reg&size=large.huge'); assert.equal(await reg.getAttribute('aria-pressed'), 'true', 'an older link'); assert.ok(await count() > 0); assert.equal(await p.locator('.crow').count(), await p.locator('.crow .c-side.is-asked').count()); assert.match(await p.locator('.crow .c-side.is-asked').first().innerText(), /\d+ enrolled/);
    await p.getByRole('button', { name: 'Clear all' }).click(); await p.locator('.csort select').selectOption('big'); await p.waitForFunction(() => location.hash === '#/courses/sort=big');
    const most = await p.locator('.crow').evaluateAll((l) => l.slice(0, 5).map((e) => Math.max(...[...e.querySelectorAll('.c-side small')].flatMap((x) => (/(\d+)(?: and (\d+)| to (\d+))? enrolled/.exec(x.textContent) ?? [0, 0]).slice(1).filter(Boolean)).map(Number)))); assert.ok(most[0] >= 80, String(most));
  },
  async 'each view keeps its own words, and no match in next term leads to all years'(t) {
    const old = data.groups.map((g) => data.group.get(g.id)).find((g) => g.off.length > 1 && !g.off.some((o) => o.t === next) && !nextOfferings.some((o) => o.title.includes(g.title)));
    const s = await t.open({ state: mine }); await s.goto('courses'); await search(s).fill('tax');
    await nav(s.page, 'next'); assert.equal(await search(s).inputValue(), ''); await nav(s.page, 'courses'); assert.equal(await search(s).inputValue(), 'tax'); await nav(s.page, 'next'); await search(s).fill(old.title + ' zzzz');
    await s.page.getByRole('link', { name: 'Search all years' }).click(); await s.page.waitForFunction(() => location.hash.startsWith('#/courses')); await t.ready(s.page);
    assert.equal(await search(s).inputValue(), old.title + ' zzzz'); assert.equal(await s.page.locator('h1').innerText(), 'All YLS courses');
  },
  async 'long term: add to the plan, take it out, and only courses taught lately'(t) {
    const s = await t.open({ state: mine }); await s.goto('courses'); const all = parseInt(await s.page.locator('main .count').innerText(), 10);
    await search(s).fill('antitrust'); const row = s.page.locator('article[data-gid="antitrust"]'); await row.getByRole('button', { name: 'Add to plan: Antitrust' }).click(); await row.getByRole('button', { name: /^In plan: Antitrust/ }).click(); await s.page.getByRole('dialog').getByRole('button', { name: /^Fall 2027/ }).click(); await s.page.getByRole('button', { name: 'Done' }).click();
    await row.getByRole('button', { name: /^In plan: .*In your plan for (Fall|Spring) \d{4}/ }).waitFor(); const has = async () => Object.entries((await stateOf(s.page)).plan).some(([t2, l]) => t2 > next && l.some((e) => e.g === 'antitrust')); assert.ok(await has());
    await row.getByRole('button', { name: /^In plan: Antitrust/ }).click(); await s.page.getByRole('button', { name: 'Remove from plan' }).click(); assert.ok(!(await has()));
    await search(s).fill(''); await s.page.getByRole('button', { name: 'Filters' }).click(); await s.page.getByRole('button', { name: /^Every or most years/ }).click();
    assert.ok(parseInt(await s.page.locator('main .count').innerText(), 10) < all);
  },
  async 'long term filters: my plan, counts beside each choice, the address, Back and a shared link'(t) {
    const nx = nextOfferings.find((o) => o.title === 'Evidence') ?? nextOfferings[0], state = { ...sched(nx.crn), interest: { antitrust: 'want' }, plan: { 202703: [{ g: 'family-law' }] } };
    for (const width of [1280, 390]) {
      const s = await t.open({ width, height: 844, state }), p = s.page, hash = () => p.evaluate(() => location.hash), shown = () => p.locator('.crow').evaluateAll((l) => l.map((e) => e.dataset.gid)), count = async () => parseInt(await p.locator('main .count').innerText(), 10);
      await s.goto('courses'); await field_(p).waitFor(); const all = await count(); await p.getByRole('button', { name: 'Filters' }).click(); await p.locator('[data-filter=plan]').click(); assert.match(await p.locator('#f-plan label').first().innerText(), /^In my plan\s*3$/); await p.keyboard.press('Escape'); await tick(p, 'plan', 'In my plan'); if (width < 700) await p.locator('.cdone').click(); await p.waitForFunction(() => location.hash === '#/courses/plan=in'); const own = ['antitrust', 'family-law', nx.g].sort(); assert.deepEqual((await shown()).sort(), own, 'a term, the schedule, and without a year');
      await p.getByRole('link', { name: 'Antitrust' }).click(); await p.getByRole('link', { name: 'Full record and description' }).click(); await p.getByRole('heading', { level: 1, name: 'Antitrust' }).waitFor(); await p.goBack(); await p.getByRole('button', { name: 'Remove filter: In my plan' }).waitFor(); assert.deepEqual((await shown()).sort(), own); await nav(p, 'courses/plan=room'); assert.equal(await hash(), '#/courses/plan=in', 'an older link');
      await nav(p, 'courses/plan=taken'); const took = await shown(); assert.ok(took.includes('torts-and-regulation-i') && !took.some((g) => own.includes(g))); assert.match(await p.locator('.crow').first().innerText(), /Taken\s+in\s+Fall 2026/);
      await p.getByRole('button', { name: /^Remove filter/ }).click(); assert.equal(await hash(), '#/courses'); assert.equal(await count(), all); await search(s).fill('tax & trade/50%'); await p.waitForFunction(() => /q=/.test(location.hash)); await p.reload(); await t.ready(p); assert.equal(await search(s).inputValue(), 'tax & trade/50%');
      await nav(p, 'courses/size=huge&when=fall&junk=1&kind=nope'); assert.equal(await p.getByRole('button', { name: /^Remove filter/ }).count(), 2); assert.equal(await hash(), '#/courses/when=fall&size=over60');
      await nav(p, 'courses/size=huge'); await p.getByRole('heading', { name: 'These might match, but our record does not say' }).waitFor({ state: 'attached' }); assert.ok(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth)); await s.close();
    }
  },
  async 'next term: no Fridays in one click, and what clashes comes after what fits'(t) {
    const [a, b] = clashingPair(), s = await t.open({ state: sched(a.crn) }), p = s.page; await s.goto('next');
    await p.getByRole('heading', { name: 'Clash with my schedule' }).waitFor({ state: 'attached' }); const heads = await p.locator('.cpart').evaluateAll((l) => l.map((e) => e.textContent)); assert.ok(!heads.some((x) => /^(On my schedule|Other classes)/.test(x)));
    await p.getByLabel('Order').selectOption('name'); assert.equal(await p.getByRole('heading', { name: 'Clash with my schedule' }).count(), 0, 'by name it is one alphabet'); await p.locator(`article[data-id="${b.id}"]`).waitFor({ state: 'attached' });
    await p.getByRole('button', { name: 'Filters' }).click(); await p.getByRole('button', { name: 'No class on Friday', exact: true }).click(); await p.getByRole('button', { name: 'Remove filter: No class on Friday' }).waitFor();
    const left = new Set(await p.locator('.crow').evaluateAll((l) => l.map((e) => e.dataset.id))); for (const o of nextOfferings) if (o.m.some((m) => m[0] === 5) && !o.req.includes('first')) assert.ok(!left.has(o.id), o.title);
  },
  async 'next term: what is in my plan says so, can be listed alone, and a class that starts to clash stays where it is'(t) {
    const [a, b] = clashingPair(), s = await t.open({ state: { ...sched(), interest: { [b.g]: 'want' } } }), p = s.page, row = (o) => p.locator(`article[data-id="${o.id}"]`); await s.goto('next');
    await p.getByRole('button', { name: 'Filters' }).click(); await p.getByLabel('In my plan').check(); await row(b).getByText('In my plan').waitFor(); assert.ok((await p.locator('.crow').evaluateAll((l) => l.map((e) => e.dataset.id))).every((id) => nextOfferings.find((o) => o.id === id).g === b.g)); assert.equal(await p.evaluate(() => location.hash), '#/next/plan=1');
    await p.getByRole('button', { name: 'Remove filter: In my plan' }).click(); await row(a).locator('.cadd').click(); if (a.u2) await p.getByRole('dialog', { name: 'How many units?' }).getByRole('button', { name: 'Decide later' }).click(); await row(b).getByText(`Clashes with ${a.title}`).waitFor({ state: 'attached' }); assert.equal(await p.getByRole('heading', { name: 'Clash with my schedule' }).count(), 0, 'nothing moves at the press'); await search(s).fill('tax'); await search(s).fill(''); await p.getByRole('heading', { name: 'Clash with my schedule' }).waitFor({ state: 'attached' });
  },
  async 'a very long list with missing facts stays small in the page and keeps its place'(t) {
    const core = structuredClone({ v: 1, next: data.next, checkedAt: data.checkedAt, examsCheckedAt: data.examsCheckedAt, terms: data.terms, offerings: data.offerings, groups: data.groups.map(({ off, ...g }) => g), profs: data.profs.map(({ off, ...p }) => p) });
    core.terms.unshift({ code: '200503', label: 'Fall 2005', season: 'fall', year: 2005 });
    for (let i = 0; i < 3000; i++) { core.groups.push({ id: 'old-' + i, title: 'Old course ' + i }); core.offerings.push({ t: '200503', crn: String(90000 + i), num: '1', sec: '01', g: 'old-' + i, title: 'Old course ' + i, prof: [], ...(i % 2 ? { u: 3 } : {}) }); }
    const s = await t.open({ width: 390, height: 844, state: mine }); await s.page.route('**/core.json', (r) => r.fulfill({ json: core })); await s.goto('courses');
    assert.match(await s.page.locator('.chead').textContent(), /When it has run/);
    await search(s).fill('old course'); await s.page.waitForTimeout(400); assert.ok((await s.page.locator('.crow').count()) <= 120);
    await s.page.evaluate(() => scrollTo(0, 1e5)); await s.page.waitForTimeout(500);
    const at = () => s.page.evaluate(() => document.elementFromPoint(150, 300)?.closest('.crow')?.dataset.gid), was = await at(); assert.ok(was, 'rows where one lands');
    assert.ok(!/undefined|NaN|null/.test(await s.page.locator('main').innerText()), 'missing facts are left out');
    await nav(s.page, 'about'); await s.page.goBack(); await s.page.waitForTimeout(1200); assert.equal(await at(), was, 'Back returns to the same row');
  },
  async 'long term begins with what most students take, sets rare ones apart, and a row says exam or paper'(t) {
    for (const width of [1440, 390]) {
      const s = await t.open({ width, height: 844 }), p = s.page; await s.goto('courses'); const rows = () => p.locator('.vlist-row').evaluateAll((l) => l.map((r) => ({ head: r.querySelector('.cpart')?.firstChild.textContent, n: +r.querySelector('.cpart .cnum')?.textContent, id: r.querySelector('.crow')?.dataset.gid, rare: !!r.querySelector('.is-rare'), facts: r.querySelector('h2+p')?.textContent })));
      await p.waitForFunction(() => document.querySelectorAll('.crow').length > 500); let l = await rows(); const heads = l.filter((x) => x.head).map((x) => x.head);
      assert.deepEqual(heads.slice(0, 4), ['Most taken', 'More classes that ran every or most years', 'Ran less often, or newly listed', 'Clinics']); const at = heads.slice(0, 4).map((x) => l.findIndex((y) => y.head === x));
      for (let i = 0; i < 3; i++) { const part = l.slice(at[i] + 1, at[i + 1]); assert.equal(part.length, l[at[i]].n); assert.ok(part.every((x) => x.rare === (i === 2)), heads[i]); } assert.ok(l[at[0]].n < 50, 'few enough to read'); assert.match(await p.locator('.cpart').first().innerText(), /50 or more students a year/);
      assert.equal(l.find((x) => x.id === 'evidence').facts, '4 units, exam');
      await p.locator('.csort select').selectOption('name'); l = await rows(); assert.ok(!l.some((x) => /ran/i.test(x.head ?? '')), 'by name it is one alphabet'); assert.deepEqual(s.problems, []); await s.close();
    }
  },
  async 'a number that can still grow says so, and the choices count what the descriptions found'(t) {
    const s = await t.open({ width: 1440, height: 900 }), p = s.page; let go; const held = new Promise((r) => { go = r; }); await p.route('**/desc-*.json', async (r) => { await held; await r.continue(); });
    await p.goto(t.base + '#/courses'); await p.locator('.crow').first().waitFor(); await search(s).fill('technology'); const all = p.locator('.ckinds .cnum').first(); await p.waitForFunction(() => /^\d+\+$/.test(document.querySelector('.ckinds .cnum').textContent)); const was = parseInt(await all.innerText());
    go(); await p.waitForFunction(() => /^\d+$/.test(document.querySelector('.ckinds .cnum').textContent)); const now = +(await all.innerText()); assert.ok(now > was, `${was} ${now}`);
    await p.getByRole('button', { name: 'Filters', exact: true }).click(); assert.equal(+(await all.innerText()), now, 'opening the filters changes nothing');
    const paper = p.getByRole('group', { name: 'Exam, paper or credit/fail' }).getByRole('button', { name: /^Paper/ }), n = +(await paper.innerText()).match(/\d+/)[0]; await paper.click(); await p.waitForFunction((x) => +document.querySelector('.ckinds .cnum').textContent === x, n);
  },
  async 'the record beside the list says what the course is about'(t) {
    for (const width of [1440, 390]) { const s = await t.open({ width, height: 844 }), p = s.page; await s.goto('courses'); await p.locator('.crow[data-gid="evidence"] h2 a').click(); const about = p.locator('.pane-about'); await about.getByText(/^Carter: .{80}/).waitFor(); assert.ok((await about.boundingBox()).height < 72, 'three lines'); assert.ok((await p.locator('dialog .hg').boundingBox()).y < (await about.boundingBox()).y, 'the record comes first'); assert.deepEqual(s.problems, []); await s.close(); }
  },
  async 'search: a professor first, topics in plain words, and descriptions only when titles do not say'(t) {
    const s = await t.open({ width: 390, height: 844, state: mine }), p = s.page; await s.goto('courses'); await field_(p).waitFor();
    await search(s).fill('death penalty'); await p.locator('.crow', { hasText: /^Capital Punishment/ }).first().waitFor();
    await search(s).fill('insanity defense'); await p.getByRole('heading', { name: 'Mentioned in the description' }).waitFor();
    const who = data.profs.find((x) => x.name === 'James Forman') ?? data.profs[0]; await search(s).fill(who.name); await p.getByText(/ taught this in (Fall|Spring) \d{4}/).first().waitFor(); assert.equal(await p.getByText('Mentioned in the description').count(), 0);
    await p.locator('.cperson').click(); await p.getByRole('heading', { level: 1, name: who.name }).waitFor(); assert.deepEqual(s.problems, []); await s.close();
  },
  async 'Domain type: several at once, in both views, kept in the address, and an old link with hours still works'(t) {
    for (const view of ['next', 'courses']) for (const width of [1280, 390]) {
      const s = await t.open({ width, height: 844, state: mine }), p = s.page, count = async () => parseInt(await p.locator('main .count').innerText(), 10); await s.goto(view); const all = await count(); assert.equal(await p.getByText('Interested in').count(), 0);
      await p.getByRole('button', { name: 'Filters' }).click(); assert.match(await p.locator('[data-filter]').first().getAttribute('data-filter'), /^dom$/, 'it stands first'); await tick(p, 'dom', 'Tax'); const tax = await count(); assert.ok(tax > 0 && tax < all); await tick(p, 'dom', 'Immigration'); const both = await count(); assert.ok(both > tax && both < all, 'either one');
      if (width < 760) await p.locator('.cdone').click(); await p.waitForFunction(() => /dom=/.test(location.hash)); await p.reload(); await t.ready(p); assert.equal(await count(), both); assert.equal(await p.getByRole('button', { name: /^Remove filter/ }).count(), 2); assert.ok(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
      await nav(p, `${view}/off=5.600.960`); await p.waitForFunction(() => /off=5&from=600&until=960/.test(location.hash)); assert.equal(await p.getByRole('button', { name: /^Remove filter/ }).count(), 3); assert.deepEqual(s.problems, []); await s.close();
    }
  },
  async 'units: a class of several units is settled when it is added, and later in My classes'(t) {
    const o = data.offerings.find((x) => x.t === data.next && x.u2 && !x.pair?.length && !x.hid), s = await t.open({ width: 1280, height: 800 }), p = s.page; await s.goto('next');
    await search(s).fill(String(o.crn)); await p.locator('.cadd').first().click(); await p.locator('.cbar', { hasText: 'Choose units for 1 class' }).waitFor(); await p.getByRole('dialog', { name: 'How many units?' }).getByRole('button', { name: `${o.u2} units` }).click(); await p.locator('.cbar', { hasText: `${o.u2} units` }).waitFor(); await p.waitForFunction(() => !history.state?.dlg);
    await nav(p, ''); assert.equal(await p.locator('.unit-pick').inputValue(), String(o.u2)); await p.locator('.unit-pick').selectOption(String(o.u)); await p.waitForFunction((n) => document.querySelector('.next-sum strong').textContent === n, `${o.u} unit${o.u === 1 ? '' : 's'}`); assert.deepEqual(s.problems, []); await s.close();
  },
  async 'an added class stays under the finger, also with "Fits my schedule" on, and stands on top from the next change or visit'(t) {
    const [a, b] = nextOfferings.filter((o) => o.m.length && o.en === 'open' && !o.u2 && !o.pair?.length && !o.req.includes('first'));
    for (const width of [1280, 390]) for (const route of ['next', 'next/fit=1']) {
      const s = await t.open({ width, height: 844, state: sched(a.crn) }), p = s.page; await s.goto(route); const row = (o) => p.locator(`article[data-id="${o.id}"]`), ids = () => p.locator('.crow').evaluateAll((l) => l.map((e) => e.dataset.id)), y = async (o) => (await row(o).boundingBox()).y, free = nextOfferings.find((o) => o !== a && o.g !== a.g && o.m.length && o.en === 'open' && !o.u2 && !o.pair?.length && !o.req.includes('first') && !o.m.some(([d, f, u]) => a.m.some(([d2, f2, u2]) => d === d2 && f < u2 && f2 < u)));
      await row(free).waitFor({ state: 'attached' }); assert.equal((await ids())[0], a.id); assert.match(await row(a).getAttribute('aria-label'), /on my schedule$/); await row(free).locator('.cadd').scrollIntoViewIfNeeded(); await p.waitForTimeout(300);
      const was = await ids(), at = await y(free); await row(free).locator('.cadd').focus(); await p.keyboard.press('Enter'); await p.waitForTimeout(400); assert.deepEqual(await ids(), was, 'no row moves, none leaves'); assert.ok(Math.abs(await y(free) - at) < 3, 'the pressed row keeps its place on the screen');
      assert.equal(await p.evaluate(() => document.activeElement.closest('.crow')?.dataset.id), free.id, 'and the focus'); await row(free).locator('.cadd', { hasText: 'Remove' }).waitFor();
      await p.locator('.csort select').selectOption('small'); await p.waitForTimeout(200); assert.deepEqual((await ids()).slice(0, 2).sort(), [a.id, free.id].sort(), 'a new order puts both on top');
      await row(free).locator('.cadd').click(); await p.waitForTimeout(500); assert.ok((await ids()).indexOf(free.id) < 2, 'a removed class stays too'); await nav(p, ''); await nav(p, 'next'); await row(free).waitFor({ state: 'attached' }); assert.ok((await ids()).indexOf(free.id) > 0); assert.equal((await ids())[0], a.id);
      await row(free).locator('.cadd').dblclick(); await p.waitForTimeout(300); assert.deepEqual((await stateOf(p)).sched[next].list[0].picks, [a.crn, free.crn], 'a double click adds one class'); await nav(p, ''); await nav(p, 'next'); assert.deepEqual((await ids()).slice(0, 2).sort(), [a.id, free.id].sort(), 'the next visit'); assert.deepEqual(s.problems, []); await s.close();
    }
  },
  async 'a filter that came with a link is named, leaves with its purpose, and clearing keeps the kind of course'(t) {
    for (const width of [1280, 390]) {
      const s = await t.open({ width, height: 844, state: mine }), p = s.page, hash = (h) => p.waitForFunction((x) => location.hash === x, h), chip = p.getByRole('button', { name: 'Remove filter: Criminal law' }), clinics = p.getByRole('button', { name: /^Clinics \d+$/ });
      await s.goto('next'); const all = +(await clinics.innerText()).match(/\d+/)[0]; await nav(p, 'next/crim'); await chip.waitFor(); await nav(p, ''); await nav(p, 'next'); assert.equal(await chip.count(), 0, 'the next visit starts without it'); assert.equal(+(await clinics.innerText()).match(/\d+/)[0], all);
      await nav(p, 'next/crim'); await clinics.click(); await p.getByText('No clinic passes every filter.').waitFor(); await p.getByRole('button', { name: 'Clear filters' }).click(); await hash('#/next/part=clinic'); assert.equal(await clinics.getAttribute('aria-pressed'), 'true'); assert.equal(parseInt(await p.locator('main .count').innerText(), 10), all);
      await nav(p, 'next/size=small&off=5'); await nav(p, 'next/pr'); await nav(p, 'about'); await p.goBack(); await t.ready(p); await hash('#/next/req=pr'); await nav(p, ''); await nav(p, 'next'); await hash('#/next/off=5&size=small'); // Back shows the list as it was, the tab one's own filters
      await nav(p, 'courses/exp'); await p.getByRole('button', { name: 'Remove filter: Experiential' }).waitFor(); await nav(p, 'plan'); await nav(p, 'courses'); await hash('#/courses'); assert.deepEqual(s.problems, []); await s.close();
    }
  },
  async 'days and hours: every button keeps its words on one line, also beside the details, and a latest finish holds'(t) {
    for (const width of [1440, 1000, 390, 360]) {
      const s = await t.open({ width, height: 844, state: mine }), p = s.page; await s.goto('next'); const whole = async () => assert.deepEqual(await p.locator('.cfilters .copts button').evaluateAll((l) => l.filter((b) => b.scrollWidth > b.clientWidth || b.offsetHeight > 46 || b.offsetWidth < 40).map((b) => b.textContent)), [], String(width));
      await p.locator('.cfilter-btn').click(); await p.locator('.cfilters').waitFor(); await whole(); await p.getByLabel('Ends by').selectOption('960'); if (width < 760) await p.locator('.cdone').click(); await p.waitForFunction(() => location.hash === '#/next/until=960');
      const late = new Set(nextOfferings.filter((o) => o.m.some((m) => m[2] > 960)).map((o) => o.id)); assert.ok(late.size); assert.ok((await p.locator('.crow').evaluateAll((l) => l.map((e) => e.dataset.id))).every((id) => !late.has(id))); await p.getByRole('button', { name: 'Remove filter: Ends by 4 PM' }).waitFor();
      if (width > 760) { await p.locator('.offer-title').first().click(); await p.locator('dialog[open]').waitFor(); await p.waitForTimeout(300); await whole(); } assert.deepEqual(s.problems, []); await s.close();
    }
  },
  async 'long term: past days and times can be asked for, and each row then says when it last met'(t) {
    for (const width of [1440, 390]) {
      const s = await t.open({ width, height: 844, state: mine }), p = s.page; await s.goto('courses'); assert.equal(await p.locator('.c-met').count(), 0, 'only when asked'); await p.locator('.cfilter-btn').click(); await p.getByRole('button', { name: 'No class on Friday', exact: true }).click(); await p.getByLabel('Ends by').selectOption('960'); if (width < 760) await p.locator('.cdone').click(); await p.waitForFunction(() => location.hash === '#/courses/off=5&until=960');
      await p.getByRole('button', { name: 'Remove filter: No class on Friday, last time' }).waitFor(); const rows = await p.locator('.crow').evaluateAll((l) => l.slice(0, 25).map((r) => [...r.querySelectorAll('.c-met')].map((e) => e.textContent))); assert.ok(rows.every((l) => l.some((x) => /^(Met|Meets) .* in (Fall|Spring) \d{4}$/.test(x) && !/Fri|[5-9]:\d\d PM/.test(x))), JSON.stringify(rows.find((l) => !l.some((x) => !/Fri|[5-9]:\d\d PM/.test(x)))));
      assert.ok(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth)); assert.deepEqual(s.problems, []); await s.close();
    }
  },
  async 'class details stand beside the list, and another class takes their place'(t) {
    const s = await t.open({ width: 1440, height: 900, state: sched() }), p = s.page; await s.goto('next'); const at = (i) => p.locator('.crow .offer-title').nth(i), first = await at(0).innerText(), second = await at(2).innerText();
    await at(0).click(); await p.getByRole('dialog', { name: first }).waitFor(); await p.waitForTimeout(400); assert.ok(await p.evaluate(() => document.querySelector('.cadd').getBoundingClientRect().right <= document.querySelector('dialog').getBoundingClientRect().left), 'nothing is covered');
    await at(2).click(); await p.getByRole('dialog', { name: second }).waitFor(); assert.equal(await p.locator('dialog[open]').count(), 1);
    await p.goBack(); await p.locator('dialog').waitFor({ state: 'detached' }); assert.equal(await p.evaluate(() => location.hash), '#/next');
    await at(0).click(); await p.locator('dialog[open]').waitFor(); await p.locator('.tabs').getByRole('link', { name: 'Schedule' }).click(); await p.waitForFunction(() => location.hash === '#/'); assert.equal(await p.locator('dialog[open]').count(), 0); await p.waitForTimeout(300); await p.goBack(); await p.waitForTimeout(300); assert.equal(await p.evaluate(() => location.hash), '#/next', 'one step back');
  },
  async 'a course from before the catalog keeps its name in an old plan, a shared plan and its address, and its file loads only then'(t) {
    const old = { v: 1, profile: { start: '202403', grad: '202705' }, plan: { 202503: [{ g: 'capital-punishment-clinic' }] }, interest: { 'capital-punishment-clinic': 'want' } }, link = 's/' + await encodeShare({ kind: 'plan', start: '202403', grad: '202701', plan: { 202503: [{ g: 'capital-punishment-clinic' }] } });
    for (const width of [1280, 360]) {
      const s = await t.open({ width, height: 844, state: mine }), asked = []; s.page.on('request', (r) => { if (r.url().includes('old-courses.json')) asked.push(r.url()); });
      await s.goto(''); for (const to of ['next', 'courses', 'plan', 'course/evidence']) await nav(s.page, to); await s.page.waitForTimeout(400); assert.equal(asked.length, 0, 'nobody else needs it'); await s.close();
      for (const [state, to] of [[old, 'plan'], [undefined, link], [undefined, 'course/capital-punishment-clinic']]) {
        const x = await t.open({ width, height: 844, state }); await x.goto(to); await x.page.getByText('Capital Punishment Clinic').first().waitFor({ state: 'attached' }); assert.deepEqual(x.problems, []);
        if (to.startsWith('course')) { assert.match(await x.page.locator('main').innerText(), /This site covers Fall 2023 on/); await x.page.getByRole('link', { name: 'See the course list' }).click(); await x.page.getByRole('heading', { level: 1, name: 'All YLS courses' }).waitFor(); }
        if (process.env.SHOTS) await x.page.screenshot({ path: `${process.env.SHOTS}/${to.split('/')[0]}-${width}.png` }); await x.close();
      }
    }
  },
  async 'the record stands on top of the history on the course page, in a phone, and in the plan'(t) {
    const s = await t.open({ width: 390, height: 844, state: { ...mine, plan: { ...mine.plan, 202801: [{ g: 'evidence' }, { g: 'federal-courts' }] } } }), p = s.page;
    await s.goto('courses'); for (const id of ['evidence', 'federal-courts', 'constitutional-law-i', 'administrative-law']) {
      await nav(p, 'course/' + id); assert.match(await p.locator('main .hg-lately').innerText(), /Ran \d of the last \d|Ran all|Ran both/, id); await p.waitForTimeout(400);
      assert.ok(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
    }
    await nav(p, 'plan'); for (const i of [0, 1]) { await p.locator(`[data-f="202801|${i}"]`).first().click(); const d = p.getByRole('dialog'); await d.locator('.hg').getByText(/\d enrolled/).first().waitFor(); assert.match(await d.locator('.hg-pick [aria-pressed=true]').innerText(), /^Spring 2028/); assert.ok(await d.evaluate((x) => x.scrollWidth <= x.clientWidth)); await d.getByRole('button', { name: 'Done' }).click(); await d.waitFor({ state: 'detached' }); }
  },
  async 'long term: a click or a double click on a row opens its history once, and Back closes it in the same place'(t) {
    const g = data.group.get('evidence'), who = g.off.filter((o) => o.t < next).at(-1).prof[0];
    for (const width of [1440, 1024]) {
      const s = await t.open({ width, height: 900, state: mine }), p = s.page, d = p.locator('dialog[open]'), gone = () => p.locator('dialog').waitFor({ state: 'detached' }), before = JSON.stringify((await s.goto('courses'), (await stateOf(p)).interest ?? {}));
      await p.evaluate(() => scrollTo(0, 1500)); await p.waitForTimeout(300); const row = p.locator('.crow').filter({ visible: true }), find = () => p.evaluate(() => [...document.querySelectorAll('.crow')].find((e) => e.getBoundingClientRect().top > 250).dataset.gid), id = await find(), one = p.locator(`article[data-gid="${id}"]`), title = data.group.get(id).title, top = async () => (await one.boundingBox()).y, y = await top(), at = () => p.evaluate(() => scrollY), was = await at(); assert.ok(await row.count());
      for (const where of ['.c-soon', '.c-title', '.c-side', 'h2 a']) for (const times of [1, 2]) {
        const c = one.locator(where).first(), b = await c.boundingBox(), x = where === '.c-side' ? b.x + b.width - 3 : b.x + Math.min(b.width, 200) - 6, /* beside a professor's name, which is a link of its own */ h = b.y + (where === 'h2 a' ? 8 : b.height - 3); await p.mouse.click(x, h, { clickCount: times, delay: 20 }); await d.waitFor(); await p.waitForTimeout(150);
        assert.equal(await d.count(), 1, `${where} ${times}`); assert.equal(await d.getAttribute('aria-label'), title); assert.equal(await p.evaluate(() => String(getSelection())), '', 'no text is selected'); assert.ok(Math.abs(await top() - y) < 3, 'the row stays'); assert.match(await p.evaluate(() => location.hash), /^#\/courses/);
        await p.goBack(); await gone(); await p.waitForTimeout(100); assert.match(await p.evaluate(() => location.hash), /^#\/courses/); assert.ok(Math.abs(await top() - y) < 3 && Math.abs(await at() - was) < 3, `the same place, ${width} ${where} ${times}: row ${y} to ${await top()}, page ${was} to ${await at()}`);
      }
      assert.equal(JSON.stringify((await stateOf(p)).interest ?? {}), before, 'the second click added nothing');
      await search(s).fill('evidence'); const ev = p.locator('article[data-gid="evidence"]'); await ev.locator('.c-soon').dblclick(); await d.getByText(who).first().waitFor(); await d.getByText(/enrolled/).first().waitFor(); await d.getByText('Did not run').first().waitFor(); await d.getByText(/^(Usually )?\d.* units?, .*\.$/i).waitFor();
      await d.getByRole('button', { name: /^Add to plan/ }).click(); await d.getByText('Want to take').first().waitFor(); assert.ok((await stateOf(p)).interest.evidence); await d.getByRole('link', { name: 'Full record and description' }).click(); await p.getByRole('heading', { level: 1, name: 'Evidence' }).waitFor(); await p.locator('.course-record .course-facts').first().waitFor(); await p.goBack(); await ev.waitFor();
      const [tab] = await Promise.all([s.context.waitForEvent('page'), ev.locator('h2 a').click({ modifiers: ['ControlOrMeta'] })]); await tab.getByRole('heading', { level: 1, name: 'Evidence' }).waitFor(); assert.equal(await d.count(), 0); assert.deepEqual(s.problems, []); await s.close();
    }
  },
  async 'long term: the pane changes in place, follows the arrow keys, marks its row, and its foot sets the semester'(t) {
    const s = await t.open({ width: 1440, height: 900, state: mine }), p = s.page, d = p.locator('dialog[open]'), row = (i) => p.locator('.crow').nth(i), id = (i) => row(i).getAttribute('data-gid');
    const shows = async (i, why) => { const g = await id(i); assert.equal(await d.getAttribute('aria-label'), data.group.get(g).title, why); assert.equal(await d.locator('h2').first().innerText(), data.group.get(g).title, why); assert.deepEqual(await p.locator('.crow.is-open').evaluateAll((l) => l.map((e) => e.dataset.gid)), [g], why); };
    const at = () => p.evaluate(() => document.activeElement.closest('.crow')?.dataset.gid); await s.goto('courses'); await row(1).locator('.c-soon').click(); await d.waitFor(); await shows(1, 'opened'); assert.equal(await p.locator('.crow .c-soon:visible').count(), 0, 'the pane tells when it ran');
    await d.evaluate((e) => { e.same = true; }); await p.waitForTimeout(650); await row(3).locator('h2 a').click(); await shows(3, 'another row'); await p.keyboard.press('ArrowDown'); await shows(4, 'down'); await p.keyboard.press('ArrowUp'); await p.keyboard.press('ArrowUp'); await shows(2, 'up'); assert.equal(await at(), await id(2)); assert.ok(await d.evaluate((e) => e.same), 'one pane, not a new one');
    await d.getByRole('button', { name: 'Close' }).focus(); await p.keyboard.press('ArrowDown'); await shows(3, 'from the pane'); const g = await p.locator('.crow:not(:has(.plan-it.is-on))').first().getAttribute('data-gid'); await p.locator(`article[data-gid="${g}"] h2 a`).click();
    await d.getByRole('button', { name: /^Add to plan/ }).click(); const when = d.getByRole('group', { name: /^Semester for/ }); await when.waitFor(); assert.ok((await stateOf(p)).interest[g]); for (const x of ['Fall', 'Spring', 'Either']) { await p.waitForTimeout(650); await when.getByRole('button', { name: x }).click(); assert.equal(await when.locator('[aria-pressed=true]').innerText(), x); assert.equal((await stateOf(p)).prefs.season[g], x.toLowerCase()); }
    await p.keyboard.press('Escape'); await p.locator('dialog').waitFor({ state: 'detached' }); await p.waitForTimeout(150); assert.equal(await at(), g, 'the focus is on the row that was open last'); assert.equal(await p.locator('.crow.is-open').count(), 0);
    for (const k of ['fall', 'spring']) { await p.locator('.csort select').selectOption(k); await p.waitForFunction((x) => location.hash === '#/courses/sort=' + x, k); const l = await p.locator('.crow').evaluateAll((e, i) => e.slice(0, 8).map((r) => Math.max(...r.querySelectorAll('.c-side')[i].querySelector('small').textContent.match(/(\d+)(?: and (\d+)| to (\d+))? enrolled/).slice(1).filter(Boolean).map(Number))), k === 'fall' ? 0 : 1); assert.deepEqual(l, [...l].sort((a, b) => b - a), k); }
    assert.deepEqual(s.problems, []);
  },
  async 'long term: a row opens its history by keyboard and by a tap'(t) {
    const s = await t.open({ width: 1440, height: 900, state: mine }), p = s.page, d = p.locator('dialog[open]'), at = () => p.evaluate(() => document.activeElement.closest('.crow')?.dataset.gid); await s.goto('courses'); await search(s).focus(); await p.keyboard.press('ArrowDown'); await p.keyboard.press('ArrowDown'); const id = await at(); assert.ok(id);
    await p.keyboard.press('Enter'); await d.waitFor(); assert.equal(await d.getAttribute('aria-label'), data.group.get(id).title); await p.waitForTimeout(150); await p.keyboard.press('Escape'); await p.locator('dialog').waitFor({ state: 'detached' }); await p.waitForTimeout(150); assert.equal(await at(), id, 'the focus is back on the row');
    await p.locator(`article[data-gid="${id}"] h2 a`).focus(); await p.keyboard.press('Enter'); await d.waitFor(); assert.deepEqual(s.problems, []); await s.close();
    const m = await t.open({ width: 390, height: 844, state: mine }), q = m.page; await m.goto('courses'); await q.evaluate(() => scrollTo(0, 1400)); await q.waitForTimeout(400); const y = await q.evaluate(() => scrollY);
    const g = await q.evaluate(() => [...document.querySelectorAll('.crow')].find((e) => e.getBoundingClientRect().top > 150).dataset.gid), sheet = q.locator('dialog[open]');
    for (const where of ['.c-side:visible', 'h2 a']) { await q.locator(`article[data-gid="${g}"] ${where}`).first().tap(); await sheet.waitFor(); assert.equal(await sheet.getAttribute('aria-label'), data.group.get(g).title); assert.ok(await sheet.evaluate((e) => e.scrollWidth <= e.clientWidth)); await q.waitForTimeout(150); await q.goBack(); await q.locator('dialog').waitFor({ state: 'detached' }); await q.waitForTimeout(150); assert.ok(Math.abs(await q.evaluate(() => scrollY) - y) < 3, 'the same place'); }
    assert.deepEqual(m.problems, []);
  },
  async 'long term: the pane opens, changes and closes while every row stays where it is, at each width'(t) {
    for (const [width, height] of [[1024, 768], [1100, 800], [1440, 900], [1920, 1080]]) for (const from of [0, 1500]) {
      const s = await t.open({ width, height, state: mine }), p = s.page, side = width >= 1100, where = `${width} px from ${from}`; await s.goto('courses'); await p.waitForTimeout(500); await p.evaluate((y) => scrollTo(0, y), from); await p.waitForTimeout(200);
      const seen = () => p.evaluate(() => [scrollY, ...[...document.querySelectorAll('.crow')].filter((e) => { const r = e.getBoundingClientRect(); return r.bottom > 0 && r.top < innerHeight; }).map((e) => { const r = e.getBoundingClientRect(), a = e.querySelector('h2 a').getBoundingClientRect(); return [e.dataset.gid, r.x, r.y, r.width, r.height, a.x, a.y].join(' '); })]);
      const was = await seen(), rows = await p.evaluate(() => [...document.querySelectorAll('.crow')].filter((e) => { const r = e.getBoundingClientRect(); return r.top > 200 && r.bottom < innerHeight - 20; }).map((e) => { const r = e.querySelector('h2 a').getBoundingClientRect(); return [e.dataset.gid, r.x + 8, r.y + r.height / 2]; })), press = ([, x, y]) => p.mouse.click(x, y), d = p.locator('dialog[open]'), at = () => p.evaluate(() => document.activeElement.closest('.crow')?.dataset.gid), shows = async ([g]) => assert.equal(await d.getAttribute('aria-label'), data.group.get(g).title, where);
      await press(rows[0]); await d.waitFor(); await shows(rows[0]); assert.deepEqual(await seen(), was, `opened, ${where}`); let last = rows[0];
      if (side) { await p.waitForTimeout(650); last = rows[2]; await press(last); await shows(last); assert.deepEqual(await seen(), was, `changed, ${where}`); assert.equal(await at(), last[0]);
        assert.deepEqual(await p.evaluate(() => { const edge = document.querySelector('dialog').getBoundingClientRect().left; return [...document.querySelectorAll('main :is(a,button,input,select)')].filter((e) => e.checkVisibility({ visibilityProperty: true }) && e.getBoundingClientRect().right > edge).map((e) => e.textContent); }), [], `nothing that can be used is under the pane, ${where}`); }
      await p.keyboard.press('Escape'); await d.waitFor({ state: 'detached' }); await p.waitForTimeout(250); assert.deepEqual(await seen(), was, `closed, ${where}`); assert.equal(await at(), last[0], `the focus is back, ${where}`); assert.deepEqual(s.problems, []); await s.close();
    }
  },
  async 'letters twice as large: no class, name or button of either list is cut off'(t) {
    for (const width of [320, 390, 1280]) for (const route of ['next', 'courses']) {
      const s = await t.open({ width, height: 844, state: sched() }), p = s.page; await s.goto(route); await p.waitForTimeout(500);
      await p.evaluate(() => { // as a browser does that enlarges only the text
        const walk = (rules) => { for (const r of rules) { for (const k of ['font-size', 'line-height']) { const v = r.style?.getPropertyValue(k); if (/px/.test(v)) r.style.setProperty(k, `calc(2 * (${v}))`, r.style.getPropertyPriority(k)); } if (r.cssRules) walk(r.cssRules); } }; for (const x of document.styleSheets) walk(x.cssRules); if (innerWidth < 761) document.documentElement.toggleAttribute('data-big', true);
      }); await p.waitForTimeout(300);
      const cut = await p.evaluate(() => { const out = [], W = document.documentElement.clientWidth; if (document.documentElement.scrollWidth > W) out.push('the page is too wide'); for (const e of [...document.querySelectorAll('.crow')].slice(0, 12).flatMap((r) => [...r.querySelectorAll('h2 :is(a,button),.c-prof,.c-prof a,.c-side,.c-when span,.cadd')])) { if (!e.checkVisibility()) continue; const g = document.createRange(); g.selectNodeContents(e); const r = g.getBoundingClientRect(), b = e.closest('.cadd,.c-prof')?.getBoundingClientRect(); if (r.right > W || r.left < 0 || (b && (r.right > b.right + 1 || r.left < b.left - 1))) out.push(e.textContent); }
        for (const r of [...document.querySelectorAll('.crow')].slice(0, 12)) { const b = r.querySelector('.cadd').getBoundingClientRect(), h = document.createRange(); h.selectNodeContents(r.querySelector('h2')); for (const a of h.getClientRects()) if (a.right > b.left + 1 && a.bottom > b.top + 6 && a.top < b.bottom - 6) out.push('under its button: ' + r.querySelector('h2').textContent); } return out; });
      assert.deepEqual(cut, [], `${route} at ${width} px`); await s.close();
    }
  },
  async 'a clinic that was divided names its present parts, each a link'(t) {
    const old = data.groups.filter((g) => data.groups.some((x) => x.was === g.id)); assert.ok(old.length); const s = await t.open({ width: 390, height: 844, state: mine }), p = s.page; await s.goto('courses');
    for (const g of old) { const now = data.groups.filter((x) => x.was === g.id); await nav(p, 'course/' + g.id); const line = p.locator('.course-now'); assert.equal(await line.innerText(), `Now offered as ${now.map((x) => x.title).join(' and ')}.`); assert.deepEqual(await line.locator('a').evaluateAll((l) => l.map((a) => a.getAttribute('href'))), now.map((x) => '#/course/' + x.id)); }
    await p.locator('.course-now a').first().click(); await p.waitForFunction((x) => document.querySelector('h1')?.textContent === x, fullName(data.groups.find((x) => x.was === old.at(-1).id), data)); await nav(p, 'course/evidence'); assert.equal(await p.locator('.course-now').count(), 0); assert.deepEqual(s.problems, []);
  },
  async 'clinics are in plain sight above both lists, with their number, and on a phone too'(t) {
    for (const [view, width, height] of [['next', 1440, 900], ['courses', 1440, 900], ['next', 390, 844], ['courses', 390, 844]]) {
      const s = await t.open({ width, height }), p = s.page; await s.goto(view); const kinds = p.getByRole('group', { name: 'Kind of course' }), clinics = kinds.getByRole('button', { name: /^Clinics \d+$/ }); await clinics.waitFor();
      const at = await clinics.boundingBox(); assert.ok(at.y + at.height < height * 0.5 && at.x >= 0 && at.x + at.width <= width, 'seen without scrolling'); const num = +(await clinics.innerText()).match(/\d+/)[0], [all, ...rest] = (await kinds.getByRole('button').allInnerTexts()).map((x) => +x.match(/\d+/)[0]); assert.ok(num > 40); assert.equal(rest.reduce((a, b) => a + b), all, 'every course has one kind');
      await clinics.click(); assert.equal(await clinics.getAttribute('aria-pressed'), 'true'); assert.match(await p.locator('.count').innerText(), new RegExp(`^${num} clinics$`)); for (const x of (await p.locator('.crow h2').allInnerTexts()).slice(0, 6)) assert.doesNotMatch(x, /^(Evidence|Administrative Law|Reading Group)/);
      await p.getByRole('searchbox').fill('evidence'); const every = kinds.getByRole('button', { name: /^All [1-9]/ }); await every.click(); assert.equal(await every.getAttribute('aria-pressed'), 'true'); await p.locator('.crow h2', { hasText: /^Evidence/ }).first().waitFor();
    }
  },
  async 'long term: over 60 goes by the latest class, and every row that passes shows the numbers'(t) {
    for (const [width, when] of [[1440, 'spring'], [1440, 'fall'], [390, 'spring']]) {
      const s = await t.open({ width, height: 900, state: mine }), p = s.page; await s.goto(`courses/size=over60&when=${when}`); const ids = await p.locator('.crow').evaluateAll((l) => l.map((e) => e.dataset.gid));
      assert.equal(ids.includes('administrative-law'), when === 'spring'); if (when === 'fall') assert.ok(!ids.includes('federal-courts'), 'one fall of 102 was not the last one');
      for (const text of await p.locator('.c-side.is-asked').evaluateAll((l) => l.filter((e) => e.checkVisibility() && ![...document.querySelectorAll('.cpart')].some((x) => /^These might match/.test(x.textContent) && x.compareDocumentPosition(e) & 4)).map((e) => [...e.querySelectorAll('small')].filter((x) => x.checkVisibility()).map((x) => x.textContent).join(' ')))) assert.ok(Math.max(...text.replace(/in \d{4}/g, '').match(/\d+/g).map(Number)) > 60, text);
      assert.deepEqual(s.problems, []); await s.close();
    }
  },
  async 'a search finds a course of another kind than the one that is chosen, in both lists'(t) {
    for (const width of [1280, 390]) for (const view of ['courses', 'next']) {
      const s = await t.open({ width, height: 844, state: mine }), p = s.page; await s.goto(view); await p.getByRole('button', { name: /^Clinics \d+$/ }).click(); await search(s).fill('administrative law');
      await p.getByRole('heading', { name: /^Other (courses|classes) that match$/ }).waitFor({ state: 'attached' }); await p.locator('.crow h2', { hasText: /^Administrative Law$/ }).first().waitFor(); assert.match(await p.locator('.count').textContent(), /^0 of \d+ clinics, and \d+ other/); await s.close();
    }
  },
  async 'a course already taken says so in the place of its button, can be taken again from its record, and no row changes its height'(t) {
    const state = { ...mine, profile: { start: '202503', grad: '202801' }, plan: { 202603: [{ g: 'administrative-law' }] } };
    for (const width of [1440, 390]) {
      const s = await t.open({ width, height: 900, state }), p = s.page, row = p.locator('article[data-gid="administrative-law"]'), tall = () => p.locator('.crow').evaluateAll((l) => l.slice(0, 6).map((e) => Math.round(e.getBoundingClientRect().height))); await s.goto('next/q=administrative law'); assert.ok(await p.locator('.ctaken:visible').count() > 0); await nav(p, 'courses');
      assert.match(await row.locator('.ctaken').innerText(), /^Taken\s+in\s+Fall 2026$/); assert.equal(await row.locator('.cadd').isVisible(), false); const was = await tall(); await p.locator('.cadd:visible').first().click(); await p.locator('.toast').waitFor(); assert.deepEqual(await tall(), was);
      await row.locator('h2 a').click(); const d = p.getByRole('dialog', { name: 'Administrative Law' }); await d.getByText('Taken in Fall 2026.').waitFor(); await d.locator('.hg-lately').getByText('Ran 4 of the last 4 falls').waitFor(); assert.equal(await d.getByRole('button', { name: /Add to plan/ }).count(), 0);
      await d.getByRole('link', { name: 'Full record and description' }).click(); await p.getByRole('button', { name: 'Add to plan: Administrative Law' }).click(); await nav(p, 'courses'); assert.match(await row.locator('.cadd').innerText(), /In plan/); assert.deepEqual(s.problems, []); await s.close();
    }
  },
  async 'adding a course that runs in both semesters asks which, in the message, and waits for no answer'(t) {
    for (const width of [1440, 390]) {
      const s = await t.open({ width, height: 900, state: mine }), p = s.page, season = async () => (await stateOf(p)).prefs.season?.['professional-responsibility'] ?? 'either'; await s.goto('courses'); await p.locator('article[data-gid="professional-responsibility"] .cadd').click();
      const toast = p.locator('.toast'); await toast.getByText('Which semester?').waitFor(); assert.ok((await stateOf(p)).interest['professional-responsibility']); assert.equal(await season(), 'either'); await toast.getByRole('button', { name: /in spring$/ }).click(); await toast.getByText('Want to take for any spring.').waitFor(); assert.equal(await season(), 'spring');
      await toast.getByRole('button', { name: 'Undo' }).click(); assert.equal(await season(), 'either'); assert.ok((await stateOf(p)).interest['professional-responsibility']); await p.locator('article[data-gid="international-business-transactions"] .cadd').click(); await toast.getByText(/Want to take for any spring/).waitFor(); assert.equal(await toast.getByText('Which semester?').count(), 0); assert.deepEqual(s.problems, []); await s.close();
    }
  },
};
