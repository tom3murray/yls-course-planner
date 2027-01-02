// The dates of each term, read from the law school's own calendar, so that nobody has to type them in every year.
// Yale publishes a page for each school year, and for a later one only a PDF. Both say the day of the week beside each date: every row must agree with it.
// A term is taken only when all its dates are there and make sense. Otherwise the stored dates stay. One with fewer free days than stored has to say so for a week (waitOn).
const MONTHS = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'], DAYS = ['sun', 'mon', 'tue', 'wed', 'thu', 'fri', 'sat'];
const iso = (d) => d.toISOString().slice(0, 10), at = (y, m, d) => new Date(Date.UTC(y, m, d, 12)), plus = (d, n) => iso(new Date(Date.parse(d + 'T12:00:00Z') + n * 864e5)), dow = (d) => new Date(d + 'T12:00:00Z').getUTCDay();
const between = (a, b) => { const l = []; for (let d = a; d <= b && l.length < 40; d = plus(d, 1)) if (dow(d) % 6) l.push(d); return l; }; // weekdays only
const ROW = /^\s*(\d{1,2})\.?(?:\s*[-–]\s*(\d{1,2})\.?)?\s+([A-Za-z]{3,9})\.?\s+([A-Za-z]{3,9})\.*(?:\s*[-–]\s*([A-Za-z]{3,9})\.*)?\s*\|?\s*(.*)$/;

