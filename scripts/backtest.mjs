// Do our estimates deserve their words? Every past term is forecast from the terms before it only, then compared with what was listed.
// Run `npm run build` first, then `node scripts/backtest.mjs`. The words and what each must earn are in docs/FORECAST.md; tests/unit/calibration.test.mjs holds them to it.
import { readFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import { indexCore } from '../site/js/lib/data.js';
import { likelyTeacher, likelyWord, TUNING } from '../site/js/lib/profhist.js';
import { chance } from '../site/js/lib/format.js';
import { forecastAll } from './forecast.mjs';

/** The catalog as it stood before terms[k] was listed. Nothing in it knows what came later, apart from which titles we have since joined into one course. */
function asOf(core, k) {
  const past = core.terms.slice(0, k), codes = new Set(past.map((t) => t.code)), offerings = core.offerings.filter((o) => codes.has(o.t)).map((o) => ({ ...o })), ids = new Set(offerings.map((o) => o.id));
  const cut = (l) => l.map((x) => ({ ...x, offered: x.offered.filter((id) => ids.has(id)) })).filter((x) => x.offered.length).map(({ fc, ...x }) => x);
  const groups = cut(core.groups); forecastAll(groups, new Map(offerings.map((o) => [o.id, o])), past);
  return indexCore({ ...core, terms: past, next: past.at(-1).code, offerings, groups, profs: cut(core.profs) });
}
/** [{term, ahead, p, y, once, last, share, who, names}]: one row per course and forecast term. ahead: 1 for the first term after the newest one known, 2 for the one after that,
 *  as on a course page. y: was it listed. who: the professor we would name, also when we are too unsure to say so on the site. names: who did teach it. */
export function backtest(core) {
  const rows = [], byId = new Map(core.offerings.map((o) => [o.id, o])), real = new Map(core.groups.map((g) => [g.id, g.offered.map((id) => byId.get(id))]));
  for (let k = 3; k < core.terms.length; k++) {
    const D = asOf(core, k);
    for (const ahead of [1, 2]) {
      const target = core.terms[k + ahead - 1]; if (!target) continue; const same = D.terms.filter((t) => t.season === target.season);
      for (const g of D.groups) {
        const ran = real.get(g.id).filter((o) => o.t === target.code), seen = new Set(g.off.map((o) => o.t)), p = g.fc[target.season]; let w = 0, hit = 0;
        same.forEach((t, i) => { const q = 0.75 ** (same.length - 1 - i); w += q; if (seen.has(t.code)) hit += q; });
        rows.push({ g: g.id, term: target.code, ahead, p, y: +(ran.length > 0), once: g.off.length === 1, last: +seen.has(same.at(-1)?.code), share: (hit + 0.1) / (w + 0.8), who: p >= 0.25 ? likelyTeacher(g, target.season, D, 0.4) : null, names: ran.flatMap((o) => o.prof) });
      }
    }
  }
  return rows;
}
export const BANDS = ['Very likely', 'Likely', 'Possible', 'Unlikely'], mean = (l, f) => (l.length ? l.reduce((s, x) => s + f(x), 0) / l.length : NaN);
/** The forecasts whose course ran with a professor named, by the word the site puts before our name: 'Probably', 'Maybe', or '' where it says that who will teach is not clear.
 *  right: it was one of the people we named. */
export const called = (rows, word) => rows.filter((r) => r.who && r.names.length && (r.who.p < TUNING.floor ? '' : likelyWord(r.who)) === word), right = (r) => +r.who.names.some((n) => r.names.includes(n));

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) {
  const core = indexCore(JSON.parse(readFileSync(new URL('../site/data/core.json', import.meta.url), 'utf8'))), all = backtest(core), pct = (x) => (Number.isNaN(x) ? '-' : (100 * x).toFixed(0) + '%');
  const line = (name, l) => console.log(name.padEnd(28), String(l.length).padStart(5), pct(mean(l, (r) => r.p)).padStart(10), pct(mean(l, (r) => r.y)).padStart(8));
  const label = (t) => core.terms.find((x) => x.code === t).label, terms = [...new Set(all.map((r) => r.term))];
  for (const ahead of [1, 2]) {
    const rows = all.filter((r) => r.ahead === ahead), base = mean(rows, (r) => r.y), brier = (f) => mean(rows, (r) => (f(r) - r.y) ** 2).toFixed(3);
    console.log(`\n== ${ahead === 1 ? 'The next unlisted term' : 'The term after that'}: ${rows.length} forecasts, ${pct(base)} listed`);
    console.log(`Brier score, lower is better: ours ${brier((r) => r.p)}, same season last year ${brier((r) => r.last)}, share of past seasons ${brier((r) => r.share)}, always ${pct(base)} ${brier(() => base)}`);
    console.log('word                             n  we said  listed');
    for (const b of BANDS) { const l = rows.filter((r) => chance(r.p) === b); line(b, l); for (const t of terms) { const x = l.filter((r) => r.term === t); if (x.length) line('    ' + label(t), x); } }
    line('seen only once', rows.filter((r) => r.once));
  }
  console.log('\n== The professor we name, when the course ran with a professor named\nword                             n  we said   right');
  for (const [word, name] of [['Probably', 'Probably'], ['Maybe', 'Maybe'], ['', 'not clear (never shown)']]) {
    const l = called(all, word), say = (t, x) => x.length && console.log(t.padEnd(28), String(x.length).padStart(5), pct(mean(x, (r) => r.who.p)).padStart(10), pct(mean(x, right)).padStart(8));
    say(name, l); for (const a of [1, 2]) say(`    ${a} term${a > 1 ? 's' : ''} ahead`, l.filter((r) => r.ahead === a)); for (const b of BANDS.slice(0, 3)) say('    course ' + b.toLowerCase(), l.filter((r) => chance(r.p) === b));
    // Many courses have only ever had one teacher, which makes the name easy. These are the others.
    say('    taught by others before', l.filter((r) => new Set(core.group.get(r.g).off.filter((o) => o.t < r.term && o.prof.length).map((o) => [...o.prof].sort().join())).size > 1));
  }
}
