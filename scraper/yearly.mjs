// What changes once a year at Yale: the dates of the terms and the degree rules. Runs after the course list, and never stands in its way.
// A page that is down, has moved, asks for a sign-in or looks different changes nothing: what is stored stays, with its date, and the alert names the page.
// Usage: node scraper/yearly.mjs     Env: DATA_DIR, OUTCOME_FILE (adds to `also`, or is the cause when the course list had none), LIVE_STATUS (raw/_status.json of the live site: nothing is read twice within 20 hours), CALENDAR_URL, RULES_URL (tests), NO_RULES
import { readFile, writeFile, rename } from 'node:fs/promises'; import { execFileSync } from 'node:child_process'; import { existsSync } from 'node:fs'; import { resolve } from 'node:path'; import { pathToFileURL } from 'node:url';
import { calendarLinks, keepFeed, sameDates, plainText, readFeed, readYear, wrong } from './calendar.mjs'; import { bulletinYear, checkRules, isPage, PAGES, RULES } from './rules.mjs'; import { say } from './causes.mjs';

const DATA = process.env.DATA_DIR ? pathToFileURL(resolve(process.env.DATA_DIR) + '/') : new URL('../data/', import.meta.url), CAL = new URL('calendar.json', DATA), RUL = new URL('rules.json', DATA), STATUS = new URL('raw/_status.json', DATA);
const LIST = process.env.CALENDAR_URL || 'https://law.yale.edu/study-law-yale/academic-calendar-resources', FEED = new URL('/upcoming-events-ical/27556/all', LIST).href;
const log = (...a) => console.log('[yearly]', ...a), json = async (f, or) => { try { return JSON.parse(await readFile(f, 'utf8')); } catch (e) { if (existsSync(f)) log('not readable:', e.message); return or; } }, save = async (f, x) => { const t = new URL(f.href + '.tmp'); await writeFile(t, x + '\n'); await rename(t, f); };
const now = new Date(), day = now.toISOString().slice(0, 10), old = (at) => !at || now - Date.parse(at) > 21 * 864e5;
async function get(url) { // a page, or the text of a PDF when this machine can read one
  const r = await fetch(url, { signal: AbortSignal.timeout(20000), headers: { 'user-agent': 'Mozilla/5.0 (compatible; course-planner)' } }); if (!r.ok) throw new Error(`${r.status} from ${url}`);
  if (!/\.pdf$/i.test(url)) return r.text(); return execFileSync('pdftotext', ['-layout', '-', '-'], { input: Buffer.from(await r.arrayBuffer()), maxBuffer: 1e7 }).toString();
}
const tried = async (f, or) => { try { return await f(); } catch (e) { log('not read:', e.message.split('\n')[0]); return or; } };

