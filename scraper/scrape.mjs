// Reads the PUBLIC YLS course catalog (no sign-in) and updates data/. See docs/RESILIENCE.md.
// Usage: node scraper/scrape.mjs [--all] [--accept]
//   default: the newest terms, plus any not stored yet. --all: every term. --accept: believe a read that looks wrong (a person checked it).
// Env: DATA_DIR (default data/), CATALOG_CONFIG (default scraper/config.json), OUTCOME_FILE (writes {ok, cause, title, detail, todo, notes}).
// Exit codes: 0 = data is current, 1 = the catalog could not be read, 2 = what was read looks wrong.
// Each term is judged on its own. A term that fails keeps its last good copy.
import { writeFile, readFile, mkdir, rename } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { launch } from './browser.mjs';
import { openCatalog, pool } from './page.mjs';
import { tidy, judge, agrees, renames, judgeLog, mergeLog } from './judge.mjs';
import { ReadError, say } from './causes.mjs';
import { collapsed, diffTerm } from '../scripts/diff.mjs';
import { groupId, setAutoAliases, addAlias } from '../scripts/titles.mjs';

const ALL = process.argv.includes('--all'), ACCEPT = process.argv.includes('--accept');
const cfg = JSON.parse(await readFile(process.env.CATALOG_CONFIG ? resolve(process.env.CATALOG_CONFIG) : new URL('config.json', import.meta.url), 'utf8')), L = cfg.limits;
const DATA = process.env.DATA_DIR ? pathToFileURL(resolve(process.env.DATA_DIR) + '/') : new URL('../data/', import.meta.url);
const OUT = new URL('raw/', DATA), LOG = new URL('changelog.json', DATA), YLSLOG = new URL('yls-log.json', DATA), HELD = new URL('pending.json', DATA), ALIAS = new URL('aliases.json', DATA), STATUS = new URL('_status.json', OUT);
const log = (...a) => console.log('[scrape]', ...a);
const readJSON = async (f, fallback = null) => (existsSync(f) ? JSON.parse(await readFile(f, 'utf8')) : fallback);
const writeJSON = async (f, text) => { const tmp = new URL(f.href + '.tmp'); await writeFile(tmp, text + '\n'); await rename(tmp, f); };
const stored = (code) => readJSON(new URL(code + '.json', OUT));
const LABEL = (c) => ({ '01': 'Spring', '02': 'Summer', '03': 'Fall' }[c.slice(4)] + ' ' + c.slice(0, 4));