/** The text of a page or of `pdftotext -layout`, one row a line. */
export const plainText = (html) => html.replace(/<(script|style)\b.*?<\/\1>/gis, '').replace(/<\/(tr|p|h\d|li|div)>|<br ?\/?>/gi, '\n').replace(/<\/t[dh]>/gi, ' | ').replace(/<[^>]+>/g, '')
  .replace(/&nbsp;|&#160;/g, ' ').replace(/&#0?39;|&rsquo;|&lsquo;/g, '’').replace(/&ndash;|&#8211;/g, '–').replace(/&amp;/g, '&').replace(/[ \t\u00a0]+/g, ' ');

/** One school year, by the year it starts in -> {terms: {code: dates}, notes: [what was left out, and why], torn: {code: why its add/drop period was left out}}. */
export function readYear(text, year) {
  const rows = { fall: [], spring: [] }, notes = [], terms = {}, torn = []; let part = null, last = null;
  for (const line of text.split('\n')) {
    const head = /^\W*(?:20\d\d\W+)?(fall|spring) (?:term|20\d\d)\W*$/i.exec(line.trim()); if (head) { part = head[1].toLowerCase(); last = null; continue; }
    if (!part) continue; if (/^\W*(holidays|\*?subject to change)/i.test(line)) { part = null; continue; }
    const m = ROW.exec(line), mon = m ? MONTHS.indexOf(m[3].slice(0, 3).toLowerCase()) : -1, wd = m ? DAYS.indexOf(m[4].slice(0, 3).toLowerCase()) : -1;
    if (mon < 0 || wd < 0) { if (last) last.what += ' ' + line.replace(/\|/g, ' ').trim(); continue; }
    const y = part === 'fall' ? year : year + 1, a = at(y, mon, +m[1]), b = m[2] ? at(y, mon + (+m[2] < +m[1] ? 1 : 0), +m[2]) : a, wb = m[5] ? DAYS.indexOf(m[5].slice(0, 3).toLowerCase()) : wd;
    if (a.getUTCDay() !== wd || b.getUTCDay() !== wb) { notes.push(`${part} ${y}: "${line.replace(/\|/g, ' ').trim().slice(0, 60)}" names another day of the week`); last = null; continue; }
    rows[part].push((last = { a: iso(a), b: iso(b), what: m[6].replace(/\|/g, ' ') }));
  }
  for (const [season, list] of Object.entries(rows)) if (list.length) { const code = (season === 'fall' ? year + '03' : year + 1 + '01'), t = datesOf(list, season, (x) => torn.push([code, x])), no = wrong(t, season, code); if (no) notes.push(`${code}: ${no}`); else terms[code] = t; }
  return { terms, notes, torn: Object.fromEntries(torn.filter(([c]) => terms[c])) };
}
function datesOf(rows, season, torn = () => {}) {
  // Rows for another group ("Classes begin for LL.M. students") say nothing about J.D. students, and of two different days for one date neither is believed.
  const OTHERS = /\bLL\.? ?M|J\.? ?S\.? ?D|M\.? ?S\.? ?L|ph\.? ?d|graduate (student|program)|exchange|visiting|transfer student|orientation/i, mine = rows.filter((r) => !OTHERS.test(r.what));
  const day = (re) => { const l = [...new Set(mine.filter((r) => re.test(r.what)).map((r) => r.a))]; return l.length === 1 ? l[0] : undefined; }, resume = mine.find((r) => /classes resume/i.test(r.what))?.a, t = { start: day(/term begins|classes,? begin/i), end: day(/classes end/i), exams: [day(/exam(ination)?s? period begins/i), day(/exam(ination)?s? period ends/i)], noClass: [], swaps: [] };
  const off = new Set();
  for (const r of rows) {
    if (/no classes|classes (do|will) not meet|thanksgiving break/i.test(r.what)) between(r.a, r.b).forEach((d) => off.add(d));
    const br = /(thanksgiving|spring|fall) recess begins(?:,? (\d{1,2})(?::(\d\d))? ?p\.?m)?/i.exec(r.what);
    if (br && resume > r.a) { between(plus(r.a, 1), plus(resume, -1)).forEach((d) => off.add(d)); if (/spring/i.test(br[1]) && br[2]) t.recess = [r.a, (+br[2] % 12 + 12) * 60 + +(br[3] ?? 0)]; }
    const sw = /(?:only )?(mon|tues|wednes|thurs|fri)day classes (?:will )?meet/i.exec(r.what); if (sw) t.swaps.push([r.a, DAYS.indexOf(sw[1].slice(0, 3).toLowerCase())]);
  }
  t.noClass = [...off].filter((d) => d >= t.start && d <= t.end).sort(); t.swaps.sort();
  const days = (re) => [...new Set(mine.filter((r) => re.test(r.what)).map((r) => r.a))], a = days(/add\/drop (period )?(opens|begins)/i), b = days(/add\/drop (period )?(closes|ends)/i); // two rows that disagree: neither is believed
  for (const [l, what] of [[a, 'begins'], [b, 'ends']]) if (l.length > 1) torn(`add/drop ${what} on ${l.join(' and on ')}`); if (a.length === 1 && b.length === 1 && b[0] > a[0]) t.adddrop = [a[0], b[0]];
  return t;
}
/** Why the dates of a term cannot be right, or ''. */
export function wrong(t, season, code) {
  const y = code.slice(0, 4), days = (a, b) => Math.round((Date.parse(b) - Date.parse(a)) / 864e5), [x, z] = t.exams ?? [];
  if (!t.start || !t.end || !x || !z) return 'a date is missing'; if ([t.start, t.end, x, z].some((d) => !d.startsWith(y))) return 'a date is in another year';
  const [lo, hi] = season === 'fall' ? ['08-10', '09-15'] : ['01-04', '02-10']; if (t.start.slice(5) < lo || t.start.slice(5) > hi) return `classes would begin on ${t.start}`;
  const n = days(t.start, t.end), e = days(x, z); if (n < 75 || n > 120) return `classes would last ${n} days`; if (x <= t.end || days(t.end, x) > 21 || e < 5 || e > 21) return `exams would run from ${x} to ${z}`;
  const off = (d, n) => Array.from({ length: n }, (_, i) => plus(d, i)).every((x) => t.noClass?.includes(x)); // a fall has its Thanksgiving, a spring its week of recess
  const feast = iso(at(+y, 10, 22 + ((11 - at(+y, 10, 1).getUTCDay()) % 7))); if (season === 'fall' && t.end > feast && !off(feast, 2)) return 'there is no Thanksgiving break'; if (season === 'spring' && !t.noClass?.some((d) => dow(d) === 1 && off(d, 5))) return 'there is no spring recess';
  if (t.noClass.length > 12) return `${t.noClass.length} days without classes`; if (t.adddrop && (Math.abs(days(t.start, t.adddrop[0])) > 10 || days(...t.adddrop) > 21)) return 'the add/drop period does not fit';
  return '';
}
/** The registrar's feed of coming dates -> {grading: {code: last day to change how a class is graded}, terms: {code: whatever dates of the term it still lists}}. It drops what is past, so a term in it is often incomplete. */
export function readFeed(ics) {
  const grading = {}, rows = {}, terms = {}; for (const ev of ics.replace(/\r?\n[ \t]/g, '').split('BEGIN:VEVENT').slice(1)) {
    const d = /DTSTART[^:]*:(\d{4})(\d\d)(\d\d)/.exec(ev), e = /DTEND[^:]*:(\d{4})(\d\d)(\d\d)/.exec(ev), what = (/SUMMARY[^:]*:(.*)/.exec(ev)?.[1] ?? '').replace(/\\([,;])/g, '$1').trim(); if (!d) continue;
    const m = +d[2], code = m >= 8 ? d[1] + '03' : m <= 5 ? d[1] + '01' : null, a = d.slice(1).join('-'), b = e ? e.slice(1).join('-') : a; if (!code) continue;
    if (/last day to change grading mode/i.test(what)) grading[code] = a; else (rows[code] ??= []).push({ a, b: b < a ? a : b, what });
  }
  for (const [code, l] of Object.entries(rows)) { const t = datesOf(l.sort((x, y) => (x.a < y.a ? -1 : 1)), code.endsWith('03') ? 'fall' : 'spring'); terms[code] = t; }
  return { grading, terms };
}
/** The same dates, wherever and whenever they were read? */
export const sameDates = (a, b) => { const bare = (x) => JSON.stringify(Object.entries(x ?? {}).filter(([k]) => !['source', 'read'].includes(k)).sort()); return bare(a) === bare(b); };
/** Does one term say less than the other: fewer days without classes, or fewer days on which another weekday's classes meet? */
export const saysLess = (t, was) => t.noClass.length < (was?.noClass?.length ?? 0) || t.swaps.length < (was?.swaps?.length ?? 0);
/** A page that suddenly lists fewer free days is more often reworded than right. The stored dates stay until it has said the same for a week. waits: {code: {since, dates}}, kept in the stored calendar. -> take the new dates now? */
export function waitOn(waits, code, t, was, day) {
  if (!saysLess(t, was)) { delete waits[code]; return true; }
  if (!sameDates(waits[code]?.dates, t)) waits[code] = { since: day, dates: t }; if (gap(waits[code].since, day) < 7) return false; delete waits[code]; return true;
}
/** Is this the calendar of that school year, and no error page or sign-in page? */
export const isCalendar = (text, year) => text.length > 500 && new RegExp(`${year}\\s*[-–—/]\\s*(?:20)?${String(year + 1).slice(2)}`).test(text) && /academic calendar/i.test(text) && /(?:fall|spring) (?:term|20\d\d)/i.test(text);
/** Lays what the feed still says over the stored dates of its terms, where the result makes sense. Days without classes count only from a feed that begins before the term does. -> the codes that changed */
export function keepFeed(cal, { grading, terms }, source, day) {
  const out = []; for (const [code, t] of Object.entries(terms)) {
    const was = cal.terms[code], whole = t.start && t.end, next = { ...was, ...(t.start && { start: t.start }), ...(t.end && { end: t.end }), exams: [t.exams[0] ?? was?.exams?.[0], t.exams[1] ?? was?.exams?.[1]], ...(t.adddrop && { adddrop: t.adddrop }), ...((!was || (whole && !saysLess(t, was))) && { noClass: t.noClass, swaps: t.swaps }), ...(t.recess && { recess: t.recess }) };
    if ((!was && !whole) || wrong(next, code.endsWith('03') ? 'fall' : 'spring', code) || sameDates(next, was)) continue;
    cal.terms[code] = { ...next, source, read: day }; out.push(code);
  }
  for (const [code, d] of Object.entries(grading)) { const t = cal.terms[code]; if (!t || (d > t.start && d < t.end)) cal.grading[code] = d; }
  return out;
}
/** Links to the calendars on the page that lists them -> [{year, url, pdf}], pages before PDFs. */
export function calendarLinks(html, base) {
  const out = []; for (const [, href] of html.matchAll(/href="([^"]+)"/g)) { const m = /(20\d\d)-(20\d\d)-academic-calendar/.exec(href) ?? /(\d\d)-(\d\d)_?calendar[^/]*\.pdf/i.exec(href); if (!m) continue;
    const year = m[1].length === 2 ? 2000 + +m[1] : +m[1]; if (+m[2] % 100 !== (year + 1) % 100) continue; const url = new URL(href, base).href; if (!out.some((x) => x.url === url)) out.push({ year, url, pdf: /\.pdf$/i.test(href) }); }
  return out.sort((a, b) => a.pdf - b.pdf || a.year - b.year);
}

