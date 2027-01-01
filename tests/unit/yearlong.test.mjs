// Yearlong courses, papers that depend on the professor, and units that follow the professor, on the real record.
import test from 'node:test'; import assert from 'node:assert/strict'; import { readFileSync } from 'node:fs';
import { indexCore } from '../../site/js/lib/data.js'; import * as P from '../../site/js/lib/planops.js'; import { edit } from '../../site/js/lib/nextterm.js'; import { blank } from '../../site/js/lib/store.js';
import { usualClass, startsIn } from '../../site/js/lib/regular.js'; import { audit, paperIn, paperRecord, wantedFor } from '../../site/js/lib/requirements.js'; import { linedUp } from '../../site/js/components/reqs.js'; import { papersIn } from '../../scripts/relations.mjs';
const D = indexCore(JSON.parse(readFileSync(new URL('../fixtures/core.json', import.meta.url)))), ELL = 'employment-and-labor-law', WIRAC = 'worker-and-immigrant-rights-advocacy-clinic-seminar', FIELD = 'worker-and-immigrant-rights-advocacy-fieldwork', SF = 'local-government-in-action-san-francisco-affirmative-litigation-project';
const F7 = '202703', S8 = '202801', F8 = '202803', S9 = '202901', mk = (plan = {}) => { const s = blank(); Object.assign(s.profile, { start: '202603', grad: S9 }); s.plan = structuredClone(plan); return s; };
const where = (s, g) => Object.keys(s.plan).filter((t) => s.plan[t].some((e) => e.g === g)).sort(), entry = (s, t, g) => s.plan[t].find((e) => e.g === g), run = (s, fn) => { P.together(D, fn, edit)(s); return s; };
const push = (t, g, x) => (s) => edit(s, t, D, (l) => { l.push({ g, ...x }); }), drop = (t, g) => (s) => edit(s, t, D, (l) => { l.splice(l.findIndex((e) => e.g === g), 1); }), both = (...f) => (s) => f.forEach((x) => x(s)), item = (s, id) => audit(s, D).items.find((i) => i.id === id);

