// Reads the PUBLIC YLS course catalog (no sign-in) and updates data/. See docs/RESILIENCE.md.
// Usage: node scraper/scrape.mjs [--all] [--accept]
//   default: the newest terms, plus any not stored yet. --all: every term. --accept: believe a read that looks wrong (a person checked it).
// Env: DATA_DIR (default data/), LIVE_STATUS (raw/_status.json of the live site: exams it read within 20 hours are read again only for a term whose classes changed), CATALOG_CONFIG (default scraper/config.json), OUTCOME_FILE (writes {ok, cause, title, detail, todo, notes}).
// Exit codes: 0 = data is current, 1 = the catalog could not be read, 2 = what was read looks wrong.
// Each term is judged on its own, and in it each field and each class. What fails keeps its last good copy; the rest is updated.
import { writeFile, readFile, mkdir, rename, readdir } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { launch } from './browser.mjs';
import { openSite, pool } from './page.mjs';
import { healed } from './direct.mjs';
import { FIELDS, tidy, mend, mendExams, examsIn, whose, judge, similar, goesOn, hasBegun, isOver, examsLate, absentTerm, newNumbers, ownNumbers, withPast, slipped, renames, takenBack, judgeLog, mergeLog } from './judge.mjs';
import { oddExams, translate, sound } from './meaning.mjs';
import { firstTerms } from '../scripts/firstterm.mjs'; import { parseDegree, readDegree } from '../scripts/degree.mjs'; import { tagOf } from '../scripts/labels.mjs';
import { ReadError, say } from './causes.mjs';
import { key } from '../scripts/labels.mjs';
import { inRecord, goodLink, labelOf } from './terms.mjs';
import { collapsed, diffTerm, heldSince, listed, people } from '../scripts/diff.mjs';
import { nameKey } from '../scripts/names.mjs';
import { groupId, setAutoAliases, addAlias, ownId } from '../scripts/titles.mjs';
import { joinTerms, stillIs } from '../scripts/joins.mjs';
import { keepWindows } from './calendar.mjs';

const ALL = process.argv.includes('--all'), ACCEPT = process.argv.includes('--accept');
const cfg = JSON.parse(await readFile(process.env.CATALOG_CONFIG ? resolve(process.env.CATALOG_CONFIG) : new URL('config.json', import.meta.url), 'utf8')), L = cfg.limits;
const DATA = process.env.DATA_DIR ? pathToFileURL(resolve(process.env.DATA_DIR) + '/') : new URL('../data/', import.meta.url);
const OUT = new URL('raw/', DATA), LOG = new URL('changelog.json', DATA), YLSLOG = new URL('yls-log.json', DATA), HELD = new URL('pending.json', DATA), ALIAS = new URL('aliases.json', DATA), RECIPES = new URL('requests.json', DATA), MEANS = new URL('meanings.json', DATA), CAL = new URL('calendar.json', DATA), STATUS = new URL('_status.json', OUT);
const log = (...a) => console.log('[scrape]', ...a);
const isMap = (x) => !!x && typeof x === 'object' && !Array.isArray(x), damaged = [];
/** A stored file. One that is missing, half written or of another kind counts as absent, so that it can never stop the updates. */
const readJSON = async (f, fallback = null, ok = isMap) => {
  if (!existsSync(f)) return fallback;
  try { const x = JSON.parse(await readFile(f, 'utf8')); if (ok(x)) return x; } catch {}
  const name = f.href.split('/').at(-1); if (!damaged.includes(name)) { damaged.push(name); log('WARNING:', name, 'is damaged and was set aside'); } return fallback;
};
const writeJSON = async (f, text) => { const tmp = new URL(f.href + '.tmp'); await writeFile(tmp, text + '\n'); await rename(tmp, f); };
const lacks = (f) => !existsSync(f) || damaged.includes(f.href.split('/').at(-1)); // a file to write anew
const stored = (code) => readJSON(new URL(code + '.json', OUT), null, (x) => isMap(x) && Array.isArray(x.courses) && Array.isArray(x.exams) && x.courses.every((c) => isMap(c) && typeof c.crn === 'string' && typeof c.title === 'string') && x.exams.every((e) => isMap(e) && typeof e.crn === 'string'));

