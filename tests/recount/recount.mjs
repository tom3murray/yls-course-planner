// The long-term record, counted a second time straight from data/raw, by other code than the site's.
// It takes the join tables of scripts/titles.mjs as data and imports nothing else from site/ or scripts/, so a mistake there cannot hide here. Written from the rules in words, see "The record" below.
//
//   const R = recount({ raws, tables, auto, posting, enrollment })
//     raws       [the files of data/raw], tables {ALIASES, SPLITS, DIVIDED}, auto: data/aliases.json
//     posting    codes of terms that are only partly posted, so nothing is counted in them
//     filling    codes of terms whose list still grows until bidding: their classes count, and a course that is missing there proves nothing yet
//     enrollment {term: {crn: [enrolled, seats]}}
//   R.terms      [code] the falls and springs that count, oldest first
//   R.classes    Map('202701-22242' -> {id, t, crn, key, title, people, lo, hi, n, seats})
//   R.courses    Map(key -> course), see course() below
//   R.people     Map(name -> [class], oldest first), each under the newest spelling of the name

const tidy = (s) => String(s ?? '').replace(/[\s\u00a0]+/g, ' ').trim();
const seasonOf = (t) => ({ '01': 'spring', '03': 'fall' })[t.slice(4)] ?? 'summer';
export const label = (t) => `${{ '01': 'Spring', '02': 'Summer', '03': 'Fall' }[t.slice(4)]} ${t.slice(0, 4)}`;

