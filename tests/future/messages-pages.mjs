// What the pages say, in years nobody has seen yet.  node tests/future/messages-pages.mjs     (part of npm run future, under a minute, without the internet)
// The site is built anew on about ten days of three years (2027, 2031 and 2036), twice with official bidding days and once after everybody stopped adding dates and class sizes. Then an old site is opened
// by someone who comes years after its last reading. On each day one or two of five students open the pages and some windows, and every text on the screen is read by the rules of lib/messages.mjs.
//   --list      writes into messages-pages.json on which page each text of the code was seen. A text that is not in the list makes the test fail
//   --unseen    with it: also takes in the texts that no page showed, under the module they stand in. Read them first
// The short form, without a browser, is tests/unit/pagemessages.test.mjs. My plan and the degree requirements have a test of their own.
import { cpSync, mkdirSync, readFileSync, rmSync, writeFileSync, readdirSync, existsSync, statSync } from 'node:fs';
import { createServer } from 'node:http';
import { join, extname } from 'node:path';
import { tmpdir } from 'node:os';
import { World, ROOT, sourceOf, onDay } from './lib/world.mjs';
import { Catalog, calendarOf } from './lib/generate.mjs';
import { faults, stageOf, label, nearDays, shows, compare, explain, readList, LIST, kindsOfSite } from './lib/messages.mjs';
import { launch } from '../../scraper/browser.mjs';
import { encodeShare } from '../../site/js/lib/share.js';
import * as tables from '../../scripts/titles.mjs';

const began = Date.now(), args = process.argv.slice(2), dir = join(process.env.FUTURE_DIR ?? join(tmpdir(), 'future'), 'messages'), read = (f) => JSON.parse(readFileSync(f, 'utf8')), from = join(sourceOf(true), 'raw');
const plus = (d, n) => new Date(Date.parse(d + 'T12:00:00Z') + n * 864e5).toISOString().slice(0, 10), before = (t, n) => { for (; n--; ) t = t.endsWith('03') ? t.slice(0, 4) + '01' : +t.slice(0, 4) - 1 + '03'; return t; }, after = (t, n) => { for (; n--; ) t = t.endsWith('01') ? t.slice(0, 4) + '03' : +t.slice(0, 4) + 1 + '01'; return t; };

