// Who usually teaches a course and how many people are usually in it. Used by the course page and the long-term list, so both say the same.
import { lastName, termLabel } from './format.js';
import { teachers } from './profhist.js';
import { sizeOf, smallGroup } from './sizes.js';

/** Who usually teaches it: {list, usual}. null when no one stands out. */
export function usualTeachers(g, D) {
  const list = teachers(g, D), terms = new Set(g.off.filter((o) => o.prof.length).map((o) => o.t)).size;
  const top = list.filter((t) => t.times === list[0].times);
  if (!top.length || top.length > 4 || (terms > 1 && top[0].times * 2 < terms) || (terms > 1 && top[0].times === 1)) return null;
  // Several people at the top count only when they teach it as a team, not in sections of their own.
  if (top.length > 1 && !g.off.some((o) => top.every((t) => o.prof.includes(t.name)))) return null;
  return { list: top, usual: list.length > top.length || top[0].times < terms };
}
const known = (off, D) => off.map((o) => ({ o, t: o.t, n: sizeOf(o, D)?.n })).filter((x) => x.n > 0);
/** With whom, and how many people shared the curve: [{prof: [names], terms, lo, hi}], next term's professors first, then the most recent.
 *  lo and hi cover every class of theirs whose enrollment we know. People who only ever taught it together are one line. past: its rows from lib/past.js. lo and hi are null without enrollment data. sizes: {term: [enrolled]} of the terms we know.
 *  Terms in which no professor was named come last, with prof: []. */
export function byProfessor(g, D, past = []) {
  const by = new Map(), all = [...past, ...g.off], named = new Set(all.filter((o) => o.prof.length).map((o) => o.t)), now = (x) => x.terms.includes(D.next);
  for (const o of all) for (const n of o.prof) by.get(n)?.push(o) ?? by.set(n, [o]);
  const lines = new Map(); for (const [n, l] of by) { const k = l.map((o) => o.id).join(), x = lines.get(k); x ? x.prof.push(n) : lines.set(k, { prof: [n], l }); }
  const termsOf = (l) => [...new Set(l.map((o) => o.t))].sort(), out = [...lines.values()].map(({ prof, l }) => {
    const sizes = {}; for (const { t, n } of known(l.filter((o) => !o.past), D)) (sizes[t] ??= []).push(n);
    const ns = Object.values(sizes).flat();
    return { prof, terms: termsOf(l), sizes, lo: ns.length ? Math.min(...ns) : null, hi: ns.length ? Math.max(...ns) : null };
  }).sort((a, b) => now(b) - now(a) || b.terms.filter((t) => t < D.next).at(-1)?.localeCompare(a.terms.filter((t) => t < D.next).at(-1) ?? '') || b.terms.length - a.terms.length);
  const bare = termsOf(all.filter((o) => !named.has(o.t))); return bare.length ? [...out, { prof: [], terms: bare, sizes: {}, lo: null, hi: null }] : out;
}
/** Next term's professors, in the order of its sections. They lead wherever a course says who teaches it: on its page and in the list of all courses. */
export const nextTeachers = (g, D) => [...new Set(g.off.filter((o) => o.t === D.next).flatMap((o) => o.prof))];
/** Who taught it the last time it ran, for a course that no one usually teaches. */
export const lastTeachers = (g, D) => { const l = g.off.filter((o) => o.prof.length); return (l.filter((o) => !D || o.t < D.next).at(-1) ?? l.at(-1))?.prof.slice(0, 2) ?? []; };
/** One number to filter by, not shown: the middle size of its classes in the last four terms it ran. Small groups are never mixed with lectures here, or required
 *  first-year classes with later ones, because the middle of two kinds of class is the size of neither. null without data. */
export function usualSize(g, D) {
  const later = g.off.filter((o) => !isFirst(o)), all = known(later.length ? later : g.off.filter((o) => !smallGroup(o, D)), D), terms = [...new Set(all.map((x) => x.t))].sort().slice(-4);
  const l = all.filter((x) => terms.includes(x.t)).map((x) => x.n).sort((a, b) => a - b); return l.length ? (l[(l.length - 1) >> 1] + l[l.length >> 1]) / 2 : null;
}
const isFirst = (o) => !!o.req?.includes('first');
const range = (ns) => { const lo = Math.min(...ns), hi = Math.max(...ns); return lo === hi ? String(lo) : `${lo} to ${hi}`; };
/** THE RULE for a range of class sizes, everywhere on the site: the smallest and the largest of all the classes it speaks of whose enrollment we know. Nothing is left out
 *  as unusual or old, so a range always agrees with the table of past classes. Where that makes it wide, the page says what divides it (sizeText), and never narrows it.
 *  "16 to 123", or "73 enrolled in Fall 2025" when there was one term. '' without data. */
export function sizeRange(off, D) {
  const l = known(off, D); if (!l.length) return '';
  return range(l.map((x) => x.n)) + (l.every((x) => x.t === l[0].t) ? ` enrolled in ${termLabel(l[0].t)}` : '');
}
export const enrollmentRange = (g, D) => sizeRange(g.off, D);
/** The same for the classes that these people taught, alone or with others: "16 to 34 enrolled". '' when we know none. */
export function sizeWith(g, names, D) { const s = sizeRange(g.off.filter((o) => o.prof.some((n) => names.includes(n))), D); return s && (/enrolled/.test(s) ? s : s + ' enrolled'); }
/** Several professors taught it at once the last time, each a class of their own, as in the required first-year courses. Then no one name says who will teach it. */
export function taughtByMany(g, D) { const l = g.off.filter((o) => o.t < D.next && o.prof.length), t = l.at(-1)?.t; return new Set(l.filter((o) => o.t === t).map((o) => o.prof[0])).size > 3; }
/** The sizes in one sentence for the top of the course page: the whole range, then what divides it, by kind of class or by professor. '' without data. */
export function sizeText(g, D) {
  const whole = enrollmentRange(g, D); if (!whole) return ''; if (/enrolled/.test(whole)) return whole + '.';
  const all = known(g.off, D), later = all.some((x) => !isFirst(x.o)), kinds = new Map();
  for (const x of all) { const k = smallGroup(x.o, D) ? 'in first-year small groups' : !isFirst(x.o) ? 'in upper-level classes' : later ? 'in required first-year classes' : 'in large classes'; kinds.set(k, [...(kinds.get(k) ?? []), x.n]); }
  const said = (parts) => `${whole} enrolled in a class since ${termLabel(all.map((x) => x.t).sort()[0])}${parts.length ? ': ' + parts.join(', ') : ''}.`;
  if (kinds.size > 1) return said([...kinds].sort((a, b) => Math.min(...b[1]) - Math.min(...a[1])).map(([k, ns]) => `${range(ns)} ${k}`));
  // By professor only when one's classes are clearly bigger than another's, there are few of them, and none is long gone.
  const l = byProfessor(g, D).filter((x) => x.lo), by = [...l].sort((a, b) => a.lo - b.lo), last = g.off.filter((o) => o.t < D.next).at(-1)?.t;
  const splits = (l.length === 2 || l.length === 3) && by.every((x, i) => !i || x.lo > by[i - 1].hi) && by.at(-1).lo >= by[0].hi * 1.5 && l.every((x) => x.prof.length && x.prof.length < 3 && x.terms.some((t) => +t >= +last - 200));
  return said(splits ? l.map((x) => `${range([x.lo, x.hi])} with ${x.prof.map(lastName).join(' and ')}`) : []);
}
