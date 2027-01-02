// The dates of each term, read from the law school's own calendar, so that nobody has to type them in every year.
// Yale publishes a page for each school year, and for a later one only a PDF. Both say the day of the week beside each date: every row must agree with it.
// Every row between the first and the last day of class is understood (dayrow.mjs) or handed on in its own words (`odd`). None is passed over in silence.
// A term is taken only when all its dates are there and make sense. Otherwise the stored dates stay. One with fewer free days than stored has to say so for a week (waitOn).
import { certifyDay, OTHERS, readRow } from './dayrow.mjs';
const MONTHS = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'], DAYS = ['sun', 'mon', 'tue', 'wed', 'thu', 'fri', 'sat'];
const iso = (d) => d.toISOString().slice(0, 10), at = (y, m, d) => new Date(Date.UTC(y, m, d, 12)), plus = (d, n) => iso(new Date(Date.parse(d + 'T12:00:00Z') + n * 864e5)), dow = (d) => new Date(d + 'T12:00:00Z').getUTCDay();
const between = (a, b) => { const l = []; for (let d = a; d <= b && l.length < 40; d = plus(d, 1)) if (dow(d) % 6) l.push(d); return l; }; // weekdays only
const ROW = /^\s*(\d{1,2})\.?(?:\s*[-–]\s*(\d{1,2})\.?)?\s+([A-Za-z]{3,9})\.?\s+([A-Za-z]{3,9})\.*(?:\s*[-–]\s*([A-Za-z]{3,9})\.*)?\s*\|?\s*(.*)$/;
// A date in another shape: without its weekday ("12-13 Nov. | Fall Break"), or one this reader cannot take apart ("Nov. 12", "30 Nov.-1 Dec.").
const MON = '(jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*(?![a-z])', BARE = new RegExp(String.raw`^\s*(\d{1,2})\.?(?:\s*[-–]\s*(\d{1,2})\.?)?\s+${MON}(?!\.?\s*[-–\d])\.?[\s|]*(.*)$`, 'i'), DATED = new RegExp(String.raw`^\W*(?:(?:sun|mon|tue|wed|thu|fri|sat)[a-z]*\W+)?(?:(\d{1,2})[^a-z\d]*${MON}|${MON}[^a-z\d]*(\d{1,2})(?!\d))`, 'i');