// ---- the years
const raws = readdirSync(from).filter((f) => /^\d{6}\.json$/.test(f)).sort().map((f) => read(join(from, f))), auto = read(join(sourceOf(true), 'aliases.json')), cat = new Catalog({ raws, tables, auto, seed: 2037 }), w = new World(dir, true); w.aliases = auto; w.save();
const keep = (r) => { writeFileSync(w.file(r.term), JSON.stringify(r)); w.labels.set(r.term, r.label); return r; }; for (const r of raws) keep(r); // years in between are only laid down: decade.mjs is the test of reading them
const YEARS = [2027, 2031, 2036], STOPPED = 2031, moments = [], made = new Map(raws.map((r) => [r.term, r]));
const bidding = (t) => (t.endsWith('03') ? [`${t.slice(0, 4)}-06-25`, `${t.slice(0, 4)}-07-09`] : [`${+t.slice(0, 4) - 1}-10-26`, `${+t.slice(0, 4) - 1}-11-02`]);
function dates(t) { const c = w.calendar; c.terms[t] ??= calendarOf(t); c.enroll[t] ??= { bidding: bidding(t) }; c.grading[t] ??= t.endsWith('03') ? `${t.slice(0, 4)}-10-09` : `${t.slice(0, 4)}-03-10`; w.calendar = c; const last = made.get(before(t, 2)); if (last) { const e = w.enrollment; e.terms[last.term] ??= cat.enrolled(last); w.enrollment = e; } }
const make = (t) => made.get(t) ?? made.set(t, cat.term(t, { exams: calendarOf(t).exams })).get(t);
/** The built site of one day, in a folder of its own, from a copy of the catalog as it is now. Three builds run side by side. */
const queue = []; let busy = 0; const slot = () => new Promise((ok) => { queue.push(ok); free(); }), free = () => { while (busy < 3 && queue.length) { busy++; queue.shift()(); } };
function look(day) {
  const out = join(dir, 'built', day), copy = join(dir, 'copy', day), raw = join(copy, 'raw'), calendar = w.calendar; mkdirSync(out, { recursive: true }); cpSync(join(dir, 'data'), copy, { recursive: true }); writeFileSync(join(out, 'enrollment.json'), JSON.stringify(w.enrollment)); writeFileSync(join(raw, '_status.json'), JSON.stringify({ checkedAt: day + 'T16:00:00.000Z', parts: Object.fromEntries(['courses', 'exams', 'log', 'calendar', 'rules'].map((k) => [k, { at: day + 'T16:00:00.000Z' }])), terms: [...w.labels].sort().reverse().map(([code, l]) => ({ code, label: l })) }));
  moments.push({ day, out, calendar, built: (async () => { await slot(); const b = await onDay(day, 'scripts/build-data.mjs', [], { RAW_DIR: raw, OUT_DIR: out }); busy--; free(); rmSync(copy, { recursive: true, force: true }); if (b.code) throw new Error(`the build of ${day} stopped: ${b.out.slice(-600)}`); })() });
}
for (let y = 2027; y <= YEARS.at(-1); y++) {
  const visit = YEARS.includes(y), spring = `${y}01`, fall = `${y}03`, next = `${y + 1}01`, days = (l) => { if (visit) for (const d of l) look(`${y}-${d}`); }, post = (t, on) => { const r = make(t); if (!visit) return void keep(r); const a = w.read(r, on + 'T15:00:00Z'); if (a.verdict !== 'ok') keep(r); w.labels.set(t, r.label); };
  if (y < STOPPED) for (const t of [spring, fall, next]) dates(t); if (y === STOPPED + 2) for (let t = `${STOPPED}01`; t <= next; t = after(t, 1)) dates(t); if (y > STOPPED + 2) for (const t of [fall, next]) dates(t);
  days(['01-05', '01-20', '02-20', '04-10', '05-25']); post(fall, `${y}-06-20`); days(['06-28']); if (visit) { const r = cat.later(made.get(fall)), a = w.read(r, `${y}-07-15T15:00:00Z`); if (a.verdict === 'ok') made.set(fall, r); } // changes, for Catalog changes
  days(['07-20', '08-28']); post(next, `${y}-10-22`); days(['10-27', '11-20']); await new Promise((ok) => setImmediate(ok)); // the builds go on meanwhile
}
const old = moments.findLast((m) => m.day.startsWith('2027')); for (const day of ['2028-02-20', '2028-09-10', '2032-03-01', '2037-10-27']) moments.push({ ...old, day, stale: true }); // nobody has touched the site since

// ---- the students
const TYPE = { '.js': 'text/javascript', '.css': 'text/css', '.html': 'text/html', '.json': 'application/json', '.svg': 'image/svg+xml', '.png': 'image/png', '.woff2': 'font/woff2', '.webmanifest': 'application/json' }, files = new Map(), fileOf = (f) => files.get(f) ?? files.set(f, existsSync(f) && statSync(f).isFile() ? readFileSync(f) : null).get(f);
const NAMES = ['a new student', 'a first-year', 'a second-year with a schedule', 'a student in the last spring', 'a graduate'];
function student(name, core) {
  const t = core.next, now = core.offerings.filter((o) => o.t === t), pick = (f, n = 1) => now.filter(f).slice(0, n).map((o) => o.crn), base = (start, more = {}) => JSON.stringify({ v: 1, profile: { start, grad: after(start, 5), joint: false }, interest: {}, notes: {}, sched: {}, bids: {}, plan: {}, ...more });
  const entry = (k) => (before(t, k).endsWith('03') ? before(t, k) : before(t, k + 1)), mine = [...pick((o) => o.en === 'limited' && o.m?.length, 3), ...pick((o) => o.en === 'permission'), ...pick((o) => o.en === 'clinic'), ...pick((o) => o.en === 'open')], some = { sched: { [t]: { active: 0, list: [{ name: 'A', picks: mine }, { name: 'B', picks: mine.slice(1, 3) }] } }, bids: { [t]: { status: { [mine[0]]: 'in', [mine[1]]: 'wait' } } }, plan: { [after(t, 1)]: core.groups.slice(0, 2).map((g) => ({ g: g.id })) } };
  return name === NAMES[0] ? null : name === NAMES[1] ? base(entry(0)) : name === NAMES[2] ? base(entry(2), some) : name === NAMES[3] ? base(before(entry(0), 4), some) : base(before(entry(0), 8), { plan: { [before(t, 4)]: core.groups.slice(3, 6).map((g) => ({ g: g.id })) } });
}
const bad = new Map(), seen = new Map(), kinds = kindsOfSite(), finder = [...kinds.keys()].map((k) => [k, shows(k)]), texts = new Map(); let opened = 0;
const isOver = (t, cal, today) => (cal.terms[t]?.exams ? today > cal.terms[t].exams[1] : today > `${t.slice(0, 4)}-${t.endsWith('03') ? '12-31' : '06-15'}`);

