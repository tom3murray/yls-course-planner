// Does a semester fit a course and the professor hoped for? Checked on every course in the real data against the offerings themselves, without the helpers of the site.
import test from 'node:test'; import assert from 'node:assert/strict'; import { readFileSync } from 'node:fs';
import { notIn } from '../../site/js/lib/record.js'; import { hopeable, lastTaught, teachesHere } from '../../site/js/lib/profhist.js'; import { indexCore } from '../../site/js/lib/data.js'; import * as P from '../../site/js/lib/planops.js'; import { whoIn } from '../../site/js/lib/usual.js'; import { useProfs } from '../../site/js/lib/format.js';
const D = indexCore(JSON.parse(readFileSync(new URL('../fixtures/core.json', import.meta.url)))), SIDES = ['fall', 'spring'], other = { fall: 'spring', spring: 'fall' };
const season = (t) => (t.endsWith('3') ? 'fall' : 'spring'),
  rec = (g) => { const was = D.groups.find((x) => x.id === g.was)?.off ?? []; return [...was.filter((o) => o.t < g.off[0].t), ...g.off].filter((o) => !o.none); }, // a divided class also ran while it was whole, and one that nobody took did not run
  ran = (g, s) => new Set(rec(g).filter((o) => season(o.t) === s).map((o) => o.t)).size;
const open = Array.from({ length: 5 }, (_, i) => P.addTerms(D.next, i + 1)), termsIn = (s) => open.filter((t) => season(t) === s);
// The course began after the last term of this season, so nothing is known about it there.
const untried = (g, s) => { const first = g.off.map((o) => o.t).concat(rec(g).map((o) => o.t)).sort()[0], all = D.terms.map((t) => t.code).sort(); return !!first && all.indexOf(first) >= 4 && !all.some((t) => season(t) === s && t >= first); };
const win = (s) => D.terms.map((t) => t.code).filter((t) => season(t) === s).sort().slice(-4), lost = (g, s) => !win(s).slice(-2).some((t) => rec(g).some((o) => o.t === t)) && !(win(s).filter((t) => rec(g).some((o) => o.t === t)).length > 2) && !untried(g, s); // three of four is most, whatever the last two say
const gid = (title) => D.groups.find((g) => g.title === title).id, at = (g, t, prof) => { const c = P.conflict(g, t, prof, D, open); return c && [c.level, c.short, c.better]; };