// ---- bidding and add/drop, as the catalog itself enforces them
const zoned = (s) => (/(z|[+-]\d\d:?\d\d)$/i.test(s) ? new Date(s) : null);
/** A moment of the catalog -> the day at Yale, or undefined. end: midnight belongs to the day before. */
function dayAt(v, end) {
  const s = String(v ?? ''); if (!/^20\d\d-\d\d-\d\d[T ]\d\d:\d\d/.test(s)) return undefined; const z = zoned(s);
  if (z) return Number.isNaN(+z) ? undefined : new Date(+z - (end ? 6e4 : 0)).toLocaleDateString('en-CA', { timeZone: 'America/New_York' });
  return end && /^.{10}[T ]00:00/.test(s) ? plus(s.slice(0, 10), -1) : s.slice(0, 10);
}
/** The settings of the active term, which every class of an answer carries whatever term was asked for: [{id: the term's number in the menu, bidding: [first, last day], adddrop: [first, last day]}]. */
export function windowsIn(rows) {
  const out = new Map(); (function walk(x, deep) {
    if (!x || typeof x !== 'object' || deep > 6) return;
    if ('BidOpeningTime' in x || 'EnrollmentStartDatetime' in x) { const w = { id: String(x.TermId ?? x.Id ?? ''), bidding: [dayAt(x.BidOpeningTime), dayAt(x.BidClosingTime, true)], adddrop: [dayAt(x.EnrollmentStartDatetime), dayAt(x.EnrollmentEndDatetime, true)] }; out.set(JSON.stringify(w), w); return; }
    for (const v of Object.values(x)) walk(v, deep + 1);
  })(rows.slice(0, 3).concat(rows.slice(-1)), 0); return [...out.values()];
}
const gap = (a, b) => Math.round((Date.parse(b) - Date.parse(a)) / 864e5);
/** Can these be the days of this term? Every range is wide: a test day or another year's date falls outside, a year in which Yale is early or late does not. */
export function soundWindow(code, { bidding, adddrop } = {}, term) {
  const y = +code.slice(0, 4), fall = code.endsWith('03'), ok = (r, lo, hi, most) => r?.[0] >= lo && r[1] <= hi && gap(...r) >= 1 && gap(...r) <= most, out = {};
  if (ok(adddrop, fall ? `${y}-08-01` : `${y}-01-02`, fall ? `${y}-10-10` : `${y}-02-28`, 30) && !(term?.start && Math.abs(gap(term.start, adddrop[0])) > 14)) out.adddrop = adddrop;
  if (ok(bidding, fall ? `${y}-04-01` : `${y - 1}-09-01`, fall ? `${y}-08-31` : `${y}-01-15`, 35) && !(term?.start && bidding[1] >= term.start) && !(out.adddrop && bidding[1] >= out.adddrop[0])) out.bidding = bidding;
  return out;
}
/** Writes what the catalog said into the stored calendar. What is missing or cannot be right leaves the stored days alone. terms: the catalog's menu. -> did anything change? */
export function keepWindows(cal, windows, terms, day, source) {
  const by = new Map(); for (const w of windows) { const t = terms.find((x) => x.id === w.id)?.code; if (t && !t.endsWith('02')) by.set(t, [...(by.get(t) ?? []), w]); }
  let changed = false; for (const [t, l] of by) {
    if (l.length > 1) continue; // two answers at once: neither is believed
    const was = (cal.enroll ??= {})[t], now = soundWindow(t, l[0], cal.terms?.[t]); if (!now.bidding && !now.adddrop) continue;
    const next = { ...(was?.bidding && { bidding: was.bidding }), ...(was?.adddrop && { adddrop: was.adddrop }), ...now }; if (next.bidding && next.adddrop && next.bidding[1] >= next.adddrop[0]) continue;
    if (['bidding', 'adddrop'].every((k) => JSON.stringify(next[k]) === JSON.stringify(was?.[k]))) continue;
    cal.enroll[t] = { ...(next.bidding && { bidding: next.bidding }), ...(next.adddrop && { adddrop: next.adddrop }), source, read: day }; changed = true;
  }
  if (changed) cal.enroll = Object.fromEntries(Object.entries(cal.enroll).sort()); return changed;
}