const MONTH = Object.fromEntries('January February March April May June July August September October November December'.split(' ').map((x, i) => [x, String(i + 1).padStart(2, '0')])); /** The days that descriptions name, which carry no year. */
const said = (m) => (m.said ??= readdirSync(m.out).filter((f) => f.startsWith('desc-')).flatMap((f) => [...String(fileOf(join(m.out, f))).matchAll(/\b([A-Z][a-z]{2,8})\.? (\d{1,2})\b/g)]).flatMap(([, a, b]) => { const k = Object.keys(MONTH).find((x) => x.startsWith(a)); return k ? [0, 1, -1].map((n) => `${+m.day.slice(0, 4) + n}-${MONTH[k]}-${b.padStart(2, '0')}`) : []; }));

/** One tab with a server of its own, which gives the site's own files once and the data of the day that is being visited. */
async function tab(browser) {
  const me = { m: null, where: '' }, server = createServer((q, r) => { const path = decodeURIComponent(new URL(q.url, 'http://x').pathname).slice(1) || 'index.html', day = path.startsWith('data/'), body = (day && fileOf(join(me.m.out, path.slice(5)))) || (/^data\/(?:core|next|past|changes|desc|enroll)/.test(path) ? null : fileOf(join(ROOT, 'site', path)));
    if (path === 'empty') return r.end(' '); r.writeHead(body ? 200 : 404, { 'content-type': TYPE[extname(path)] ?? 'text/plain', ...(day ? { date: me.at.toUTCString(), 'cache-control': 'no-store' } : { 'cache-control': 'max-age=99999, immutable' }) }).end(body ?? ''); });
  await new Promise((ok) => server.listen(0, '127.0.0.1', ok)); const context = await browser.newContext({ viewport: { width: 1280, height: 1500 }, reducedMotion: 'reduce', serviceWorkers: 'block' }), p = await context.newPage(); context.setDefaultTimeout(4000); p.on('pageerror', (e) => note(`${me.where}: an error: ${e.message}`));
  await context.addInitScript(() => addEventListener('DOMContentLoaded', () => { const s = new CSSStyleSheet(); s.replaceSync('.desc{display:none!important}'); document.adoptedStyleSheets = [s]; })); // what Yale writes about a course is not ours
  return Object.assign(me, { p, base: `http://127.0.0.1:${server.address().port}/`, close: async () => { await context.close(); server.closeAllConnections(); await new Promise((ok) => server.close(ok)); } });
}
const note = (x, kind = x) => bad.set(kind, [...(bad.get(kind) ?? []), x]);

