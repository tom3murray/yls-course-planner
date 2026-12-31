// All names and scores in these tests are invented.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { deflateRawSync } from 'node:zlib';
import { indexCore } from '../../site/js/lib/data.js';
import * as ev from '../../site/js/lib/evals.js';

const off = (crn, t) => ({ id: t + '-' + crn, t, crn, g: 'teapots', prof: ['Test Alpha'] });
const offerings = [off('90001', '202603'), off('90002', '202603'), off('90009', '202701')];
ev.useData(indexCore({ next: '202701', terms: [{ code: '202603' }, { code: '202701' }], offerings,
  groups: [{ id: 'teapots', title: 'Invented Law of Teapots', offered: offerings.map((o) => o.id) }],
  profs: [{ id: 'test-alpha', name: 'Test Alpha', offered: offerings.map((o) => o.id) }] }));
const fixture = await readFile(new URL('../fixtures/evals-fake.json', import.meta.url), 'utf8');
const file = (x) => new Blob([x]);

// A tiny zip writer for a made-up workbook. shared=true stores text the way Excel does after saving.
function xlsx(rows, { shared = false, tab = 'Courses' } = {}) {
  const strings = [];
  const cell = (v, i, n) => { const r = String.fromCharCode(65 + i) + n; if (typeof v === 'number') return `<c r="${r}"><v>${v}</v></c>`; if (v === '') return `<c r="${r}" s="1"/>`; return shared ? `<c r="${r}" t="s"><v>${strings.push(v) - 1}</v></c>` : `<c r="${r}" t="inlineStr"><is><t>${v}</t></is></c>`; };
  const sheet = '<worksheet><sheetData>' + rows.map((x, n) => `<row r="${n + 1}">${x.map((v, i) => cell(v, i, n + 1)).join('')}</row>`).join('') + '</sheetData></worksheet>';
  const files = { 'xl/workbook.xml': `<workbook><sheets><sheet name="${tab}" sheetId="1" r:id="rId1"/></sheets></workbook>`, 'xl/_rels/workbook.xml.rels': '<Relationships><Relationship Target="/xl/worksheets/sheet1.xml" Id="rId1"/></Relationships>', 'xl/worksheets/sheet1.xml': sheet };
  if (shared) files['xl/sharedStrings.xml'] = '<sst>' + strings.map((s) => `<si><t>${s}</t></si>`).join('') + '</sst>';
  const local = [], central = []; let at = 0;
  for (const [name, text] of Object.entries(files)) {
    const body = deflateRawSync(Buffer.from(text)), nm = Buffer.from(name);
    const l = Buffer.alloc(30); l.writeUInt32LE(0x04034b50, 0); l.writeUInt16LE(8, 8); l.writeUInt32LE(body.length, 18); l.writeUInt16LE(nm.length, 26);
    const c = Buffer.alloc(46); c.writeUInt32LE(0x02014b50, 0); c.writeUInt16LE(8, 10); c.writeUInt32LE(body.length, 20); c.writeUInt16LE(nm.length, 28); c.writeUInt32LE(at, 42);
    local.push(l, nm, body); central.push(c, nm); at += 30 + nm.length + body.length;
  }
  const cd = Buffer.concat(central), end = Buffer.alloc(22); end.writeUInt32LE(0x06054b50, 0); end.writeUInt16LE(central.length / 2, 10); end.writeUInt32LE(cd.length, 12); end.writeUInt32LE(at, 16);
  return Buffer.concat([...local, cd, end]);
}
const head = ['Term Code', 'CRN', 'Title', 'Eval: Class Time Value', 'Eval: Prof Rating', 'Eval: % Recommend', 'Eval: Responses', 'Eval Q2: Workload'];

test('json export: match, weighted averages, comments dropped, remove', async () => {
  const info = await ev.importFile(file(fixture));
  assert.equal(info.total, 3); assert.equal(info.matched, 2); assert.equal(info.older, 1);
  assert.deepEqual(ev.evalFor(offerings[0]), { rating: 4, rec: 80, work: 2, value: 4, n: 10 });
  assert.equal(ev.evalFor(offerings[2]), null);
  const a = ev.evalForProfCourse('test-alpha', 'teapots');
  assert.equal(a.n, 40); assert.equal(a.work, 3.5); assert.equal(a.rating, (40 + 150 + 3) / 41);
  assert.equal(ev.evalForProf('test-alpha').n, 40);
  assert.ok(!JSON.stringify(ev.fromExport(JSON.parse(fixture))).includes('invented comment'));
  await ev.removeEvals();
  assert.equal(ev.evalsLoaded(), false); assert.equal(ev.evalFor(offerings[0]), null);
});

for (const shared of [false, true]) test(`spreadsheet with ${shared ? 'shared' : 'inline'} strings`, async () => {
  const info = await ev.importFile(file(xlsx([head, [202603, 90001, 'Teapots &amp; Kettles', 4.2, 4.6, 0.92, 7, 3.9], [202603, 90002, 'x', '', '', '', '', '']], { shared })));
  assert.equal(info.total, 1); assert.equal(info.source, 'planner spreadsheet');
  assert.deepEqual(ev.evalFor(offerings[0]), { rating: 4.6, rec: 92, work: 3.9, value: 4.2, n: 7 });
});

test('bad files give a helpful message and keep what was loaded', async () => {
  for (const [x, re] of [['', /empty/], ['not json', /could not be read/], ['{"a":1}', /does not look like/], ['null', /does not look like/], ['{"catalog":[]}', /catalog export/],
    ['{"index":[{"crn":"<b>","termCode":"1","profRating":"9"}, null]}', /No evaluation scores/], ['PK garbage', /damaged|could not/], [xlsx([head], { tab: 'Other' }), /no tab named Courses/], [xlsx([['a']]), /no Term Code/]])
    await assert.rejects(ev.importFile(file(x)), (e) => e.friendly && re.test(e.message), String(re));
  assert.equal(ev.evalsLoaded(), true);
});
