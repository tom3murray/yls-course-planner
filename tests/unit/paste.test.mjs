// Reading a pasted list or transcript (site/js/lib/paste.js). All text here is invented.
import { cpu } from '../cpu.mjs';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { indexCore } from '../../site/js/lib/data.js';
import { makeSearch } from '../../site/js/lib/search.js';
import { readPaste } from '../../site/js/lib/paste.js';

const D = indexCore(JSON.parse(readFileSync(new URL('../fixtures/core.json', import.meta.url), 'utf8'))), search = makeSearch(D);
const read = (text, o) => readPaste(text, { D, search, term: '202501', terms: ['202403', '202501', '202503', '202601', '202603'].filter((t) => t < D.next), start: '202403', first: '202403', ...o });
const got = (r) => r.found.map((x) => `${x.term} ${x.g}`), prof = (x) => D.offering.get(`${x.term}-${x.crn}`)?.prof[0];

test('a transcript: codes, cut titles, units, and what is not ours', () => {
  const r = read(`Yale Law School  Unofficial Transcript\nName: Jordan Q. Sample   SID: 912345678\nFall 2024\nSUBJ NO. COURSE TITLE UNITS GRD INSTRUCTOR\nLAW 10001 Constitutional Law I 4.00 CR\nLAW 18001 Intro to Legal Analysis & Wrtg 1.00 CR\nLAW 14001 Criminal Law and Administratio 4.00 CR\nTerm Units 9.00 Cum Units 9.00\nSpring 2025\nLAW 21277 Evidence 4.00 H Stephen Carter\nLAW 99999 Something Nobody Lists 2.00 H\nFall 2025\nLAW 20331 Corporate Taxation 5.00 P\nMGT 887 Negotiations 3.00 HP\nHIST 742 Readings in Atlantic History 1.00 A-`);
  assert.deepEqual(got(r), ['202403 constitutional-law-i', '202403 introduction-to-legal-analysis-and-writing', '202403 criminal-law-and-administration', '202501 evidence', '202503 corporate-taxation']);
  assert.equal(r.found.at(-1).u, 5); assert.deepEqual(r.left.map((x) => x.text), ['Something Nobody Lists', 'Negotiations', 'Readings in Atlantic History']);
});
test('a typed list in shorthand, by year of law school', () => {
  const r = read(`1L fall: con law, contracts, civ pro, torts\n1L spring\n- crim (Kahan)\n- Evidence w/ Carter, 4 units\n- IP\n2L Fall\nAdmin Law (Jolls) - H\nbiz orgs - Macey\nfed courts A. Amar B+\nunderwater basket weaving - P\nSpring '26\nAntitrust`);
  assert.deepEqual(got(r), ['202403 constitutional-law-i', '202403 contracts-i', '202403 procedure-i', '202403 torts-and-regulation-i', '202501 criminal-law-and-administration', '202501 evidence', '202501 intellectual-property', '202503 administrative-law', '202503 business-organizations', '202503 federal-courts', '202601 antitrust']);
  assert.equal(prof(r.found[4]), 'Dan Kahan'); assert.deepEqual(r.left.map((x) => x.text), ['underwater basket weaving']);
});
test('one cell to a line, one long line, and several classes on a line', () => {
  assert.deepEqual(got(read('Fall 2025\nLAW\n20448\nFederal Courts\n4.00\nH\nLAW\n20307\nFamily Law\n3.00\nP')), ['202503 federal-courts', '202503 family-law']);
  assert.deepEqual(got(read('Spring 2025 LAW 21277 Evidence 4.00 H LAW 21763 International Law 4.00 P Fall 2025 LAW 20448 Federal Courts 4.00 LP')), ['202501 evidence', '202501 international-law', '202503 federal-courts']);
  assert.deepEqual(got(read('Fall 2025: Evidence, Admin, Fed Courts, Family Law\nLaw, Economics, and Organization')), ['202503 evidence', '202503 administrative-law', '202503 federal-courts', '202503 family-law', '202503 law-economics-and-organization']);
});
test('school years, transfer credit, and terms the student was not here', () => {
  const r = read('Academic Year 2024-2025\nSpring Term\nEvidence\nTransfer credit from Another Law School\nLAW 11111 Torts 4.0 TC\nFall 2022\nProperty\nSpring 2027\nAntitrust');
  assert.deepEqual(got(r), ['202501 evidence']); assert.equal(r.outside, true); assert.deepEqual(r.left.map((x) => x.text), ['Property', 'Antitrust']);
});
test('without a term a class goes to the open one, or to the only one that had it', () => {
  const r = read('Evidence\nMilitary Justice H'); assert.deepEqual(got(r), ['202501 evidence', '202501 military-justice']);
  assert.deepEqual(got(read('Hey, can you send me the notes from last week? Thanks, Sam\nAlso lunch on Friday?')), []);
});
test('a professor who did not teach it that term does not hide the course, and a topic is not a course', () => {
  const r = read('Spring 2026\nbiz orgs Macey\njournal'); assert.deepEqual(got(r), ['202601 business-organizations']); assert.equal(r.found[0].said, 'biz orgs Macey'); assert.deepEqual(r.left.map((x) => x.text), ['journal']);
});
test('no grade comes out, whatever it looks like', () => {
  for (const g of ['H', 'P', 'LP', 'CR', 'HP', 'A-', 'B+', 'Honors', 'F', 'Low Pass', '(H)', 'Grade: H']) for (const l of [`LAW 99999 Made Up Title 3.00 ${g}`, `LAW 99999 Made Up Title ${g} 3.00`, `LAW 99999\tMade Up Title\t3.00\t${g}\tSmith`, `Made Up Title - ${g}`]) {
    const r = read(`Fall 2025\n${l}`); assert.match(r.left[0]?.text ?? '', /^Made Up Title( Smith)?$/, l);
  }
});
test('every title of a term, as a transcript would print it, finds its own course', () => {
  let miss = []; for (const t of ['202501', '202503']) for (const o of D.byTerm.get(t)) { if (!D.group.has(o.g) || o.req.includes('first')) continue; const r = read(`${t.endsWith('01') ? 'Spring' : 'Fall'} ${t.slice(0, 4)}\nLAW ${o.num} ${o.title.slice(0, 30)} ${o.u}.00 H ${o.prof[0] ?? ''}`); if (r.found[0]?.g !== o.g && !(r.found[0] && r.found[0].title.slice(0, 30) === o.title.slice(0, 30))) miss.push(`${t} ${o.title} > ${got(r)}`); }
  assert.deepEqual(miss, []);
});
test('a huge paste is read quickly', () => { const t0 = cpu(); read(Array.from({ length: 20000 }, (_, i) => `lorem${i} ipsum dolor sit amet${i} consectetur`).join('\n')); assert.ok(cpu() - t0 < 10000); }); // a page full of words that are no classes is given up early; the limit leaves room for a busy machine
test('a class without credit is not taken, and a line without a code is not lost', () => {
  const r = read('Fall 2025\nLAW 20448 Federal Courts 4.00 W\nLAW 20307 Family Law 3.00 F\nSpring 2025\nLAW 21277 Evidence 4.00 H Stephen Carter\nLAW 20331 Corporate Taxation 0.00 INC\nLAW 21763 Antitrust NC 0.00\nSupervised Research 2.00 CR');
  assert.deepEqual(got(r), ['202501 evidence']); assert.deepEqual(r.left.map((x) => x.why), ['Withdrawn', 'Failed', 'Incomplete', 'No credit', 'Not listed in Spring 2025']); assert.equal(r.left.at(-1).text, 'Supervised Research');
  const c = read('Fall 2025\nLAW\n20448\nFederal Courts\n4.00\nW\nLAW\n20307\nFamily Law\n3.00\nP\nSupervised Research\n2.00\nCR'); assert.deepEqual(got(c), ['202503 family-law']); assert.equal(c.found[0].u, 3); assert.deepEqual(c.left.map((x) => `${x.text}: ${x.why}`), ['Federal Courts: Withdrawn', 'Supervised Research: Not listed in Fall 2025']);
  assert.deepEqual(got(read('Spring 2025\nEvidence - W\nIP, 4 units, Credit/Fail')), ['202501 intellectual-property']); assert.deepEqual(got(read('Spring 2025\nLAW 21277 Evidence 4.00 Graded H\nLAW 21277 Evidence 4.00 Credit Fail')), ['202501 evidence']);
});