async function visit(at_, m, name, second) { // second: the other student of the day, without the longest lists
  const json = (f) => JSON.parse(fileOf(join(m.out, f))), core = json('core.json'), today = m.day, next = core.next, cal = m.calendar, span = cal.terms[next], late = today > `${next.slice(0, 4)}-${next.endsWith('03') ? '10-15' : '02-28'}`, stage = stageOf({ bidding: cal.enroll[next]?.bidding, adddrop: cal.enroll[next]?.adddrop ?? span?.adddrop, exams: span?.exams }, today); if (late && stage.add === '?') Object.assign(stage, { bid: 'over', add: 'over' });
  const over = core.terms.map((t) => t.code).filter((t) => isOver(t, cal, today)), day = [m.day, plus(m.day, 1), plus(m.day, -1)], near = nearDays([...[JSON.stringify(cal), fileOf(join(m.out, 'core.json')), fileOf(join(m.out, 'next.json')), fileOf(join(m.out, 'changes.json')), fileOf(join(m.out, 'enrollment.json'))].flatMap((x) => String(x ?? '').match(/20\d\d-\d\d-\d\d/g) ?? []), ...day, ...said(m)], today);
  const { p, base } = at_, where = `${today}${m.stale ? ' on a site last read in 2027' : ''}, ${name}`; Object.assign(at_, { m, where, at: new Date(today + 'T17:00:00Z') });
  await p.goto(base + 'empty'); await p.evaluate((raw) => { localStorage.clear(); sessionStorage.clear(); if (raw) localStorage.setItem('yls-planner.v1', raw); }, student(name, core)); await p.clock.setFixedTime(at_.at);
  const settle = () => p.evaluate(async () => { let was = -1, calm = 0; for (let i = 0; i < 1600 && calm < 3; i++) { await new Promise((ok) => setTimeout(ok, 12)); const n = document.body.textContent.length; calm = n === was && document.querySelector('main h1') && !/Loading the course list/.test(document.querySelector('main').textContent) ? calm + 1 : 0; was = n; } });
  const judge = async (page, box = false) => { opened++; const { text, rows } = await p.evaluate((b) => { const e = b ? [...document.querySelectorAll('dialog[open]')].at(-1) : document.body; return { text: e?.innerText ?? '', rows: [...(e?.querySelectorAll('article, .classes > li') ?? [])].map((x) => x.innerText) }; }, box);
    for (const f of faults({ text, rows, window: box, today, next, stage, over, near })) note(`${where}, ${page}: ${f}`, `${page}: ${f}`.replace(/\d+|(?<=")[^"]*/g, '#').slice(0, 90)); if (page === 'a shared plan that is over' && /still needed|not met yet/i.test(text)) note(`${where}, ${page}: it says what is "still needed", and its last term is over`); for (const x of text.matchAll(/totals through ((?:Fall|Spring) \d{4})/g)) if (core.terms.some((t) => label(t.code) === x[1] && !over.includes(t.code))) note(`${where}, ${page}: asks for totals through ${x[1]}, which still runs`); const flat = text.replace(/[\u00a0\u2060]/g, ' ').replace(/[ \t]+/g, ' '); texts.set(page, (texts.get(page) ?? new Set()).add(flat)); };
  const windowOf = async (page, press, name_) => { const e = p.locator(press).locator('visible=true').first(); if (!(await e.count())) return; try { await e.click({ timeout: 1500 }); await settle(); if (await p.locator('dialog[open]').count()) await judge(name_, !/two|share|builder/.test(name_)); else await judge(page); await p.keyboard.press('Escape'); await settle(); } catch (x) { if (!/Timeout|intercepts/.test(x.message)) throw x; } };
  const now = core.offerings.filter((o) => o.t === next), often = now.find((o) => core.offerings.filter((x) => x.g === o.g).length > 4)?.g, gone = core.groups.find((g) => !now.some((o) => o.g === g.id))?.id, clinic = now.find((o) => o.en === 'clinic')?.g, limited = now.find((o) => o.en === 'limited')?.g, past = core.terms.map((t) => t.code).sort()[1], prof = core.profs.find((x) => x.name === now.find((o) => o.prof.length)?.prof[0])?.id, lastProf = core.profs.at(-1)?.id, crns = now.slice(5, 9).map((o) => o.crn);
  const links = [['a shared schedule', { kind: 'schedule', term: next, crns, by: 'Maya', on: today }], ['a shared schedule of an earlier term', { kind: 'schedule', term: past, crns: core.offerings.filter((o) => o.t === past).slice(0, 3).map((o) => o.crn), by: 'Maya' }], ['a shared plan', { kind: 'plan', start: before(next, 2), grad: after(next, 3), by: 'Maya', plan: { [next]: now.slice(0, 2).map((o) => ({ g: o.g, crn: o.crn })), [after(next, 1)]: [{ g: often }] } }], ['a shared plan that is over', { kind: 'plan', start: before(past, 1), grad: past, plan: { [past]: [{ g: gone }] } }]];
  const extra = m.turn % 2, ROUTES = [['Schedule', ''], ['Courses next term', 'next'], !second && !extra && ['All courses', 'courses'], ['a course', `course/${often}`], extra ? ['a course', `course/${gone}`] : ['a course', `course/${limited}`], clinic && ['a clinic', `course/${clinic}`], extra && !second ? ['Professors', 'profs'] : ['a professor', `prof/${prof}`], !extra && ['a professor', `prof/${lastProf}`], ['Catalog changes', 'changes'], extra ? ['About', 'about'] : ['This device', 'data'], ['one term', `term/${next}`], ...await Promise.all(links.filter((_, i) => i % 2 === extra).map(async ([n, x]) => [n, 's/' + await encodeShare(x)]))].filter(Boolean);
  await p.goto(base + '#/' + ROUTES[0][1]);
  for (const [page, route] of ROUTES) {
    await p.evaluate((r) => { location.hash = '#/' + r; }, route); await settle(); await judge(page);
    if (page === 'Schedule') { await windowOf(page, 'main .classes .offer-title', 'the window of a class'); await windowOf(page, 'main .classes > li:nth-child(4) .offer-title', 'the window of a class'); await windowOf(page, 'main .share-open', 'the share window'); await windowOf(page, 'main button:has-text("Build")', 'the schedule builder'); await windowOf(page, '[data-f="ver"]', 'the window of two schedules'); }
    if (page === 'Courses next term') for (const n of [2, 7]) await windowOf(page, `main article:nth-of-type(${n}) h2 a, main .vlist > :nth-child(${n}) h2 a`, 'the window of a class');
    if (page === 'All courses') await windowOf(page, 'main .vlist > :nth-child(3) h2 a', 'the window of a course');
    if (/^(?:Courses next term|All courses|Professors)$/.test(page)) { await p.getByRole('searchbox').first().fill([['property', 'no such class'], ['tax', 'small group']][extra][now.length % 2]); await settle(); await judge(page); }
    if (page === 'This device') await windowOf(page, 'main button:has-text("dates")', 'the window of your dates');
  }
}

