// Who has taught a course. Pure functions over D (see docs/ARCHITECTURE.md).
import { seasonOf } from './format.js';

const cache = new WeakMap();
const index = (D) => { let x = cache.get(D); if (!x) cache.set(D, (x = new Map(D.profs.map((p) => [p.name, p])))); return x; };
export const profId = (name, D) => index(D).get(name)?.id ?? name.toLowerCase().normalize('NFD').replace(/\p{M}/gu, '').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
/** The last term in which a professor taught anything here. */
export const lastTaught = (name, D) => (index(D).get(name)?.off ?? []).reduce((m, o) => (o.t > m ? o.t : m), '');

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