test('a grade counts only beside the units, a dash or a word such as "grade"; a day or a section letter is no grade', () => {
  for (const l of ['Evidence M W', 'Evidence 4 units W 2:10-4:00', 'Evidence Section F']) assert.deepEqual(got(read('Spring 2025\n' + l)).map((x) => x.split(' ').slice(0, 2).join(' ')), ['202501 evidence'], l);
  for (const l of ['Evidence W 3', 'LAW 21277 Evidence F 4', 'Evidence 4.00 WD', 'Evidence 4.00 W']) { const r = read('Spring 2025\n' + l); assert.deepEqual(got(r), [], l); assert.equal(r.left.length, 1, l); }
});
test('a year heading between a semester and its classes changes nothing, and one of another year ends the semester', () => {
  assert.deepEqual(got(read('Fall 2025\n2L\nEvidence\nSpring 2026\nAcademic Year 2025-2026\nAntitrust')).map((x) => x.slice(0, 6)), ['202503', '202601']);
  assert.ok(!got(read('1L Fall\nContracts\n3L\nAntitrust')).includes('202403 antitrust'));
  assert.deepEqual(got(read('Fall 2025\n3L\nEvidence')).map((x) => x.slice(0, 6)), ['202503']); // after a leave or with a joint degree the years of law school and the calendar part
});

test('CR on a transcript is kept, and such a class is not counted as graded', async () => {
  const r = read('Spring 2025\nLAW 21277 Evidence 4.00 CR\nAntitrust 4.00 CR H\nFamily Law, 3 cr'); assert.ok(r.found.length > 1); assert.deepEqual(r.found.map((x) => !!x.cf), r.found.map((x) => x.g === 'evidence'));
  const { resolve } = await import('../../site/js/lib/requirements.js'), { g, crn } = r.found[0]; assert.notEqual(resolve({ g, crn }, '202501', D).gm, 3); assert.equal(resolve({ g, crn, gr: 'cf' }, '202501', D).gm, 3);
});
