import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { indexCore } from '../../site/js/lib/data.js';
import { blank } from '../../site/js/lib/store.js';
import { relate } from '../../scripts/relations.mjs';
import { howIn } from '../../site/js/lib/filters.js';
import { accessOf, dependsOn } from '../../site/js/lib/requirements.js';
import { missingPre, preNote, missingPair, repeatOf, siblingOf, sameIn, sameWords, needWords } from '../../site/js/lib/relations.js';

const read = (f) => JSON.parse(readFileSync(new URL('../fixtures/' + f, import.meta.url), 'utf8'));
const core = read('core.json'), desc = new Map(); for (const t of core.terms) for (const [c, d] of Object.entries(read(`desc-${t.code}.json`))) desc.set(`${t.code}-${c}`, d);
relate(core.groups, core.offerings, desc); const D = indexCore(core), g = (id) => D.group.get(id), sec = (id, t) => g(id).off.find((o) => !t || o.t === t);

test('stated prerequisites are found, and denials, preferences and advice are not', () => {
  assert.deepEqual(g('corporate-taxation').pre, ['federal-income-taxation']);
  assert.deepEqual(g('federal-criminal-law').pre, ['criminal-law-and-administration']);
  for (const id of ['federal-income-taxation', 'antitrust', 'land-use', 'criminal-procedure-adjudication', 'federal-income-taxation-business-and-finance-basics', 'housing-connecticut-developing-healthy-and-sustainable-neighborhoods']) if (g(id)) assert.equal(g(id).pre, undefined, id);
});
test('relations point at real courses, never at themselves', () => {
  for (const x of D.groups) for (const y of [...(x.pre ?? []), ...(x.rec ?? []), x.base].filter(Boolean)) { assert.ok(D.group.has(y), y); assert.notEqual(y, x.id); }
  for (const o of D.offerings) for (const c of o.pair ?? []) { assert.ok(D.offering.has(`${o.t}-${c}`)); assert.notEqual(c, o.crn); }
});
test('every advanced clinic has its first clinic, except the one that has none', () => {
  const none = D.groups.filter((x) => /^advanced/i.test(x.title) && x.off.at(-1).en === 'clinic' && !x.base).map((x) => x.id);
  assert.deepEqual(none, ['advanced-appellate-litigation-project']);
});
test('a prerequisite has to be in an earlier term, and either half of a clinic counts', () => {
  const o = sec('corporate-taxation', '202701'), s = blank(), ids = () => missingPre(o, s, D).map((x) => x.id);
  assert.deepEqual(ids(), ['federal-income-taxation']); s.plan['202701'] = [{ g: 'federal-income-taxation' }]; assert.equal(ids().length, 1);
  s.plan['202603'] = [{ g: 'federal-income-taxation' }]; assert.equal(ids().length, 0);
  const a = sec('advanced-veterans-legal-services-clinic-seminar', '202701'), v = blank(); assert.equal(missingPre(a, v, D).length, 1);
  v.plan['202603'] = [{ g: 'veterans-legal-services-clinic-fieldwork' }]; assert.equal(missingPre(a, v, D).length, 0);
});
test('seminar and fieldwork go together; an advanced seminar accepts any fieldwork track', () => {
  const a = sec('veterans-legal-services-clinic-seminar', '202701'), b = sec('veterans-legal-services-clinic-fieldwork', '202701');
  assert.deepEqual(missingPair(a, [a.crn], D).map((x) => x.crn), [b.crn]); assert.deepEqual(missingPair(b, [b], D).map((x) => x.crn), [a.crn]); assert.equal(missingPair(a, [a.crn, b.crn], D).length, 0);
  const s = sec('advanced-veterans-legal-services-clinic-seminar', '202701'), alt = missingPair(s, [], D); assert.equal(alt.length, 2); assert.equal(missingPair(s, [alt[1]], D).length, 0); assert.equal(missingPair(alt[0], [], D).length, 0);
});
test('repeats, siblings and yearlong courses', () => {
  const s = blank(); s.plan['202603'] = [{ g: 'evidence' }, { g: 'employment-and-labor-law' }];
  assert.equal(repeatOf(sec('evidence', '202701') ?? { g: 'evidence', t: '202701', title: 'Evidence' }, s, D), '202603');
  const e = sec('employment-and-labor-law', '202701'); assert.equal(e.yl, 1); assert.equal(repeatOf(e, s, D), null);
  assert.equal(siblingOf('us-international-taxation', ['international-taxation'], D), 'international-taxation'); assert.equal(siblingOf('evidence', ['antitrust'], D), null);
});
test('a course that the catalog treats as one already taken is known everywhere, and nothing else is', () => {
  const s = { ...blank(), profile: { start: '202603', grad: '202905' } }, T = 'torts-and-regulation', C = 'criminal-law-and-administration', at = (g, t) => repeatOf({ g, t }, s, D);
  assert.deepEqual(sameIn(T, s, D), { g: 'torts-and-regulation-i', t: '202603' }, 'the assigned first term counts before the student has listed it');
  s.plan['202603'] = [{ g: 'torts-and-regulation-i' }, { g: 'constitutional-law-i' }, { g: 'contracts-i' }]; assert.equal(at(T, '202703'), '202603'); assert.equal(sameWords(T, s, D), 'You took Torts and Regulation I in Fall 2026'); assert.match(needWords(g(T), s, D), /^You took .* meets the same requirement$/);
  for (const id of ['advanced-constitutional-law', 'advanced-contracts', 'constitutional-torts', 'property', C]) assert.equal(sameIn(id, s, D), null, id);
  s.plan['202703'] = [{ g: C }]; assert.equal(sameWords('inside-out-criminal-law', s, D), 'Criminal Law and Administration is in your plan for Fall 2027'); assert.equal(at('inside-out-criminal-law', '202801'), '202703'); assert.equal(at('inside-out-criminal-law', '202701'), null, 'earlier, it is the other one that repeats');
  s.plan['202603'].push({ g: 'legislation' }); assert.equal(at('statutory-interpretation-in-the-regulatory-state', '202701'), '202603'); assert.equal(at('theories-of-statutory-interpretation-seminar', '202701'), null);
  assert.equal(siblingOf('inside-out-criminal-law', [C], D), C, 'the builder does not add it either'); assert.equal(needWords(g(T), blank(), D), 'Meets the same requirement as Torts and Regulation\u00a0I');
  const old = { ...blank(), profile: { start: '202403', grad: '202705' } }; assert.equal(sameIn(T, old, D), null, 'that class took either one, and only the student knows which');
  assert.deepEqual(D.groups.filter((x) => needWords(x, blank(), D)).map((x) => x.id).sort(), ['inside-out-criminal-law', T]);
});

