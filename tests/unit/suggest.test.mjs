import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { indexCore } from '../../site/js/lib/data.js';
import { blank } from '../../site/js/lib/store.js';
import { conflicts } from '../../site/js/lib/schedule.js';
import { buildSchedules, suggestPlan } from '../../site/js/lib/suggest.js';

const T = '202701';
let crn = 100;
const off = (title, prof, m, x = {}) => ({ t: T, crn: String(++crn), sec: '01', title, g: title.toLowerCase().replace(/[^a-z]+/g, '-'), prof: [prof], u: 4, en: 'open', ev: 'Paper Required', gm: 1, hl: 2, cap: 50, req: [], m, ...x });
function world(list, fc = {}) {
  const offerings = list.map((o) => ({ ...o, id: `${o.t}-${o.crn}` })), groups = new Map(), profs = new Map();
  for (const o of offerings) {
    if (!groups.has(o.g)) groups.set(o.g, { id: o.g, title: o.title, offered: [], fc: fc[o.g] ?? { fall: 0.8, spring: 0.8 } }); groups.get(o.g).offered.push(o.id);
    for (const p of o.prof) { const id = p.toLowerCase(); if (!profs.has(id)) profs.set(id, { id, name: p, offered: [] }); profs.get(id).offered.push(o.id); }
  }
  return indexCore({ next: T, terms: [{ code: '202603', label: 'Fall 2026', season: 'fall', year: 2026 }, { code: T, label: 'Spring 2027', season: 'spring', year: 2027 }], offerings, groups: [...groups.values()], profs: [...profs.values()] });
}
const small = () => world([
  off('Evidence', 'Adams', [[1, 600, 700], [3, 600, 700]]), off('Admin', 'Baker', [[1, 650, 750]]),
  off('Tax', 'Clark', [[2, 600, 700]]), off('Tax', 'Davis', [[4, 600, 700]]),
  off('History', 'Evans', [[2, 800, 900]]), off('Jury', 'Frank', [[4, 800, 900]]), off('Trade', 'Gomez', [[5, 600, 700]]),
]);
const run = (D, must, want, constraints = {}) => buildSchedules({ D, term: T, state: blank(), must, want, constraints: { black: null, ...constraints } });
const os = (D, r) => r.crns.map((c) => D.offering.get(`${T}-${c}`));

test('schedules hold every must, stay in the unit range, never clash and differ', () => {
  const D = small(), r = run(D, ['evidence'], ['tax', 'history', 'jury', 'trade']);
  assert.ok(r.length >= 3);
  for (const x of r) { const l = os(D, x); assert.ok(l.some((o) => o.g === 'evidence')); assert.equal(conflicts(l).length, 0); const u = l.reduce((k, o) => k + o.u, 0); assert.ok(u >= 12 && u <= 16); assert.ok(x.reasons.length); }
  assert.equal(new Set(r.map((x) => [...x.crns].sort().join())).size, r.length);
});
test('two musts at the same time are named', () => {
  const r = run(small(), ['evidence', 'admin'], ['tax', 'history']);
  assert.equal(r.length, 0); assert.match(r.blocked[0].text, /Evidence and Admin meet at the same time \(Monday/); assert.equal(r.blocked[0].fix.demote, 'admin');
});
test('a day off picks the other section and says why, and blocks when nothing is left', () => {
  const D = small(), r = run(D, ['tax'], ['evidence', 'jury', 'trade'], { off: [2] });
  assert.ok(r.every((x) => os(D, x).find((o) => o.g === 'tax').prof[0] === 'Davis')); assert.ok(r[0].reasons.some((t) => /Clark's section meets on Tuesday/.test(t)));
  const b = run(D, ['evidence'], ['tax'], { off: [1] }); assert.match(b.blocked[0].text, /Evidence meets on Monday/); assert.deepEqual(b.blocked[0].fix.patch, { off: [] });
});
test('professor preference decides between sections', () => {
  const D = small(); const pick = (c) => os(D, run(D, ['tax'], ['evidence', 'history', 'jury', 'trade'], c)[0]).find((o) => o.g === 'tax').prof[0];
  assert.equal(pick({ prefer: ['clark'] }), 'Clark'); assert.equal(pick({ avoid: ['clark'] }), 'Davis');
});
test('a missing course, too many units and a short list are explained', () => {
  const D = small();
  assert.match(run(D, ['nothing'], []).blocked[0].text, /not offered in Spring 2027/);
  assert.match(run(D, ['evidence', 'tax', 'history', 'jury', 'trade'], []).blocked[0].text, /at least 20 units, over your limit of 16/);
  const f = run(D, ['evidence'], [], { fill: false }); assert.equal(f.length, 0); assert.ok(f.blocked.some((b) => b.fix?.patch?.fill === true));
});

const real = indexCore(JSON.parse(readFileSync(new URL('../../site/data/core.json', import.meta.url))));
test('real data: under 150 ms and clash free', () => {
  const l = real.byTerm.get(real.next).filter((o) => o.en === 'open' && o.u >= 3 && o.m.length), g = [...new Set(l.map((o) => o.g))], state = blank();
  g.slice(0, 1).forEach((x) => (state.interest[x] = 'must')); g.slice(1, 16).forEach((x) => (state.interest[x] = 'want'));
  buildSchedules({ D: real, state }); const t = performance.now(), r = buildSchedules({ D: real, state }), ms = performance.now() - t;
  assert.ok(r.length >= 3); assert.ok(ms < 150, `${ms} ms`);
  for (const x of r) assert.equal(conflicts(x.crns.map((c) => real.offering.get(`${real.next}-${c}`))).length, 0);
});
test('plan: past terms and own entries are untouched, units stay in range, future terms are estimates', () => {
  const state = blank(), next = real.next, y = +next.slice(0, 4), start = next.endsWith('01') ? y - 1 + '03' : y - 1 + '03';
  state.profile.start = start; state.profile.grad = +start.slice(0, 4) + 3 + '01';
  const g = real.groups.filter((x) => x.fc.fall > 0.5 && x.off.at(-1).u >= 3).slice(0, 3); state.interest[g[0].id] = 'must'; state.interest[g[1].id] = 'want';
  state.plan[state.profile.grad] = [{ g: g[2].id }];
  const before = JSON.stringify(state), p = suggestPlan({ D: real, state });
  assert.equal(JSON.stringify(state), before);
  assert.ok(Object.keys(p.plan).length && Object.keys(p.plan).every((t) => t >= next && t !== start));
  assert.ok(!Object.values(p.plan).flat().some((e) => e.g === g[2].id));
  const ids = Object.values(p.plan).flat().map((e) => e.g).filter(Boolean); assert.equal(new Set(ids).size, ids.length);
  for (const t of p.terms) assert.ok(t.units >= 12 && t.units <= 16, `${t.t}: ${t.units}`);
  for (const r of p.reasons) { assert.ok(r.text); assert.equal(r.est, !real.term.has(r.t)); }
  const pen = +state.profile.grad.slice(0, 4) - 1 + '03'; assert.ok(Object.entries(p.plan).some(([t, l]) => t < pen && l.some((e) => e.tag === 'saw' || e.tag === 'sp')));
});
test('plan: asks for a start term when there is none', () => assert.match(suggestPlan({ D: real, state: blank() }).problem, /when you started/));
