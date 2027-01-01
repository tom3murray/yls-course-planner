// How regularly a course runs, by the catalog alone: in how many of the falls and springs we cover it was listed. Counts, not estimates.
import { nextTermCode, seasonOf, termLabel } from './format.js';
const year = (t) => +t.slice(0, 4) - (seasonOf(t) === 'spring' ? 1 : 0); // Fall 2025 and Spring 2026 are one school year
/** THE RULE for a coming fall or spring, as a number from 0 to 1: only how many of that season's past terms had the course, so no word can contradict the record beside it.
 *  More terms never give less. One past term alone counts as one of two. The build stores it as g.fc; the curve is fitted to what past terms led to (docs/FORECAST.md). */
export const seasonChance = (ran, of) => (of ? +(0.05 + 0.75 * (ran / Math.max(2, of)) ** 1.5).toFixed(2) : 0.05);
/** Is it at least Possible in a coming fall or spring? */
export const expectedIn = (g, season) => (g.fc?.[season] ?? 0) >= 0.25;
/** The whole record of a course: its own classes and, for a class that was divided into tracks or renamed by halves (g.was), those from before, when the two were one. Oldest first.
 *  Everything that says how often a course runs counts these, and the history shows them, so neither says "Not offered" of a term in which it ran undivided. */
export const recordOf = (g, D) => { const off = g.off ?? [], was = g.was && D.group?.get(g.was); return was ? [...was.off.filter((o) => o.t < off[0]?.t), ...off] : off; };
/** {fall: {ran, of}, spring: {ran, of}, years, of, last, regular, season: 'fall' | 'spring' | 'either'}. season: when to plan it. */
export function regularity(g, D) {
  const ran = new Set(recordOf(g, D).map((o) => o.t)), side = (s) => { const l = D.terms.filter((t) => seasonOf(t.code) === s); return { ran: l.filter((t) => ran.has(t.code)).length, of: l.length, late: l.length > 2 && l.every((t, i) => ran.has(t.code) === i >= l.length - 2) }; };
  const fall = side('fall'), spring = side('spring'), all = [...new Set(D.terms.map((t) => year(t.code)))].sort(), on = new Set([...ran].map(year)), years = all.filter((y) => on.has(y)).length;
  // Regular: every school year, or the same semester three times or both of the last two times, which is all that a newer course can show.
  const lately = (s) => { const l = D.terms.filter((t) => seasonOf(t.code) === s).slice(-2); return l.length > 1 && l.every((t) => ran.has(t.code)); };
  const regular = all.length > 1 && years === all.length || fall.ran >= 3 || spring.ran >= 3 || lately('fall') || lately('spring');
  const season = g.yl?.from ? g.yl.from : !spring.ran || fall.ran - spring.ran >= 2 ? (fall.ran ? 'fall' : 'either') : !fall.ran || spring.ran - fall.ran >= 2 ? 'spring' : 'either';
  return { fall, spring, years, of: all.length, last: [...ran].sort().at(-1) ?? '', regular, season };
}
// ---- yearlong courses. The build reads them from the descriptions (scripts/relations.mjs): group.yl {from?, u?}.
/** Can a new student start it in this season? Most courses: yes. */
export const startsIn = (g, season) => !g?.yl?.from || g.yl.from === season;
/** "Yearlong, starts in fall", or ''. */
export const yearWords = (g) => (!g?.yl ? '' : `Yearlong${g.yl.from ? `, starts in ${g.yl.from}` : ''}`);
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
/** "Offered 2 of the last 4 springs", for a course that skips years in this season. '' when it ran every time, or never. */
export function someYears(g, s, D) { const r = regularity(g, D)[s]; return r?.ran && r.ran < r.of ? `Offered ${r.ran} of the last ${r.of} ${s}s` : ''; }
/** "Offered 3 of the last 4 falls", "Offered every fall and 2 of the last 4 springs", "Offered once, in Fall 2024". */
export function regularWords(g, D) {
  const r = regularity(g, D), n = r.fall.ran + r.spring.ran; if (!n) return 'Not listed since Fall 2023';
  if (n === 1) return `Offered once, in ${termLabel(r.last)}`;
  const say = (x, s) => x.ran && (x.ran === x.of ? `every ${s}` : x.late ? `the last 2 ${s}s` : `${x.ran} of the last ${x.of} ${s}s`), f = say(r.fall, 'fall'), s = say(r.spring, 'spring'); // late: only the two most recent, which is why it counts as regular
  return 'Offered ' + [f, s].filter(Boolean).join(' and ');
}
