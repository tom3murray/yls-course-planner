// data/raw/*.json  ->  site/data/*.json   (see docs/ARCHITECTURE.md for the output format)
import { readFile, writeFile, readdir, mkdir } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { clean, baseTitle, groupId, slug, setAutoAliases, autoAliasesOf, SPLITS, DIVIDED } from './titles.mjs';
import { forecastAll } from './forecast.mjs';
import { people, listed, realTime } from './diff.mjs';
import { publishedChanges } from './changes.mjs';
export { people };
// RAW_DIR and OUT_DIR let tests build from a scratch copy.
const dir = (env, rel) => (env ? pathToFileURL(resolve(env) + '/') : new URL(rel, import.meta.url));
const RAW = dir(process.env.RAW_DIR, '../data/raw/'), OUT = dir(process.env.OUT_DIR, '../site/data/');
await mkdir(OUT, { recursive: true });
const files = (await readdir(RAW)).filter((f) => /^\d{6}\.json$/.test(f)).sort();
const allRaws = await Promise.all(files.map(async (f) => JSON.parse(await readFile(new URL(f, RAW), 'utf8'))));
const status = JSON.parse(await readFile(new URL('_status.json', RAW), 'utf8'));
// CI passes the live site's checkedAt after a failed or unchanged read, so it never moves backwards.
const checkedAt = [status.checkedAt, process.env.LAST_CHECKED].filter((d) => Date.parse(d) <= Date.now() + 6e5).sort().at(-1);
const examsCheckedAt = [status.parts?.exams?.at ?? status.checkedAt, process.env.LAST_EXAMS].filter((d) => Date.parse(d) <= Date.now() + 6e5).sort().at(-1);
setAutoAliases(await readFile(new URL('../aliases.json', RAW), 'utf8').then(JSON.parse, (e) => { if (e.code === 'ENOENT') return {}; throw e; }));
const n = status.notice, now = Date.now();
const notice = n?.text && !(Date.parse(n.from) > now) && !(Date.parse(n.to) < now) ? n.text : null;
const changelog = await readFile(new URL('../changelog.json', RAW), 'utf8').then(JSON.parse, (e) => { if (e.code === 'ENOENT') return []; throw e; });
const yls = await readFile(new URL('../yls-log.json', RAW), 'utf8').then((t) => JSON.parse(t).entries, () => []); // an extra: without it, only our own comparison is published
const DAY = { Monday: 1, Tuesday: 2, Wednesday: 3, Thursday: 4, Friday: 5, Saturday: 6, Sunday: 7 };
const mins = (s) => +s.slice(0, 2) * 60 + +s.slice(3, 5);
const ENROLL = { 'Open Enrollment': 'open', 'Limited Enrollment': 'limited', 'Faculty Permission': 'permission', 'Clinic/Practicum': 'clinic' };
const REQ = [[/Experiential/i, 'exp'], [/Professional Responsibility/i, 'pr'], [/No Drop/i, 'nodrop'], [/Cross-Cultural/i, 'ccc'], [/^First Term/i, 'first'], [/Reading Group/i, 'rg'], [/Criminal Law/i, 'crim'], [/Torts/i, 'torts'], [/New York Bar/i, 'nybar'], [/remote/i, 'remote']];
const unknownReqs = new Set();
const reqTags = (l) => l.map((r) => { const m = REQ.find(([x]) => x.test(r)); if (!m) unknownReqs.add(r); return m?.[1] ?? slug(r); });
// The planner works in fall and spring terms that are fully posted. A summer term, or a new term with only a few courses so
// far, is announced in `posting` instead: planning on it, or forecasting from it, would mislead.
const isMain = (r) => /0[13]$/.test(r.term), size = (r) => r.courses.filter(listed).length;
const mains = allRaws.filter(isMain), median = (a) => a.sort((x, y) => x - y)[a.length >> 1] ?? 0;
const normal = median(mains.slice(0, -1).map(size)), raws = mains.filter((r, i) => i < mains.length - 2 || size(r) >= normal * 0.4);
const newest = raws.at(-1).term, posting = allRaws.filter((r) => !raws.includes(r) && size(r) && (r.term > newest || !isMain(r) && r.term.slice(0, 4) >= newest.slice(0, 4))).map((r) => ({ code: r.term, label: r.label, count: size(r) }));
const terms = raws.map((r) => ({ code: r.term, label: r.label, season: r.term.endsWith('03') ? 'fall' : r.term.endsWith('01') ? 'spring' : 'summer', year: +r.term.slice(0, 4) }));
const offerings = [], groups = new Map(), profs = new Map();
for (const r of raws) {
  const ex = new Map(r.exams.map((e) => [e.crn, e])), desc = {};
  for (const c of r.courses.filter(listed)) {
    const id = `${r.term}-${c.crn}`, g = groupId(c.title, id), names = people(c.instructors), e = ex.get(c.crn);
    const o = {
      id, t: r.term, crn: c.crn, num: c.num, sec: c.sec, g, title: clean(c.title), prof: names,
      u: c.uLo, ...(c.uHi > c.uLo ? { u2: c.uHi } : {}), en: ENROLL[c.enroll] ?? slug(c.enroll), ev: clean(c.evalType),
      gm: c.gradeMode, hl: c.honors, ...(c.showCap && c.cap ? { cap: c.cap } : {}), req: reqTags(c.reqs),
      m: c.meets.map((m) => [DAY[m.day] ?? 0, mins(m.start), mins(m.end)]).filter((m) => m[0] && m[2] > m[1]),
      ...(c.hidden ? { hid: 1 } : {}), ...(c.wlOpen ? { wl: 1 } : {}), 
      ...(e && e.start > '2000' ? { ex: { k: e.kind, d: clean(e.desc), s: e.start, ...(e.end > e.start ? { e: e.end } : {}), ...(realTime(e.time) ? { at: mins(e.time) } : {}), ...(+e.hours ? { h: +e.hours } : {}) } } : clean(e?.desc) ? { exu: clean(e.desc) } : {}),
    };
    offerings.push(o); desc[c.crn] = c.desc ?? '';
    if (!groups.has(g)) groups.set(g, { id: g, title: '', offered: [] });
    const G = groups.get(g); G.title = SPLITS[id]?.[1] ?? baseTitle(c.title); G.offered.push(o.id);
    for (const n of names) { const p = slug(n); if (!profs.has(p)) profs.set(p, { id: p, name: n, offered: [] }); profs.get(p).offered.push(o.id); }
  }
  await writeFile(new URL(`desc-${r.term}.json`, OUT), JSON.stringify(desc));
}
for (const [part, whole] of Object.entries(DIVIDED)) if (groups.has(part) && groups.has(whole)) groups.get(part).was = whole;
const byId = new Map(offerings.map((o) => [o.id, o]));
const next = terms.at(-1).code;
forecastAll([...groups.values()], byId, terms);
for (const g of groups.values()) { const old = autoAliasesOf(g.id).filter((a) => !groups.has(a)); if (old.length) g.aliases = [...new Set([...(g.aliases ?? []), ...old])]; }
// Extras must never stop the course list from being published.
const RELATIONS = new URL('relations.mjs', import.meta.url);
if (existsSync(RELATIONS)) try { (await import(RELATIONS.href)).relate(groups, offerings, new Map(raws.flatMap((r) => r.courses.map((c) => [`${r.term}-${c.crn}`, c.desc ?? ''])))); }
catch (e) { console.log('WARNING relations skipped:', e.message); }
// `id` and `offered` are derived again by site/js/lib/data.js, which keeps the first load small.
const slim = (a, k) => a.map((x) => { const y = { ...x }; delete y[k]; return y; });
const line = (a) => '[\n' + a.map((x) => JSON.stringify(x)).join(',\n') + '\n]';
const write = (file, { terms, offerings, groups, profs }) => writeFile(new URL(file, OUT), `{"v":1,"builtAt":${JSON.stringify(builtAt)},"checkedAt":${JSON.stringify(checkedAt)},"examsCheckedAt":${JSON.stringify(examsCheckedAt)},"notice":${JSON.stringify(notice)},"posting":${JSON.stringify(posting)},"next":"${next}",\n"terms":${line(terms)},\n"offerings":${line(slim(offerings, "id"))},\n"groups":${line(slim([...groups.values()].sort((a, b) => a.title.localeCompare(b.title)), 'offered'))},\n"profs":${line(slim([...profs.values()].sort((a, b) => a.name.localeCompare(b.name)), 'offered'))}}\n`);
const builtAt = new Date().toISOString(), ahead = (o) => o.t === next, some = (m) => new Map([...m].filter(([, x]) => x.offered.some((id) => ahead(byId.get(id)))));
await write('core.json', { terms, offerings, groups, profs });
await write('next.json', { terms, offerings: offerings.filter(ahead), groups: some(groups), profs: some(profs) }); // the coming term alone: what the first page needs
// The years before the catalog, from the printed bulletins (scripts/bulletins). An extra: a problem here leaves the last file in place.
const BULLETINS = new URL('../bulletins/', RAW);
if (existsSync(BULLETINS)) try {
  const printed = await Promise.all((await readdir(BULLETINS)).filter((f) => /^\d{6}\.json$/.test(f)).sort().map(async (f) => JSON.parse(await readFile(new URL(f, BULLETINS), 'utf8'))));
  const { file } = (await import('./bulletins/match.mjs')).packHistory(printed, { groups, offerings, terms, faculty: existsSync(new URL('faculty.json', BULLETINS)) ? JSON.parse(await readFile(new URL('faculty.json', BULLETINS), 'utf8')) : {} });
  await writeFile(new URL('history.json', OUT), JSON.stringify(file) + '\n');
  console.log(file.rows.length, 'classes from the bulletins,', file.groups.length, 'courses');
} catch (e) { console.log('WARNING the bulletin years were left out:', e.message); }
const recent = allRaws.filter((r) => r.term >= next);
let changes = [];
try { changes = publishedChanges({ own: changelog, yls, raws: recent, next }); }
catch (e) { console.log('WARNING the catalog\'s change log was left out:', e.message); changes = publishedChanges({ own: changelog, yls: [], raws: recent, next }); }
await writeFile(new URL('changes.json', OUT), `{"logAt":${JSON.stringify(status.parts?.log?.at ?? null)},"entries":${line(changes)}}\n`);
if (unknownReqs.size) console.log('NOTE unknown requirement labels:', [...unknownReqs]);
console.log(terms.length, 'terms,', offerings.length, 'offerings,', groups.size, 'courses,', profs.size, 'professors; next =', next);
