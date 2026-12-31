import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { makeSearch } from '../../site/js/lib/search.js';
import { indexCore } from '../../site/js/lib/data.js';

// A frozen copy: a new term in the live data must never fail a unit test.
const D = indexCore(JSON.parse(await readFile(new URL('../fixtures/core.json', import.meta.url))));
const S = makeSearch(D);
const top = (q, n = 3) => S.groups(q).slice(0, n).map((g) => g.title);

test('empty queries return null and nonsense returns nothing', () => {
  for (const q of ['', '  ', '!!']) assert.equal(S.groups(q), null);
  assert.equal(S.offerings(D.next, ''), null);
  assert.equal(S.profs(''), null);
  assert.deepEqual(S.groups('zzqxv'), []);
});

test('student shorthand finds the course first', () => {
  const cases = {
    'crim pro': /^Criminal Procedure/, 'crim law': /^Criminal Law/, 'biz orgs': /^Business Organizations$/, bizorg: /^Business Organizations$/,
    corporations: /^Business Organizations$/, admin: /^Administrative Law$/, 'con law': /Constitutional Law/, 'fed courts': /^Federal Courts/,
    'fed income tax': /^Federal Income Tax/, tax: /Tax/, IP: /^Intellectual Property/, 'T&E': /Trusts and Estates|Estate and Gift/, PR: /^Professional Responsibility$/,
    'prof resp': /^Professional Responsibility$/, ethics: /Professional Responsibility|Ethic/, evidence: /^Evidence$/, 'civ pro': /^Procedure I$/,
    'stat interp': /Statutory Interpretation/, antitrust: /^Antitrust$/, natsec: /National Security|NatlSecurity|Nat'lSecurity/, SCOTUS: /Supreme Court/,
    mfia: /^Media Freedom/, wirac: /Worker and Immigrant Rights/,
  };
  for (const [q, re] of Object.entries(cases)) assert.match(top(q, 1)[0] ?? '(nothing)', re, q);
});

test('topics in plain words find the titles that stand for them', () => {
  for (const [q, re] of Object.entries({ 'death penalty': /^Capital Punishment/, 'death pen': /^Capital Punishment/, startup: /^Entrepreneurship/, AI: /\bAI\b|Artificial Intelligence/, voting: /Election|Democracy/, taxes: /Tax/, healthcare: /Health/, asylum: /Refugee|Immigra/, prison: /Prison|Incarcerat/, wills: /Estate/, police: /Polic|Investigation/ })) assert.match(top(q, 1)[0] ?? '(nothing)', re, q);
  assert.ok(!S.groups('AI').some((g) => /\baid\b/i.test(g.title)), 'only the whole word');
});
test('a professor: who it is, then what they teach now, then the most recent', () => {
  const o = D.byTerm.get(D.next).find((x) => x.prof.length === 1 && D.profs.find((p) => p.name === x.prof[0]).off.some((y) => y.t < D.next && y.g !== x.g)), who = S.people(o.prof[0]); assert.deepEqual(who, [o.prof[0]]);
  const t = S.groups(o.prof[0]).map((g) => S.taughtIn(g, who)); assert.equal(t[0], D.next); assert.deepEqual(t, [...t].sort().reverse());
  for (const q of ['law', 'evidence', 'tax', 'property', '']) assert.deepEqual(S.people(q), [], q);
});
test('descriptions are read only for words that few titles have', () => {
  assert.equal(S.wantsDesc('insanity defense'), true); for (const q of ['law', 'crim pro', 'IP', '20188', '']) assert.equal(S.wantsDesc(q), false, q);
});

test('prefixes, typos, accents, several words, professor and numbers', () => {
  assert.equal(top('busin organ')[0], 'Business Organizations');
  assert.equal(top('evidnece')[0], 'Evidence');
  assert.equal(top('administratve law')[0], 'Administrative Law');
  assert.equal(top('Évidence')[0], 'Evidence');
  const o = D.byTerm.get(D.next).find((x) => x.prof.length);
  const last = o.prof[0].split(' ').at(-1);
  assert.ok(S.offerings(D.next, `${o.title} ${last}`).includes(o));
  assert.ok(S.offerings(D.next, o.crn).includes(o));
  assert.ok(S.offerings(D.next, o.num).includes(o));
  assert.ok(S.profs(last.slice(0, 4)).some((p) => p.name === o.prof[0]));
  assert.ok(S.offerings(D.next, o.title).every((x) => x.t === D.next));
});