async function main(browser) {
  const now = Date.now(), at = new Date(now).toISOString(), notes = [], problems = [];
  const status = (await readJSON(STATUS)) ?? {}, held = await readJSON(HELD, {}), aliases = await readJSON(ALIAS, {});
  setAutoAliases(aliases);
  const site = await openCatalog(browser, cfg, log);
  if (site.movedTo) notes.push(`The catalog address now leads to ${site.movedTo}. Reading still works. Put the new address in scraper/config.json.`);
  let terms = site.terms.map((t) => ({ ...t, label: t.label ?? LABEL(t.code) })).sort((a, b) => b.code.localeCompare(a.code));
  let onScreen = null; // the page itself, read at most once
  const fromPage = () => (onScreen ??= site.viaPage(stored));
  if (!terms.length || !site.hasApi) {
    // Only the page can be read: it shows one term.
    const p = await fromPage();
    if (!terms.length) terms = [{ id: null, code: p.term, label: LABEL(p.term) }];
  }
  log('terms:', terms.map((t) => t.label).join(', '));
  const wanted = terms.filter((t, i) => ALL || i < cfg.refreshTerms || !existsSync(new URL(t.code + '.json', OUT)));

  /** A read that is believable only twice: true if an earlier read said the same. */
  const second = (key, ids, why) => {
    if (ACCEPT) return true;
    if (agrees(held[key], ids, now, cfg.holdMinutes)) { delete held[key]; return true; }
    const h = held[key], same = agrees(h, ids, now, 0); // the same answer, too soon to count as a second read
    held[key] = same ? h : { at, crns: ids, why, tries: (h?.tries ?? 0) + 1 };
    return false;
  };

  const readTerm = async (t) => {
    const prev = await stored(t.code), fail = (cause, detail) => { problems.push(say(cause, `${t.label}: ${detail}`)); log('KEEPING the stored', t.label, '-', cause, detail); return null; };
    // Try each way of reading until one gives a list that holds up.
    let got = null, first = null;
    const ways = site.hasApi ? [() => site.viaApi(t), fromPage] : [fromPage];
    for (const way of ways) {
      let r;
      try { r = await way(); } catch (e) { first ??= [e instanceof ReadError ? e.cause : 'unknown', e.message]; continue; }
      if (r.term && r.term !== t.code) { if (!site.hasApi) return null; continue; } // the page shows another term
      // A term can be in the menu before any course is posted. It is picked up once it has courses.
      if (!r.courses.length) { if (!prev) { log(t.label, 'has no courses yet, skipping'); return null; } first ??= ['empty', 'the list is empty']; continue; }
      const clean = tidy(r.courses, prev, L);
      if (clean.bad) { first ??= ['changed', clean.bad]; continue; }
      const v = judge(prev, clean.courses, L);
      if (v.verdict === 'refuse' && !ACCEPT) { first ??= ['suspicious', v.why]; continue; }
      got = { ...clean, how: r.how, verdict: v };
      break;
    }
    if (!got) return fail(...(first ?? ['changed', 'this term could not be read']));
    const { courses, how } = got;
    if (got.verdict.verdict === 'hold') {
      if (!second(t.code, courses.map((c) => c.crn), got.verdict.why)) {
        const tries = held[t.code].tries, detail = `${got.verdict.why}. It will be accepted if the next check reads the same.`;
        notes.push(`${t.label}: ${detail}`); log('HOLDING', t.label, detail);
        if (tries >= L.heldReadsBeforeAlert) return fail('suspicious', `${got.verdict.why}, and ${tries} checks in a row disagreed`);
        return { held: true, term: t.code };
      }
      notes.push(`${t.label}: accepted after a second matching read (${got.verdict.why}).`);
    }
    delete held[t.code];
    notes.push(...got.notes.map((n) => `${t.label}: ${n}`));
    if (how !== 'api') notes.push(`${t.label}: read with the backup method "${how}".`);

    let exams = null;
    if (site.hasApi) try {
      const read = await site.exams(t), listed = new Set(read.map((e) => e.crn));
      // One page at a time, and only for the few courses that must have an exam but are not in the list.
      for (const c of courses.filter((c) => /exam/i.test(c.evalType) && !listed.has(c.crn)).slice(0, 10)) {
        const e = await site.examOf(t, c.crn).catch((x) => { log('WARNING: exam of', t.label, c.crn, '-', x.message.split('\n')[0]); return prev?.exams.find((y) => y.crn === c.crn); });
        if (e) read.push(e);
      }
      const list = read.sort((a, b) => a.crn.localeCompare(b.crn) || a.start.localeCompare(b.start)), key = t.code + '-exams', ids = list.map((e) => e.crn);
      if (list.some((e) => !/^\d{4}-\d\d-\d\d$/.test(e.start) || !/^\d\d:\d\d/.test(e.time))) throw new Error('exam rows changed shape');
      const here = new Set(courses.map((c) => c.crn)), before = prev?.exams.filter((e) => here.has(e.crn)).length ?? 0; // exams of removed courses are not missing
      if (before >= 10 && collapsed(before, list.length, L.drop) && !second(key, ids, 'fewer exams')) throw new Error(`${list.length} exams, against ${before} before`);
      delete held[key]; exams = list;
    } catch (e) { log('WARNING: keeping stored exams for', t.label, '-', e.message.split('\n')[0]); }
    log(t.label, courses.length, 'courses,', exams ? exams.length + ' exams' : 'exams not read', `(${how})`);
    return { prev, exams: !!exams, how, data: { term: t.code, label: t.label, courses, exams: exams ?? prev?.exams ?? [] } };
  };
  const all = (await pool(wanted, 3, readTerm)).filter(Boolean), results = all.filter((r) => !r.held);

  // Renames: the same CRN in the same term with a new title.
  const others = new Map(); // course id -> terms that list it
  for (const t of [...terms, ...(status.terms ?? [])]) { const f = await stored(t.code); for (const c of f?.courses ?? []) { const g = groupId(c.title); if (!others.has(g)) others.set(g, new Set()); others.get(g).add(t.code); } }
  let renamed = 0;
  for (const r of results) if (r.prev) for (const [from, to] of renames(r.prev, r.data, groupId, (g) => [...(others.get(g) ?? [])].some((c) => c !== r.data.term))) { addAlias(aliases, from, to); renamed++; notes.push(`Renamed: ${from} is now ${to}.`); }
  setAutoAliases(aliases);

  const history = await readJSON(LOG, []);
  // Older terms read for the first time (a fresh clone) are not news; a newer term is.
  const newestStored = status.terms?.[0]?.code;
  const found = results.filter((r) => r.prev || (newestStored && r.data.term > newestStored)).flatMap((r) => diffTerm(r.prev, r.data, at)).map((e) => ({ ...e, since: status.parts?.courses.at ?? status.checkedAt })); // it changed after `since` and before `at`

  await mkdir(OUT, { recursive: true });
  // The change log goes first: if a later write fails, the next run records the change again rather than losing it.
  if (found.length || !existsSync(LOG)) await writeJSON(LOG, '[\n' + [...history, ...found].slice(-2000).map((e) => JSON.stringify(e)).join(',\n') + '\n]');
  if (renamed || !existsSync(ALIAS)) await writeJSON(ALIAS, JSON.stringify(aliases, null, 1));
  if (Object.keys(held).length || existsSync(HELD)) await writeJSON(HELD, JSON.stringify(held));
  for (const { data } of results) await writeJSON(new URL(data.term + '.json', OUT), JSON.stringify(data, null, 1));

  // The catalog's own change log. An extra: the course files above are already saved, and a failure here is only reported.
  let logAt = status.parts?.log?.at ?? null, logBad = null;
  const readLog = async () => {
    const newest = terms.filter((t) => t.id && !t.code.endsWith('02'))[1]?.code ?? '', before = (await readJSON(YLSLOG).catch(() => null))?.entries ?? [], fresh = [];
    for (const r of await site.changeLog(terms.filter((t) => t.id && t.code >= newest))) {
      const crns = new Set((await stored(r.term.code))?.courses.map((c) => c.crn)); if (!crns.size && r.rows.length) continue; // that term is not on the site yet
      const j = judgeLog(r, r.term.code, crns, now, L); if (j.bad) throw new ReadError('log', `${r.term.label}: ${j.bad}`);
      fresh.push(...j.entries); notes.push(...j.notes);
    }
    return { before, all: mergeLog(before, fresh, at), n: fresh.length };
  };
  let timer; const late = new Promise((_, no) => { timer = setTimeout(no, cfg.logMs, new ReadError('log', 'reading the change log took too long')); });
  try {
    const { before, all, n } = await Promise.race([readLog(), late]);
    if (JSON.stringify(all) !== JSON.stringify(before) || !existsSync(YLSLOG)) await writeJSON(YLSLOG, '{"entries":[\n' + all.map((e) => JSON.stringify(e)).join(',\n') + '\n]}');
    logAt = at; log('change log:', n, 'entries,', all.length, 'kept');
  } catch (e) { logBad = e.message.split('\n')[0]; notes.push(`Change log not read: ${logBad}.`); log('WARNING: keeping the stored change log -', logBad); } finally { clearTimeout(timer); }

  // "Checked" moves only when the newest fall or spring term was really read. Held or refused reads do not count.
  const main = [...new Set([...terms, ...(status.terms ?? [])].map((t) => t.code))].sort().filter((c) => !c.endsWith('02') && existsSync(new URL(c + '.json', OUT))).at(-1);
  const top = results.find((r) => r.data.term === main), prevParts = status.parts ?? { courses: { at: status.checkedAt }, exams: { at: status.checkedAt } };
  const parts = { ...prevParts, courses: top ? { at, how: top.how } : prevParts.courses, exams: top?.exams ? { at } : prevParts.exams, ...(logAt ? { log: { at: logAt } } : {}) };
  const known = new Map([...(status.terms ?? []), ...terms].map((t) => [t.code, t.label]));
  const list = [...known].sort((a, b) => b[0].localeCompare(a[0])).filter(([c]) => existsSync(new URL(c + '.json', OUT))).map(([code, label]) => ({ code, label }));
  const n = site.notice(), notice = n === undefined ? status.notice : n;
  await writeJSON(STATUS, JSON.stringify({ checkedAt: parts.courses.at, parts, terms: list, ...(notice ? { notice } : {}) }, null, 1));
  log('done:', found.length, 'changes recorded');

  const newest = problems.sort((a, b) => b.detail.localeCompare(a.detail))[0];
  if (newest) return { ok: false, ...newest, notes };
  if (top && !top.exams) return { ok: true, ...say('exams', `Exam dates were last read ${parts.exams.at ?? 'never'}.`), notes };
  const isHeld = all.some((r) => r.held);
  if (logBad && !isHeld) return { ok: true, ...say('log', `${logBad}. It was last read ${logAt ?? 'never'}.`), notes };
  return { ok: true, cause: null, held: isHeld, notes };
}

let browser, outcome;
const started = Date.now();
try {
  browser = await launch(process.env.CATALOG_LOCAL ? { local: true } : {});
  outcome = await main(browser);
} catch (e) {
  if (!(e instanceof ReadError)) console.error(e);
  outcome = { ok: false, ...say(e instanceof ReadError ? e.cause : 'unknown', e.message.split('\n')[0]), notes: [] };
} finally { await browser?.close(); }
for (const n of outcome.notes) log('note:', n);
if (!outcome.ok) { console.error(`[scrape] FAILED (${outcome.cause}): ${outcome.title}. ${outcome.detail}`); process.exitCode = ['changed', 'suspicious', 'partial', 'empty'].includes(outcome.cause) ? 2 : 1; }
if (process.env.OUTCOME_FILE) await writeFile(process.env.OUTCOME_FILE, JSON.stringify(outcome, null, 1));
log(`took ${((Date.now() - started) / 1000).toFixed(1)}s`);
