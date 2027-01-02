// Adding a course to the plan and moving it: the year is asked once, every open term is offered, a double click is a single click, and the message says what the window said.
import { yearAsk } from '../../../site/js/lib/dates.js';
import { assert, data, next, stateOf } from '../helpers.mjs';

const me = { v: 1, profile: { start: '202603', grad: '202901', joint: false } }, NEXT = data.nextTerm.label;
const closed = async (p) => { await p.waitForFunction(() => !document.querySelector('dialog[open]') && !history.state?.dlg); await p.waitForTimeout(700); }; // and long enough for a new click not to be the second half of the last one
const offered = (d) => d.locator('.hg-pick tbody .hg-opt, .hg-pick .hg-any button').evaluateAll((l) => l.map((b) => b.querySelector('span')?.firstChild.textContent ?? b.textContent));
const LATER = ['Fall 2027', 'Spring 2028', 'Fall 2028', 'Spring 2029'], ANY = ['Any fall', 'Any spring', 'Either'];
/** Two presses at one place, as a hand does it. Returns what it left behind. */
async function twice(p, loc, ms = 130) {
  await loc.scrollIntoViewIfNeeded(); const b = await loc.boundingBox(), x = b.x + Math.min(40, b.width / 2), y = b.y + Math.min(14, b.height / 2);
  await p.mouse.click(x, y); await p.waitForTimeout(ms); await p.mouse.down({ clickCount: 2 }); await p.mouse.up({ clickCount: 2 }); await p.waitForTimeout(400); return left(p);
}
const once = async (p, loc) => { await loc.scrollIntoViewIfNeeded(); const b = await loc.boundingBox(); await p.mouse.click(b.x + Math.min(40, b.width / 2), b.y + Math.min(14, b.height / 2)); await p.waitForTimeout(530); return left(p); };
const left = (p) => p.evaluate((k) => ({ text: String(getSelection()), open: [...document.querySelectorAll('dialog[open]')].map((d) => d.getAttribute('aria-label')), at: location.hash, saved: localStorage.getItem(k) }), 'yls-planner.v1');

