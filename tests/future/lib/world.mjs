// A world is a folder with its own catalog (data/) and its own built site (site/), on a day of its own. The real build and the real checks run in it.
import { cpSync, mkdirSync, readFileSync, writeFileSync, existsSync, rmSync, readdirSync } from 'node:fs';
import { execFile } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { gzipSync } from 'node:zlib';
import { join } from 'node:path';
import * as J from '../../../scraper/judge.mjs';
import { translate, blank } from '../../../scraper/meaning.mjs';
import * as joins from '../../../scripts/joins.mjs';
import { key } from '../../../scripts/labels.mjs';
import { diffTerm, listed } from '../../../scripts/diff.mjs';
import * as titles from '../../../scripts/titles.mjs';
// takenBack, stillIs and ownId came later than the rest: a tree without them is read by the rules it has
const { tidy, mend, whose, judge, similar, isOver, withPast, renames, takenBack = () => [], ownNumbers = (p, courses) => ({ courses }) } = J, { joinTerms, stillIs = () => true } = joins, { groupId, setAutoAliases, addAlias, ownId } = titles;

export const ROOT = fileURLToPath(new URL('../../../', import.meta.url)), sourceOf = (frozen) => join(ROOT, frozen ? 'tests/fixtures/data' : 'data');
const CLOCK = join(ROOT, 'tests/clock.mjs'), LIMITS = JSON.parse(readFileSync(join(ROOT, 'scraper/config.json'), 'utf8')).limits;
const json = (f) => JSON.parse(readFileSync(f, 'utf8')), put = (f, x) => writeFileSync(f, JSON.stringify(x));
/** Runs a script of this repository as on another day: node with the clock of tests/clock.mjs set. -> {code, out} */
export const onDay = (day, file, args = [], env = {}) => new Promise((ok) => execFile(process.execPath, ['--import', CLOCK, join(ROOT, file), ...args], { cwd: ROOT, env: { ...process.env, TEST_DAY: day, BUILD_DAY: day, ...env }, maxBuffer: 1 << 28 }, (e, out, err) => ok({ code: e ? e.code ?? 1 : 0, out: out + err })));

export class World {
  /** An empty catalog, with the calendar, the rules and the earlier seat counts of today. frozen: those of tests/fixtures, for the unit tests. */
  constructor(dir, frozen = false) {
    rmSync(dir, { recursive: true, force: true }); this.dir = dir; this.raw = join(dir, 'data/raw'); this.out = join(dir, 'site/data'); mkdirSync(this.raw, { recursive: true });
    cpSync(join(ROOT, 'site'), join(dir, 'site'), { recursive: true }); for (const f of readdirSync(this.out)) if (/^(core|next|past|changes|desc-\d+)\.json$/.test(f)) rmSync(join(this.out, f));
    for (const f of ['calendar.json', 'rules.json']) cpSync(join(sourceOf(frozen), f), join(dir, 'data', f)); if (frozen) cpSync(join(ROOT, 'tests/fixtures/enrollment.json'), join(this.out, 'enrollment.json'));
    this.aliases = {}; this.log = []; this.held = {}; this.mem = blank(); this.labels = new Map(); this.last = null; this.save();
  }
  save() { put(join(this.dir, 'data/aliases.json'), this.aliases); put(join(this.dir, 'data/changelog.json'), this.log.slice(-2000)); put(join(this.dir, 'data/yls-log.json'), { entries: [] }); }
  terms() { return readdirSync(this.raw).filter((f) => /^\d{6}\.json$/.test(f)).map((f) => f.slice(0, 6)).sort(); }
  file(t) { return join(this.raw, t + '.json'); }
  stored(t) { return existsSync(this.file(t)) ? json(this.file(t)) : null; }
  get calendar() { return json(join(this.dir, 'data/calendar.json')); }
  set calendar(x) { put(join(this.dir, 'data/calendar.json'), x); }
  get enrollment() { return json(join(this.out, 'enrollment.json')); }
  set enrollment(x) { put(join(this.out, 'enrollment.json'), x); }

