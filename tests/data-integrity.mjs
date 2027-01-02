// Independent checks that site/data is a faithful copy of data/raw.  node tests/data-integrity.mjs [--live[=N]]
// Deliberately does not reuse the build script's parsing, so a bug there cannot hide itself.
// A fact that is well formed must be on the site as it is. One that is not may be missing there or "Not stated", and never stops an update. What does: a wrong copy, a private field, too many classes missing, or relations between classes that vanished without a word.
import { readFile, readdir } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { existsSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { privateIn } from '../scripts/private.mjs';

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

// What a reader could be sure of, judged without the build's own rules.
const LOST = 'Not stated', good = (v, max) => typeof v === 'string' && v.length <= max && !/[<>&\u0000-\u001f\uFFFD]/.test(v), num = (v, max) => typeof v === 'number' && v >= 0 && v <= max;
const usable = (c) => c && /^\d{3,9}$/.test(String(c.crn ?? '').trim()) && typeof c.title === 'string' && (c.title.replace(/<[^>]*>/g, ' ').match(/\p{L}/gu) ?? []).length > 1 && !/\uFFFD\uFFFD/.test(c.title);
const real = (m) => DAYS.includes(m?.day) && [m.start, m.end].every((x) => /^([01]\d|2[0-3]):[0-5]\d/.test(x)) && min(m.end) > min(m.start), whole = (v) => Number.isInteger(v) || (typeof v === 'string' && /^\s*\d+\s*$/.test(v));
const core = await json('site/data/core.json'), held = core.held ?? [], unsaid = core.unsaid ?? [];
const termFiles = (await readdir(place('data/raw'))).filter((f) => /^\d{6}\.json$/.test(f)).sort();
const everything = (await Promise.all(termFiles.map(async (f) => { const term = f.slice(0, 6), r = await json('data/raw/' + f).catch(() => null), sound = Array.isArray(r?.courses) && (!r.term || r.term === term); return { term, sound, courses: sound ? r.courses : [], exams: sound && Array.isArray(r.exams) ? r.exams : [] }; })));
// Only published courses in the terms the site plans with. Any other term must be announced as being posted, or be old and small.
for (const r of everything) r.courses = r.courses.filter((c) => !whole(c?.status) || +c.status === 2);
// A term whose file could not be used stands as it was published last. That must have a reason, and it must not be empty.
for (const t of held) { const r = everything.find((x) => x.term === t), n = core.offerings.filter((o) => o.t === t).length; warns.push(['held', `${t} stays as it was published: ${!r ? 'its file is missing' : !r.sound ? 'its file cannot be used' : `its file lists ${r.courses.length} classes, and ${n} were published`}`]); if (r?.sound && r.courses.filter(usable).length >= n * 0.85 && r.courses.every(usable)) fail('terms', `${t} is held back, and its file looks fine`); }
const raws = everything.filter((r) => r.sound && !held.includes(r.term) && core.terms.some((t) => t.code === r.term)), count = new Map(core.terms.map((t) => [t.code, core.offerings.filter((o) => o.t === t.code).length]));
for (const t of core.terms) if (!count.get(t.code) || (!raws.some((r) => r.term === t.code) && !held.includes(t.code))) fail('terms', `${t.code} has ${count.get(t.code)} classes on the site and no usable file`);
if (!core.terms.length) fail('terms', 'there is no term');
const usual = [...count.values()].slice(-7).sort((a, b) => a - b)[Math.min(count.size, 7) >> 1] ?? 0; // the last few years: a school can grow or shrink
const past = new Set((await json('site/data/past.json').catch(() => ({ offerings: [] }))).offerings.map((o) => o.t)); // terms that core.json no longer carries (scripts/build-data.mjs)
for (const r of everything) if (r.sound && !held.includes(r.term) && !raws.includes(r) && !(past.has(r.term) && r.term < core.terms[0].code) && !core.posting?.some((p) => p.code === r.term) && r.courses.length > usual * 0.6 && !r.term.endsWith('02')) fail('terms', `${r.term} has ${r.courses.length} courses but is left out`);
for (const t of core.terms) if (t.code.endsWith('02')) fail('terms', 'a summer term must not be a planning term');
for (const k of ['checkedAt', 'examsCheckedAt', 'builtAt']) if (!(Date.parse(core[k]) <= Date.now() + 6e5)) fail('terms', `${k} is not a past time: ${core[k]}`);
// The reader waits for weeks before it believes a list that shrank so much. Refusing it here as well would stop every later update, of all terms.
if (count.get(core.next) < usual * 0.35) { const say = `${core.next} lists too few courses to plan with`; if (count.get(core.next) < usual * 0.15) fail('terms', say); else warns.push(['terms', say]); }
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

let rawCount = 0;
const wrong = new Map(); // term -> classes whose professors are not those of the catalog
const silent = new Map(), hush = (t, k) => silent.set(`${t} ${k}`, (silent.get(`${t} ${k}`) ?? 0) + 1); // facts that were well formed and still are not on the site
for (const r of raws) {
  const desc = await json(`site/data/desc-${r.term}.json`), seen = new Map(), out = [], names = new Map(); r.asks = [];
  for (const c of r.courses.filter(usable)) { const k = String(c.crn).trim(); names.set(k, new Set(names.get(k)).add(squash(c.title))); }
  for (const c of r.courses) {
    const crn = String(c?.crn ?? '').trim(), id = `${r.term}-${crn}`, o = byId.get(id);
    if (!usable(c)) { out.push(crn || 'no CRN'); continue; }
    if (names.get(crn).size > 1) { out.push(crn + ' (listed twice)'); if (o) fail('once', `two classes have the CRN, and one is shown: ${id}`); continue; }
    if (seen.has(crn)) continue;
    seen.set(crn, squash(c.title)); rawCount++;
    if (!o) { fail('once', 'missing from core.json: ' + id); continue; }
    const unread = (k) => c.odd?.includes?.(k); // named by the reader (scripts/facts.mjs)
    if (good(c.title, 300) ? o.title !== squash(c.title) : !o.title || /[<>]/.test(o.title) || o.title.length > 300) fail('title', `${id}: ${JSON.stringify(o.title)} vs ${JSON.stringify(c.title)?.slice(0, 200)}`);
    if (num(c.uLo, 20) && num(c.uHi, 20) ? o.u !== c.uLo || (o.u2 ?? o.u) !== Math.max(c.uLo, c.uHi) : o.u !== null && o.u !== Number(c.uLo)) fail('units', `${id}: ${o.u}-${o.u2} vs ${c.uLo}-${c.uHi}`);
    const all = Array.isArray(c.meets) ? c.meets : [null], sure = all.filter(real), want = sure.map((m) => [DAYS.indexOf(m.day) + 1, min(m.start), min(m.end)]);
    if (sure.length < all.length || unread('time')) { want.push([0, 0, 0]); warns.push(['times', `${id}: a meeting that cannot be read: ${JSON.stringify(c.meets)?.slice(0, 200)}`]); }
    if (JSON.stringify(o.m) !== JSON.stringify(want)) if (!want.length && JSON.stringify(o.m) === '[[0,0,0]]') hush(r.term, 'time'); else fail('times', `${id}: ${JSON.stringify(o.m)} vs ${JSON.stringify(c.meets)?.slice(0, 200)}`);
    if (good(c.evalType, 80) && /\p{L}{2}|^$/u.test(c.evalType) && (o.evc ?? o.ev) !== squash(c.evalType) && !(/\bor\b/i.test(c.evalType) && /exam/i.test(c.evalType) && /paper/i.test(c.evalType) && o.ev === 'Exam with Paper Option')) { if ((o.evc || o.ev) !== LOST) fail('evaltype', id); else if (c.evalType && !/\b(no|not|non|without|none|never)\b/i.test(c.evalType)) hush(r.term, 'exam or paper'); }
    if (o.en === 'open' && !/^\s*open/i.test(c.enroll)) fail('enroll', `${id}: open, but the catalog says ${JSON.stringify(c.enroll)?.slice(0, 80)}`);
    if (num(c.honors, 3) ? o.hl !== c.honors : o.hl !== 0 && o.hl !== Number(c.honors)) fail('honors', id);
    if (num(c.gradeMode, 3) && o.gm !== c.gradeMode && o.gm !== 0) fail('grading', id); // 0: not known any more
    if (!(o.t === r.term && o.crn === crn && (!good(c.sec, 20) || o.sec === squash(c.sec)) && (!good(c.num, 20) || o.num === squash(c.num)))) fail('ids', id);
    if (!(crn in desc)) fail('desc', 'no description entry for ' + id); else if (typeof c.desc === 'string' && c.desc.length < 50000 && desc[crn] !== c.desc) fail('desc', 'another description for ' + id);
    if (good(c.instructors, 1000) && /\p{L}{2}|^$/u.test(c.instructors)) checkNames(id, o, c.instructors);
    r.asks.push([String(c.desc ?? ''), o]);
  }
  if (out.length > Math.max(3, r.courses.length * 0.02)) fail('whole', `${r.term}: ${out.length} of ${r.courses.length} classes cannot be used, for example ${out[0]}`); else if (out.length) warns.push(['aside', `${r.term}: left out ${out.join(', ')}`]);
  for (const e of r.exams) {
    const o = byId.get(`${r.term}-${e?.crn}`); if (!o) continue;
    if (o.ex && o.ex.s !== String(e.start).slice(0, 10)) fail('exams', `${o.id}: exam start ${o.ex.s} vs ${e.start}`);
    if (o.ex?.at < 300 || Number.isNaN(Date.parse(o.ex?.s ?? '2000-01-01'))) fail('exams', `${o.id}: no time for an exam: ${JSON.stringify(o.ex)}`);
    if (good(e.desc, 80) && squash(e.desc) && !o.ex && !o.exu) fail('exams', `${o.id}: ${e.desc} exam lost`);
  }
}
for (const [k, n] of silent) if (!unsaid.some((w) => k.endsWith(w) || (k.endsWith('time') && w === 'meeting times')) && n > Math.max(3, 0.15 * count.get(k.slice(0, 6)))) fail('silent', `${k}: ${n} classes have it in the catalog and not on the site`);
for (const [t, n] of wrong) if (n > Math.max(10, 0.1 * count.get(t))) fail('names', `${t}: the professors of ${n} classes are not those of the catalog`);
const standing = held.reduce((n, t) => n + (count.get(t) ?? 0), 0);
if (core.offerings.length !== rawCount + standing) fail('once', `core has ${core.offerings.length} offerings, raw has ${rawCount}${standing ? ` and ${standing} stand as published` : ''}`);

// What one class has to do with another is read from sentences. When many descriptions speak of it and the site has none, the reading broke, and not YLS.
const G = new Map(core.groups.map((g) => [g.id, g])), RELATED = [['prerequisites', /\bprerequisites?\b/i, (o) => { const g = G.get(o.g) ?? {}; return g.pre || g.know || g.rec || g.base; }], ['yearlong classes', /\byear-?long\b|\bfull-year\b/i, (o) => o.yl], ['clinics with two halves', /must (?:also )?be enrolled|taken simultaneously/i, (o) => o.pair], ['papers that can be written', /supervised analytic/i, (o) => o.saw != null || o.sp != null]];
for (const [what, asks, has] of RELATED) { const l = raws.flatMap((r) => r.asks).filter(([d]) => asks.test(d.replace(/<[^>]+>/g, ' '))); if (l.length >= 12 && l.filter(([, o]) => has(o)).length < l.length * 0.1 && !unsaid.includes(what)) fail('relations', `${l.length} descriptions speak of ${what}, and the site has almost none`); }

// An unusual name ("Staff") is worth a look but must never stop an update. Only when the names of many classes of a term are not those of the catalog, the copy itself is wrong, and not a name.
function checkNames(id, o, raw) {
  for (const n of o.prof) {
    if (/,(?!\s*(Jr|Sr|II|III|IV)\b)|;|&|\//.test(n)) odd(`${id}: unsplit name ${JSON.stringify(n)}`);
    if (/(^|\s)and(\s|$)/.test(n)) odd(`${id}: "and" left in ${JSON.stringify(n)}`);
    if (/^(Jr|Sr|II|III|IV|and)\.?$/i.test(n) || !/\s/.test(n)) odd(`${id}: fragment ${JSON.stringify(n)} from ${JSON.stringify(raw)}`);
  }
  // Every class shows the newest spelling of a person (scripts/names.mjs), so accents, hyphens, apostrophes and middle initials may differ.
  const words = (s) => String(s).toLowerCase().normalize('NFD').replace(/[\p{M}'’‘ʼ`´]/gu, '').split(/[\s,-]+/).filter((w) => w && w !== 'and' && !/^\p{L}\.?$/u.test(w)).join(' ');
  // Degrees and "Staff" are left out on purpose. Nobody may be added, and no other word may be lost.
  const have = words(o.prof.join(' ')).split(' ').filter(Boolean), said = words(raw).split(' ').filter(Boolean), lost = [...said]; for (const w of have) { const i = lost.indexOf(w); if (i < 0) { lost.push('?'); break; } lost.splice(i, 1); }
  if (new Set(words(raw).split(' ')).size === said.length && lost.some((w) => w === '?' || !/^(\(?(staff|faculty|instructors?|professors?|visiting|various|none|unassigned|not|yet|named|assigned|announced|tb[ad]|n\/a|to|be|determined)\)?|(ph|j|m|ll|s|b|d|ed|r|esq|phil|sc|a|n|p|h|w)[a-z.]{0,7})\.?$/i.test(w))) { odd(`${id}: ${JSON.stringify(o.prof)} does not rebuild ${JSON.stringify(raw)}`); wrong.set(o.t, (wrong.get(o.t) ?? 0) + 1); }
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
const pages = new Set(core.profs.map((p) => p.name)); for (const o of core.offerings) for (const n of o.prof) if (!pages.has(n)) fail('profs', `${o.id}: ${n} has no page`);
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

// Enrollment and seat caps are the one thing from behind sign-in that the owner chose to publish. The file may hold nothing else. One that cannot be read shows nobody anything, so it stops nothing.
const enrollment = await json('site/data/enrollment.json').catch((e) => { warns.push(['enrollment', `enrollment.json cannot be read: ${e.message}`]); return null; });
if (enrollment) {
  const bad = (msg) => fail('enrollment', msg), keys = (o) => Object.keys(o ?? {}).join();
  if (keys(enrollment) !== 'v,asOf,terms' || enrollment.v !== 1) bad(`fields are ${keys(enrollment)}, not v, asOf and terms`);
  if (!/^20\d\d-\d\d-\d\d$/.test(enrollment.asOf) || !(Date.parse(enrollment.asOf) <= Date.now())) bad('asOf is not a past day: ' + enrollment.asOf);
  if (Object.prototype.toString.call(enrollment.terms) !== '[object Object]') bad('terms is not a list of terms'); // an empty one is right: the class sizes may be taken down (docs/HANDOVER.md)
  else if (!Object.keys(enrollment.terms).length) warns.push(['enrollment', 'the class sizes are taken down']);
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

// Nothing else from behind Yale sign-in may be published. This looks at the site being published, whatever else lies in the repository (tests/unit/private.test.mjs looks there).
const folder = process.env.OUT_DIR ? resolve(process.env.OUT_DIR) : join(root, 'site/data'), site = existsSync(join(dirname(folder), 'index.html')) ? dirname(folder) : folder;
for (const x of await privateIn(site)) fail('private', x);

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
