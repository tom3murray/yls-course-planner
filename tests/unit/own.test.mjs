// Work that is not a class in the catalog: how a search finds it, what the rules allow, and that each page counts the same (site/js/lib/own.js, requirements.js).
import test from 'node:test'; import assert from 'node:assert/strict'; import { readFileSync } from 'node:fs';
import { indexCore } from '../../site/js/lib/data.js'; import { blank } from '../../site/js/lib/store.js'; import { KINDS, effectiveTerm, totalUnits } from '../../site/js/lib/planops.js';
import { OWN, ownMatches, runsInto } from '../../site/js/lib/own.js'; import { audit, resolve } from '../../site/js/lib/requirements.js'; import { reqsView, missing } from '../../site/js/components/reqs.js';
import { whyNot, roomy, lines } from '../../site/js/components/pick.js'; import { totals, unitLine } from '../../site/js/lib/schedule.js'; import { cleanPlan } from '../../site/js/lib/share.js'; import { useSizes } from '../../site/js/lib/sizes.js';

const D = indexCore(JSON.parse(readFileSync(new URL('../fixtures/core.json', import.meta.url)))), y = +D.next.slice(0, 4) - (D.next.endsWith('01') ? 1 : 0), F = (n) => y + n + '03', S = (n) => y + n + 1 + '01';
const own = (kind, u, x) => ({ g: null, custom: OWN[kind].title || 'Work', kind, u, ...x }), me = (plan, profile) => ({ ...blank(), profile: { start: F(-1), grad: S(1), joint: false, ...profile }, plan }), item = (s, id) => audit(s, D).items.find((i) => i.id === id);