/** Since when the live site has exam dates that need no second reading today, or null. */
const live = await readFile(process.env.LIVE_STATUS ?? '', 'utf8').then(JSON.parse).catch(() => null), hoursOld = (Date.now() - Date.parse(live?.parts?.exams?.at)) / 36e5, examsAt = hoursOld >= 0 && hoursOld < 20 && !live.parts.exams.odd && !ALL && !ACCEPT ? live.parts.exams.at : null;
const facts = (l) => JSON.stringify(l.map((c) => [c.crn, c.title, c.status, c.evalType, c.meets]).sort((a, b) => a[0].localeCompare(b[0])));
let site, examsOdd = 0, examsKept = 0; // site: closed at the end, whatever happens
let undated = '', absent = ''; // exam dates, and a semester, that should be there by now: said beside whatever else is wrong
async function main() {
  const now = Date.now(), at = new Date(now).toISOString(), notes = [], problems = [], issues = { meaning: [], field: [] }, about = new Set(); // what the issues are about, so that a new one is noticed beside an old one
  const files = (await readdir(OUT).catch(() => [])).filter((f) => /^\d{6}\.json$/.test(f)).map((f) => f.slice(0, 6)).sort().reverse();
  const status = await readJSON(STATUS, {}), held = await readJSON(HELD, {}), mem = sound(await readJSON(MEANS, {})), memWas = JSON.stringify(mem);
  // Terms we have files for are known even if the status file is gone.
  status.terms = [...(Array.isArray(status.terms) ? status.terms : []), ...files.filter((c) => !status.terms?.some?.((t) => t.code === c)).map((code) => ({ code, label: labelOf(code) }))].sort((a, b) => b.code.localeCompare(a.code));
  const history = await readJSON(LOG, [], Array.isArray);
  const aliases = await readJSON(ALIAS, null) ?? {};
  // A lost list of renames is rebuilt from the changes we recorded: saved plans refer to the old names.
  if (damaged.includes('aliases.json')) for (const e of history) if (e.field === 'title' && e.was && e.now) { const [a, b] = [e.was, e.now].map(ownId); if (a !== b) addAlias(aliases, a, b); }
  setAutoAliases(aliases);
  const past = new Map((await Promise.all(files.map(stored))).filter(Boolean).map((r) => [r.term, r]));
  cfg.known = new Map([...past.values()].flatMap((r) => r.courses.flatMap((c) => people(c.instructors))).map((n) => [nameKey(n), n])); // names as we know them
  const spare = await readFile(new URL('requests.seed.json', import.meta.url), 'utf8').then(JSON.parse).catch(() => null);
  cfg.recipes = healed(await readJSON(RECIPES), process.env.CATALOG_NO_SEED ? null : spare);
  site = await openSite({ cfg, log, recipes: cfg.recipes, launch: () => launch(process.env.CATALOG_LOCAL ? { local: true } : {}), now });
  if (site.movedTo) notes.push(`The catalog address now leads to ${site.movedTo}. Reading still works. Put the new address in scraper/config.json.`);
  const since = files.at(-1), link = (await site.link?.().catch(() => null)) ?? status.link;
  const strange = (site.terms.unknown ?? []).filter((u) => !(+u.match(/20\d\d/)?.[0] < +since?.slice(0, 4))); // nobody plans on a session from before our record
  notes.push(...(site.terms.notes ?? [])); for (const u of strange) notes.push(`The term menu lists "${u}", which is not a semester this site knows. It was left out.`);
  let terms = inRecord(site.terms, files).map((t) => ({ ...t, label: t.label ?? labelOf(t.code) })).sort((a, b) => b.code.localeCompare(a.code));
  // Code and label disagree, and the label names the semester that is due: after a week of the same it is believed.
  const due = (() => { const c = files.filter((x) => !x.endsWith('02'))[0]; return c ? (c.endsWith('01') ? c.slice(0, 4) + '03' : +c.slice(0, 4) + 1 + '01') : null; })();
  const disputed = (site.terms.disputed ?? []).filter((t) => (t.code === due || files.includes(t.code)) && !terms.some((x) => x.code === t.code));
  for (const k of Object.keys(held)) if (k.startsWith('code-') && !disputed.some((t) => k === `code-${t.yale}-${t.code}`)) delete held[k];
  for (const t of disputed) { const k = `code-${t.yale}-${t.code}`; held[k] ??= { at, first: at, crns: [] }; if (now - Date.parse(held[k].first) < 7 * 864e5) continue; terms.push(t); const i = strange.findIndex((u) => u.includes(t.yale)); if (i >= 0) strange.splice(i, 1); notes.push(`The term menu has called code ${t.yale} "${t.label}" for a week, so it is read as that.`); }
  terms.sort((a, b) => b.code.localeCompare(a.code));
  let onScreen = null; // the page itself, read at most once
  const fromPage = () => (onScreen ??= site.viaPage(stored));
  if (!terms.length || !site.hasApi) {
    // Only the page can be read: it shows one term.
    const p = await fromPage();
    if (!terms.length) terms = [{ id: null, code: p.term, label: labelOf(p.term) }];
  }
  log('terms:', terms.map((t) => t.label).join(', '));
  const lists = site.lists?.() ?? {}, current = terms.filter((t) => past.has(t.code)).filter((t, i) => i < cfg.refreshTerms || !isOver(t.code, now)), wanted = terms.filter((t) => ALL || current.includes(t) || !past.has(t.code)); // empty terms far ahead do not count

  /** A read that is believable only if reads over `days` days say the same. True once they have. */
  const second = (key, ids, why, days, same = similar) => {
    if (ACCEPT) { delete held[key]; return true; }
    const h = isMap(held[key]) && Array.isArray(held[key].crns) && Date.parse(held[key].at) <= now + 36e5 ? held[key] : null;
    if (!h || !same(h.crns, ids)) { held[key] = { at, first: h?.first ?? at, crns: ids, why, tries: 1 }; return false; }
    Object.assign(h, { crns: same === goesOn ? h.crns : ids, why, tries: (h.tries ?? 1) + 1 });
    if (now - Date.parse(h.at) < days * 864e5) return false;
    delete held[key]; return true;
  };
  const steady = (key, ids, days) => { const h = held[key]; return ACCEPT || (isMap(h) && goesOn(h.crns ?? [], ids) && now - Date.parse(h.at) >= days * 864e5); }; // without noting anything down
  const daysHeld = (key) => (now - Date.parse(held[key]?.first ?? at)) / 864e5;

  /** title -> the same course in the newest term before this one that had it. */
  const sameBefore = (code) => new Map([...past.values()].filter((o) => o.term < code).sort((a, b) => a.term.localeCompare(b.term)).flatMap((o) => o.courses.filter(listed).map((c) => [key(c.title), c])));
  /** A coming term that the catalog has taken down again. Believed after four weeks, and never once it has begun. */
  const mentioned = (code) => (site.terms.unknown ?? []).some((u) => u.includes(code) || u.includes(labelOf(code))); // in the menu, under a name that was not understood
  const withdrawn = (code) => !mentioned(code) && past.get(code)?.courses.some(listed) && !hasBegun(code, now) && second(`${code}-gone`, ['gone'], 'taken down', L.holdLong * 4);
  const gone = ({ code, label }) => { const prev = past.get(code); notes.push(`${label}: the catalog has not listed any course of it for four weeks, so it was taken down here as well.`); return { prev, held: false, kept: {}, exams: true, how: 'api', data: { term: code, label, courses: [], exams: [] } }; };
  /** Does the catalog's own log name an exam that changed after the last reading? Then they are read again at once, so that the news has the new date. */
  const examNews = async (t) => { try { return (await site.changeLog([t])).some((r) => r.rows.some((e) => /exam/i.test(e.what) && Date.parse(e.at) > Date.parse(examsAt) - 36e5)); } catch { return false; } };
  const windows = new Map(); // the bidding and add/drop days that came with the lists
  const units_ = await readFile(new URL('../data/degree-rules.json', import.meta.url), 'utf8').then((x) => { const n = readDegree(parseDegree(x)).numbers.first; return (term) => n.filter(([from]) => from <= term).at(-1)[1]; }).catch(() => null); // of a first term, for the students who began that fall
  const readTerm = async (t) => {
    let prev = past.get(t.code) ?? null; const over = isOver(t.code, now), fail = (cause, detail) => { problems.push(say(cause, `${t.label}: ${detail}`)); log('KEEPING the stored', t.label, '-', cause, detail); return null; };
    // Try each way of reading until one gives a list that holds up. A doubtful one is used only if no other way does better.
    let got = null, first = null, seen_ = null;
    for (const way of site.ways(t, stored, fromPage)) {
      let r;
      try { r = await way(); } catch (e) { first ??= [e instanceof ReadError ? e.cause : 'unknown', e.message]; continue; }
      for (const w of r.windows ?? []) windows.set(JSON.stringify(w), w);
      if (r.term && r.term !== t.code) { if (!site.hasApi) return null; continue; } // the page shows another term
      // A term can be in the menu before any course is posted. It is picked up once it has courses.
      if (!r.courses.length) { if (!prev?.courses.some(listed)) { log(t.label, 'has no courses yet, skipping'); return null; } first ??= ['empty', 'the list is empty']; continue; }
      const clean = tidy(r.courses, prev, L, [...past.values()].flatMap((o) => o.courses));
      if (clean.bad) { first ??= ['changed', clean.bad]; continue; }
      const slip = !over && prev ? slipped(prev, clean.courses, L) : null, slipKey = `${t.code}-slip`; if (!slip) delete held[slipKey];
      else if (steady(slipKey, ['numbers'], L.holdLong)) { prev = slip.prev; clean.notes.push(`${slip.n} classes have the numbers that the catalog has given them for a week.`); }
      else { second(slipKey, ['numbers'], 'numbers slipped', Infinity); clean.courses = slip.courses; clean.left += slip.left; clean.issues.push({ field: 'crn', text: `${slip.n} classes stand under the numbers of other classes, for example under CRN ${slip.example}. The website keeps the numbers it had for a week` }); }
      const others = [...past.values()].filter((o) => o.term !== t.code), id = whose(prev, clean.courses, L, { over, others });
      if (id?.verdict === 'refuse' && (!ACCEPT || over)) { first ??= ['suspicious', id.why]; continue; } // nobody can accept other classes for a finished term
      const known = over && prev ? ownNumbers(prev, clean.courses) : { other: new Map() }; if (known.other.size) { clean.courses = known.courses; clean.notes.push(`${known.other.size} classes of this finished term have new numbers in the catalog; the record keeps the ones we know`); }
      const before = over ? undefined : sameBefore(t.code), means = translate(clean.courses, prev, lists, mem, now, before), marks = {}, unseen = new Set(), blind = (crn, w) => { const k = `${t.code}-blind-${crn}-${w}`; unseen.add(k); return now - Date.parse(held[k]?.at ?? at) >= L.holdShort * 864e5; }, mended = mend(clean.courses, prev, L, (f, ids, days) => { marks[f] = ids; return steady(`${t.code}-${f}`, ids, days); }, cfg.known, { past: before, told: means.told, ...(over ? {} : { blind }) });
      seen_ ??= marks;
      const fits = judge(prev, mended.courses, L, { over, others, short: r.short, uncounted: r.uncounted, begun: hasBegun(t.code, now) }); if (fits.doubt) clean.issues.push({ field: 'class', text: fits.doubt });
      if (!prev && mended.courses.length && !mended.courses.some(listed) && mended.courses.every((c) => [1, 3, 4].includes(c.status))) { // put in, and not yet published
        if (!hasBegun(t.code, now)) { log(t.label, 'is not published yet, skipping'); return null; }
      }
      const v = !id || id.verdict === 'refuse' ? id ?? fits : fits.verdict === 'refuse' ? fits : { ...id, days: Math.max(id.days, fits.days ?? 0), why: fits.why ? `${id.why}, and ${fits.why}` : id.why }; // new CRNs for a part of the list: the longer wait counts
      if (v.verdict === 'refuse' && !ACCEPT) { first ??= ['suspicious', mended.courses.length ? v.why : mended.issues[0]?.text ?? v.why]; continue; }
      const now_ = { courses: mended.courses, left: clean.left, issues: clean.issues, notes: [...clean.notes, ...means.notes, ...mended.notes], means, mended, marks, unseen, other: known.other, how: r.how, verdict: ACCEPT ? { verdict: 'ok' } : v, short: r.short };
      if (now_.verdict.verdict === 'hold') { got ??= now_; continue; }
      got = now_; break;
    }
    // Since when each doubtful change has been there. Its clock also runs while the term as a whole cannot be used, or that would never end. One that went
    // away counts from the start when it returns.
    const marks_ = got?.marks ?? seen_;
    if (marks_) { for (const f of Object.keys(FIELDS)) for (const m of ['', '!', '=', '~', '<', '<new', '<mix', '<fill', '<past']) if (!(f + m in marks_)) delete held[`${t.code}-${f}${m}`]; for (const [f, ids] of Object.entries(marks_)) second(`${t.code}-${f}`, ids, 'changed everywhere', Infinity, goesOn); }
    if (!got && over && prev && !ACCEPT && ['empty', 'suspicious'].includes(first?.[0])) { notes.push(`${t.label} is over, and the catalog no longer shows it as it was (${first[1]}). Its record stays.`); return null; }
    if (!got && first?.[0] === 'empty' && withdrawn(t.code)) return gone(t);
    if (!got) return fail(...(first ?? ['changed', 'this term could not be read']));
    delete held[`${t.code}-gone`];
    const { how, verdict: v } = got; let { courses } = got, isHeld = false, moved_ = 0;
    for (const k of Object.keys(held)) if (k.startsWith(`${t.code}-blind-`) && !got.unseen.has(k)) delete held[k];
    for (const k of got.unseen) held[k] ??= { at, crns: [] }; // since when one fact of one class cannot be read
    if (v.verdict === 'hold' && !second(t.code, courses.filter(listed).map((c) => c.crn), v.why, v.days)) {
      const detail = `${v.why}. ${v.days === Infinity ? 'The catalog itself says that there are more, so the stored classes stay' : `It will be accepted once the catalog has said the same for ${v.days === 1 ? 'a day' : `${v.days} days`}`}.`; isHeld = true;
      notes.push(`${t.label}: ${detail}`); log('HOLDING', t.label, detail);
      if (got.short || v.days > L.holdShort || daysHeld(t.code) > L.holdShort + 0.2) problems.push(say(got.short ? 'partial' : 'suspicious', `${t.label}: ${detail}`));
      if (!prev || !v.part) return { held: true, term: t.code };
      // What was read is used, and nothing is taken away yet, except for the old number of a class that is there under a new one.
      if (!over) moved_ = newNumbers(prev, courses); if (moved_ >= L.fewest) { const had = new Map(prev.courses.map((c) => [c.crn, c])); courses = courses.map((c) => (had.has(c.crn) && !c.was ? had.get(c.crn) : c)); } // when the numbers of many move, one that is still there may stand for another class
      const gone_ = new Set(courses.flatMap((c) => c.was ?? [])); courses = withPast({ ...prev, courses: prev.courses.filter((c) => !gone_.has(c.crn)) }, courses);
    } else if (v.verdict === 'hold') notes.push(`${t.label}: accepted after ${v.days === 1 ? 'a day' : `${v.days} days`} of matching reads (${v.why}).`);
    if (!isHeld) delete held[t.code];
    if (prev && over) { const n = courses.filter(listed).length, had = new Map(prev.courses.map((c) => [c.crn, c.was])); for (const c of courses) if (had.get(c.crn)) c.was = had.get(c.crn); // schedules still find it
      courses = withPast(prev, courses); if (courses.filter(listed).length > n) notes.push(`${t.label} is over: ${courses.filter(listed).length - n} classes that the catalog no longer lists stay in the record.`); }
    if (prev && !over) { const n = moved_ || newNumbers(prev, courses); if (n) notes.push(`${t.label}: ${n === 1 ? 'one class has' : `${n} classes have`} a new number (CRN) in the catalog. Schedules follow.`); }
    const numbered = new Map(courses.flatMap((c) => (c.was ?? []).map((n) => [n, c.crn]))), before_ = prev?.exams?.map((e) => (numbered.has(e.crn) ? { ...e, crn: numbered.get(e.crn) } : e)); // the exams we have, under the numbers of today
    notes.push(...got.notes.map((n) => `${t.label}: ${n}`));
    for (const i of [...got.means.issues, ...got.issues, ...got.mended.issues]) about.add(`${t.code} ${i.field ?? i.kind}${i.token ? ' ' + i.token : ''}`);
    for (const i of got.means.issues) issues.meaning.push(`${t.label}: ${i.text}`);
    for (const i of [...got.issues, ...got.mended.issues]) issues.field.push(`${t.label}: ${i.text}`);
    if (how !== 'api') notes.push(`${t.label}: read with the backup method "${how}".`);
    // Since when stored values stand in for a whole field.
    const kept = {}; for (const f of got.mended.kept) kept[f] = held[`${t.code}-kept-${f}`]?.at ?? at;
    for (const k of Object.keys(held)) if (k.startsWith(`${t.code}-kept-`) && !k.endsWith('-exams') && !(k.split('-').at(-1) in kept)) delete held[k];
    if (got.means.kept.reqs) kept.reqs ??= got.means.kept.reqs;
    for (const [f, d] of Object.entries(kept)) held[`${t.code}-kept-${f}`] = { at: d, crns: [] };

    let exams = null, same = false; // same: read earlier today, and the classes are the same
    if (examsAt && site.how === 'direct' && before_?.length && facts(prev.courses) === facts(courses) && !await examNews(t)) { exams = prev.exams; examsKept++; same = true; }
    else if (site.hasApi) try { const was = issues.field.length;
      if (Date.now() - started > cfg.extrasMs) throw new Error('the catalog is too slow today');
      const given = await site.exams(t), stood = new Set(got.other.values()), read = [...given.filter((e) => !got.other.has(e.crn) && !stood.has(e.crn)), ...(before_ ?? []).filter((e) => stood.has(e.crn))], odd = given.odd, have = new Set(read.map((e) => e.crn)), seen_ = new Set(have); // seen_: the classes for which the catalog gave an exam today, or could not say
      // One page at a time, and only for the few courses that must have an exam but are not in the list.
      const ask = courses.filter((c) => /exam/i.test(c.evalType) && !have.has(c.crn) && !stood.has(c.crn)), from = ask.length > 10 ? (Math.floor(now / 216e5) * 10) % ask.length : 0, began = Date.now(); let asked = 0, silent = 0; // others get their turn six hours later
      for (const c of [...ask.slice(from), ...ask.slice(0, from)]) {
        const e = asked++ >= 10 || silent > 1 || Date.now() - began > cfg.examOfMs ? before_?.find((y) => y.crn === c.crn) : await site.examOf(t, c.crn).then((y) => { if (y) seen_.add(c.crn); return y; }).catch((x) => { silent++; seen_.add(c.crn); log('WARNING: exam of', t.label, c.crn, '-', x.message.split('\n')[0]); return before_?.find((y) => y.crn === c.crn); });
        if (e) read.push(e);
      }
      const here = new Set(courses.map((c) => c.crn)), before = before_?.filter((e) => here.has(e.crn)) ?? [], read_ = new Set(got.courses.map((c) => c.crn)); // exams of removed courses are not missing
      const listed_ = new Set(read.map((e) => e.crn)); for (const e of before) if (!listed_.has(e.crn) && (!read_.has(e.crn) || odd)) read.push(e); // that of a class we hold on to stays, and so does one that may be the unreadable record
      if (odd) notes.push(`${t.label}: ${odd} exam record${odd === 1 ? '' : 's'} could not be read.`);
      // One exam for each class: of a midterm and a final, the last one, which names the others in `also`. Two dates for a class would stop the whole update.
      for (const e of read.splice(0).sort((x, y) => (x.start > '2000') - (y.start > '2000') || String(x.start).localeCompare(String(y.start)))) { const i = read.findIndex((x) => x.crn === e.crn); if (i < 0) read.push(e); else { if (e.start !== read[i].start && read[i].start > '2000') notes.push(`${t.label}: CRN ${e.crn} has several exams. Plans go by the last one, of ${e.start}.`); const also = [...(read[i].also ?? []), ...(read[i].start > '2000' && read[i].start !== e.start && examsIn(t.code, [read[i]]).list.length ? [(({ start, end, time, kind, desc, hours }) => ({ start, end, time: time ?? '', kind, desc, hours }))(read[i])] : [])]; read[i] = { ...e, ...(also.length ? { also } : {}) }; } }
      let moved = null;
      let late = 0; const pages = `${t.code}-exampages`;
      if (silent) { second(pages, ['x'], 'exam pages', Infinity); if (daysHeld(pages) >= 1) { issues.field.push(`${t.label}: the exam of ${silent} class${silent === 1 ? '' : 'es'} could not be read from the class's own page`); about.add(`${t.code} exampages`); } } else delete held[pages];
      for (const x of mendExams(read, before_ ?? [], L, (ids) => { moved = ids; return steady(`${t.code}-examdates`, ids, L.holdLong); }, over || odd ? [] : before.filter((e) => e.start > '2000' && read_.has(e.crn) && !seen_.has(e.crn)))) { late = 1; issues.field.push(`${t.label}: ${x}`); about.add(`${t.code} exams`); }
      const k = `${t.code}-kept-exams`; if (late) { kept.exams = held[k]?.at ?? at; held[k] = { at: kept.exams, crns: [] }; } else delete held[k];
      if (moved && !steady(`${t.code}-examdates`, moved, L.holdLong)) second(`${t.code}-examdates`, moved, 'exams moved', Infinity, goesOn); else delete held[`${t.code}-examdates`];
      const inside = examsIn(t.code, read, before_); for (const e of inside.odd) notes.push(`${t.label}: the exam of CRN ${e.crn} is dated ${e.start}, outside the semester; not used.`);
      if (inside.odd.length) issues.field.push(`${t.label}: ${inside.odd.length} exam date${inside.odd.length === 1 ? ' is' : 's are'} outside the semester, for example ${inside.odd[0].start} for CRN ${inside.odd[0].crn}`);
      const list = inside.list.sort((a, b) => a.crn.localeCompare(b.crn) || a.start.localeCompare(b.start)), key = t.code + '-exams', ids = ['list', ...given.map((e) => e.crn)];
      if (before.length >= 10 && !moved?.includes('exams gone') && collapsed(before.length, list.length, L.drop)) { // that was waited for already
        if (!second(key, ids, 'fewer exams', L.holdShort)) throw new Error(`${list.length} exams, against ${before.length} before`); } else delete held[key];
      if (over) for (const e of before) if (!list.some((x) => x.crn === e.crn)) list.push(e); // the record of a finished term stays
      exams = list; examsOdd += issues.field.length - was;
    } catch (e) { log('WARNING: keeping stored exams for', t.label, '-', e.message.split('\n')[0]); }
    // What the school assigned is worked out from the classes marked "First Term". Once the fall has begun, they must make up a first term.
    const marked = t.code.endsWith('03') && hasBegun(t.code, now) ? courses.filter((c) => listed(c) && c.reqs?.some((x) => tagOf(x) === 'first')) : [];
    if (!over && marked.length >= 8 && units_) { const set = firstTerms(marked.map((c) => ({ t: t.code, g: groupId(c.title, `${t.code}-${c.crn}`, c.instructors), title: c.title, req: ['first'], u: c.uLo, ...(c.uHi > c.uLo ? { u2: c.uHi } : {}) })), units_)[t.code]; if (!set) { issues.meaning.push(`${t.label}: the ${marked.length} classes marked "First Term" do not make up the ${units_(t.code)} units of a first term, so the website cannot say what the school assigned`); about.add(`${t.code} firstset`); } }
    if (!over) for (const i of oddExams(exams ?? before_ ?? [])) { issues.meaning.push(`${t.label}: ${i.text}`); about.add(`${t.code} examkind ${i.token}`); }
    log(t.label, courses.length, 'courses,', exams ? exams.length + ' exams' : 'exams not read', `(${how})`);
    return { prev, held: isHeld, kept, exams: !!exams, same, how, data: { term: t.code, label: t.label, courses, exams: exams ?? before_ ?? [], ...(got.left ? { left: got.left } : {}) } };
  };
  // Terms we hold go first: what their classes teach about new words then helps to read a new term.
  const safely = (t) => readTerm(t).catch((e) => { console.error(e); problems.push(say('unknown', `${t.label}: ${e.message.split('\n')[0]}`)); return null; }); // one term must not stop the others
  const missing = site.terms.length ? files.filter((c) => !terms.some((t) => t.code === c)) : [], left = missing.filter(withdrawn).map((code) => gone({ code, label: labelOf(code) })); // not even in the menu
  const all = [...left, ...await pool(wanted.filter((t) => past.has(t.code)), 3, safely), ...await pool(wanted.filter((t) => !past.has(t.code)), 3, safely)].filter(Boolean), results = all.filter((r) => r.data);

  // Renames: the same CRN in the same term with a new title.
  const fresh = () => [...new Map([...past, ...results.map((r) => [r.data.term, r.data])]).values()]; let renamed = damaged.includes('aliases.json') ? 1 : 0;
  const sure_ = (c) => !c.differs?.includes('mixed'), own_ = (d) => ({ ...d, courses: d.courses.map((c) => (c.differs?.includes('description') ? { ...c, desc: '' } : c)) }), sureOnly = (d) => own_({ ...d, courses: d.courses.filter(sure_) }); // a name in doubt is no rename, and a description that the catalog no longer gives says nothing about a new name
  for (const r of results) if (r.prev) {
    const inUse = (g) => [...past.values()].some((f) => f.term !== r.data.term && f.courses.some((c) => listed(c) && groupId(c.title, `${f.term}-${c.crn}`, c.instructors) === g)), back = takenBack(sureOnly(r.prev), sureOnly(r.data), aliases, ownId, inUse);
    for (const [a, b] of back) { renamed++; notes.push(`Renamed back: ${a} no longer leads to ${b}.`); }
    for (const [from, to] of renames(sureOnly(r.prev), sureOnly(r.data), groupId, inUse, (g, c) => stillIs(fresh().map(own_), r.data.term, g, c, listed))) if (!back.some(([a, b]) => a === to && b === from)) { addAlias(aliases, from, to); renamed++; notes.push(`Renamed: ${from} is now ${to}.`); }
  }
  setAutoAliases(aliases);
  // Renames between terms, over every stored term, so that a missed term or a fresh copy heals too.
  try {
    const { joined, parted } = joinTerms(fresh().map(own_), aliases, (c) => listed(c) && sure_(c));
    for (const [a, b] of joined) { renamed++; notes.push(`Renamed between terms: ${a} is now ${b}.`); }
    for (const [a, b] of parted) { renamed++; notes.push(`Not the same course after all: ${a} and ${b} are listed side by side.`); }
  } catch (e) { notes.push(`Renames between terms were not checked: ${e.message}.`); }
  setAutoAliases(aliases);

  // Older terms read for the first time (a fresh clone) are not news; a newer term is.
  const newestStored = files[0];
  const found = results.filter((r) => r.prev || (newestStored && r.data.term > newestStored)).flatMap((r) => diffTerm(r.prev, r.data, at)).map((e) => { const from = status.parts?.courses.at ?? status.checkedAt, wait = heldSince(status.parts?.terms?.[e.t], past.get(e.t)?.courses.find((c) => c.crn === e.crn), e.field); return { ...e, since: wait && !(wait > from) ? new Date(Date.parse(wait) - 2 * 864e5).toISOString() : from }; }) // it changed after `since` and before `at`
    .filter((e) => !history.some((h) => h && ['t', 'crn', 'kind', 'field', 'was', 'now', 'since'].every((k) => JSON.stringify(h[k]) === JSON.stringify(e[k])))); // noted by an update that was stopped before it saved the classes

  await mkdir(OUT, { recursive: true });
  // The change log goes first: if a later write fails, the next run records the change again rather than losing it.
  if (found.length || lacks(LOG)) await writeJSON(LOG, '[\n' + [...history, ...found].slice(-2000).map((e) => JSON.stringify(e)).join(',\n') + '\n]');
  if (JSON.stringify(mem) !== memWas || damaged.includes('meanings.json')) await writeJSON(MEANS, JSON.stringify(mem, null, 1));
  if (renamed || lacks(ALIAS)) await writeJSON(ALIAS, JSON.stringify(aliases, null, 1));
  if (Object.keys(held).length || existsSync(HELD)) await writeJSON(HELD, JSON.stringify(held));
  for (const { data } of results) await writeJSON(new URL(data.term + '.json', OUT), JSON.stringify(data, null, 1));

  // When bidding and add/drop run. An extra too: days that are missing or cannot be right leave the stored ones.
  try { const cal = { terms: {}, grading: {}, ...(existsSync(CAL) ? JSON.parse(await readFile(CAL, 'utf8')) : {}) }; /* one that cannot be read is left alone: scripts/good-rules.mjs puts the version before in its place */ if (keepWindows(cal, [...windows.values()], site.terms, new Date(now).toLocaleDateString('en-CA', { timeZone: 'America/New_York' }), cfg.urls[0])) { await writeJSON(CAL, JSON.stringify(cal, null, 1)); log('bidding and add/drop days changed'); } } catch (e) { notes.push(`Bidding and add/drop days not read: ${e.message}.`); }

  // The catalog's own change log. An extra: the course files above are already saved, and a failure here is only reported.
  let logAt = status.parts?.log?.at ?? null, logBad = null;
  const readLog = async () => {
    const newest = terms.filter((t) => t.id && !t.code.endsWith('02'))[1]?.code ?? '', before = (await readJSON(YLSLOG, null, (x) => Array.isArray(x?.entries)))?.entries ?? [], fresh = []; let bad = null;
    for (const r of await site.changeLog(terms.filter((t) => t.id && t.code >= newest))) {
      const crns = new Set((await stored(r.term.code))?.courses.map((c) => c.crn)); if (!crns.size && r.rows.length) continue; // that term is not on the site yet
      const j = judgeLog(r, r.term.code, crns, now, L); if (j.bad) { bad ??= `${r.term.label}: ${j.bad}`; continue; }
      fresh.push(...j.entries); notes.push(...j.notes);
    }
    return { before, all: mergeLog(before, fresh, at), n: fresh.length, bad };
  };
  let timer; const late = new Promise((_, no) => { timer = setTimeout(no, cfg.logMs, new ReadError('log', 'reading the change log took too long')); });
  try {
    const { before, all, n, bad } = await Promise.race([readLog(), late]);
    if (JSON.stringify(all) !== JSON.stringify(before) || lacks(YLSLOG)) await writeJSON(YLSLOG, '{"entries":[\n' + all.map((e) => JSON.stringify(e)).join(',\n') + '\n]}');
    if (bad) throw new ReadError('log', bad);
    logAt = at; log('change log:', n, 'entries,', all.length, 'kept');
  } catch (e) { logBad = e.message.split('\n')[0]; notes.push(`Change log not read: ${logBad}.`); log('WARNING: keeping the stored change log -', logBad); } finally { clearTimeout(timer); }

  const doubtful = now - Date.parse(site.failed?.since) > 30 * 864e5 && ['login', 'moved'].includes(site.failed.cause); // the old requests still answer, but visitors are sent elsewhere
  // "Checked" moves only when the newest fall or spring term was really read. Held or refused reads do not count.
  const main = [...new Set([...terms, ...(status.terms ?? [])].map((t) => t.code))].sort().filter((c) => !c.endsWith('02') && (results.find((r) => r.data.term === c)?.data ?? past.get(c))?.courses.some(listed)).at(-1);
  const top = results.find((r) => r.data.term === main && !r.held && !doubtful), prevParts = status.parts?.courses ? status.parts : { courses: { at: status.checkedAt }, exams: { at: status.checkedAt } };
  // Each term has its own dates: the site shows those of the term it plans.
  const each = Object.fromEntries(Object.entries(isMap(status.parts?.terms) ? status.parts.terms : {}).filter(([c]) => files.includes(c)));
  for (const c of files) if (!isOver(c, now)) each[c] ??= { at: prevParts.courses?.at, exams: prevParts.exams?.at };
  for (const r of results) if (!isOver(r.data.term, now)) { const c = r.data.term, was = each[c] ?? { at: prevParts.courses?.at, exams: prevParts.exams?.at }; each[c] = r.held || doubtful ? was : { at, exams: r.same ? examsAt : r.exams ? at : was.exams, ...(Object.keys(r.kept).length ? { kept: r.kept } : {}) }; } else delete each[r.data.term];
  const unread = results.filter((r) => !r.exams && !isOver(r.data.term, now)).map((r) => r.data.label);
  try { const cal = await readJSON(CAL).catch(() => null); undated = [...new Set([...files, ...results.map((r) => r.data.term)])].filter((c) => !isOver(c, now)).map((c) => { const r = results.find((x) => x.data.term === c)?.data ?? past.get(c), why = r && examsLate(r, each[c], cal, now); return why && `${r.label}: ${why}`; }).filter(Boolean).join('. '); } catch (e) { log('exam dates not compared -', e.message); }
  const parts = { ...prevParts, terms: each, courses: top ? { at, how: top.how, ...(Object.keys(top.kept).length ? { kept: top.kept } : {}) } : prevParts.courses, exams: top && !unread.length ? { at: examsKept ? examsAt : at, ...(examsOdd ? { odd: 1 } : {}) } : prevParts.exams, ...(logAt ? { log: { at: logAt } } : {}) };
  const known = new Map([...status.terms, ...terms].map((t) => [t.code, t])); // `yale`: the catalog's own code, where it is not ours
  const list = [...known].sort((a, b) => b[0].localeCompare(a[0])).filter(([c]) => existsSync(new URL(c + '.json', OUT))).map(([code, { label, yale }]) => ({ code, label, ...(yale ? { yale } : {}) }));
  const n = site.notice(), week = Date.parse(status.notice?.unread) < now - 7 * 864e5, notice = n !== undefined ? n : !status.notice || week ? null : { ...status.notice, unread: status.notice.unread ?? at }; // one that cannot be checked any more goes after a week
  await writeJSON(STATUS, JSON.stringify({ checkedAt: parts.courses.at, parts, terms: list, ...(goodLink(link) ? { link } : {}), ...(notice ? { notice } : {}) }, null, 1));
  notes.push(...site.notes);
  const learned = site.recipes(); if (learned) await writeJSON(RECIPES, JSON.stringify(learned, null, 1)).catch((e) => log('WARNING: requests not saved -', e.message));
  if (damaged.length) notes.push(`Damaged and replaced: ${damaged.join(', ')}.`);
  log('done:', found.length, 'changes recorded');

  // The semester that is about to begin has been posted in June or October in every year we know.
  const awaited = absentTerm(now, (c) => (results.find((r) => r.data.term === c)?.data ?? past.get(c))?.courses.filter(listed).length ?? 0, L); if (awaited) absent = `${labelOf(awaited)} should be in the catalog by now, and is not.${strange.length ? ` The term menu also lists ${strange.map((u) => `"${u}"`).join(', ')}.` : ''}`;
  // The semester students plan on must be in the menu while it lasts.
  if (site.terms.length && main && !isOver(main, now) && !terms.some((t) => t.code === main)) problems.push(say('empty', `${labelOf(main)}: the catalog's menu no longer lists this term`));
  if (cfg.blocked) return { ok: false, ...say('blocked', cfg.blocked.message), notes };
  // The term that students plan comes first, and the others are named with it.
  const rank = (p) => { const t = [...known].find(([, v]) => p.detail.startsWith(v.label + ':'))?.[0]; return t === main ? 2e6 : +(t ?? 1e6); }, [newest, ...more] = problems.sort((a, b) => rank(b) - rank(a));
  if (newest) return { ok: false, ...newest, detail: [newest.detail, ...more.map((p) => p.detail)].join(' Also: '), notes };
  if (unread.length) return { ok: true, ...say('exams', `${unread.join(', ')}: exam dates were last read ${parts.exams.at ?? 'never'}.`), notes };
  if (site.failed) return { ok: true, ...say(site.failed.cause, `${site.failed.detail}. The old requests still answer, so the courses were read with them.`), notes };
  const isHeld = all.some((r) => r.held), some = (l) => `${l.slice(0, 6).join('. ')}${l.length > 6 ? `. And ${l.length - 6} more` : ''}.`;
  // A change that is clear and only waits to be believed needs nobody. What was not read may need a developer. The cause stays one, so the issue does as well.
  if (issues.field.length) return { ok: true, ...say(issues.field.some((t) => /could not be read|lost their|exam date|the exam of|so the stored one is shown|rows are unusable/.test(t)) ? 'field' : 'waits', some(issues.field)), cause: 'field', about: [...about].sort(), notes };
  if (issues.meaning.length) return { ok: true, ...say('meaning', some(issues.meaning)), about: [...about].sort(), notes };
  if (logBad && !isHeld) return { ok: true, ...say('log', `${logBad}. It was last read ${logAt ?? 'never'}.`), notes };
  if (strange.length && !isHeld) return { ok: true, ...say('term', `The term menu lists ${strange.map((u) => `"${u}"`).join(', ')}.`), notes };
  return { ok: true, cause: null, held: isHeld, notes };
}

