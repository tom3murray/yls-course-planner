// Who usually teaches a course and how many people are usually in it. Used by the course page and by Course ideas, so both say the same.
import { termLabel, lastName } from './format.js';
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
/** "Carter 121 to 123 (2 terms), Kahan 21 to 34 (2 terms)": how many people shared the curve with each professor.
 *  Next term's professors come first, then the most recent. Two people who teach together count as one. '' without data. */
export function usualEnrollment(g, D) {
  const last = new Map(); for (const n of new Set(g.off.flatMap((o) => o.prof))) last.set(lastName(n), (last.get(lastName(n)) ?? 0) + 1);
  const short = (n) => (last.get(lastName(n)) > 1 ? n : lastName(n)), by = new Map(), who = (o) => [...o.prof].sort().join('|');
  for (const o of [...usualOff(g, D)].sort((a, b) => b.t.localeCompare(a.t))) {
    const n = sizeOf(o, D)?.n; if (!n || !o.prof.length) continue;
    const x = by.get(who(o)) ?? { prof: o.prof, ns: [], terms: new Set() }; x.ns.push(n); x.terms.add(o.t); by.set(who(o), x);
  }
  const now = new Set(g.off.filter((o) => o.t === D.next).map(who)), all = [...by].sort((a, b) => now.has(b[0]) - now.has(a[0])).map(([, x]) => x);
  const say = (name, xs) => {
    const ns = xs.flatMap((x) => x.ns), lo = Math.min(...ns), hi = Math.max(...ns), k = new Set(xs.flatMap((x) => [...x.terms])).size;
    return `${name} ${lo === hi ? lo : `${lo} to ${hi}`} (${k} ${k === 1 ? 'term' : 'terms'})`;
  };
  // Nobody chooses a class by professor where three or more teach together, as in most clinics.
  if (all.some((x) => x.prof.length > 2)) return say('', all).trim();
  const top = all.length > 5 ? all.slice(0, 4) : all, rest = all.slice(top.length);
  return [...top.map((x) => say(x.prof.map(short).join(' and '), [x])), ...(rest.length ? [say('others', rest)] : [])].join(', ');
}
/** The latest professors, for a course that no one usually teaches. */
export const lastTeachers = (g) => [...g.off].reverse().find((o) => o.prof.length)?.prof.slice(0, 2) ?? [];
const RECENT = 4;
/** How big its classes were in the last four terms it ran: "Usually 34 to 121", or "73 enrolled in Fall 2025" when it ran once. '' without data. */
export function enrollmentRange(g, D) {
  const past = usualOff(g, D).map((o) => ({ t: o.t, n: sizeOf(o, D)?.n })).filter((x) => x.n > 0), terms = [...new Set(past.map((x) => x.t))].sort().slice(-RECENT), ns = past.filter((x) => terms.includes(x.t)).map((x) => x.n);
  if (!ns.length) return '';
  const lo = Math.min(...ns), hi = Math.max(...ns);
  return terms.length < 2 ? `${lo === hi ? lo : `${lo} to ${hi}`} enrolled in ${termLabel(terms[0])}` : `Usually ${lo === hi ? lo : `${lo} to ${hi}`}`;
}