// ---- which classes are one course: the title without what changes from year to year, then the tables
const plainTitle = (title) => tidy(title).replace(/^\[the\] */i, 'The ').replace(/: *(group|section) +\w+$/i, '').replace(/^(the )?(?:rdg\.? ?grp\.?|reading group) *[:–—-] */i, 'Reading Group: ').replace(/^The +(?=[A-Z])/, '').replace(/^(seminar in private law) *:.*/i, '$1'); // the last: another subtitle each year
const letters = (s) => tidy(s).toLowerCase().normalize('NFD').replace(/\p{Mn}/gu, '').replace(/&/g, ' and ').replace(/['’.]/g, '').split(/[^a-z0-9]+/).filter(Boolean).join('-');
const CUT = 90; // the tables hold ids of at most this length
export const shortKey = (title) => letters(plainTitle(title)).slice(0, CUT);
function keyOf(title, id, who, { ALIASES, SPLITS, ownId }, auto) {
  const whole = letters(plainTitle(title)), x = SPLITS[id] ?? SPLITS[whole]; if (Array.isArray(x)) return x[0]; if (x && unmarked(who).includes(unmarked(x.who))) return x.id; // two courses of one title, told apart by the class or by who teaches it
  let k = ownId?.(title) ?? whole.slice(0, CUT), moved = !!ownId && whole.length > CUT; // the table of renames holds ids as the site makes them
  for (const been = new Set(); (ALIASES[k] ?? auto[k]) && !been.has(k); ) { been.add(k); k = ALIASES[k] ?? auto[k]; moved = true; }
  return moved ? k : whole; // the whole title, so that two long titles that only differ at the end stay two courses
}

// ---- who taught it
const DEGREE = /^(?:J\.?D|Ph\.?D|M\.?D|LL\.?[MB]|S\.?J\.?D|J\.?S\.?D|M\.?B\.?A|M\.?P\.?[HP]|M\.?S\.?W?|M\.?A|B\.?A|Esq)\.?$/i, SUFFIX = /^(?:Jr|Sr|II|III|IV)\.?$/i;
/** Words that stand where a name would, when the school has not named anyone yet. */
export const NOBODY = /^(?:staff|faculty|tba|tbd|to be (?:announced|determined)|instructor|unknown|n\/a|various|vacant)$/i;
/** The names in the catalog's one field. A degree or "Jr." belongs to the name before it. */
export function names(field) {
  const out = []; for (const part of tidy(field).split(/ *[,;] *(?:and +)?| +and +/).map(tidy).filter(Boolean)) { if (SUFFIX.test(part) && out.length) out.push(`${out.pop()}, ${part}`); else if (!DEGREE.test(part)) out.push(part); }
  return out.filter((n) => !NOBODY.test(n)); // nobody is called Staff
}

// One person under several spellings. Two names are one when their letters are the same without accents, signs and spaces, or when only one of them has a middle initial, no term lists both, and no third name differs from them by its initial alone.
// A capital with a period that runs straight into a small letter belongs to the last name (C.deBaca).
const unmarked = (n) => tidy(n).replace(/(^|[^\p{L}])(\p{Lu})\.(?=\p{Ll}\p{Ll})/gu, '$1$2').toLowerCase().normalize('NFKD').replace(/[\p{Mn}'’‘-]/gu, '').split(/[^\p{L}\p{N}]+/u).filter((w, i, l) => w && !(w.length === 1 && i && l[i - 1].length > 1 && l.slice(i + 1).some((y, k, r) => y.length > 1 && r.slice(0, k).every((z) => z.length === 1)))).join('');
const lettersOf = (n) => tidy(n).toLowerCase().normalize('NFKD').replace(/[^\p{L}\p{N}]/gu, '');
/** -> Map(spelling -> the newest spelling of this person): of the last term, there the most frequent, there the one with the most accents. */
function newestNames(raws) {
  const uses = raws.flatMap((r) => r.courses.filter(isListed).flatMap((c) => [...new Set(names(c.instructors))].map((n) => ({ t: r.term, n })))), persons = new Map(), out = new Map(), families = new Map();
  for (const u of uses) push(persons, lettersOf(u.n), u); for (const k of persons.keys()) push(families, unmarked(persons.get(k)[0].n), k);
  for (const [plain, keys] of families) {
    const in_ = keys.map((k) => new Set(persons.get(k).map((u) => u.t))), same = keys.length === 2 && keys.includes(plain) && [...in_[0]].every((t) => !in_[1].has(t));
    for (const l of same ? [keys] : keys.map((k) => [k])) {
      const all = l.flatMap((k) => persons.get(k)), last = all.reduce((m, u) => (u.t > m ? u.t : m), ''), times = new Map(); for (const u of all) if (u.t === last) times.set(u.n, (times.get(u.n) ?? 0) + 1);
      const accents = (n) => n.normalize('NFD').length, [best] = [...times].sort(([a, x], [b, y]) => y - x || accents(b) - accents(a) || (a < b ? -1 : 1))[0]; for (const u of all) out.set(u.n, best);
    }
  }
  return out;
}

export function recount({ raws, tables, auto = {}, posting = [], filling = [], enrollment = {} }) {
  const used = raws.filter((r) => seasonOf(r.term) !== 'summer' && !posting.includes(r.term) && r.courses.some(isListed)).sort((a, b) => a.term.localeCompare(b.term));
  const calls = newestNames(raws), terms = used.map((r) => r.term), newest = terms.at(-1), classes = new Map(), by = new Map(), people = new Map();
  for (const r of used) for (const c of r.courses.filter(isListed)) {
    const id = `${r.term}-${c.crn}`, row = enrollment[r.term]?.[c.crn], past = r.term < newest; // the newest term is still ahead, so a count there is not final
    const x = { id, t: r.term, crn: c.crn, key: keyOf(c.title, id, c.instructors, tables, auto), title: tidy(c.title), people: uniq(names(c.instructors).map((n) => calls.get(n))), first: c.reqs.some((r) => /^first[- ]term/i.test(r)), lo: c.uLo ?? null, hi: c.uLo == null ? null : Math.max(c.uLo, c.uHi ?? 0), n: past && row ? row[0] : null, away: /\b(?:meet|follow)\b[^.]*\bcalendar\b/i.test(c.desc ?? ''), seats: (c.showCap && c.cap) || row?.[1] || null };
    classes.set(id, x); push(by, x.key, x); for (const n of new Set(x.people)) push(people, n, x);
  }
  for (const k of [...by.keys()]) { const long = k.length === CUT ? [...by.keys()].filter((x) => x !== k && shortened(x) === k) : []; if (long.length === 1) { by.set(long[0], [...by.get(k), ...by.get(long[0])].sort((a, b) => a.id.localeCompare(b.id))); by.delete(k); } } // a join leads to the cut id, and the same title also stands in full
  const sure = terms.filter((t) => !filling.includes(t)), courses = new Map(); for (const [key, list] of by) courses.set(key, course(key, list, by.get(tables.DIVIDED[shortened(key)]), sure, terms));
  return { terms, sure, newest, classes, courses, people };
}
const isListed = (c) => c.status !== 1 && c.status !== 3 && c.status !== 4; // recently canceled, inactive, not published yet
const shortened = (key) => key.slice(0, CUT), push = (m, k, x) => (m.has(k) ? m.get(k).push(x) : m.set(k, [x]));
const uniq = (l) => [...new Set(l)];

const met = (c) => c.n !== 0 || c.away; // a class that nobody took did not run, unless it kept the calendar of another school, which may have held it without us
/** One course: {key, classes: its own, all: with those of the class it was divided from, terms, first, fall, spring, people, lately, sizes}. */
function course(key, own, whole, sure, every) { // a list that still grows counts for the courses that stand in it, and for no other
  const start = own[0].t, all = [...(whole ?? []).filter((c) => c.t < start), ...own], ran = uniq(all.filter(met).map((c) => c.t)), first = all[0].t, terms = every.filter((t) => sure.includes(t) || ran.includes(t));
  const teachers = new Map(); for (const c of own) for (const n of c.people) push(teachers, n, c.t);
  return { key, classes: own, all, terms: ran, first, fall: season('fall', ran, first, terms), spring: season('spring', ran, first, terms), people: new Map([...teachers].map(([n, l]) => [n, uniq(l)])) };
}

// ---- The record. What happened in the last 4 falls (or springs) that the catalog covers:
//  - a course that began inside that window, while the catalog holds two full years (four terms) before it, is counted from its first listing in any season;
//  - "every": ran each time, at least 2 times. "most": more than half. "some": half or fewer, and one of them among the last two. "not lately": ran, but in neither of the last two. "none": not in the window.
//  - "new": it began lately and had one chance in this season or none. "once": the catalog itself reaches back one term of this season only, so there is no record to speak of.
const WINDOW = 4;
/** {window: the terms counted, ran: those it ran in, word, began: true when it is counted from its first listing}. */
export function season(name, ran, first, terms) {
  const last = terms.filter((t) => seasonOf(t) === name).slice(-WINDOW), from = last[0], began = terms.filter((t) => t < first).length >= 4 && first >= (from ?? ''), window = began ? last.filter((t) => t >= first) : last;
  const hit = window.filter((t) => ran.includes(t)), n = window.length, k = hit.length, lately = window.slice(-2).some((t) => ran.includes(t));
  const word = began && n < 2 ? 'new' : !k ? 'none' : n < 2 ? 'once' : k === n ? 'every' : !lately ? 'not lately' : k > n / 2 ? 'most' : 'some';
  return { window, ran: hit, word, began, first };
}

/** Who taught a course in the last 4 falls (or springs), newest first, without anyone the catalog has not listed in its last 4 falls and springs: [{name, terms, onlyFirst}].
 *  onlyFirst: they only taught its assigned first-term classes, which a page may leave out, since nobody chooses those. */
export function taughtLately(R, c, name) {
  const window = R.sure.filter((t) => seasonOf(t) === name).slice(-WINDOW), here = R.here ??= new Set([...R.classes.values()].filter((x) => x.t >= (R.sure.slice(-4)[0] ?? '')).flatMap((x) => x.people));
  if (!c[name].ran.length) return []; // a term whose list still grows proves no absence, and whoever it names for the course is named
  const more = R.terms.filter((t) => !R.sure.includes(t) && seasonOf(t) === name), by = new Map(); for (const x of c.all) if (met(x)) if (window.includes(x.t) || more.includes(x.t)) for (const n of x.people) if (here.has(n) && !NOBODY.test(n)) push(by, n, x);
  return [...by].map(([who, l]) => ({ name: who, terms: uniq(l.map((x) => x.t)).reverse(), onlyFirst: l.every((x) => x.first) })).sort((a, b) => b.terms[0].localeCompare(a.terms[0]) || a.name.localeCompare(b.name));
}
/** Class sizes we know, each with its term, newest first: [{t, n}]. */
export const sizes = (c) => c.all.filter((x) => x.n > 0).map(({ t, n }) => ({ t, n })).reverse();
