// A term that can take no more (add/drop is over) or is over: no page counts room in it or asks anything of it. And a planned course that no term has any more is called that everywhere.
import { onDay } from '../onday.mjs'; import test from 'node:test'; import assert from 'node:assert/strict'; import { readFileSync } from 'node:fs';
import { indexCore } from '../../site/js/lib/data.js'; import { blank } from '../../site/js/lib/store.js'; import { audit, dependsOn, dueNow } from '../../site/js/lib/requirements.js';
import { openTerms, reqsView } from '../../site/js/components/reqs.js'; import { openNeeds } from '../../site/js/lib/needs.js'; import { cardNotes } from '../../site/js/lib/plannotes.js'; import { LOST, unsureIn } from '../../site/js/lib/planops.js';
import { noneSince, record } from '../../site/js/lib/record.js'; import { clashPairs, examDays, examIssues } from '../../site/js/lib/schedule.js'; import { catchesOf } from '../../site/js/lib/catches.js'; import { addOver } from '../../site/js/lib/bids.js';
const J = (f) => JSON.parse(readFileSync(new URL(`../fixtures/${f}`, import.meta.url), 'utf8')), D = indexCore(J('core.json')), X = D.next, y = +X.slice(0, 4);
const plain = D.byTerm.get(X).filter((o) => o.u === 3 && !o.u2 && o.gm === 1 && o.en === 'open' && !o.hid && !o.yl && !o.req.length && o.m?.length).filter((o, i, l) => l.findIndex((z) => z.g === o.g) === i);
const me = (years, units, n, plan = {}) => { const s = blank(), l = plain.slice(0, n); Object.assign(s.profile, { start: `${y - years}03`, grad: `${y - years + 3}01`, credit: { ...s.profile.credit, units, graded: Math.min(units, 50), crim: true, pr: true, exp: 6, saw: true, sp: true, ccc: true, asOf: X } });
  s.plan = { ...plan, [X]: [...l.map((o) => ({ g: o.g, crn: o.crn })), ...(plan[X] ?? [])] }; s.sched[X] = { active: 0, list: [{ name: 'A', picks: l.map((o) => o.crn) }] }; return s; };
const line = (s) => openNeeds(s, D).map((x) => x.before + (x.text ?? '')).join(''), OPEN = `${y}-01-05`, SHUT = `${y}-03-15`, OVER = `${y}-06-05`;

