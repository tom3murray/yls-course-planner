// Looks through the built course list for the mistakes that joining twenty-five years of titles and initials can make:
//   node scripts/bulletins/review.mjs          part of `npm run check`: fails when something was flagged that nobody has read yet
//   node scripts/bulletins/review.mjs --add    writes the open flags into reviewed.json. Read each one first, and fix the real mistakes in parse.py or match.mjs.
// reviewed.json holds the flags that were read and found to be right, as "kind: what". Only flags that involve a bulletin year are raised, so a new term rarely adds one.
import { readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { plain, splitName } from './match.mjs';

const SKIP = new Set('the a an of and in to for on at with its under into from as by law legal seminar clinic course topics part issues current selected fieldwork workshop colloquium directed supervised individual independent research introduction i ii'.split(' '));
const KIND = /\b(advanced|field ?work|clinic|seminar|workshop|colloquium|reading group|ii|(?:directed|supervised|independent|individual) (?:research|reading|study))\b/g;
const letters = (t) => plain(t.replace(/\bU\.?S\.?(?=\W|$)/g, 'united states').replace(/[-–/]/g, ' '));
const words = (t) => new Set(letters(t).split(' ').filter((w) => w && !SKIP.has(w)).map((w) => w.replace(/ies$/, 'y').replace(/s$/, '')));
const kind = (t) => [...new Set(letters(t).match(KIND) ?? [])].sort().join();
const overlap = (a, b) => { const p = words(a), q = words(b), both = [...p].filter((w) => q.has(w)).length; return { part: both / (new Set([...p, ...q]).size || 1), inside: both > 1 && both === Math.min(p.size, q.size) }; };
const surname = (n) => plain(splitName(n).last).split(' ').at(-1), meet = (a, b) => [...a].some((x) => b.has(x));
const far = (a, b) => { let n = 0; if (Math.abs(a.length - b.length) > 1) return 9; const l = [...Array(b.length + 1).keys()]; for (let i = 1; i <= a.length; i++) { let d = l[0]; l[0] = i; n = i; for (let j = 1; j <= b.length; j++) { const x = Math.min(l[j] + 1, l[j - 1] + 1, d + (a[i - 1] !== b[j - 1])); d = l[j]; l[j] = x; n = Math.min(n, x); } if (n > 1) return 9; } return l[b.length]; };

/** core.json and history.json -> [{kind: 'join'|'split'|'title'|'name', what, note}] */
export function review(core, past) {
  const title = new Map(core.groups.map((g) => [g.id, g.title])), courses = new Map(), people = new Map(), flags = [], flag = (kind, what, note = '') => flags.push({ kind, what, note });
  const add = (g, name, r) => { let c = courses.get(g); if (!c) courses.set(g, (c = { id: g, name, rows: [] })); c.rows.push(r); for (const n of r.prof) people.set(n, (people.get(n) ?? new Set()).add(+r.t.slice(0, 4))); };
  for (const o of core.offerings) add(o.g, title.get(o.g), { t: o.t, num: o.num, title: o.title, prof: o.prof });
  for (const [t, g, num, , prof, , , , , , i] of past.rows) { const x = past.groups[g], [id, name] = Array.isArray(x) ? x : [x, title.get(x)]; add(id, name, { t: past.terms[t], num: String(num), title: i ? past.titles[i - 1] : name, prof: prof.map((n) => past.profs[n]), old: true }); }
  for (const c of courses.values()) { c.old = c.rows.some((r) => r.old); c.nums = new Set(c.rows.map((r) => r.num)); c.who = new Set(c.rows.flatMap((r) => r.prof.map(surname))); c.titles = new Set([c.name, ...c.rows.map((r) => r.title)]); }

  // 1. One course whose titles, or whose kinds of class, fall into groups that share no professor and no number.
  for (const c of courses.values()) if (c.old && c.titles.size > 1) {
    const kinds = new Map(); for (const r of c.rows) { const k = r.title; if (!kinds.has(k)) kinds.set(k, { title: k, nums: new Set(), who: new Set() }); const x = kinds.get(k); x.nums.add(r.num); r.prof.forEach((n) => x.who.add(surname(n))); }
    const list = [...kinds.values()], up = list.map((_, i) => i), root = (i) => { while (up[i] !== i) i = up[i]; return i; };
    list.forEach((a, i) => list.slice(i + 1).forEach((b, k) => {
      const { part, inside } = overlap(a.title, b.title), same = letters(a.title) === letters(b.title), who = meet(a.who, b.who), num = meet(a.nums, b.nums);
      if (same || (who && (num || part >= 0.3 || inside)) || (num && part >= 0.6 && kind(a.title) === kind(b.title))) up[root(i + 1 + k)] = root(i);
    }));
    const parts = Map.groupBy(list, (_, i) => root(list.indexOf(_))); if (parts.size > 1) flag('join', `${c.id}: ${[...parts.values()].map((p) => p.map((x) => x.title).sort()[0]).sort().join(' <> ')}`, [...parts.values()].map((p) => [...new Set(p.flatMap((x) => [...x.who]))].slice(0, 4).join(', ')).join(' <> '));
  }
  // 2. Two courses with nearly the same title and the same professor or number.
  const all = [...courses.values()].sort((a, b) => (a.id < b.id ? -1 : 1));
  all.forEach((a, i) => all.slice(i + 1).forEach((b) => {
    if (!(a.old || b.old)) return; const who = meet(a.who, b.who), num = meet(a.nums, b.nums); if (!who && !num) return;
    let best = 0; for (const x of a.titles) for (const y of b.titles) { const { part, inside } = overlap(x, y), like = kind(x) === kind(y); best = Math.max(best, (like ? 1 : 0.7) * Math.max(part, inside && who && num ? 0.75 : 0)); }
    if (best >= (who && num ? 0.5 : 0.75)) flag('split', `${a.id} <> ${b.id}`, `${[who && 'same professor', num && 'same number'].filter(Boolean).join(', ')}`);
  }));
  // 3. Titles that a page break or a font has damaged.
  const seen = new Map(); for (const c of all) for (const t of c.titles) for (const w of t.match(/[^\W\d_]+/g) ?? []) seen.set(w.toLowerCase(), (seen.get(w.toLowerCase()) ?? 0) + 1);
  const small = /^(a|about|after|an|and|as|at|between|by|de|et|for|from|in|into|its|of|on|or|over|than|the|through|throughout|to|under|v|versus|via|vs|with|without|within)$/;
  for (const c of all) if (c.old) for (const t of c.titles) {
    const bare = t.replace(/^\[The\] /, '').replace(/\b(Mc|De)(?=[A-Z])/g, ''), why = [[/^[a-z]/, 'starts small'], [/\s[-–]\s?\w|\w[-–](\s|$)(?!and\b|or\b)/, 'loose hyphen'], [/[a-z][A-Z]/, 'two words in one'], [/\b(\w+) \1\b/i, 'a word twice'], [/\b(and|of|the|in|or|for|to|with|an?)$/, 'breaks off'], [/[^\w\s,.:;'’‘()&/?!“”"\-–—À-ž]/, 'odd sign'], [/\s[,.:;)]|\(\s|[,:;][^\W\d_]/, 'spacing'], [/\d{5}|\bunits?\b/, 'number or units']].filter(([re]) => re.test(bare)).map(([, w]) => w);
    if (t.split('(').length !== t.split(')').length) why.push('open bracket');
    const parts = t.match(/[^\W\d_]+/g) ?? []; parts.forEach((w, i) => { const n = parts[i + 1]; if (n && !small.test(w) && !small.test(n) && seen.get((w + n).toLowerCase()) && t.includes(w + ' ' + n) && Math.min(w.length, n.length) > 1) why.push(`${w} ${n}?`); });
    if (t.split(' ').slice(1).some((w) => /^[a-z]{2,}$/.test(w) && !small.test(w))) why.push('small letter');
    if (why.length) flag('title', t, why.join(', '));
  }
  // 4. Names: initials that no list explains, and two spellings that may be one person.
  const list = [...people].map(([n, y]) => { const s = splitName(n); return { n, y, last: plain(s.last).replaceAll(' ', ''), first: plain(s.first), bare: /^(?:[A-ZÀ-Þ]\.-?)+$/.test(s.first) }; }).sort((a, b) => (a.n < b.n ? -1 : 1));
  const near = (a, b) => Math.min(...[...a.y].flatMap((x) => [...b.y].map((z) => Math.abs(x - z)))) <= 8;
  list.forEach((a, i) => {
    if (a.bare) flag('name', a.n, 'initials only');
    list.slice(i + 1).forEach((b) => { if (a.first[0] !== b.first[0] || !near(a, b) || Math.min(a.last.length, b.last.length) < 3) return; const d = far(a.last, b.last), one = a.first.length === 1 || b.first.length === 1 || a.first.startsWith(b.first) || b.first.startsWith(a.first); if (one && (d === 0 || (d === 1 && a.last.length > 4))) flag('name', `${a.n} <> ${b.n}`); });
  });
  return flags;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const dir = process.env.OUT_DIR ? process.env.OUT_DIR + '/' : fileURLToPath(new URL('../../site/data/', import.meta.url)), json = (f) => JSON.parse(readFileSync(f, 'utf8')), file = fileURLToPath(new URL('reviewed.json', import.meta.url));
  let known = []; try { known = json(file); } catch (e) { if (e.code !== 'ENOENT') throw e; }
  const flags = review(json(dir + 'core.json'), json(dir + 'history.json')), key = (f) => `${f.kind}: ${f.what}`, open = flags.filter((f) => !known.includes(key(f))), stale = known.filter((k) => !flags.some((f) => key(f) === k));
  if (process.argv.includes('--add')) { writeFileSync(file, JSON.stringify([...new Set(flags.map(key))].sort(), null, 1) + '\n'); console.log(`${flags.length} flags written`); process.exit(0); }
  for (const f of open) console.log(`${key(f)}${f.note ? `  (${f.note})` : ''}`);
  console.log(open.length ? `${open.length} not read yet: fix them, or add them to scripts/bulletins/reviewed.json when they are right` : `${flags.length} flags, all read before${stale.length ? `; ${stale.length} old ones can go` : ''}`);
  process.exit(open.length ? 1 : 0);
}
