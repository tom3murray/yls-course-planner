// Semesters the catalog names in its own way, and the links that depend on its codes.
import test from 'node:test';
import assert from 'node:assert/strict';
import { placeLabel, placeTerms, inRecord, ourCode, yaleCode, linkPattern, goodLink, catalogOf, LINK } from '../../scraper/terms.mjs';
import { findTerms, forTerm, termOf, inTerm } from '../../scraper/shape.mjs';
import { catalogURL } from '../../site/js/lib/format.js';
const NOW = Date.parse('2027-03-01'), menu = (rows) => ({ data: { List: { List: rows } } }), row = (Id, Code, FullLabel) => ({ Id: String(Id), Code, FullLabel, IsCurrentTerm: false });
const find = (...rows) => findTerms(menu(rows), NOW), brief = (l) => l.map((t) => [t.id, t.code, t.yale ?? null]);

test('a label names one semester, or none', () => {
  for (const [s, want] of Object.entries({ 'Spring 2027': '202701', 'Fall Term 2027': '202703', '2027 Fall': '202703', "Fall '27": '202703', 'Fall 27': '202703', 'Autumn 2027': '202703', 'Summer\u00a02027': '202702', 'FALL SEMESTER 2027': '202703', Fall2027: '202703', 'Fall 2027-28': '202703', 'Spring 2027-2028': '202801', '2027-28 Spring': '202801', 'Fall 2027 (Law)': '202703' })) assert.equal(placeLabel(s), want, s);
  for (const s of ['Winter 2028', 'January Term 2028', 'J-Term 2028', 'Intersession 2028', '2027-28', 'Academic Year 2027-28', 'Fall 2027 / Spring 2028', 'Fall-Spring 2027', 'Fall', '2027', '', null, 'Fall 2027-31', 'Fall registration for 2027 opens on the first of May']) assert.equal(placeLabel(s), null, String(s));
});
test("today's menu reads as it always did, with nothing extra", () => {
  const t = find(row(18, '202701', 'Spring 2027'), row(17, '202603', 'Fall 2026'));
  assert.deepEqual([...t], [{ id: '18', code: '202701', label: 'Spring 2027' }, { id: '17', code: '202603', label: 'Fall 2026' }]); assert.deepEqual([t.unknown, t.notes], [[], []]);
});
test('unusual codes, and no codes at all', () => {
  for (const c of ['202710', '2027FA', '27-3', 'F27']) assert.deepEqual(brief(find(row(19, c, 'Fall 2027'), row(18, '202701', 'Spring 2027'))), [['19', '202703', c], ['18', '202701', null]]);
  assert.deepEqual(brief(findTerms(menu([{ Id: 19, Label: 'Fall 2027' }, { Id: 18, Label: 'Spring 2027' }]), NOW)), [['19', '202703', null], ['18', '202701', null]]);
  assert.deepEqual(brief(findTerms(menu([{ Id: 19, Label: 'Fall', Year: 2027, Code: '202710' }]), NOW)), [['19', '202703', '202710']]);
  assert.deepEqual(brief(findTerms(menu([{ Id: 19, Code: '202703' }]), NOW)), [['19', '202703', null]], 'a code alone is enough in the format of today');
});
test('a session we cannot place is named, and the rest are read', () => {
  const t = find(row(21, '202804', 'Winter 2028'), row(20, '202800', '2027-28'), row(19, '202703', 'Fall 2027'), row(18, '202701', 'Spring 2027'));
  assert.deepEqual(brief(t), [['19', '202703', null], ['18', '202701', null]]); assert.deepEqual(t.unknown, ['Winter 2028', '2027-28']);
  assert.deepEqual(find(row(21, '202801', 'Winter 2028'), row(18, '202701', 'Spring 2027')).unknown, ['Winter 2028'], 'its code looks like a spring, its name does not');
});
test('label against code: the label wins unless it cannot be right', () => {
  const a = find(row(19, '202703', 'Spring 2028')); assert.equal(a[0].code, '202801'); assert.equal(a[0].yale, '202703'); assert.match(a.notes[0], /label was followed/);
  const b = find(row(19, '202703', 'Fall 2072')); assert.equal(b[0].code, '202703'); assert.match(b.notes[0], /cannot be right/);
  assert.deepEqual(find(row(19, 'X', 'Fall 2072'), row(18, '202701', 'Spring 2027')).unknown, ['Fall 2072']);
});
test('two entries for one semester are never merged', () => {
  const typo = find(row(19, '202703', 'Fall 2026'), row(17, '202603', 'Fall 2026')); assert.deepEqual(brief(typo).sort(), [['17', '202603', null], ['19', '202703', null]]); assert.equal(typo.length, 2);
  assert.deepEqual(typo.find((t) => t.id === '19').label, 'Fall 2027');
  const llm = find(row(20, '2027FL', 'Fall 2027 LLM'), row(19, '2027FA', 'Fall 2027')); assert.deepEqual(brief(llm), [['19', '202703', '2027FA']]); assert.match(llm.unknown[0], /Fall 2027 LLM.*second entry/);
});
test('other lists are not the menu', () => {
  const exams = { List: Array.from({ length: 30 }, (x, i) => ({ Id: String(i % 9), Term: { Label: 'Spring', Year: 2027, Code: '202701' } })) };
  assert.equal(findTerms(exams, NOW).length, 0); assert.deepEqual(findTerms({ a: [{ Id: 1, Label: 'Morning' }] }, NOW).unknown, []);
});
test('semesters from before the record are left alone', () => {
  const t = find(row(1, '200903', 'Fall 2009'), row(18, '202701', 'Spring 2027')); assert.equal(t.length, 2);
  assert.deepEqual(inRecord(t, ['202603', '202303']).map((x) => x.code), ['202701']); assert.equal(inRecord(t, []).length, 2);
});
test("the catalog is asked with its own code, and its answer is known by code or label", () => {
  const t = { id: '19', code: '202703', yale: '202710' }; assert.equal(yaleCode(t), '202710');
  const b = forTerm('{"Filter":{"TermId":"18"},"TermCode":"202701"}', t, 0, 9); assert.equal(b.TermCode, '202710'); assert.equal(b.Filter.TermId, '19');
  const rec = (Code, Label, Year) => ({ x: { Course: { CRN: 1 }, Term: { Id: '19', Code, Label, Year } } });
  assert.equal(inTerm(rec('202710', 'Fall', 2027), t), true); assert.equal(inTerm(rec('202710', '', 0), t), true); assert.equal(inTerm(rec('NEW', 'Fall', 2027), t), true); assert.equal(inTerm(rec('202701', 'Spring', 2027), t), false); assert.equal(inTerm({ a: 1 }, t), null);
  assert.equal(inTerm(rec('202703', 'Spring', 2028), { id: '1', code: '202703' }), true, 'a slip in the label');
  assert.equal(termOf(rec('202710', 'Fall', 2027)), '202703'); assert.equal(termOf({ TermCode: '202701' }), '202701'); assert.equal(termOf({ TermCode: 'F27', TermFullLabel: 'Fall 2027' }), '202703');
  assert.equal(ourCode('202710', [t]), '202703'); assert.equal(ourCode('202701', [t]), '202701'); assert.equal(ourCode('202703', [t]), null); assert.equal(ourCode('zz', [t]), null);
});
test('links to classes follow the catalog, inside Yale only', () => {
  assert.equal(linkPattern(['https://courses.law.yale.edu/CourseDetailPage?TermCode=202701&CRN=22366', 'https://courses.law.yale.edu/CourseDetailPage?TermCode=202701&CRN=22029']), LINK);
  assert.equal(linkPattern(['https://a.yale.edu/c?CRN=1&TermCode=1&Title=A', 'https://a.yale.edu/c?CRN=2&TermCode=1&Title=B']), null); assert.equal(linkPattern([]), null);
  for (const bad of ['http://a.yale.edu/?t={term}&c={crn}', 'https://yale.edu.evil.com/{term}/{crn}', 'https://notyale.edu/{term}/{crn}', 'javascript:{term}{crn}', 'https://a.yale.edu/{term}', 'https://u@a.yale.edu/{term}/{crn}', null]) assert.equal(goodLink(bad), false, String(bad));
  assert.deepEqual(catalogOf({ terms: [{ code: '202701', label: 'x' }] }), { link: LINK }); assert.deepEqual(catalogOf({ link: 'https://evil.com/{term}{crn}' }), { link: LINK });
  const catalog = catalogOf({ link: 'https://new.law.yale.edu/c/CourseDetailPage?TermCode={term}&CRN={crn}', terms: [{ code: '202703', label: 'x', yale: '2027FA' }, { code: '202701', label: 'x' }] });
  assert.deepEqual(catalog.codes, { 202703: '2027FA' }); const D = { catalog };
  assert.equal(catalogURL({ t: '202703', crn: '1' }, D), 'https://new.law.yale.edu/c/CourseDetailPage?TermCode=2027FA&CRN=1'); assert.equal(catalogURL({ t: '202701', crn: '1' }, D), 'https://new.law.yale.edu/c/CourseDetailPage?TermCode=202701&CRN=1');
  assert.equal(catalogURL({ t: '202701', crn: '22366' }, {}), 'https://courses.law.yale.edu/CourseDetailPage?TermCode=202701&CRN=22366');
});
