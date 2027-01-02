// What was each word of the recent record worth? Every term that has two earlier ones of its season is held out, the record is made from the terms before it alone, and then we look whether the course ran.
// Run `npm run build` first, then `node scripts/backtest.mjs`. The table is in docs/RECORD.md. Nothing here reaches a page of the site.
import { readFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import { indexCore } from '../site/js/lib/data.js';
import { seasonOf } from '../site/js/lib/format.js';
import { recordOf } from '../site/js/lib/record.js';

/** The catalog as it stood before a term was listed. Nothing in it knows what came later, apart from which titles we have since joined into one course. */
function before(core, term) {
  const offerings = core.offerings.filter((o) => o.t < term).map((o) => ({ ...o })), ids = new Set(offerings.map((o) => o.id)), terms = core.terms.filter((t) => t.code < term), cut = (l) => l.map(({ record, ...x }) => ({ ...x, offered: x.offered.filter((id) => ids.has(id)) })).filter((x) => x.offered.length);
  return indexCore({ terms, next: terms.at(-1).code, offerings, groups: cut(core.groups), profs: cut(core.profs) });
}
/** [{term, g, level, ran, of, came}]: one row per course and held out term. came: was it listed in it. */
export function backtest(core) {
  const rows = [], codes = core.terms.map((t) => t.code).filter((t) => /0[13]$/.test(t)).sort();
  for (const term of codes) {
    const s = seasonOf(term); if (codes.filter((t) => t < term && seasonOf(t) === s).length < 2) continue;
    const D = before(core, term); for (const g of D.groups) { const { level, ran, of } = g.record[s]; rows.push({ term, g: g.id, level: level === 'new' && !ran ? 'newer' : level, ran, of, came: recordOf(core.group.get(g.id), core).some((o) => o.t === term) }); }
  }
  return rows;
}
export const WORDS = { every: 'Every fall', most: 'Most falls', some: 'Some falls', new: 'New, one class in that season', newer: 'New, none in that season yet', past: 'Not lately', none: 'Not in this season lately' };

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) {
  const core = indexCore(JSON.parse(readFileSync(new URL('../site/data/core.json', import.meta.url), 'utf8'))), rows = backtest(core), line = (name, l) => console.log(`| ${name} | ${l.length} | ${l.filter((r) => r.came).length} | ${l.length ? Math.round((100 * l.filter((r) => r.came).length) / l.length) + '%' : ''} |`);
  console.log(`Terms held out: ${[...new Set(rows.map((r) => core.term.get(r.term).label))].join(', ')}\n\n| The word before the term | Courses | Ran in it | Share |\n|---|---|---|---|`);
  for (const [level, name] of Object.entries(WORDS)) line(name, rows.filter((r) => r.level === level));
  console.log('\nBy count\n'); for (const k of [...new Set(rows.filter((r) => r.ran && r.level !== 'new').map((r) => `${r.ran} of ${r.of}`))].sort()) line(k, rows.filter((r) => r.level !== 'new' && `${r.ran} of ${r.of}` === k));
}
