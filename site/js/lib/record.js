// THE RECORD: in which of the last four falls and springs a course ran. Facts about the past and no forecast. The one place that counts them and words them: every list, filter, order, window, warning and page reads it here.
// The rule and how often courses at each word ran the next time: docs/RECORD.md.
import { andList, nextTermCode, seasonOf, termLabel } from './format.js';
export const SIDES = ['fall', 'spring'], OTHER = { fall: 'spring', spring: 'fall' };
const yearOf = (t) => t.slice(0, 4) - !t.endsWith('03'); // the school year, by its fall
const LAST = 4, YEARS = 4, FRESH = 4 /* a course is new when two full years before it are on record without it. Seen first in the second term on record, it may be old */, low = (x) => x[0].toLowerCase() + x.slice(1);

/** The falls and springs that the catalog covers, oldest first. A term without classes, or one that is only partly posted, is not covered. indexCore() works it out once. */
export const coveredTerms = ({ terms, byTerm, posting, next }) => terms.map((t) => t.code).filter((t) => /0[13]$/.test(t) && !(t > next) && byTerm?.get(t)?.length !== 0 && !posting?.some((p) => p.code === t)).sort();
const covered = (D) => D.covered ?? coveredTerms(D);
/** The last four covered terms of a season, oldest first. */
export const windowOf = (s, D) => covered(D).filter((t) => seasonOf(t) === s).slice(-LAST);
/** The first of the last four main terms: whoever taught nothing since is not named any more. */
export const since = (D) => covered(D).slice(-LAST)[0] ?? '';

/** Was there a class? One that nobody took (`none`, from the enrollment of its finished term, set by scripts/build-data.mjs) was listed and did not run. */
export const held = (o) => !o.none;
/** All classes of a course, oldest first: its own and, for one that was divided or renamed by halves (g.was), those from before, when the two were one. The history shows the same. since: its first listing, where that is older than what core.json holds. */
export const recordOf = (g, D) => { const off = g.off ?? [], was = g.was && D.group?.get(g.was); return was ? [...was.off.filter((o) => o.t < (g.since ?? off[0]?.t)), ...off] : off; };

/** Did another course have the number of this one until it came, and then run no more? Then it may be that course with a new name and a new text, which nobody can tell, so no word says that it began. A number that several courses share says nothing. */
const numbers = new WeakMap();
function named(g, D) {
  const o = g.off?.[0]; if (!o?.num || !D.offerings) return false; let m = numbers.get(D.offerings); if (!m) { numbers.set(D.offerings, m = new Map()); for (const x of D.offerings) m.has(x.num) ? m.get(x.num).push(x) : m.set(x.num, [x]); }
  const l = m.get(o.num) ?? [], was = l.filter((x) => x.g !== g.id && x.t < o.t).sort((a, b) => a.t.localeCompare(b.t)).at(-1); return !!was && !l.some((x) => x.t === was.t && x.g !== was.g) && !D.group?.get(was.g)?.off.some((x) => x.t >= o.t);
}
const began = (r) => (r.named ? 'under this name' : 'since first listed here');
function side(s, on, D, older, seen, name) { // seen: its first listing here, also of a class that nobody took
  const all = covered(D), win = windowOf(s, D), first = seen, start = !older && !!first && win.length > 0 && first >= win[0] && (all.filter((t) => t < first).length >= FRESH || !!D.goesBack); // its first listing ever is inside the window, and the catalog reaches further back
  const l = start ? win.filter((t) => t >= first) : win, terms = l.filter((t) => on.includes(t)), ran = terms.length, of = l.length, late = l.slice(-2).some((t) => on.includes(t));
  const level = start && of < 2 ? 'new' : !ran ? 'none' : ran === of && of > 1 ? 'every' : ran * 2 > of && ran < of ? 'most' : late ? 'some' : 'past';
  // whole: these are the last four falls there were, none of them missing from the catalog
  const end = all.at(-1) ?? '', y = +end.slice(0, 4) - (s === 'fall' && seasonOf(end) === 'spring' ? 1 : 0), whole = win.length === LAST && +win[0].slice(0, 4) === y - LAST + 1 && +win.at(-1).slice(0, 4) === y;
  return { season: s, win, ran, of, level, terms, missed: l.length - 1 - l.findLastIndex((t) => on.includes(t)), first: start ? first : '', ...(start && name && { named: true }), cut: start && of < win.length, whole, last: on.filter((t) => seasonOf(t) === s).at(-1) ?? '' };
}
/** {fall, spring, regular, season, last}. fall and spring: {ran, of, level, terms, first, last}. level: 'every', 'most', 'some', 'past' (not in the last two), 'new' (one chance so far, or none), 'none'.
 *  gone: not listed in the last four school years. Such courses stand under one last heading in the lists, out of every count.
 *  regular: every or most falls, or springs, or in at least 3 of the last 4 school years, whichever semester it was. season: when to plan it, 'fall', 'spring' or 'either'. indexCore() stores it on each course. */