test('never a warning where the site itself puts a course, unless it has run in neither semester lately, nor for the professors it names there', () => {
  let asked = 0, named = 0;
  for (const g of D.groups) {
    const own = P.seasonFor(g.id, D), some = SIDES.some((s) => ran(g, s) && !lost(g, s));
    for (const s of SIDES) { if (some && !(g.yl && lost(g, s)) && (own === s || (own === 'either' && !lost(g, s)))) for (const t of [s, ...termsIn(s)]) { asked++; assert.equal(P.conflict(g.id, t, null, D, open), null, `${g.id} ${t}`); }
      for (const t of [s, ...termsIn(s)]) for (const x of whoIn(g, s, D)?.people ?? []) for (const n of x.names) { named++; assert.notEqual(P.conflict(g.id, t, n, D)?.level, 'prof', `${g.id}, ${t}, ${n}`); } }
  }
  assert.ok(asked > 700 && named > 1000, `${asked} ${named}`);
});
test('every course, both seasons: a warning whenever it ran in neither of the last two of that season, and never else; the better term is one in which it ran lately', () => {
  let n = 0;
  for (const g of D.groups) for (const s of SIDES) {
    if (g.yl) continue; // yearlong courses have rules of their own (yearlong.test.mjs)
    const c = P.conflict(g.id, s, null, D), at = `${g.id}, ${s}`; assert.equal(!!c, lost(g, s), at);
    for (const t of termsIn(s)) { const b = P.conflict(g.id, t, null, D, open), u = P.unsureIn(g.id, t, D); assert.equal(b?.short, c?.short, at); assert.ok(!b || !u, 'one warning, not two'); if (b?.better) { assert.equal(season(b.better), other[s], at); assert.equal(P.conflict(g.id, b.better, null, D), null, at); } }
    if (!c) continue; n++; assert.deepEqual([c.level, c.short], ['season', notIn(g.record[s])], at); const won = win(s).filter((t) => rec(g).some((o) => o.t === t)); for (const t of won) assert.ok(c.long.includes(t.slice(0, 4)), `${at}: ${c.long}`);
  }
  assert.ok(n > 300, String(n));
});
test('every professor of every course: a plain fact when they taught it in none of the last four of that season, never else, and the better term fits them', () => {
  let n = 0;
  for (const g of D.groups) for (const who of new Set(rec(g).flatMap((o) => o.prof))) for (const s of SIDES) for (const t of [s, ...termsIn(s)]) {
    if (!g.yl && untried(g, s)) { const c = P.conflict(g.id, t, who, D, open); assert.ok(!c || c.short.endsWith('has not taught at YLS lately'), g.id); continue; } // nobody has had the chance yet
    const c = P.conflict(g.id, t, who, D, open), at = `${g.id}, ${who}, ${t}`, mine = rec(g).filter((o) => o.prof.includes(who)).map((o) => o.t).sort(), left = !teachesHere(who, D), here = !left && mine.some((x) => win(s).includes(x));
    if (!['season', 'year'].includes(c?.level)) assert.equal(c?.level === 'prof', !here, at);
    if (c?.level === 'prof') { n++; assert.match(c.short, left ? / has not taught at YLS lately$/ : new RegExp(` has not taught it in a ${s} lately$`), at); assert.ok(c.long.includes(who) && (left ? c.long.includes(lastTaught(who, D).slice(0, 4)) : c.long.startsWith(who) && c.long.includes(mine.at(-1).slice(0, 4))), at); }
    if (c?.better) assert.equal(P.conflict(g.id, c.better, who, D), null, at);
  }
  assert.ok(n > 300, String(n));
});
test('one test of who still teaches here: nobody else is named by a window, a warning or the field for a hoped professor, and no placeholder is a person', () => {
  const gone = [], four = D.terms.map((t) => t.code).filter((t) => /0[13]$/.test(t)).slice(-4), taught = new Set(D.offerings.filter((o) => o.t >= four[0]).flatMap((o) => o.prof)); let left = 0; gone.push(...new Set(D.offerings.flatMap((o) => o.prof).filter((n) => !taught.has(n))));
  for (const who of D.offerings.flatMap((o) => o.prof)) { assert.equal(teachesHere(who, D), taught.has(who), who); if (!taught.has(who)) left++; }
  assert.ok(left > 50); for (const x of ['Staff', 'TBA', 'To be announced']) assert.equal(teachesHere(x, { ...D, lastTaught: null, offerings: [{ t: D.next, prof: [x] }] }), false, x);
  for (const g of D.groups) { for (const x of hopeable(g, D)) assert.ok(taught.has(x.name), `${g.id}, ${x.name}`); for (const s of SIDES) for (const t of [s, ...termsIn(s)]) for (const who of g.off.flatMap((o) => o.prof)) { const c = P.conflict(g.id, t, who, D); const m = c?.level === 'prof' && / it was taught by (.*)\.$/.exec(c.long); if (m) for (const n of gone) assert.ok(!m[1].includes(n), c.long); } }
});
test('the sentences: whole, without a gap, a doubled word or a name cut from a list without saying so', () => {
  for (const g of D.groups) for (const who of [null, ...new Set(g.off.flatMap((o) => o.prof))]) for (const t of ['fall', 'spring', D.next, ...open]) {
    const c = P.conflict(g.id, t, who, D, open), r = !who && /^\d/.test(t) && P.unsureIn(g.id, t, D); for (const x of [c, r]) if (x) { const at = `${g.id}, ${who}, ${t}: ${x.short} | ${x.long}`;
      assert.match(x.long, /^[A-Z].*\.$/, at); assert.doesNotMatch(x.short + ' ' + x.long, /undefined|null|NaN|  |\.\.|, ,|,\.| (\w+) \1 |\b1 (falls|springs)\b|\b1 others/, at); assert.ok(x.short.length < 60 && !x.short.endsWith('.'), at); }
    if (c?.level === 'no' && who && /not with/.test(c.long)) { const all = new Set(g.off.filter((o) => o.t === t).flatMap((o) => o.prof)); if (all.size > 3) assert.match(c.long, /and \d+ others, not with/); else for (const p of all) assert.ok(c.long.includes(p), c.long); }
  }
});
test('two professors of one course with the same last name are told apart, and a semester that the student has no more is not offered', () => {
  const o = (t, p) => ({ id: t + '-1', t, crn: '1', g: 'x', title: 'X', prof: [p], req: [], u: 3 }), core = { terms: ['202303', '202401', '202403', '202501', '202503', '202601', '202603', '202701'].map((code) => ({ code })), next: '202701', groups: [{ id: 'x', title: 'X' }],
    offerings: ['202303', '202403', '202503', '202603'].map((t) => o(t, 'George Priest')).concat(['202401', '202501', '202601', '202701'].map((t) => o(t, 'Claire Priest'))), profs: [{ id: 'g', name: 'George Priest' }, { id: 'c', name: 'Claire Priest' }] }, T = indexCore(core); useProfs(T.profs);
  assert.equal(P.conflict('x', '202703', 'Claire Priest', T).short, 'Claire Priest has not taught it in a fall lately'); assert.equal(P.conflict('x', '202703', 'Claire Priest', T, ['202703', '202803']).better, null); assert.equal(P.conflict('x', '202703', 'Claire Priest', T, ['202703', '202801']).better, '202801');
  assert.equal(P.conflict('x', 'spring', 'George Priest', T).better, 'fall'); assert.equal(P.conflict('x', 'spring', 'George Priest', T, ['202801']).better, null, 'no fall is left'); assert.equal(P.conflict('x', 'fall', 'Claire Priest', T, ['202703']).better, 'spring', 'next semester is a spring');
  for (const k of ['either', 'room', '', null, undefined, '202603', '202702']) assert.equal(P.conflict('x', k, 'Claire Priest', T), null, String(k)); for (const g of D.groups) assert.equal(P.unsureIn(g.id, 'room', D), null);
});
test('next semester: only what the catalog says', () => {
  for (const g of D.groups) { const here = g.off.filter((o) => o.t === D.next), c = P.conflict(g.id, D.next, null, D); assert.equal(c?.level ?? null, !here.length ? 'no' : g.yl?.from === other[season(D.next)] ? 'year' : null, g.id); if (!c) for (const o of here) for (const p of o.prof) assert.equal(P.conflict(g.id, D.next, p, D), null, g.id); }
});
test('real courses', { skip: D.next !== '202701' && 'written for Spring 2027' }, () => {
  assert.deepEqual(at(gid('Evidence'), '202703', 'Stephen Carter'), ['prof', 'Carter has not taught it in a fall lately', '202801']); assert.equal(at(gid('Evidence'), '202703'), null); assert.equal(at(gid('Evidence'), '202801', 'Stephen Carter'), null);
  assert.match(P.conflict(gid('Evidence'), '202703', 'Stephen Carter', D).long, /^Stephen Carter taught it in Spring 2024, Spring 2025, Spring 2026 and Spring 2027\. In fall it was taught by Kahan and Shechtman\.$/);
  assert.deepEqual(at(gid('Criminal Law and Administration'), '202703', 'Dan Kahan'), null); assert.equal(at(gid('Advanced Housing Clinic Fieldwork: Eviction Defense'), '202703'), null);
  assert.deepEqual(at(gid('Federal Courts'), '202801'), null); assert.equal(at(gid('Federal Courts'), '202703'), null);
});
