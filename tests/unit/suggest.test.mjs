import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { indexCore } from '../../site/js/lib/data.js';
import { blank } from '../../site/js/lib/store.js';
import { conflicts } from '../../site/js/lib/schedule.js';
import { relate } from '../../scripts/relations.mjs';
import { missingPre } from '../../site/js/lib/relations.js';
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

const read = (f) => JSON.parse(readFileSync(new URL('../../site/data/' + f, import.meta.url))), core = read('core.json'), desc = new Map();
for (const t of core.terms) for (const [c, d] of Object.entries(read(`desc-${t.code}.json`))) desc.set(`${t.code}-${c}`, d);
relate(core.groups, core.offerings, desc); const real = indexCore(core);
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

const student = (start, grad, x = {}) => Object.assign(blank(), { profile: { start, grad, joint: false } }, x), at = (r) => r.crns.map((c) => real.offering.get(`${real.next}-${c}`));
test('added courses are never ones the student could not or should not just add', () => {
  const s = student('202403', '202701', { plan: { '202603': [{ g: 'evidence' }, { g: 'international-taxation' }] }, interest: { 'first-amendment': 'want' } });
  for (const r of buildSchedules({ D: real, term: '202701', state: s })) for (const g of r.added) {
    const o = at(r).find((x) => x.g === g); assert.ok(['open', 'limited'].includes(o.en) && !o.yl && !o.req.includes('nodrop') && !o.req.includes('rg'), o.title); assert.equal(missingPre(o, s, real).length, 0, o.title);
    assert.ok(!['evidence', 'us-international-taxation'].includes(g)); assert.ok(r.why[o.crn], 'says why it is there');
  }
});
test('a first-year spring includes Criminal Law in the open section, or says why not', () => {
  const s = student('202603', '202901'), r = buildSchedules({ D: real, term: '202701', state: s });
  const o = at(r[0]).find((x) => x.g === 'criminal-law-and-administration'); assert.ok(o); assert.equal(o.en, 'open');
  const no = buildSchedules({ D: real, term: '202701', state: s, skip: ['criminal-law-and-administration'] }); assert.ok(no[0].tradeoffs.some((t) => /Leaves out Criminal Law and Administration, because you left it out/.test(t)));
});
test('a clinic seminar brings its fieldwork, and a missing prerequisite is named when the student asked for the course', () => {
  const s = student('202603', '202901', { interest: { 'veterans-legal-services-clinic-seminar': 'must', 'corporate-taxation': 'must' } }), r = buildSchedules({ D: real, term: '202701', state: s });
  assert.ok(r.length); for (const x of r) assert.ok(['seminar', 'fieldwork'].every((k) => at(x).some((o) => o.g === `veterans-legal-services-clinic-${k}`)));
  assert.ok(r[0].tradeoffs.some((t) => /Corporate Taxation asks for Federal Income Taxation first/.test(t)));
  assert.equal(r[0].units.lo, at(r[0]).reduce((k, o) => k + o.u, 0));
});
test('the least units count toward the minimum, paper options are not exams, kept sections stay', () => {
  const D = world([off('Var', 'A', [[1, 600, 700]], { u: 2, u2: 6 }), off('Two', 'B', [[2, 600, 700]], { ev: 'Exam with Paper Option' }), off('Six', 'C', [[3, 600, 700]], { ev: 'Exam Required' }), off('Tax', 'D', [[4, 600, 700]]), off('Tax', 'E', [[5, 600, 700]])]);
  assert.equal(run(D, ['var', 'two', 'six'], [], { fill: false }).length, 0); // 2 to 6, 4 and 4 units: only 10 for sure
  const r = run(D, ['two', 'six', 'tax'], [], { fill: false, exams: 1 }); assert.ok(r.length); assert.equal(r[0].exams, 1);
  const last = D.byTerm.get(T).at(-1).crn, k = buildSchedules({ D, term: T, state: blank(), must: [], want: ['two', 'six'], keep: [last], constraints: { black: null, off: [5] } }); assert.ok(k.length && k.every((x) => x.crns.includes(last)));
});
test('three options have different one-line headlines and mostly different added courses', () => {
  const r = buildSchedules({ D: real, term: '202701', state: student('202403', '202701') }).slice(0, 3); assert.equal(r.length, 3); assert.equal(new Set(r.map((x) => x.label)).size, 3);
  assert.match(r[0].label, /^(No|One|Two|Three|Four) exams?, .*units?/); assert.ok(new Set(r.flatMap((x) => x.added)).size >= 5);
});
test('plan: a full next term is left alone, prerequisites come earlier, requirements spread out, an impossible graduation is said', () => {
  const crn = (g) => real.byTerm.get('202701').find((o) => o.g === g).crn, picks = ['administrative-law', 'business-organizations', 'international-law'].map(crn);
  const a = student('202503', '202801', { sched: { '202701': { active: 0, list: [{ name: 'A', picks }, { name: 'B', picks: [] }, { name: 'C', picks: [] }] } } }), p = suggestPlan({ D: real, state: a });
  assert.equal(p.plan['202701'], undefined); assert.ok(p.notes.some((t) => /Spring 2027 stays as it is/.test(t)));
  const b = student('202603', '202901', { interest: { 'corporate-taxation': 'must' } }), q = suggestPlan({ D: real, state: b }), when = (g) => Object.keys(q.plan).find((t) => q.plan[t].some((e) => e.g === g));
  assert.ok(when('federal-income-taxation') < when('corporate-taxation')); assert.equal(when('criminal-law-and-administration'), '202701');
  const tags = Object.values(suggestPlan({ D: real, state: student('202603', '202901') }).plan).map((l) => l.filter((e) => e.tag === 'exp' || e.tag === 'pr').length); assert.ok(Math.max(...tags) <= 2, String(tags));
  const c = student('202403', '202701', { plan: Object.fromEntries(['202501', '202503', '202601', '202603'].map((t, i) => [t, [{ g: ['evidence', 'antitrust', 'property', 'family-law'][i] }]])) }), z = suggestPlan({ D: real, state: c });
  assert.ok(/Graduation does not fit/.test(z.notes[0])); assert.ok(!z.left.some((x) => x.id === 'graded2'));
});
test('two clashing courses in the current schedule do not block everything: the less wanted one gives way', () => {
  const D = small(), id = (g) => D.byTerm.get(T).find((o) => o.g === g).crn, s = blank(); s.interest = { admin: 'must', evidence: 'no' };
  const r = buildSchedules({ D, term: T, state: s, must: ['admin'], want: ['history', 'jury'], keep: [id('evidence'), id('admin')], constraints: { black: null } });
  assert.ok(r.length && r.every((x) => x.crns.includes(id('admin')) && !x.crns.includes(id('evidence')))); assert.match(r[0].tradeoffs[0], /Leaves out Evidence, because it clashes with Admin/);
});
