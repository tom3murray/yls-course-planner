import { yearAsk } from '../../../site/js/lib/dates.js';
import { readFile } from 'node:fs/promises';
import { assert, data, seeded, next, nextOfferings, stateOf, mainText } from '../helpers.mjs';
import { encodeShare, makeBackup } from '../../../site/js/lib/share.js';
import { advance, rng } from '../../unit/lifetime/world.mjs';

async function shareLink(s) {
  const input = s.page.getByRole('dialog').locator('input[readonly]').first();
  await input.waitFor({ state: 'attached' }); // the address is not on screen, the button copies it
  await s.page.waitForFunction(() => document.querySelector('dialog input[readonly]')?.value.includes('#/s/'));
  return input.inputValue();
}
const activePicks = (st) => [...st.sched[next].list[st.sched[next].active].picks].sort();

// The site some semesters later, in this browser only. cut: how many semesters its list still covers.
async function inLater(s, n, cut = 99) {
  let c = JSON.parse(await readFile(new URL('../../../site/data/core.json', import.meta.url), 'utf8')); const r = rng(7); for (let i = 0; i < n; i++) c = advance(c, r);
  const from = c.terms.map((t) => t.code).sort().at(-cut) ?? ''; c.terms = c.terms.filter((t) => t.code >= from); c.offerings = c.offerings.filter((o) => o.t >= from); const has = new Set(c.offerings.map((o) => o.g)); c.groups = c.groups.filter((g) => has.has(g.id));
  for (const x of [...c.groups, ...c.profs]) { delete x.off; delete x.offered; } for (const o of c.offerings) delete o.id; const body = JSON.stringify(c);
  for (const f of ['core', 'next']) await s.page.route(`**/data/${f}.json`, (x) => x.fulfill({ contentType: 'application/json', body })); await s.page.route('**/data/desc-*.json', (x) => x.fulfill({ contentType: 'application/json', body: '{}' })); return c.next;
}
const plainClass = nextOfferings.find((o) => o.m.length && !o.pair && !o.yl);
export default {
  async 'a shared schedule shows no exam clash for who writes the paper, and an answer on a seat can be corrected after add/drop'(t) {
    const fixed = (o) => o.ex?.at && !o.ex.e && !o.pair && !o.yl, pair = nextOfferings.filter((o) => fixed(o) && /paper option/i.test(o.ev)).flatMap((a) => nextOfferings.filter((b) => fixed(b) && b.g !== a.g && b.ex.s === a.ex.s && b.ex.at === a.ex.at).map((b) => [a, b]))[0];
    if (pair) for (const paper of [undefined, [pair[0].crn]]) {
      const s = await t.open(); await s.goto('s/' + await encodeShare({ kind: 'schedule', term: next, crns: pair.map((o) => o.crn), name: 'A', paper })); await s.page.locator('.classes li').first().waitFor();
      assert.equal(/exams at the same time| exam\./.test(await s.page.locator('.shared').innerText()), !paper); assert.equal(await s.page.locator('.classes .is-clash').count(), paper ? 0 : 2); await s.close();
    }
    const o = plainClass, s = await t.open({ state: { v: 1, sched: { [next]: { active: 0, list: [{ name: 'A', picks: [o.crn] }] } }, bids: { [next]: { status: { [o.crn]: 'wait' } } } } }), p = s.page, seat = p.getByLabel('Your seat in ' + o.title), { add } = (await import('../../../site/js/lib/bids.js')).datesFor(next);
    if (!add) return; await p.clock.setFixedTime(new Date(Date.parse(add[1] + 'T12:00:00') + 10 * 864e5)); await s.goto(); await seat.waitFor(); assert.equal(await seat.inputValue(), 'wait'); await seat.selectOption({ label: 'In' }); assert.equal((await stateOf(p)).bids[next].status[o.crn], 'in'); await seat.selectOption({ label: 'Got a seat?' }); await seat.waitFor();
  },
  async 'schedule share link opens in a fresh browser and copies'(t) {
    const a = await t.open({ state: seeded() });
    await a.goto(); await a.page.locator('.next-more > button').click(); await a.page.getByRole('button', { name: 'Share', exact: true }).click();
    const url = await shareLink(a);
    assert.ok(url.length < 2000, 'link is short enough to paste: ' + url.length);
    assert.ok(!url.includes('Ask around'), 'notes are not in the link');
    const b = await t.open();
    await b.page.goto(url); await t.ready(b.page);
    assert.match(await b.page.locator('h1').innerText(), /Shared Spring 2027 schedule/);
    await b.page.getByRole('button', { name: 'Copy all to my schedule' }).click();
    assert.deepEqual(activePicks(await stateOf(b.page)), activePicks(seeded()));
    assert.deepEqual((await stateOf(b.page)).notes, {});
  },
  async 'a shared schedule says what the site is to someone new, and never replaces your own classes without asking'(t) {
    const link = 's/' + await encodeShare({ kind: 'schedule', term: next, crns: nextOfferings.slice(0, 2).map((o) => o.crn), name: 'A' }), old = seeded(), lists = async (s) => (await stateOf(s.page)).sched[next].list.map((x) => x.picks);
    const n = await t.open({ width: 390, height: 844 }); await n.goto(link); assert.match(await n.page.locator('main').innerText(), /free, unofficial site/); assert.equal(await n.page.getByRole('button', { name: 'Compare' }).count(), 0, 'nothing to compare with yet');
    await n.page.getByRole('button', { name: 'Copy all to my schedule' }).click(); await n.page.locator('main').getByRole('link', { name: 'Open my schedule' }).click(); await n.page.waitForFunction(() => location.hash === '#/');
    const s = await t.open({ state: old }), copy = s.page.getByRole('button', { name: 'Copy as a new schedule' }), mine = old.sched[next].list[0].picks, theirs = nextOfferings.slice(0, 2).map((o) => o.crn);
    await s.goto(link); assert.doesNotMatch(await s.page.locator('main').innerText(), /free, unofficial site/); assert.equal(await s.page.getByRole('button', { name: 'Compare' }).count(), 1);
    await copy.click(); assert.deepEqual(await lists(s), [mine, theirs, []], 'an empty schedule takes the copy'); await s.page.getByRole('button', { name: 'Undo' }).click(); assert.deepEqual(await lists(s), [mine, [], []]);
    const full = structuredClone(old); full.sched[next].list = full.sched[next].list.map((x, i) => ({ ...x, picks: [nextOfferings[5 + i].crn] })); const f = await t.open({ state: full }); await f.goto(link); const before = await lists(f);
    await f.page.getByRole('button', { name: 'Copy all to my schedule' }).click(); await f.page.getByRole('dialog', { name: 'Which schedule should it replace?' }).waitFor(); assert.deepEqual(await lists(f), before, 'nothing changes before the choice');
  },
  async 'plan share link opens in a fresh browser and copies'(t) {
    const a = await t.open({ state: seeded() });
    await a.goto('plan'); await a.page.getByRole('button', { name: 'Share plan' }).click();
    const url = await shareLink(a);
    assert.ok(url.length < 2000, 'link is short enough to paste: ' + url.length);
    const b = await t.open();
    await b.page.goto(url); await t.ready(b.page);
    assert.match(await b.page.locator('h1').innerText(), /Shared law school plan/);
    await b.page.getByRole('button', { name: 'Copy into my plan' }).click();
    const plan = (await stateOf(b.page)).plan, want = (await stateOf(a.page)).plan;
    assert.ok(want[next]?.length >= seeded().plan[next].length, 'next semester is in the plan and in the link');
    for (const [term, list] of Object.entries(want)) assert.equal(plan[term]?.length, term < next ? undefined : list.length, `term ${term}: finished terms are not copied, the others completely`);
  },
  async 'a shared link whose name is made to look official says first that somebody else chose its words'(t) {
    const words = 'Someone made this link. Its names and text are theirs, not Yale’s or this site’s.', by = 'Official registrar notice', plan = { [next]: [{ g: plainClass.g, crn: plainClass.crn }] };
    for (const width of [1280, 390]) for (const link of [{ kind: 'schedule', term: next, crns: [plainClass.crn], name: 'A', by }, { kind: 'schedule', term: next, crns: ['99999'], name: 'A', by }, { kind: 'plan', plan, start: '202603', name: by, by }]) {
      const s = await t.open({ width, height: 844 }), p = s.page; await s.goto('s/' + await encodeShare(link)); const text = await p.locator('main').innerText(); assert.ok(text.indexOf(words) >= 0, `${link.kind} at ${width}`); assert.equal(text.split(words).length, 2, 'once');
      const [line, title] = await p.evaluate(() => ['.shared-made', 'main h1'].map((x) => document.querySelector(x).getBoundingClientRect())); assert.ok(line.bottom <= title.top && line.height > 0, 'above the title'); await s.close();
    }
  },
  async 'the sender can put a name on the link, and a copied plan asks for the reader’s own year'(t) {
    const a = await t.open({ state: seeded() }); await a.goto('plan'); await a.page.getByRole('button', { name: 'Share plan' }).click(); const plain = await shareLink(a), before = await stateOf(a.page);
    await a.page.getByLabel(/^Your name/).fill('Maya <b>'); await a.page.waitForFunction((u) => document.querySelector('dialog input[readonly]').value !== u, plain); const url = await shareLink(a); assert.deepEqual(await stateOf(a.page), before, 'the name is kept only in the link');
    const b = await t.open({ width: 390, height: 844 }); await b.page.goto(url); await t.ready(b.page); assert.equal(await b.page.locator('h1').innerText(), 'Maya <b>’s law school plan');
    await b.page.getByRole('button', { name: 'Copy into my plan' }).click(); assert.equal((await stateOf(b.page)).profile.start, null, 'the year of the sender is not taken over');
    await b.page.getByRole('link', { name: 'Open my plan' }).click(); await b.page.getByRole('heading', { name: yearAsk().text }).waitFor();
  },
  async 'Share also moves everything to the student’s own device, which says what will happen and loses nothing'(t) {
    const a = await t.open({ state: seeded() }); await a.goto('plan'); await a.page.getByRole('button', { name: 'Share plan' }).click(); await shareLink(a);
    await a.page.getByRole('button', { name: 'My other device' }).click(); const box = a.page.getByLabel('Link to move your data'); await box.waitFor(); const url = await box.inputValue(); assert.match(url, /#\/data\/1/);
    assert.equal(await a.page.getByLabel(/^Your name/).isVisible(), false); await a.page.getByRole('button', { name: 'Someone else' }).click(); assert.match(await shareLink(a), /#\/s\//);
    const b = await t.open({ width: 390, height: 844 }), p = b.page; await p.goto(url); await t.ready(p); assert.equal(await p.locator('h1').innerText(), 'Bring your planner to this device'); assert.equal(new URL(p.url()).hash, '#/data', 'the private link leaves the address');
    assert.match(await mainText(p), /On this device now\s+Nothing yet/); assert.equal(await stateOf(p), null, 'nothing changes before the answer');
    await p.getByRole('button', { name: 'Load it on this device' }).click(); await p.getByRole('link', { name: 'Open my schedule' }).waitFor(); assert.deepEqual((await stateOf(p)).notes, seeded().notes); assert.equal(await p.getByRole('button', { name: 'Bring it back' }).count(), 0, 'there was nothing to keep');
    // A device with its own classes: they are named, kept, and come back after a reload.
    const own = { v: 1, profile: { start: null, grad: null }, sched: { [next]: { active: 0, list: [{ name: 'A', picks: [nextOfferings[3].crn] }, { name: 'B', picks: [] }, { name: 'C', picks: [] }] } } }, c = await t.open({ state: own }), q = c.page;
    await q.goto(url); await t.ready(q); assert.match(await mainText(q), /On this device now\s+Only here: [^]*\(Spring 2027\)/, 'what would go is named'); assert.deepEqual(await q.locator('.data-confirm .btn.primary').allInnerTexts(), ['Leave this device as it is'], 'nobody knows which is newer, so the main button costs nothing'); await q.getByRole('button', { name: 'Load it, and keep a copy of mine' }).click(); assert.deepEqual(activePicks(await stateOf(q)), activePicks(seeded()));
    await q.reload(); await t.ready(q); await q.getByRole('button', { name: 'Bring it back' }).click(); assert.deepEqual(activePicks(await stateOf(q)), [nextOfferings[3].crn]);
    await q.getByRole('button', { name: 'Bring it back' }).click(); assert.deepEqual(activePicks(await stateOf(q)), activePicks(seeded()), 'and the other way round'); assert.deepEqual([...a.problems, ...b.problems, ...c.problems], []);
  },
  async 'years later: a schedule link still shows its classes, and the plan of somebody who has graduated asks for nothing'(t) {
    const core = JSON.parse(await readFile(new URL('../../../site/data/core.json', import.meta.url), 'utf8')), first = core.terms[3].code, gone = core.terms[0].code, off = core.offerings.filter((o) => o.t < first), left = new Set(core.offerings.filter((o) => o.t >= first).map((o) => o.g)), lost = core.groups.filter((g) => !left.has(g.id));
    const later = { ...core, goesBack: gone, terms: core.terms.slice(3), offerings: core.offerings.filter((o) => o.t >= first), groups: core.groups.filter((g) => left.has(g.id)) }, past = { v: 1, offerings: off, groups: lost.map(({ id, title }) => ({ id, title })), profs: [] };
    const l = off.filter((o) => o.t === gone && o.m.length && !o.pair && !o.yl && !o.u2), a = l.find((o) => !left.has(o.g)) ?? l[0], b = l.find((o) => left.has(o.g) && o.g !== a.g);
    const open = async (link) => { const s = await t.open({}); await s.page.route('**/data/core.json*', (r) => r.fulfill({ contentType: 'application/json', body: JSON.stringify(later) })); await s.page.route('**/data/past.json*', (r) => r.fulfill({ contentType: 'application/json', body: JSON.stringify(past) })); await s.goto(link); return s; };
    const s = await open('s/' + await encodeShare({ kind: 'schedule', term: gone, crns: [a.crn, b.crn], by: 'Maya' })), text = await s.page.locator('main').innerText(); assert.doesNotMatch(text, /no longer has its course list|no longer in the catalog/); for (const o of [a, b]) assert.ok(text.includes(o.title), o.title); assert.deepEqual(s.problems, []);
    const plan = { kind: 'plan', start: '202003', grad: '202301', plan: { 202103: [{ g: b.g }] }, next: '202303' }, p = await open('s/' + await encodeShare(plan)); await p.page.locator('.shared-board').waitFor(); assert.doesNotMatch(await p.page.locator('main').innerText(), /still needed|needed/i); assert.deepEqual(p.problems, []);
    const q = await open('s/' + await encodeShare({ ...plan, start: '202503', grad: '202801' })); await q.page.locator('.shared-board').waitFor(); assert.match(await q.page.locator('main').innerText(), /needed/i, 'a student’s own still has it');
  },
  async 'a friend adds one class of a shared schedule, sees a clash before the press, and can then compare'(t) {
    const list = nextOfferings.filter((o) => o.m.length && o.en === 'open' && !o.pair && !o.u2 && !o.yl), meet = (a, b) => a.m.some(([d, s, e]) => b.m.some(([d2, s2, e2]) => d === d2 && s < e2 && s2 < e));
    const a = list[0], b = list.find((x) => x.g !== a.g && !meet(x, a)), mine = list.find((x) => ![a.g, b.g].includes(x.g) && meet(x, b) && !meet(x, a)), link = 's/' + await encodeShare({ kind: 'schedule', term: next, crns: [a.crn, b.crn], by: 'Maya' });
    for (const width of [1280, 390]) {
      const s = await t.open({ width, height: 844 }), p = s.page; await s.goto(link); const add = (o) => p.locator(`[data-f="add${o.crn}"]`); await add(a).click(); await p.waitForFunction((c) => document.querySelector(`[data-f="add${c}"]`).textContent === 'Remove', a.crn);
      assert.deepEqual(activePicks(await stateOf(p)), [a.crn], 'one class, not all'); assert.equal(await add(a).evaluate((e) => e === document.activeElement), true, 'the focus stays'); await p.getByRole('button', { name: 'Compare' }).waitFor(); assert.deepEqual(await p.locator('main .btn.primary').allInnerTexts(), ['Open my schedule']);
      await add(a).click(); await p.getByRole('button', { name: 'Copy all to my schedule' }).waitFor(); assert.deepEqual(activePicks(await stateOf(p)), []); assert.ok(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth)); assert.deepEqual(s.problems, []); await s.close();
    }
    const s = await t.open({ state: { v: 1, sched: { [next]: { active: 0, list: [{ name: 'A', picks: [mine.crn] }] } } } }); await s.goto(link); const row = s.page.locator('.classes > li', { has: s.page.locator(`[data-f="add${b.crn}"]`) }); await row.getByText('Clashes with').waitFor(); assert.equal(await s.page.locator('.shared-note.is-clash').count(), 1);
    await s.goto(); await s.page.getByText('Your year:').waitFor(); assert.doesNotMatch(await s.page.locator('.next-needs').textContent(), /\.Your year/, 'two sentences keep their space');
  },
  async 'a device link says which copy is newer and what would go, and never makes the loss the main button'(t) {
    const at = Date.now() - 36e5, now = seeded(), old = seeded(); now.plan['202703'].push({ g: 'custom', custom: 'Newer seminar', u: 2 }); now.sched[next].list[1].picks = [nextOfferings[7].crn];
    const link = async (state, x) => 'data/' + await encodeShare({ kind: 'backup', state, at: x }), open = async (state, changed) => { const s = await t.open({ state }); await s.goto(); await s.page.evaluate((x) => localStorage.setItem('yls-planner.v1.at', x), changed); return s; }, main = (s) => s.page.locator('.data-confirm .btn.primary').allInnerTexts();
    const a = await open(now, at); await a.goto(await link(old, at - 36e5)); assert.match(await mainText(a.page), /The link is older than what is on this device\.[^]*Last changed [^]*Nothing that is missing here\.[^]*Only here: [^]*Newer seminar \(Fall 2027\)/); assert.deepEqual(await main(a), ['Leave this device as it is']);
    await a.page.getByRole('button', { name: 'Load it, and keep a copy of mine' }).click(); await a.page.reload(); await t.ready(a.page); await a.page.getByRole('button', { name: 'Bring it back' }).click(); const back = await stateOf(a.page); assert.ok(back.plan['202703'].some((e) => e.custom === 'Newer seminar'), 'the way back outlasts a reload'); assert.equal(await a.page.evaluate(() => +localStorage.getItem('yls-planner.v1.at')), at, 'with the time it was last changed');
    await a.goto(await link(old, at - 36e5)); assert.match(await mainText(a.page), /The link is older/, 'what was brought back is not taken for the copy');
    const b = await open(old, at - 36e5); await b.goto(await link(now, at)); assert.match(await mainText(b.page), /The link is newer than what is on this device\./); assert.deepEqual(await main(b), ['Load it, and keep a copy of mine']); await b.page.getByRole('button', { name: 'Load it, and keep a copy of mine' }).click(); await b.page.getByRole('link', { name: 'Open my plan' }).waitFor();
    await b.goto(await link(now, at)); assert.equal(await b.page.locator('h1').innerText(), 'This device is up to date'); assert.equal(await b.page.getByRole('button', { name: /^Load it/ }).count(), 0);
  },
  async 'a friend compares a shared schedule with their own in one press: both weeks, the classes both have, and when both are free'(t) {
    const [x, y, z] = [...new Map(nextOfferings.filter((o) => o.m.length).map((o) => [o.g, o])).values()], link = 's/' + await encodeShare({ kind: 'schedule', term: next, crns: [x.crn, y.crn], by: 'Maya' });
    const state = { v: 1, profile: { start: null, grad: null }, sched: { [next]: { active: 0, list: [{ name: 'A', picks: [z.crn, x.crn] }, { name: 'B', picks: [] }, { name: 'C', picks: [] }] } } };
    for (const width of [1280, 390]) { const s = await t.open({ width, height: 844, state }); await s.goto(link); await s.page.getByRole('button', { name: 'Compare' }).click(); const d = s.page.getByRole('dialog', { name: 'Compare with my schedule' });
      assert.equal(await d.locator('.sg-week').count(), 2); assert.equal(await d.locator('.shared-same').innerText(), `You share ${x.title}.`); assert.equal(await d.getByText('Both', { exact: true }).count(), 2); assert.match(await d.innerText(), /Maya’s[^]*Mine[^]*When you are both free/);
      const dots = await d.locator('li:has(strong) .classes-dot').evaluateAll((l) => l.map((e) => e.className)); assert.equal(dots[0], dots[1], 'one color for the class both have'); assert.ok(await d.evaluate((e) => e.scrollWidth <= e.clientWidth + 1)); await s.close(); }
  },
  async 'whoever opens a link loses nothing: their own classes are marked, and a copied plan never touches their schedule'(t) {
    const open = nextOfferings.filter((o) => o.m.length && o.en === 'open' && !o.pair && !o.yl && !o.u2), uniq = [...new Map(open.map((o) => [o.g, o])).values()], [x, y, z] = uniq, later = { 202703: [{ g: 'evidence' }], 202801: [{ g: 'antitrust' }] };
    const own = { v: 1, profile: { start: '202603', grad: '202901' }, plan: later, sched: { [next]: { active: 0, list: [{ name: 'A', picks: [x.crn] }, { name: 'B', picks: [] }, { name: 'C', picks: [] }] } } };
    for (const width of [1280, 390]) {
      const s = await t.open({ width, height: 844, state: own }), p = s.page; await s.goto(); const raw = () => p.evaluate(() => localStorage.getItem('yls-planner.v1')), was = await raw();
      await t.nav(p, 's/' + await encodeShare({ kind: 'schedule', term: next, crns: [x.crn, y.crn], by: 'Maya', on: '2027-01-02' })); await p.getByText('As shared on January 2, 2027.').waitFor();
      assert.equal(await p.getByText('Yours too').count(), 2); assert.equal(await p.getByText('Yours too').locator('visible=true').count(), 1); assert.equal(await p.locator(`[data-f="add${x.crn}"]`).isVisible(), false, 'nothing here takes away what was theirs'); assert.equal(await p.locator('.shared-add:visible').count(), 1);
      await p.getByRole('button', { name: 'Compare' }).click(); await p.getByRole('dialog').waitFor(); await p.keyboard.press('Escape'); await p.getByRole('dialog').waitFor({ state: 'detached' }); await p.waitForTimeout(300); // closing takes its own step back in the history first
      await t.nav(p, 's/' + await encodeShare({ kind: 'plan', start: '202603', grad: '202901', by: 'Maya', plan: { [next]: [{ g: y.g, crn: y.crn }, { g: z.g, crn: z.crn }], 202703: [{ g: 'federal-courts' }] } })); const copy = p.getByRole('button', { name: 'Copy into my plan' }); await copy.click();
      const d = p.getByRole('dialog', { name: 'Copy into my plan' }); assert.match(await d.innerText(), /1 course you do not have yet will be added\. Their Spring 2027 classes go into Schedule B, and your own schedule stays as it is\./); assert.equal(await raw(), was, 'nothing is saved before the press');
      await d.getByRole('button', { name: 'Add to my plan' }).click(); await p.getByText('Spring 2027 is in Schedule B.').waitFor(); const now = await stateOf(p); assert.equal(now.sched[next].active, 0); assert.deepEqual(now.sched[next].list.map((l) => l.picks), [[x.crn], [y.crn, z.crn], []]); assert.ok(now.plan['202703'].some((e) => e.g === 'federal-courts'));
      await p.reload(); await t.ready(p); await p.getByText('Your plan already has all of these.').waitFor(); assert.equal(await copy.count(), 0, 'nothing is left to copy'); assert.deepEqual(s.problems, []);
    }
  },
  async 'the sender sees what the link shows, and that what they said about seats is left out'(t) {
    const state = seeded(), crn = state.sched[next].list[0].picks[0]; state.bids = { [next]: { status: { [crn]: 'wait' } } }; state.sched[next].list[0].backup = { [crn]: '1' }; const s = await t.open({ state }), p = s.page; await s.goto(); await p.locator('.next-more > button').click(); await p.getByRole('button', { name: 'Share', exact: true }).click(); const url = await shareLink(s), d = p.getByRole('dialog');
    assert.match(await d.innerText(), /Your notes and what you said under “Got a seat\?” are left out/); assert.equal(await d.locator('input[readonly]').isVisible(), false); assert.equal(await d.getByRole('link', { name: 'See what they see' }).getAttribute('href'), url + '/preview'); await d.getByRole('button', { name: 'Copy link' }).click(); await d.getByRole('button', { name: 'Link copied' }).waitFor(); assert.equal(await p.locator('.toast').count(), 0, 'nothing lies over the window'); await d.getByRole('button', { name: 'Copy link' }).waitFor({ timeout: 6000 });
    await t.nav(p, url.split('#/')[1]); await p.getByText('These are the classes of your own schedule.').waitFor(); assert.equal(await p.locator('.shared-add').count(), 0); assert.doesNotMatch(await mainText(p), /waitlisted/i);
  },
  async 'see what they see is the page of a stranger, with its buttons off, and only for the sender'(t) {
    for (const width of [1280, 390]) {
      const s = await t.open({ state: seeded(), width, height: 844 }), p = s.page, picks = seeded().sched[next].list[0].picks, link = 's/' + await encodeShare({ kind: 'schedule', term: next, crns: picks, name: 'A' }); await s.goto(link + '/preview');
      const before = await stateOf(p), line = p.locator('.shared-preview'); assert.match(await line.innerText(), /^Preview\. This is what someone new to the site sees/); assert.match(await mainText(p), /free, unofficial site/);
      assert.ok(await p.locator('.shared-add').count() > 0); for (const b of await p.locator('.shared-add').all()) { assert.equal(await b.isDisabled(), true); assert.equal(await b.innerText(), 'Add'); } assert.equal(await p.getByRole('button', { name: 'Copy all to my schedule' }).isDisabled(), true); assert.equal(await p.locator('.shared-yours:visible').count(), 0);
      await p.locator('.classes .offer-title').first().click(); await p.locator('dialog .offer-facts li').first().waitFor(); assert.equal(await p.locator('dialog .offer-main').count(), 0, 'the details only inform'); await p.keyboard.press('Escape');
      assert.deepEqual((await stateOf(p)).sched, before.sched); await line.getByRole('link', { name: 'Back to my schedule' }).click(); await p.waitForFunction(() => location.hash === '#/');
      const plan = 's/' + await encodeShare({ kind: 'plan', start: before.profile.start, grad: before.profile.grad, plan: await p.evaluate(async () => { const [n, d, st] = await Promise.all([import('/js/lib/nextterm.js'), import('/js/lib/data.js'), import('/js/lib/store.js')]); await d.loadAll(); const s = st.get(), D = d.D; return Object.fromEntries([...new Set([...Object.keys(s.plan), D.next])].map((t) => [t, n.entriesOf(s, t, D)])); }) });
      await t.nav(p, plan + '/preview'); await p.locator('.shared-preview').waitFor(); assert.equal(await p.getByRole('button', { name: 'Copy into my plan' }).isDisabled(), true); assert.deepEqual(s.problems, []); await s.close();
      const other = await t.open({ width, height: 844 }); await other.goto(link + '/preview'); assert.equal(await other.page.locator('.shared-preview').count(), 0, 'passed on by mistake, it is an ordinary link'); assert.equal(await other.page.getByRole('button', { name: 'Copy all to my schedule' }).isDisabled(), false); await other.close();
    }
  },
  async 'the calendar window names every exam in the file and out of it, and the file holds the same'(t) {
    const of = (f) => nextOfferings.find((o) => f(o) && o.m.length && !o.pair && !o.yl), a = of((o) => o.ex?.at >= 360 && /^Exam Required/.test(o.ev)), b = of((o) => o.exu && !o.ex), c = of((o) => o.ex && /Paper Option/.test(o.ev) && o.g !== a.g), list = [{ name: 'A', picks: [a.crn, b.crn, c.crn], paper: [c.crn] }, { name: 'B', picks: [] }, { name: 'C', picks: [] }];
    for (const width of [1280, 390]) { const s = await t.open({ width, height: 844, state: { v: 1, sched: { [next]: { active: 0, list } } } }), p = s.page; await s.goto(); await p.locator('.next-more > button').click(); await p.getByRole('button', { name: 'Add to calendar' }).click(); const d = p.getByRole('dialog'), text = await d.innerText(), [inside, out] = text.split('Not in the file');
      assert.match(inside, /3 classes, January 19 to April 26/); assert.match(inside, /First and last day of add\/drop, January 14 and 26/); assert.equal(inside.match(/Exam in/g).length, 1); assert.match(out, /no date here yet/); assert.match(out, /because you chose the paper/); assert.match(out, /download it again/, 'before the press'); assert.match(out, /The file holds three hours, which is a guess/); assert.match(out, /When papers are due, because the catalog has no dates/);
      const [f] = await Promise.all([p.waitForEvent('download'), d.getByRole('button', { name: 'Download calendar file' }).click()]), ics = await readFile(await f.path(), 'utf8'); assert.equal(ics.match(/^UID:.*-exam@/gm).length, 1); assert.match(ics, /DTSTART;VALUE=DATE:20270114/); assert.match(ics, /SUMMARY:Last day to add or drop/); assert.match(ics, /DTSTART;VALUE=DATE:20270126/); await s.close(); }
  },
  async 'a midterm stands beside the final on the schedule, in the calendar window, in the file and in a shared schedule'(t) {
    const of = (f) => nextOfferings.find((o) => f(o) && o.m.length && !o.pair && !o.yl && o.ex?.at >= 360 && o.ex.k === 'SE' && /^Exam Required/.test(o.ev)), a = of(() => true), b = of((o) => o.g !== a.g && o.ex?.s !== a.ex.s), kind = { k: 'SE', d: 'Scheduled', h: 2 };
    const s = await t.open({ state: { v: 1, sched: { [next]: { active: 0, list: [{ name: 'A', picks: [a.crn, b.crn] }] } } } }), p = s.page;
    await p.route('**/core.json', async (r) => { const j = await (await r.fetch()).json(); for (const o of j.offerings) if (o.t === next && [a.crn, b.crn].includes(o.crn)) o.ex.also = [[`${next.slice(0, 4)}-03-03`, 600, kind]]; await r.fulfill({ json: j }); });
    await s.goto(); await p.locator('.classes-exam').first().waitFor(); assert.equal(await p.getByText(/and an earlier one \w+, Mar 3, 10:00 AM/).count(), 2); assert.match(await p.locator('main').innerText(), /exams at the same time on March 3\.|in class and in the March 3 exam\./); assert.match(await p.locator('.next-mine header').innerText(), /4 exams/);
    await p.locator('.next-more > button').click(); await p.getByRole('button', { name: 'Add to calendar' }).click(); const d = p.getByRole('dialog'); assert.equal((await d.innerText()).match(/Exam in/g).length, 4); assert.equal((await d.innerText()).match(/March 3, 10:00 AM/g).length, 2);
    const [f] = await Promise.all([p.waitForEvent('download'), d.getByRole('button', { name: 'Download calendar file' }).click()]); assert.equal((await readFile(await f.path(), 'utf8')).match(/^UID:.*-exam(-1)?@/gm).length, 4); await p.keyboard.press('Escape');
    await t.nav(p, 's/' + await encodeShare({ kind: 'schedule', term: next, crns: [a.crn, b.crn] })); await p.locator('.shared').waitFor(); const shown = await p.locator('.shared').innerText(); assert.match(shown, /March 3\.|March 3 exam\./); assert.match(shown, /4 exams/); assert.deepEqual(s.problems, []); await s.close();
  },
  async 'two versions of a plan stand side by side, and the other one is used with one press'(t) {
    const state = { v: 1, profile: { start: '202603', grad: '202901' }, plan: { 202703: [{ g: 'evidence' }, { g: 'antitrust' }], 202801: [{ g: 'federal-courts' }] }, plans: { active: 0, list: [{ name: 'My plan', id: 'a' }, { name: 'Other way', id: 'b', plan: { 202703: [{ g: 'evidence' }], 202801: [{ g: 'federal-courts' }] } }] } };
    for (const width of [1280, 390]) { const s = await t.open({ width, height: 844, state }), p = s.page; await s.goto('plan'); await p.getByRole('button', { name: 'Compare', exact: true }).click(); const d = p.getByRole('dialog', { name: 'Compare plans' }); await d.waitFor();
      assert.deepEqual(await d.locator('tbody tr').evaluateAll((l) => l.map((e) => e.dataset.row)), ['needs', '202703']); assert.deepEqual(await d.locator('[data-row="202703"] li:not(.is-same)').allInnerTexts(), ['Antitrust']); assert.match(await d.innerText(), /The same in both: graduation, Spring 2027(,| and) Spring 2028/); assert.ok(await d.evaluate((e) => e.scrollWidth <= e.clientWidth + 1));
      const said = (await d.locator('[data-row=needs] .cmp-lead').allInnerTexts())[1]; await d.getByRole('button', { name: 'Use this one' }).click(); assert.match((await p.locator('.reqs-units').innerText()).replace(/\s+/g, ' '), new RegExp(said.replace(' units', '')), 'the number of My plan'); assert.equal((await stateOf(p)).plans.active, 1); assert.deepEqual(s.problems, []); await s.close(); }
  },
  async 'My plan, a shared plan and a schedule print from a button, and paper has a heading for every year'(t) {
    const printed = (s) => s.page.evaluate(() => { window.prints = 0; window.print = () => { window.prints += document.querySelector('dialog[open]') ? 100 : 1; }; }), count = (s) => s.page.waitForFunction(() => window.prints).then((x) => x.jsonValue());
    const a = await t.open({ state: seeded() }); await a.goto('plan'); await printed(a); await a.page.getByRole('button', { name: 'More', exact: true }).click(); await a.page.getByRole('button', { name: 'Print', exact: true }).click(); assert.equal(await count(a), 1);
    await a.page.getByRole('button', { name: 'Share plan' }).click(); const url = await shareLink(a); await printed(a); await a.page.getByRole('button', { name: 'Print or save as PDF' }).click(); assert.equal(await count(a), 1, 'the page prints, not the window over it');
    await a.goto(); await a.page.locator('.next-more > button').click(); await a.page.getByRole('button', { name: 'Share', exact: true }).click(); await printed(a); await a.page.getByRole('button', { name: 'Print or save as PDF' }).click(); assert.equal(await count(a), 1);
    const b = await t.open(); await b.page.goto(url); await t.ready(b.page); await printed(b); await b.page.getByRole('button', { name: 'Print', exact: true }).click(); assert.equal(await count(b), 1);
    for (const s of [a, b]) { if (s === a) await s.goto('plan'); await s.page.setViewportSize({ width: 740, height: 1000 }); await s.page.emulateMedia({ media: 'print' }); const { years, wide, row } = await s.page.evaluate(() => { const y = [...document.querySelectorAll('.plan-year,.shared-year')]; return { years: y.map((e) => e.querySelector('h2').textContent), wide: document.documentElement.scrollWidth - innerWidth, row: y.every((e) => { const [p, q] = [...e.children].filter((x) => !x.matches('h2,header')); return !q || Math.abs(p.getBoundingClientRect().top - q.getBoundingClientRect().top) < 2; }) }; });
      assert.deepEqual(years, ['1L', '2L', '3L']); assert.ok(wide <= 0, 'nothing is cut off'); assert.ok(row, 'fall beside spring'); }
  },
  async 'evaluations open Yale’s page of one class, and ratings loaded before still show until they are deleted'(t) {
    const past = data.offerings.find((x) => x.t < '202603' && x.ev && x.en === 'open' && x.prof.length === 1 && data.offerings.some((y) => y.t === next && y.g === x.g && y.prof[0] === x.prof[0] && !y.hid)), now = data.offerings.find((y) => y.t === next && y.g === past.g && y.prof[0] === past.prof[0] && !y.hid);
    const s = await t.open({ state: { v: 1, sched: { [next]: { active: 0, list: [{ name: 'A', picks: [now.crn] }] } } } }), p = s.page; let asked = 0; await s.context.route(/oce\.law\.yale\.edu/, (r) => { asked++; return r.abort(); });
    const page = (o) => `https://oce.law.yale.edu/CourseEvaluations_review.aspx?crn=${o.crn}&termCode=${o.t}`, hrefs = (sel) => p.locator(sel).evaluateAll((l) => l.map((a) => a.href)), isPast = (h) => data.offerings.some((o) => o.t < next && page(o) === h);
    await s.goto('next'); await p.getByRole('searchbox').first().fill(now.title); await p.locator('.offer-title', { hasText: now.title }).first().click(); await p.locator('.evals-line a').first().waitFor(); const mine = await hrefs('.evals-line a'); assert.ok(mine.length <= 2 && mine.every(isPast)); await s.goto('evals'); await t.ready(p); assert.match(await mainText(p), /schedule/i, 'an old link to the page that is gone');
    for (const r of ['course/' + past.g, 'prof/' + data.profs.find((x) => x.name === past.prof[0]).id]) { await t.nav(p, r); await p.locator(`[data-view=${r.split('/')[0]}] .evals-line a[target=_blank]`).first().waitFor(); const l = await hrefs('.evals-line a[target=_blank]'); assert.ok(l.length > 0 && l.length <= 3 && l.every(isPast), r); }
    await p.evaluate((rows) => new Promise((ok) => { const o = indexedDB.open('yls-evals', 1); o.onupgradeneeded = () => o.result.createObjectStore('kv'); o.onsuccess = () => { const tx = o.result.transaction('kv', 'readwrite'); tx.objectStore('kv').put({ v: 1, saved: true, rows }, 'data'); tx.oncomplete = () => { o.result.close(); ok(); }; }; }), [{ crn: past.crn, term: past.t, rating: 4.6, rec: 92, value: 4.1, work: null, n: 0, title: 'Invented', instr: 'Invented' }]);
    await s.goto('data'); await p.reload(); await t.ready(p); await p.getByText('You loaded ratings of 1 class.').waitFor();
    assert.equal(asked, 0, 'nothing is loaded from Yale'); assert.doesNotMatch(JSON.stringify(await stateOf(p)), /\b4\.6\b/);
    await t.nav(p, 'prof/' + data.profs.find((x) => x.name === past.prof[0]).id); await p.getByRole('columnheader', { name: 'Rating' }).waitFor();
    await t.nav(p, 'data'); await p.getByRole('button', { name: 'Delete them' }).click(); await p.locator('.toast', { hasText: 'Ratings deleted.' }).waitFor(); assert.equal(await p.locator('.evals-have').isVisible(), false); await p.reload(); await t.ready(p); assert.equal(await p.locator('.evals-have').isVisible(), false, 'gone for good');
    assert.deepEqual(s.problems, []);
  },
  async 'a copy says when it is out of date, on its page and in My plan'(t) {
    const s = await t.open({ state: seeded() }), p = s.page, kept = p.locator('.plan-kept'); await s.goto('plan'); assert.match(await kept.innerText(), /^Saved only in this browser\. Keep a copy$/);
    await t.nav(p, 'data'); await p.getByRole('button', { name: 'Make my link' }).click(); await p.locator('.data-move input').waitFor(); assert.doesNotMatch(await p.locator('.data-move input').inputValue(), /copied/); await t.nav(p, 'plan'); assert.match(await kept.innerText(), /Keep a copy$/, 'a link that is only shown is no copy');
    await t.nav(p, 'data'); await p.getByRole('button', { name: 'Make my link' }).click(); await p.locator('.data-move input').focus(); await p.keyboard.press('Control+a'); await p.keyboard.press('Control+c'); await t.nav(p, 'plan'); assert.match(await kept.innerText(), /is up to date/);
    await p.evaluate(async () => { const m = await import(new URL('js/lib/store.js', location.origin + location.pathname)); m.setNote('evidence', 'Changed'); }); await p.getByText('lacks your latest changes').waitFor();
    await p.getByRole('link', { name: 'Make a new copy' }).click(); await p.getByText('You have changed things here since').waitFor(); await p.getByRole('button', { name: 'Download backup' }).click(); await p.getByText('Nothing has changed since.').waitFor();
    const n = await t.open({ width: 390, height: 844 }); await n.goto('data'); assert.match(await mainText(n.page), /Nothing is saved on this device yet/); assert.equal(await n.page.getByRole('button', { name: 'Make my link' }).count(), 0);
  },
  async 'backup file restores everything in another browser'(t) {
    const a = await t.open({ state: seeded() });
    await a.goto('data');
    const [dl] = await Promise.all([a.page.waitForEvent('download'), a.page.getByRole('button', { name: 'Download backup' }).click()]);
    const buffer = await readFile(await dl.path());
    assert.ok(!/eval/i.test(buffer.toString().replace(/"evals?[A-Za-z]*":(\{\}|null|false)/g, '')), 'backup holds no evaluations');
    const b = await t.open();
    await b.goto('data');
    const pick = (file) => b.page.getByLabel('Backup file').setInputFiles({ name: 'b.json', mimeType: 'application/json', buffer: file });
    await pick(Buffer.from('this is not a backup'));
    await b.page.waitForTimeout(300);
    assert.equal(await stateOf(b.page), null, 'a bad file changes nothing');
    await pick(buffer);
    await b.page.waitForTimeout(300);
    const confirm = b.page.locator('.data-confirm button').first();
    if (await confirm.count()) await confirm.click();
    await b.page.waitForTimeout(300);
    const got = await stateOf(b.page), want = seeded();
    for (const [term, x] of Object.entries(want.sched)) { const { g, c, ...rest } = got?.sched?.[term] ?? {}; assert.deepEqual(rest, x, `sched.${term} restored`); }
    for (const k of ['profile', 'interest', 'notes', 'plan']) for (const [kk, v] of Object.entries(want[k])) { if (k === 'plan' && kk === next) { for (const e of v) assert.ok(got.plan[next].some((x) => x.g === e.g), `${e.g} restored`); continue; } /* joined with the schedule once it is open */ assert.deepEqual(got?.[k]?.[kk], v, `${k}.${kk} restored`); }
  },
  async 'a device link and a backup whose semester is over still load, as what is to be confirmed'(t) {
    const state = { v: 1, sched: { [next]: { active: 0, list: [{ name: 'A', picks: [plainClass.crn] }], g: { [plainClass.crn]: plainClass.g } } } }, link = 'data/' + await encodeShare({ kind: 'backup', state });
    for (const n of [1, 8]) {
      const s = await t.open({ width: n > 1 ? 390 : 1280, height: 844 }), p = s.page; await inLater(s, n, 8); await s.goto(link); assert.match(await mainText(p), /In your link\s+1 course not confirmed\./); await p.getByRole('button', { name: 'Load it on this device' }).click(); await p.getByRole('link', { name: 'Open my plan' }).waitFor();
      const now = await stateOf(p); assert.deepEqual(now.sched[next].list[0].picks, [plainClass.crn]); assert.equal(now.plan[next][0].crn, plainClass.crn); assert.equal(now.sched[next].done, 1); assert.deepEqual(s.problems, []); await s.close();
    }
    const s = await t.open(), p = s.page; await s.goto('data'); const put = (text) => p.setInputFiles('input[aria-label="Backup file"]', { name: 'b.json', mimeType: 'application/json', buffer: Buffer.from(text) });
    await put(makeBackup({ v: 1, profile: { start: '202603', grad: '202901' } })); await p.getByText('your class year.').waitFor(); await put(makeBackup({ v: 1 })); await p.getByText('so there is nothing to load').waitFor();
  },
  async 'a link or file from a newer version of the site says so, changes nothing, and a reload tries it again'(t) {
    const s = await t.open({ state: seeded() }), p = s.page, raw = (v) => '0' + Buffer.from(JSON.stringify(v)).toString('base64url'), saved = () => p.evaluate(() => localStorage.getItem('yls-planner.v1')); await s.goto(); const was = await saved();
    await t.nav(p, 'data/' + raw(['b', { v: 2, plan: {} }, 2])); await p.getByText('was made with a newer version of this site').waitFor(); assert.match(await p.evaluate(() => location.hash), /^#\/data\/0/, 'the link stays for the reload'); assert.equal(await p.getByRole('button', { name: /^Load it/ }).count(), 0);
    await t.nav(p, 'data'); await p.setInputFiles('input[aria-label="Backup file"]', { name: 'b.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify({ app: 'yls-course-planner', format: 9, state: { v: 1 } })) }); await p.getByText('This backup was made with a newer version of this site').waitFor();
    await t.nav(p, 's/' + raw(['x', 1])); await p.getByRole('heading', { name: 'This link is from a newer version of this site' }).waitFor(); await p.getByRole('button', { name: 'Reload' }).waitFor(); assert.equal(await saved(), was); assert.deepEqual(s.problems, []);
  },
  async 'years later a schedule link still names its classes, and never shows another one under the same number'(t) {
    const l = nextOfferings.filter((o) => o.m.length && !o.pair && !o.yl).slice(0, 3), o = { kind: 'schedule', term: next, crns: l.map((x) => x.crn), by: 'Maya', on: '2027-01-02' }, ids = Object.fromEntries(l.map((x) => [x.crn, x.g]));
    for (const width of [1280, 390]) { const s = await t.open({ width, height: 844 }), p = s.page; await inLater(s, 20, 6); await s.goto('s/' + await encodeShare({ ...o, ids })); const text = await mainText(p); assert.match(text, /Maya’s Spring 2027 schedule\s+As shared on January 2, 2027\.\s+Spring 2027 is over\./); assert.equal(await p.locator('.shared li').count(), 3); assert.doesNotMatch(text, /Course no longer/);
      await t.nav(p, 's/' + await encodeShare(o)); assert.match(await mainText(p), /The link has 3 classes, without their names\./); await t.nav(p, 's/' + await encodeShare({ kind: 'plan', start: '202603', grad: '202901', plan: { [next]: [{ g: l[0].g, crn: l[0].crn }], 202703: [{ g: 'a-course-that-left' }] }, room: [{ g: 'the-law-of-the-moon', season: 'fall' }] }));
      await p.getByText('A Course That Left').first().waitFor(); await p.getByText('no longer in the catalog: The Law of the Moon.').waitFor(); assert.ok(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth)); assert.deepEqual(s.problems, []); await s.close(); }
    const s = await t.open(); await s.goto('s/' + await encodeShare({ ...o, ids: { ...ids, [l[0].crn]: 'the-law-of-the-moon' } })); await s.page.getByText('The Law of the Moon is no longer in the catalog.').waitFor(); assert.equal(await s.page.locator('.classes > li').count(), 2);
    await t.nav(s.page, 's/' + await encodeShare({ ...o, term: '202703' })); await s.page.getByText('does not have the classes of Fall 2027 yet').waitFor();
  },
  async 'a link opens in a browser that cannot unpack by itself, and a wrong clock never calls a copy older'(t) {
    const a = await t.open({ state: seeded() }), at = Date.now(), link = 'data/' + await encodeShare({ kind: 'backup', state: seeded(), at }); assert.match(link, /^data\/1/); await a.close();
    const s = await t.open(), p = s.page; await s.context.addInitScript(() => { delete window.DecompressionStream; delete window.CompressionStream; }); await s.goto(link); await p.getByRole('button', { name: 'Load it on this device' }).click(); await p.getByRole('link', { name: 'Open my plan' }).waitFor(); assert.deepEqual((await stateOf(p)).notes, seeded().notes); assert.deepEqual(s.problems, []);
    const own = seeded(); own.notes = { evidence: 'mine' }; for (const wrong of [at + 400 * 864e5, at - 3000 * 864e5]) { const c = await t.open({ state: own }); await c.goto(); await c.page.evaluate((x) => localStorage.setItem('yls-planner.v1.at', x), wrong); if (wrong < at) await c.page.clock.setFixedTime(wrong); await c.goto(link); const text = await mainText(c.page); assert.match(text, /On this device now/); assert.doesNotMatch(text, /is (older|newer) than/); await c.close(); }
  },
  async 'what was here first is kept when a later copy of the same link takes the place of an earlier one'(t) {
    const one = seeded(), two = seeded(), at = Date.now() - 36e5; two.notes['federal-courts'] = 'later'; const own = { v: 1, notes: { evidence: 'only here' } }, s = await t.open({ state: own }), p = s.page, load = async (state, x) => { await t.nav(p, 'data/' + await encodeShare({ kind: 'backup', state, at: x })); await p.getByRole('button', { name: 'Load it, and keep a copy of mine' }).click(); await p.getByRole('link', { name: 'Open my plan' }).waitFor(); };
    await s.goto(); await load(one, at); await load(two, at + 1000); await p.reload(); await t.ready(p); await p.getByRole('button', { name: 'Bring it back' }).click(); await p.waitForTimeout(200); assert.deepEqual((await stateOf(p)).notes, own.notes); assert.deepEqual(s.problems, []);
  },
  async 'a small change to a loaded copy is kept too when a later copy takes its place'(t) {
    const one = seeded(), two = seeded(), at = Date.now() - 36e5; two.notes['federal-courts'] = 'later'; const s = await t.open({ state: { v: 1, notes: { evidence: 'only here' } } }), p = s.page, load = async (state, x) => { await t.nav(p, 'data/' + await encodeShare({ kind: 'backup', state, at: x })); await p.getByRole('button', { name: 'Load it, and keep a copy of mine' }).click(); await p.getByRole('link', { name: 'Open my plan' }).waitFor(); };
    await s.goto(); await load(one, at); await p.evaluate(() => { const k = 'yls-planner.v1', x = JSON.parse(localStorage.getItem(k)); x.prefs = { ...x.prefs, mine: 'small' }; localStorage.setItem(k, JSON.stringify(x)); }); await p.reload(); await t.ready(p);
    await load(two, at + 1000); await p.reload(); await t.ready(p); await p.getByRole('button', { name: 'Bring it back' }).first().click(); await p.waitForTimeout(200); const now = await stateOf(p); assert.equal(now.prefs.mine, 'small'); assert.deepEqual(now.notes, one.notes); assert.deepEqual(s.problems, []);
  },
  async 'after two different backups, both of what was here are offered, and the student’s own work is never the one that goes'(t) {
    const own = { v: 1, notes: { evidence: 'only here' } }, one = { ...seeded(), notes: { torts: 'one' } }, two = { ...seeded(), notes: { property: 'two' } }, three = { ...seeded(), notes: { contracts: 'three' } }, s = await t.open({ state: own }), p = s.page, back = p.getByRole('button', { name: 'Bring it back' }), notes = async () => (await stateOf(p)).notes;
    const load = async (state) => { await p.setInputFiles('input[aria-label="Backup file"]', { name: 'b.json', mimeType: 'application/json', buffer: Buffer.from(makeBackup(state)) }); await p.getByRole('button', { name: 'Load it, and keep a copy of mine' }).click(); await p.waitForTimeout(250); };
    await s.goto('data'); await load(one); assert.equal(await back.count(), 1); await load(two); assert.equal(await back.count(), 2); if (process.env.SHOT) await p.screenshot({ path: process.env.SHOT + 'kept.png', fullPage: true }); await load(three); assert.equal(await back.count(), 2);
    await back.nth(1).click(); await p.waitForTimeout(250); assert.deepEqual(await notes(), own.notes); assert.equal(await back.count(), 2); await back.first().click(); await p.waitForTimeout(250); assert.deepEqual(await notes(), three.notes); await p.reload(); await t.ready(p); await back.first().click(); await p.waitForTimeout(250); assert.deepEqual(await notes(), own.notes); assert.deepEqual(s.problems, []);
  },
  async 'the question about a link stays when a newer course list arrives'(t) {
    const s = await t.open(), p = s.page; await p.route('**/next.json?now', async (r) => { const x = await r.fetch(); await r.fulfill({ response: x, json: { ...(await x.json()), builtAt: '2030-01-01T00:00:00Z' } }); });
    await s.goto('data/' + await encodeShare({ kind: 'backup', state: seeded() })); const ask = p.getByRole('button', { name: 'Load it on this device' }); await ask.waitFor(); await p.waitForTimeout(1500);
    const asked = p.waitForResponse(/next\.json\?now/); await p.evaluate(() => { const now = Date.now.bind(Date); Date.now = () => now() + 1e6; document.dispatchEvent(new Event('visibilitychange')); }); await asked; await p.waitForTimeout(1500); await ask.click(); await p.getByRole('link', { name: 'Open my schedule' }).waitFor(); assert.deepEqual((await stateOf(p)).notes, seeded().notes);
  },
  async 'a page that may not save still shows the plan of a later version'(t) {
    const later = seeded(); later.v = 2; delete later.prefs?.degree; const s = await t.open({ state: later }); await s.goto('plan'); assert.match(await mainText(s.page), /requirements/i); assert.equal((await stateOf(s.page)).v, 2); assert.deepEqual(s.problems, []);
  },
  async 'a device that still asks what was taken is not up to date with one that knows'(t) {
    const at = '202603', state = (e) => ({ v: 1, profile: { start: '202503', grad: '202801' }, sched: { [at]: { active: 0, list: [], done: 1 } }, plan: { [at]: [{ g: 'evidence', ...e }] } });
    const s = await t.open({ state: state({ ask: 1 }) }); await s.goto('data/' + await encodeShare({ kind: 'backup', state: state({}), at: Date.now() })); await s.page.getByText(/your answer that you took Evidence/).waitFor(); assert.doesNotMatch(await mainText(s.page), /up to date|already has everything/);
    await s.page.getByRole('button', { name: 'Load it, and keep a copy of mine' }).click(); await s.page.getByRole('link', { name: 'Open my plan' }).waitFor(); assert.equal((await stateOf(s.page)).plan[at][0].ask, undefined); assert.deepEqual(s.problems, []);
  },
  async 'second visit works with the server gone'(t) {
    const own = await t.startServer(0, { SEND_DATE: '1' });
    try {
      const s = await t.open({ base: own.base, state: seeded() });
      await s.page.goto(own.base + '?sw'); await t.ready(s.page);
      const sw = await s.page.evaluate(() => Promise.race([navigator.serviceWorker.ready.then(() => true), new Promise((r) => setTimeout(() => r(false), 4000))]));
      assert.ok(sw, 'no service worker is registered, so the site cannot open offline');
      await s.page.reload(); await t.ready(s.page);
      await s.page.goto(own.base + '?sw#/courses'); await s.page.locator('main').getByRole('searchbox').first().waitFor();
      await s.page.waitForTimeout(800);
      await own.stop();
      s.problems.length = 0;
      for (const route of ['', 'next', 'plan', 'courses']) {
        await s.page.goto(own.base + '?sw#/' + route); await s.page.reload(); await t.ready(s.page);
        assert.ok(!/did not load|went wrong/i.test(await mainText(s.page)), `#/${route} offline: ` + (await mainText(s.page)).slice(0, 120));
      }
    } finally { await own.stop(); }
  },
};