test('a search finds what is not in the catalog, and nothing where a class is meant', () => {
  const k = (q) => ownMatches(q).map((x) => `${x.kind}: ${x.title}`);
  assert.deepEqual(k('supervised research'), ['research: Supervised research']); assert.deepEqual(k('Superv'), ['research: Supervised research', 'reading: Supervised reading']); assert.deepEqual(k('supervised research with Amy Chua'), ['research: Supervised research']);
  assert.deepEqual([k('moot court'), k('journals'), k('externship'), k('Spanish'), k('outside course')], [['student: Moot court'], ['student: Journal'], ['field: Externship'], ['language: Spanish'], ['outside: Course outside the Law School']]);
  for (const q of ['', 'sup', 'journalism', 'chinese law', 'latin american', 'evidence', 'directed research']) assert.deepEqual(k(q), [], q);
  assert.deepEqual(Object.keys(OWN).sort(), [...Object.keys(KINDS), 'away'].sort(), 'each kind has its rule, and a term away is found the same way');
});
test('a limit is said before the work is added, and in the words the plan uses after it', () => {
  const s = me({ [F(1)]: [own('research', 2)] }), said = runsInto(own('research', 5), F(1), s, D), after = structuredClone(s); after.plan[F(1)].push(own('research', 5));
  assert.match(said.join(), /At most 6 units of supervised research and reading/); for (const w of said) assert.ok(audit(after, D).terms.find((t) => t.code === F(1)).warnings.includes(w));
  assert.deepEqual(s.plan[F(1)].length, 1, 'the plan itself is not touched'); assert.match(runsInto(own('student', 6), F(1), me({}), D)[0], /Only 5 count toward the 83/); assert.deepEqual(runsInto(own('student', 2), F(1), me({}), D), []);
  assert.match(runsInto(own('research', 3, { tag: 'saw' }), S(1), me({}), D)[0], /^One of your two papers is due by .* is too late for the first\.$/); assert.deepEqual(runsInto(own('research', 9), 'room', s, D), []);
});
test('language study has a limit of its own inside the one for outside courses, and survives a link', () => {
  const s = me({ [F(0)]: [own('language', 8)], [F(1)]: [own('outside', 3)] }), a = audit(s, D); assert.equal(a.items.find((i) => i.id === 'language').status, 'over'); assert.equal(a.items.find((i) => i.id === 'outside').have + a.items.find((i) => i.id === 'outside').planned, 11);
  assert.equal(a.items[0].have + a.items[0].planned, 17 + 9); assert.equal(a.items[0].lost, 2, 'what the terms show and the degree does not count'); assert.equal(cleanPlan(s.plan)[F(0)][0].kind, 'language'); assert.equal(item(me({}), 'language'), undefined);
});
test('the total says how many units are over a limit, so that the terms add up to it', () => {
  const s = me({ [F(1)]: [own('student', 7), own('research', 3)] }), u = item(s, 'units'), terms = [F(1)].reduce((n, t) => n + totalUnits(effectiveTerm(s, t, D).entries, t, D), 17); assert.equal(u.have + u.planned + u.lost, terms); assert.equal(u.lost, 2);
});
test('the 64 and the 51 units stand in the list only when the plan could miss them', () => {
  const big = D.groups.find((g) => g.off?.length && resolve({ g: g.id }, F(1), D).gm === 1 && !resolve({ g: g.id }, F(1), D).req.length && resolve({ g: g.id }, F(1), D).u === 4).id, class_ = (...t) => Object.fromEntries(t.map((x) => [x, [{ g: big }]])), at = (s, id) => reqsView(s, D).left.find((i) => i.id === id);
  const calm = me({ [S(-1)]: [{ g: big }], [F(0)]: [{ g: big }] }); assert.equal(at(calm, 'graded'), undefined); assert.equal(at(calm, 'classroom'), undefined);
  const risky = me({ ...class_(S(-1)), [F(0)]: [own('outside', 12)], [F(1)]: [own('research', 6)], [S(1)]: [own('student', 5)] }), i = at(risky, 'classroom'); assert.match(missing(i), /^\d+ more units, which is \d+ beyond your 83$/);
  const v = reqsView(risky, D); assert.ok(!v.totals.some((x) => x.id === 'classroom'), 'in one place only');
  assert.equal(at(me({ [F(0)]: [own('outside', 12)], [F(1)]: [own('research', 6)], [S(1)]: [own('student', 5)] }), 'classroom'), undefined, 'a finished term without courses: no claim');
});
test('a clinic that the catalog does not list as experiential says so behind the requirement', () => {
  const g = D.groups.find((x) => x.off?.length && /clinic/i.test(x.title) && !x.off.some((o) => o.req.includes('exp') || o.pair)); if (!g) return;
  const c = item(me({ [F(1)]: [{ g: g.id }] }), 'exp').courses.find((x) => !x.on); assert.match(c.why, /Does not count as experiential, by the catalog/);
});
test('own work takes units on the schedule as in My plan', () => {
  const o = { u: 3, title: 'A', t: D.next, crn: '1', m: [], req: [] }, l = [1, 2, 3].map((k) => ({ ...o, crn: String(k) })), t = totals(l, [own('research', 3), { g: 'x', crn: '1', u: 3 }]); assert.deepEqual([t.lo, t.hi, t.count], [12, 12, 3]); assert.equal(unitLine(t).join(''), '12 units in 3 classes and other work'); assert.equal(unitLine(totals(l)).join(''), '9 units of at least 12');
});
test('every course that a search for a paper leaves out has a reason', () => {
  for (const g of D.groups) if (g.off?.length) for (const need of ['saw', 'sp', 'pr', 'exp', 'ccc', 'crim', 'graded', 'classroom', ...(g.off.at(-1).req.includes('first') ? [''] : [])]) { const why = whyNot(g, resolve({ g: g.id }, D.next, D), need); assert.ok(why && !/undefined/.test(why), `${g.id} ${need}: ${why}`); }
  const supreme = D.groups.find((g) => g.title === 'Supreme Court Advocacy Clinic'); if (supreme) assert.equal(whyNot(supreme, resolve({ g: supreme.id }, D.next, D), 'sp'), 'Not open for this paper', 'the catalog rules it out');
});
test('in a search a clinic and its advanced version are two lines', () => {
  const l = D.groups.filter((g) => /immigrant rights clinic/i.test(g.title)), t = lines(l, D, { keepAdvanced: true }); assert.ok(t.some((v) => v.adv) && t.some((v) => !v.adv)); assert.ok(!lines(l, D).some((v) => v.adv));
});
test('a small class comes before a large one for a paper', () => {
  const g = (n) => ({ id: 'a' + n, title: 'A', off: [{ id: `202503-z${n}`, t: '202503', crn: 'z' + n, g: 'a' + n, title: 'A', req: [], prof: [] }] }); useSizes({ 202503: { z1: [9, 0], z2: [25, 0], z3: [90, 0] }, 202603: { z9: [5, 0] } });
  assert.deepEqual([1, 2, 3, 4].map((n) => roomy(g(n), '', D)), [0, 1, 2, 1], 'not known: in the middle'); useSizes(null);
});
test('research counts as graded only when the student says so, a Supervised Analytic Writing paper always, and two supervisors are not one', () => {
  const at = (x) => resolve(own('research', 3, x), F(1), D); assert.deepEqual([at().gm, at({ gr: 'g' }).gm, at({ gr: 'cf' }).gm, at({ tag: 'saw' }).gm], [0, 1, 3, 1]); assert.match(at().mix, /^Not marked/); assert.equal(at({ gr: 'cf' }).mix, undefined);
  assert.equal(cleanPlan({ [F(1)]: [own('research', 3, { gr: 'cf' })] })[F(1)][0].gr, 'cf'); assert.equal(cleanPlan({ [F(1)]: [own('research', 3, { gr: 'x' })] })[F(1)][0].gr, undefined);
  const two = (a, b) => audit(me({ [F(1)]: [own('research', 3, a), own('research', 3, { ...b, custom: 'Other' })] }), D).terms.find((t) => t.code === F(1)).warnings.join(); assert.match(two({ prof: 'Ann Bell' }, { prof: 'ann bell ' }), /one professor/); assert.match(two({ prof: 'Ann Bell' }, {}), /one professor/); assert.doesNotMatch(two({ prof: 'Ann Bell' }, { prof: 'Cy Dee' }), /one professor/);
});
