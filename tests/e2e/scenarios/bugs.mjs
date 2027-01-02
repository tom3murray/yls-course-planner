// Ways a student could lose work or get a wrong record. The rules themselves are in tests/unit/rollover.test.mjs.
import { assert, data, next, sample, seeded, stateOf, nextOfferings } from '../helpers.mjs';
import { encodeShare } from '../../../site/js/lib/share.js';
import { nextTermCode, termLabel } from '../../../site/js/lib/format.js';
const prior = data.terms.map((t) => t.code).filter((t) => t < next).sort().at(-1), sched = (picks) => ({ [next]: { active: 0, list: [{ name: 'A', picks }, { name: 'B', picks: [] }, { name: 'C', picks: [] }] } });
const state = (x) => ({ v: 1, profile: { start: null, grad: null, joint: false }, interest: {}, notes: {}, sched: {}, bids: {}, plan: {}, prefs: {}, ...x });
const noStore = () => (m) => { const block = () => { throw new DOMException('no', 'QuotaExceededError'); }; if (m === 'blocked') Object.defineProperty(window, 'localStorage', { get: block }); else { window.full = true; const set = Storage.prototype.setItem; Storage.prototype.setItem = function (k, v) { if (this === localStorage && window.full) block(); return set.call(this, k, v); }; } };
export default {
  async 'a browser that cannot save says so on every page, with a backup to download'(t) {
    const { a } = sample();
    for (const [mode, width] of [['full', 1280], ['blocked', 390]]) {
      const s = await t.open({ width }); await s.context.addInitScript(noStore(), mode); await s.goto('next'); const note = s.page.getByRole('alert').filter({ hasText: 'not saving' });
      await s.page.getByRole('button', { name: /^Add .* to my schedule/ }).first().click(); await note.waitFor(); assert.equal(await note.count(), 1);
      for (const r of ['plan', 'courses', 'data', '']) { await t.nav(s.page, r); assert.equal(await note.count(), 1, r); assert.ok(await note.isVisible()); assert.ok(await s.page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), 'no sideways scroll'); }
      const got = s.page.waitForEvent('download'); await note.getByRole('button', { name: 'Download a backup' }).click(); const f = await got; assert.match(f.suggestedFilename(), /^yls-planner-backup-\d{4}-\d\d-\d\d\.json$/);
      if (mode === 'full') { await s.page.evaluate(() => { window.full = false; }); await t.nav(s.page, 'next'); await s.page.getByRole('button', { name: /^Add .* to my schedule/ }).first().click(); await note.waitFor({ state: 'detached' }); assert.ok((await stateOf(s.page)).sched[next].list[0].picks.length === 2, 'both are saved now'); }
    }
    assert.ok(a);
  },
  async 'nothing is copied into a finished term'(t) {
    const old = data.offerings.filter((o) => o.t === prior).slice(0, 3), s = await t.open({ state: state({ profile: { start: '202503', grad: '202801', joint: false }, plan: { 202503: [{ g: 'x', custom: 'Mine' }] } }) });
    await s.goto('s/' + await encodeShare({ kind: 'schedule', term: prior, crns: old.map((o) => o.crn), name: 'A' })); assert.equal(await s.page.getByRole('button', { name: /Copy|Compare/ }).count(), 0); assert.match(await t.mainText(s.page), /is over/);
    const own = nextOfferings[0]; await t.nav(s.page, 's/' + await encodeShare({ kind: 'plan', plan: { [prior]: [{ g: old[0].g, crn: old[0].crn }], [next]: [{ g: own.g, crn: own.crn }] } })); await s.page.getByRole('button', { name: 'Copy into my plan' }).click(); await s.page.getByRole('button', { name: 'Add to my plan' }).click();
    const st = await stateOf(s.page); assert.equal(st.plan[prior], undefined); assert.ok(st.sched[next].list[0].picks.includes(own.crn));
  },
  async 'add to plan offers only terms the student can use, and says when none is left'(t) {
    const spring = next.endsWith('01'), t1 = nextTermCode(next), t2 = nextTermCode(t1), g = data.groups.find((x) => !x.yl && !x.off.some((o) => o.t === next) && x.off.length > 2);
    const ask = async (profile) => { const s = await t.open({ state: state({ profile }) }); await s.goto('course/' + g.id); await s.page.getByRole('button', { name: /^Add to plan/ }).first().click(); await s.page.getByRole('button', { name: /^Change my plan/ }).click(); const d = s.page.getByRole('dialog'); await d.waitFor(); return d; };
    let d = await ask({ start: '202403', grad: t2, joint: true, away: [t1] }); assert.equal(await d.getByRole('button', { name: new RegExp(termLabel(t1)) }).count(), 0); assert.equal(await d.getByRole('button', { name: new RegExp(termLabel(t2)) }).count(), 1); assert.equal(await d.getByRole('button', { name: new RegExp(termLabel(nextTermCode(t2))) }).count(), 0);
    d = await ask({ start: t1, grad: null, joint: false }); assert.equal(await d.getByRole('button', { name: new RegExp(termLabel(t1)) }).count(), 0, 'the school assigns the first term');
    d = await ask({ start: spring ? '202403' : '202501', grad: next, joint: false }); assert.match(await d.innerText(), /No term is left for it in your plan/); await d.getByRole('button', { name: 'Change my dates' }).click(); await d.page().getByRole('dialog', { name: 'Your time at YLS' }).waitFor();
    d = await ask({ start: '202203', grad: prior, joint: false }); assert.match(await d.innerText(), /No term is left for it in your plan/);
  },
  async 'a double click opens one dialog, and it stays open'(t) {
    const { a } = sample(), s = await t.open({ state: state({ sched: sched([a.crn]) }) }); await s.page.route('**/details.js', async (r) => { await new Promise((ok) => setTimeout(ok, 400)); await r.continue(); });
    await s.page.goto(t.base); const b = s.page.locator('.classes .offer-title').first(); await b.waitFor(); await b.dblclick(); await s.page.waitForTimeout(900); assert.equal(await s.page.locator('dialog[open]').count(), 1);
    await s.page.keyboard.press('Escape'); await s.page.waitForTimeout(300); assert.equal(await s.page.locator('dialog[open]').count(), 0); await b.dblclick({ delay: 20 }); await s.page.waitForTimeout(400); assert.equal(await s.page.locator('dialog[open]').count(), 1);
  },
  async 'a double click takes off one class, and Undo brings it back'(t) {
    const l = nextOfferings.filter((o, i, all) => !o.pair && !o.yl && o.en === 'open' && all.findIndex((x) => x.g === o.g) === i).slice(0, 4).map((o) => o.crn), s = await t.open({ state: state({ sched: sched(l) }) }), p = s.page, picks = async () => (await stateOf(p)).sched[next].list[0].picks.length;
    await s.goto(''); await p.waitForTimeout(700); await p.locator('.classes-x button').first().dblclick(); await p.waitForTimeout(200); assert.equal(await picks(), 3); await p.locator('.toast').getByRole('button', { name: 'Undo' }).click(); assert.equal(await picks(), 4);
  },
  async 'a class one did not get stays off when a schedule that has it is copied'(t) {
    const [x, y, z] = nextOfferings.filter((o, i, all) => !o.pair && !o.yl && o.en === 'open' && !o.u2 && all.findIndex((q) => q.g === o.g) === i), s = await t.open({ state: state({ profile: { start: '202603', grad: '202901', joint: false }, sched: sched([x.crn, y.crn]), bids: { [next]: { status: { [x.crn]: 'out' } } } }) }), p = s.page;
    await s.goto(''); await t.nav(p, 's/' + await encodeShare({ kind: 'schedule', term: next, crns: [x.crn, z.crn], name: 'A', by: 'Sam' })); await p.getByRole('button', { name: 'Copy as a new schedule' }).click(); await p.locator('.toast').waitFor();
    const q = await stateOf(p), [a, b] = q.sched[next].list; assert.deepEqual([a.picks, a.out, b.picks, b.out, q.bids[next].status], [[y.crn], [x.crn], [z.crn], [x.crn], { [x.crn]: 'out' }]);
  },
  async 'deadlines do not move with the time zone of the device'(t) {
    const words = []; for (const timezoneId of ['Asia/Tokyo', 'America/New_York', 'Pacific/Honolulu']) { const s = await t.open({ timezoneId }); await s.page.clock.setFixedTime(new Date('2026-10-30T03:30:00Z')); await s.goto(); await s.page.locator('.next-step', { hasText: /./ }).waitFor(); words.push((await t.mainText(s.page)).match(/Submit your list[^.]*/)?.[0]); }
    assert.ok(words[0]); assert.equal(new Set(words).size, 1, words.join(' | '));
  },
  async 'the record of a finished term is the final schedule'(t) { // the reported steps, then the next course list
    const pick = (c) => data.offering.get(`${next}-${c}`); if (!pick('21997') || !pick('22038')) return t.note('the classes of the report left the catalog: choose others');
    const s = await t.open({ state: state({ profile: { start: '202503', grad: '202801', joint: false }, sched: sched(['21997', '22034']) }) }); await s.goto('plan');
    await s.page.locator('.plan-card').filter({ hasText: pick('21997').title }).first().click(); const d = s.page.getByRole('dialog'), u = d.locator('[data-k=u]'); await d.locator('summary', { hasText: /^Options/ }).click(); if (await u.count()) await u.selectOption({ index: 1 }); else await d.locator('[data-k=tag]').selectOption('sp'); await d.getByRole('button', { name: 'Done' }).click();
    await s.page.waitForFunction(() => !history.state?.dlg); await t.nav(s.page, ''); await s.page.getByRole('button', { name: `Remove ${pick('22034').title}` }).click(); await s.page.evaluate(async (n) => { const S = await import('/js/lib/store.js'); S.togglePick(n, '22000'); S.togglePick(n, '22038'); }, next);
    const later = nextTermCode(next); await s.page.route('**/core.json', async (r) => { const j = await (await r.fetch()).json(), o = j.offerings.filter((x) => x.t === next).slice(0, 20); j.terms.push({ ...j.terms.find((x) => x.code === next), code: later, label: termLabel(later) }); j.offerings.push(...o.map((x) => ({ ...x, id: undefined, t: later }))); j.next = later; await r.fulfill({ json: j }); }); await s.page.route(`**/desc-${later}.json`, (r) => r.fulfill({ json: {} })); // next.json still names the old term, as while a new list is going live
    await s.page.reload(); await t.ready(s.page); assert.deepEqual((await stateOf(s.page)).plan[next].map((e) => e.crn).sort(), ['21997', '22000', '22038']);
    await t.nav(s.page, 'plan'); const box = await s.page.locator(`[data-term="${next}"]`).innerText(); for (const c of ['21997', '22000', '22038']) assert.ok(box.includes(pick(c).title), c); assert.ok(!box.includes(pick('22034').title));
  },
  async 'a course open in one tab, moved in another: an edit never lands on its neighbor'(t) {
    const [x, y, z] = data.groups.filter((g) => !g.off.some((o) => o.t >= next || o.u2) && g.off.length > 2).map((g) => ({ g: g.id })), F = '202703', s = await t.open({ state: state({ profile: { start: '202603', grad: '202901', joint: false }, plan: { [F]: [x, y, z] } }) });
    await s.goto('plan'); await s.page.locator(`[data-f="${F}|1"]`).click(); const d = s.page.getByRole('dialog'); await d.waitFor(); const two = await s.context.newPage(); await two.addInitScript(() => sessionStorage.setItem('seeded', '1')); await two.goto(t.base + '#/plan'); await t.ready(two);
    const other = (f) => two.evaluate(async ([F, f, g]) => { const S = await import('/js/lib/store.js'); S.update('plan', (st) => { const l = st.plan[F]; f === 'first' ? l.shift() : l.splice(l.findIndex((e) => e.g === g), 1); }); }, [F, f, y.g]);
    await other('first'); await s.page.waitForTimeout(200); if (!(await d.locator('[data-k=tag]').isVisible())) await d.locator('summary', { hasText: /^Options/ }).click(); await d.locator('[data-k=tag]').selectOption('sp'); assert.deepEqual((await stateOf(s.page)).plan[F], [{ ...y, tag: 'sp' }, z]);
    await other('mine'); await d.waitFor({ state: 'detached' }); assert.deepEqual((await stateOf(s.page)).plan[F], [z]);
  },
  async 'Undo after an edit and a move in one dialog takes back both'(t) {
    const g = data.groups.find((x) => !x.off.some((o) => o.t >= next) && x.off.length > 2).id, s = await t.open({ state: state({ profile: { start: '202603', grad: '202901', joint: false }, plan: { 202703: [{ g }] } }) }), now = async () => { const { plan } = await stateOf(s.page); return ['202703', '202801'].map((k) => (plan[k] ?? []).map((e) => e.tag)); };
    await s.goto('plan'); await s.page.locator('[data-f="202703|0"]').click(); const d = s.page.getByRole('dialog'); await d.locator('summary', { hasText: /^Options/ }).click(); await d.locator('[data-k=tag]').selectOption('sp'); await d.getByRole('button', { name: /^Spring 2028/ }).click(); await s.page.waitForTimeout(150); assert.deepEqual(await now(), [[], ['sp']]); await d.getByRole('button', { name: 'Done' }).click();
    assert.match(await s.page.locator('.toast').innerText(), /Spring 2028/); await s.page.locator('.toast').getByRole('button', { name: 'Undo' }).click(); assert.deepEqual(await now(), [[undefined], []]);
  },
  async 'Undo restores the units of a class while another tab shows the plan'(t) {
    const o = nextOfferings.find((x) => x.u2), s = await t.open({ state: state({ profile: { start: '202603', grad: '202901', joint: false }, sched: sched([o.crn]), plan: { [next]: [{ g: o.g, crn: o.crn, live: 1, u: o.u2 }] } }) }); await s.goto('');
    const two = await s.context.newPage(); await two.addInitScript(() => sessionStorage.setItem('seeded', '1')); await two.goto(t.base + '#/plan'); await t.ready(two); await s.page.bringToFront();
    await s.page.getByRole('button', { name: /^Remove / }).click(); await two.waitForTimeout(200); await s.page.locator('.toast').getByRole('button', { name: 'Undo' }).click(); assert.equal((await stateOf(s.page)).plan[next]?.[0].u, o.u2);
  },
  async 'a joint degree can be ticked before the class is chosen'(t) {
    const s = await t.open(); await s.goto('plan'); await s.page.getByRole('button', { name: 'Plan for a joint degree' }).click(); const d = s.page.getByRole('dialog'), box = d.getByRole('checkbox', { name: 'Plan for a joint degree' }); await box.uncheck(); await box.check();
    await d.locator('.dates-card').nth(1).click(); await d.getByRole('button', { name: 'Show my plan' }).click(); await d.waitFor({ state: 'detached' }); const { profile } = await stateOf(s.page); assert.equal(profile.joint, true); assert.equal(+profile.grad.slice(0, 4) - profile.start.slice(0, 4), 4);
  },
  async 'two classes pressed while the details load open one dialog, the last, and none on another page'(t) {
    const { a } = sample(), b = nextOfferings.find((o) => o.g !== a.g), s = await t.open({ state: state({ sched: sched([a.crn, b.crn]) }) }), p = s.page; let free, held = new Promise((r) => { free = r; }); await p.route('**/details.js', async (r) => { await held; await r.continue(); });
    await p.goto(t.base, { waitUntil: 'commit' }); const c = p.locator('.classes .offer-title'); await c.nth(1).waitFor(); await c.nth(0).click(); await c.nth(1).click(); free(); await p.locator('dialog[open]').waitFor(); await p.waitForTimeout(300);
    assert.deepEqual(await p.locator('dialog[open] .dialog-head h2').allInnerTexts(), [b.title]);
    const s2 = await t.open({ state: state({ sched: sched([a.crn]) }) }), q = s2.page; held = new Promise((r) => { free = r; }); await q.route('**/details.js', async (r) => { await held; await r.continue(); }); await q.goto(t.base, { waitUntil: 'commit' }); await q.locator('.classes .offer-title').click(); await q.evaluate(() => { location.hash = '#/about'; }); await q.locator('[data-view=about] h1').waitFor(); free(); await q.waitForTimeout(400); assert.equal(await q.locator('dialog[open]').count(), 0);
  },
  async 'on a slow device, closing a dialog or reloading with one open never leaves the page'(t) {
    const s = await t.open({ state: seeded() }), p = s.page; await p.addInitScript(() => { const go = History.prototype.go; History.prototype.go = function (n) { setTimeout(() => go.call(this, n), 900); }; }); await p.goto(t.base + '#/next'); await t.ready(p);
    const here = async (what) => { await p.waitForTimeout(2600); assert.equal(await p.evaluate(() => [location.hash, document.querySelector('main .view')?.dataset.view, history.state?.dlg ?? 0].join()), '#/next,next,0', what); };
    await p.locator('.crow .offer-title').first().click(); await p.locator('dialog[open]').waitFor(); await p.keyboard.press('Escape'); await here('closed');
    await p.locator('.crow .offer-title').first().click(); await p.locator('dialog[open]').waitFor(); await p.evaluate(() => location.reload()); await here('reloaded');
  },
  async 'completing the totals of earlier semesters keeps what was taken since'(t) {
    const s = await t.open({ state: { v: 1, profile: { start: '202503', grad: '202801', credit: { units: 30, asOf: '202603' } }, plan: { 202603: [{ g: 'evidence', u: 4 }] } } }), p = s.page, dlg = p.getByRole('dialog'); await s.goto('plan');
    const units = () => p.locator('.reqs-units strong').innerText(), was = await units(), credit = async (fill) => { await p.getByRole('button', { name: /^Change my year/ }).click(); const more = dlg.locator('summary', { hasText: 'Count courses I already finished' }); await more.waitFor(); if (!(await dlg.getByLabel('Total units').isVisible())) await more.click(); await fill(); await dlg.getByRole('button', { name: 'Save' }).click(); await p.locator('dialog[open]').waitFor({ state: 'detached' }); return (await stateOf(p)).profile.credit; };
    const kept = await credit(async () => { await dlg.getByText(/^Your total is through Spring 2026, and courses since then count/).waitFor(); await dlg.getByLabel(/^Graded/).fill('12'); }); assert.deepEqual([kept.units, kept.graded, kept.asOf, await units()], [30, 12, '202603', was]);
    const now = await credit(() => dlg.getByLabel('Total units').fill('34')); assert.deepEqual([now.units, now.asOf], [34, '202701'], 'a new total is through the last semester');
  },
  async 'a leave next semester shows in Compare and in a shared plan'(t) {
    const { a } = sample(), dates = { grad: '202901', joint: false, away: [] }, s = await t.open({ state: state({ profile: { start: '202603', grad: '202903', joint: false, away: [next] }, sched: sched([a.crn]), plans: { active: 0, list: [{ id: 'My plan', name: 'My plan', plan: null }, { id: 'Plan B', name: 'Plan B', plan: {}, want: { interest: {}, dates } }] } }) }), p = s.page, name = termLabel(next);
    await s.goto('plan'); await p.getByRole('button', { name: 'Compare', exact: true }).click(); const row = p.getByRole('dialog').getByRole('row', { name: new RegExp('^' + name) }); await row.waitFor(); assert.match(await row.innerText(), /Away/); assert.ok((await row.innerText()).includes(a.title));
    await s.goto('s/' + await encodeShare({ kind: 'plan', start: '202603', grad: '202903', plan: { 202703: [{ g: 'evidence' }] }, profile: { start: '202603', grad: '202903', away: [next] } })); const main = p.locator('main'); await main.getByRole('heading', { name, exact: true }).first().waitFor(); assert.match(await main.innerText(), new RegExp(name + '\\s*Away'));
  },
};
