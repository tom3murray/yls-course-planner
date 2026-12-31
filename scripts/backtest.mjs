// Rolling-origin backtest of the recurrence estimates: forecast term k using only terms before k.
// Run `npm run build` first, then `node scripts/backtest.mjs`.
import { readFile } from 'node:fs/promises';
import { indexCore } from '../site/js/lib/data.js';
import { forecastAll } from './forecast.mjs';

const core = indexCore(JSON.parse(await readFile(new URL('../site/data/core.json', import.meta.url), 'utf8')));
const byId = new Map(core.offerings.map((o) => [o.id, o]));
const rows = [];
for (let k = 3; k < core.terms.length; k++) {
  const past = core.terms.slice(0, k), target = core.terms[k], season = target.season;
  const codes = new Set(past.map((t) => t.code));
  const groups = core.groups.map((g) => ({ id: g.id, offered: g.offered.filter((id) => codes.has(byId.get(id).t)) })).filter((g) => g.offered.length);
  forecastAll(groups, byId, past);
  const actual = new Map(core.groups.map((g) => [g.id, g.offered.some((id) => byId.get(id).t === target.code) ? 1 : 0]));
  const same = past.filter((t) => t.season === season);
  for (const g of groups) {
    const seen = new Set(g.offered.map((id) => byId.get(id).t));
    let w = 0, hit = 0;
    same.forEach((t, i) => { const q = 0.75 ** (same.length - 1 - i); w += q; if (seen.has(t.code)) hit += q; });
    rows.push({ y: actual.get(g.id), model: g.fc[season], last: seen.has(same.at(-1)?.code) ? 1 : 0, weighted: (hit + 0.1) / (w + 0.8), once: g.offered.length === 1 });
  }
}
const base = rows.reduce((s, r) => s + r.y, 0) / rows.length;
rows.forEach((r) => { r.base = base; });
const pct = (a, b) => (b ? (100 * a / b).toFixed(0) + '%' : '-');
console.log(`${rows.length} course-term forecasts, targets ${core.terms[3].label} to ${core.terms.at(-1).label}; ${(100 * base).toFixed(0)}% were offered\n`);
console.log('method                     Brier   >=0.75 precision (n)   >=0.5 precision (n)   recall at 0.5');
for (const [name, key] of [['model', 'model'], ['offered same season last', 'last'], ['weighted share (old)', 'weighted'], ['overall base rate', 'base']]) {
  const brier = rows.reduce((s, r) => s + (r[key] - r.y) ** 2, 0) / rows.length;
  const at = (t) => { const a = rows.filter((r) => r[key] >= t); return [a.filter((r) => r.y).length, a.length]; };
  const [h75, n75] = at(0.75), [h50, n50] = at(0.5);
  console.log(name.padEnd(26), brier.toFixed(3), '  ', `${pct(h75, n75)} (${n75})`.padEnd(22), `${pct(h50, n50)} (${n50})`.padEnd(21), pct(h50, rows.filter((r) => r.y).length));
}
console.log('\nwording      range       n    mean forecast   actually offered');
for (const [label, lo, hi] of [['Very likely', 0.75, 2], ['Likely', 0.5, 0.75], ['Possible', 0.25, 0.5], ['Unlikely', 0, 0.25]]) {
  const a = rows.filter((r) => r.model >= lo && r.model < hi);
  console.log(label.padEnd(12), `${lo}-${Math.min(hi, 1)}`.padEnd(10), String(a.length).padStart(5), '  ', pct(a.reduce((s, r) => s + r.model, 0), a.length).padStart(8), '      ', pct(a.filter((r) => r.y).length, a.length).padStart(8));
}
const once = rows.filter((r) => r.once);
console.log(`\ncourses seen once: n=${once.length}, mean forecast ${pct(once.reduce((s, r) => s + r.model, 0), once.length)}, offered ${pct(once.filter((r) => r.y).length, once.length)}`);