const browser = await launch({ local: true }), jobs = moments.flatMap((m, i) => { m.turn = i; return [NAMES[i % 5], ...((i >> 1) % 2 ? [] : [NAMES[(i + 2) % 5]])].map((n, k) => [m, n, k > 0]); });
try { await Promise.all(Array.from({ length: 6 }, async () => { const t = await tab(browser); for (let j; (j = jobs.shift()); ) { await j[0].built; await visit(t, ...j); } await t.close(); })); } finally { await browser.close(); }

// ---- the list
for (const [page, set] of texts) { const all = [...set].join('\n').toLowerCase(); for (const [k, is] of finder) if (!seen.has(k) && is(all)) seen.set(k, page); }
if (args.includes('--list')) { const was = readList(), known = new Map(Object.entries(was).flatMap(([p, l]) => l.map((t) => [t, p]))), out = {}; for (const [t, { file }] of kinds) { const page = seen.get(t) ?? known.get(t) ?? (args.includes('--unseen') && `not seen by the test: ${file}`); if (page) (out[page] ??= []).push(t); }
  writeFileSync(LIST, JSON.stringify(Object.fromEntries(Object.entries(out).sort(([a], [b]) => a.startsWith('not') - b.startsWith('not') || a.localeCompare(b)).map(([p, l]) => [p, l.sort()])), null, 1) + '\n'); }
const { fresh, gone } = compare(kinds, readList()); for (const [t, x] of fresh) bad.set(t, [explain(t, x, seen.get(t))]); for (const t of gone) bad.set(t, [`The list names a text that the code no longer has: "${t}". Run: node tests/future/messages-pages.mjs --list`]);
for (const l of bad.values()) console.log(`FAIL ${l[0]}${l.length > 1 ? `  (and ${l.length - 1} more like it)` : ''}`);
console.log(`${opened} pages and windows read on ${moments.length} days, ${kinds.size} texts known, ${seen.size} of them seen, ${bad.size} problems, ${Math.round((Date.now() - began) / 1000)} seconds`); process.exit(bad.size ? 1 : 0);
