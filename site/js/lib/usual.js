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
 *  People who only ever taught it together are one line. past: its rows from lib/past.js. lo and hi are null without enrollment data. sizes: {term: [enrolled]} of the terms we know.
 *  Terms in which no professor was named come last, with prof: []. */
export function byProfessor(g, D, past = []) {
  const by = new Map(), all = [...past, ...g.off], usual = new Set(usualOff(g, D)), named = new Set(all.filter((o) => o.prof.length).map((o) => o.t)), now = (x) => x.terms.includes(D.next);
  for (const o of all) for (const n of o.prof) by.get(n)?.push(o) ?? by.set(n, [o]);
  const lines = new Map(); for (const [n, l] of by) { const k = l.map((o) => o.id).join(), x = lines.get(k); x ? x.prof.push(n) : lines.set(k, { prof: [n], l }); }
  const termsOf = (l) => [...new Set(l.map((o) => o.t))].sort(), out = [...lines.values()].map(({ prof, l }) => {
    const main = l.filter((o) => usual.has(o)), ns = (main.length ? main : l).filter((o) => !o.past).map((o) => sizeOf(o, D)?.n).filter((n) => n > 0);
    const sizes = {}; for (const o of l) { const n = !o.past && sizeOf(o, D)?.n; if (n > 0) (sizes[o.t] ??= []).push(n); }
    return { prof, terms: termsOf(l), sizes, lo: ns.length ? Math.min(...ns) : null, hi: ns.length ? Math.max(...ns) : null };
  }).sort((a, b) => now(b) - now(a) || b.terms.filter((t) => t < D.next).at(-1)?.localeCompare(a.terms.filter((t) => t < D.next).at(-1) ?? '') || b.terms.length - a.terms.length);
  const bare = termsOf(all.filter((o) => !named.has(o.t))); return bare.length ? [...out, { prof: [], terms: bare, sizes: {}, lo: null, hi: null }] : out;
}
/** Next term's professors, in the order of its sections. They lead wherever a course says who teaches it: on its page and in the list of all courses. */
export const nextTeachers = (g, D) => [...new Set(g.off.filter((o) => o.t === D.next).flatMap((o) => o.prof))];
/** Who taught it the last time it ran, for a course that no one usually teaches. */
export const lastTeachers = (g, D) => { const l = g.off.filter((o) => o.prof.length); return (l.filter((o) => !D || o.t < D.next).at(-1) ?? l.at(-1))?.prof.slice(0, 2) ?? []; };
const RECENT = 4;
const lately = (g, D) => { // {ns: enrollment in the last four terms it ran, terms}
  const past = usualOff(g, D).map((o) => ({ t: o.t, n: sizeOf(o, D)?.n })).filter((x) => x.n > 0), terms = [...new Set(past.map((x) => x.t))].sort().slice(-RECENT); return { terms, ns: past.filter((x) => terms.includes(x.t)).map((x) => x.n) };
};
/** One number for how big its classes usually are: the middle one of those that enrollmentRange() names. null without data. */
export const usualSize = (g, D) => { const l = lately(g, D).ns.sort((a, b) => a - b); return l.length ? (l[(l.length - 1) >> 1] + l[l.length >> 1]) / 2 : null; };
/** How big its classes were in the last four terms it ran: "Usually 34 to 121", or "73 enrolled in Fall 2025" when it ran once. '' without data. */
export function enrollmentRange(g, D) {
  const { terms, ns } = lately(g, D);
  if (!ns.length) return '';
  const lo = Math.min(...ns), hi = Math.max(...ns);
  return terms.length < 2 ? `${lo === hi ? lo : `${lo} to ${hi}`} enrolled in ${termLabel(terms[0])}` : `Usually ${lo === hi ? lo : `${lo} to ${hi}`}`;
}
