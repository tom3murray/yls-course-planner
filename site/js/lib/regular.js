// Yearlong courses, and the units of a class that is not listed yet. When a course ran: lib/record.js.
import { seasonOf, termLabel } from './format.js';
// ---- yearlong courses. The build reads them from the descriptions (scripts/relations.mjs): group.yl {from?, u?}.
/** Can a new student start it in this season? Most courses: yes. */
export const startsIn = (g, season) => !g?.yl?.from || g.yl.from === season;
/** The first term in which it ran yearlong, for a course that took one term before: "Fall 2025". '' for any other, because its record then shows terms that the rule of today does not fit. */
export const yearSince = (g) => { const l = g?.yl ? g.off : [], i = l.findLastIndex((o) => !o.yl); return i < 0 || !l[i + 1] ? '' : termLabel(l[i + 1].t); };
/** "Yearlong, starts in fall", "Yearlong since Fall 2025, starts in fall", or ''. */
export const yearWords = (g) => (!g?.yl ? '' : `Yearlong${yearSince(g) && ` since ${yearSince(g)}`}${g.yl.from ? `, starts in ${g.yl.from}` : ''}`);
/** The units one half counts when the student has not divided them: half of the total, and the larger part in spring. null when the catalog gives no total. */
export const halfUnits = (g, term) => (g?.yl?.u ? (seasonOf(term) === 'fall' ? Math.floor : Math.ceil)(g.yl.u / 2) : null);

// ---- units of a class that is not listed yet
const same = (o) => `${o.u}|${o.u2 ?? ''}`;
/** THE RULE for the units of a course in a term without a listing. With a professor hoped for whose last two terms of it carried the same units: those. Else the units most of its classes in its
 *  last four terms carried, and of equals the latest. Returns the past class that stands for it, or null. */
export function usualClass(g, D, prof) {
  const all = (g?.off ?? []).filter((o) => o.u != null), rec = g?.yl ? all.filter((o) => o.yl) : all, last = (l, n) => { const t = [...new Set(l.map((o) => o.t))].slice(-n); return l.filter((o) => t.includes(o.t)); };
  const mine = prof ? last(rec.filter((o) => o.prof.includes(prof)), 2) : []; if (mine.length && mine.every((o) => same(o) === same(mine[0]))) return mine.at(-1);
  const l = last(rec, 4), n = new Map(); for (const o of l) n.set(same(o), (n.get(same(o)) ?? 0) + 1);
  const top = Math.max(0, ...n.values()); return l.findLast((o) => n.get(same(o)) === top) ?? null;
}
/** Its units for a list over the years, {u, u2}: the usual ones, and those of next semester's classes where they differ, so that the list never denies a class that stands on the schedule. */
export function unitSpan(g, D) {
  const x = usualClass(g, D); if (!x) return null; const l = [x, ...g.off.filter((o) => o.t === D.next && o.u != null)], u = Math.min(...l.map((o) => o.u)), hi = Math.max(...l.map((o) => o.u2 || o.u));
  return { u, u2: hi > u ? hi : 0 };
}
