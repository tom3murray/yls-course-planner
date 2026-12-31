// Calendar (.ics) export. Pure functions; safe in Node tests.
const BULLETIN = 'https://law.yale.edu/sites/default/files/area/department/academic-affairs/documents/';
// Official YLS calendar. noClass: weekdays with no classes. swaps: [date, weekday whose classes meet]. recess: evening it starts.
export const TERM_DATES = {
  '202603': { start: '2026-08-25', end: '2026-12-01', noClass: ['2026-09-07', '2026-10-12', '2026-11-03', '2026-11-25', '2026-11-26', '2026-11-27'], swaps: [['2026-09-04', 1], ['2026-12-01', 5]], source: BULLETIN + '26-27calendar.pdf' },
  '202701': { start: '2027-01-19', end: '2027-04-26', noClass: ['2027-03-15', '2027-03-16', '2027-03-17', '2027-03-18', '2027-03-19'], swaps: [], recess: ['2027-03-12', 1080], source: BULLETIN + '26-27calendar.pdf' },
  '202703': { start: '2027-08-25', end: '2027-11-30', noClass: ['2027-09-06', '2027-10-11', '2027-11-24', '2027-11-25', '2027-11-26'], swaps: [['2027-09-03', 1], ['2027-11-30', 5]], source: BULLETIN + '27-28calendar.pdf' },
  '202801': { start: '2028-01-18', end: '2028-04-24', noClass: ['2028-03-13', '2028-03-14', '2028-03-15', '2028-03-16', '2028-03-17'], swaps: [], recess: ['2028-03-10', 1080], source: BULLETIN + '27-28calendar.pdf' },
};
const DAY = 86400000, BY = ['', 'MO', 'TU', 'WE', 'TH', 'FR', 'SA', 'SU'];
const utc = (iso) => Date.parse(iso + 'T00:00:00Z');
const ymd = (ms) => new Date(ms).toISOString().slice(0, 10).replace(/-/g, '');
const weekday = (ms) => new Date(ms).getUTCDay() || 7;
const hms = (min) => String(Math.floor(min / 60)).padStart(2, '0') + String(min % 60).padStart(2, '0') + '00';
export const isoDate = (s) => /^\d{4}-\d\d-\d\d$/.test(s) && !Number.isNaN(utc(s));

export const escapeText = (s) => String(s).replace(/\\/g, '\\\\').replace(/;/g, '\\;').replace(/,/g, '\\,').replace(/\r\n|\r|\n/g, '\\n');
// Lines are at most 75 octets; never split a character.
export function fold(line) {
  const enc = new TextEncoder(); let out = '', n = 0;
  for (const c of line) {
    const b = enc.encode(c).length;
    if (n + b > 75) { out += '\r\n '; n = 1; }
    out += c; n += b;
  }
  return out;
}
const VTIMEZONE = ['BEGIN:VTIMEZONE', 'TZID:America/New_York',
  'BEGIN:DAYLIGHT', 'TZOFFSETFROM:-0500', 'TZOFFSETTO:-0400', 'TZNAME:EDT', 'DTSTART:19700308T020000', 'RRULE:FREQ=YEARLY;BYMONTH=3;BYDAY=2SU', 'END:DAYLIGHT',
  'BEGIN:STANDARD', 'TZOFFSETFROM:-0400', 'TZOFFSETTO:-0500', 'TZNAME:EST', 'DTSTART:19701101T020000', 'RRULE:FREQ=YEARLY;BYMONTH=11;BYDAY=1SU', 'END:STANDARD',
  'END:VTIMEZONE'];
const local = (name, list) => `${name};TZID=America/New_York:${list.join(',')}`;

