// Who has taught a course, and who would likely teach it next. Pure functions over D (see docs/ARCHITECTURE.md).
// Everything from likelyTeacher and profChance is an ESTIMATE; label it as one wherever it is shown.
import { seasonOf } from './format.js';

// Tuned by hiding the latest terms and predicting them (tests/unit/profhist.test.mjs prints the hit rate).
export const TUNING = {
  decay: 0.8,     // weight kept per year of age
  other: 0.35,    // weight of a term in the other season
  shrink: 0.25,   // pulls p down when there is little history
  idle: 0.8,      // multiplier if the person taught nothing at YLS in the last `window` terms
  window: 2,
  floor: 0.4,     // below this p, likelyTeacher says nothing
};

const cache = new WeakMap();
function index(D) {
  let x = cache.get(D);
  if (!x) {
    x = { id: new Map(D.profs.map((p) => [p.name, p.id])), last: new Map(), codes: D.terms.map((t) => t.code).sort() };
    for (const p of D.profs) x.last.set(p.id, p.off.reduce((m, o) => (o.t > m ? o.t : m), ''));
    cache.set(D, x);
  }
  return x;
}
export const profId = (name, D) => index(D).id.get(name) ?? name.toLowerCase().normalize('NFD').replace(/\p{M}/gu, '').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');

// term code -> Set of names who taught the course that term
function byTerm(group) {
  const m = new Map();
  for (const o of group.off) { if (!o.prof.length) continue; const s = m.get(o.t) ?? new Set(); o.prof.forEach((n) => s.add(n)); m.set(o.t, s); }
  return m;
}

export function teachers(group, D) {
  const m = new Map();
  for (const [t, names] of [...byTerm(group)].sort((a, b) => a[0].localeCompare(b[0]))) {
    for (const name of names) {
      const r = m.get(name) ?? { id: profId(name, D), name, times: 0, terms: [], last: t, fall: 0, spring: 0 };
      r.times++; r.terms.push(t); r.last = t; r[seasonOf(t)]++; m.set(name, r);
    }
  }
  return [...m.values()].sort((a, b) => b.times - a.times || b.last.localeCompare(a.last) || a.name.localeCompare(b.name));
}

// Ranked estimate for one season: [{id,name,p}]. p = chance this person teaches it, IF the course runs.
function rank(group, season, D, T = TUNING) {
  const x = index(D), hist = byTerm(group), end = x.codes.length - 1, score = new Map();
  let total = 0;
  for (const [t, names] of hist) {
    const age = (end - x.codes.indexOf(t)) / 2; // two terms a year
    const w = T.decay ** age * (seasonOf(t) === season ? 1 : T.other);
    total += w;
    for (const n of names) score.set(n, (score.get(n) ?? 0) + w);
  }
  const recent = x.codes[Math.max(0, x.codes.length - T.window)];
  return [...score].map(([name, s]) => {
    const id = profId(name, D);
    let p = s / (total + T.shrink);
    if ((x.last.get(id) ?? '') < recent) p *= T.idle;
    return { id, name, p: +p.toFixed(2) };
  }).sort((a, b) => b.p - a.p || a.name.localeCompare(b.name));
}

const plural = (season, n) => (n === 1 ? season : season + 's');
function explain(group, season, D, name) {
  const hist = byTerm(group), codes = index(D).codes;
  const mine = (t) => hist.get(t)?.has(name);
  const same = codes.filter((c) => seasonOf(c) === season);
  const k = same.filter(mine).length;
  if (k) {
    const n = Math.min(same.length, 4), got = same.slice(-n).filter(mine).length;
    if (got) return `Taught it in ${got} of the last ${n} ${plural(season, n)}`;
    return `Taught it in ${k} earlier ${plural(season, k)}`;
  }
  const other = season === 'fall' ? 'spring' : 'fall';
  const j = codes.filter((c) => seasonOf(c) === other && mine(c)).length;
  return `Taught it in ${j} ${plural(other, j)}, but in no ${season} on record`;
}

// Estimate of one person's chance of teaching this course in a season, given that it runs.
export const profChance = (group, season, D, id) => rank(group, season, D).find((r) => r.id === id)?.p ?? 0;

export function likelyTeacher(group, season, D) {
  const [top, second] = rank(group, season, D);
  if (!top || top.p < TUNING.floor) return null;
  // Co-teachers tie with each other; that is not a split history.
  const together = second && group.off.every((o) => o.prof.includes(top.name) === o.prof.includes(second.name));
  if (second && !together && top.p - second.p < 0.05) return null;
  return { id: top.id, name: top.name, p: top.p, why: explain(group, season, D, top.name) };
}
