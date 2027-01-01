// A change of the degree rules, rehearsed: a new total, a new requirement and a dropped one, for new classes only, with saved plans of several classes. And a slip in the rules file is caught with a sentence that says what to correct.
import test, { after } from 'node:test'; import assert from 'node:assert/strict'; import { readFileSync } from 'node:fs';
import { readDegree, NUMBERS } from '../../scripts/degree.mjs'; import { RULES, useDegree, useClass, degreeStamp, degreeNews } from '../../site/js/lib/degree.js';
import { audit } from '../../site/js/lib/requirements.js'; import { indexCore } from '../../site/js/lib/data.js'; import { migrate } from '../../site/js/lib/store.js'; import { LOW, HIGH } from '../../site/js/lib/planops.js';
const text = readFileSync(new URL('../fixtures/degree-rules.json', import.meta.url), 'utf8'), fresh = () => JSON.parse(text), now = readDegree(fresh()), D = indexCore(JSON.parse(readFileSync(new URL('../fixtures/core.json', import.meta.url))));
after(() => useDegree(now)); const add = (f, k, is, from = 'Fall 2026') => f.numbers[k].is.push({ 'classes starting': from, is });
const student = (start, plan = {}) => { const y = +start.slice(0, 4); return migrate({ profile: { start, grad: `${y + 3}01`, joint: false }, plan, sched: {}, bids: {}, prefs: {} }); };
const taken = D.groups.find((g) => /^evidence$/i.test(g.title)).id, old = student('202503', { 202603: [{ g: taken }] }), young = student('202603', { 202703: [{ g: taken }] });
const item = (s, id) => audit(s, D).items.find((i) => i.id === id), plain = (s) => JSON.stringify(s.plan);
test('the site without data knows the same numbers as the file', () => { useDegree({ numbers: {}, dropped: [], added: [] }); useClass(null); for (const k of NUMBERS) assert.equal(RULES[k], now.numbers[k].at(-1)[1], k); });
test('a class before 2024 keeps its own first term', () => { useDegree(now); useClass('202303'); assert.deepEqual([RULES.first, RULES.afterFirst], [16, 67]); useClass('202403'); assert.deepEqual([RULES.first, RULES.afterFirst], [17, 66]); });
test('85 units for the class of 2026 on: older students keep 83, and nobody’s courses change', () => {
  const f = fresh(); add(f, 'units', 85); add(f, 'afterFirst', 68); add(f, 'max', 17); const before = [old, young].map(plain), stamps = [old, young].map((s) => { useDegree(now); return degreeStamp(s.profile.start); });
  useDegree(readDegree(f)); assert.equal(item(old, 'units').need, 83); assert.equal(HIGH, 16); assert.equal(item(young, 'units').need, 85); assert.equal(HIGH, 17); assert.equal(LOW, 12); assert.match(item(young, 'afterfirst').text, /85 units, 68/);
  assert.deepEqual([old, young].map(plain), before); assert.deepEqual(degreeNews(stamps[0], '202503'), []);
  const said = degreeNews(stamps[1], '202603'); assert.equal(said[0], 'The degree rules for students who started in Fall 2026 changed.'); assert.ok(said.includes('Units to graduate: now 85, before 83.')); assert.deepEqual(degreeNews(degreeStamp('202603'), '202603'), [], 'said once');
});
test('a new requirement for new classes only, counted by its courses or told', () => {
  const f = fresh(), title = D.group.get(taken).title, from = 'Fall 2026', source = 'https://law.yale.edu/x'; f.added.push({ id: 'proof', title: 'Proof', 'classes starting': from, 'courses needed': 1, 'courses that count': [title.toUpperCase()], explain: 'One course on proof.', source }, { id: 'tech', title: 'Technology', 'classes starting': from, explain: 'One course on technology.', source });
  useDegree(now); const was = degreeStamp('202603'); useDegree(readDegree(f)); assert.equal(item(old, 'new-proof'), undefined); assert.equal(audit(old, D).notes.some((n) => n.title === 'Technology'), false);
  assert.equal(item(young, 'new-proof').status, 'ontrack'); assert.equal(item(student('202603'), 'new-proof').status, 'short'); assert.match(audit(young, D).notes.find((n) => n.title === 'Technology').text, /cannot check it\. Ask the registrar/);
  assert.deepEqual(degreeNews(was, '202603').slice(1), ['New requirement: Proof.', 'New requirement: Technology.']);
});
test('a dropped requirement, for new classes only', () => { const f = fresh(); f.dropped.push({ rule: 'crossCultural', 'classes starting': 'Fall 2026' }); useDegree(now); const was = degreeStamp('202603'); useDegree(readDegree(f)); assert.ok(item(old, 'ccc')); assert.equal(item(young, 'ccc'), undefined); assert.deepEqual(degreeNews(was, '202603').slice(1), ['Cross-cultural competency: no longer required.']); });
test('a slip in the file is caught, in words that say what to do', () => {
  const says = (fn, re) => { const f = fresh(); fn(f); assert.throws(() => readDegree(f), re); };
  says((f) => { f.numbers.units.is[0].is = '83'; }, /"units" must be a number from 60 to 120, without quotation marks/); says((f) => { f.numbers.units.is[0].is = 38; }, /from 60 to 120/); says((f) => { f.numbers.units.is[0].is = 85; }, /make 83, and "units" is 85\. They must agree/);
  says((f) => { delete f.bulletin; }, /"bulletin" must be the year its fall is in, such as 2026/); says((f) => { add(f, 'graded', 50, '2029'); }, /must look like "Fall 2029", not "2029"/); says((f) => { delete f.numbers.pr; }, /The number "pr" is missing/); says((f) => { f.dropped.push({ rule: 'ccc' }); }, /must be one of: criminal/); says((f) => { f.added.push({ id: 'x', title: 'X', explain: 'Y.' }); }, /needs a "source"/); says((f) => { f.numbers.unitz = f.numbers.units; }, /no number called "unitz"/);
});