  /** One reading of one term, by the scraper's own rules and in the order of scraper/scrape.mjs. Without a browser: what the page gives is the job of tests/chaos.
   *  -> {verdict: 'ok' | 'held' | 'refused', why, days, left: classes that were left out, renamed}. A refused or held reading takes nothing away from the stored copy. */
  read(next, at) {
    const t = next.term, now = Date.parse(at), prev = this.stored(t), over = isOver(t, now), refused = (why) => ({ verdict: 'refused', why, left: [], renamed: [] }), past = new Map(this.terms().map((x) => [x, this.stored(x)]));
    const clean = tidy(structuredClone(next.courses), prev, LIMITS); if (clean.bad) return refused(clean.bad); const others = [...past.values()].filter((o) => o.term !== t), id = whose(prev, clean.courses, LIMITS, { over, others }); if (id?.verdict === 'refuse') return refused(id.why); if (prev && over) clean.courses = ownNumbers(prev, clean.courses).courses;
    const own_ = (d) => d && ({ ...d, courses: d.courses.map((c) => (c.differs?.includes('description') ? { ...c, desc: '' } : c)) }), before = new Map(others.filter((o) => o.term < t).flatMap((o) => o.courses.filter(listed).map((c) => [key(c.title), c]))); translate(clean.courses, prev, {}, this.mem, now, over ? undefined : before);
    const asked = new Set(), mended = mend(clean.courses, prev, LIMITS, (f, ids, days) => { const k = `${t}-${f}`, h = this.held[k]; asked.add(k); if (!h || !similar(h.crns, ids)) this.held[k] = { at, crns: ids }; return now - Date.parse(this.held[k].at) >= days * 864e5; }); for (const k in this.held) if (k.startsWith(t + '-') && !asked.has(k)) delete this.held[k]; // as the scraper does: what stays for some days is believed
    const v = id ?? judge(prev, mended.courses, LIMITS, { over, others }), left = [...clean.notes, ...mended.notes].filter((n) => /skipped/.test(n)).concat(mended.issues.filter((i) => i.field === 'class').map((i) => i.text)); if (v.verdict === 'refuse') return refused(v.why);
    let { courses } = mended, held = false; const ids = courses.filter(listed).map((c) => c.crn), h = this.held[t], same = h && similar(h.crns, ids);
    if (v.verdict === 'hold' && !(same && now - Date.parse(h.at) >= v.days * 864e5)) { if (!same) this.held[t] = { at, crns: ids }; held = true; if (!prev || !v.part) return { verdict: 'held', why: v.why, days: v.days, left, renamed: [] }; courses = withPast(prev, courses); } else delete this.held[t];
    if (prev && over) courses = withPast(prev, courses);
    this.aliases = json(join(this.dir, 'data/aliases.json')); setAutoAliases(this.aliases); const data = { ...next, courses }, all = [...past.set(t, data).values()], renamed = [];
    if (prev) { const inUse = (g) => others.some((f) => f.courses.some((c) => listed(c) && groupId(c.title, `${f.term}-${c.crn}`, c.instructors) === g)), back = takenBack(prev, data, this.aliases, ownId, inUse);
      for (const [from, to] of renames(own_(prev), own_(data), groupId, inUse, (g, c) => stillIs(all.map(own_), t, g, c, listed))) if (!back.some(([a, b]) => a === to && b === from)) { addAlias(this.aliases, from, to); renamed.push([from, to]); } }
    setAutoAliases(this.aliases); renamed.push(...joinTerms(all.map(own_), this.aliases, listed).joined);
    setAutoAliases(this.aliases); if (prev || this.labels.size) this.log.push(...diffTerm(prev, data, at).map((e) => ({ ...e, since: at })));
    put(this.file(t), data); this.labels.set(t, next.label); this.save(); return { verdict: held ? 'held' : 'ok', why: v.why, days: v.days, left, renamed };
  }
  /** Builds the site and runs tests/data-integrity.mjs. -> {ok, problems: [text], next, sizes: {core, next} in KB gzipped, ms} */
  async build(day, also = () => null) { // also: what else to ask of the built site, while it is checked
    const at = day + 'T16:00:00.000Z', from = Date.now(), status = { checkedAt: at, parts: Object.fromEntries(['courses', 'exams', 'log', 'calendar', 'rules'].map((k) => [k, { at }])), terms: [...this.labels].sort().reverse().map(([code, label]) => ({ code, label })) }; put(join(this.raw, '_status.json'), status);
    const env = { RAW_DIR: this.raw, OUT_DIR: this.out }, problems = [], b = await onDay(day, 'scripts/build-data.mjs', [], env); if (b.code) return { ok: false, problems: ['the build stopped: ' + b.out.trim().split('\n').filter((l) => /Error|error/.test(l))[0]], out: b.out };
    for (const l of b.out.split('\n')) if (/^(WARNING|SET ASIDE|NOT KNOWN ANY MORE)|was left out|were not (looked for|compared)|could not be written/.test(l)) problems.push('the build left something out: ' + l);
    const [c, more] = await Promise.all([onDay(day, 'tests/data-integrity.mjs', [], env), also()]); if (c.code) problems.push('data-integrity: ' + (c.out.split(/^(?=FAIL)/m).slice(1).map((x) => x.replace(/^data integrity:.*/m, '').trim().replace(/\s*\n\s*/g, ' ').slice(0, 400)).join(' // ') || c.out.slice(-400)));
    const gz = (f) => +(gzipSync(readFileSync(join(this.out, f))).length / 1024).toFixed(1), core = json(join(this.out, 'core.json')); this.last = core.next;
    return { ok: !problems.length, problems, more, next: core.next, posting: core.posting, terms: core.terms.map((t) => t.code), sizes: { core: gz('core.json'), next: gz('next.json') }, notes: (b.out + c.out).split('\n').filter((l) => /^(NOTE|warn)/.test(l)), ms: Date.now() - from };
  }
}
