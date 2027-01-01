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
  floor: 0.7,     // below this p, likelyTeacher names no one and the page says it is not clear yet: such names were right little more than half the time (scripts/backtest.mjs)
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
    const id = profId(name, D), raw = s / (total + T.shrink), away = (x.last.get(id) ?? '') < recent;
    return { id, name, p: +(away ? raw * T.idle : raw).toFixed(2), raw, away }; // raw: their share of this course alone. away: no class at YLS lately
  }).sort((a, b) => b.p - a.p || a.name.localeCompare(b.name));
}

/** Everyone we know to have taught it, the likeliest for this season first. For when no one stands out. */
export const recentTeachers = (group, season, D) => rank(group, season, D);
/** The word before the name that likelyTeacher() gives. There is only one: we name someone, or it is not clear yet. Not "Likely", which speaks of the course. */
export const likelyWord = () => 'Probably';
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

// Everyone who shares the top estimate and taught in one team last time, in the catalog's own order (the lead is listed first). With them whoever of that team is a regular: taught it in each of the last two terms it ran in this
// season, and the last time it ran at all. In a clinic 87 of 100 of these taught it again, and the lead alone made the clinic look as if they had left (docs/FORECAST.md).
function teamOf(group, ranked, season) {
  const top = ranked[0], tied = ranked.filter((r) => top.p - r.p < 0.05), equal = ranked.filter((r) => Math.abs(top.raw - r.raw) < 0.05);
  const hist = byTerm(group), ran = [...hist.keys()].sort(), here = ran.filter((t) => seasonOf(t) === season).slice(-2), regular = (r) => here.length > 1 && [...here, ran.at(-1)].every((t) => hist.get(t).has(r.name));
  const last = [...group.off].sort((a, b) => (a.t < b.t ? -1 : a.t > b.t ? 1 : 0)).filter((o) => o.prof.includes(top.name)).at(-1);
  return tied.every((r) => last.prof.includes(r.name)) ? last.prof.map((n) => tied.find((r) => r.name === n) ?? equal.find((r) => r.name === n) ?? ranked.find((r) => r.name === n && regular(r))).filter(Boolean) : null; // null: a split history
}
const teamName = (l) => (l.length === 1 ? l[0] : l.length === 2 ? l.join(' and ') : l.length === 3 ? `${l[0]}, ${l[1]}, and ${l[2]}` : `${l[0]}, ${l[1]}, and ${l.length - 2} others`);

// name is ready to print: one person or the whole team. id and p belong to the first of them; names lists everyone.
export function likelyTeacher(group, season, D, floor = TUNING.floor) {
  const ranked = rank(group, season, D);
  if (!ranked.length || ranked[0].p < floor) return null;
  const team = teamOf(group, ranked, season); if (!team) return null; // co-teachers tie with each other, also one who teaches nothing else here; other ties mean we cannot say
  if (team.every((x) => x.away)) return null; // no past term tests such a name (scripts/backtest.mjs), so the pages say "Taught by"
  const names = team.map((x) => x.name);
  return { id: team[0].id, name: teamName(names), names, p: team[0].p, why: explain(group, season, D, names[0]) };
}
