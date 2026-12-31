// data/raw/*.json  ->  site/data/*.json   (see docs/ARCHITECTURE.md for the output format)
import { readFile, writeFile, readdir, mkdir } from 'node:fs/promises';
import { clean, baseTitle, groupId, slug } from './titles.mjs';
import { forecastAll } from './forecast.mjs';
const RAW = new URL('../data/raw/', import.meta.url), OUT = new URL('../site/data/', import.meta.url);
await mkdir(OUT, { recursive: true });
const files = (await readdir(RAW)).filter((f) => /^\d{6}\.json$/.test(f)).sort();
const raws = await Promise.all(files.map(async (f) => JSON.parse(await readFile(new URL(f, RAW), 'utf8'))));
const status = JSON.parse(await readFile(new URL('_status.json', RAW), 'utf8'));
const DAY = { Monday: 1, Tuesday: 2, Wednesday: 3, Thursday: 4, Friday: 5, Saturday: 6, Sunday: 7 };
const mins = (s) => +s.slice(0, 2) * 60 + +s.slice(3, 5);
const ENROLL = { 'Open Enrollment': 'open', 'Limited Enrollment': 'limited', 'Faculty Permission': 'permission', 'Clinic/Practicum': 'clinic' };
const REQ = [[/Experiential/i, 'exp'], [/Professional Responsibility/i, 'pr'], [/No Drop/i, 'nodrop'], [/Cross-Cultural/i, 'ccc'], [/^First Term/i, 'first'], [/Reading Group/i, 'rg'], [/Criminal Law/i, 'crim'], [/Torts/i, 'torts'], [/New York Bar/i, 'nybar'], [/remote/i, 'remote']];
const unknownReqs = new Set();
const reqTags = (l) => l.map((r) => { const m = REQ.find(([x]) => x.test(r)); if (!m) unknownReqs.add(r); return m?.[1] ?? slug(r); });
export const people = (s) => clean(s).split(/\s*,\s*and\s+|\s+and\s+|\s*,\s*(?!Jr|Sr|II|III|IV)/).map(clean).filter(Boolean);
const terms = raws.map((r) => ({ code: r.term, label: r.label, season: r.term.endsWith('03') ? 'fall' : r.term.endsWith('01') ? 'spring' : 'summer', year: +r.term.slice(0, 4) }));
const offerings = [], groups = new Map(), profs = new Map();
for (const r of raws) {
  const ex = new Map(r.exams.map((e) => [e.crn, e])), desc = {};
  for (const c of r.courses) {
    const g = groupId(c.title), names = people(c.instructors), e = ex.get(c.crn);
    const o = {
      id: r.term + '-' + c.crn, t: r.term, crn: c.crn, num: c.num, sec: c.sec, g, title: clean(c.title), prof: names,
      u: c.uLo, ...(c.uHi > c.uLo ? { u2: c.uHi } : {}), en: ENROLL[c.enroll] ?? slug(c.enroll), ev: clean(c.evalType),
      gm: c.gradeMode, hl: c.honors, ...(c.showCap && c.cap ? { cap: c.cap } : {}), req: reqTags(c.reqs),
      m: c.meets.map((m) => [DAY[m.day] ?? 0, mins(m.start), mins(m.end)]).filter((m) => m[0] && m[2] > m[1]),
      ...(c.hidden ? { hid: 1 } : {}), ...(c.wlOpen ? { wl: 1 } : {}), ...(c.status !== 2 ? { st: c.status } : {}),
      ...(e && e.start > '2000' ? { ex: { k: e.kind, d: clean(e.desc), s: e.start, ...(e.end > e.start ? { e: e.end } : {}), ...(e.time > '00:00:00' ? { at: mins(e.time) } : {}), ...(+e.hours ? { h: +e.hours } : {}) } } : {}),
      upd: c.updated?.slice(0, 10),
    };
    offerings.push(o); desc[c.crn] = c.desc ?? '';
    if (!groups.has(g)) groups.set(g, { id: g, title: '', offered: [] });
    const G = groups.get(g); G.title = baseTitle(c.title); G.offered.push(o.id);
    for (const n of names) { const p = slug(n); if (!profs.has(p)) profs.set(p, { id: p, name: n, offered: [] }); profs.get(p).offered.push(o.id); }
  }
  await writeFile(new URL(`desc-${r.term}.json`, OUT), JSON.stringify(desc));
}
const byId = new Map(offerings.map((o) => [o.id, o]));
const next = terms.at(-1).code;
forecastAll([...groups.values()], byId, terms);
const line = (a) => '[\n' + a.map((x) => JSON.stringify(x)).join(',\n') + '\n]';
await writeFile(new URL('core.json', OUT), `{"v":1,"builtAt":${JSON.stringify(new Date().toISOString())},"checkedAt":${JSON.stringify(status.checkedAt)},"next":"${next}",\n"terms":${line(terms)},\n"offerings":${line(offerings)},\n"groups":${line([...groups.values()].sort((a, b) => a.title.localeCompare(b.title)))},\n"profs":${line([...profs.values()].sort((a, b) => a.name.localeCompare(b.name)))}}\n`);
if (unknownReqs.size) console.log('NOTE unknown requirement labels:', [...unknownReqs]);
console.log(terms.length, 'terms,', offerings.length, 'offerings,', groups.size, 'courses,', profs.size, 'professors; next =', next);