export function makeRecord(g, D_) {
  const all = recordOf(g, D_), D = D_.covered && !D_.covered.includes(D_.next) && all.some((o) => o.t === D_.next && held(o)) ? { ...D_, covered: [...D_.covered, D_.next] } : D_; // a list that is still growing shows no absence, but what stands in it is there
  const name = named(g, D), old = g.since ?? D.group?.get(g.was)?.since, seen = all.map((o) => o.t).sort()[0], on = [...new Set(all.filter(held).map((o) => o.t))].sort(), fall = side('fall', on, D, old, seen, name), spring = side('spring', on, D, old, seen, name), [f, s] = [fall, spring].map(share);
  const better = f - s >= 0.5 || (f && !s) ? 'fall' : s - f >= 0.5 || (s && !f) ? 'spring' : f || s || !on.length ? 'either' : seasonOf(on.at(-1));
  const last = on.at(-1) ?? '', years = [...new Set(covered(D).map(yearOf))].slice(-YEARS) /* the last school years */, listed = all.map((o) => o.t).sort().at(-1) ?? '', gone = listed !== '' && listed < (covered(D).slice(-YEARS * 2)[0] ?? '');
  return { fall, spring, gone, regular: [fall, spring].some((r) => ['every', 'most'].includes(r.level)) || years.filter((y) => on.some((t) => yearOf(t) === y)).length >= YEARS - 1, season: g.yl?.from ?? better, last, listed };
}
export const record = (g, D) => g.record ?? makeRecord(g, D);
/** Did it run in this season in one of its last two chances? Then it can be planned for it. */
export const lately = (r) => r.ran > 0 && r.level !== 'past';
/** Only to put courses in order, and never shown: the part of its chances that it ran, where one chance alone counts as one of two. */
export const share = (r) => (lately(r) ? r.ran / Math.max(2, r.of) : 0);