// A recess of several days takes the weekends beside it: [weekday, date]. A holiday on a single Monday does not.
function recessDays(t) {
  const off = new Set(t.noClass ?? []), day = (ms) => new Date(ms).toISOString().slice(0, 10), out = [];
  for (let sat = utc(t.start) + ((6 - weekday(utc(t.start)) + 7) % 7) * DAY; sat <= utc(t.end); sat += 7 * DAY)
    if ([-3, -2, -1].every((n) => off.has(day(sat + n * DAY))) || [2, 3, 4].every((n) => off.has(day(sat + n * DAY)))) out.push([6, day(sat)], [7, day(sat + DAY)]);
  return out;
}
function classEvents(o, t, stamp) {
  const slots = new Map();
  for (const [d, a, b] of o.m) { const k = a + '-' + b; (slots.get(k) ?? slots.set(k, { a, b, days: new Set() }).get(k)).days.add(d); }
  const out = [];
  for (const [k, { a, b, days }] of slots) {
    const start = utc(t.start), end = utc(t.end), sorted = [...days].sort();
    let first = start; while (!days.has(weekday(first))) first += DAY;
    if (first > end) continue;
    const skip = new Set(), extra = [];
    for (const d of t.noClass ?? []) if (days.has(weekday(utc(d)))) skip.add(d);
    for (const [d, on] of recessDays(t)) if (days.has(d)) skip.add(on);
    for (const [d, as] of t.swaps ?? []) {
      const real = days.has(weekday(utc(d))), meets = days.has(as);
      if (real && !meets) skip.add(d); else if (!real && meets) extra.push(d);
    }
    if (t.recess && a >= t.recess[1] && days.has(weekday(utc(t.recess[0])))) skip.add(t.recess[0]);
    const at = (iso, min) => iso.replace(/-/g, '') + 'T' + hms(min);
    out.push('BEGIN:VEVENT', `UID:${o.id}-${sorted.join('')}-${k}@yls-course-planner`, 'DTSTAMP:' + stamp,
      local('DTSTART', [ymd(first) + 'T' + hms(a)]), local('DTEND', [ymd(first) + 'T' + hms(b)]),
      `RRULE:FREQ=WEEKLY;UNTIL=${ymd(end + DAY)}T045959Z;BYDAY=${sorted.map((d) => BY[d]).join(',')}`,
      ...(skip.size ? [local('EXDATE', [...skip].sort().map((d) => at(d, a)))] : []),
      ...(extra.length ? [local('RDATE', extra.map((d) => at(d, a)))] : []),
      'SUMMARY:' + escapeText(o.title),
      'DESCRIPTION:' + escapeText([o.prof?.join(', '), `CRN ${o.crn}`, 'Check rooms and dates on YLS:Courses.'].filter(Boolean).join('\n')),
      'END:VEVENT');
  }
  return out;
}
function examEvent(o, stamp) {
  const e = o.ex;
  if (!e?.s || !isoDate(e.s)) return [];
  const head = ['BEGIN:VEVENT', `UID:${o.id}-exam@yls-course-planner`, 'DTSTAMP:' + stamp];
  const summary = 'SUMMARY:' + escapeText(`${e.e ? 'Exam window' : 'Exam'}: ${o.title}`);
  if (e.e || e.at == null || e.at < 360) { // a time just after midnight is a placeholder, not a start time
    const last = e.e && isoDate(e.e) ? e.e : e.s;
    return [...head, 'DTSTART;VALUE=DATE:' + ymd(utc(e.s)), 'DTEND;VALUE=DATE:' + ymd(utc(last) + DAY), summary, 'DESCRIPTION:' + escapeText(e.d || 'Exam'), 'TRANSP:TRANSPARENT', 'END:VEVENT'];
  }
  const mins = e.h ? e.h * 60 : 180, stop = Math.min(e.at + mins, 1439);
  return [...head, local('DTSTART', [ymd(utc(e.s)) + 'T' + hms(e.at)]), local('DTEND', [ymd(utc(e.s)) + 'T' + hms(stop)]), summary,
    'DESCRIPTION:' + escapeText((e.d || 'Exam') + (e.h ? '' : '\nThe length is not posted. Three hours is a placeholder.')), 'END:VEVENT'];
}
// dates: {start,end,noClass?,swaps?,recess?}; defaults to the official table. Returns null when the dates are unknown.
export function makeICS(offerings, term, dates = TERM_DATES[term], now = new Date()) {
  if (!dates || !isoDate(dates.start) || !isoDate(dates.end) || dates.end < dates.start || utc(dates.end) - utc(dates.start) > 250 * DAY) return null;
  const stamp = now.toISOString().replace(/[-:]/g, '').slice(0, 15) + 'Z';
  const lines = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//YLS Course Planner//EN', 'CALSCALE:GREGORIAN', ...VTIMEZONE,
    ...offerings.flatMap((o) => [...classEvents(o, dates, stamp), ...examEvent(o, stamp)]), 'END:VCALENDAR'];
  return lines.map(fold).join('\r\n') + '\r\n';
}
