// Estimates how likely each course is to be offered in future fall/spring terms. PREDICTIONS, not listings.
export function forecastAll(groups, byId, terms) {
  for (const g of groups) {
    const seen = new Set(g.offered.map((id) => byId.get(id).t));
    const p = (season) => {
      const ts = terms.filter((t) => t.season === season); let w = 0, hit = 0;
      ts.forEach((t, i) => { const k = 0.75 ** (ts.length - 1 - i); w += k; if (seen.has(t.code)) hit += k; });
      return +((hit + 0.1) / (w + 0.8)).toFixed(2);
    };
    g.fc = { fall: p('fall'), spring: p('spring') };
  }
}
