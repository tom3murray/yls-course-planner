// What My plan says beside a planned course: exam or paper, two courses at one time, a repeat, and what a change opens again. Courses come from the real record.
import test from 'node:test'; import assert from 'node:assert/strict'; import { readFileSync } from 'node:fs';
import { indexCore } from '../../site/js/lib/data.js'; import { AGAIN, blank } from '../../site/js/lib/store.js'; import * as P from '../../site/js/lib/planops.js';
import { audit, paperRecord } from '../../site/js/lib/requirements.js'; import { workFor, worksOfTerm } from '../../site/js/lib/usual.js'; import { cardNotes, metTogether, oneNote, shownNotes } from '../../site/js/lib/plannotes.js';
import { doubt } from '../../site/js/components/addplan.js'; import { seatsOf, usualOf } from '../../site/js/components/coursepane.js'; import { useSizes } from '../../site/js/lib/sizes.js'; import { reopened, reqsView } from '../../site/js/components/reqs.js'; import { ruleOf } from '../../site/js/lib/rules.js';
const D = indexCore(JSON.parse(readFileSync(new URL('../../site/data/core.json', import.meta.url)))), CRIM = 'criminal-law-and-administration', PR = 'professional-responsibility', season = (t) => (t.endsWith('03') ? 'fall' : 'spring');
const later = [1, 2, 3, 4].map((n) => P.addTerms(D.next, n)), me = (plan) => { const s = blank(); Object.assign(s.profile, { start: '202603', grad: '202901' }); s.plan = { 202603: P.prefill(D, '202603'), ...plan }; return s; };

