// The What changed tab, on made-up entries for real classes.
import { assert, next, nextOfferings, stateOf, data } from '../helpers.mjs';
const [a, b, c] = nextOfferings.filter((o) => o.m.length && data.group.has(o.g)), at = (d) => new Date(Date.now() - d * 864e5).toISOString();
const mk = (o, d, x) => ({ at: at(d), t: next, crn: o.crn, g: o.g, title: o.title, ...x });
const entries = [mk(b, 1, { kind: 'added', now: 'Ann Able; Tue 4:10–6:00 PM' }), mk(a, 2, { kind: 'changed', field: 'meets', was: 'Mon, Wed 2:10 PM', now: 'Tue, Thu 10:10 AM' }), { ...mk(c, 9, { kind: 'removed', field: 'canceled' }), crn: '99999' }];
const state = (seen) => ({ v: 1, sched: { [next]: { active: 0, list: [{ name: 'A', picks: [a.crn] }] } }, prefs: seen ? { changes: { seen } } : {} });
async function start(t, list, o) { const s = await t.open(o); await s.page.route('**/data/changes.json', (r) => (list ? r.fulfill({ json: { logAt: at(0.1), entries: list } }) : r.abort())); await s.goto('changes'); return s; }

export default {
  async 'my classes first, filter, search, open, and New marks'(t) {
    const many = [...entries, ...Array.from({ length: 25 }, () => mk(b, 10, { kind: 'changed', field: 'desc' }))], s = await start(t, many, { state: state(at(5)) }), rows = s.page.locator('.changes-list li');
    assert.equal(await rows.count(), 3); assert.match(await rows.first().innerText(), new RegExp('moved to Tue, Thu 10:10 AM\\. It was Mon, Wed 2:10 PM\\.'));
    assert.match(await s.page.locator('.changes-list section').first().innerText(), /^Your classes and plan[^]*On your schedule/); assert.deepEqual(await s.page.locator('.changes-list h3').allInnerTexts(), ['Canceled', 'New classes', 'New descriptions']); assert.equal(await s.page.getByText(/^No class was/).count(), 0); assert.equal(await s.page.locator('.changes-new').count(), 2);
    assert.match(await s.page.locator('.changes-asof').innerText(), /^Checked 2 hours ago\. 2 changes since your last visit\.$/);
    await s.page.getByLabel('Search the changes').fill('canceled'); assert.equal(await rows.count(), 1); assert.match(await rows.innerText(), /was canceled/);
    await s.page.getByLabel('Search the changes').fill('zzzz'); assert.match(await s.page.locator('.changes-list').last().innerText(), /No changes match/);
    await s.page.getByRole('button', { name: 'Show all changes' }).click(); assert.equal(await rows.count(), 3);
    await rows.first().getByRole('link').click(); await s.page.locator('dialog[open]').waitFor(); assert.match(await s.page.locator('dialog[open] h2').first().innerText(), new RegExp(a.title.slice(0, 12).replace(/[.*+?^${}()|[\]\\]/g, '\\$&')));
    assert.ok((await stateOf(s.page)).prefs.changes.seen > at(1));
  },
  async 'a planned course counts as mine, and a quiet list says what did not happen'(t) {
    const late = data.nextTerm.season === 'fall' ? String(+next + 98) : String(+next + 2), quiet = [mk(b, 1, { kind: 'changed', field: 'units', was: '3', now: '4' }), mk(c, 3, { kind: 'changed', field: 'prof', add: ['Ann Able'] })];
    const s = await start(t, quiet, { width: 390, state: { ...state(at(0.5)), profile: { start: '202603', grad: '202901' }, plan: { [late]: [{ g: b.g }] } } }), text = await s.page.locator('main').innerText();
    assert.doesNotMatch(text, /last visit/, 'this page was never open before'); assert.match(text, /No change to your 1 class since/); assert.match(await s.page.locator('.changes-mine li').innerText(), /is now 4 units[^]*This is the (Spring|Fall) \d{4} class\. You plan to take it in (Spring|Fall) \d{4}/, 'not a change to the later term'); assert.match(text, /All other classes\s+No class was canceled, added or moved to another time since/); assert.equal(await s.page.locator('.changes-list li').count(), 2);
    await s.page.getByRole('link', { name: 'Bidding and add/drop' }).first().waitFor({ state: 'attached' });
    const back = await start(t, quiet, { state: { ...state(at(0.5)), prefs: { changes: { seen: at(0.5), on: 1 } } } }); assert.match(await back.page.locator('main').innerText(), /Nothing new since your last visit/, 'who comes back reads it');
  },
  async 'nothing changed, and a first visit marks nothing as new'(t) {
    const s = await start(t, [], { state: state() }); assert.match(await s.page.locator('main').innerText(), /Nothing has changed in .* so far/);
    const f = await start(t, entries, { width: 360 }); assert.equal(await f.page.getByLabel('Search the changes').count(), 0, 'a short list needs no search'); assert.equal(await f.page.locator('.changes-new').count(), 0); assert.equal(await f.page.evaluate(() => document.documentElement.scrollWidth - innerWidth), 0);
  },
  async 'a list that does not load says so'(t) { const s = await start(t, null, {}); assert.match(await s.page.locator('main').innerText(), /did not load/); s.problems.length = 0; },
};
