// Who has taught a course. Pure functions over D (see docs/ARCHITECTURE.md).
import { seasonOf } from './format.js';
import { recordOf, since } from './record.js';

const cache = new WeakMap();
const index = (D) => { let x = cache.get(D); if (!x) cache.set(D, (x = new Map(D.profs.map((p) => [p.name, p])))); return x; };
export const profId = (name, D) => index(D).get(name)?.id ?? name.toLowerCase().normalize('NFD').replace(/\p{M}/gu, '').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
/** The last term in which a professor taught anything here. */
export const lastTaught = (name, D) => (index(D).get(name)?.off ?? []).reduce((m, o) => (o.t > m ? o.t : m), '');

/** Words that stand where a name would, while the school has not named anyone. */
const NOBODY = /^(staff|faculty|tb[ad]|to be (announced|determined)|instructor|various|vacant|unknown|n\/a)\.?$/i;
/** THE ONE TEST of who still teaches here: someone who taught a class at YLS in the last four terms. Nobody else is named as a teacher to expect, to hope for or to go by. */
export const teachesHere = (name, D) => !NOBODY.test(name) && lastTaught(name, D) >= since(D);
/** Of these classes, those of people who still teach here, or all of them where nobody does. */
export const byThoseHere = (off, D) => { const l = off.filter((o) => !o.prof.length || o.prof.some((n) => teachesHere(n, D))); return l.length ? l : off; };
/** Whom a student can hope for: everyone who taught the course and still teaches here. */
export const hopeable = (g, D) => teachers({ off: recordOf(g, D) }, D).filter((x) => teachesHere(x.name, D));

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
