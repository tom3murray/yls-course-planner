// What changes once a year at Yale: the dates of the terms and the degree rules. Runs after the course list, and never stands in its way.
// A page that is down, has moved, asks for a sign-in or looks different changes nothing: what is stored stays, with its date, and the alert names the page.
// Usage: node scraper/yearly.mjs     Env: DATA_DIR, OUTCOME_FILE (adds to `also`, or is the cause when the course list had none), LIVE_STATUS (raw/_status.json of the live site: nothing is read twice within 20 hours), CALENDAR_URL, RULES_URL (tests), NO_RULES
import { readFile, writeFile, rename } from 'node:fs/promises'; import { execFileSync } from 'node:child_process'; import { existsSync } from 'node:fs'; import { resolve } from 'node:path'; import { pathToFileURL } from 'node:url';
import { calendarLinks, isCalendar, keepFeed, sameDates, plainText, readFeed, readYear, waitOn, wrong } from './calendar.mjs'; import { bulletinYear, checkRules, isPage, newestBulletin, PAGES, RULES, settledOn, tellAll, tellRule, watchAll } from './rules.mjs'; import { say } from './causes.mjs';

const DATA = process.env.DATA_DIR ? pathToFileURL(resolve(process.env.DATA_DIR) + '/') : new URL('../data/', import.meta.url), CAL = new URL('calendar.json', DATA), RUL = new URL('rules.json', DATA), STATUS = new URL('raw/_status.json', DATA);
const LIST = process.env.CALENDAR_URL || 'https://law.yale.edu/study-law-yale/academic-calendar-resources', FEED = new URL('/upcoming-events-ical/27556/all', LIST).href;
const log = (...a) => console.log('[yearly]', ...a), json = async (f, or) => { try { return JSON.parse(await readFile(f, 'utf8')); } catch (e) { if (existsSync(f)) log('not readable:', e.message); return or; } }, save = async (f, x) => { const t = new URL(f.href + '.tmp'); await writeFile(t, x + '\n'); await rename(t, f); };
const now = new Date(), day = now.toISOString().slice(0, 10), old = (at) => !at || now - Date.parse(at) > 21 * 864e5;
async function get(url) { // a page, or the text of a PDF when this machine can read one
  const r = await fetch(url, { signal: AbortSignal.timeout(20000), headers: { 'user-agent': 'Mozilla/5.0 (compatible; course-planner)' } }); if (!r.ok) throw new Error(`${r.status} from ${url}`);
  if (!/\.pdf$/i.test(url)) return r.text(); return execFileSync('pdftotext', ['-layout', '-', '-'], { input: Buffer.from(await r.arrayBuffer()), maxBuffer: 1e7 }).toString();
}
const tried = async (f, or) => { try { return await f(); } catch (e) { log('not read:', e.message.split('\n')[0]); return or; } };

