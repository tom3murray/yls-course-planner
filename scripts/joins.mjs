// Courses renamed between two terms, found without a person. Pure functions. The rule and how it was tested: docs/RECORD.md.
import { clean, follow, ownId, slug, baseTitle, splitOf, addAlias, setAutoAliases, ALIASES, SPLITS, DIVIDED, isPlaceholder } from './titles.mjs';
import { sameNames } from './names.mjs';
import { split } from '../scraper/fields.mjs';
import { termLabel } from '../site/js/lib/format.js';

const RUN = 4; // texts are compared by runs of four words
const words = (html) => String(html ?? '').replace(/<[^>]*>/g, ' ').replace(/&#?\w+;/g, ' ').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').match(/[\p{L}\p{N}]+/gu) ?? [];
const runs = (html) => { const w = words(html), out = new Set(); for (let i = 0; i + RUN <= w.length; i++) out.add(w.slice(i, i + RUN).join(' ')); return out; };
const people = (c) => split(c.instructors), alikeWho = (a, b) => people(b).length > 0 && sameNames(people(a), people(b));
const apart = new Set([...Object.entries(DIVIDED).flat(), ...Object.values(SPLITS).map((x) => x.id)]); // decided by hand
const part = (id) => id.match(/fieldwork|seminar/)?.[0], has = (id, re) => re.test(id), SOLO = /directed-(research|reading)/, GROUP = /^reading-group/, ADVANCED = /^advanced-/;

const COUNT = /^([ivx]+|\d{1,2}|one|two|three|first|second|third|fall|spring|summer|winter|autumn)$/;
/** "Practicum I" and "Practicum II", or a fall and a spring competition: two courses, however alike. Years do not count. */
export function numbered(a, b) {
  const [x, y] = [a, b].map((id) => id.split('-')), rest = (l) => l.filter((w) => !COUNT.test(w)).join('-'), count = (l) => l.filter((w) => COUNT.test(w)).join('-');
  return rest(x) === rest(y) && !!count(x) && !!count(y) && count(x) !== count(y);
}
/** Is a class that changed its name and number still the same course? Its name or its text says so. */
export function alikeCourse(a, b) {
  if (name(slug(baseTitle(a.title))) === name(slug(baseTitle(b.title)))) return true;
  return alikeText(a, b);
}
function alikeText(a, b) {
  if (words(a.desc).length > 3 && words(a.desc).join() === words(b.desc).join()) return true; // however short
  const A = runs(a.desc), B = runs(b.desc), n = [...A].filter((x) => B.has(x)).length; return n >= 8 && n >= Math.max(A.size, B.size) * 0.3;
}
/** Could these two names be one kind of course? A seminar is not its fieldwork, and a clinic's "Fieldwork: X" is one track of it. */
function sameKind(from, to) {
  if (numbered(from, to)) return false;
  if (part(from) && part(to) && part(from) !== part(to)) return false;
  if (has(from, SOLO) !== has(to, SOLO) || has(from, GROUP) !== has(to, GROUP)) return false;
  return !(to.startsWith(from + '-') && /(fieldwork|seminar|clinic)$/.test(from) && !/^-(fieldwork|seminar)$/.test(to.slice(from.length)));
}

/** Classes of each term as {own, c}: `own` is the id its title gives before any rename is followed. */
function read(raws, listed) {
  return [...raws].sort((a, b) => a.term.localeCompare(b.term)).map((r) => ({
    term: r.term, rows: r.courses.filter((c) => listed(c) && !isPlaceholder(c.title) && !splitOf(c.title, c.instructors)).map((c) => ({ own: ownId(c.title), c })),
  }));
}
/** How many different courses of a term use each run of words. Clinics share whole paragraphs, which say nothing about which clinic it is. */
function usage(t) {
  return (t.use ??= (() => { const m = new Map(); for (const { c, own } of t.rows) for (const x of (t.runs ??= new Map()).get(c) ?? t.runs.set(c, runs(c.desc)).get(c)) { if (!m.has(x)) m.set(x, new Set()); m.get(x).add(own); } return m; })());
}
/** What share of each text is in the other, counting only what few other courses say: [of a, of b, runs in common]. */
function shared(ta, a, tb, b) {
  const ua = usage(ta), ub = usage(tb), rare = (x) => (ua.get(x)?.size ?? 0) <= 3 && (ub.get(x)?.size ?? 0) <= 3;
  const A = [...ta.runs.get(a)].filter(rare), B = new Set([...tb.runs.get(b)].filter(rare)), n = A.filter((x) => B.has(x)).length;
  return [n / (A.length || 1), n / (B.size || 1), n];
}
const LITTLE = new Set(['a', 'an', 'and', 'the', 'of', 'in', 'on', 'to', 'for', 's']);
/** The words of a name in any order: "Poetry and the Law" and "Law and Poetry" are one name. */
const nameWords = (id) => [...new Set(id.split('-').filter((w) => !LITTLE.has(w)).map((w) => w.replace(/(?<=\w{3})s$/, '')))].sort(), name = (id) => nameWords(id).join(' ');
const PLAIN = new Set(['law', 'legal', 'seminar', 'clinic', 'fieldwork', 'advanced', 'reading', 'group', 'directed', 'research']), akin = (a, b) => { const w = nameWords(b); return nameWords(a).some((x) => !PLAIN.has(x) && w.includes(x)); };
/** By the whole title: the id of a long one is cut, and ends in a sign of its own. */
const fullName = (c) => name(words(baseTitle(c.title)).join('-'));
function isSame(from, to) {
  const num = clean(to.c.num) !== '' && from.nums.has(to.c.num), who = alikeWho(from.c, to.c);
  if (!num && !who) return false;
  if (name(from.id) === name(to.id) || fullName(from.c) === fullName(to.c)) return true;
  const [x, y, n] = shared(from.t, from.c, to.t, to.c), most = Math.max(x, y), least = Math.min(x, y);
  if (num) return (n >= 8 && most >= 0.5 && least >= 0.15) || (who && n >= 20 && least >= 0.3);
  // Without the number it takes nearly the same text, and a name that is not wholly another one: a new topic can stand over the old description for a while.
  return akin(from.id, to.id) && has(from.id, ADVANCED) === has(to.id, ADVANCED) && n >= 20 && least >= 0.9;
}

/** Classes of the newest term that may be another course than the one their title is joined with: a professor new to it, a number it never had and a text of its own, while it also ran with somebody else in the last two years or runs beside it.
 *  Most are one subject with a new teacher, and nobody but a person can tell, so this only asks. -> ["Title (number, professor), and (number, professor) in Spring 2026"] */
export function twinTitles(raws, listed = () => true) {
  const terms = read(raws, listed), here = terms.at(-1), from = terms.at(-5)?.term ?? '', all = terms.flatMap((t) => t.rows.map(({ own, c }) => ({ t: t.term, id: follow(own), c, runs: null }))), text = (x) => (x.runs ??= runs(x.c.desc)), by = new Map(), out = [];
  for (const x of all) { if (!by.has(x.id)) by.set(x.id, []); by.get(x.id).push(x); }
  const near = (a, b) => a.c.num === b.c.num || sameNames(people(a.c), people(b.c)) || people(a.c).some((n) => people(b.c).includes(n)) || [...text(a)].filter((y) => text(b).has(y)).length >= 0.15 * Math.min(text(a).size, text(b).size), name_ = (c) => `(${[c.num, c.instructors].filter(Boolean).join(', ')})`;
  for (const x of all) { if (x.t !== here?.term || !people(x.c).length || text(x).size < 8) continue;
    const rest = by.get(x.id).filter((y) => y !== x && people(y.c).length), last = rest.at(-1); if (last && last.t >= from && !rest.some((y) => near(x, y))) out.push(`${clean(x.c.title)} ${name_(x.c)}, and ${name_(last.c)} in ${termLabel(last.t)}`); }
  return out;
}
/** Is class `c` of `term` the course that other terms list under `id`? Asked when a class gets a new title. raws: every stored term. */
export function stillIs(raws, term, id, c, listed = () => true) {
  const terms = read(raws, listed), here = terms.find((t) => t.term === term), rows = terms.filter((t) => t !== here).flatMap((t) => t.rows.filter((x) => follow(x.own) === id).map((x) => ({ t, c: x.c }))); if (!rows.length || !here) return false;
  here.rows = [...here.rows.filter((x) => x.c.crn !== c.crn), { own: ownId(c.title), c }]; // judged beside the other classes of its term
  return isSame({ id, ...rows.at(-1), nums: new Set(rows.map((x) => x.c.num)) }, { id: ownId(c.title), t: here, c });
}
/**
 * Brings data/aliases.json up to date with every stored term. `aliases` is changed in place and becomes the map in use.
 * Returns {joined: [[old id, new id]], parted: [[old id, new id]]}. Running it again changes nothing.
 */
export function joinTerms(raws, aliases, listed = () => true) {
  setAutoAliases(aliases);
  const terms = read(raws, listed), joined = [], parted = [];

  // Two names side by side in one term are two courses, so a rename recorded between them was wrong.
  const side = terms.map((t) => [...new Set(t.rows.map((r) => r.own))]);
  for (const ids of side) for (let again = true; again;) {
    again = false; const at = new Map();
    for (const id of ids) {
      const end = follow(id), other = at.get(end); if (other === undefined) { at.set(end, id); continue; }
      const cut = [id, other].map((x) => firstAuto(x, aliases)).find(Boolean); if (!cut) continue; // joined by hand: that stands
      parted.push([cut, aliases[cut]]); delete aliases[cut]; again = true; break;
    }
  }
  // A name that is listed again after the course it led to, and is not that course: a title that was wrong for a day, or an old title that a new course took.
  // A name that comes back with a number it had before the rename, and the professor or the text, is the same course again, whatever else that term does to it. From then on the name is its own again: who teaches it later says no more than for any other course.
  const first = new Map(); side.forEach((ids, i) => ids.forEach((id) => first.has(id) || first.set(id, i)));
  const another = (a, b, names) => { // names: the ids that stand for a. A name the course had before those (a renamed course that was renamed again) is no course it led to.
    let was = null; const nums = new Set(), before = [], again = (c) => before.some((y) => clean(c.num) !== '' && y.num === c.num && (alikeWho(y, c) || alikeText(y, c)));
    for (const t of terms) {
      const back = t.rows.filter((x) => names.has(x.own)); if (was && back.length) { if (!back.some((x) => again(x.c) || isSame({ id: b, ...was, nums }, { id: x.own, t, c: x.c }))) return true; was = null; } before.push(...back.map((x) => x.c));
      for (const x of t.rows) if (!names.has(x.own) && follow(x.own) === b && (x.own === b || !(first.get(x.own) < first.get(a)))) { was = { t, c: x.c }; nums.add(x.c.num); }
    }
    return false;
  };
  for (const a of Object.keys(aliases)) { const b = follow(a); if (b !== a && !Object.hasOwn(ALIASES, a) && another(a, b, new Set([a]))) { parted.push([a, b]); delete aliases[a]; } }
  const standsFor = (id) => new Set(terms.flatMap((t) => t.rows.map((r) => r.own)).filter((x) => follow(x) === id));
  const together = (a, b) => side.some((ids) => { let x = false, y = false; for (const id of ids) { const g = follow(id); x ||= g === a; y ||= g === b; } return x && y; });

  // While a term is being posted, a missing name may only not be there yet. A short term is settled once a full one follows it: then it was short, and not unfinished.
  // Full is measured by the last three of its season, so that a school that offers less from year to year still has full terms. A summer never is.
  const middle = (l) => l.map((t) => t.rows.length).sort((a, b) => a - b)[l.length >> 1] ?? 0, usual = middle(terms), own = (t) => terms.filter((x) => x.term < t.term && x.term.slice(4) === t.term.slice(4)).slice(-3);
  const full = (t) => t.rows.length >= Math.max((middle(own(t)) || usual) * 0.85, usual / 2), lastFull = terms.findLastIndex(full), after = (i, id) => terms.slice(i + 1).some((t) => t.rows.some((r) => follow(r.own) === id));
  const past = new Map(); // id -> {id, t, c, nums}: its latest class, and every number it has had
  for (const [i, t] of terms.entries()) {
    const here = new Map(); for (const { own, c } of t.rows) { const id = follow(own); if (!here.has(id)) here.set(id, { id, t, c, nums: new Set() }); here.get(id).nums.add(c.num); }
    if (past.size && i <= lastFull) {
      const pairs = [], fresh = [...here.values()].filter((x) => !past.has(x.id) && !apart.has(x.id)), gone = [...past.values()].filter((x) => !here.has(x.id) && !apart.has(x.id) && (full(t) || !after(i, x.id))); // in a short term most names are missing, so one that returns was not renamed
      for (const to of fresh) for (const from of gone) if (isSame(from, to)) pairs.push([from.id, to.id]);
      // One course that became two, or two that became one: nobody can say which is which, so they stay apart. Unless just one of them has kept its name.
      const sure = (a, b) => { const l = pairs.filter((p) => p[0] === a || p[1] === b), named = l.filter((p) => name(p[0]) === name(p[1])); return l.length === 1 || (named.length === 1 && named[0][0] === a && named[0][1] === b); };
      for (const [a, b] of pairs) if (sure(a, b) && sameKind(a, b) && !together(a, b) && !another(a, b, standsFor(a))) {
        addAlias(aliases, a, b); joined.push([a, b]); here.get(b).nums = new Set([...past.get(a).nums, ...here.get(b).nums]); past.delete(a);
      }
    }
    for (const [id, x] of here) past.set(id, { ...x, nums: new Set([...(past.get(id)?.nums ?? []), ...x.nums]) });
  }
  return { joined, parted };
}
/** The first automatic step on the way from an id to where it leads, or null. */
function firstAuto(id, aliases) {
  for (let n = 0; n < 20; n++) { if (Object.hasOwn(ALIASES, id)) id = ALIASES[id]; else return Object.hasOwn(aliases, id) && aliases[id] !== id ? id : null; }
  return null;
}
