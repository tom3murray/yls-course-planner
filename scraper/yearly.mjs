// What changes once a year at Yale: the dates of the terms and the degree rules. Runs after the course list, and never stands in its way.
// Usage: node scraper/yearly.mjs     Env: DATA_DIR, OUTCOME_FILE (adds a cause only when the course list had none), CALENDAR_URL, NO_RULES
import { readFile, writeFile, rename } from 'node:fs/promises'; import { execFileSync } from 'node:child_process'; import { existsSync } from 'node:fs'; import { resolve } from 'node:path'; import { pathToFileURL } from 'node:url';
import { calendarLinks, plainText, readFeed, readYear, wrong } from './calendar.mjs'; import { checkRules, PAGES, RULES } from './rules.mjs'; import { say } from './causes.mjs';

const DATA = process.env.DATA_DIR ? pathToFileURL(resolve(process.env.DATA_DIR) + '/') : new URL('../data/', import.meta.url), CAL = new URL('calendar.json', DATA), RUL = new URL('rules.json', DATA), STATUS = new URL('raw/_status.json', DATA);
const LIST = process.env.CALENDAR_URL || 'https://law.yale.edu/study-law-yale/academic-calendar-resources', FEED = new URL('/upcoming-events-ical/27556/all', LIST).href;
const log = (...a) => console.log('[yearly]', ...a), json = async (f, or) => (existsSync(f) ? JSON.parse(await readFile(f, 'utf8')) : or), save = async (f, x) => { const t = new URL(f.href + '.tmp'); await writeFile(t, x + '\n'); await rename(t, f); };
const now = new Date(), day = now.toISOString().slice(0, 10), old = (at) => !at || now - Date.parse(at) > 21 * 864e5;
async function get(url) { // a page, or the text of a PDF when this machine can read one
  const r = await fetch(url, { signal: AbortSignal.timeout(40000), headers: { 'user-agent': 'Mozilla/5.0 (compatible; course-planner)' } }); if (!r.ok) throw new Error(`${r.status} from ${url}`);
  if (!/\.pdf$/i.test(url)) return r.text(); return execFileSync('pdftotext', ['-layout', '-', '-'], { input: Buffer.from(await r.arrayBuffer()), maxBuffer: 1e7 }).toString();
}
const tried = async (f, or) => { try { return await f(); } catch (e) { log('not read:', e.message.split('\n')[0]); return or; } };

const status = await json(STATUS, {}), parts = (status.parts ??= {}), cal = await json(CAL, { terms: {}, grading: {} }), notes = [];
// ---- the calendar: a page for each school year from this one on
const list = await tried(() => get(LIST)), first = now.getUTCMonth() >= 6 ? now.getUTCFullYear() : now.getUTCFullYear() - 1; let read = 0;
if (list) for (const { year, url, pdf } of calendarLinks(list, LIST).filter((l) => l.year >= first)) {
  const text = await tried(() => get(url)); if (!text) continue; const r = readYear(pdf ? text : plainText(text), year); notes.push(...r.notes);
  for (const [code, t] of Object.entries(r.terms)) { read++; const was = cal.terms[code]; if (pdf && was && !/\.pdf$/.test(was.source)) continue; // the page is kept up to date, the PDF is not
    const next = { ...(was?.adddrop && { adddrop: was.adddrop }), ...t, source: url }; if (was && JSON.stringify({ ...was, source: 0 }) !== JSON.stringify({ ...next, source: 0 })) log('changed:', code); cal.terms[code] = next; }
}
const feed = await tried(() => get(FEED)); if (feed) Object.assign(cal.grading, readFeed(feed));
if (read) parts.calendar = { at: now.toISOString() };
for (const [code, t] of Object.entries(cal.terms)) if (wrong(t, code.endsWith('03') ? 'fall' : 'spring', code)) delete cal.terms[code];
cal.terms = Object.fromEntries(Object.entries(cal.terms).sort()); cal.grading = Object.fromEntries(Object.entries(cal.grading).sort());
await save(CAL, JSON.stringify(cal, null, 1)); log(read, 'terms read,', Object.keys(cal.terms).length, 'kept', notes.join('; '));
// ---- the rules
let rules = await json(RUL, {});
if (!process.env.NO_RULES) {
  const texts = {}; for (const [id, p] of Object.entries(PAGES)) texts[id] = (await Promise.all((p.urls ?? [p.see]).map((u) => tried(async () => plainText(await get(u)))))).filter(Boolean);
  rules = checkRules(texts, rules, day); if (Object.values(texts).every((l) => l.length)) parts.rules = { at: now.toISOString() };
  await save(RUL, JSON.stringify(rules, null, 1)); log(Object.values(rules).filter((r) => r.ok).length, 'of', Object.keys(RULES).length, 'rules found');
}
await save(STATUS, JSON.stringify(status, null, 1));
// ---- what the owner should know, once the course list itself has no trouble to report
if (process.env.OUTCOME_FILE) {
  const out = await json(process.env.OUTCOME_FILE, null); if (out?.ok && !out.cause && !out.held) {
    const next = (status.terms ?? []).map((t) => t.code).filter((c) => !c.endsWith('02')).sort().at(-1), starts = next && Date.parse(next.slice(0, 4) + (next.endsWith('03') ? '-08-25' : '-01-15')), bad = Object.entries(rules).filter(([, r]) => !r.ok);
    const c = bad.length ? say('rules', bad.map(([id, r]) => `Since ${r.since}, ${PAGES[RULES[id][0]].name} (${PAGES[RULES[id][0]].see}) no longer says it the way we know it: ${RULES[id][1]}.`).join(' '))
      : next && !cal.terms[next] && starts - now < 45 * 864e5 ? say('calendar', `There are no dates for ${next} yet. ${notes.join('; ')}`) : old(parts.calendar?.at) ? say('calendar', `The calendar was last read ${parts.calendar?.at ?? 'never'}. ${notes.join('; ')}`) : old(parts.rules?.at) && !process.env.NO_RULES ? say('rules', `The pages with the degree rules were last read ${parts.rules?.at ?? 'never'}.`) : null;
    if (c) await writeFile(process.env.OUTCOME_FILE, JSON.stringify({ ...out, ...c }, null, 1));
  }
}
