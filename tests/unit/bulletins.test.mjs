import test from 'node:test'; import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { cp, mkdtemp, mkdir, readFile, readdir, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os'; import { join } from 'node:path'; import { fileURLToPath } from 'node:url';
import { alike, namesOf, packHistory, peopleOf, whoIs } from '../../scripts/bulletins/match.mjs';
import { indexPast, spanWords } from '../../site/js/lib/past.js';
import { review } from '../../scripts/bulletins/review.mjs';

const at = (p) => fileURLToPath(new URL('../../' + p, import.meta.url));
const row = (num, title, prof, more = {}) => ({ num, title, prof, u: 3, page: 9, ...more });
const live = { groups: new Map([['antitrust', { title: 'Antitrust' }], ['evidence', { title: 'Evidence' }]]), terms: [{ code: '202303' }], offerings: [{ t: '202303', num: '20600', g: 'antitrust', title: 'Antitrust', prof: ['George Priest'] }] };

test('titles under one number: the same, unsure, or another course', () => {
  assert.equal(alike('Employment Discrimination', 'Employment Discrimination Law'), 'same');
  assert.equal(alike('Property', 'Bankruptcy'), 'no');
  assert.notEqual(alike('Immigration Law', 'Advanced Immigration Law'), 'same');
  assert.notEqual(alike('History of the Common Law: 1800', 'History of the Common Law: 1900'), 'same');
});
test('a printed name becomes a full name only when one person fits', () => {
  const rows = [{ term: '202203', prof: ['G.L. Priest', 'A.M. Miller', 'A.R. Miller', 'J. Smith', 'B. Old'] }, { term: '200103', prof: ['B. Old'] }];
  const n = namesOf(rows, new Map([['George Priest', [2023]], ['Ann Miller', [2023]], ['John Smith', [2023]], ['Jane Smith', [2023]]]));
  assert.deepEqual([...n], [['G.L. Priest', 'George Priest']]);
});
test('a shared number alone never joins courses, and the catalog wins where both exist', () => {
  const { file } = packHistory([{ term: '200103', source: 'https://x/law-2001.pdf', rows: [row('20600', 'Water Law', ['A. Fox']), row('20111', 'Antitrust', ['A. Fox'], { ev: 'exam', en: ['limited', 'permission'] })] }, { term: '202303', source: 'https://x/b.pdf', rows: [row('20600', 'Antitrust', ['G. Priest'])] }], live);
  assert.deepEqual(file.terms, ['200103']); assert.equal(file.rows.length, 2);
  const past = indexPast(file, { group: live.groups });
  assert.equal(past.group.get('water-law').gone, true); assert.equal(past.group.get('antitrust').gone, false);
  const [o] = past.group.get('antitrust').off; assert.deepEqual([o.t, o.ev, o.en, o.m, o.req, o.past], ['200103', 'Exam Required', 'permission', [], [], true]); assert.match(o.href, /law-2001\.pdf#page=9$/);
});
test('the line under the title names a missing term', () => {
  assert.equal(spanWords(['202203', '202301', '202303']), 'Fall 2022 to Fall 2023');
  assert.equal(spanWords(['202203', '202303']), 'Fall 2022 to Fall 2023, except Spring 2023');
});
test('the committed rows are facts only, in every term from Fall 2001', async () => {
  const files = (await readdir(at('data/bulletins'))).filter((f) => /^\d{6}\.json$/.test(f)); assert.equal(files.length, 52); assert.match(spanWords(files.map((f) => f.slice(0, 6))), /^Fall 2001 to Spring 2027$/);
  for (const f of files) {
    const b = JSON.parse(await readFile(at('data/bulletins/' + f))); assert.match(b.source, /^https:\/\/bulletin\.yale\.edu\/.*\.pdf$/); assert.ok(b.rows.length > 50, f);
    for (const r of b.rows) { assert.ok(/^\d{5}$/.test(r.num) && r.title && r.title.length < 200 && r.page > 0, f + JSON.stringify(r)); assert.deepEqual(Object.keys(r).filter((k) => !['num', 'title', 'sec', 'prof', 'u', 'u2', 'ev', 'en', 'page'].includes(k)), []); }
  }
});
test('a build from a copy writes the history apart from the course list, and works without the bulletins', async (t) => {
  const root = await mkdtemp(join(tmpdir(), 'yls-bul-')); t.after(() => rm(root, { recursive: true, force: true })); const raw = join(root, 'data/raw'); await mkdir(raw, { recursive: true });
  const courses = [['1', 'Evidence'], ['2', 'Antitrust']].map(([crn, title]) => ({ crn, num: '1', sec: '01', title, instructors: 'Ann Able', uLo: 3, uHi: 3, enroll: 'Open Enrollment', evalType: 'Exam Required', gradeMode: 1, honors: 1, cap: 10, showCap: true, status: 2, reqs: [], meets: [], desc: '', updated: '2027-01-01' }));
  await writeFile(join(raw, '202701.json'), JSON.stringify({ term: '202701', label: 'Spring 2027', courses, exams: [] })); await writeFile(join(raw, '_status.json'), JSON.stringify({ checkedAt: '2026-03-01T00:00:00Z' }));
  const run = (out) => { execFileSync(process.execPath, [at('scripts/build-data.mjs')], { env: { ...process.env, LAST_CHECKED: '', RAW_DIR: raw, OUT_DIR: join(root, out) }, stdio: 'pipe' }); return readFile(join(root, out, 'core.json'), 'utf8').then(JSON.parse); };
  const a = await run('a'); await cp(at('data/bulletins'), join(root, 'data/bulletins'), { recursive: true }); const b = await run('b');
  delete a.builtAt; delete b.builtAt; assert.deepEqual(a, b); assert.ok(JSON.parse(await readFile(join(root, 'b/history.json'))).rows.length > 5000);
});
test('the faculty list of the year turns initials into a name, and never joins two people', () => {
  const lists = { 2010: ['Jonathan R. Macey', 'Lawrence J. Fox', 'John Reed', 'John Reed Jr.', 'G. Eric Brunstad Jr.', 'Anna Cole', 'Adam Cole'], 2016: ['Jonathan R. Macey', 'Joshua Macey', 'Alice M. Miller'], 2022: ['Alice M. Miller', 'Andrew Miller'] };
  const people = peopleOf(lists, new Map([['Jonathan Macey', [2023]], ['Eric Brunstad', [2017]], ['Laura J. Fox', [2026]], ['Ali Miller', [2024]]])), who = (n, y) => whoIs(n, y, people)?.name ?? null;
  assert.equal(who('J.R. Macey', 2010), 'Jonathan Macey', 'the catalog spelling wins'); assert.equal(who('J.R. Macey', 2016), 'Jonathan Macey', 'the middle initial decides'); assert.equal(who('J. Macey', 2016), null);
  assert.equal(who('L.J. Fox', 2010), 'Lawrence J. Fox', 'not the Laura J. Fox who came later'); assert.equal(who('G.E. Brunstad Jr.', 2010), 'Eric Brunstad');
  assert.equal(who('J. Reed', 2010), null, 'father and son'); assert.equal(who('J. Reed Jr.', 2010), 'John Reed Jr.'); assert.equal(who('A. Cole', 2010), null); assert.equal(who('A. Miller', 2022), null);
  assert.equal(who('A.M. Miller', 2016), 'Ali Miller'); assert.equal(who('S. Nobody', 2010), null);
});
test('rows that were once misread say what the bulletin prints', async () => {
  const term = new Map(), at_ = async (t, num) => { if (!term.has(t)) term.set(t, JSON.parse(await readFile(at(`data/bulletins/${t}.json`))).rows); return term.get(t).filter((r) => r.num === num); };
  for (const [t, num, want] of [
    ['202301', '21380', { title: 'The Jurisprudence of Sports', prof: ['G. Yaffe', 'S.J. Shapiro'], u: 2 }], ['202301', '21486', { prof: ['N. Mignanelli'] }], ['200303', '20107', { prof: ['F.X. Dineen'] }], ['200603', '20107', { prof: ['F.X. Dineen'] }],
    ['200303', '20008', { prof: ['K. Stith'], u: 0.5, u2: 1 }], ['200603', '20008', { u: 0.5, u2: undefined }], ['200803', '20215', { prof: ['J.G. Deutsch'] }], ['200303', '20344', { title: 'Administrative Law II: Regulation, Public Interest, and Capture' }],
    ['200701', '21100', { title: 'U.S. International Taxation' }], ['200903', '20264', { title: 'Urban Legal History: New Haven' }], ['201001', '21211', { title: 'Political and Civil Rights in Canada and the United States' }], ['200201', '21229', { prof: ['A.K. Klevorick'] }],
  ]) { const [r, more] = await at_(t, num); assert.ok(r && !more, t + num); for (const [k, v] of Object.entries(want)) assert.deepEqual(r[k], v, `${t} ${num} ${k}`); }
});
test('joined, kept apart and named as the bulletins were read', async () => {
  const j = JSON.parse(await readFile(at('site/data/history.json'))), core = JSON.parse(await readFile(at('site/data/core.json'))), D = { group: new Map(core.groups.map((g) => [g.id, g])) }, P = indexPast(j, D), of = (t, num) => [...P.group.values()].filter((g) => g.off.some((o) => o.t === t && o.num === num)).map((g) => g.id);
  const deutsch = [...P.group.values()].find((g) => g.off.some((o) => o.num === '21181')); assert.ok(deutsch.gone, 'Deutsch on the philosophy of law is not the course of today');
  assert.ok(P.group.get('constitutional-litigation').gone); assert.ok(P.group.get('specialized-legal-research').gone); assert.deepEqual(of('200301', '21027'), ['advanced-legal-research-methods-and-sources']);
  for (const n of ['A. Van Cleave', 'J.L. Pottenger', 'H. Smith', 'Hunter Smith']) assert.ok(!P.prof.has(n), n); for (const n of ['Anna VanCleave', 'J.L. Pottenger Jr.']) assert.ok(P.prof.has(n), n);
});
test('the review flags a wrong join, a wrong split, a broken title and a doubled name', () => {
  const core = { groups: [{ id: 'tax', title: 'Taxation' }], offerings: [{ t: '202303', g: 'tax', num: '20001', title: 'Taxation', prof: ['Ann Able'] }] }, row_ = (g, num, p, title = 0) => [0, g, num, 1, p, 3, 0, 0, 0, 0, title];
  const flags = review(core, { terms: ['202203'], groups: ['tax', ['water-law', 'Water Law'], ['water-law-and-policy', 'Water Law and Policy-']], profs: ['B. Boe', 'Cy Dee', 'Cy X. Dee'], titles: ['Maritime Salvage'], rows: [row_(0, 30009, [0], 1), row_(1, 20002, [1]), row_(2, 20002, [1, 2])] });
  assert.deepEqual(flags.map((f) => f.kind), ['join', 'split', 'title', 'name', 'name']);
});
