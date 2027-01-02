// The real catalog again, term by term: the site as it would have been with only the first 2 terms, then with each later one.  node tests/future/replay.mjs [--last=3]
// At every step the real build and its checks run on a realistic day, and the recount (tests/recount) must agree. Nothing may fail or need a person.
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { tmpdir } from 'node:os';
import { World, sourceOf } from './lib/world.mjs';
import { nextProblems } from './lib/sane.mjs';
import { compareWorld } from '../recount/compare.mjs';

const posted = (t) => (t.endsWith('03') ? `${t.slice(0, 4)}-06-20` : `${+t.slice(0, 4) - 1}-10-25`); // about when Yale puts a term up
const inTerm = (t) => (t.endsWith('03') ? `${t.slice(0, 4)}-10-05` : `${t.slice(0, 4)}-03-05`);
/** last: only this many terms, and until: none after this one, for the short run in tests/unit. -> [problem] */
export async function replay({ dir = join(process.env.FUTURE_DIR ?? tmpdir(), 'replay'), last = 99, until = '999999', frozen = false, say = console.log } = {}) {
  const from = join(sourceOf(frozen), 'raw'), all = readdirSync(from).filter((f) => /^\d{6}\.json$/.test(f)).sort().filter((f) => f.slice(0, 6) <= until).map((f) => JSON.parse(readFileSync(join(from, f), 'utf8'))), problems = [], w = new World(dir, frozen), whole = w.enrollment, listed = {};
  const first = all.slice(0, 2), later = all.slice(2), start = Math.max(0, later.length - last); let was = null;
  const step = async (r, day) => {
    w.enrollment = { ...whole, asOf: day, terms: Object.fromEntries(Object.entries(whole.terms).filter(([t]) => inTerm(t) <= day)) }; // a count is known once add/drop is over
    const b = await w.build(day), bad = [...b.problems]; if (b.next) { bad.push(...nextProblems({ day, was, next: b.next, posted: listed, calendar: w.calendar, usualSize: 200 })); const c = await compareWorld({ raw: w.raw, out: w.out, day }); bad.push(...c.problems); for (const n of c.notes) if (!notes.has(n)) { notes.add(n); say('  note: ' + n); } was = b.next; }
    say(`${day} ${r.label} -> plans ${b.next ?? '?'}, core ${b.sizes?.core} KB, ${bad.length ? bad.length + ' PROBLEMS' : 'ok'}`); for (const p of bad.slice(0, 5)) say('  ' + p); problems.push(...bad.map((p) => `${day}: ${p}`));
  }, notes = new Set();
  const add = (r, day) => { listed[r.term] = r.courses.length; const got = w.read(r, day + 'T15:00:00Z'); if (got.verdict !== 'ok') problems.push(`${day}: ${r.label} ${got.verdict}: ${got.why}`); };
  for (const r of [...first, ...later.slice(0, start)]) add(r, posted(r.term)); const base = [...first, ...later.slice(0, start)].at(-1); await step(base, inTerm(base.term));
  for (const r of later.slice(start)) for (const day of [posted(r.term), inTerm(r.term)]) { if (day === posted(r.term)) add(r, day); await step(r, day); }
  return problems;
}
if (import.meta.url === pathToFileURL(process.argv[1]).href) { const n = process.argv.find((a) => a.startsWith('--last='))?.slice(7), bad = await replay({ last: n ? +n : 99 }); console.log(`replay: ${bad.length} problems`); process.exit(bad.length ? 1 : 0); }