/** One plain word about the past: "Every fall", "Most falls", "Some falls", "Not in the last 2 falls", "First listed here in Fall 2026", or '' when it did not run. */
export const word = (r) => ({ every: `Every ${r.season}${r.cut ? ' so far' : ''}`, most: `Most ${r.season}s`, some: `Some ${r.season}s`, past: `Not in the last ${r.missed} ${r.season}s${r.whole ? '' : ' on record'}`, new: `First listed ${r.named ? 'under this name' : 'here'} in ${r.first && termLabel(r.first)}` }[r.level] ?? '');
/** The word with its count and its window, for a row: "Most falls (3 of the last 4)", "Not in the last 2 falls (2 of the last 4)", "Every fall (3 of 3 since first listed here)". */
const brief = (r) => (r.level === 'new' ? (r.ran || !r.of ? word(r) : '') : !r.ran ? '' : `${word(r)} (${r.ran} of ${r.cut ? `${r.of}${r.whole ? '' : ' on record'} ${began(r)}` : `the last ${r.of}${r.whole ? '' : ' on record'}`})`);
/** The count in a sentence: "Ran 3 of the last 4 falls". A term missing from the catalog does not count, and "on record" then says so. */
export function counted(r) {
  const s = r.season + 's'; if (r.level === 'new') return r.ran || !r.of ? word(r) : seasonOf(r.first) === r.season ? `${word(r)}, and did not run` : `${word(r)}, not in ${r.season} so far`;
  if (!r.ran) return r.of < 2 ? `Did not run in the one ${r.season} on record` : `Did not run in ${r.cut ? `the ${r.of} ${s} ${began(r)}` : `the last ${r.of} ${s}${r.whole ? '' : ' on record'}`}`; if (r.cut) return (r.ran === r.of ? `Ran ${r.of === 2 ? 'both' : `all ${r.of}`} ${s}` : `Ran ${r.ran} of the ${r.of} ${s}`) + `${r.whole ? '' : ' on record'} ${began(r)}`;
  return r.of === 1 ? `Ran in the one ${r.season} on record` : `Ran ${r.ran} of the last ${r.of} ${s}${r.whole ? '' : ' on record'}`;
}
/** The same with the years, where they say something: "Ran 2 of the last 4 falls: 2023 and 2025". */
export const withYears = (r) => counted(r) + (['some', 'past'].includes(r.level) && r.ran < r.of ? `: ${andList(r.terms.map((t) => t.slice(0, 4)))}` : '');
/** A course that began lately, and no term of season s since. Where such a term was there and its list is missing, nobody can say more than what is on record. */
export const noneSince = (x, s, D) => `No ${s}${nextTermCode(x[OTHER[s]].first || x.last) < (covered(D).at(-1) ?? '') ? ' on record' : ''} ${began(x[s])}`;
const gone = (x) => (x.listed ? `Last listed in ${termLabel(x.listed)}` : 'No class on record');
/** What `regular` means, and its opposite, as headings and filters say it. Never "years": a course that ran each year, now in fall and now in spring, is not regular. */
export const MOSTLY = 'Ran every or most years', RARELY = 'Ran less often, or newly listed';
/** Beside a season that is counted, the one chance of the other: "Ran in the one fall since first listed here". */
const once = (x, s) => (x[s].level === 'new' && x[s].ran && SIDES.some((o) => o !== s && x[o].ran && x[o].level !== 'new') ? `Ran in the one ${s} ${began(x[s])}` : '');
/** Both seasons in a row: "Every fall (4 of the last 4), some springs (2 of the last 4)". */
export const runsWords = (g, D) => { const x = record(g, D), l = [...new Set(SIDES.map((s) => once(x, s) || brief(x[s])).filter(Boolean))]; return l.length ? l.map((t, i) => (i ? low(t) : t)).join(', ') : gone(x); };
/** Both seasons in a sentence: "Ran 4 of the last 4 falls and 2 of the last 4 springs". this_: said beside a class of the latest term, which the count holds too. */
export function ranWords(g, D, this_) {
  const x = record(g, D), l = [...new Set(SIDES.filter((s) => x[s].ran || (x[s].level === 'new' && !x[s].of)).map((s) => (once(x, s) || counted(x[s])) + (this_ && s === seasonOf(D.next) && x[s].terms.includes(D.next) && x[s].ran && x[s].level !== 'new' ? ', including this one' : '')))];
  return l.length ? l.map((t, i) => (i ? t.replace(/^Ran /, '').replace(/^First/, 'first') : t)).join(/this one$/.test(l[0]) ? ', and ' : ' and ') : gone(x);
}
/** What speaks against a season, by the record alone: "Not in the last 2 falls", or ''. */
export const notIn = (r) => (lately(r) ? '' : r.ran ? word(r) : r.level === 'new' ? `Not in ${r.season} so far` : counted(r));