export default {
  async 'without a class year a semester can be chosen at once, and one answer brings every term'(t) {
    for (const width of [1440, 390]) {
      const s = await t.open({ width, height: 844 }), p = s.page, d = p.locator('dialog[open]').last(); await s.goto('course/evidence');
      const open = async () => { await p.getByRole('button', { name: /^Change my plan: Evidence/ }).click(); await d.getByText(yearAsk().text).waitFor(); };
      await p.getByRole('button', { name: 'Add to plan: Evidence' }).click(); await open();
      assert.deepEqual((await offered(d)).slice(0, 4), [...ANY, NEXT], 'the semester, and the term that is listed, need no answer'); await d.getByRole('button', { name: 'Any spring' }).click(); assert.equal(await d.locator('.hg-pick [aria-pressed=true]').innerText(), 'Any spring', 'chosen, and the window stays'); await d.getByText('Saved', { exact: true }).waitFor(); await d.getByRole('button', { name: 'Done' }).click(); await closed(p);
      let x = await stateOf(p); assert.equal(x.prefs.season.evidence, 'spring'); assert.equal(x.profile.start, null);
      await open(); const any = () => d.getByRole('button', { name: 'Any spring' }).evaluate((e) => Math.round(e.getBoundingClientRect().top)), y = await any();
      await d.getByRole('button', { name: '1L', exact: true }).click(); await d.getByRole('button', { name: 'Fall 2027' }).waitFor(); assert.deepEqual(await offered(d), [...ANY, NEXT, ...LATER]);
      if (width > 1000) assert.ok(Math.abs(await any() - y) <= 2, 'nothing moves'); assert.match(await p.evaluate(() => document.activeElement.textContent), /^Fall 2027/); assert.equal(await d.getByText('What year of law school').count(), 0, 'asked once');
      x = await stateOf(p); assert.deepEqual([x.profile.start, x.profile.grad], ['202603', '202901']);
      await d.locator('.hg-pick p').getByText('Your plan: Fall 2026 to Spring 2029.').waitFor(); await d.getByRole('button', { name: 'Change', exact: true }).click(); await d.getByText(yearAsk().text).waitFor(); await p.waitForTimeout(700);
      await d.getByRole('button', { name: /^Other/ }).click(); const form = p.getByRole('dialog', { name: 'Your time at YLS' }), save = form.getByRole('button', { name: 'Save' }), top = () => save.evaluate((e) => Math.round(e.getBoundingClientRect().top)), was = await top();
      await form.locator('.dates-card').nth(1).click(); assert.ok(Math.abs(await top() - was) <= 1, 'the button stays where it is'); await save.click();
      await d.getByRole('button', { name: 'Spring 2028' }).click(); await d.getByRole('button', { name: 'Done' }).click(); await closed(p); x = await stateOf(p); assert.ok(x.plan['202801'].some((e) => e.g === 'evidence')); assert.equal(x.profile.start, '202503');
    }
  },
  async 'a double click on a card or a course does what one click does, and selects nothing'(t) {
    const state = { ...me, interest: { antitrust: 'want' }, plan: { 202603: [{ g: 'contracts-i' }], 202703: [{ g: 'evidence' }] } };
    const both = async (route, find) => { const out = []; for (const press of [once, twice]) { const s = await t.open({ width: 1440, height: 900, state }); await s.goto(route); out.push(await press(s.page, find(s.page))); await s.close(); } assert.equal(out[1].text, '', `${route}: no text is selected`); assert.deepEqual(out[1], out[0], route); return out[0]; };
    for (const f of ['202603|0', '202703|0', 'room|0']) assert.equal((await both('plan', (p) => p.locator(`[data-f="${f}"]`))).open.length, 1);
    const row = (p) => p.locator('article[data-gid="federal-courts"]'); for (const part of ['h2 a', '.c-soon']) assert.deepEqual((await both('courses', (p) => row(p).locator(part).first())).open, [data.group.get('federal-courts').title]);
    const added = await both('courses', (p) => row(p).locator('.cadd')); assert.deepEqual(added.open, [], 'Add to plan only adds'); assert.ok(JSON.parse(added.saved).interest['federal-courts']);
    await both('next', (p) => p.locator('article.crow').first().locator('.c-when'));
    // A double click on a choice chooses once, and the window stays.
    const s = await t.open({ width: 1440, height: 900, state }), p = s.page; await s.goto('plan'); await p.locator('[data-f="room|0"]').click(); await p.waitForTimeout(700); const end = await twice(p, p.getByRole('button', { name: 'Any fall' })); assert.deepEqual([end.text, end.open, JSON.parse(end.saved).prefs.season.antitrust], ['', ['Antitrust'], 'fall']);
  },
  async 'wherever a course stands, its window offers every term that is left, next semester among them when it is listed'(t) {
    const ev = data.group.get('evidence').off.find((o) => o.t === next), where = { room: { interest: { evidence: 'want' } }, 202703: { plan: { 202703: [{ g: 'evidence' }] } }, 202801: { plan: { 202801: [{ g: 'evidence' }] } }, [next]: { sched: { [next]: { active: 0, list: [{ name: 'A', picks: [ev.crn] }] } } } };
    const check = async (state, want, msg) => { const s = await t.open({ width: 1440, height: 900, state }), d = s.page.getByRole('dialog'); // from My plan, and from the page of the course
      await s.goto('plan'); await s.page.getByRole('button', { name: /^Evidence/ }).first().click(); assert.deepEqual(await offered(d), [...ANY, ...want], `${msg}, My plan`); await d.getByRole('button', { name: 'Close' }).click(); await closed(s.page);
      await s.goto('courses'); await s.page.getByRole('button', { name: /^In plan: Evidence/ }).click(); assert.deepEqual(await offered(d), [...ANY, ...want], `${msg}, Courses`); await s.close(); };
    for (const [k, x] of Object.entries(where)) await check({ ...me, ...x }, [NEXT, ...LATER], k);
    await check({ ...me, profile: { start: '202503', grad: '202801' }, ...where[202703] }, [NEXT, 'Fall 2027', 'Spring 2028'], 'a 2L');
    await check({ ...me, profile: { start: '202403', grad: next }, ...where.room }, [NEXT], 'a 3L');
    await check({ ...me, profile: { start: '202603', grad: '203001', joint: true, away: [next, '202703'] }, ...where.room }, ['Spring 2028', 'Fall 2028', 'Spring 2029', 'Fall 2029', 'Spring 2030'], 'away next semester');
    const s = await t.open({ width: 1440, height: 900, state: { ...me, ...where[202801] } }), p = s.page; await s.goto('plan'); await p.getByRole('button', { name: /^Evidence/ }).click(); await p.getByRole('dialog').getByRole('button', { name: new RegExp('^' + NEXT) }).click(); await p.getByRole('button', { name: 'Done' }).click(); await closed(p);
    const x = await stateOf(p); assert.deepEqual(x.sched[next].list[x.sched[next].active].picks, [ev.crn]); assert.ok(!x.plan['202801']?.length); assert.match(await p.evaluate(() => document.activeElement.textContent), /^Evidence/, 'the focus goes along');
  },
  async 'after Any fall or Any spring the message carries the warning of the window, with the better semester a press away'(t) {
    for (const width of [1440, 390]) {
      const s = await t.open({ width, height: 844, state: { ...me, interest: { evidence: 'want' }, prefs: { room: [{ g: 'evidence', prof: 'Stephen Carter' }], season: { evidence: 'either' } } } }), p = s.page, d = p.getByRole('dialog'), toast = p.locator('.toast'), season = async () => (await stateOf(p)).prefs.season.evidence; await s.goto('plan');
      const card = p.getByRole('button', { name: /^Evidence/ }); await card.click(); const words = 'Carter has not taught it in a fall lately'; await d.getByRole('button', { name: /^Any fall/ }).click(); assert.ok((await d.locator('.hg-pick [aria-pressed=true]').innerText()).includes(words), 'the choice itself says it'); await d.getByRole('button', { name: 'Done' }).click(); await closed(p);
      assert.ok((await toast.innerText()).includes(`Evidence: Want to take, any fall. ${words}.`), await toast.innerText()); assert.match(await p.evaluate(() => document.activeElement.textContent), /^Evidence/);
      await toast.getByRole('button', { name: 'Move to Spring' }).click(); assert.equal(await season(), 'spring'); assert.doesNotMatch(await toast.innerText(), /taught it in a/, 'nothing speaks against spring'); await toast.getByRole('button', { name: 'Undo' }).click(); assert.equal(await season(), 'either');
      await p.goto(t.base + '#/courses'); await t.ready(p); await p.getByRole('button', { name: /^In plan: Evidence/ }).click(); await d.getByRole('button', { name: /^Any fall/ }).click(); await p.keyboard.press('Escape'); await closed(p); assert.ok((await toast.innerText()).includes(words), 'the same from Courses');
    }
  },
  async 'a clinic is one line in the list, and its seminar and fieldwork are added, moved and taken out together'(t) {
    const s = await t.open({ width: 1440, height: 900, state: { v: 1, profile: { start: '202603', grad: '202901' } } }), p = s.page, where = async () => { const x = await p.evaluate(() => JSON.parse(localStorage['yls-planner.v1'])); return ['housing-clinic-seminar', 'housing-clinic-fieldwork'].map((g) => Object.entries(x.plan).filter(([, l]) => l.some((e) => e.g === g)).map(([k]) => k).join() || (x.interest[g] ? 'want' : '')).join(); };
    await s.goto('courses'); await p.getByRole('searchbox').fill('housing clinic fieldwork'); const row = p.locator('.crow[data-gid="housing-clinic-seminar"]'); await row.waitFor(); await p.waitForFunction(() => document.querySelectorAll('.crow').length < 30); await row.getByText(/seminar and fieldwork/).waitFor(); assert.equal(await p.locator('.crow[data-gid="housing-clinic-fieldwork"]').count(), 0); assert.match(await row.textContent(), /Housing Clinic[^]*4 units, seminar and fieldwork/);
    await row.locator('.c-soon').click(); const side = p.getByRole('dialog', { name: 'Housing Clinic' }); await side.getByText(/Usually 4 units, seminar and fieldwork together/).waitFor(); await side.getByText(/Needs the professor’s permission/).waitFor(); assert.match(await side.innerText(), /No-drop class\. Its description says from when/); assert.doesNotMatch(await side.innerText(), /Before the split/);
    await side.getByRole('button', { name: /^Add to plan/ }).click(); assert.equal(await where(), 'want,want'); await side.getByRole('button', { name: /^Choose a year/ }).click(); await p.locator('.hg-pick [data-k="202801"]').click(); await p.waitForTimeout(150); assert.equal(await where(), '202801,202801'); await p.getByRole('button', { name: 'Done' }).click(); await p.waitForTimeout(700);
    await p.keyboard.press('Escape'); await p.waitForFunction(() => !document.querySelector('dialog[open]')); await p.waitForTimeout(250); await s.goto('plan'); assert.equal(await p.locator('[data-term="202801"] .plan-card').count(), 1); assert.match(await p.locator('[data-f="202801|0"]').innerText(), /^Housing Clinic\s+4/); await p.locator('[data-f="202801|0"]').click(); await p.locator('.hg-pick [data-k="202703"]').click(); await p.getByRole('button', { name: 'Done' }).click(); await p.waitForTimeout(700); assert.equal(await where(), '202703,202703', 'both halves moved'); await p.locator('.toast').getByRole('button', { name: 'Undo' }).click(); await p.waitForTimeout(150); assert.equal(await where(), '202801,202801');
    await p.locator('[data-f="202801|0"]').click(); await p.getByRole('dialog').getByRole('button', { name: /^Remove/ }).click(); await p.waitForTimeout(150); assert.equal(await where(), ',');
  },
  async 'Want to take: a clinic is one card, and ranking steps over it as one'(t) {
    const S = 'veterans-legal-services-clinic-seminar', F = 'veterans-legal-services-clinic-fieldwork', ids = ['antitrust', S, F, 'administrative-law'];
    const s = await t.open({ width: 1440, height: 900, state: { v: 1, profile: { start: '202603', grad: '202901' }, interest: Object.fromEntries(ids.map((g) => [g, 'want'])), prefs: { season: Object.fromEntries(ids.map((g) => [g, 'either'])), room: ids.map((g) => ({ g })) } } }), p = s.page, cards = () => p.locator('[data-season=either] .plan-card strong').allInnerTexts(), order = () => p.evaluate(() => JSON.parse(localStorage['yls-planner.v1']).prefs.room.map((e) => e.g));
    const up = async (n) => { await p.locator('[data-season=either] .plan-card').nth(n).click(); const d = p.locator('dialog[open]'), b = d.locator('[data-k=up]'); if (!(await b.isVisible())) await d.locator('summary').last().click(); await b.click(); await d.getByRole('button', { name: 'Done' }).click(); await p.waitForFunction(() => !document.querySelector('dialog[open]')); await p.waitForTimeout(250); };
    await s.goto('plan'); await p.locator('[data-season=either] .plan-card').first().waitFor(); assert.deepEqual(await cards(), ['Antitrust', 'Veterans Legal Services Clinic', 'Administrative Law']);
    await up(2); assert.deepEqual(await cards(), ['Antitrust', 'Administrative Law', 'Veterans Legal Services Clinic'], 'one press, one card'); assert.deepEqual(await order(), ['antitrust', 'administrative-law', S, F]);
    await up(2); assert.deepEqual(await cards(), ['Antitrust', 'Veterans Legal Services Clinic', 'Administrative Law']); assert.deepEqual(await order(), ids, 'the halves stay side by side');
  },
  async 'semesters and professors can be tried one after the other in the window, which says how often the course ran in each, and one Undo takes all of it back'(t) {
    for (const [width, where] of [[1440, 'plan'], [390, 'plan'], [1440, 'room']]) {
      const start = where === 'plan' ? { plan: { 202703: [{ g: 'federal-courts', prof: 'Akhil Reed Amar' }] } } : { interest: { 'federal-courts': 'want' } };
      const s = await t.open({ width, height: 844, state: { ...me, ...start } }), p = s.page, d = p.getByRole('dialog'), on = () => d.locator('.hg-pick [aria-pressed=true]').innerText(), pick = (n) => d.getByRole('button', { name: n }).click(), was = await (async () => { await s.goto('plan'); return stateOf(p); })();
      const at = async () => { const x = await stateOf(p); return Object.entries(x.plan).filter(([, l]) => l.some((e) => e.g === 'federal-courts')).map(([k]) => k).join() || x.prefs.season?.['federal-courts']; };
      await p.getByRole('button', { name: /^Federal Courts/ }).click(); assert.match(await d.locator('.hg-lately').innerText(), /Every fall[^]*Ran 4 of the last 4 falls[^]*Some springs[^]*Ran 1 of the last 4 springs/);
      await pick(/^Spring 2028/); assert.match(await on(), where === 'plan' ? /^Spring 2028\s+Amar has not taught it in a spring lately$/ : /^Spring 2028$/); assert.equal(await at(), '202801'); await pick(/^Any fall/); assert.equal(await on(), 'Any fall'); assert.equal(await at(), 'fall');
      await pick(new RegExp('^' + NEXT)); assert.match(await on(), new RegExp(`^${NEXT}\\s+With West`)); assert.match(await d.locator('.hg-hope').innerText(), /^Garrett West/); await pick(/^Fall 2028/); assert.equal(await at(), '202803'); await d.getByLabel('Professor you hope for').selectOption('Garrett West'); assert.ok(await d.locator('.hg-past mark').count() > 0);
      await d.getByRole('button', { name: 'Done' }).click(); await closed(p); assert.match(await p.locator('.toast').innerText(), /Federal Courts: Fall 2028\./); assert.match(await p.evaluate(() => document.activeElement.textContent), /^Federal Courts/);
      await p.locator('.toast').getByRole('button', { name: 'Undo' }).click(); const now = await stateOf(p); assert.deepEqual([now.plan, now.interest], [was.plan, was.interest]); assert.equal(await p.locator('dialog[open]').count(), 0);
    }
  },
};
