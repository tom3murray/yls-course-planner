// How well the bulletin rows agree with the public catalog, for the terms that both cover:  node scripts/bulletins/measure.mjs [--list]
// The bulletin is a plan printed months before the term, so a class that differs is not always a reading error.
import { readFileSync, readdirSync } from 'node:fs';
import { baseTitle, slug } from '../titles.mjs';
import { listed, people } from '../diff.mjs';
import { splitName, plain } from './match.mjs';

const at = (rel) => new URL('../../data/' + rel, import.meta.url), json = (f) => JSON.parse(readFileSync(at(f), 'utf8'));
const show = process.argv.includes('--list'), sum = { bulletin: 0, catalog: 0, both: 0, title: 0, titleOf: 0, u: 0, uOf: 0, named: 0, namesRight: 0, namesAll: 0, sameTeam: 0, teamOf: 0 };
const pct = (a, b) => `${((100 * a) / b).toFixed(1)}% (${a} of ${b})`;
const key = (n) => { const x = splitName(n); return plain(x.last).split(' ').at(-1) + ' ' + plain(x.first)[0]; };
for (const f of readdirSync(at('raw/')).filter((f) => /^\d{4}0[13]\.json$/.test(f)).sort()) {
  const term = f.slice(0, 6); let b; try { b = json(`bulletins/${term}.json`).rows; } catch { continue; }
  const cat = new Map(), bul = new Map(), put = (m, k, v) => m.set(k, [...(m.get(k) ?? []), v]);
  for (const c of json(`raw/${f}`).courses.filter(listed)) put(cat, c.num, c);
  for (const r of b) put(bul, r.num, r);
  sum.bulletin += bul.size; sum.catalog += cat.size;
  for (const [num, rs] of bul) {
    const cs = cat.get(num); if (!cs) { if (show) console.log(term, num, 'only in the bulletin:', rs[0].title); continue; }
    sum.both++;
    const titles = new Set(cs.map((c) => slug(baseTitle(c.title)))); sum.titleOf++; const same = titles.has(slug(baseTitle(rs[0].title))); if (same) sum.title++; else if (show) console.log(term, num, 'title:', rs[0].title, '<>', cs[0].title);
    if (rs[0].u != null) { sum.uOf++; const ok = cs.some((c) => c.uLo === rs[0].u && Math.max(c.uHi, c.uLo) === (rs[0].u2 ?? rs[0].u)); if (ok) sum.u++; else if (show) console.log(term, num, 'units:', rs[0].u, rs[0].u2 ?? '', '<>', cs[0].uLo, cs[0].uHi, rs[0].title); }
    const mine = new Set(rs.flatMap((r) => r.prof).map(key)), theirs = new Set(cs.flatMap((c) => people(c.instructors)).map(key));
    if (mine.size && theirs.size) { const hit = [...mine].filter((n) => theirs.has(n)).length; sum.named += mine.size; sum.namesRight += hit; sum.namesAll += theirs.size; sum.teamOf++; if (hit === mine.size && hit === theirs.size) sum.sameTeam++; else if (show) console.log(term, num, 'people:', [...mine].join(', '), '<>', [...theirs].join(', ')); }
  }
}
console.log(`course numbers: precision ${pct(sum.both, sum.bulletin)}, recall ${pct(sum.both, sum.catalog)}
same title: ${pct(sum.title, sum.titleOf)}
same units: ${pct(sum.u, sum.uOf)}
people: precision ${pct(sum.namesRight, sum.named)}, recall ${pct(sum.namesRight, sum.namesAll)}, whole team the same ${pct(sum.sameTeam, sum.teamOf)}`);