const status = await json(STATUS, {}), parts = (status.parts ??= {}), cal = { ...await json(CAL, null) }, notes = []; cal.terms ??= {}; cal.grading ??= {}; const stored = { ...cal.terms };
// Check times alone are not saved to the repository, so the live site may know of a later reading.
const live = process.env.LIVE_STATUS ? (await json(process.env.LIVE_STATUS, null))?.parts ?? {} : {}; for (const k of ['calendar', 'rules']) if (Date.parse(live[k]?.at) <= +now && !(Date.parse(parts[k]?.at) > Date.parse(live[k].at))) parts[k] = live[k];
const today = (k) => now - Date.parse(live[k]?.at) < 20 * 36e5, next = (status.terms ?? []).map((t) => t.code).filter((c) => !c.endsWith('02')).sort().at(-1);
// ---- the calendar: a page for each school year from this one on
const list = today('calendar') ? '' : await tried(() => get(LIST)), first = now.getUTCMonth() >= 6 ? now.getUTCFullYear() : now.getUTCFullYear() - 1; let read = 0, lost = '';
if (list) for (const { year, url, pdf } of calendarLinks(list, LIST).filter((l) => l.year >= first)) {
  const text = await tried(() => get(url)); if (!text) continue; const r = readYear(pdf ? text : plainText(text), year); notes.push(...r.notes);
  for (const [code, t] of Object.entries(r.terms)) { const was = cal.terms[code];
    if (was && t.noClass.length < (was.noClass?.length ?? 0) / 2) { notes.push(`${code}: most days without classes are gone from the page`); delete r.terms[code]; continue; } // half a page
    read++; if (pdf && was && !/\.pdf$/.test(was.source)) continue; // the page is kept up to date, the PDF is not
    cal.terms[code] = { ...(was?.adddrop && { adddrop: was.adddrop }), ...t, source: url, read: day }; }
  if (!pdf && next && !r.terms[next] && next === (next.endsWith('03') ? year + '03' : year + 1 + '01')) lost = url; // the page is there, and the term students plan on cannot be read from it
}
const feed = today('calendar') ? '' : await tried(() => get(FEED)); if (feed) keepFeed(cal, readFeed(feed), FEED, day);
for (const [code, t] of Object.entries(stored)) if (sameDates(t, cal.terms[code])) cal.terms[code] = t; else log('changed:', code); // where and when a date was read first
if (read && !lost) parts.calendar = { at: now.toISOString() };
for (const [code, t] of Object.entries(cal.terms)) if (wrong(t, code.endsWith('03') ? 'fall' : 'spring', code)) delete cal.terms[code];
cal.terms = Object.fromEntries(Object.entries(cal.terms).sort()); cal.grading = Object.fromEntries(Object.entries(cal.grading).sort());
await save(CAL, JSON.stringify(cal, null, 1)); log(read, 'terms read,', Object.keys(cal.terms).length, 'kept', notes.join('; '));
// ---- the rules
let rules = await json(RUL, null) ?? {}, unread = [];
if (!process.env.NO_RULES && !today('rules')) {
  const texts = {}; for (const [id, p] of Object.entries(PAGES)) texts[id] = (await Promise.all((process.env.RULES_URL ? [process.env.RULES_URL + id] : p.urls ?? [p.see]).map((u) => tried(async () => plainText(await get(u)))))).filter((t) => t && isPage(id, t));
  unread = Object.keys(PAGES).filter((id) => !texts[id].length); const was = rules; rules = checkRules(texts, was, day); const year = bulletinYear(texts, rules, day) ?? was.bulletin?.year; if (year) rules.bulletin = { ok: 1, year }; if (!unread.length) parts.rules = { at: now.toISOString() };
  await save(RUL, JSON.stringify(rules, null, 1)); log(Object.keys(RULES).filter((id) => rules[id]?.ok).length, 'of', Object.keys(RULES).length, 'rules found');
}
if (status.terms) await save(STATUS, JSON.stringify(status, null, 1));
// ---- what the owner should know: each on its own, beside whatever the course list has to report
if (process.env.OUTCOME_FILE) {
  const out = await json(process.env.OUTCOME_FILE, null), also = [], page = (id) => `${PAGES[id].name} (${PAGES[id].see})`, when = (p) => (p?.at ? `on ${p.at.slice(0, 10)}` : 'never'), why = notes.length ? ` Left out: ${notes.join('; ')}.` : '', bad = Object.entries(rules).filter(([id, r]) => !r.ok && RULES[id]);
  const starts = next && Date.parse(next.slice(0, 4) + (next.endsWith('03') ? '-08-25' : '-01-15')), name = next && `${next.endsWith('03') ? 'Fall' : 'Spring'} ${next.slice(0, 4)}`;
  if (bad.length) also.push(say('rules', bad.map(([id, r]) => `Since ${r.since}, ${page(RULES[id][0])} no longer says it the way we know it: ${RULES[id][1]}.`).join(' ')));
  if (next && !cal.terms[next] && starts - now < 45 * 864e5) also.push(say('calendar', `There are no dates for ${name} yet. They should be at ${LIST}.${why}`));
  else if (lost) also.push(say('calendar', `The dates of ${name} could not be read from ${lost}.${why}`));
  else if (old(parts.calendar?.at)) also.push(say('calendar', `The academic calendar (${LIST}) was last read ${when(parts.calendar)}.${why}`));
  if (unread.length && old(parts.rules?.at)) also.push(say('rulePages', `They were last read ${when(parts.rules)}. Not readable today: ${unread.map(page).join(', ')}.`));
  if (out && also.length) await writeFile(process.env.OUTCOME_FILE, JSON.stringify(out.ok && !out.cause && !out.held ? { ...out, ...also[0], also: also.slice(1) } : { ...out, also: [...(out.also ?? []), ...also] }, null, 1));
}