const status = await json(STATUS, {}), parts = (status.parts ??= {}), cal = { ...await json(CAL, null) }, notes = []; cal.terms ??= {}; cal.grading ??= {}; cal.waits ??= {}; cal.torn ??= {}; cal.odd ??= {}; cal.certify ??= {}; cal.nocertify ??= {}; const stored = { ...cal.terms };
// Check times alone are not saved to the repository, so the live site may know of a later reading.
const live = process.env.LIVE_STATUS ? (await json(process.env.LIVE_STATUS, null))?.parts ?? {} : {}; for (const k of ['calendar', 'rules']) if (Date.parse(live[k]?.at) <= +now && !(Date.parse(parts[k]?.at) > Date.parse(live[k].at))) parts[k] = live[k];
const today = (k) => now - Date.parse(live[k]?.at) < 20 * 36e5, next = (status.terms ?? []).map((t) => t.code).filter((c) => !c.endsWith('02')).sort().at(-1);
// ---- the calendar: a page for each school year from this one on
const path = (u) => { try { return new URL(u).pathname; } catch { return u; } }; // the same page, whatever its server is called
const list = today('calendar') ? '' : await tried(() => get(LIST)), first = now.getUTCMonth() >= 6 ? now.getUTCFullYear() : now.getUTCFullYear() - 1; let read = 0, lost = '', missed = false, every = list ? calendarLinks(list, LIST, (u) => Object.values(cal.terms).some((t) => path(t.source) === path(u))) : [], links = every.filter((l) => l.year >= first), ours_ = (l) => !l.pdf && Object.values(cal.terms).some((t) => path(t.source) === path(l.url)), from = new Map(Object.entries(cal.terms).map(([c, t]) => [c, t.source])); const yearOf = (c) => +c.slice(0, 4) - c.endsWith('01'), paged = new Set(), gave = new Set(), sure = new Set(), clash = [], doubts = new Map();
const matters = (c) => c === next || cal.terms[c]?.exams?.[1] >= day, doubt = (c, url, again) => { if (matters(c) && (again || !sure.has(c))) doubts.set(c, url); };
if (list) for (const { year, url, pdf, revised } of links.sort((a, b) => ours_(b) - ours_(a))) { // where we read before goes first
  const html = await tried(() => get(url)), text = pdf ? html : plainText(html ?? ''); if (!text || (!pdf && !isCalendar(text, year))) { if (pdf && !paged.has(year)) { missed = true; for (const c of [year + '03', year + 1 + '01']) if (c === next) lost ||= [next, url]; } if (!pdf) { missed = true; if (text) { log('not a calendar:', url); if (next && next === (next.endsWith('03') ? year + '03' : year + 1 + '01')) lost ||= [next, url]; } } continue; } const r = readYear(text, year); notes.push(...r.notes);
  for (const [code, t] of Object.entries(r.terms)) { const was = cal.terms[code];
    read++; const mine = from.get(code), ours = mine && path(mine) !== path(url) && every.some((l) => path(l.url) === path(mine)); // the place these dates came from is still on the list, whether or not it answers today
    if (!revised && !pdf && (gave.has(code) || ours && !/\.pdf$/i.test(mine))) { if (gave.has(code) ? !sameDates(t, cal.terms[code]) : !sameDates(t, was)) log('another calendar, not used:', url); continue; }
    if (pdf && was && (paged.has(year) || ours && !/\.pdf$/i.test(mine))) { if (revised && !/\.pdf$/.test(was.source) && ['start', 'end', 'exams', 'noClass'].some((k) => JSON.stringify(t[k]) !== JSON.stringify(was[k])) && was.exams[1] >= day) clash.push([code, was.source, url]); continue; } // the page is kept up to date, the PDF is not
    sure.add(code); if (!pdf) gave.add(code); doubts.delete(code);
    if (r.torn[code]) cal.torn[code] = `${r.torn[code]} (${url})`; else delete cal.torn[code];
    const had = cal.odd[code] ?? []; cal.odd[code] = (r.odd[code] ?? []).filter((x) => x.to >= day).map((x) => ({ ...x, since: had.find((y) => y.on === x.on && y.to === x.to && y.what === x.what)?.since ?? day })); if (!cal.odd[code].length) delete cal.odd[code]; if (code.endsWith('01')) { const f = code.slice(0, 4) + '03'; if (r.certify[code]) { cal.certify[f] = r.certify[code]; delete cal.nocertify[f]; } else if (`${code.slice(0, 4)}-08-15` > day) { delete cal.certify[f]; cal.nocertify[f] = { since: cal.nocertify[f]?.since ?? day, url, ...(cal.odd[code]?.some((x) => x.on > t.exams[1]) && { odd: 1 }) }; } }
    if (!waitOn(cal.waits, code, t, was, day)) { cal.waits[code].source = url; continue; }
    cal.terms[code] = { ...(was?.adddrop && { adddrop: was.adddrop }), ...t, source: url, read: day }; }
  const named = Object.keys(r.terms), half = pdf && named.length > 0; if (!pdf) paged.add(year); // a PDF may be about one of the two terms
  for (const code of [year + '03', year + 1 + '01']) if (!r.terms[code] && !(pdf && paged.has(year)) && (!half || r.notes.some((n) => n.startsWith(code)))) doubt(code, url, revised);
  if (!pdf || !paged.has(year) && !half) for (const code of [year + '03', year + 1 + '01']) if (!r.terms[code] && (code === next || cal.terms[code]?.exams?.[1] >= day) && lost?.[0] !== next) lost = [code, url]; // the page is there, and the term students plan on, or one we have, cannot be read from it
}
const feed = today('calendar') ? '' : await tried(() => get(FEED)); if (feed) keepFeed(cal, readFeed(feed), FEED, day);
for (const [code, t] of Object.entries(stored)) if (sameDates(t, cal.terms[code])) cal.terms[code] = t; else log('changed:', code); // where and when a date was read first
// The list is there, and has no calendar for the year that students plan.
if (every.length && next && cal.terms[next] && !links.some((l) => l.year === yearOf(next))) lost ||= [next, LIST];
if (!lost && clash.length) lost = [clash[0][0], clash[0][2]];
for (const [code, t] of Object.entries(cal.terms)) if (doubts.has(code)) cal.terms[code] = { ...t, doubt: { since: t.doubt?.since ?? day, url: doubts.get(code) } }; else if (sure.has(code) && t.doubt) { const { doubt: _, ...x } = t; cal.terms[code] = x; } // the pages say that these dates may have changed
if (read && !lost && !missed) parts.calendar = { at: now.toISOString() };
for (const [code, t] of Object.entries(cal.terms)) if (wrong(t, code.endsWith('03') ? 'fall' : 'spring', code)) delete cal.terms[code];
for (const k of ['waits', 'torn', 'odd']) { for (const code of Object.keys(cal[k])) if (!(cal.terms[code]?.exams[1] >= day)) delete cal[k][code]; if (!Object.keys(cal[k]).length) delete cal[k]; }
cal.terms = Object.fromEntries(Object.entries(cal.terms).sort()); cal.grading = Object.fromEntries(Object.entries(cal.grading).sort());
for (const f of Object.keys(cal.nocertify)) if (!(`${f.slice(0, 4)}-08-15` > day)) delete cal.nocertify[f]; for (const k of ['certify', 'nocertify']) if (!Object.keys(cal[k]).length) delete cal[k]; await save(CAL, JSON.stringify(cal, null, 1)); log(read, 'terms read,', Object.keys(cal.terms).length, 'kept', notes.join('; '));
// ---- the rules
let rules = await json(RUL, null) ?? {}, unread = []; const answers = {};
if (!process.env.NO_RULES && !today('rules')) {
  const texts = {}; for (const [id, p] of Object.entries(PAGES)) texts[id] = (await Promise.all((p.urls ?? [p.see]).map(async (u, i) => { // what each address answered, for the alert
    const t = await tried(async () => plainText(await get(process.env.RULES_URL ? process.env.RULES_URL + id + (i ? i + 1 : '') : u))), good = t && isPage(id, t); if (!good || (id === 'bulletin' && !newestBulletin([t], rules.bulletin?.year).length)) (answers[id] ??= []).push(`${u} ${good ? 'shows an older year' : t === undefined ? 'did not answer' : 'shows something else'}`); return good && t; }))).filter(Boolean);
  texts.bulletin = newestBulletin(texts.bulletin, rules.bulletin?.year); unread = Object.keys(PAGES).filter((id) => !texts[id].length); const was = rules; rules = checkRules(texts, was, day); const year = bulletinYear(texts, rules, day) ?? was.bulletin?.year; Object.assign(rules, watchAll(texts, was, day)); if (year) rules.bulletin = { ok: 1, year }; if (!unread.length) parts.rules = { at: now.toISOString() };
  await save(RUL, JSON.stringify(rules, null, 1)); log(Object.keys(RULES).filter((id) => rules[id]?.ok).length, 'of', Object.keys(RULES).length, 'rules found');
}
if (status.terms) await save(STATUS, JSON.stringify(status, null, 1));
// ---- what the owner should know: each on its own, beside whatever the course list has to report
if (process.env.OUTCOME_FILE) {
  const out = await json(process.env.OUTCOME_FILE, null), also = [], days = (l) => l.map((d) => `${+d.slice(8)} ${new Date(d).toLocaleDateString('en-US', { month: 'long', timeZone: 'UTC' })}`).join(', '), term = (c) => `${c.endsWith('03') ? 'Fall' : 'Spring'} ${c.slice(0, 4)}`, when = (p) => (p?.at ? `on ${p.at.slice(0, 10)}` : 'never'), why = notes.length ? ` Left out: ${notes.join('; ')}.` : '', bad = Object.entries(rules).filter(([id, r]) => !r.ok && RULES[id]);
  // about: what each problem is about, the same words on every day it lasts, so that alert.mjs can tell a new one from an old one (no dates of reading, no counts)
  const tell = (cause, detail, about) => also.push({ ...say(cause, detail), about: [...new Set(about.map((x) => `${cause} ${x}`))] }), words = (s) => s.replace(/[\d,]+/g, ' ').replace(/\s+/g, ' ').trim();
  const starts = next && Date.parse(next.slice(0, 4) + (next.endsWith('03') ? '-08-25' : '-01-15')), less = Object.entries(cal.waits ?? {}).map(([c, w]) => { const was = cal.terms[c], gone = was.noClass.filter((d) => !w.dates.noClass.includes(d)); return `Since ${w.since}, ${w.source} lists fewer special days for ${term(c)} than before${gone.length ? `. Gone are the days without classes on ${days(gone)}` : ''}. The website keeps the days it had until the page has said the same for a week.`; }).concat(Object.entries(cal.torn ?? {}).map(([c, x]) => `The calendar of ${term(c)} names two days for one thing: ${x}. Neither is used.`), Object.entries(cal.nocertify ?? {}).filter(([, x]) => !x.odd).map(([f, x]) => `${x.url} gives no day in the summer of ${f.slice(0, 4)} by which the first of the two papers must be certified. The website says "about August 1" and sends students to the registrar.`));
  const more = tellAll(rules, bad.flatMap(([, r]) => r.now ?? [])); if (bad.length || more.length) tell('rules', [...bad.map(([id, r]) => tellRule(id, r)), ...more].join('\n\n'), [...bad.map(([id]) => id), ...more.map((x) => words(x).slice(0, 80))]);
  if (next && !cal.terms[next] && starts - now < 45 * 864e5) tell('calendar', `There are no dates for ${term(next)} yet. They should be at ${LIST}.${why}`, [next]);
  else if (lost) tell('calendar', `The dates of ${term(lost[0])} could not be read from ${lost[1]}.${why}`, [lost[0]]);
  else if (old(parts.calendar?.at)) tell('calendar', `The academic calendar (${LIST}) was last read ${when(parts.calendar)}.${why}`, ['list']);
  // The catalog carries the days of bidding itself (keepWindows). A week after they usually begin, they should be there.
  const sameOf = next && Object.keys(cal.enroll ?? {}).filter((c) => c < next && c.slice(4) === next.slice(4) && cal.enroll[c].bidding).sort().at(-1), usual_ = sameOf && new Date(Date.parse(cal.enroll[sameOf].bidding[0]) + (next.slice(0, 4) - sameOf.slice(0, 4)) * 365.25 * 864e5), from_ = usual_ && usual_.toISOString().slice(0, 10);
  if (from_ && !cal.enroll[next]?.bidding && +now > +usual_ + 7 * 864e5 && +now < starts) tell('bidding', `The catalog has not said when bidding for ${term(next)} is. In ${sameOf.slice(0, 4) - sameOf.endsWith('01')} it began on ${days([cal.enroll[sameOf].bidding[0]])}.`, [next]);
  if (less.length) tell('calendarLess', less.join(' '), [...Object.entries(cal.waits ?? {}).flatMap(([c, w]) => [c, ...cal.terms[c].noClass.filter((d) => !w.dates.noClass.includes(d)).map((d) => `${c} ${d}`)]), ...Object.keys(cal.torn ?? {}).map((c) => `${c} two days`), ...Object.entries(cal.nocertify ?? {}).filter(([, x]) => !x.odd).map(([f]) => `${f} certify`)]);
  const odd = Object.entries(cal.odd ?? {}).map(([c, l]) => [c, l.filter((x) => x.to >= day && !settledOn(x.since, day))]).filter(([, l]) => l.length); // a day under "compared" since then: a person has looked at them
  if (odd.length) tell('calendarOdd', odd.map(([c, l]) => `${term(c)} (${cal.terms[c].source}): ${l.map((x) => `${days(x.to > x.on ? [x.on, x.to] : [x.on]).replace(', ', ' to ')}, "${x.what}"`).join('; ')}.`).join(' '), odd.flatMap(([c, l]) => l.map((x) => `${c} ${x.on}`)));
  if (unread.length && old(parts.rules?.at)) also.push(say('rulePages', `They were last read ${when(parts.rules)}. Not readable today: ${unread.map((id) => `${PAGES[id].name} (${answers[id].join(', ')})`).join('; ')}.`));
  if (out && also.length) await writeFile(process.env.OUTCOME_FILE, JSON.stringify(out.ok && !out.cause && !out.held ? { ...out, ...also[0], also: also.slice(1) } : { ...out, also: [...(out.also ?? []), ...also] }, null, 1));
}
