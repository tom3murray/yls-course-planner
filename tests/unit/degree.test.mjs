// A change of the degree rules, rehearsed: a new total, a new requirement and a dropped one, for new classes only, with saved plans of several classes. And a slip in the rules file is caught with a sentence that says what to correct.
import test, { after } from 'node:test'; import assert from 'node:assert/strict'; import { readFileSync } from 'node:fs';
import { onDay } from '../onday.mjs'; import { parseDegree, readDegree, NUMBERS } from '../../scripts/degree.mjs'; import { RULES, useDegree, useClass, degreeFor, degreeStamp, degreeNews } from '../../site/js/lib/degree.js';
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
test('a dropped rule no longer uses up a course that can count for another', () => {
  const g = D.groups.find((x) => { const o = x.off.find((o) => o.t < D.next && o.req.includes('pr') && o.req.includes('exp') && o.u >= 2); return !!o; }); assert.ok(g, 'a course that counts for both');
  const s = student('202603'); s.plan = { 202801: [{ g: g.id }] }; useDegree(now); const before = item(s, 'exp').planned; const f = fresh(); f.dropped.push({ rule: 'professionalResponsibility', 'classes starting': 'Fall 2026' }); useDegree(readDegree(f)); assert.ok(item(s, 'exp').planned > before, `${g.id}: ${before}`);
});
test('a rule for new classes is not applied to a student whose first term is not known', onDay('2029-10-01', () => {
  const f = fresh(); add(f, 'units', 85, 'Fall 2029'); add(f, 'afterFirst', 68, 'Fall 2029'); f.dropped.push({ rule: 'crossCultural', 'classes starting': 'Fall 2029' }); f.added.push({ id: 'tech', title: 'Technology', 'classes starting': 'Fall 2029', explain: 'One.', source: 'https://law.yale.edu/x' }); useDegree(readDegree(f));
  const d = degreeFor(null); assert.deepEqual([d.numbers.units, d.numbers.afterFirst, d.numbers.first], [83, 66, 17]); assert.equal(d.off.size + d.added.length, 0); assert.equal(degreeFor('202903').numbers.units, 85);
}));
test('once every class in school has the new rule, so has a student whose first term is not known', onDay('2031-09-01', () => { const f = fresh(); add(f, 'units', 85, 'Fall 2029'); add(f, 'afterFirst', 68, 'Fall 2029'); useDegree(readDegree(f)); assert.equal(degreeFor(null).numbers.units, 85); }));
test('the live rules file has no mistake', () => { let text, wrong = ''; try { text = readFileSync(new URL('../../data/degree-rules.json', import.meta.url), 'utf8'); readDegree(parseDegree(text)); } catch (e) { wrong = e.message; } assert.equal(wrong, '', `Correct data/degree-rules.json. ${wrong}`); }); // the one test that looks at the file people edit
test('a slip in the file is caught, in words that say what to do', () => {
  const says = (fn, re) => { const f = fresh(); fn(f); assert.throws(() => readDegree(f), re); };
  says((f) => { f.numbers.units.is[0].is = '83'; }, /"units" must be a number from 60 to 120, without quotation marks/); says((f) => { f.numbers.units.is[0].is = 38; }, /from 60 to 120/); says((f) => { f.numbers.units.is[0].is = 85; }, /make 83, and "units" is 85\. They must agree/);
  says((f) => { delete f.bulletin; }, /"bulletin" must be the year its fall is in, such as 2026/); says((f) => { add(f, 'graded', 50, '2029'); }, /must look like "Fall 2029", not "2029"/); says((f) => { delete f.numbers.pr; }, /The number "pr" is missing/); says((f) => { f.dropped.push({ rule: 'ccc' }); }, /must be one of: criminal/); says((f) => { f.added.push({ id: 'x', title: 'X', explain: 'Y.' }); }, /needs a "source"/); says((f) => { f.numbers.unitz = f.numbers.units; }, /no number called "unitz"/);
  says((f) => { f.dropped.push({ rule: 'graded', 'class starting': 'Fall 2029' }); }, /"dropped" has "class starting", which means nothing here\. Possible are: "rule", "classes starting"/); says((f) => { f.added.push({ id: 'x', title: 'X', explain: 'Y.', source: 'https://a.test', 'course needed': 1 }); }, /requirement "X" has "course needed"/); says((f) => { f.numbers.graded.is.push({ 'classes startin': 'Fall 2029', is: 55 }); }, /"graded" has "classes startin"/); says((f) => { f.numbers.units['iz'] = 1; }, /"units" has "iz"/); says((f) => { f.droped = []; }, /The file has "droped"/);
  says((f) => { f.dropped = { rule: 'graded' }; }, /"dropped" must be a list/); says((f) => { f.dropped.push('graded'); }, /"dropped" must stand between/); says((f) => { f.compared.is = '2092-01-01'; }, /"compared" must be a day that has come/); says((f) => { add(f, 'units', 85, 'Fall 2029'); }, /starting in Fall 2029, "first" and "afterFirst" make 83, and "units" is 85\. They must agree, so change "afterFirst"/);
  says((f) => { add(f, 'units', 85, 'Fall 2029'); add(f, 'units', 83, 'Fall 2030'); }, /Fall 2029/, 'not only the newest class');
});
test('a slip in the writing of the file is named by its line', () => {
  const at = (from, to) => { assert.ok(text.includes(from), from); const bad = text.replace(from, () => to); let m = ''; try { parseDegree(bad); } catch (e) { m = e.message; } return [m, bad.slice(0, bad.indexOf(to)).split('\n').length]; }, units = '"is": [{ "is": 83 }]';
  for (const to of ['"is": [{ "is": 83 } { "is": 85 }]', '"is": [{ "is": 83 },]', '"is": [{ "is": 83 ]', '"is: [{ "is": 83 }]']) { const [m, line] = at(units, to); assert.match(m, new RegExp(`look at line ${line}, which begins with "units"`), to); assert.match(m, /a comma, a bracket or a quotation mark is missing/); }
  const [m, line] = at(units + ' },', units + ' }'); assert.match(m, new RegExp(`look at line ${line + 1}, .*end of the line above`), 'a comma missing at the end of a line');
  assert.match(at(units, '“is”: [{ "is": 83 }]')[0], /curly quotation marks/); assert.throws(() => parseDegree(text.slice(0, text.lastIndexOf('}'))), /stops too early/); assert.deepEqual(parseDegree(text), fresh());
});
test('one slip gives one sentence, not what follows from it', () => {
  const says = (is, from) => { const f = fresh(); add(f, 'units', is, from); add(f, 'afterFirst', 68, 'Fall 2029'); try { readDegree(f); } catch (e) { return e.message; } return ''; };
  assert.equal(says(85, 'Fal 2029'), 'data/degree-rules.json: "units": "classes starting" must look like "Fall 2029", not "Fal 2029".'); assert.equal(says('85', 'Fall 2029'), 'data/degree-rules.json: "units" must be a number from 60 to 120, without quotation marks, not "85".'); assert.match(says(850, 'Fall 2029'), /ask Claude Code/); assert.equal(says(85, 'Fall 2029'), '');
});
