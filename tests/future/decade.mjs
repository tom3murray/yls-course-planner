// Ten more years of Yale's catalog, invented but lifelike, through the real build, checks and planning code.  node tests/future/decade.mjs [--stopped] [--years=10] [--seed=2037] [--browser]
//   --stopped  nobody adds a calendar or class sizes any more, from today on. Without it both arrive every year, as now.
//   --browser  also opens the site at four moments of the decade (lib/pages.mjs)
// Every line is one reading of the catalog on one day. What goes wrong is listed below it, and nothing may.
import { readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { pathToFileURL } from 'node:url';
import { World, sourceOf, onDay } from './lib/world.mjs';
import { Catalog, calendarOf } from './lib/generate.mjs';
import { identity } from './lib/identity.mjs';
import { nextProblems } from './lib/sane.mjs';
import { placeTerms } from '../../scraper/terms.mjs';
import { compareWorld } from '../recount/compare.mjs';
import * as tables from '../../scripts/titles.mjs';

const BROWSER_ON = ['2029-10-25', '2031-10-25', '2034-06-20', '2036-10-25'];
/** The story of each term that is not simply posted in one go. */
const STORY = { 202903: 'in three parts', 203101: 'posted, withdrawn, posted again', 203301: 'never in the catalog', 203501: 'posted during add/drop', 203303: 'much larger', 203601: 'much smaller', 203203: 'the newest list turns empty later' };
/** What may happen to any other term. Each seed has its own. */
const LUCK = ['posted late', 'canceled as a whole, and posted again', 'a fact is missing at first', 'a fact goes missing', 'in three parts', 'the menu has a January term', '', '', ''], FACTS = ['desc', 'evalType', 'enroll', 'reqs', 'gradeMode', 'honors', 'cap', 'instructors'];

export async function decade({ stopped = false, years = 10, seed = 2037, browser = false, until = '999999', frozen = false, dir = join(process.env.FUTURE_DIR ?? tmpdir(), stopped ? 'decade-stopped' : 'decade'), say = console.log } = {}) {
  const read = (f) => JSON.parse(readFileSync(f, 'utf8')), from = join(sourceOf(frozen), 'raw'), raws = readdirSync(from).filter((f) => /^\d{6}\.json$/.test(f)).sort().filter((f) => f.slice(0, 6) <= until).map((f) => read(join(from, f))), cat = new Catalog({ raws, tables, auto: read(join(sourceOf(frozen), 'aliases.json')), seed });
  const w = new World(dir, frozen), problems = [], rows = [], seen = new Set(), posted = {}, split = {}, people = join(dir, 'students.json'); let was = null, missed = [], students = { list: [202403, 202503, 202603].map((t) => ({ name: `a student from ${label(String(t))}`, start: String(t), grad: `${Math.floor(t / 100) + 3}01`, chose: [] })) }; writeFileSync(people, JSON.stringify(students));
  for (const r of raws) { w.read(r, r.term.slice(0, 4) - 1 + '-06-01T12:00:00Z'); posted[r.term] = r.courses.length; }
  w.aliases = read(join(sourceOf(frozen), 'aliases.json')); w.log = []; w.save();

  /** One day: build, check, recount, the decision on the next semester, the students, and now and then the pages. */
  const day = async (d, what, more = [], expected = null, kept = '') => { // expected: what the build is to say of this day
    const bad = [...more], b = await w.build(d, () => onDay(d, 'tests/future/lib/students.mjs', [dir, people])); bad.push(...b.problems.filter((x) => !expected?.test(x))); if (expected && !kept && !b.problems.some((x) => expected.test(x))) say('    note: no word of what is missing');
    if (b.next) {
      bad.push(...nextProblems({ day: d, was, next: b.next, posted, calendar: w.calendar, usualSize: 200 })); was = b.next;
      const c = await compareWorld({ raw: w.raw, out: w.out, day: d }); const same = identity(cat, c.D); missed = same.missed; const apart = same.problems.filter((x) => /^a small edit/.test(x)); bad.push(...c.problems, ...same.problems.filter((x) => !apart.includes(x)));
      // A renamed course is joined again once a whole list shows that the old title is gone (scripts/joins.mjs). Apart for more than a year is a fault.
      for (const x of apart) { const k = x.replace(/ in \d+$/, ''), first = (split[k] ??= d); if (Date.parse(d) - Date.parse(first) > 380 * 864e5) bad.push(x); else if (first === d) say('    note: for now ' + x); } for (const k in split) if (!apart.some((x) => x.startsWith(k))) { say(`    note: joined again on ${d}, apart since ${split[k]}: ${k.slice(-60)}`); delete split[k]; } for (const n of c.notes) if (!seen.has(n)) { seen.add(n); say('    note: ' + n); }
      const s = b.more; let r; try { r = JSON.parse(s.out.trim().split('\n').at(-1)); } catch { r = { problems: ['the planning code stopped: ' + s.out.slice(-500)] }; } bad.push(...r.problems); for (const n of r.notes ?? []) if (!seen.has(n)) { seen.add(n); say('    note: ' + n); }
      if (browser && BROWSER_ON.includes(d)) { const { pages } = await import('./lib/pages.mjs'), p = await pages({ dir, day: d, students: read(people), say }); bad.push(...p); }
    }
    rows.push({ day: d, next: b.next, ...b.sizes, terms: b.terms?.length }); const fresh = bad.filter((x) => !problems.some((p) => p.text === x));
    say(`${d} ${what.padEnd(46)} plans ${b.next ?? '?'}  core ${b.sizes?.core ?? '?'} KB, next ${b.sizes?.next ?? '?'} KB  ${!bad.length ? 'ok' : `${bad.length} PROBLEMS${fresh.length < bad.length ? `, ${fresh.length} of them new` : ''}`}`);
    const kinds = new Map(); for (const x of fresh) { const k = kindOf(x); kinds.set(k, [...(kinds.get(k) ?? []), x]); } for (const [, l] of kinds) say(`    ${l[0].slice(0, 400)}${l.length > 1 ? `  (and ${l.length - 1} more like it)` : ''}`); problems.push(...fresh.map((text) => ({ day: d, text })));
  };
  /** Yale's answer for a term on a day, and what the scraper's rules make of it. expect: what should happen to it. */
  const reading = (r, d, expect = 'ok') => {
    let got = w.read(r, d + 'T15:00:00Z'); const bad = got.left.map((n) => `${r.label}: a class is left out of the site: ${n}`); if (got.verdict === 'held' && expect !== 'held') got = w.read(r, new Date(Date.parse(d + 'T17:00:00Z') + got.days * 864e5).toISOString()); // the same again, for as many days as it is held
    if (got.verdict !== expect) bad.push(`${r.label}: the reading was ${got.verdict}: ${got.why}`); if (got.verdict === 'ok') posted[r.term] = r.courses.filter((c) => c.status === 2).length; return bad;
  };
  const counts = (r, d) => { if (stopped) return; const e = w.enrollment; e.asOf = d; e.terms[r.term] = cat.enrolled(r); w.enrollment = e; };
  const part = (r, n) => ({ ...r, courses: r.courses.filter((_, i) => i % Math.round(r.courses.length / n) === 0 || i < n / 9).slice(0, n), exams: [] });

  await day('2027-01-05', 'today'); let before = raws.at(-1);
  for (let y = 2027; y < 2027 + years; y++) for (const t of [`${y}02`, `${y}03`, `${y + 1}01`]) {
    const fall = t.endsWith('03'), story = STORY[t] ?? (t.endsWith('02') ? '' : cat.some(LUCK)); if (t.endsWith('02')) { if (y % 3) continue; const r = cat.term(t); await day(`${y}-04-10`, `${r.label} posted, ${r.courses.length} classes`, reading(r, `${y}-04-10`)); continue; }
    if (!stopped) { const c = w.calendar; c.terms[t] ??= calendarOf(t); c.grading[t] ??= fall ? `${y}-10-09` : `${y + 1}-03-10`; w.calendar = c; }
    const size = story === 'much larger' ? 1.6 : story === 'much smaller' ? 0.5 : 1, r = cat.term(t, { size, exams: calendarOf(t).exams }), whole = `${r.label} posted, ${r.courses.length} classes`, on = story === 'posted late' ? (fall ? `${y}-08-12` : `${y}-12-27`) : fall ? `${y}-06-20` : `${y}-10-25`; if (story) say(`  ${r.label}: ${story}`);
    if (story === 'never in the catalog') { before = null; await day(on, `${r.label} is missing from the catalog`); continue; }
    if (fall) { const list = read(people); list.list.push({ name: `a student from ${r.label}`, start: t, grad: `${y + 3}01`, chose: [] }); writeFileSync(people, JSON.stringify(list)); }
    if (before && fall) counts(before, `${y}-03-01`);
    if (story === 'in three parts') for (const [n, d] of [[50, `${y}-06-01`], [105, `${y}-06-10`]]) { const p = part(r, n); await day(d, `${r.label} posted in part, ${p.courses.length} classes`, reading(p, d)); }
    if (story?.startsWith('posted, withdrawn')) { const p = part(r, 80); await day(`${y}-09-25`, `${r.label} posted in part, ${p.courses.length} classes`, reading(p, `${y}-09-25`)); await day(`${y}-10-02`, `${r.label} withdrawn`, reading({ ...r, courses: r.courses.slice(0, 2), exams: [] }, `${y}-10-02`, 'held')); }
    if (story === 'posted during add/drop') await day(`${y}-08-30`, whole + ' early', reading(r, `${y}-08-30`));
    if (story === 'the menu has a January term') { const rows = [['January ' + (y + 1), `${y + 1}04`], [r.label, t], ['Winter Intersession', `${y + 1}00`]].map(([name, yale], id) => ({ id, label: name, yale })), got = placeTerms(rows, Date.parse(on)); if (got.terms.map((x) => x.code).join() !== t || got.unknown.length !== 2) problems.push({ day: on, text: `the menu of terms was read as ${JSON.stringify(got)}` }); }
    if (story === 'a fact is missing at first') { const f = cat.some(FACTS), early = fall ? `${y}-06-12` : `${y}-10-17`; await day(early, `${whole}, nobody has "${f}"`, reading(cat.without(r, f), early), /left something out: WARNING/); for (const k of [6, 4, 2]) reading(r, new Date(Date.parse(on) - k * 864e5).toISOString().slice(0, 10)); } // labels that come to many classes at once are believed once they stay
    await day(on, whole, reading(r, on)); if (story === 'canceled as a whole, and posted again') { const d1 = fall ? `${y}-07-05` : `${y}-11-10`; await day(d1, `${r.label} canceled as a whole`, reading({ ...r, courses: r.courses.map((c) => ({ ...c, status: 1 })) }, d1, 'held')); }
    if (story === 'a fact goes missing') { const f = cat.some(FACTS), d1 = fall ? `${y}-07-05` : `${y}-11-10`; await day(d1, `${r.label}, nobody has "${f}"`, reading(cat.without(r, f), d1), /left something out: WARNING/, 'kept'); const has = (l) => l.filter((c) => c.status === 2 && [].concat(c[f] || []).length).length, n = has(w.stored(t).courses); if (n && n < has(r.courses) * 0.9) problems.push({ day: d1, text: `${r.label}: of "${f}", which the catalog did not show that day, the site kept ${n} of ${has(r.courses)}` }); } // all of it stays, or the site says that it does not know if (!fall && before) counts(before, `${y}-11-20`);
    // Of the numbers that went to another course, only those where it happened are noted: the class may have been changed in another way.
    const reuse = y % 4 === 1 && read(people).list.flatMap((x) => x.chose).find((x) => x.t === t && x.kind === 'pick' && !x.at)?.crn, then = cat.later(r, { reuse }), d2 = fall ? `${y}-08-29` : `${y + 1}-01-20`; { const b = read(people); (b.reused ??= []).push(...cat.events.filter((e) => e.t === t && ['number reused', 'titles swapped', 'another topic'].includes(e.kind)).flatMap((e) => [e.crn, e.other]).filter(Boolean).map((c) => `${t}-${c}`)); writeFileSync(people, JSON.stringify(b)); } await day(d2, `${r.label} changed during add/drop`, reading(then, d2)); before = then;
    if (story === 'the newest list turns empty later') { const d3 = `${y}-09-20`; await day(d3, `${r.label} almost gone from the catalog`, reading({ ...then, courses: then.courses.slice(0, 3) }, d3, 'held')); }
  }
  return { problems, rows, events: cat.events, missed, dir };
}
/** Problems of one sort, whatever the class or the student. */
export const kindOf = (x) => x.replace(/^a student from [^:]*: /, 'student: ').split(': ').slice(0, x.startsWith('a student') ? 2 : 1).join(': ');
const label = (t) => `${t.endsWith('03') ? 'Fall' : 'Spring'} ${t.slice(0, 4)}`;
if (import.meta.url === pathToFileURL(process.argv[1]).href) {
  const has = (x) => process.argv.includes('--' + x), num = (x, d) => +(process.argv.find((a) => a.startsWith(`--${x}=`))?.split('=')[1] ?? d), began = Date.now();
  const { problems, rows, missed, events } = await decade({ stopped: has('stopped'), browser: has('browser'), years: num('years', 10), seed: num('seed', 2037) }), first = rows[0], last = rows.at(-1);
  console.log(`${missed.length} courses came back under a truly different title (${events.filter((e) => /^(new title|retitled)/.test(e.kind)).length} were retitled) and now have two short records, which nobody could tell from the catalog`);
  console.log(`decade${has('stopped') ? ', calendar and class sizes stopped' : ''}: ${rows.length} days, ${problems.length} problems, core.json ${first.core} to ${last.core} KB and next.json ${first.next} to ${last.next} KB gzipped, in ${Math.round((Date.now() - began) / 1000)}s`); process.exit(problems.length ? 1 : 0);
}
