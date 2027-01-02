// The Catalog changes tab, on made-up entries for real classes.
import { assert, next, nextOfferings, stateOf, data } from '../helpers.mjs';
const [a, b, c] = nextOfferings.filter((o) => o.m.length && data.group.has(o.g)), at = (d) => new Date(Date.now() - d * 864e5).toISOString();
const mk = (o, d, x) => ({ at: at(d), t: next, crn: o.crn, g: o.g, title: o.title, ...x });
const entries = [mk(b, 1, { kind: 'added', now: 'Ann Able; Tue 4:10–6:00 PM' }), mk(a, 2, { kind: 'changed', field: 'meets', was: 'Mon, Wed 2:10 PM', now: 'Tue, Thu 10:10 AM' }), { ...mk(c, 9, { kind: 'removed', field: 'canceled' }), crn: '99999' }];
const state = (seen) => ({ v: 1, sched: { [next]: { active: 0, list: [{ name: 'A', picks: [a.crn] }] } }, prefs: seen ? { changes: { seen } } : {} });
async function start(t, list, o) { const s = await t.open(o); await s.page.route('**/data/changes.json', (r) => (list ? r.fulfill({ json: { logAt: at(0.1), entries: list } }) : r.abort())); await s.goto('changes'); return s; }

export default {
  async 'my classes first, filter, search, open, and New marks'(t) {
    const many = [...entries, ...Array.from({ length: 25 }, () => mk(b, 10, { kind: 'changed', field: 'desc' }))], s = await start(t, many, { state: state(at(5)) }), rows = s.page.locator('.changes-list li:visible'), sum = s.page.locator('.changes-others > summary');
    assert.equal(await rows.count(), 1, 'only what is theirs'); assert.match(await sum.innerText(), /^Other classes\s*1 canceled, 1 added, 25 new descriptions$/); await sum.click(); assert.equal(await rows.count(), 3); assert.match(await rows.first().innerText(), new RegExp('moved to Tue, Thu 10:10 AM\\. It was Mon, Wed 2:10 PM\\.'));
    assert.match(await s.page.locator('.changes-list section').first().innerText(), /^1 change on your schedule (?:since|from) /); assert.doesNotMatch(await s.page.locator('.changes-mine li').innerText(), /On your schedule/, 'the heading says it'); assert.deepEqual(await s.page.locator('.changes-list h3').allInnerTexts(), ['Canceled', 'Added', 'New descriptions']); assert.equal(await s.page.getByText(/^No class was/).count(), 0); assert.equal(await s.page.getByText('Unchanged on').count(), 0, 'the one class did change'); assert.equal(await s.page.locator('.changes-new').count(), 2);
    assert.match(await s.page.locator('.changes-asof').innerText(), /^Checked 2 hours ago\. 2 changes since you last opened this page\.$/);
    await s.page.getByLabel('Search the changes').fill('canceled'); assert.equal(await rows.count(), 2); assert.match(await rows.last().innerText(), /was canceled/);
    await s.page.getByLabel('Search the changes').fill('zzzz'); assert.match(await s.page.locator('.changes-list').last().innerText(), /No changes match/);
    await s.page.getByRole('button', { name: 'Show all changes' }).click(); assert.equal(await rows.count(), 3);
    await rows.first().getByRole('link').click(); await s.page.locator('dialog[open]').waitFor(); assert.match(await s.page.locator('dialog[open] h2').first().innerText(), new RegExp(a.title.slice(0, 12).replace(/[.*+?^${}()|[\]\\]/g, '\\$&')));
    assert.ok((await stateOf(s.page)).prefs.changes.seen > at(1));
  },
  async 'a planned course counts as mine, and a quiet list says what did not happen'(t) {
    const late = data.nextTerm.season === 'fall' ? String(+next + 98) : String(+next + 2), quiet = [mk(b, 1, { kind: 'changed', field: 'units', was: '3', now: '4' }), mk(c, 3, { kind: 'changed', field: 'prof', add: ['Ann Able'] })];
    const s = await start(t, quiet, { width: 390, state: { ...state(at(0.5)), profile: { start: '202603', grad: '202901' }, plan: { [late]: [{ g: b.g }] } } }), fold = s.page.locator('.changes-others > summary'); await fold.focus(); await s.page.keyboard.press('Enter'); const text = await s.page.locator('main').innerText();
    assert.doesNotMatch(text, /last visit/, 'this page was never open before'); assert.match(text, /1 change in your plan (?:since|from) [A-Z][a-z]+ \d+/); assert.match(text, /Unchanged on your schedule\s+/); assert.match(await s.page.locator('.changes-mine li').innerText(), /is now 4 units[^]*In your plan for (Spring|Fall) \d{4}/); assert.match(text, /Other classes\s*1 change of professor\s+No class was canceled, added or moved to another time (?:since|from)/); assert.equal(await s.page.locator('.changes-list li').count(), 2);
    assert.match(text, /^Changes to (Spring|Fall) \d{4} classes\s+When YLS adds, cancels or changes a .* class, it is listed here\. Your own classes come first\./); assert.equal(await s.page.locator('a[href^="#/bid"]').count(), 0);
    const back = await start(t, quiet, { state: { ...state(at(0.5)), prefs: { changes: { seen: at(0.5), on: 1 } } } }); assert.match(await back.page.locator('main').innerText(), /Nothing new since you last opened this page/, 'who comes back reads it');
  },
  async 'every schedule is looked after by name, a course that is not offered is flagged once it is, and the tab counts the same news'(t) {
    const rare = data.groups.find((g) => !g.off.some((o) => o.t >= next) && g.off.length && !/fieldwork|seminar/i.test(g.title)), st = { v: 1, interest: { [rare.id]: 'want' }, sched: { [next]: { active: 0, list: [{ name: 'A', picks: [a.crn] }, { name: 'Without Evidence', picks: [a.crn, b.crn] }] } }, prefs: { changes: { seen: at(5) } } };
    const s = await start(t, [mk(b, 1, { kind: 'changed', field: 'units', was: '3', now: '4' })], { width: 390, state: st }), top = await s.page.locator('.changes-list').first().innerText();
    assert.match(top, /1 change on your schedules (?:since|from)[^]*It was 3\.[^]*\. Without Evidence\s+Unchanged on your 2 schedules\s/); assert.ok(top.includes(a.title) && /In your plan, (not listed yet|not in the list so far|did not run in)/.test(top) && top.includes(rare.title)); assert.match(top, /also when a course of your plan is added/);
    const added = { at: at(1), t: next, crn: '99998', g: rare.id, title: rare.title, kind: 'added', now: 'Ann Able; Tue 4:10–6:00 PM' }, h = await t.open({ state: st }); await h.page.route('**/data/changes.json', (r) => r.fulfill({ json: { logAt: at(0.1), entries: [added] } })); await h.goto('');
    await h.page.locator('.changes-line').waitFor(); assert.match(await h.page.locator('.changes-line').innerText(), /was added to the list\. Ann Able, Tue 4:10–6:00 PM\. It is in your plan\./); assert.match(await h.page.locator('[data-nav=changes] .badge').innerText(), /^1/);
    const two = await t.open({ state: st }); await two.page.route('**/data/changes.json', (r) => r.fulfill({ json: { logAt: at(0.1), entries: [added, entries[1]] } })); await two.goto(''); await two.page.locator('.changes-line').waitFor(); const said = await two.page.locator('.changes-line p').innerText(); assert.ok(said.startsWith('News on ') && said.includes(a.title) && said.includes(rare.title), said);
  },
  async 'the only class of a schedule is canceled: the number on the tab is one, and the page names it first'(t) {
    const gone = { ...mk(c, 1, { kind: 'removed', field: 'canceled' }), crn: '99999' }, st = { v: 1, sched: { [next]: { active: 0, list: [{ name: 'A', picks: ['99999'] }] } }, prefs: { changes: { seen: at(5) } } };
    const s = await t.open({ state: st }); await s.page.route('**/data/changes.json', (r) => r.fulfill({ json: { logAt: at(0.1), entries: [entries[0], gone] } })); await s.goto(''); await s.page.locator('[data-nav=changes] .badge').waitFor(); assert.match(await s.page.locator('[data-nav=changes] .badge').innerText(), /^1/);
    await t.nav(s.page, 'changes'); const top = s.page.locator('.changes-list').first(); await top.waitFor(); assert.match(await top.innerText(), /^1 change on your schedule (?:since|from)/); const li = await top.locator('li').first().innerText(); assert.ok(li.includes(c.title) && /was canceled/.test(li), li);
  },
  async 'a waitlisted class that is canceled is said on Schedule, on the tab and on top of the page'(t) {
    const gone = { ...mk(c, 1, { kind: 'removed', field: 'canceled' }), crn: '99999' }, st = { v: 1, sched: { [next]: { active: 0, list: [{ name: 'A', picks: [a.crn], out: ['99999'] }] } }, bids: { [next]: { status: { 99999: 'wait' } } }, prefs: { changes: { seen: at(5) } } };
    const s = await t.open({ state: st }); await s.page.route('**/data/changes.json', (r) => r.fulfill({ json: { logAt: at(0.1), entries: [gone] } })); await s.goto(''); const line = s.page.locator('.changes-line'); await line.waitFor(); assert.match(await line.innerText(), /was canceled\.[^]*You were on its waitlist\./); assert.match(await s.page.locator('[data-nav=changes] .badge').innerText(), /^1/);
    await t.nav(s.page, 'changes'); const top = s.page.locator('.changes-list').first(); await top.waitFor(); assert.match(await top.innerText(), /^1 change on your waitlist (?:since|from)[^]*On your waitlist/);
  },
  async 'nothing changed, and a first visit marks nothing as new'(t) {
    const s = await start(t, [], { state: state() }); assert.match(await s.page.locator('main').innerText(), /Nothing ha[sd] changed in /);
    const f = await start(t, entries, { width: 360 }); assert.equal(await f.page.getByLabel('Search the changes').count(), 0, 'a short list needs no search'); assert.equal(await f.page.locator('.changes-new').count(), 0); assert.equal(await f.page.evaluate(() => document.documentElement.scrollWidth - innerWidth), 0);
  },
  async 'a description says which sentences came and went, mine and others, and is only named where the old one is not known'(t) {
    const d = (o, x) => mk(o, 1, { kind: 'changed', field: 'desc', ...x }), s = await start(t, [d(a, { now: 'There is a paper.', was: 'There is an exam.' }), d(b, { now: 'No laptops.' }), d(c, {})], { width: 390, state: state() });
    assert.match(await s.page.locator('.changes-mine li').innerText(), /new words in its description: “There is a paper\.” They replace “There is an exam\.”/);
    await s.page.locator('.changes-others > summary').click(); const text = await s.page.locator('.changes-others').innerText(); assert.match(text, /“No laptops\.”/); assert.ok(text.includes(`Also ${c.title}`), text); assert.doesNotMatch(text, /object/); assert.deepEqual(s.problems, []);
  },
  async 'a list that does not load says so'(t) { const s = await start(t, null, {}); assert.match(await s.page.locator('main').innerText(), /did not load/); s.problems.length = 0; },
};
