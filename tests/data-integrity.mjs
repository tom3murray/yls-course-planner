// Independent checks that site/data is a faithful copy of data/raw.  node tests/data-integrity.mjs [--live[=N]]
// Deliberately does not reuse the build script's parsing, so a bug there cannot hide itself.
import { readFile, readdir } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { join, extname, resolve } from 'node:path';

const root = fileURLToPath(new URL('..', import.meta.url));
// RAW_DIR and OUT_DIR check a build in another folder, so CI can test the exact files it will publish.
const place = (p) => (p.startsWith('data/raw') && process.env.RAW_DIR ? resolve(process.env.RAW_DIR) + p.slice(8) : p.startsWith('site/data') && process.env.OUT_DIR ? resolve(process.env.OUT_DIR) + p.slice(9) : join(root, p));
const json = async (p) => JSON.parse(await readFile(place(p), 'utf8'));
const fails = [], warns = [];
const odd = (msg) => warns.push(['names', msg]);
const fail = (check, msg) => fails.push([check, msg]);
const DAYS = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];
const min = (s) => Number(s.split(':')[0]) * 60 + Number(s.split(':')[1]);
const squash = (s) => String(s ?? '').replace(/\s+/g, ' ').trim();

const core = await json('site/data/core.json');
const termFiles = (await readdir(place('data/raw'))).filter((f) => /^\d{6}\.json$/.test(f)).sort();
const everything = await Promise.all(termFiles.map((f) => json('data/raw/' + f)));
// Only published courses in the terms the site plans with. Any other term must be announced as being posted, or be old and small.
for (const r of everything) r.courses = r.courses.filter((c) => c.status === 2);
const raws = everything.filter((r) => core.terms.some((t) => t.code === r.term));
if (raws.length !== core.terms.length || raws.length < 3) fail('terms', `core lists ${core.terms.length} terms, raw has ${raws.length} of them`);
const past = new Set((await json('site/data/past.json').catch(() => ({ offerings: [] }))).offerings.map((o) => o.t)); // terms that core.json no longer carries (scripts/build-data.mjs)
for (const r of everything) if (!raws.includes(r) && !(past.has(r.term) && r.term < core.terms[0].code) && !core.posting?.some((p) => p.code === r.term) && r.courses.length > 100 && !r.term.endsWith('02')) fail('terms', `${r.term} has ${r.courses.length} courses but is left out`);
for (const t of core.terms) if (t.code.endsWith('02')) fail('terms', 'a summer term must not be a planning term');
for (const k of ['checkedAt', 'examsCheckedAt', 'builtAt']) if (!(Date.parse(core[k]) <= Date.now() + 6e5)) fail('terms', `${k} is not a past time: ${core[k]}`);
const sizes = raws.map((r) => r.courses.length).sort((a, b) => a - b);
if (core.offerings.filter((o) => o.t === core.next).length < sizes[sizes.length >> 1] * 0.35) fail('terms', `${core.next} lists too few courses to plan with`);
// next.json, which the first page opens with, must say exactly what core.json says about the coming term.
{
  const first = await json('site/data/next.json'), { offerings, groups, profs, ...rest } = core, coming = offerings.filter((o) => o.t === core.next), same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
  const want = { ...rest, offerings: coming, groups: groups.filter((g) => coming.some((o) => o.g === g.id)), profs: profs.filter((p) => coming.some((o) => o.prof.includes(p.name))) };
  for (const k of new Set([...Object.keys(want), ...Object.keys(first)])) if (!['rules', 'degree'].includes(k) && !same(first[k], want[k])) fail('next', `next.json and core.json differ in ${k}`);
}
// Students follow these links to Yale: a secure address there, with a place for the term and the class, and codes only for terms we list.
if (core.catalog) { // left out while it is the address the site knows by itself
  const { link = '', codes = {}, ...more } = core.catalog, host = link.match(/^https:\/\/([a-z0-9.-]+)\//)?.[1] ?? '';
  if (!/(^|\.)yale\.edu$/.test(host) || !link.includes('{term}') || !link.includes('{crn}') || Object.keys(more).length) fail('links', 'the address for classes is not usable: ' + JSON.stringify(core.catalog));
  for (const [t, y] of Object.entries(codes)) if (!/^20\d\d0[1-3]$/.test(t) || typeof y !== 'string' || !y || y === t) fail('links', `odd term code: ${t} ${JSON.stringify(y)}`);
}
// core.json leaves out ids and course/professor lists; rebuild them here independently.
const sorted = (f) => core.offerings.filter(f).map((o) => o.id).sort();
for (const o of core.offerings) { if (o.id) fail('size', 'core.json repeats ids'); o.id = o.t + '-' + o.crn; }
for (const g of core.groups) g.offered = sorted((o) => o.g === g.id);
for (const p of core.profs) p.offered = sorted((o) => o.prof.includes(p.name));
const byId = new Map();
for (const o of core.offerings) { if (byId.has(o.id)) fail('once', 'duplicate offering ' + o.id); byId.set(o.id, o); }

// The list of changes: small, only for the term ahead and the one that is running, and never a room (the catalog shows those only after sign-in).
const changes = await json('site/data/changes.json');
if (JSON.stringify(changes).length > 200000) fail('changes', 'changes.json is too large');
if (changes.logAt && !(Date.parse(changes.logAt) <= Date.now() + 6e5)) fail('changes', 'logAt is not a past time');
for (const e of changes.entries) {
  if (!(e.t >= (core.terms.at(-2)?.code ?? core.next) && Date.parse(e.at) <= Date.now() + 864e5 && e.title && ['added', 'removed', 'changed'].includes(e.kind))) fail('changes', 'malformed: ' + JSON.stringify(e).slice(0, 200));
  if (e.field === 'room' && (e.now || e.was)) fail('changes', 'a room is published: ' + e.crn);
}

// An unusual name ("Staff") is worth a look but must never stop an update.
let rawCount = 0;
for (const r of raws) {
  const desc = await json(`site/data/desc-${r.term}.json`);
  const seen = new Set();
  for (const c of r.courses) {
    rawCount++;
    const id = `${r.term}-${c.crn}`, o = byId.get(id);
    if (seen.has(c.crn)) fail('once', 'raw data lists CRN twice: ' + id);
    seen.add(c.crn);
    if (!o) { fail('once', 'missing from core.json: ' + id); continue; }
    if (o.title !== squash(c.title)) fail('title', `${id}: ${JSON.stringify(o.title)} vs ${JSON.stringify(c.title)}`);
    if (o.u !== c.uLo || (o.u2 ?? o.u) !== Math.max(c.uLo, c.uHi)) fail('units', `${id}: ${o.u}-${o.u2} vs ${c.uLo}-${c.uHi}`);
    const want = c.meets.filter((m) => DAYS.includes(m.day) && min(m.end) > min(m.start)).map((m) => [DAYS.indexOf(m.day) + 1, min(m.start), min(m.end)]);
    if (JSON.stringify(o.m) !== JSON.stringify(want)) fail('times', `${id}: ${JSON.stringify(o.m)} vs ${JSON.stringify(c.meets)}`);
    if (want.length !== c.meets.length) warns.push(['times', `${id}: ${c.meets.length - want.length} meeting(s) dropped: ${JSON.stringify(c.meets)}`]);
    if ((o.evc ?? o.ev) !== squash(c.evalType)) fail('evaltype', id);
    if (o.hl !== c.honors) fail('honors', id);
    if (!(id.slice(0, 6) === o.t && o.crn === c.crn && o.sec === c.sec && o.num === c.num)) fail('ids', id);
    if (!(c.crn in desc)) fail('desc', 'no description entry for ' + id);
    checkNames(id, o, c.instructors);
  }
  for (const e of r.exams) {
    const o = byId.get(`${r.term}-${e.crn}`);
    if (o?.ex && o.ex.s !== e.start) fail('exams', `${o.id}: exam start ${o.ex.s} vs ${e.start}`);
    if (o?.ex?.at < 300) fail('exams', `${o.id}: exam time before 5 AM`);
    if (o && squash(e.desc) && !o.ex && !o.exu) fail('exams', `${o.id}: ${e.desc} exam lost`);
  }
}
if (core.offerings.length !== rawCount) fail('once', `core has ${core.offerings.length} offerings, raw has ${rawCount}`);

// An unusual name ("Staff") is worth a look but must never stop an update.
function checkNames(id, o, raw) {
  for (const n of o.prof) {
    if (/,(?!\s*(Jr|Sr|II|III|IV)\b)|;|&|\//.test(n)) odd(`${id}: unsplit name ${JSON.stringify(n)}`);
    if (/(^|\s)and(\s|$)/.test(n)) odd(`${id}: "and" left in ${JSON.stringify(n)}`);
    if (/^(Jr|Sr|II|III|IV|and)\.?$/i.test(n) || !/\s/.test(n)) odd(`${id}: fragment ${JSON.stringify(n)} from ${JSON.stringify(raw)}`);
  }
  const words = (s) => String(s).split(/[\s,]+/).filter((w) => w && w !== 'and').join(' ');
  if (words(o.prof.join(' ')) !== words(raw)) fail('names', `${id}: ${JSON.stringify(o.prof)} does not rebuild ${JSON.stringify(raw)}`);
}

// Groups and professors must be a consistent index of the offerings.
const inGroup = new Map();
for (const g of core.groups) {
  if (!g.offered.length) fail('groups', 'empty group ' + g.id);
  for (const id of g.offered) { if (inGroup.has(id)) fail('groups', id + ' is in two groups'); inGroup.set(id, g.id); }
  if (g.offered.some((id, i) => i && id.slice(0, 6) < g.offered[i - 1].slice(0, 6))) fail('groups', g.id + ': offered not oldest to newest');
}
for (const o of core.offerings) if (inGroup.get(o.id) !== o.g) fail('groups', `${o.id}: g=${o.g} but listed under ${inGroup.get(o.id)}`);
const loose = new Map();
for (const g of core.groups) {
  const k = g.title.toLowerCase().replace(/&/g, 'and').replace(/\b(the|a|an|of|and|in|on|to|seminar)\b/g, '').replace(/[^a-z0-9]/g, '');
  loose.set(k, [...(loose.get(k) ?? []), g.title]);
}
for (const t of loose.values()) if (t.length > 1) warns.push(['groups', 'possibly the same course: ' + t.join(' | ')]);
// One CRN twice in the same group and term with identical times would show as a duplicate in the UI.
const profIds = new Set(core.profs.map((p) => p.id));
if (profIds.size !== core.profs.length) fail('profs', 'duplicate professor ids');
const lastFirst = new Map();
for (const p of core.profs) {
  const w = p.name.replace(/,?\s+(Jr|Sr|II|III|IV)\.?$/, '').split(' ');
  const k = (w[0] + ' ' + w.at(-1)).toLowerCase();
  lastFirst.set(k, [...(lastFirst.get(k) ?? []), p.name]);
}
for (const v of lastFirst.values()) if (v.length > 1) warns.push(['profs', 'possibly the same person: ' + v.join(' | ')]);
const nextTerm = core.terms.at(-1)?.code;
if (core.next !== nextTerm) fail('terms', `next=${core.next} but newest term is ${nextTerm}`);

// Enrollment and seat caps are the one thing from behind sign-in that the owner chose to publish. The file may hold nothing else.
const enrollment = await json('site/data/enrollment.json');
{
  const bad = (msg) => fail('enrollment', msg), keys = (o) => Object.keys(o ?? {}).join();
  if (keys(enrollment) !== 'v,asOf,terms' || enrollment.v !== 1) bad(`fields are ${keys(enrollment)}, not v, asOf and terms`);
  if (!/^20\d\d-\d\d-\d\d$/.test(enrollment.asOf) || !(Date.parse(enrollment.asOf) <= Date.now())) bad('asOf is not a past day: ' + enrollment.asOf);
  if (!Object.keys(enrollment.terms ?? {}).length) bad('no terms');
  const ok = (n) => Number.isInteger(n) && n >= 0 && n <= 1000;
  for (const [t, rows] of Object.entries(enrollment.terms ?? {})) {
    if (!/^20\d\d0[1-3]$/.test(t)) bad('not a term: ' + t);
    for (const [crn, x] of Object.entries(rows)) if (!/^\d{4,6}$/.test(crn) || !Array.isArray(x) || x.length !== 2 || !x.every(ok)) bad(`${t}-${crn}: ${JSON.stringify(x)}`);
    if (!Object.values(rows).some((x) => x[0] > 0)) bad(`${t}: every count is 0`);
    // The catalog can still change after this file was made, so a poor match is only worth a look.
    if (t >= core.next) warns.push(['enrollment', `${t} is not finished, so the site does not show its enrollment`]);
    const listed = core.offerings.filter((o) => o.t === t), miss = listed.filter((o) => !rows[o.crn]).length;
    if (miss > listed.length * 0.1) warns.push(['enrollment', `${t}: ${miss} of ${listed.length} classes have no enrollment`]);
  }
}

// Nothing else from behind Yale sign-in may be published: no evaluation fields, and no enrollment counts in any other file.
const BANNED = /^(evals?|evaluations?|rating|ratings|avg_?rating|recommend\w*|workload|responses?|respondents|enrolled|enrolled_?count|enroll(ment)?_?(count|total|num|size)|num_?enrolled|actual_?enroll\w*|wait_?list(ed)?_?(count|num|size)|seats(_?(left|taken|avail\w*))?|demand|bids?)$/i;
const listAll = async (d) => { const out = []; for (const e of await readdir(join(root, d), { withFileTypes: true })) { const p = d + '/' + e.name; if (e.isDirectory()) out.push(...await listAll(p)); else out.push(p); } return out; };
for (const f of [...await listAll('site'), ...await listAll('data')]) {
  if (f.endsWith('pending.json')) continue;
  if (/\.(csv|tsv|xlsx?|pdf|numbers|sqlite|db)$/i.test(f)) fail('private', 'unexpected file type: ' + f);
  if (extname(f) !== '.json') continue;
  const keys = new Set();
  JSON.parse(await readFile(join(root, f), 'utf8'), (k, v) => { if (k) keys.add(k); return v; });
  const bad = [...keys].filter((k) => BANNED.test(k));
  if (bad.length) fail('private', `${f}: keys ${bad.join(', ')}`);
}

// Optional: compare random offerings with the public catalog page (at most 10 page loads).
const live = process.argv.find((a) => a.startsWith('--live'));
if (live) {
  const { launch } = await import('../scraper/browser.mjs');
  const n = Math.min(10, Number(live.split('=')[1]) || 10);
  const pool = [...core.offerings], picks = [];
  while (picks.length < n) picks.push(...pool.splice(Math.floor(Math.random() * pool.length), 1));
  const browser = await launch();
  const page = await (await browser.newContext({ ignoreHTTPSErrors: false })).newPage();
  for (const o of picks) {
    const url = (core.catalog?.link ?? 'https://courses.law.yale.edu/CourseDetailPage?TermCode={term}&CRN={crn}').replace('{term}', encodeURIComponent(core.catalog?.codes?.[o.t] ?? o.t)).replace('{crn}', o.crn);
    try {
      await page.goto(url, { timeout: 30000, waitUntil: 'networkidle' }).catch(() => {});
      await page.waitForFunction((t) => document.body.innerText.includes(t), o.title.slice(0, 20), { timeout: 10000 }).catch(() => {});
      const text = squash(await page.evaluate(() => document.body.innerText));
      console.log(`live ${o.id} ${o.title}: ${o.prof.join(', ')}; ${o.u} units; ${o.m.length} meetings`);
      if (!text.includes(squash(o.title))) fail('live', `${o.id}: title not on page ${url}`);
      for (const p of o.prof) if (!text.includes(p)) fail('live', `${o.id}: professor ${p} not on page ${url}`);
      const clock = (n) => `${((Math.floor(n / 60) + 11) % 12) + 1}:${String(n % 60).padStart(2, '0')} ${n < 720 ? 'AM' : 'PM'}`;
      for (const [d, s, e] of o.m) {
        const re = new RegExp(`${DAYS[d - 1].slice(0, 3)}[a-z]*\\s*${clock(s)}\\s*-\\s*${clock(e)}`);
        if (!re.test(text)) fail('live', `${o.id}: meeting ${DAYS[d - 1]} ${clock(s)}-${clock(e)} not on page ${url}`);
      }
      const onPage = (text.match(/\d{1,2}:\d{2} [AP]M\s*-\s*\d{1,2}:\d{2} [AP]M/g) ?? []).length;
      if (onPage !== o.m.length) fail('live', `${o.id}: page lists ${onPage} meeting times, core has ${o.m.length} ${url}`);
      if (!new RegExp(`Units?: ${o.u}(\\D|$)`).test(text)) fail('live', `${o.id}: units ${o.u} not on page: ${text.match(/Units?:.{0,20}/)?.[0]} ${url}`);
      const field = o.evc ?? o.ev; if (field && !text.includes(field)) fail('live', `${o.id}: exam/paper type ${field} not on page ${url}`);
    } catch (e) { fail('live', `${o.id}: ${e.message.split('\n')[0]}`); }
  }
  await browser.close();
}

const group = (list) => list.reduce((m, [k, v]) => m.set(k, [...(m.get(k) ?? []), v]), new Map());
for (const [k, v] of group(warns)) console.log(`warn ${k} (${v.length}):\n  ` + v.slice(0, 8).join('\n  '));
for (const [k, v] of group(fails)) console.log(`FAIL ${k} (${v.length}):\n  ` + v.slice(0, 8).join('\n  '));
console.log(`data integrity: ${rawCount} offerings, ${core.groups.length} courses, ${core.profs.length} professors, ${fails.length} failures, ${warns.length} warnings`);
process.exit(fails.length ? 1 : 0);