test('a yearlong course takes both terms with the units of each, moves and leaves as one', () => {
  const s = run(mk(), push(F7, ELL)); assert.deepEqual(where(s, ELL), [F7, S8]); assert.deepEqual([F7, S8].map((t) => entry(s, t, ELL).u), [2, 2]);
  run(s, (x) => edit(x, F7, D, (l) => { l[0].u = 1; })); assert.equal(entry(s, S8, ELL).u, 3, 'the total stays 4'); run(s, (x) => edit(x, S8, D, (l) => { l[0].u = 1; })); assert.equal(entry(s, F7, ELL).u, 3);
  run(s, (x) => edit(x, F7, D, (l) => { l[0].tag = 'saw'; })); assert.equal(entry(s, S8, ELL).tag, 'saw'); assert.equal(item(s, 'saw').planned, 3); assert.equal(item(s, 'writingdeadline').end <= S8, true);
  run(s, both(drop(F7, ELL), push(F8, ELL, { u: 3, tag: 'saw' }))); assert.deepEqual(where(s, ELL), [F8, S9]); assert.equal(entry(s, S9, ELL).u, 1);
  run(s, both(drop(S9, ELL), push(S8, ELL))); assert.deepEqual(where(s, ELL), [F7, S8], 'its second term was moved, so its first goes along');
  run(s, drop(S8, ELL)); assert.deepEqual(where(s, ELL), []); for (const l of Object.values(s.plan)) for (const e of l) assert.ok(!('start' in e));
});
test('a start in the wrong semester, or with no second term, is said, and a plan from before is asked to add it', () => {
  const s = run(mk(), push(S8, ELL)), c = P.conflict(ELL, S8, null, D, [F7, F8], s); assert.deepEqual(where(s, ELL), [S8]); assert.deepEqual([c.level, c.short, c.better], ['year', 'Yearlong since 2025, starts in fall', F8]);
  const ok = run(mk(), push(F7, ELL)); assert.equal(P.conflict(ELL, S8, null, D, [], ok), null, 'the second term fits'); assert.equal(P.startOf(ok, ELL, S8, D), F7); assert.equal(P.conflict(ELL, 'spring', null, D, [], ok).short, 'Yearlong since 2025, starts in fall'); assert.equal(P.seasonFor(ELL, D), 'fall');
  const old = mk({ [F7]: [{ g: ELL }] }); assert.equal(P.lacksTerm(old, ELL, F7, D), S8); run(old, push(S8, ELL)); assert.deepEqual(where(old, ELL), [F7, S8]); assert.equal(P.lacksTerm(old, ELL, F7, D), null); assert.equal(entry(old, F7, ELL).u + entry(old, S8, ELL).u, 4);
  const lone = run(mk(), push(S9, SF)); assert.deepEqual(where(lone, SF), [S9]); assert.equal(P.conflict(SF, S9, null, D, [F7, S8, F8], lone).short, 'Takes two terms');
  assert.ok(!audit(ok, D).terms.some((t) => t.warnings.some((w) => /already have|listed twice/.test(w))));
});
test('a clinic of two halves and two terms goes as one, and starts where new students are taken', () => {
  const s = run(mk(), push(S8, WIRAC)); run(s, push(S8, FIELD)); for (const g of [WIRAC, FIELD]) assert.deepEqual(where(s, g), [S8, F8], g); assert.equal(P.conflict(WIRAC, F7, null, D, [], s).short, 'Starts in spring');
  run(s, both(drop(S8, WIRAC), push(D.next, WIRAC, { start: 1 }))); for (const g of [WIRAC, FIELD]) assert.deepEqual(where(s, g).filter((t) => t > D.next), [F7], g);
});
test('on the list a yearlong course counts both terms', () => {
  const s = mk(); s.interest[ELL] = 'want'; assert.equal(P.unitsOf({ g: ELL }, 'room', D).v, 4); const [[x]] = wantedFor(s, D, audit(s, D).items); assert.equal(x.u, 4); assert.ok(linedUp([[x, undefined]], { id: 'classroom' }).length);
});
test('every yearlong course in the catalog: both seasons judged, both terms held from every start, none left over after a removal', () => {
  const l = D.groups.filter((g) => g.yl); assert.ok(l.length > 12);
  for (const g of l) for (const t of [F7, S8, F8]) { const s = run(mk(), push(t, g.id)), fits = startsIn(g, t.endsWith('3') ? 'fall' : 'spring'); assert.deepEqual(where(s, g.id), fits ? [t, P.addTerms(t, 1)] : [t], g.id); assert.equal(P.conflict(g.id, t, null, D, [], s)?.level === 'year', !fits, g.id);
    if (fits && g.yl.u) assert.equal(where(s, g.id).reduce((n, x) => n + P.unitsOf(entry(s, x, g.id), x, D).v, 0), g.yl.u, g.id); run(s, drop(where(s, g.id).at(-1), g.id)); assert.deepEqual(where(s, g.id), [], g.id); }
});
test('a paper that only some professors give counts for sure with them, maybe without a name, and not with the others', () => {
  const A = 'antitrust', at = (prof) => item(mk({ [F7]: [{ g: A, tag: 'saw', ...(prof && { prof }) }] }), 'saw');
  let i = at('Fiona Scott Morton'); assert.deepEqual([i.status, i.word, i.planned], ['ontrack', undefined, 3]);
  i = at(); assert.equal(i.word, 'May count'); assert.match(i.text, /Paper only with Scott Morton/); assert.equal(i.courses[0].why, 'Paper only with Scott Morton');
  i = at('Alvin Klevorick'); assert.deepEqual([i.status, i.planned], ['short', 0]); assert.match(i.text, /^Antitrust does not count\./); assert.deepEqual(i.courses.map((c) => [c.on, c.why]), [[false, 'Exam only with Klevorick']]); assert.equal(item(mk({ [F7]: [{ g: A, tag: 'saw', prof: 'Alvin Klevorick' }] }), 'writingdeadline').status, 'short');
  assert.equal(item(mk({ [F7]: [{ g: A, tag: 'saw' }] }), 'writingdeadline').word, 'May count'); assert.equal(paperRecord('history-of-the-common-law', 'sp', D).short, 'Paper only with Brunstad');
});
test('every course and professor: the answer on a paper is what their classes say', () => {
  for (const g of D.groups) for (const id of ['saw', 'sp']) for (const prof of [undefined, ...new Set(g.off.flatMap((o) => o.prof))]) {
    const r = paperRecord(g.id, id, D, { prof, term: F7 }), his = g.off.filter((o) => !prof || o.prof.includes(prof)), all = his.map((o) => paperIn(o, id)).filter(Boolean), at = `${g.id}, ${prof}, ${id}: ${r.short}`;
    if (!all.length) assert.equal(r.v, '', at); else if (!all.includes('no')) assert.equal(r.v, 'yes', at); else if (all.every((x) => x === 'no')) assert.equal(r.v, 'no', at); else if (!prof) assert.ok(r.v, at);
    assert.doesNotMatch(r.short + r.long, /undefined|null|  |\.\./, at); if (['no', 'some'].includes(r.v)) assert.ok(r.short && r.long, at);
  }
  assert.deepEqual(papersIn(['Neither Substantial Paper nor Supervised Analytic Writing credit will be available through the seminar.']), { saw: 0, sp: 0 }); assert.deepEqual(papersIn(['Substantial Paper credit is available.']), { sp: 1 }); assert.deepEqual(papersIn(['Applicants should indicate writing to satisfy the SAW requirement.']), {});
});
test('units follow the professor hoped for when their classes agree, else the usual ones', () => {
  const u = (prof, t = F8) => P.unitsOf({ g: 'business-organizations', ...(prof && { prof }) }, t, D); assert.equal(u('Roberta Romano').v, 5); assert.equal(u().v, 4); assert.equal(u('John Morley').v, 4); assert.equal(u('Roberta Romano', D.next).v, 5);
  assert.equal(item(mk({ [F8]: [{ g: 'business-organizations', prof: 'Roberta Romano' }] }), 'units').planned, 5);
  for (const g of D.groups) for (const prof of new Set(g.off.flatMap((o) => o.prof))) {
    const mine = g.off.filter((o) => o.prof.includes(prof) && o.u != null && (!g.yl || o.yl)), kinds = new Set(mine.map((o) => `${o.u}-${o.u2}`)); if (kinds.size !== 1) continue; const x = usualClass(g, D, prof); assert.equal(`${x.u}-${x.u2}`, [...kinds][0], `${g.id}, ${prof}`);
  }
});
