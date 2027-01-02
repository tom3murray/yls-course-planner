// Calendar (.ics) export. Pure functions; safe in Node tests.
import { TERM_DATES } from './dates.js';
import { eitherWay } from './exams.js';
import { date, doubtsOf } from './format.js';
import { anyDay, examsOf, kindOf } from './schedule.js';
export { TERM_DATES };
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
function classEvents(o, t, stamp, wait) {
  const slots = new Map();
  for (const [d, a, b] of o.m) if (d) { const k = a + '-' + b; (slots.get(k) ?? slots.set(k, { a, b, days: new Set() }).get(k)).days.add(d); }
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
      'SUMMARY:' + escapeText(o.title + (wait ? ' (waitlisted)' : '')),
      'DESCRIPTION:' + escapeText([o.prof?.join(', '), `CRN ${o.crn}`, o.own && `This entry goes by the Law School’s calendar, every week of the term. The description says: ${o.own}`, ...doubtsOf(o).map((x) => x + '.'), 'Check rooms and dates on YLS:Courses.'].filter(Boolean).join('\n')),
      'END:VEVENT');
  }
  return out;
}
// What the catalog's exam kinds mean to a student. Its own labels ("Scheduled EBB Blocked") name the exam software's settings. Of a kind we do not know, only those labels are shown.
const EXAM = { SS: 'You choose when to take this exam, between these dates.', RS: 'You choose when to take this exam, between these dates. It is taken remotely.', SR: 'Exam at a set time, taken remotely.', SD: 'Exam on a set day.', OR: 'Oral exam.' };
const SET = ['SE', 'BS', 'US'];
export const examWords = (e) => { const k = kindOf(e); return k === null ? e.d && `The catalog lists this exam as “${e.d}”.` : EXAM[{ SB: 'SS', SU: 'SS' }[k] ?? k] ?? (SET.includes(k) && !e.e ? 'Exam at a set time.' : ''); };
const HELD = 180, CHECK = 'Check the details on YLS:Courses.', hours = (n) => `${Math.floor(n) || ''}${{ 0.25: '¼', 0.5: '½', 0.75: '¾' }[n % 1] ?? ''} ${n === 1 ? 'hour' : 'hours'}`;
// before: how many exams the class has after this one. The last keeps the name it has in files saved earlier, so that a new file replaces it.
function examEvent(o, e, before, stamp) {
  const open = anyDay(e); if (!e?.s || !isoDate(e.s)) return [];
  const head = ['BEGIN:VEVENT', `UID:${o.id}-exam${before ? '-' + before : ''}@yls-course-planner`, 'DTSTAMP:' + stamp], timed = !e.e && !open && e.at >= 360; // a time just after midnight is a placeholder, not a start time
  const long = !e.h ? 'The length is not posted.' : e.h <= 48 ? `Length: ${hours(e.h)}.` : ''; // some entries give the whole window as the length
  const summary = (more = '') => 'SUMMARY:' + escapeText(`${e.e || open ? 'Exam window' : 'Exam'}: ${o.title}${eitherWay(o) ? ', or a paper' : ''}${more}`), text = (...l) => 'DESCRIPTION:' + escapeText([...l, o.exo && `This date is as of ${date(o.exo, { month: 'long', day: 'numeric' })}.`, ...doubtsOf(o).map((x) => x + '.'), `CRN ${o.crn}`, CHECK].filter(Boolean).join('\n'));
  if (!timed) {
    const last = e.e && isoDate(e.e) ? e.e : e.s;
    return [...head, 'DTSTART;VALUE=DATE:' + ymd(utc(e.s)), 'DTEND;VALUE=DATE:' + ymd(utc(last) + DAY), summary(), text(SET.includes(kindOf(e)) ? '' : examWords(e), !e.e && !open && 'The start time is not posted.', long), 'TRANSP:TRANSPARENT', 'END:VEVENT'];
  }
  const stop = e.at + (e.h ? e.h * 60 : HELD); // it may end after midnight, on the next day
  return [...head, local('DTSTART', [ymd(utc(e.s)) + 'T' + hms(e.at)]), local('DTEND', [ymd(utc(e.s) + Math.floor(stop / 1440) * DAY) + 'T' + hms(stop % 1440)]), summary(e.h ? '' : ' (length not posted)'),
    text(examWords(e), long + (e.h ? '' : ' This entry holds three hours as a placeholder.')), 'END:VEVENT'];
}
// wait: the numbers of the classes the student is only on the waitlist of. days: [{on, title}], single days of the school's calendar. dates: {start,end,noClass?,swaps?,recess?}; defaults to the official table. Returns null when the dates are unknown.
export function makeICS(offerings, term, dates = TERM_DATES[term], now = new Date(), wait = [], days = []) {
  if (!dates || !isoDate(dates.start) || !isoDate(dates.end) || dates.end < dates.start || utc(dates.end) - utc(dates.start) > 250 * DAY) return null;
  const stamp = now.toISOString().replace(/[-:]/g, '').slice(0, 15) + 'Z';
  const lines = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//YLS Course Planner//EN', 'CALSCALE:GREGORIAN', ...VTIMEZONE,
    ...offerings.flatMap((o) => [...classEvents(o, dates, stamp, wait.includes(o.crn)), ...examsOf(o).flatMap((e, i, l) => examEvent(o, e, l.length - 1 - i, stamp))]),
    ...days.flatMap((x) => ['BEGIN:VEVENT', `UID:${term}-${x.on}@yls-course-planner`, 'DTSTAMP:' + stamp, 'DTSTART;VALUE=DATE:' + ymd(utc(x.on)), 'DTEND;VALUE=DATE:' + ymd(utc(x.on) + DAY), 'SUMMARY:' + escapeText(x.title), 'TRANSP:TRANSPARENT', 'END:VEVENT']), 'END:VCALENDAR'];
  return lines.map(fold).join('\r\n') + '\r\n';
}