test('a paper is judged by the semester and by who is expected then, not by a class of other years', () => {
  const at = (term, prof, g = PR) => paperRecord(g, 'sp', D, { term, prof }).v;
  assert.equal(at('202703'), 'no', 'Katz asks for a paper, and is not expected in fall'); assert.equal(at('202703', 'Joette Katz'), 'yes'); assert.equal(at('202801', 'Joette Katz'), 'yes');
  assert.equal(at('202801', undefined, CRIM), 'no', 'Kahan gives an exam'); assert.equal(at('202801', 'Monica Bell', CRIM), 'yes');
});
test('the exams and papers of a term are the sum of its cards', () => {
  for (const t of later) { let lo = 0, hi = 0, papers = 0; const l = D.groups.filter((g) => g.off.some((o) => season(o.t) === season(t))).slice(0, 60).map((g) => ({ g: g.id })); for (const e of l) { const w = workFor(D.group.get(e.g), D, { term: t }); assert.ok(w.lo <= w.hi && w.hi <= 1, e.g); assert.equal(w.hi > 0, /exam/.test(w.text), e.g); lo += w.lo; hi += w.hi; papers += +(/paper/.test(w.text) && (!w.hi || !!w.lo)); }
    assert.equal(worksOfTerm(l, t, D), [lo && `${lo} exam${lo === 1 ? '' : 's'}`, hi > lo && `${hi - lo} exam or paper`, papers && `${papers} paper${papers === 1 ? '' : 's'}`].filter(Boolean).join(', ')); }
  assert.equal(worksOfTerm([{ custom: 'Research with Witt', kind: 'research', u: 3, tag: 'saw' }, { custom: 'Moot court', kind: 'student', u: 1 }], '202703', D), '1 paper', 'a paper without a class is work too');
  assert.equal(worksOfTerm([], '202703', D), ''); assert.equal(worksOfTerm([{ g: PR }, { g: CRIM }], '202703', D), '2 exams'); assert.equal(worksOfTerm([{ g: CRIM, prof: 'Monica Bell' }], '202703', D), '1 exam, 1 paper');
});
test('two courses that met at one time: the later card says so, in later terms only, and only when every class of both overlaps', () => {
  const l = [{ g: PR }, { g: CRIM }], s = me({ 202703: l }); assert.equal(metTogether(l[0], '202703', l, D), null); assert.equal(metTogether(l[1], '202703', l, D).short, 'Same time as Professional Responsibility in Fall 2026');
  assert.ok(shownNotes(l[1], '202703', s, D).some((n) => n.clash && /^Same time as/.test(n.text))); assert.equal(metTogether(l[1], D.next, l, D), null, 'next semester has real times');
  let said = 0, l2 = D.groups.filter((g) => g.off.some((o) => o.t === '202603' && o.m?.length)).slice(0, 70);
  const over = (a, b) => a.m.some((x) => b.m.some((y) => x[0] === y[0] && x[1] < y[2] && y[1] < x[2])), held = (g) => g.off.filter((o) => o.t === '202603');
  for (const a of l2) for (const b of l2) { if (a === b) continue; const pair = [{ g: a.id }, { g: b.id }], m = metTogether(pair[1], '202703', pair, D); if (!m) continue; said++; assert.ok(held(a).some((x) => x.m?.length && held(b).some((y) => y.m?.length && over(x, y))), `${a.id}, ${b.id}`); }
  assert.ok(said > 50, String(said));
});
test('a workshop taken twice is a repeat, as the record has no word that it earns units again; a reading group is not', () => {
  const lim = D.groups.find((g) => /Liman Workshop/.test(g.title)).id, s = me({ 202801: [{ g: lim }], 202901: [{ g: lim }] }); assert.ok(shownNotes(s.plan[202901][0], '202901', s, D).length); assert.equal(AGAIN.test('Liman Workshop'), false); assert.ok(AGAIN.test('Reading Group: Fashion Law'));
});
test('when a new course makes another one change sides, the message names that course and what is open again', () => {
  const corp = { g: 'corporate-litigation-seminar', u: 3 }, neg = { g: 'negotiating-professionally' }, v = (plan) => reqsView(me(plan), D).items, one = v({ 202703: [corp] }), two = v({ 202703: [corp], 202801: [neg] });
  assert.equal(reopened(one, two), 'Corporate Litigation now counts for experiential units, so professional responsibility needs another course.'); assert.equal(reopened(one, one), '');
});
test('the rule on graded units says how many credit/fail units are left: 66 less 51 less those planned', () => {
  const room = (plan) => { const a = audit(me(plan), D).items.find((i) => i.id === 'graded'); return [a.free, ruleOf(a).why]; }; assert.deepEqual(room({}), [15, 'Room for 15 more credit/fail units']);
  const fc = room({ 202703: [{ g: 'federal-courts' }] }); assert.equal(fc[0], 11, 'Amar grades it credit/fail'); assert.match(fc[1], /11 more/);
});
test('a card has one caution at most, the trouble with its place first, and My plan asks the same function', () => {
  const of = (g, t, x) => { const e = { g, ...x }; return cardNotes(e, t, me({ [t]: [e] }), D); }; let many = 0;
  for (const g of D.groups) for (const t of later) { const all = of(g.id, t), one = oneNote(all); many += all.length > 1; assert.equal(one.length, Math.min(1, all.length), g.id); if (all.some((n) => n.clash)) assert.ok(one[0].clash, g.id); }
  assert.ok(many > 50, String(many)); assert.match(readFileSync(new URL('../../site/js/views/plan.js', import.meta.url), 'utf8'), /flags = oneNote\(ns\)/);
  assert.deepEqual(shownNotes({ g: PR, tag: 'sp', prof: 'Joette Katz' }, '202801', me({}), D).map((n) => n.text), ['Substantial Paper, if the professor agrees'], 'a plan has two papers, so the card says which');
});
test('a course on Want to take that the window calls unlikely says so on its card', () => {
  let said = 0; const s = me({}); for (const g of D.groups) for (const season of ['fall', 'spring', 'either']) { const c = doubt(g, season, null, D, [], s, null), n = shownNotes({ g: g.id, season }, 'room', s, D); if (c?.level !== 'rare') continue; said++; assert.equal(`unlikely: ${n[0]?.text.toLowerCase()}`, c.short.toLowerCase(), `${g.id} ${season}`); }
  assert.ok(said > 50, String(said));
});
test('seats are called usual only where most classes had them, and never against the classes right above', () => {
  useSizes(JSON.parse(readFileSync(new URL('../../site/data/enrollment.json', import.meta.url)))); let said = 0;
  try { for (const g of D.groups) { const u = usualOf(g, D, true), l = g.off.map((o) => seatsOf(o, D)).filter(Boolean); if (u.seats) { said++; assert.ok(l.filter((x) => x === u.seats).length * 2 > l.length, `${g.id}: ${l}, usually ${u.seats}`); } else assert.doesNotMatch(u.text, /\d seats/, g.id); } } finally { useSizes(null); }
  assert.ok(said > 100, String(said));
});
