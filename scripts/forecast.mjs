// Estimates how likely each course is to be offered in future fall/spring terms. PREDICTIONS, not listings.
// A small ridge-regularised logistic regression, refit at every build on "history so far -> was it offered next?"
// examples from the listed terms. See docs/FORECAST.md and scripts/backtest.mjs.
import { ALIASES } from './titles.mjs';

const RIDGE = 1;
const sigmoid = (z) => 1 / (1 + Math.exp(-z));
const main = (t) => t.season === 'fall' || t.season === 'spring';

// What was known about one course before term number k.
function history(g, byId, terms) {
  const at = terms.map(() => []);
  const index = new Map(terms.map((t, i) => [t.code, i]));
  for (const id of g.offered) { const o = byId.get(id); const i = index.get(o.t); if (i !== undefined) at[i].push(o); }
  return at;
}

function features(at, k, season, terms, profTerms) {
  const before = (i) => i < k;
  const same = terms.map((t, i) => i).filter((i) => before(i) && terms[i].season === season);
  const other = terms.map((t, i) => i).filter((i) => before(i) && terms[i].season !== season);
  const had = (i) => (i !== undefined && at[i].length > 0 ? 1 : 0);
  const rate = (ix) => {
    let w = 0, hit = 0;
    ix.forEach((i, j) => { const q = 0.75 ** (ix.length - 1 - j); w += q; hit += q * had(i); });
    return (hit + 0.25) / (w + 1);
  };
  const streak = same.length > 1 && same.every(had) ? same.length / 4 : 0; // offered every time this season came round
  let n = 0, last = [];
  for (let i = 0; i < k; i++) if (at[i].length) { n++; last = at[i]; }
  const o = last[0];
  // Share of the latest instructors' experience: professors seen in many terms are regular faculty.
  const regular = Math.max(0, ...last.flatMap((x) => x.prof).map((p) => {
    let c = 0; for (const i of profTerms.get(p) ?? []) if (i < k) c++;
    return c / k;
  }));
  return [
    1,
    had(same.at(-1)),                                  // offered last time this season came round
    rate(same),                                        // how often in this season, recent years count more
    rate(other),                                       // how often in the other season
    had(k - 1) || had(k - 2),                          // listed within the past year
    n === 1 ? 1 : 0,                                   // only ever seen once
    !had(same.at(-1)) && had(same.at(-2)),             // possible alternate-year course
    regular,
    o?.en === 'clinic' || /clinic|fieldwork/i.test(o?.title ?? '') ? 1 : 0,
    /^(reading group|rdggrp)/i.test(o?.title ?? '') ? 1 : 0,
    o?.req?.includes('first') && had(same.at(-1)), // required first-term course in its usual season
    o?.req?.includes('first') && !had(same.at(-1)), // and in the season it does not run
    streak,
    other.some(had) ? 0 : streak,                      // the same, for a course that runs only in this season
  ].map(Number);
}

// Newton's method for ridge logistic regression (the intercept is not penalised).
function fit(X, y) {
  const d = X[0].length, w = new Array(d).fill(0);
  for (let it = 0; it < 12; it++) {
    const grad = w.map((v, j) => (j ? RIDGE * v : 0));
    const H = w.map((_, j) => w.map((__, l) => (j === l ? (j ? RIDGE : 1e-6) : 0)));
    X.forEach((x, i) => {
      const p = sigmoid(x.reduce((s, v, j) => s + v * w[j], 0)), q = p * (1 - p);
      for (let j = 0; j < d; j++) {
        if (!x[j]) continue;
        grad[j] += (p - y[i]) * x[j];
        for (let l = 0; l < d; l++) H[j][l] += q * x[j] * x[l];
      }
    });
    // Solve H step = grad by Gaussian elimination (H is positive definite).
    const A = H.map((r, j) => [...r, grad[j]]);
    for (let c = 0; c < d; c++) for (let r = 0; r < d; r++) {
      if (r === c) continue;
      const f = A[r][c] / A[c][c];
      for (let l = c; l <= d; l++) A[r][l] -= f * A[c][l];
    }
    for (let j = 0; j < d; j++) w[j] -= A[j][d] / A[j][j];
  }
  return w;
}

// Used only when there is too little history to fit (fewer than three terms).
const fallback = (x) => Math.min(0.85, x[2] * 0.9);

const plural = (season, n) => (n === 1 ? season : season + 's');
function why(at, season, terms) {
  const ix = terms.map((t, i) => i).filter((i) => terms[i].season === season);
  const hits = ix.filter((i) => at[i].length).length;
  const all = at.map((a, i) => i).filter((i) => at[i].length);
  if (all.length === 1) return `Listed only once so far (${terms[all[0]].label}), so this is a weak guess.`;
  if (!ix.length) return 'No past terms of this season to go on.';
  const span = ix.length === 1 ? `the one ${season} on record` : `the last ${ix.length} ${plural(season, ix.length)}`;
  if (!hits) return `Not offered in ${ix.length === 1 ? span : 'any of ' + span}.`;
  const tail = at[ix.at(-1)].length ? '' : `, but not in ${terms[ix.at(-1)].label}`;
  return `Offered in ${hits} of ${span}${tail}.`;
}

export function forecastAll(groups, byId, allTerms) {
  const terms = allTerms.filter(main).sort((a, b) => a.code.localeCompare(b.code));
  const K = terms.length;
  const hist = groups.map((g) => history(g, byId, terms));
  const profTerms = new Map();
  for (const at of hist) at.forEach((a, i) => a.forEach((o) => o.prof.forEach((p) => {
    if (!profTerms.has(p)) profTerms.set(p, new Set());
    profTerms.get(p).add(i);
  })));
  const X = [], y = [];
  for (let k = 2; k < K; k++) for (const at of hist) {
    if (!at.slice(0, k).some((a) => a.length)) continue;
    X.push(features(at, k, terms[k].season, terms, profTerms));
    y.push(at[k].length ? 1 : 0);
  }
  const w = X.length >= 50 ? fit(X, y) : null;
  groups.forEach((g, n) => {
    const at = hist[n];
    const p = (season) => {
      const x = features(at, K, season, terms, profTerms);
      const v = w ? sigmoid(x.reduce((s, f, j) => s + f * w[j], 0)) : fallback(x);
      return +Math.min(0.95, Math.max(0.02, v)).toFixed(2);
    };
    g.fc = { fall: p('fall'), spring: p('spring') };
    g.fcWhy = { fall: why(at, 'fall', terms), spring: why(at, 'spring', terms) };
    const old = Object.keys(ALIASES).filter((a) => ALIASES[a] === g.id);
    if (old.length) g.aliases = old;
  });
}
