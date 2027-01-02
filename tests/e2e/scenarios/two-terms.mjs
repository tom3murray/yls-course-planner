// Clinics and courses that take two terms, and next semester's closed clinics, in My plan: every message and every warning is compared with what the page then holds.
import { assert, data, nav, stateOf } from '../helpers.mjs';
const SEM = 'worker-and-immigrant-rights-advocacy-clinic-seminar', FLD = 'worker-and-immigrant-rights-advocacy-fieldwork', T = data.next, name = (t) => data.term.get(t)?.label ?? `${t.endsWith('01') ? 'Spring' : 'Fall'} ${t.slice(0, 4)}`, after = (t) => (t.endsWith('01') ? t.slice(0, 4) + '03' : +t.slice(0, 4) + 1 + '01');
const me = (plan, more) => ({ v: 1, profile: { start: '202603', grad: '202901', joint: false }, plan, ...more }), crn = (g) => data.byTerm.get(T).find((o) => o.g === g).crn;
/** Drags each of the two cards of a course to every other place, and reads the message and the board. */
async function everyMove(t, groups, title, first, width = 1440) {
  const plan = Object.fromEntries([first, after(first)].map((x) => [x, groups.map((g) => ({ g }))])), s = await t.open({ width, height: 1000, state: me(plan) }), p = s.page; await s.goto('plan');
  const board = () => p.evaluate((n) => [...document.querySelectorAll('.plan-term')].filter((c) => [...c.querySelectorAll('.plan-card')].some((x) => x.textContent.includes(n))).map((c) => c.dataset.term), title), began = await board(); assert.deepEqual(began, [first, after(first)]);
  for (const from of began) for (const to of [T, '202703', '202801', '202803', '202901', 'room']) {
    if (to === from) continue; await p.evaluate(() => scrollTo(0, 0)); const a = await p.locator(`[data-term="${from}"] .plan-card`, { hasText: title }).first().boundingBox(), z = await p.locator(to === 'room' ? '.plan-room' : `[data-term="${to}"]`).boundingBox(), what = `${title}, ${from} to ${to}`;
    await p.mouse.move(a.x + 60, a.y + 10); await p.mouse.down(); await p.mouse.move(a.x + 80, a.y + 30, { steps: 3 }); const hint = to === 'room' ? null : await p.evaluate((x) => document.querySelector(`[data-term="${x}"] .plan-hint`)?.lastChild.lastChild.textContent ?? null, to);
    await p.mouse.move(z.x + z.width / 2, z.y + Math.min(z.height / 2, 60), { steps: 4 }); await p.mouse.up(); const toast = p.locator('.toast'); await toast.waitFor(); const said = await toast.locator('span').first().innerText(), now = await board();
    if (to === 'room') { assert.match(said, /to Want to take, any (fall|spring|fall or spring)\./, what); assert.deepEqual(now, [], what); }
    else if (/ stays in /.test(said)) { assert.deepEqual(now, began, what); assert.ok(said.includes(began.map(name).join(' and ')), `${what}: ${said}`); continue; }
    else { const told = said.match(/ to (.*?)\./)[1].replace(', on my schedule,', '').replace(', on my schedule', ''); assert.equal(told, now.map(name).join(' and '), `${what}: ${said}`); assert.equal(!!hint, hint ? said.includes(hint) : false, `${what}: before it said ${hint}, then ${said}`); if (!hint) assert.doesNotMatch(said, /Takes two terms|[Ss]tarts in|Bidding over/, what); if (now[0] === T) assert.match(said, /Bidding over|Only if/, what); }
    await toast.getByRole('button', { name: /^Undo$|^Back to/ }).click(); assert.deepEqual(await board(), began, `${what}, undone`);
  }
  assert.deepEqual(s.problems, []); await s.close();
}
export default {
  async 'every drag of a clinic that starts in spring says what the board then shows'(t) { await everyMove(t, [SEM, FLD], 'Worker and Immigrant', '202801'); },
  async 'every drag of a clinic that starts in either semester says what the board then shows'(t) { await everyMove(t, ['media-freedom-and-information-access-clinic'], 'Media Freedom', '202703'); },
  async 'every drag of a course that starts in fall says what the board then shows'(t) { await everyMove(t, ['employment-and-labor-law'], 'Employment and Labor', '202703'); },
  async 'a clinic nobody can apply for any more says so before it is chosen for next semester, and stands last'(t) {
    for (const width of [1440, 390]) {
      const s = await t.open({ width, height: 900, state: me({}) }), p = s.page, d = p.locator('dialog[open]').last(); await s.goto('plan'); await p.locator('[data-f="req|exp"]').click();
      await d.locator('input[type=search]').fill('worker immigrant'); const row = d.locator('.pick-body li', { hasText: 'Worker and Immigrant Rights Advocacy Clinic' }).first(); await row.locator('[data-add]').click();
      const at = row.locator('.pick-when .btn'); assert.match(await at.last().innerText(), new RegExp(`${name(T)}\\s+(\\.\\s+)?Bidding over`)); assert.doesNotMatch(await at.nth(1).innerText(), /Bidding/); await at.last().click(); assert.match(await row.innerText(), new RegExp(`In ${name(T)} and Fall 2027`)); assert.doesNotMatch(await row.innerText(), /May need an application/); assert.doesNotMatch((await at.allInnerTexts()).join(), /^Fall/m, 'its second term is no place to start');
      assert.match(await d.locator('.pick-total').innerText(), /^Bidding over/); await d.getByRole('button', { name: 'Done' }).click(); const col = (x) => p.locator(`[data-term="${x}"]`); assert.match(await col(T).innerText(), /Bidding over/); assert.equal(await col(T).locator('.plan-card').count(), 1, 'one clinic, one card'); assert.doesNotMatch(await col('202703').innerText(), /application|Bidding/); assert.match(await p.locator('[data-f="req|exp"]').innerText(), /Bidding over/);
      await col('202703').locator('.plan-card').click(); assert.match(await d.locator('.hg-pick [aria-pressed=true]').innerText(), /Bidding over/); await d.locator('.hg-pick [data-k="202801"]').click(); assert.match(await d.locator(`.hg-pick [data-k="${T}"]`).innerText(), /Bidding over/, 'still said once another term is chosen');
      await d.getByRole('button', { name: 'Done' }).click(); assert.match(await p.locator('.toast').innerText(), /Spring 2028 and Fall 2028/); assert.deepEqual(s.problems, []); await s.close();
    }
  },
  async 'taken off the schedule, a yearlong clinic leaves My plan with both terms, and the message and Undo know it'(t) {
    const list = [{ name: 'A', picks: [crn(FLD), crn(SEM), crn('evidence')] }, { name: 'B', picks: [] }, { name: 'C', picks: [] }], s = await t.open({ width: 1440, height: 900, state: me({ 202703: [{ g: SEM }, { g: FLD }] }, { sched: { [T]: { active: 0, list } } }) }), p = s.page, later = async () => (await stateOf(p)).plan['202703']?.length ?? 0;
    await s.goto(''); await p.getByRole('button', { name: /Choose one/ }).first().click(); await p.locator('dialog[open]').getByRole('button', { name: /^Keep this one: Evidence/ }).click(); const toast = p.locator('.toast'); await toast.waitFor(); assert.match(await toast.innerText(), /The second term of .+, Fall 2027, left My plan too/); assert.equal(await later(), 0);
    await toast.getByRole('button', { name: 'Undo' }).click(); assert.equal(await later(), 2);
    await nav(p, 'plan'); await p.locator('[data-term="202703"] .plan-card').click(); await p.locator('dialog[open]').getByRole('button', { name: /^Remove/ }).click(); assert.match(await toast.innerText(), /Removed Worker.*from my schedule, and its second term, Fall 2027, from your plan/); assert.equal(await later(), 0); assert.equal((await stateOf(p)).sched[T].list[0].picks.length, 1);
    await toast.getByRole('button', { name: 'Undo' }).click(); assert.equal(await later(), 2); assert.equal((await stateOf(p)).sched[T].list[0].picks.length, 3); assert.deepEqual(s.problems, []); await s.close();
  },
  async 'a clinic taken off loses its confirmed seat, and a deleted schedule leaves its waitlisted class beside the other one'(t) {
    const both = [crn(SEM), crn(FLD)], ev = crn('evidence'), list = [{ name: 'A', picks: [...both], open: true }, { name: 'B', picks: [ev], open: true }, { name: 'C', picks: [] }], s = await t.open({ width: 1440, height: 900, state: me({}, { sched: { [T]: { active: 0, list } }, bids: { [T]: { status: { [both[0]]: 'in', [both[1]]: 'in', [ev]: 'wait' } } } }) }), p = s.page, status = async () => (await stateOf(p)).bids[T].status;
    await s.goto('next'); await p.getByRole('searchbox').fill('worker immigrant'); await p.getByRole('button', { name: 'Remove Worker and Immigrant Rights Advocacy Clinic from Schedule A' }).click(); await p.locator('.toast', { hasText: 'removed, seminar and fieldwork' }).waitFor(); assert.deepEqual(await status(), { [ev]: 'wait' });
    await p.locator('.toast').getByRole('button', { name: 'Undo' }).click(); assert.equal((await status())[both[0]], 'in');
    await s.goto(''); await p.getByRole('button', { name: /^Schedule B/ }).first().click(); await p.getByRole('button', { name: 'More', exact: true }).click(); await p.getByRole('button', { name: 'Delete Schedule B' }).click(); await p.locator('.toast', { hasText: 'Schedule B deleted' }).waitFor();
    const x = await stateOf(p); assert.deepEqual(x.sched[T].list[0].out, [ev]); assert.equal(x.bids[T].status[ev], 'wait'); await p.getByRole('button', { name: /^Put .*back|Put back/ }).first().waitFor(); assert.deepEqual(s.problems, []); await s.close();
  },
};
