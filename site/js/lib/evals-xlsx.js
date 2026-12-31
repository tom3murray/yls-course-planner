// Reads the Courses tab of the planner spreadsheet without libraries. Loaded only when a student picks an .xlsx file.
const MAX_ENTRY = 80 * 1024 * 1024;
const COLS = { term: 'Term Code', crn: 'CRN', title: 'Title', instr: 'Instructors', value: 'Eval: Class Time Value', rating: 'Eval: Prof Rating', rec: 'Eval: % Recommend', n: 'Eval: Responses', work: 'Eval Q2: Workload' };
const bad = (m) => Object.assign(new Error(m), { friendly: true });

function entries(buf) {
  const v = new DataView(buf), dec = new TextDecoder();
  let end = -1;
  for (let i = buf.byteLength - 22; i >= Math.max(0, buf.byteLength - 66000); i--) if (v.getUint32(i, true) === 0x06054b50) { end = i; break; }
  if (end < 0) throw bad('This spreadsheet is damaged or incomplete. Download it again and retry.');
  const out = new Map(); let p = v.getUint32(end + 16, true);
  for (let i = v.getUint16(end + 10, true); i > 0; i--) {
    if (v.getUint32(p, true) !== 0x02014b50) break;
    const len = v.getUint16(p + 28, true);
    out.set(dec.decode(new Uint8Array(buf, p + 46, len)), { method: v.getUint16(p + 10, true), size: v.getUint32(p + 20, true), at: v.getUint32(p + 42, true) });
    p += 46 + len + v.getUint16(p + 30, true) + v.getUint16(p + 32, true);
  }
  return { v, out };
}
async function read(buf, zip, name, optional) {
  const e = zip.out.get(name);
  if (!e) { if (optional) return ''; throw bad('This spreadsheet is missing parts. Choose the planner .xlsx file.'); }
  const start = e.at + 30 + zip.v.getUint16(e.at + 26, true) + zip.v.getUint16(e.at + 28, true);
  const bytes = new Uint8Array(buf, start, e.size);
  if (e.method === 0) return new TextDecoder().decode(bytes);
  if (e.method !== 8 || typeof DecompressionStream === 'undefined') throw bad('This browser cannot open this spreadsheet. Update your browser, or use the .json export.');
  const reader = new Blob([bytes]).stream().pipeThrough(new DecompressionStream('deflate-raw')).getReader();
  const dec = new TextDecoder(); let text = '', size = 0;
  for (;;) {
    const { done, value } = await reader.read(); if (done) return text + dec.decode();
    if ((size += value.length) > MAX_ENTRY) { reader.cancel(); throw bad('This spreadsheet is too large to read.'); }
    text += dec.decode(value, { stream: true });
  }
}
const ENT = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'" };
const unxml = (s) => s.replace(/&(#x?)?(\w+);/g, (m, num, x) => { if (!num) return ENT[x] ?? m; const c = parseInt(x, num === '#x' ? 16 : 10); return c <= 0x10ffff ? String.fromCodePoint(c) : m; });
const texts = (s) => unxml([...s.matchAll(/<t\b[^>]*?(?:\/>|>([\s\S]*?)<\/t>)/g)].map((m) => m[1] ?? '').join(''));
const attr = (s, k) => s.match(new RegExp('(?:^|\\s)' + k + '="([^"]*)"'))?.[1];

// cols: {name: column heading}. scripts/update-enrollment.mjs reads other columns of the same tab.
export async function readPlanner(buf, wanted = COLS) {
  const zip = entries(buf);
  const book = await read(buf, zip, 'xl/workbook.xml');
  const sheet = [...book.matchAll(/<sheet\b([^>]*)>/g)].find((m) => unxml(attr(m[1], 'name') ?? '') === 'Courses');
  if (!sheet) throw bad('This spreadsheet has no tab named Courses. Choose the YLS Course Planner workbook.');
  const rels = await read(buf, zip, 'xl/_rels/workbook.xml.rels');
  const rel = [...rels.matchAll(/<Relationship\b([^>]*)>/g)].find((m) => attr(m[1], 'Id') === attr(sheet[1], 'r:id'));
  const target = attr(rel?.[1] ?? '', 'Target') ?? '';
  const xml = await read(buf, zip, target.startsWith('/') ? target.slice(1) : 'xl/' + target);
  const shared = [...(await read(buf, zip, 'xl/sharedStrings.xml', true)).matchAll(/<si\b[^>]*?(?:\/>|>([\s\S]*?)<\/si>)/g)].map((m) => texts(m[1] ?? ''));
  let cols = null; const out = [];
  for (const [, body = ''] of xml.matchAll(/<row\b[^>]*?(?:\/>|>([\s\S]*?)<\/row>)/g)) {
    const cells = {};
    for (const [, a, inner = ''] of body.matchAll(/<c\b([^>]*?)(?:\/>|>([\s\S]*?)<\/c>)/g)) {
      const col = attr(a, 'r')?.replace(/\d+/g, ''), type = attr(a, 't'), v = inner.match(/<v>([\s\S]*?)<\/v>/)?.[1];
      const val = type === 'inlineStr' ? texts(inner) : v == null || type === 'e' ? '' : type === 's' ? shared[+v] ?? '' : unxml(v);
      if (col && val !== '') cells[col] = val;
    }
    if (!cols) {
      const found = Object.fromEntries(Object.entries(cells).map(([c, name]) => [name.trim(), c]));
      if (found.CRN && found['Term Code']) cols = Object.entries(wanted).map(([k, name]) => [k, found[name]]);
      continue;
    }
    const r = {}; for (const [k, c] of cols) r[k] = cells[c];
    // Stored numbers can carry float noise (4.599999999999); trim it before validating.
    for (const k of ['value', 'rating', 'rec', 'work']) if (r[k] != null && Number.isFinite(+r[k])) r[k] = String(Math.round(+r[k] * 10000) / 10000);
    out.push(r);
  }
  if (!cols) throw bad('The Courses tab has no Term Code and CRN columns.');
  return out;
}
