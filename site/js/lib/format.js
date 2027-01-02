// Shared wording and formatting. Pure functions, but for shortName(), which knows the professors of the list on screen; safe in Node tests.
import { D } from './data.js';
/** What a table holds under a word that came from the catalog. A course called "Constructor" must not find the one every object has. */
export const inMap = (map, k) => (map && Object.hasOwn(map, k) ? map[k] : undefined);
export const DAYS = ['', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
export const DAYS_LONG = ['', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];
export const time = (m) => { const H = Math.floor(m / 60), M = m % 60; return `${H % 12 || 12}:${String(M).padStart(2, '0')} ${H < 12 ? 'AM' : 'PM'}`; };
export const timeRange = (a, b) => { const x = time(a), y = time(b); return (x.slice(-2) === y.slice(-2) ? x.slice(0, -3) : x) + '–' + y; };
export function meets(m) { // [[1,815,960],[3,815,960]] -> "Mon, Wed 1:35–4:00 PM"
  if (!m?.length) return 'No set meeting time'; const by = new Map();
  for (const [d, a, b] of m) { if (!d) { by.set('Time not clear, see YLS:Courses', []); continue; } /* day 0: the build could not read it */ const k = timeRange(a, b); by.has(k) ? by.get(k).push(d) : by.set(k, [d]); }
  return [...by].map(([k, ds]) => ([...new Set(ds)].map((d) => DAYS[d]).join(', ') + ' ' + k).trim()).join('; ');
}
/** What the catalog now shows otherwise than this site (`dif`), one sentence each, without a full stop. The same words on every page and in the calendar file. */
export const doubtsOf = (o) => { const l = (o.dif ?? []).filter((x) => x !== 'mixed'); return [o.dif?.includes('mixed') && 'The name of this class may belong to another course, so check it on YLS:Courses', l.length > 0 && `YLS:Courses now shows something else for the ${andList(l)}, so check it there`].filter(Boolean); };
/** Some requirement marks of this class could not be read (`unk`). */
export const UNREAD = 'Requirements not stated, see YLS:Courses';
/** A class that does not meet in every week of the Law School's term says so in its description (scripts/owndates.mjs). Its sentence, and the same cut to fit a row. */
export const ownLine = (o, most = 130) => { const s = o.own ?? ''; return s.length <= most ? s : `${s.slice(0, most).replace(/[\s,;:(]+\S*$/, '')}…`; };
export const units = (o) => (o.u == null ? 'units not stated' : (o.u2 ? `${o.u}–${o.u2}` : String(o.u)) + (o.u === 1 && !o.u2 ? ' unit' : ' units'));
export const ENROLL = { open: 'Open enrollment', limited: 'Limited seats', permission: 'Professor’s permission', clinic: 'Clinic' };
export const REQ = { exp: 'Experiential units', pr: 'Professional responsibility', ccc: 'Cross-cultural competency', crim: 'Criminal Law', torts: 'Torts', nybar: 'New York bar ethics', nodrop: 'No-drop policy', first: 'First term', rg: 'Reading group', remote: 'Taught remotely' };
export const GRADE = { 1: 'Graded', 2: 'Graded or credit/fail', 3: 'Credit/fail only' };
/** "2026-10-29": the day it is at Yale, wherever the student is. Pass undefined as the zone for the day on this device. */
export const dayIn = (at, timeZone) => { const [m, d, y] = new Intl.DateTimeFormat('en-US', { timeZone, year: 'numeric', month: '2-digit', day: '2-digit' }).format(at).split('/'); return `${y}-${m}-${d}`; };
let wrong = 0; // how far the clock of this device is off, once an answer of the server has shown it
/** THE ONE SOURCE OF "NOW", in milliseconds, for every page: the time of the server, and the clock of the device only until the server has answered, or without a connection. */
export const clock = () => Date.now() + wrong;
/** An answer of the server says what time it was there. A saved answer only says that it is at least that late; now: it comes from the server this moment. -> is it another day by that? A quarter of an hour is left alone: the browser may keep an answer for ten minutes. */
export function setClock(at, now) { const by = at - clock(), day = yaleDay(); if (!(by > 9e5 || (now && by < -9e5))) return false; wrong += by; return yaleDay() !== day; }
let minute, today; // a list asks for it hundreds of times at once
export const yaleDay = (at = clock()) => { const k = Math.floor(at / 6e4); if (k !== minute) { today = dayIn(at, 'America/New_York'); minute = k; } return today; };
export const termLabel = (code) => ({ '01': 'Spring', '02': 'Summer', '03': 'Fall' }[code.slice(4)] + ' ' + code.slice(0, 4));
export const nextTermCode = (c) => (c.endsWith('01') ? c.slice(0, 4) + '03' : +c.slice(0, 4) + 1 + '01'); // fall/spring only
export const prevTerm = (c) => (c.endsWith('01') ? +c.slice(0, 4) - 1 + '03' : c.slice(0, 4) + '01');
export const seasonOf = (c) => (c.endsWith('03') ? 'fall' : 'spring');
const DAY = { weekday: 'short', month: 'short', day: 'numeric' }, distant = (iso) => Math.abs(Date.parse(iso.slice(0, 10)) - Date.parse(yaleDay())) > 300 * 864e5; // such a day is never said without its year
export const date = (iso, opt = DAY) => { const [y, m, d] = iso.slice(0, 10).split('-').map(Number); return new Date(y, m - 1, d).toLocaleDateString('en-US', opt.day && distant(iso) ? { ...opt, year: 'numeric' } : opt); };
/** "May 5 to 19", "April 29 to May 15, 2028" */
export const days = (a, b, opt = { month: 'long', day: 'numeric' }) => { const year = `, ${b.slice(0, 4)}`, bare = (x) => date(x, opt).replace(/, \d{4}$/, ''); return `${bare(a)} to ${a.slice(0, 7) === b.slice(0, 7) ? +b.slice(8) : bare(b)}${distant(b) ? year : ''}`; };
/** The catalog did not say it, or not in words we can read. That is not "no exam". */
export const wayWord = (en) => inMap(ENROLL, en) ?? (!en || en === 'Not stated' ? 'How to enroll is not stated' : en); // or the catalog's own words
export const NO_WORD = 'Exam or paper not stated';
/** Exam or paper, in as few words as possible, everywhere. The catalog shows an empty field as "Not Applicable", which is "None". */
export function workWords({ ev: e, ex, exu }) {
  if (!e || /not applicable/i.test(e)) return ex || exu ? 'Exam' : 'None'; if (e === 'Not stated') return ex || exu ? 'Exam' : NO_WORD;
  return /and paper/i.test(e) ? 'Exam and paper' : /and short/i.test(e) ? 'Exam and short papers' : /paper option/i.test(e) ? 'Exam or paper' : /response/i.test(e) ? 'Short papers' : /exam/i.test(e) ? 'Exam' : /paper/i.test(e) ? 'Paper' : e;
}
/** "Fiona Scott Morton" -> "Scott Morton". The names listed here are first halves of surnames, as the catalog files them. */
export const lastName = (n) => { const s = n.replace(/,?\s+(Jr\.?|Sr\.?|I{2,3}|IV)$/, ''); return / ((?:(?:D[aeiu]|La|Le|Van|Von|Der|Ghinaglia|Lima|Munguia|Safdar|Scott|Updike) )*\S+)$/i.exec(s)?.[1] ?? s; };
let given = null, of = null, shared = new Set(); // the professors last asked about, and the surnames that two of them have
/** THE ONE SHORT NAME of a professor, for every narrow place: the surname, or the whole name where two professors of our record share it: "Josh Macey", not "Macey". */
export function shortName(n) {
  const l = given ?? D?.profs ?? null; if (l !== of) { of = l; const seen = new Set(); shared = new Set((l ?? []).map((p) => lastName(p.name)).filter((s) => seen.has(s) || !seen.add(s))); }
  const s = lastName(n); return shared.has(s) ? n : s;
}
export const useProfs = (l) => { given = l; }; // tests
/** What goes before the name at i in a list of n names: "Witt and James", "A, B and C". */
export const sep = (i, n) => (!i ? '' : i === n - 1 ? ' and ' : ', ');
export const andList = (l) => l.map((x, i) => sep(i, l.length) + x).join('');
/** The end of a sentence. A name can end in "Jr." */
export const stop = (s) => s.replace(/\.?$/, '.');
/** Sentences in a row, each without its own stop at the end: a title or a name may bring one. */
export const sayAll = (l) => l.filter(Boolean).map((x, i, all) => (i < all.length - 1 ? x.replace(/\.$/, '') : x)).join('. ');
/** Surnames for a narrow place. More than three: "Schulz, Balkin and 5 others". */
export const surnames = (l) => { const s = l.map(shortName); return andList(s.length > 3 ? [s[0], s[1], `${s.length - 2} others`] : s); };
/** The professors of a class on a card. More than two: "Ayres, Balkin and others". */
export const twoNames = (l) => (l.length > 2 ? `${shortName(l[0])}, ${shortName(l[1])} and others` : andList(l.map(shortName)));
/** A long title without its second half, for a sentence on the student's own classes: "Imprisoned". The list beside it has the whole title. */
export const brief = (title) => { if (title.length <= 44) return title; const t = title.replace(/\s*\([^)]*\)$/, ''), head = t.split(': ')[0]; return head.length > 7 && !/legal assistance|legal research|clinic|seminar/i.test(head) ? head : t; };
/** The class on Yale's own catalog page. The address and any unusual term codes come with the course list, so links follow when the catalog moves. */
export const catalogURL = (o, D) => (D?.catalog?.link ?? 'https://courses.law.yale.edu/CourseDetailPage?TermCode={term}&CRN={crn}').replace('{term}', encodeURIComponent(D?.catalog?.codes?.[o.t] ?? o.t)).replace('{crn}', encodeURIComponent(o.crn));
