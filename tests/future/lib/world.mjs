// A world is a folder with its own catalog (data/) and its own built site (site/), on a day of its own. The real build and the real checks run in it.
import { cpSync, mkdirSync, readFileSync, writeFileSync, existsSync, rmSync, readdirSync } from 'node:fs';
import { execFile } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { gzipSync } from 'node:zlib';
import { join } from 'node:path';
import { tidy, judge, renames, agrees } from '../../../scraper/judge.mjs';
import { diffTerm } from '../../../scripts/diff.mjs';
import { groupId, setAutoAliases, addAlias } from '../../../scripts/titles.mjs';

export const ROOT = fileURLToPath(new URL('../../../', import.meta.url));
const CLOCK = join(ROOT, 'tests/clock.mjs'), LIMITS = JSON.parse(readFileSync(join(ROOT, 'scraper/config.json'), 'utf8')).limits;
const json = (f) => JSON.parse(readFileSync(f, 'utf8')), put = (f, x) => writeFileSync(f, JSON.stringify(x));
/** Runs a script of this repository as on another day: node with the clock of tests/clock.mjs set. -> {code, out} */
export const onDay = (day, file, args = [], env = {}) => new Promise((ok) => execFile(process.execPath, ['--import', CLOCK, join(ROOT, file), ...args], { cwd: ROOT, env: { ...process.env, TEST_DAY: day, BUILD_DAY: day, ...env }, maxBuffer: 1 << 28 }, (e, out, err) => ok({ code: e ? e.code ?? 1 : 0, out: out + err })));

export class World {
  /** An empty catalog, with the calendar, the rules and the earlier seat counts of today. */
  constructor(dir) {
    rmSync(dir, { recursive: true, force: true }); this.dir = dir; this.raw = join(dir, 'data/raw'); this.out = join(dir, 'site/data'); mkdirSync(this.raw, { recursive: true });
    cpSync(join(ROOT, 'site'), join(dir, 'site'), { recursive: true }); for (const f of readdirSync(this.out)) if (/^(core|next|changes|desc-\d+)\.json$/.test(f)) rmSync(join(this.out, f));
    for (const f of ['calendar.json', 'rules.json']) cpSync(join(ROOT, 'data', f), join(dir, 'data', f));
    this.aliases = {}; this.log = []; this.held = {}; this.labels = new Map(); this.last = null; this.save();
  }
  save() { put(join(this.dir, 'data/aliases.json'), this.aliases); put(join(this.dir, 'data/changelog.json'), this.log.slice(-2000)); put(join(this.dir, 'data/yls-log.json'), { entries: [] }); }
  file(t) { return join(this.raw, t + '.json'); }
  stored(t) { return existsSync(this.file(t)) ? json(this.file(t)) : null; }
  get calendar() { return json(join(this.dir, 'data/calendar.json')); }
  set calendar(x) { put(join(this.dir, 'data/calendar.json'), x); }
  get enrollment() { return json(join(this.out, 'enrollment.json')); }
  set enrollment(x) { put(join(this.out, 'enrollment.json'), x); }

  /** One reading of one term, judged by the scraper's own rules as in scraper/scrape.mjs. Without a browser: what the page gives is the job of tests/chaos.
   *  -> {verdict: 'ok' | 'held' | 'refused', why, left: classes that were left out, renamed}. A refused or held reading leaves the stored copy. */
  read(next, at) {
    const t = next.term, prev = this.stored(t), clean = tidy(next.courses, prev, LIMITS); if (clean.bad) return { verdict: 'refused', why: clean.bad, left: [], renamed: [] };
    const left = clean.aside ?? clean.notes.filter((n) => /skipped/.test(n)), v = judge(prev, clean.courses, LIMITS); if (v.verdict === 'refuse') return { verdict: 'refused', why: v.why, left, renamed: [] };
    const ids = clean.courses.map((c) => c.crn), now = Date.parse(at); if (v.verdict === 'hold' && !agrees(this.held[t], ids, now, 60)) { this.held[t] = { at, crns: ids }; return { verdict: 'held', why: v.why, left, renamed: [] }; }
    delete this.held[t]; this.aliases = json(join(this.dir, 'data/aliases.json')); setAutoAliases(this.aliases); const data = { ...next, courses: clean.courses }, listedIn = new Map(), renamed = [];
    for (const f of readdirSync(this.raw)) if (/^\d{6}\.json$/.test(f)) for (const c of json(join(this.raw, f)).courses) { const g = groupId(c.title); listedIn.set(g, (listedIn.get(g) ?? new Set()).add(f.slice(0, 6))); }
    if (prev) for (const [from, to] of renames(prev, data, groupId, (g) => [...(listedIn.get(g) ?? [])].some((x) => x !== t))) { addAlias(this.aliases, from, to); renamed.push([from, to]); }
    setAutoAliases(this.aliases); if (prev || this.labels.size) this.log.push(...diffTerm(prev, data, at).map((e) => ({ ...e, since: at })));
    put(this.file(t), data); this.labels.set(t, next.label); this.save(); return { verdict: 'ok', why: v.why, left, renamed };
  }
  /** Builds the site and runs tests/data-integrity.mjs. -> {ok, problems: [text], next, sizes: {core, next} in KB gzipped, ms} */
  async build(day) {
    const at = day + 'T16:00:00.000Z', from = Date.now(), status = { checkedAt: at, parts: Object.fromEntries(['courses', 'exams', 'log', 'calendar', 'rules'].map((k) => [k, { at }])), terms: [...this.labels].sort().reverse().map(([code, label]) => ({ code, label })) }; put(join(this.raw, '_status.json'), status);
    const env = { RAW_DIR: this.raw, OUT_DIR: this.out }, problems = [], b = await onDay(day, 'scripts/build-data.mjs', [], env); if (b.code) return { ok: false, problems: ['the build stopped: ' + b.out.trim().split('\n').filter((l) => /Error|error/.test(l))[0]], out: b.out };
    for (const l of b.out.split('\n')) if (/^(WARNING|SET ASIDE|NOT KNOWN ANY MORE)|was left out|were not (looked for|compared)|could not be written/.test(l)) problems.push('the build left something out: ' + l);
    const c = await onDay(day, 'tests/data-integrity.mjs', [], env); if (c.code) problems.push('data-integrity: ' + (c.out.split(/^(?=FAIL)/m).slice(1).map((x) => x.replace(/^data integrity:.*/m, '').trim().replace(/\s*\n\s*/g, ' ').slice(0, 400)).join(' // ') || c.out.slice(-400)));
    const gz = (f) => +(gzipSync(readFileSync(join(this.out, f))).length / 1024).toFixed(1), core = json(join(this.out, 'core.json')); this.last = core.next;
    return { ok: !problems.length, problems, next: core.next, posting: core.posting, terms: core.terms.map((t) => t.code), sizes: { core: gz('core.json'), next: gz('next.json') }, notes: (b.out + c.out).split('\n').filter((l) => /^(NOTE|warn)/.test(l)), ms: Date.now() - from };
  }
}