let outcome;
const started = Date.now();
try {
  outcome = await main();
  for (const [cause, text] of [['exams', undated && `${undated}.`], ['absent', absent]]) if (text) {
    if (outcome.ok && !outcome.cause && !outcome.held) outcome = { ...outcome, ...say(cause, text) };
    else if (outcome.cause === cause) outcome = { ...outcome, detail: `${outcome.detail} ${text}` };
    else outcome = { ...outcome, also: [...(outcome.also ?? []), say(cause, text)] };
  }
} catch (e) {
  if (!(e instanceof ReadError)) console.error(e);
  outcome = { ok: false, ...say(e instanceof ReadError ? e.cause : 'unknown', e.message.split('\n')[0]), notes: [] };
} finally { await site?.close(); }
for (const n of outcome.notes) log('note:', n);
if (!outcome.ok) { console.error(`[scrape] FAILED (${outcome.cause}): ${outcome.title}. ${outcome.detail}`); process.exitCode = ['changed', 'suspicious', 'partial', 'empty'].includes(outcome.cause) ? 2 : 1; }
if (process.env.OUTCOME_FILE) await writeFile(process.env.OUTCOME_FILE, JSON.stringify(outcome, null, 1));
log(`took ${((Date.now() - started) / 1000).toFixed(1)}s`);
process.exit(); // nothing may hold the run open now, such as a browser that does not close
