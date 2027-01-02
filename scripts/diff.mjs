// Pure helpers for the scraper: row validation, and "what changed" between two reads of one term.
import { clean, groupId } from './titles.mjs';
import { tagOf } from './labels.mjs';
import { sameNames } from './names.mjs';
import { split } from '../scraper/fields.mjs';
import { meets, date, time, REQ, ENROLL, GRADE, termLabel } from '../site/js/lib/format.js';

export const people = (s) => [...new Set(split(s))];

const DAY = { Monday: 1, Tuesday: 2, Wednesday: 3, Thursday: 4, Friday: 5, Saturday: 6, Sunday: 7 };
const str = (v) => typeof v === 'string';
// Letters, not markup or broken encoding.
export const goodTitle = (v) => str(v) && v.length <= 400 && (v.match(/\p{L}/gu) ?? []).length >= 2 && !/[\uFFFD\u0000-\u0008\u000E-\u001F<>]/.test(v);
/** True when a new read is so much smaller than the stored one that it is probably broken. */
export const collapsed = (before, after, drop = 0.15) => before > 0 && after < before * (1 - drop);
/** The catalog's course states: 1 recently canceled, 2 published, 3 inactive, 4 new (not published yet). Only published ones are listed:
 * a state we do not know is not one of them. The reader translates the catalog's numbers into these (scraper/meaning.mjs). */
export const listed = (c) => c.status === 2;
/** A clock time before 5 AM is the catalog's way of saying "no time" (12:00 or 12:01 AM). */
export const realTime = (hms) => String(hms ?? '') >= '05:00';

const flat = (s) => String(s ?? '').replace(/<[^>]*>/g, ' ').replace(/&nbsp;/g, ' ').replace(/\s+/g, ' ').trim();
const mins = (s) => +s.slice(0, 2) * 60 + +s.slice(3, 5);
const units = (c) => (c.uLo == null ? 'not stated' : c.uHi > c.uLo ? `${c.uLo}–${c.uHi}` : String(c.uLo));
const profs = (c) => people(c.instructors).sort().join(', ') || 'not named';
const when = (c) => { const l = c.meets.map((m) => [DAY[m.day] ?? 0, mins(m.start), mins(m.end)]).filter((m) => m[0] && m[2] > m[1]).sort((a, b) => a[0] - b[0] || a[1] - b[1]); return l.length ? meets(l) : c.odd?.includes('time') ? 'not stated' : 'no meeting time'; }; // meets() has words of its own for no time
const enroll = (c) => ENROLL[{ 'Open Enrollment': 'open', 'Limited Enrollment': 'limited', 'Faculty Permission': 'permission', 'Clinic/Practicum': 'clinic' }[c.enroll]] ?? (clean(c.enroll) || 'not stated');
const reqs = (c) => [...new Set(c.reqs.map((r) => REQ[tagOf(r)] ?? clean(r)))].sort().join(', ') || (c.odd?.includes('requirements') ? 'not stated' : 'none');
const honors = (c) => ({ 1: 'limit applies at any size', 2: 'may be exempt at 15 or fewer students', 3: 'limit not applicable' }[c.honors] ?? 'not stated');
const examDay = (e) => {
  if (!e || !(e.start > '2000')) return clean(e?.desc) ? `${clean(e.desc)}, date not posted` : 'not posted';
  const long = { month: 'short', day: 'numeric', year: 'numeric' };
  if (e.end > e.start) return `${date(e.start, long)} to ${date(e.end, long)}`;
  return date(e.start, long) + (realTime(e.time) ? ' at ' + time(mins(e.time)) : '');
};
// [field, value shown to students]; a change is recorded when the value differs.
const FIELDS = [
  ['title', (c) => clean(c.title)], ['prof', profs], ['meets', when], ['units', units],
  ['cap', (c) => (c.showCap && c.cap ? String(c.cap) : 'not shown')], ['enroll', enroll], ['eval', (c) => clean(c.evalType) || 'not stated'],
  ['exam', (c, e) => [examDay(e), ...(e?.also ?? []).map(examDay)].join(', and an earlier one ')], ['req', reqs], ['grading', (c) => GRADE[c.gradeMode] ?? 'not stated'], ['honors', honors],
];

export const FACT = { title: 'name', prof: 'professor', meets: 'time', units: 'units', cap: 'seats', enroll: 'enrollment type', eval: 'exam or paper', req: 'requirements', grading: 'grading', honors: 'Honors limit' }; // field -> its name in `odd` and `differs`
const KEY = { prof: 'instructors', meets: 'meets', units: 'uLo', cap: 'cap', enroll: 'enroll', eval: 'evalType', req: 'reqs', grading: 'gradeMode', honors: 'honors', title: 'title', desc: 'desc', exam: 'exams' }; // field -> its name in the reader
/** Since when the catalog has shown something else for this field of a class than what we hold on to, or null. part: what the status file says of the term. */
export const heldSince = (part, c, field) => part?.kept?.[KEY[field]] ?? (Array.isArray(c?.differs) && c.differs.includes(FACT[field]) ? new Date((Date.parse(part?.at) || Date.now()) - 30 * 864e5).toISOString() : null);

