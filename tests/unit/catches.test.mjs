// No page is silent about what another one says, and nothing comes up only after a class was added. Every class of the coming term, for students who differ in what they took and have on the schedule.
import test from 'node:test'; import assert from 'node:assert/strict'; import { readFile } from 'node:fs/promises';
import { indexCore, loadDesc } from '../../site/js/lib/data.js'; import { blank } from '../../site/js/lib/store.js';
import { cannotTake, catchLine, catchesOf, courseCatches, notesOf, sound, wayOf, NO_EXP } from '../../site/js/lib/catches.js';
import { wayIn, wayShort, wayTag } from '../../site/js/lib/bids.js'; import { dependsOn, dueNow, audit } from '../../site/js/lib/requirements.js'; import { openNeeds } from '../../site/js/lib/needs.js';
import { compareRows } from '../../site/js/components/compare.js'; import { keeps, NONE, otherHalf } from '../../site/js/lib/filters.js'; import { build } from '../../site/js/lib/suggest.js'; import { clashesWith, conflicts } from '../../site/js/lib/schedule.js';
import { readNext, totalUnits } from '../../site/js/lib/planops.js'; import { yaleDay } from '../../site/js/lib/format.js';
const file = async (f) => JSON.parse(await readFile(new URL(`../fixtures/${f}`, import.meta.url), 'utf8')), D = indexCore(await file('core.json')), N = D.next, now = D.byTerm.get(N), texts = await file(`desc-${N}.json`), today = yaleDay();
globalThis.fetch = async () => ({ ok: true, json: async () => texts }); await loadDesc(N);
const y = +N.slice(0, 4), fall = `${y - 1}03`, year = (n) => ({ start: `${y - n}03`, grad: `${y - n + 3}01`, joint: false });
const make = (profile, plan = {}, os = []) => Object.assign(blank(), { profile: { ...blank().profile, ...profile }, plan: { ...plan, [N]: os.map((o) => ({ g: o.g, crn: o.crn })) }, sched: { [N]: { active: 0, list: [{ picks: os.map((o) => o.crn) }] } } });
const plain = now.filter((o) => o.en === 'open' && !o.hid && !o.yl && o.m?.length && !o.req.length), full = (n, l = []) => { for (const o of plain) if (l.reduce((k, x) => k + x.u, 0) + o.u <= n && !l.some((x) => x.g === o.g) && !clashesWith(o, l).length) l.push(o); return l; };
const begun = [...new Set(now.filter((o) => o.yl && D.group.get(o.g).yl?.from === 'fall').map((o) => o.g))], firsts = [...new Set(now.map((o) => D.group.get(o.g).base).filter(Boolean))], sections = now.filter((o) => now.some((x) => x !== o && x.g === o.g));
const STATES = { 'nothing said': blank(), 'a first year with a light schedule': make(year(1), {}, full(6)), 'a first year with 15 or 16 units': make(year(1), {}, full(16)), 'who began in fall': make(year(2), { [fall]: begun.map((g) => ({ g })) }, full(4)), 'who was in every clinic': make(year(2), { [fall]: firsts.map((g) => ({ g })) }, full(8)),
  'who took half of it all': make(year(3), { [`${y - 1}01`]: now.filter((_, i) => i % 2).map((o) => ({ g: o.g })) }, full(9)), 'who has another section': make(year(2), {}, [sections[0]]), 'with a paper in the plan': (() => { const s = make(year(2), {}, full(13)); s.plan[N].push({ g: null, custom: 'Paper', kind: 'paper', u: 3 }); return s; })() };
const keys = (l) => l.map((x) => x.k), on = (s) => s.sched[N]?.list[0].picks.map((c) => D.offering.get(`${N}-${c}`)) ?? [];
// What the Add and Swap buttons do: the class and its other half come, and another section of the same course goes.
const added = (s, o) => { const t = structuredClone(s), all = [o, otherHalf(o, D)].filter(Boolean), stay = on(s).filter((x) => !all.some((a) => a.g === x.g)); (t.sched[N] ??= { active: 0, list: [{ picks: [] }] }).list[0].picks = [...stay, ...all].map((x) => x.crn); t.plan[N] = [...(t.plan[N] ?? []).filter((e) => !e.g || stay.some((x) => x.g === e.g)), ...all.map((x) => ({ g: x.g, crn: x.crn }))]; return t; };
const each = (f) => { for (const [who, state] of Object.entries(STATES)) for (const o of now) f(o, state, `${o.title}, ${o.prof[0] ?? o.crn}, for a student ${who}`); };