test('every prerequisite in a description is known, or the sentence denies one', () => { // all terms, the latest text of each course. A new wording fails here or is printed by `node scripts/relations.mjs unread`
  const plain = (t) => t.replace(/<[^>]+>/g, ' ').replace(/&nbsp;/g, ' ').replace(/\s+/g, ' '), ASKS = /pre-?requisites?\b|must (?:either )?have (?:previously )?(?:taken|completed)|(?:prior|previous) course in [^.]* is required|background in [^.]* is required|will be assumed/i, NO = /\b(no|not|nor|without|neither)\b[^.]*(pre-?requisite|required)|pre-?requisite[^.]*\bnot\b|Negotiation is essential|for raising long-term debt|have to have prerequisite/i;
  let n = 0; for (const x of D.groups) for (const o of x.off.filter((y) => y.t === x.off.at(-1).t)) for (const l of plain(desc.get(o.id) ?? '').split(/(?<=[.;!?])\s+(?=[A-Z(])/)) if (ASKS.test(l) && !(NO.test(l) && !/will be assumed/.test(l))) { n++; assert.ok(x.pre || x.know || x.rec || x.base, `${x.title}: ${l}`); } assert.ok(n > 25, n);
  for (const [id, f, v] of [['entrepreneurship-and-innovation-clinic-seminar', 'near', 1], ['corporate-litigation-seminar', 'pre', ['business-organizations']], ['negotiating-and-drafting-secured-transactions', 'pre', ['secured-transactions']], ['advanced-immigration-topics-and-litigation-seminar', 'pre', ['immigration-law']], ['global-financial-crisis', 'know', 'introductory economics'], ['burden-of-proof-appreciating-and-understanding-evidence-in-a-seemingly-post-truth-world', 'rec', ['evidence']]]) if (g(id)) assert.deepEqual(g(id)[f], v, id);
});
test('a 1L who still needs Criminal Law is not taken to have it, and one who has it hears nothing', () => {
  const W = sec('white-collar-criminal-defense-critical-issues-and-strategies', '202701'), s = (start, more = {}) => ({ ...blank(), profile: { ...blank().profile, start, ...more } }), note = (x) => preNote(W, x, D);
  assert.match(note(s('202603')), /^Usually needs Criminal Law and Administration or Criminal Procedure first$/); assert.match(note(s('202403')), /^Usually needs/, 'in Fall 2024 only the student knows'); assert.match(note(s('202503', { transfer: true })), /^Usually needs/);
  assert.equal(note(s('202303')), '', 'the school gave it in the first term'); assert.equal(note(s('202603', { credit: { crim: true } })), ''); for (const x of ['criminal-law-and-administration', 'inside-out-criminal-law', 'criminal-procedure-investigation']) assert.equal(note({ ...s('202503'), plan: { 202601: [{ g: x }] } }), '', x);
});
test('what may be taken in the same term, what is only advised, and what is no course of ours', () => {
  const E = sec('entrepreneurship-and-innovation-clinic-seminar', '202701'), s = blank(); assert.equal(preNote(E, s, D), 'Usually needs Business Organizations, Intellectual Property, or Copyright Law before or in the same term');
  s.plan['202701'] = [{ g: 'business-organizations' }]; assert.equal(preNote(E, s, D), ''); const B = sec('burden-of-proof-appreciating-and-understanding-evidence-in-a-seemingly-post-truth-world', '202701');
  assert.equal(preNote(B, s, D), 'Evidence first is advised, not required'); assert.equal(missingPre(B, s, D).length, 0); s.plan['202603'] = [{ g: 'evidence' }]; assert.equal(preNote(B, s, D), ''); assert.equal(preNote({ g: 'global-financial-crisis', t: '202703' }, s, D), 'Usually needs introductory economics first');
});
test('My plan says of a clinic what its panel says', () => {
  let n = 0; for (const x of D.groups) { const o = x.off.at(-1); if (o.en !== 'clinic') continue; const how = howIn(desc.get(o.id)); assert.equal(x.how, /^Needs/.test(how) ? how : undefined, x.id); if (x.how && !x.early) { assert.equal(accessOf(x, 'clinic'), how); n++; } } assert.ok(n > 60);
  const s = blank(); s.profile = { start: '202603', grad: '202901', joint: false, away: [] }; assert.equal(dependsOn({ g: 'veterans-legal-services-clinic-seminar' }, '202801', s, D).text, 'Needs the professor’s permission and an application');
});

test('"The" before one half of a clinic does not part its seminar from its fieldwork', () => {
  const c = read('core.json'); relate(c.groups, c.offerings, desc); const t = c.terms.at(-1).code, f = c.offerings.find((o) => o.t === t && /clinic.*fieldwork/i.test(o.title) && o.pair); assert.ok(f);
  const was = f.pair; for (const x of [...c.groups, ...c.offerings]) if ((x.id === f.g || x.g === f.g) && x.title) x.title = '[The] ' + x.title; for (const o of c.offerings) delete o.pair; for (const g of c.groups) delete g.pair;
  relate(c.groups, c.offerings, desc); assert.deepEqual(c.offerings.find((o) => o.t === t && o.crn === f.crn).pair, was);
});