/** What is crossed out or hidden is not so. The text of a page or of `pdftotext -layout`, one row a line. */
export const plainText = (html) => html.replace(/<!--.*?-->|<(script|style|template)\b.*?<\/\1>/gis, '').replace(/<(s|del|strike)\b[^>]*>.*?<\/\1>|<(\w+)\b[^>]*(?:line-through|display:\s*none|visibility:\s*hidden|\shidden(?=[\s>=]))[^>]*>.*?<\/\2>/gis, ' ').replace(/<\/(tr|p|h\d|li|div)>|<br ?\/?>/gi, '\n').replace(/<\/t[dh]>/gi, ' | ').replace(/<[^>]+>/g, '')
  .replace(/&nbsp;|&#160;/g, ' ').replace(/&#0?39;|&rsquo;|&lsquo;/g, '’').replace(/&ndash;/g, '–').replace(/&mdash;/g, '—').replace(/&#(?:x([\da-f]{1,5})|(\d{1,6}));/gi, (x, h, d) => { const n = h ? parseInt(h, 16) : +d; return n > 31 && n < 0x110000 ? String.fromCodePoint(n) : ' '; }).replace(/&amp;/g, '&').replace(/[ \t\u00a0]+/g, ' ');

// Other ways to write the date of a row: "Mon., Sept. 1", "September 1 (Mon.)", "26 to 28 Nov. | Wed. to Fri.", "1st Sept. Mon.". All become "26-28 Nov Wed-Fri | ...", and the day of the week must still agree.
const W_ = String.raw`((?:sun|mon|tue|wed|thu|fri|sat)[a-z]*)\.*(?!\s+(?:class|schedule))`, M_ = String.raw`((?:jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*)\.?`, D_ = String.raw`(\d{1,2})(?:st|nd|rd|th)?\.?(?!\d|:)`, TO = String.raw`\s*(?:[-–—]|to|through)\s*`, BOTH = String.raw`(?:${TO}|\s*(?:,|&|\band\b)\s*)`, Y_ = String.raw`(?:,?\s*20\d\d)?`, GAP = String.raw`[\s,|(]*`, END = String.raw`[\s,|):]+(.*)$`;
const STYLES = [ // [form, where its day, last day, month, weekday and last weekday are]
  [`${W_}(?:${BOTH}${W_})?${GAP}${M_}\\s*${D_}(?:${TO}(?:${M_}\\s*)?${D_})?${Y_}${END}`, [4, 6, 3, 1, 2, 7]],
  [`${M_}\\s*${D_}(?:${TO}(?:${M_}\\s*)?${D_})?${Y_}${GAP}${W_}(?:${BOTH}${W_})?${END}`, [2, 4, 1, 5, 6, 7]],
  [`${D_}(?:${TO}${D_})?${GAP}${M_}${Y_}${GAP}${W_}(?:${BOTH}${W_})?${END}`, [1, 2, 3, 4, 5, 6]],
].map(([s, at]) => [new RegExp(String.raw`^[\s|*]*` + s, 'i'), at]);
// Two days in a row, "Oct. 12, 13", are a range. Of "Oct. 12 and 14" nothing is guessed: that row is reported.
const inRow = (line) => line.replace(/(?<![\d:,])(\d{1,2})(?:st|nd|rd|th)?(?:\s*,\s*(?:and\s+)?|\s+and\s+|\s*&\s*)(\d{1,2})(?:st|nd|rd|th)?(?![\d:]|\s*[ap]\.?m)/i, (x, a, b) => (+b === +a + 1 ? `${a}-${b}` : x));
const styled = (raw) => { const cut = raw.search(/\|/), line = cut < 0 ? inRow(raw) : raw.slice(0, cut).trim() ? inRow(raw.slice(0, cut)) + raw.slice(cut) : raw; const r = ROW.exec(line); if (r && MONTHS.includes(r[3].slice(0, 3).toLowerCase()) && DAYS.includes(r[4].slice(0, 3).toLowerCase())) return line; for (const [re, [a, b, m, v, w, r]] of STYLES) { const x = re.exec(line); if (x && /^\W*(?:and\b\W*)?\d{1,2}\b(?!:|\s*[ap]\.?m)/i.test(x[r])) return line; if (x) return `${x[a]}${x[b] ? '-' + x[b] : ''} ${x[m]} ${x[v]}${x[w] ? '-' + x[w] : ''} | ${x[r]}`; } return line; };

/** One school year, by the year it starts in -> {terms: {code: dates}, notes: [what was left out, and why], torn: {code: why its add/drop period was left out}, odd: {code: [{on, to, what}], rows whose meaning for classes is not clear}, certify: {code of the spring: the day the first paper must be certified}}. */
export function readYear(text, year) {
  const rows = { fall: [], spring: [] }, lost = { fall: [], spring: [] }, odd = {}, certify = {}, notes = [], terms = {}, torn = []; let part = null, last = null;
  for (const line of text.split('\n').map(styled)) {
    const head = /^\W*(?:20\d\d\W+)?(fall|spring)(?: (?:term|semester|calendar|20\d\d)\b\W*){1,3}$/i.exec(line.trim()); if (head) { part = head[1].toLowerCase(); last = null; continue; }
    if (!part) continue; if (/^\W*(holidays|\*?subject to change)/i.test(line)) { part = null; continue; }
    const m = ROW.exec(line), mon = m ? MONTHS.indexOf(m[3].slice(0, 3).toLowerCase()) : -1, wd = m ? DAYS.indexOf(m[4].slice(0, 3).toLowerCase()) : -1;
    const y = part === 'fall' ? year : year + 1, said = line.replace(/\|/g, ' ').trim(), set = (a, b = a) => lost[part].push((last = { a, b, what: said }));
    if (mon < 0 || wd < 0) {
      const s = BARE.exec(line), d = DATED.exec(line), num = (w) => MONTHS.indexOf(w.slice(0, 3).toLowerCase());
      if (s) { const k = num(s[3]), a = iso(at(y, k, +s[1])); rows[part].push((last = { a, b: s[2] ? iso(at(y, k + (+s[2] < +s[1] ? 1 : 0), +s[2])) : a, what: s[4].replace(/\|/g, ' '), bare: 1 })); }
      else if (d) set(iso(at(y, num(d[2] ?? d[3]), +(d[1] ?? d[4])))); else if (last && line.trim().split(/\||\s{4,}/).filter((x) => x.trim()).length > 1) set(last.a); // something else stands where the date should: a row of its own, after the last one
      else if (last) last.what += ' ' + said; continue;
    }
    const a = at(y, mon, +m[1]), b = m[2] ? at(y, mon + (+m[2] < +m[1] ? 1 : 0), +m[2]) : a, wb = m[5] ? DAYS.indexOf(m[5].slice(0, 3).toLowerCase()) : b - a < 7 * 864e5 && b.getUTCDay() % 6 ? b.getUTCDay() : wd; // of two days, one may be named
    if (a.getUTCDay() !== wd || b.getUTCDay() !== wb) { notes.push(`${part} ${y}: "${line.replace(/\|/g, ' ').trim().slice(0, 60)}" names another day of the week`); set(iso(a), iso(b)); continue; }
    rows[part].push((last = { a: iso(a), b: iso(b), what: m[6].replace(/\|/g, ' ') }));
  }
  for (const [season, list] of Object.entries(rows)) if (list.length) { const code = (season === 'fall' ? year + '03' : year + 1 + '01'), un = [], t = datesOf(list, season, (x) => torn.push([code, x]), un);
    // A spring without a recess, as in 2021: only when no row speaks of one and every row was understood. It is reported (`odd`), and waits a week where a recess is stored.
    if (season === 'spring' && t.start && ![...un, ...lost.spring].some((r) => r.a <= t.end && r.b >= t.start) && !list.some((r) => /recess|break|vacation|resume/i.test(r.what)) && wrong(t, season, code) === 'there is no spring recess') { t.norecess = 1; un.push({ a: t.start, b: t.end, what: 'No spring recess is listed' }); }
    const no = wrong(t, season, code); if (no) notes.push(`${code}: ${no}`); else {
    terms[code] = t; const c = season === 'spring' ? certifyDay(list, lost.spring) : { odd: [] }, l = [...new Set([...[...un, ...lost[season]].filter((r) => r.a <= t.end && r.b >= t.start), ...c.odd])]; if (c.day) certify[code] = c.day;
    if (l.length) odd[code] = l.sort((x, y) => (x.a < y.a ? -1 : 1)).map((r) => ({ on: r.a, to: r.b, what: r.what.replace(/\s+/g, ' ').trim().slice(0, 200) })); } }
  return { terms, notes, odd, certify, torn: Object.fromEntries(torn.filter(([c]) => terms[c])) };
}
/** odd: takes the rows that were not understood. */
function datesOf(rows, season, torn = () => {}, odd = []) {
  // Rows for another group ("Classes begin for LL.M. students") say nothing about J.D. students, and of two different days for one date neither is believed. A row without its weekday can give a free day, and no date of the term.
  const mine = rows.filter((r) => !r.bare && !OTHERS.test(r.what));
  const day = (re) => { const l = [...new Set(mine.filter((r) => re.test(r.what)).map((r) => r.a))]; return l.length === 1 ? l[0] : undefined; }, t = { start: day(/term begins|classes,? begin|first day of class(?:es)?\b/i), end: day(/classes end|last day of class(?:es)?\b/i), exams: [day(/exam(ination)?s? (period )?(begins?|starts?)\b/i), day(/exam(ination)?s? (period )?ends?\b/i)], noClass: [], swaps: [] };
  const off = new Set(), all = rows.map((r) => ({ r, ...readRow(r.what) })), weekday = (d) => { do d = plus(d, -1); while (!(dow(d) % 6)); return d; };
  for (const x of all) {
    const { r } = x; if (x.off) between(r.a, r.b).forEach((d) => off.add(d));
    if (x.swap) { if (r.a === r.b) t.swaps.push([r.a, x.swap]); else x.unsure = true; }
    if (x.leaves) { const back = mine.find((y) => y.a > r.a && /classes,? resume/i.test(y.what))?.a; if (back && back <= plus(r.a, 12)) between(plus(r.a, 1), plus(back, -1)).forEach((d) => off.add(d)); else x.unsure = true; if (x.leaves.name === 'spring' && back && x.leaves.at) t.recess = [r.a, x.leaves.at]; }
  }
  for (const x of all) if (x.unsure || (x.ends && !off.has(x.r.a) && !off.has(weekday(x.r.a))) || (x.swap && off.has(x.r.a))) odd.push(x.r); // classes resume after a break that no row told of
  t.noClass = [...off].filter((d) => d >= t.start && d <= t.end).sort(); t.swaps.sort();
  const days = (re) => [...new Set(mine.filter((r) => re.test(r.what)).map((r) => r.a))], a = days(/add[\/ -]drop (period )?(opens|begins)/i), b = days(/add[\/ -]drop (period )?(closes|ends)/i); // two rows that disagree: neither is believed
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
  const feast = iso(at(+y, 10, 22 + ((11 - at(+y, 10, 1).getUTCDay()) % 7))); if (season === 'fall' && t.end > feast && !off(feast, 2)) return 'there is no Thanksgiving break'; if (season === 'spring' && !t.norecess && !t.noClass?.some((d) => dow(d) === 1 && off(d, 5))) return 'there is no spring recess';
  if (t.noClass.length > 12) return `${t.noClass.length} days without classes`; if (t.adddrop && (Math.abs(days(t.start, t.adddrop[0])) > 10 || days(...t.adddrop) > 21)) return 'the add/drop period does not fit';
  return '';
}
/** The registrar's feed of coming dates -> {grading: {code: last day to change how a class is graded}, terms: {code: whatever dates of the term it still lists}}. It drops what is past, so a term in it is often incomplete. */
export function readFeed(ics) {
  const grading = {}, rows = {}, terms = {}; for (const ev of ics.replace(/\r?\n[ \t]/g, '').split('BEGIN:VEVENT').slice(1)) {
    const what = (/^SUMMARY[^:\r\n]*:(.*)/m.exec(ev)?.[1] ?? '').replace(/\\([,;])/g, '$1').trim(); if (/^STATUS:\s*CANCELL?ED/mi.test(ev) || /^\W*(cancell?ed|postponed)\b/i.test(what)) continue;
    const time = (k) => { const x = new RegExp(`^${k}[^:\\r\\n]*:(\\d{4})(\\d\\d)(\\d\\d)(?:T(\\d\\d)(\\d\\d)\\d\\d(Z)?)?`, 'm').exec(ev); if (!x) return null; if (!x[6]) return x; // the time of another zone may be another day at Yale
      const [y, mo, da, h, mi] = new Date(Date.UTC(+x[1], x[2] - 1, +x[3], +x[4], +x[5])).toLocaleString('sv-SE', { timeZone: 'America/New_York' }).split(/\D/); return ['', y, mo, da, h, mi]; };
    const d = time('DTSTART'), e = time('DTEND'); if (!d) continue;
    const m = +d[2], code = m >= 8 ? d[1] + '03' : m <= 5 ? d[1] + '01' : null, a = d.slice(1, 4).join('-'), to = e?.slice(1, 4).join('-'), b = !to ? a : +(e[4] ?? 0) || +(e[5] ?? 0) ? to : plus(to, -1); if (!code) continue;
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
/**
 * Links to the calendars on the page that lists them -> [{year, url, pdf, revised?}], pages before PDFs and a revised PDF last. The year comes from the
 * address or the words of the link, in any form. known: an address we already read from, whatever else its link says now: "27-28calendar.pdf", "2021-22_academic_calendar_spring_revised.pdf", "Fall 2026–Spring 2027 Calendar".
 */
export function calendarLinks(html, base, known = () => false) {
  const out = [], pair = (s) => { for (const [, a, b] of s.matchAll(/(?<!\d)(?:20)?(\d\d)(?:\s*[-_–—/]\s*|\s*[-–—]?\s*(?:spring|to|and)\s+)(?:20)?(\d\d)(?!\d)/gi)) if (+b === (+a + 1) % 100) return 2000 + +a; return null; };
  for (const [, tag, inner] of html.matchAll(/<a\b([^>]*)>(.*?)(?:<\/a>|$)/gis)) {
    const href = /\bhref\s*=\s*["']([^"']+)["']/i.exec(tag)?.[1]?.replace(/&amp;/g, '&'); if (!href || /^(mailto|tel|#|javascript)/i.test(href)) continue; let url; try { url = new URL(href, base); } catch { continue; }
    const name = decodeURIComponent(url.pathname.replace(/%(?![\da-f]{2})/gi, '%25')).split('/').filter(Boolean).at(-1) ?? '', text = inner.replace(/<[^>]+>|&nbsp;/g, ' ').replace(/&ndash;/g, '–').replace(/\s+/g, ' ').trim(), both = `${name} ${text}`.replace(/_/g, ' ');
    if (!/calendar/i.test(both) || !known(url.href) && /\b(ll\.?m|j\.?s\.?d|m\.?s\.?l|ph\.?d|visiting|holidays?|religious|events?|bid(ding)?|college|undergraduate|university|graduate|clinics?|exam(ination)?s?|employment|interview|moot)\b|-(llm|jsd|msl)\b/i.test(both.replace(/-/g, ' ') + ' ' + name)) continue;
    const year = pair(name) ?? pair(text), pdf = /\.pdf$/i.test(url.pathname); if (!year || out.some((x) => x.url === url.href)) continue;
    out.push({ year, url: url.href, pdf, ...(/revis|updat|amend|correct/i.test(both) ? { revised: 1 } : {}), copy: !pdf && /calendar-\d+$/i.test(name) });
  }
  // A copy of a page ("-0") counts only where there is no other.
  return out.filter((x) => !x.copy || !out.some((y) => y.year === x.year && !y.copy && !y.pdf)).map(({ copy, ...x }) => x).sort((a, b) => a.pdf - b.pdf || a.year - b.year || (a.revised ?? 0) - (b.revised ?? 0));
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