test('the pages say the same of every class', () => {
  each((o, state, at) => {
    const ctx = { D, state, today }, all = catchesOf(o, ctx), way = wayOf(o, ctx), html = texts[o.crn], tag = wayTag(o, html, today, ctx), long = wayIn(o, { D, state, html, today }), store = { get: () => state };
    assert.equal(new Set(keys(all)).size, all.length, at); assert.ok(all.every((x) => x.text && !/undefined|null|[–—.]$/.test(x.text)), at);
    assert.deepEqual(all.find((x) => x.k === way?.k) ?? null, way, at); // one wording: the class, its row, its page, its professor, the comparison and My plan
    assert.deepEqual([...notesOf(o, { D, store }, true), ...(way ? [way] : [])].map((x) => x.text).sort(), all.map((x) => x.text).sort(), at);
    for (const x of all) if (!['limited', 'yl', 'nodrop'].includes(x.k)) assert.ok(catchLine(o, ctx).includes(x.text), at);
    const cell = state.sched[N] && compareRows([{ i: 0, os: [o], lost: 0 }], { D, state, term: N, texts }).find((r) => r.id === 'enroll'); if (cell && way) assert.ok(JSON.stringify(cell).includes(way.text), `${at}: compare`);
    assert.equal(dependsOn({ g: o.g, crn: o.crn }, N, state, D)?.text ?? null, way && way.k !== 'limited' ? way.text : null, `${at}: My plan`);
    assert.equal(/^Only if/.test(long), way?.k === 'only', `${at}: ${long}`); if (way?.k === 'only') assert.match(wayShort(o, { D, state, html, today }, 1), /^Only if/, at); if (way?.k === 'closed') assert.doesNotMatch(long, /You can add this class/, at); if (tag && !o.yl) assert.equal(tag, way?.text, at);
    for (const x of courseCatches(o.g, ctx)) assert.ok(all.some((z) => z.text === x.text), `${at}: of the whole course, “${x.text}”`);
  });
});
test('a class of which the catalog now says something else says so', () => { const o = { ...now[0], dif: ['time', 'units'] }; assert.match(notesOf(o, { D, store: { get: blank } }).map((x) => x.text).join('. '), /YLS:Courses now shows something else for the time and units, so check it there/); });
test('what shows after a class was added was shown before', () => {
  each((o, state, at) => {
    const before = catchesOf(o, { D, state, today }), next = added(state, o), after = catchesOf(o, { D, state: next, today }), has = on(state).includes(o), said = new Set(before.map((x) => x.text));
    for (const x of after) assert.ok(said.has(x.text), `${at}: “${x.text}” comes up only once it is added`);
    if (has) return; const total = (s) => totalUnits(readNext(s, D), N, D), due = dueNow(next, D, audit(next, D));
    assert.equal(keys(before).includes('units'), total(next) > 16, `${at}: ${total(next)} units`); if (total(next) > 16) assert.match(before.find((x) => x.k === 'units').text, new RegExp(`^Makes ${total(next)} units`), at);
    if (conflicts(on(next)).length > conflicts(on(state)).length) assert.ok(keys(before).includes('clash'), at);
    if (sound(state, D) && !sound(next, D)) assert.ok(before.some((x) => ['clash', 'only', 'taken', 'units', 'exam'].includes(x.k)), `${at}: the schedule no longer stands, and nothing said so`);
    if (sound(state, D) === true && sound(next, D) === 'if') assert.ok(before.some((x) => ['closed', 'permission'].includes(x.k)), at);
    if (due.met) assert.ok(total(next) <= 16 && !conflicts(on(next)).length && !keys(after).includes('only'), at);
    for (const x of on(next)) if (x.g !== o.g && x !== otherHalf(o, D)) for (const z of catchesOf(x, { D, state: next, today })) if (z.k === 'clash' && !catchesOf(x, { D, state, today }).some((w) => w.text === z.text)) assert.ok(keys(before).includes('clash'), `${at}: now ${x.title} ${z.text}`);
  });
});
test('17 units are never said to meet the rules', () => {
  const s = make(year(1), {}, full(16)), more = plain.find((o) => catchesOf(o, { D, state: s, today }).some((x) => x.k === 'units') && !on(s).some((x) => x.g === o.g) && !clashesWith(o, on(s)).length) ?? plain.find((o) => !on(s).some((x) => x.g === o.g)), t = added(s, more), due = dueNow(t, D, audit(t, D));
  assert.equal(due.met, false); assert.match(due.text, /^[\d.]+ units, over the maximum of 16\.$/); assert.doesNotMatch(JSON.stringify(openNeeds(t, D) ?? ''), /meet the rules/);
});
test('a class that began in fall says so to everyone who was not there, before and after', () => {
  const o = now.find((x) => x.yl && x.en === 'limited' && D.group.get(x.g).yl?.from === 'fall'); if (!o) return;
  for (const s of [blank(), added(blank(), o)]) { assert.equal(catchesOf(o, { D, state: s })[0].text, 'Only if you took it in fall'); } assert.equal(sound(added(blank(), o), D), false);
  assert.equal(wayOf(o, { D, state: STATES['who began in fall'] }), null);
});
test('clinic work that does not count as experiential says so', () => {
  const l = now.filter((o) => o.en === 'clinic' && !o.req.includes('exp')); assert.ok(l.length);
  for (const o of l) { assert.ok(catchesOf(o, { D, state: blank() }).some((x) => x.text === NO_EXP)); const s = added(make(year(2)), o), exp = audit(s, D).items.find((i) => i.id === 'exp'); assert.equal(exp.planned, 0, o.title); }
});
test('the builder never offers a class that the student cannot enter or has taken, and name what the rest ask', () => {
  for (const [who, state] of Object.entries(STATES)) {
    const keep = on(state).slice(0, 2).map((o) => o.crn), r = []; for (let i = 0; i < 3; i++) { const x = build({ D, state, wishes: { closed: true }, keep, seen: r }).r; if (!x) break; r.push(x); }
    for (const x of r) for (const c of x.crns) { const o = D.offering.get(`${N}-${c}`), l = catchesOf(o, { D, state }); if (keep.includes(c)) continue; const own = state.plan[N]?.some((e) => e.g === o.g); // a class that they planned themselves comes, with a word on what is wrong
      if (!own) assert.ok(!l.some((z) => ['only', 'taken'].includes(z.k)), `${who}: ${o.title}`); if (l.some((z) => ['taken', 'permission', 'closed', 'limited', 'pre'].includes(z.k))) assert.ok(x.notes.some((z) => z.includes(o.title.split(': ')[0].replace(/^\[(The|A)\] /, ''))), `${who}: ${o.title}`); }
  }
});

test('a filter never returns what this student cannot take, and only the plan by itself and no filter at all still show it', () => {
  let n = 0; each((o, state, at) => {
    const no = cannotTake(o, { D, state }), c = { picks: on(state), planned: () => true, barred: (x) => cannotTake(x, { D, state }) }; assert.equal(no, catchesOf(o, { D, state, today }).some((x) => ['only', 'taken'].includes(x.k)), at); if (!no || on(state).includes(o) || o.req.includes('first')) return; n++;
    for (const f of [{ en: [o.en] }, { units: [1, 2, 3, 4] }, { fit: true }, { plan: true, units: [1, 2, 3, 4] }]) assert.equal(keeps(o, { ...NONE, ...f }, c), false, at);
    for (const f of [{}, { plan: true }, { part: 'clinic' }]) assert.equal(keeps(o, { ...NONE, ...f }, c), true, at);
  }); assert.ok(n > 10);
});
