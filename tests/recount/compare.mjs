// What the site says against the recount. Every difference is one line that names the course, the term, what we counted and what the site has.
import { readFileSync, readdirSync, existsSync } from 'node:fs';
import { join } from 'node:path';
import { recount, sizes, taughtLately, shortKey, NOBODY, names } from './recount.mjs';
import * as tables from '../../scripts/titles.mjs';
import * as site from './record-adapter.mjs';
import { indexCore } from '../../site/js/lib/data.js';
import { setClock, yaleDay } from '../../site/js/lib/format.js';
import { useSizes, sizeOf } from '../../site/js/lib/sizes.js';
import { teachers } from '../../site/js/lib/profhist.js';
import { historyOf } from '../../site/js/components/history.js';

const json = (f, none) => (existsSync(f) ? JSON.parse(readFileSync(f, 'utf8')) : none);
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b), text = (x) => JSON.stringify(x);
const bare = (list) => list.flatMap(names).sort(); // without degrees, which may stand with the name or not at all

/** raw: folder of the catalog files, out: folder of the built site data. -> {problems, notes, counted, R, D} */
export async function compareWorld({ raw, out, day = yaleDay() }) {
  setClock(Date.parse(day + 'T16:00:00Z'), true); // the site's own code runs on that day too
  const core = json(join(out, 'core.json')), enrollment = json(join(out, 'enrollment.json'), { terms: {} }).terms;
  const raws = readdirSync(raw).filter((f) => /^\d{6}\.json$/.test(f)).map((f) => json(join(raw, f)));
  // A division that the build found by itself is taken as data, like the tables. Whether it is a true one is checked by tests/future/lib/identity.mjs.
  const found = Object.fromEntries(core.groups.filter((g) => g.was).map((g) => [g.id, g.was])), joins = { ...tables, DIVIDED: { ...found, ...tables.DIVIDED } };
  // The list of a semester grows until its bidding begins: on the day Yale gives, or about the day of other years.
  const t = core.next, opens = core.enroll?.[t]?.bidding?.[0] ?? (t.endsWith('03') ? t.slice(0, 4) : t.slice(0, 4) - 1) + '-' + (core.usual?.[t.endsWith('03') ? 'fall' : 'spring']?.bidding?.[0] ?? (t.endsWith('03') ? '06-25' : '10-22'));
  const D = indexCore(core), R = recount({ filling: day < opens ? [t] : [], raws, tables: joins, auto: json(join(raw, '../aliases.json'), {}), posting: core.posting.map((p) => p.code), enrollment });
  useSizes(enrollment); return { ...compare(R, D, json(join(out, 'past.json'), { offerings: [] })), R, D };
}

