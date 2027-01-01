// The dates of each term, read from the law school's own calendar, so that nobody has to type them in every year.
// Yale publishes a page for each school year, and for a later one only a PDF. Both say the day of the week beside each date: every row must agree with it.
// A term is taken only when all its dates are there and make sense. Otherwise the stored dates stay.
const MONTHS = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'], DAYS = ['sun', 'mon', 'tue', 'wed', 'thu', 'fri', 'sat'];
const iso = (d) => d.toISOString().slice(0, 10), at = (y, m, d) => new Date(Date.UTC(y, m, d, 12)), plus = (d, n) => iso(new Date(Date.parse(d + 'T12:00:00Z') + n * 864e5)), dow = (d) => new Date(d + 'T12:00:00Z').getUTCDay();
const between = (a, b) => { const l = []; for (let d = a; d <= b && l.length < 40; d = plus(d, 1)) if (dow(d) % 6) l.push(d); return l; }; // weekdays only
const ROW = /^\s*(\d{1,2})\.?(?:\s*[-–]\s*(\d{1,2})\.?)?\s+([A-Za-z]{3,9})\.?\s+([A-Za-z]{3,9})\.*(?:\s*[-–]\s*([A-Za-z]{3,9})\.*)?\s*\|?\s*(.*)$/;

