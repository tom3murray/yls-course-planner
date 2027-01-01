// How regularly a course runs, by the catalog alone: in how many of the falls and springs we cover it was listed. Counts, not estimates.
import { andList, seasonOf, termLabel } from './format.js';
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
/** The years of the falls or springs in which it ran: "2025 and 2027". */
const ranIn = (g, s, D) => { const ran = new Set(recordOf(g, D).map((o) => o.t)); return D.terms.map((t) => t.code).filter((t) => seasonOf(t) === s).sort().map((t) => ran.has(t) && t.slice(0, 4)); }, yearsIn = (g, s, D) => andList(ranIn(g, s, D).filter(Boolean));
/** For a course that skips years in this season, what happened and no promise: "Every other spring so far: 2025 and 2027", "Offered 2 of the last 4 springs: 2024 and 2025", "Offered 3 of the last 4 springs". '' when it ran every time, or never.
 *  Left out the last time, it says so: "Offered 3 of the last 4 falls, not in Fall 2026". Which year of a pattern is the likelier one: offYear(). */
export function someYears(g, s, D) {
  const r = regularity(g, D)[s]; if (!r?.ran || r.ran === r.of) return ''; const l = ranIn(g, s, D);
  if (r.ran > 1 && r.of > 3 && l.every((x, i) => !i || !x !== !l[i - 1])) return `Every other ${s} so far: ${yearsIn(g, s, D)}`;
  return `Offered ${r.ran} of the last ${r.of} ${s}s${r.ran < 3 ? `: ${yearsIn(g, s, D)}` : l.at(-1) ? '' : `, not in ${termLabel(lastOf(s, D))}`}`;
}
const lastOf = (s, D) => D.terms.map((t) => t.code).filter((t) => seasonOf(t) === s).sort().at(-1);
/** Was it left out of the whole latest school year? Only once both of its semesters are in the catalog. It matters most to whoever reads "3 of the last 4 falls". */
export const missed = (g, D) => { const all = D.terms.map((t) => t.code), now = all.filter((t) => year(t) === Math.max(...all.map(year))); return now.length > 1 && !recordOf(g, D).some((o) => now.includes(o.t)); };
/** Did it run most falls (or springs), but not the latest one? Of the courses that ran two in a row and then stopped, 3 in 10 came back the year after. */
export const leftOut = (g, s, D) => { const r = regularity(g, D)[s], t = lastOf(s, D); return r.ran > 2 && !!t && !recordOf(g, D).some((o) => o.t === t); };
/** THE RULE for a course that runs every other year: is `term`, later than the catalog, a year it would skip? Only for a course that ran every other fall (or spring) and never in the other semester, so Federal Criminal Law (Fall 2023 and 2025)
 *  skips Fall 2028. Two offerings are a pattern and no promise: of the courses like these, 4 in 10 ran in the year they would have skipped (docs/FORECAST.md). So the words are "may skip", never "will not run". */
export function offYear(g, term, D) {
  const s = seasonOf(term), r = regularity(g, D), last = r.last; if (D.term.has(term) || r[s].ran < 2 || r[s === 'fall' ? 'spring' : 'fall'].ran || !someYears(g, s, D).startsWith('Every other')) return false;
  return (+term.slice(0, 4) - +last.slice(0, 4)) % 2 === 1;
}
/** "May skip Fall 2028: ran in fall 2023 and 2025". */
export const offWords = (g, term, D) => `May skip ${termLabel(term)}: ran in ${seasonOf(term)} ${yearsIn(g, seasonOf(term), D)}`;
/** THE ONE SENTENCE for how often a course runs, for every list, row, window and message: "Offered 3 of the last 4 falls", "Offered in spring 2025 and 2027", "Offered every fall and in Spring 2027", "Offered once, in Fall 2024".
 *  It counts recordOf() and leaves out no semester in which the course ran; one that it ran in once is named, so that a class of next semester is never hidden behind "3 of the last 4 falls". */
export function regularWords(g, D) {
  const r = regularity(g, D), n = r.fall.ran + r.spring.ran; if (!n) return 'Not listed since Fall 2023';
  if (n === 1) return `Offered once, in ${termLabel(r.last)}`;
  for (const [s, x, other] of [['fall', r.fall, r.spring], ['spring', r.spring, r.fall]]) if (x.ran === 2 && x.of > 2 && !x.late && !other.ran) return `Offered in ${s} ${yearsIn(g, s, D)}`; // twice, and nothing else: the years themselves say it best
  const say = (x, s) => x.ran && (x.ran === x.of ? `every ${s}` : x.late ? `the last 2 ${s}s` : x.ran === 1 ? `in ${s[0].toUpperCase()}${s.slice(1)} ${yearsIn(g, s, D)}` : `${x.ran} of the last ${x.of} ${s}s`), f = say(r.fall, 'fall'), s = say(r.spring, 'spring'); // late: only the two most recent, which is why it counts as regular
  return 'Offered ' + [f, s].filter(Boolean).join(' and ') + (r.fall.ran + r.spring.ran > 2 && missed(g, D) ? ', not this school year' : '');
}
/** The same, short, for a column or a row: "Every fall and spring", "3 of 4 falls, every spring", "Spring 2025 and 2027", "Every fall, and Spring 2027", "Once, in Fall 2024". */
export const runsWords = (g, D) => { const t = regularWords(g, D).replace(/^Offered (in (?=fall|spring))?/i, '').replace('every fall and every', 'every fall and').replaceAll('of the last ', 'of ').replace(/ and (?=every spring|the last|\d of)/, ', ').replace(/(\d{4})? and in /, (_, y) => (y ? `${y} and ` : ', and ')); return t[0].toUpperCase() + t.slice(1); };
/** The sentence beside a list of past terms, for a class of the latest term: a count that holds this class too says so. "Offered 3 of the last 4 springs, including this one". */
export const withThis = (g, D) => regularWords(g, D).replace(new RegExp(`(of the last \\d|the last 2) ${seasonOf(D.next)}s( and)?`), (x, _, and) => `${and ? x.slice(0, -4) : x}, including this one${and ? ', and' : ''}`);