const ENTITY = { amp: '&', quot: '"', '#39': "'", rsquo: '’', lsquo: '‘', ldquo: '“', rdquo: '”', ndash: '–', mdash: '—' };
const sentences = (html) => flat(html).replace(/&(#?\w+);/g, (x, k) => ENTITY[k] ?? x).split(/(?<=[.!?][”"’)]?)\s+(?=[“"(]?\p{Lu})/u).filter(Boolean);
const clip = (l, max = 320) => { const s = l.join(' '); return !s ? null : s.length <= max ? s : s.slice(0, max).replace(/\s+\S*$/, '') + ' …'; };
/** The sentences of a description that went and those that came: [was, now], each short enough for a list. Both are null where only the order or the spacing differs. */
export function descDiff(before, after) {
  const a = sentences(before), b = sentences(after), A = new Set(a), B = new Set(b);
  return [clip(a.filter((x) => !B.has(x))), clip(b.filter((x) => !A.has(x)))];
}
/** Compares two raw term files. `prev` is null for a term seen for the first time. */
export function diffTerm(prev, next, at) {
  const t = next.term;
  const posted = next.courses.filter(listed).length;
  if (!prev) return !posted ? [] : [{ at, t, crn: null, g: null, title: `${next.label || termLabel(t)} courses are now listed`, kind: 'added', field: 'term', was: null, now: `${posted} sections` }];
  const old = new Map(prev.courses.filter(listed).map((c) => [c.crn, c])), size = old.size, canceled = new Set(next.courses.filter((c) => c.status === 1).map((c) => c.crn));
  const exams = (r) => new Map((r.exams ?? []).map((e) => [e.crn, e]));
  const oldEx = exams(prev), newEx = exams(next), out = [];
  const entry = (c, kind, field = null, was = null, now = null) => out.push({ at, t, crn: c.crn, g: groupId(c.title, `${t}-${c.crn}`, c.instructors), title: clean(c.title), kind, field, was, now });
  const fresh = next.courses.filter((c) => listed(c) && !old.has(c.crn) && !(Array.isArray(c.was) && c.was.some((n) => old.has(n))));
  // A term filling up is one piece of news, not a hundred.
  const filling = fresh.length > 30 && fresh.length > size * 0.4;
  if (filling) out.push({ at, t, crn: null, g: null, title: `${next.label || termLabel(t)}: more courses are now listed`, kind: 'added', field: 'term', was: null, now: `${fresh.length} more sections`, crns: fresh.map((c) => c.crn) }); // the site looks for the student's own among them
  const unread = (c, o, w) => c.odd?.includes?.(w) && !o.odd?.includes?.(w); // that we cannot read a fact any more is no news from the catalog
  const moved = next.courses.filter((c) => listed(c) && !old.has(c.crn) && Array.isArray(c.was) && c.was.some((n) => old.has(n))), many = moved.length > 30; if (many) out.push({ at, t, crn: null, g: null, title: `${next.label || termLabel(t)}: classes have new numbers`, kind: 'changed', field: 'term', was: null, now: `${moved.length} classes` });
  for (const c of next.courses.filter(listed)) {
    const o = old.get(c.crn) ?? (Array.isArray(c.was) ? c.was.map((n) => old.get(n)).find(Boolean) : undefined); if (o) old.delete(o.crn); if (o && o.crn !== c.crn && !many) entry(c, 'changed', 'crn', o.crn, c.crn);
    if (!o) { if (!filling) entry(c, 'added', null, null, `${profs(c)}; ${when(c)}`); continue; }
    for (const [field, show] of FIELDS) {
      if (unread(c, o, FACT[field]) || (field === 'prof' && sameNames(people(o.instructors), people(c.instructors)))) continue; /* a new spelling is no new professor */ const was = show(o, oldEx.get(o.crn)), now = show(c, newEx.get(c.crn));
      if (flat(was) !== flat(now)) entry(c, 'changed', field, was, now);
    }
    const said = unread(c, o, 'description') ? [] : descDiff(o.desc, c.desc); if (said.some(Boolean)) entry(c, 'changed', 'desc', ...said);
  }
  for (const c of old.values()) entry(c, 'removed', canceled.has(c.crn) ? 'canceled' : null, `${profs(c)}; ${when(c)}`, null);
  return out;
}

/** How one field of a class reads to students, as in the change list. */
export const shown = (field, c, exam) => FIELDS.find(([f]) => f === field)?.[1](c, exam) ?? null;
/** "Jane Doe; Tue 10:10 AM–12:00 PM": who and when, for a class that appears or disappears. */
export const whoWhen = (c) => `${profs(c)}; ${when(c)}`;
