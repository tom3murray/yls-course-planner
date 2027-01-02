// Courses renamed between two terms, found without a person. Pure functions. The rule and how it was tested: docs/FORECAST.md.
import { clean, baseTitle, slug, follow, addAlias, setAutoAliases, ALIASES, SPLITS, DIVIDED, isPlaceholder } from './titles.mjs';

const RUN = 4; // texts are compared by runs of four words
const words = (html) => String(html ?? '').replace(/<[^>]*>/g, ' ').replace(/&#?\w+;/g, ' ').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').match(/[\p{L}\p{N}]+/gu) ?? [];
const runs = (html) => { const w = words(html), out = new Set(); for (let i = 0; i + RUN <= w.length; i++) out.add(w.slice(i, i + RUN).join(' ')); return out; };
const people = (c) => clean(c.instructors).toLowerCase();
const apart = new Set([...Object.entries(DIVIDED).flat(), ...Object.values(SPLITS).map(([id]) => id)]); // decided by hand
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
    term: r.term, rows: r.courses.filter((c) => listed(c) && !isPlaceholder(c.title) && !Object.hasOwn(SPLITS, `${r.term}-${c.crn}`)).map((c) => ({ own: slug(baseTitle(c.title)), c })).filter((x) => x.own),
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
const name = (id) => [...new Set(id.split('-').filter((w) => !LITTLE.has(w)).map((w) => w.replace(/(?<=\w{3})s$/, '')))].sort().join(' ');
function isSame(from, to) {
  const num = clean(to.c.num) !== '' && from.nums.has(to.c.num), who = people(to.c) !== '' && people(from.c) === people(to.c);
  if (!num && !who) return false;
  if (name(from.id) === name(to.id)) return true;
  const [x, y, n] = shared(from.t, from.c, to.t, to.c), most = Math.max(x, y), least = Math.min(x, y);
  if (num) return (n >= 8 && most >= 0.5 && least >= 0.15) || (who && n >= 20 && least >= 0.3);
  // Without the number it takes nearly the same text.
  return has(from.id, ADVANCED) === has(to.id, ADVANCED) && n >= 20 && least >= 0.9;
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
  const together = (a, b) => side.some((ids) => { let x = false, y = false; for (const id of ids) { const g = follow(id); x ||= g === a; y ||= g === b; } return x && y; });

  const sizes = terms.map((t) => t.rows.length).sort((a, b) => a - b), usual = sizes[sizes.length >> 1] ?? 0;
  const past = new Map(); // id -> {id, t, c, nums}: its latest class, and every number it has had
  for (const t of terms) {
    const here = new Map(); for (const { own, c } of t.rows) { const id = follow(own); if (!here.has(id)) here.set(id, { id, t, c, nums: new Set() }); here.get(id).nums.add(c.num); }
    if (past.size && t.rows.length >= usual * 0.85) { // while a term is being posted, a missing name may only not be there yet
      const pairs = [], fresh = [...here.values()].filter((x) => !past.has(x.id) && !apart.has(x.id)), gone = [...past.values()].filter((x) => !here.has(x.id) && !apart.has(x.id));
      for (const to of fresh) for (const from of gone) if (isSame(from, to)) pairs.push([from.id, to.id]);
      // One course that became two, or two that became one: nobody can say which is which, so they stay apart.
      for (const [a, b] of pairs) if (pairs.filter((p) => p[0] === a || p[1] === b).length === 1 && sameKind(a, b) && !together(a, b)) {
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
