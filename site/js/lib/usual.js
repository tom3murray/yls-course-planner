// Who usually teaches a course and how many people are usually in it. Used by the course page and the long-term list, so both say the same.
import { termLabel } from './format.js';
import { teachers } from './profhist.js';
import { sizeOf, usualOff } from './sizes.js';

/** Who usually teaches it: {list, usual}. null when no one stands out. */
export function usualTeachers(g, D) {
  const list = teachers(g, D), terms = new Set(g.off.filter((o) => o.prof.length).map((o) => o.t)).size;
  const top = list.filter((t) => t.times === list[0].times);
  if (!top.length || top.length > 4 || (terms > 1 && top[0].times * 2 < terms) || (terms > 1 && top[0].times === 1)) return null;
  // Several people at the top count only when they teach it as a team, not in sections of their own.
  if (top.length > 1 && !g.off.some((o) => top.every((t) => o.prof.includes(t.name)))) return null;
  return { list: top, usual: list.length > top.length || top[0].times < terms };
}
/** With whom, and how many people shared the curve: [{prof: [names], terms, lo, hi}], next term's professors first, then the most recent.
 *  People who teach together count as one. lo and hi are null without enrollment data. */
export function byProfessor(g, D) {
  const by = new Map(), who = (o) => [...o.prof].sort().join('|'), first = (o) => o.t !== D.next;
  for (const o of [...usualOff(g, D)].sort((a, b) => first(a) - first(b) || b.t.localeCompare(a.t))) {
    if (!o.prof.length) continue; const x = by.get(who(o)) ?? { prof: o.prof, terms: [], ns: [] }, n = sizeOf(o, D)?.n;
    if (!x.terms.includes(o.t)) x.terms.push(o.t); if (n) x.ns.push(n); by.set(who(o), x);
  }
  return [...by.values()].map(({ prof, terms, ns }) => ({ prof, terms: terms.sort(), lo: ns.length ? Math.min(...ns) : null, hi: ns.length ? Math.max(...ns) : null }));
}
/** Who taught it the last time it ran, for a course that no one usually teaches. */
export const lastTeachers = (g, D) => { const l = g.off.filter((o) => o.prof.length); return (l.filter((o) => !D || o.t < D.next).at(-1) ?? l.at(-1))?.prof.slice(0, 2) ?? []; };
const RECENT = 4;
/** How big its classes were in the last four terms it ran: "Usually 34 to 121", or "73 enrolled in Fall 2025" when it ran once. '' without data. */
export function enrollmentRange(g, D) {
  const past = usualOff(g, D).map((o) => ({ t: o.t, n: sizeOf(o, D)?.n })).filter((x) => x.n > 0), terms = [...new Set(past.map((x) => x.t))].sort().slice(-RECENT), ns = past.filter((x) => terms.includes(x.t)).map((x) => x.n);
  if (!ns.length) return '';
  const lo = Math.min(...ns), hi = Math.max(...ns);
  return terms.length < 2 ? `${lo === hi ? lo : `${lo} to ${hi}`} enrolled in ${termLabel(terms[0])}` : `Usually ${lo === hi ? lo : `${lo} to ${hi}`}`;
}