/** past: the classes of terms that are too old for core.json and wait in a file of their own. */
export function compare(R, D, past = { offerings: [] }) {
  const problems = [], notes = [], bad = (what, where, counted, says) => problems.push(`${what}: ${where}: counted ${text(counted)}, the site has ${text(says)}`);
  // ---- the terms and every class
  const from = D.terms[0].code, kept = (t) => t >= from, older = new Map(past.offerings.map((o) => [`${o.t}-${o.crn}`, o])), terms = [...new Set([...past.offerings.map((o) => o.t), ...D.terms.map((t) => t.code)])].sort(); if (!same(terms, R.terms)) bad('terms', 'the catalog', R.terms, terms);
  if (terms.length > 8 && D.terms.length < 8) bad('terms', 'the newest four falls and springs', 8, D.terms.length); if (D.next !== R.newest) bad('terms', 'the next semester', R.newest, D.next);
  const all = D.offerings.length + older.size; if (all !== R.classes.size) bad('classes', 'all of them', R.classes.size, all);
  const nobody = new Set();
  for (const x of R.classes.values()) {
    const o = D.offering.get(x.id) ?? older.get(x.id); if (!o) { bad('classes', `${x.id} ${x.title}`, 'listed', null); continue; }
    if (o.title !== x.title) bad('title', x.id, x.title, o.title);
    if (o.u !== x.lo || (o.u2 || o.u) !== x.hi) /* null: not stated */ bad('units', `${x.id} ${x.title}`, [x.lo, x.hi], [o.u, o.u2]);
    const said = bare(o.prof); if (!same(said, [...x.people].sort())) bad('professors', `${x.id} ${x.title}`, x.people, o.prof);
    else for (const n of o.prof) { if (!names(n).length && !NOBODY.test(n)) bad('professors', `${x.id} ${x.title}`, x.people, o.prof); if (NOBODY.test(n)) nobody.add(n); }
    const s = sizeOf(o, D); if ((s?.n ?? null) !== x.n) bad('class size', `${x.id} ${x.title}`, x.n, s?.n ?? null); if ((s?.cap ?? null) !== x.seats) bad('seats', `${x.id} ${x.title}`, x.seats, s?.cap ?? null);
  }
  if (nobody.size) notes.push(`the site has a professor called ${[...nobody].join(', ')}`);
  // ---- which classes are one course: the same classes must stand together on both sides, whatever the course is called
  const groupOf = new Map(); let pairs = 0;
  for (const c of R.courses.values()) {
    const ids = c.classes.map((x) => x.id).sort(), groups = [...new Set(ids.map((id) => (D.offering.get(id) ?? older.get(id))?.g))], g = D.group.get(groups[0]), here = ids.filter((id) => kept(id.slice(0, 6)));
    if (groups.length > 1) { bad('course', c.key, 'one course', groups); continue; }
    if (!g) { if (here.length) bad('course', c.key, here, null); continue; } if (g.offered.length !== here.length) { bad('course', c.key, here, g.offered); continue; }
    groupOf.set(c, g); pairs++;
  }
  // ---- the record of each course
  let records = 0;
  for (const [c, g] of groupOf) {
    const in_ = (s, l) => l.filter((t) => kept(t) && t.endsWith(s === 'fall' ? '03' : '01')).length, all = (s) => in_(s, c.terms), of = (s) => in_(s, R.terms);
    const old = site.siteCount?.(g, D); if (old) for (const s of ['fall', 'spring']) if (old[s].ran !== all(s) || old[s].of !== of(s)) bad('terms offered', `${c.key}, ${s}`, [all(s), of(s)], [old[s].ran, old[s].of]);
    for (const s of ['fall', 'spring']) {
      const x = site.siteRecord?.(g, s, D); if (x) { records++; const want = { word: c[s].word, ran: c[s].ran.length, of: c[s].window.length }; if (want.word === 'once' && x.word !== 'every') want.word = x.word; /* the catalog covers one such term only: no rule names it, but it is not every */ if (!same(want, { word: x.word, ran: x.ran, of: x.of })) bad('record', `${c.key}, ${s}, ${c[s].window.map((t) => t.slice(0, 4) + (c[s].ran.includes(t) ? ' ran' : ' not')).join(', ')}`, want, x); }
      const who = site.siteTaught?.(g, s, D); if (who) { const b = who.flatMap(names), want = taughtLately(R, c, s).filter((y) => !y.onlyFirst || b.includes(y.name)).map((y) => y.name); if (!same([...want].sort(), [...b].sort())) bad('taught lately', `${c.key}, ${s}`, want, who); }
    }
    const cells = historyOf(g, D).flatMap((r) => [r.fall, r.spring]).filter(Boolean), shown = cells.flatMap((x) => x.off.map((o) => o.id)).sort(), mine = c.all.filter((x) => kept(x.t)).map((x) => x.id).sort();
    if (!same(shown, mine)) bad('history table', c.key, mine, shown); if (cells.length !== D.terms.length) bad('history table', c.key, `${D.terms.length} semesters`, cells.length);
    const sized = sizes(c).filter((x) => kept(x.t)).map((x) => `${x.t} ${x.n}`).sort(), has = cells.flatMap((x) => x.off.map((o) => [x.t, sizeOf(o, D)?.n])).filter(([, n]) => n > 0).map((x) => x.join(' ')).sort(); if (!same(sized, has)) bad('sizes with years', c.key, sized, has);
    const t = Object.fromEntries(teachers(g, D).flatMap((x) => names(x.name).map((n) => [n, x.terms]))), want = Object.fromEntries([...c.people].map(([n, l]) => [n, l.filter(kept)]).filter(([, l]) => l.length)); for (const n of new Set([...Object.keys(t), ...Object.keys(want)])) if (!same(t[n], want[n])) bad('who taught when', `${c.key}, ${n}`, want[n], t[n]);
    const u = g.yl ? null : usualUnits(c, kept), x = u && site.siteUnits?.(g, D); if (u && x && (x.u !== u[0] || (x.u2 || x.u) !== u[1])) bad('usual units', c.key, u, [x.u, x.u2]);
  }
  // ---- each professor's classes
  const byName = new Map(); for (const p of D.profs) for (const n of names(p.name)) byName.set(n, [...(byName.get(n) ?? []), ...p.offered]);
  for (const [n, l] of R.people) { const a = l.filter((x) => kept(x.t)).map((x) => x.id).sort(), b = (byName.get(n) ?? []).sort(); if (!same(a, b)) bad('classes of a professor', n, a, b); }
  if (!site.siteRecord) notes.push('the recent record ("Every fall") was not compared: record-adapter.mjs does not know the site\'s function for it');
  if (!site.siteTaught) notes.push('who taught lately was not compared: record-adapter.mjs does not know the site\'s function for it');
  return { problems, notes, counted: `${R.terms.length} terms, ${R.classes.size} classes, ${pairs} courses, ${R.people.size} professors, ${records} records compared` };
}
/** The units most of its classes carried in the last four terms it ran; of equals, the latest. */
function usualUnits(c, kept) {
  const mine = c.classes.filter((x) => kept(x.t) && x.lo != null); if (!mine.length) return null; const last = [...new Set(mine.map((x) => x.t))].slice(-4), l = mine.filter((x) => last.includes(x.t)), n = new Map(); for (const x of l) n.set(x.lo + '|' + x.hi, (n.get(x.lo + '|' + x.hi) ?? 0) + 1);
  const top = Math.max(...n.values()), x = l.findLast((y) => n.get(y.lo + '|' + y.hi) === top); return [x.lo, x.hi];
}
export { shortKey };