/** The text of a page or of `pdftotext -layout`, one row a line. */
export const plainText = (html) => html.replace(/<(script|style)\b.*?<\/\1>/gis, '').replace(/<\/(tr|p|h\d|li|div)>|<br ?\/?>/gi, '\n').replace(/<\/t[dh]>/gi, ' | ').replace(/<[^>]+>/g, '')
  .replace(/&nbsp;|&#160;/g, ' ').replace(/&#0?39;|&rsquo;|&lsquo;/g, '’').replace(/&ndash;|&#8211;/g, '–').replace(/&amp;/g, '&').replace(/[ \t\u00a0]+/g, ' ');

/** One school year, by the year it starts in -> {terms: {code: dates}, notes: [what was left out, and why]}. */
export function readYear(text, year) {
  const rows = { fall: [], spring: [] }, notes = [], terms = {}; let part = null, last = null;
  for (const line of text.split('\n')) {
    const head = /^\W*(?:20\d\d\W+)?(fall|spring) (?:term|20\d\d)\W*$/i.exec(line.trim()); if (head) { part = head[1].toLowerCase(); last = null; continue; }
    if (!part) continue; if (/^\W*(holidays|\*?subject to change)/i.test(line)) { part = null; continue; }
    const m = ROW.exec(line), mon = m ? MONTHS.indexOf(m[3].slice(0, 3).toLowerCase()) : -1, wd = m ? DAYS.indexOf(m[4].slice(0, 3).toLowerCase()) : -1;
    if (mon < 0 || wd < 0) { if (last) last.what += ' ' + line.replace(/\|/g, ' ').trim(); continue; }
    const y = part === 'fall' ? year : year + 1, a = at(y, mon, +m[1]), b = m[2] ? at(y, mon + (+m[2] < +m[1] ? 1 : 0), +m[2]) : a, wb = m[5] ? DAYS.indexOf(m[5].slice(0, 3).toLowerCase()) : wd;
    if (a.getUTCDay() !== wd || b.getUTCDay() !== wb) { notes.push(`${part} ${y}: "${line.replace(/\|/g, ' ').trim().slice(0, 60)}" names another day of the week`); last = null; continue; }
    rows[part].push((last = { a: iso(a), b: iso(b), what: m[6].replace(/\|/g, ' ') }));
  }
  for (const [season, list] of Object.entries(rows)) if (list.length) { const code = (season === 'fall' ? year + '03' : year + 1 + '01'), t = datesOf(list, season), no = wrong(t, season, code); if (no) notes.push(`${code}: ${no}`); else terms[code] = t; }
  return { terms, notes };
}
function datesOf(rows, season) {
  const find = (re) => rows.find((r) => re.test(r.what)), day = (re) => find(re)?.a, resume = rows.find((r) => /classes resume/i.test(r.what))?.a, t = { start: day(/term begins|classes,? begin/i), end: day(/classes end/i), exams: [day(/exam(ination)?s? period begins/i), day(/exam(ination)?s? period ends/i)], noClass: [], swaps: [] };
  const off = new Set();
  for (const r of rows) {
    if (/no classes|classes (do|will) not meet|thanksgiving break/i.test(r.what)) between(r.a, r.b).forEach((d) => off.add(d));
    const br = /(thanksgiving|spring|fall) recess begins(?:,? (\d{1,2})(?::(\d\d))? ?p\.?m)?/i.exec(r.what);
    if (br && resume > r.a) { between(plus(r.a, 1), plus(resume, -1)).forEach((d) => off.add(d)); if (/spring/i.test(br[1]) && br[2]) t.recess = [r.a, (+br[2] % 12 + 12) * 60 + +(br[3] ?? 0)]; }
    const sw = /(?:only )?(mon|tues|wednes|thurs|fri)day classes (?:will )?meet/i.exec(r.what); if (sw) t.swaps.push([r.a, DAYS.indexOf(sw[1].slice(0, 3).toLowerCase())]);
  }
  t.noClass = [...off].filter((d) => d >= t.start && d <= t.end).sort(); t.swaps.sort();
  const a = day(/add\/drop (period )?(opens|begins)/i), b = day(/add\/drop (period )?(closes|ends)/i); if (a && b > a) t.adddrop = [a, b];
  return t;
}
/** Why the dates of a term cannot be right, or ''. */
export function wrong(t, season, code) {
  const y = code.slice(0, 4), days = (a, b) => Math.round((Date.parse(b) - Date.parse(a)) / 864e5), [x, z] = t.exams ?? [];
  if (!t.start || !t.end || !x || !z) return 'a date is missing'; if ([t.start, t.end, x, z].some((d) => !d.startsWith(y))) return 'a date is in another year';
  const [lo, hi] = season === 'fall' ? ['08-10', '09-15'] : ['01-04', '02-10']; if (t.start.slice(5) < lo || t.start.slice(5) > hi) return `classes would begin on ${t.start}`;
  const n = days(t.start, t.end), e = days(x, z); if (n < 75 || n > 120) return `classes would last ${n} days`; if (x <= t.end || days(t.end, x) > 21 || e < 5 || e > 21) return `exams would run from ${x} to ${z}`;
  if (t.noClass.length > 12) return `${t.noClass.length} days without classes`; if (t.adddrop && (Math.abs(days(t.start, t.adddrop[0])) > 10 || days(...t.adddrop) > 21)) return 'the add/drop period does not fit';
  return '';
}
/** The registrar's feed of coming dates: the last day to change how a class is graded, for each term. */
export function readFeed(ics) {
  const out = {}; for (const ev of ics.replace(/\r?\n[ \t]/g, '').split('BEGIN:VEVENT').slice(1)) {
    const d = /DTSTART[^:]*:(\d{4})(\d\d)(\d\d)/.exec(ev), what = /SUMMARY[^:]*:(.*)/.exec(ev)?.[1] ?? ''; if (!d || !/last day to change grading mode/i.test(what)) continue;
    const m = +d[2]; if (m >= 9 && m <= 12) out[d[1] + '03'] = `${d[1]}-${d[2]}-${d[3]}`; else if (m >= 1 && m <= 5) out[d[1] + '01'] = `${d[1]}-${d[2]}-${d[3]}`;
  } return out;
}
/** Links to the calendars on the page that lists them -> [{year, url, pdf}], pages before PDFs. */
export function calendarLinks(html, base) {
  const out = []; for (const [, href] of html.matchAll(/href="([^"]+)"/g)) { const m = /(20\d\d)-(20\d\d)-academic-calendar/.exec(href) ?? /(\d\d)-(\d\d)_?calendar[^/]*\.pdf/i.exec(href); if (!m) continue;
    const year = m[1].length === 2 ? 2000 + +m[1] : +m[1]; if (+m[2] % 100 !== (year + 1) % 100) continue; const url = new URL(href, base).href; if (!out.some((x) => x.url === url)) out.push({ year, url, pdf: /\.pdf$/i.test(href) }); }
  return out.sort((a, b) => a.pdf - b.pdf || a.year - b.year);
}