test('each keystroke is fast', () => {
  const S2 = makeSearch(D);
  S2.groups('a'); S2.offerings(D.next, 'a'); S2.profs('a');
  let n = 0, total = 0, worst = 0;
  for (const q of ['crim pro', 'business organizations', 'administratve', 'federal income tax', 'gluck', 'constitutionl law']) {
    for (let i = 1; i <= q.length; i++) for (const run of [(s) => S2.groups(s), (s) => S2.offerings(D.next, s), (s) => S2.profs(s)]) {
      const t = performance.now(); run(q.slice(0, i)); const d = performance.now() - t;
      n++; total += d; worst = Math.max(worst, d);
    }
  }
  assert.ok(total / n < 5, `mean ${(total / n).toFixed(2)} ms`);
  assert.ok(worst < 40, `worst ${worst.toFixed(1)} ms`); // generous: shared CI machines stall
  console.log(`search per keystroke: mean ${(total / n).toFixed(2)} ms, worst ${worst.toFixed(1)} ms`);
});
test('a pasted page does not freeze the search', () => {
  const text = Array.from({ length: 4000 }, (_, i) => 'constitutionz' + i.toString(36)).join(' '), t0 = performance.now(); S.offerings(D.next, text); S.groups(text); S.profs(text); assert.ok(performance.now() - t0 < 500, `${performance.now() - t0} ms`);
});
test('a course that no longer runs comes after the current ones, also when the search is its whole title', () => {
  const old = (id, title) => ({ id, title, offered: [], off: [{ t: '200501', prof: ['Ann Old'], num: '1' }] }), E = makeSearch({ ...D, groups: [old('old-1', 'Criminal Procedure'), old('old-2', 'Tax Policy'), old('old-3', 'Trial Practice'), ...D.groups] }), at = (q) => E.groups(q);
  for (const q of ['criminal procedure', 'crim pro']) { const l = at(q), i = l.findIndex((g) => g.id === 'old-1'); assert.match(l[0].title, /^Criminal Procedure: /); assert.ok(i > 1 && l.slice(0, i).every((g) => g.offered.length) && l.slice(i).every((g) => !g.offered.length), q); }
  assert.ok(at('tax').findIndex((g) => g.id === 'old-2') > 3); assert.equal(at('tax policy').at(-1).id, 'old-2');
});

test('the first search on a page finds the same as any later one, whichever list is asked first', () => {
  const term = D.next, want = makeSearch(D); want.groups('evidence'); want.profs('carter'); want.offerings(term, 'evidence');
  for (const q of ['evidence', 'carter', 'jurispru', 'evidance']) for (const first of ['people', 'profs', 'groups']) {
    const s = makeSearch(D); s[first](q); assert.deepEqual(s.offerings(term, q).map((o) => o.id), want.offerings(term, q).map((o) => o.id), `${first} ${q}`);
  }
});
test('what students type: slips in nicknames, clinic initials, first names people go by', () => {
  const cases = {
    'M&A': /Merger/, 'm&': /Merger/, imigration: /Immigra/, 'imigration clinic': /Immigrant.*Clinic/, asylm: /Refugee|Immigra/, 'death penelty': /^Capital Punishment/, divorse: /^Family Law/,
    irap: /^International Refugee Assistance Project/, 'irap clinic': /^International Refugee Assistance Project/, 'trial ad': /^Trial Practice$/, 'trial advocacy': /^Trial Practice$/,
    'natl security': /National Security/, "nat'l security": /National Security/, 'fed ct': /^Federal Courts$/, 'sup ct': /Supreme Court/, '1st amendment': /^First Amendment/, 'con law 2': /Constitutional Law/,
    wills: /^Wills|Trusts and Estates/, rolc: /^Rule of Law Clinic/, mhjc: /^Mental Health Justice Clinic/, grjc: /^Gender and Reproductive Justice Clinic/, scac: /^Supreme Court Advocacy Clinic/,
    corporatons: /^Business Organizations$/, 'bussiness orgs': /^Business Organizations$/, whitecollar: /^White Collar/, 'ch 11': /^Bankruptcy/, 'startup law': /^Entrepreneurship/,
  };
  for (const [q, re] of Object.entries(cases)) assert.match(top(q, 1)[0] ?? '(nothing)', re, q);
  assert.ok(!top('irap', 50).includes('Iran War')); assert.ok(S.groups('M&A').length < 10, 'not every word with an m');
  assert.ok(!S.groups('landlord').some((g) => /^Media/.test(g.title)), 'a topic is not a slip for a name');
});
test('a slip in the list of one term finds what the right spelling finds', () => {
  for (const [bad, good] of [['imigration', 'immigration'], ['asylm', 'asylum'], ['death penelty', 'death penalty'], ['cliamte', 'climate']]) for (const t of D.byTerm.keys()) assert.deepEqual(S.offerings(t, bad).map((o) => o.id).sort(), S.offerings(t, good).map((o) => o.id).sort(), `${bad} ${t}`);
});
test('professors by a short first name', () => {
  for (const [q, name] of [['mike wishnie', 'Michael Wishnie'], ['jim forman', 'James Forman'], ['doug kysar', 'Doug'], ['kate stith', 'Kate Stith']]) { assert.ok(S.people(q).some((n) => n.startsWith(name)), q); assert.ok(S.groups(q).length, q); }
});
test('while typing, the last word begun does not empty the list or bring an unrelated one', () => {
  for (const q of ['intellectual property', 'trial advocacy', 'death penalty', 'business orgs', 'irap clinic', 'startup law']) {
    const full = new Set(S.groups(q).map((g) => g.id)), from = q.indexOf(' ') + 1;
    for (let i = from; i <= q.length; i++) assert.ok(S.groups(q.slice(0, i)).slice(0, 5).some((g) => full.has(g.id)), q.slice(0, i));
  }
});