test('the last term has room until add/drop ends, then the registrar is the one to ask', async () => {
  const s = me(3, 68, 4), said = () => audit(s, D).headline.text;
  await onDay(OPEN, () => { assert.equal(addOver(X), false); assert.match(said(), /can fit in .*there is room for 4 more units/); assert.ok(openTerms(s, D).includes(X)); })();
  await onDay(SHUT, () => { assert.equal(addOver(X), true); assert.doesNotMatch(said(), /room|fit/); assert.match(said(), /You are in your last term, .* 3 more units missing.*registrar/); assert.ok(!openTerms(s, D).includes(X)); assert.match(line(s), /Ask the registrar, or add what you are taking\.$/); })();
  await onDay(OVER, () => assert.match(said(), /is over/))();
});
test('with terms still to come, only those have room', async () => {
  const s = me(3, 50, 2), room = () => +audit(s, D).headline.text.match(/room for only (\d+) more/)?.[1]; s.profile.grad = `${y}03`; let open;
  await onDay(OPEN, () => { open = room(); })(); await onDay(SHUT, () => assert.deepEqual([open, room()], [26, 16]))();
});
test('once the coming term is over, its classes are taken and nothing is asked of it', async () => {
  const s = me(2, 42, 2); await onDay(SHUT, () => assert.notEqual(audit(s, D).items.find((i) => i.id === 'units').have, 48))();
  s.bids[X] = { status: Object.fromEntries(s.sched[X].list[0].picks.map((c) => [c, 'in'])) }; // what nobody confirmed is asked about instead (docs/ARCHITECTURE.md, Not confirmed)
  await onDay(OVER, () => { const u = audit(s, D).items.find((i) => i.id === 'units'); assert.deepEqual([u.have, u.planned], [48, 0]); assert.deepEqual(openNeeds(s, D), []); assert.deepEqual(dueNow(s, D).items, []); })();
  const first = me(1, 0, 1); delete first.profile.credit; await onDay(OVER, () => { assert.equal(reqsView(first, D).now?.rows?.some((i) => i.status === 'short') ?? false, false); assert.deepEqual(openNeeds(first, D), []); })();
});
test('a planned course that no term has any more: one word on the card, in the count and on the Schedule', async () => {
  const e = { g: 'a-course-of-long-ago' }, s = me(2, 42, 2, { [X]: [e] }); await onDay(OPEN, () => {
    assert.deepEqual(cardNotes(e, X, s, D).map((n) => n.text), [LOST]); assert.deepEqual(dependsOn(e, X, s, D), { k: 'no', text: LOST }); assert.match(line(s), /is no longer in the catalog\. Remove it in My plan\./); assert.doesNotMatch(line(s), /Choose a section/); })();
});
test('"since first listed here" says "on record" where a term in between has no list', () => {
  const at = (...t) => indexCore({ next: t.at(-1), checkedAt: '2999-01-01', terms: t.map((code) => ({ code, label: code })), profs: [], offerings: t.flatMap((c) => ['all', ...(c === '202503' || c === '202603' ? ['young'] : [])].map((g) => ({ id: `${c}-${g}`, t: c, crn: g, g, title: g, prof: [], u: 3, req: [], m: [] }))), groups: ['all', 'young'].map((id) => ({ id, title: id, offered: t.filter((c) => id === 'all' || c === '202503' || c === '202603').map((c) => `${c}-${id}`) })) });
  const say = (d) => noneSince(record(d.group.get('young'), d), 'spring', d), T = ['202303', '202401', '202403', '202501', '202503'];
  assert.equal(say(at(...T, '202603')), 'No spring on record since first listed here', 'Spring 2026 is missing'); assert.equal(say(at(...T)), 'No spring since first listed here', 'none has come yet');
  const d = at(...T, '202603'), u = unsureIn('young', '202701', d, blank()); if (u) { assert.match(u.short, /on record/); assert.match(u.long, /our record has no spring since/); }
});
test('who writes the paper has no exam: no clash, no two in a day, and the other class can still be added', () => {
  const ex = { k: 'SE', d: 'Scheduled', s: '2027-05-13', at: 540 }, [a, b] = plain.slice(0, 2).map((o, i) => ({ ...o, m: [[i + 1, 600, 700]], ev: i ? 'Exam Required' : 'Exam with Paper Option', ex })), say = (o) => o.title;
  assert.equal(clashPairs([a, b], say).length, 1); assert.equal(clashPairs([a, b], say, [a.crn]).length, 0); assert.equal(examIssues([a, b], [a.crn]).length, 0); assert.deepEqual(examDays([a, b], [a.crn]), []);
  assert.equal(examIssues([a, b], [b.crn]).length, 1, 'a class without the option keeps its exam');
  const [p, q] = D.byTerm.get(X).filter((o) => plain.some((z) => z.crn === o.crn)), old = [p, q].map((o) => ({ m: o.m, ev: o.ev, ex: o.ex })); Object.assign(p, { m: a.m, ev: a.ev, ex }); Object.assign(q, { m: b.m, ev: b.ev, ex });
  const s = blank(); s.profile.start = `${y - 2}03`; s.plan[X] = [{ g: p.g, crn: p.crn }]; s.sched[X] = { active: 0, list: [{ name: 'A', picks: [p.crn] }] }; const has = () => catchesOf(q, { D, state: s }).some((c) => /exam/i.test(c.short ?? c.text ?? ''));
  try { assert.equal(has(), true); s.sched[X].list[0].paper = [p.crn]; assert.equal(has(), false); } finally { Object.assign(p, old[0]); Object.assign(q, old[1]); }
});
test('an old page asks the server before it calls a class gone', async () => {
  const { newest } = await import('../../site/js/lib/uptodate.js'), was = globalThis.fetch, answer = (j) => { globalThis.fetch = async () => ({ ok: true, json: async () => j }); };
  try { answer({ next: X, offerings: [{ t: X, crn: '1', title: 'Newly Posted' }] }); const l = await newest(X); assert.equal(l.get('1'), 'Newly Posted'); assert.equal(l.has('2'), false); answer({ next: '209901', offerings: [] }); assert.equal(await newest(X), null, 'another term by now: nothing is known of the class'); } finally { globalThis.fetch = was; }
});
