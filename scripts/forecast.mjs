// Estimates how likely each course is to be offered in a future fall or spring term. PREDICTIONS, not listings.
// One rule, the same the pages count by: in how many of the past falls (or springs) it ran. See docs/FORECAST.md and scripts/backtest.mjs.
import { ALIASES } from './titles.mjs';
import { seasonChance } from '../site/js/lib/regular.js';

export function forecastAll(groups, byId, terms) {
  const ids = new Map(groups.map((g) => [g.id, g.offered]));
  for (const g of groups) {
    const first = g.offered.map((id) => byId.get(id).t).sort()[0], before = (ids.get(g.was) ?? []).filter((id) => byId.get(id).t < first); // recordOf() in regular.js: a divided class also ran while it was whole
    const ran = new Set([...before, ...g.offered].map((id) => byId.get(id).t));
    const p = (season) => { const same = terms.filter((t) => t.season === season); return seasonChance(same.filter((t) => ran.has(t.code)).length, same.length); };
    g.fc = { fall: p('fall'), spring: p('spring') };
    const old = Object.keys(ALIASES).filter((a) => ALIASES[a] === g.id);
    if (old.length) g.aliases = old;
  }
}
