// Which of next term's classes to show: the filters, what each one means, and the order of the list.
import { lastSize } from './sizes.js';
import { curve, noLimit } from './honors.js';
import { clashesWith, examIssues } from './schedule.js';
import { halvesWith } from './relations.js';

export const NONE = { q: '', fit: false, plan: false, dom: [], off: [], from: [], until: [], units: [], work: [], size: [], nocap: false, en: [], req: [], at: '', part: '' };
export const COUNTS = { exp: 'Experiential (hands-on)', pr: 'Professional responsibility (ethics)', ccc: 'Cross-cultural competency', crim: 'Criminal Law' };
// A link from another page can ask for one thing, such as #/next/pr.
export const askedFor = (k) => (COUNTS[k] ? { req: [k] } : k === 'fit' ? { fit: true } : k === 'writing' ? { work: ['noexam'] } : k === 'small' ? { nocap: true } : /^at-\d+$/.test(k ?? '') ? { at: k.slice(3) } : null);
export const counts = (o, k) => (o.req ?? []).includes(k) || (k === 'crim' && /^criminal law and administration/i.test(o.title));
export const UNITS = [1, 2, 3, 4]; // 4 stands for 4 or more
export const inUnits = (o, u) => o.u != null && ((u === 4 ? (o.u2 || o.u) >= 4 : o.u <= u && u <= (o.u2 || o.u)) || (u === 1 && o.u < 1));
/** What a class is finished with: ['exam', 'paper'] when the student may choose, and when both are required. */
export const works = (ev = '') => [/exam/i.test(ev) && 'exam', /paper/i.test(ev) && 'paper'].filter(Boolean);
/** The four class sizes one can ask for. The Honors limit begins above 15, and a class of 16 to 30 has the tightest curve. */
export const SIZES = [['small', '15 or fewer'], ['to30', '16 to 30'], ['to60', '31 to 60'], ['over60', 'Over 60']];
export const bucket = (n) => (n <= 15 ? 'small' : n <= 30 ? 'to30' : n <= 60 ? 'to60' : 'over60');
// The catalog enrolls simulations the way it enrolls clinics, but they have no clients.
const SIMULATION = /trial practice|pretrial litigation|simulat|crisis management|negotiating and drafting|advocacy in international arbitration|nonprofit organizational defense/i;
/** Where a course stands in the lists: 0 an ordinary class, 1 a clinic (its fieldwork too), 2 a reading group, a workshop or research. l: its classes. */
export const PARTS = ['Classes', 'Clinics', 'Reading groups, workshops, research'], PART = { class: 0, clinic: 1, group: 2 };
export const partOfCourse = (title, l) => (l.some(isClinic) || /fieldwork|externship|legal partnership/i.test(title) ? 1 : /directed (research|reading)|supervised|independent (writing|study|research)|reading group|rdggrp/i.test(title) || (/forum|colloquium|workshop/i.test(title) && !l.some((o) => o.req?.includes('exp'))) ? 2 : 0);
export const isClinic = (o) => (o.en === 'clinic' || /\bclinic\b/i.test(o.title)) && !SIMULATION.test(o.title);
// ---- a clinic whose seminar and fieldwork are taken together is one line of the list
const wholes = new WeakMap();
/** The other half of a class next term: the fieldwork of a seminar, or the seminar of a fieldwork. Null unless the catalog ties exactly these two to each other. */
export function otherHalf(o, D) {
  if (!wholes.has(D)) wholes.set(D, new Map()); const m = wholes.get(D), of = (id) => (id ? D.offering.get(id) : null); if (m.has(o.id)) return of(m.get(o.id)); // kept by id: the list is read again when the earlier terms arrive
  const to = (x) => (x?.pair?.length === 1 ? D.offering.get(`${x.t}-${x.pair[0]}`) : null), x = to(o), field = (y) => /fieldwork/i.test(y.title);
  m.set(o.id, x && to(x)?.id === o.id && field(x) !== field(o) ? x.id : null); return of(m.get(o.id));
}
/** The class that stands in the list for this one: a fieldwork stands on its seminar's line. */
export const lineOf = (o, D) => (/fieldwork/i.test(o.title) ? otherHalf(o, D) : null) ?? o;
/** What the line says, both halves added up. half: the fieldwork. A class without one is itself. */
export function wholeOf(o, D) {
  const f = otherHalf(o, D); if (!f) return o; const hi = (o.u2 ?? o.u) + (f.u2 ?? f.u), u = o.u + f.u;
  return { ...o, title: o.title.replace(/(:| [-–—])? *\bseminar$/i, ''), half: f, u, u2: hi > u ? hi : undefined, m: [...o.m, ...f.m.filter((x) => !o.m.some((y) => x.join() === y.join()))], req: [...new Set([...(o.req ?? []), ...(f.req ?? [])])] };
}
/** How one gets into a clinic, by its description. */
export function howIn(html) {
  const t = String(html ?? '').replace(/<[^>]+>|&nbsp;/g, ' ').replace(/\s+/g, ' '), perm = /permission of (the )?instructors?\b(?! (is|are) not)/i.test(t), app = /\b(submit|upload|provide)\b[^.]{0,140}\b(statement|paragraph|resume|résumé|CV)\b/i.test(t);
  return perm ? `Needs the professor’s permission${app ? ' and an application' : ''}` : app ? 'Needs an application' : 'Ask the clinic how to enroll';
}
/** The hours to choose from, here and in the builder: when the first class of a day may start, and when the last one has to end. Minutes of the day. */
export const EARLIEST = [540, 600, 660, 720, 780, 840], LATEST = [720, 780, 840, 900, 960, 1020, 1080];
export const OFF = [1, 2, 3, 4, 5];
/** The days and hours that the filters keep free, as one list: 1 to 7 is a day, a minute of the day means nothing may start before it, and END + a minute that nothing may end after it. */
const END = 2000;
export const offOf = (f) => [...f.off, ...f.from, ...f.until.map((m) => END + m)];
/** Does a class keep all of these free? One with no set time does. */
export const keepsFree = (o, off) => !o.m.some((m) => off.some((d) => (d < 8 ? m[0] === d : d < END ? m[1] < d : m[2] > d - END)));
/** The ways into a class: 'open', 'limited', 'permission', 'application'. how: what its row and details say of a clinic (enrollHow in components/offer.js). Null when they do not say. */
export function waysIn(o, how = '') {
  if (o.en !== 'clinic') return [o.en];
  const l = ['permission', 'application'].filter((w) => how.toLowerCase().includes(w)); return l.length ? l : null;
}
/** planned: offering -> is its course in the student's plan? size: offering -> students last time, or null. A class with at most 15 seats is small whatever happened before. Several values in one filter: any of them will do.
 *  over: offering -> would it take the term over 16 units, or is its exam at the time of another? Then it does not fit, whatever its hours. */
export function keeps(o, f, { picks = [], size, swap, planned, ways = waysIn, barred, over, last = (x) => lastSize(x), domains = () => [] } = {}) {
  // swap: the class in f.at. What could take its place meets at one of its times and fits the rest of the schedule.
  if (f.at && swap) {
    const gone = [swap, ...halvesWith(swap, picks)], rest = picks.filter((p) => !gone.some((x) => x.id === p.id)); // its fieldwork goes with it
    if (o.id === swap.id || !clashesWith(o, [swap]).length || clashesWith(o, rest).length || rest.some((p) => p.g && p.g === o.g) || examIssues([o, ...rest]).some((e) => e.k === 'overlap' && [e.a, e.b].includes(o))) return false;
  }
  // First-term courses are assigned, not chosen, so they show only when someone searches for one.
  if (!f.q.trim() && (o.req ?? []).includes('first') && !picks.some((p) => p.id === o.id)) return false;
  // What this student cannot take is listed, and a search finds it, but it is no answer to a filter. "In my plan" alone shows all that was planned.
  if (barred && countFilters(f) > +f.plan && !picks.some((p) => p.id === o.id) && barred(o)) return false;
  const off = offOf(f); if (off.length && !keepsFree(o, off)) return false;
  if (f.dom.length && !f.dom.some((k) => domains(o)?.includes(k))) return false;
  if (f.plan && !planned?.(o)) return false;
  if (f.fit && !(f.at && swap) && (over?.(o) || clashesWith(o, picks.filter((p) => !p.g || p.g !== o.g)).length)) return false; // another section would take its place, and a class to swap in was compared above
  if (f.size.length) { const n = size?.(o), at = o.cap <= 15 ? 'small' : n != null ? bucket(n) : null; if (!f.size.includes(at)) return false; }
  if (f.units.length && !f.units.some((u) => inUnits(o, u))) return false;
  if (f.en.length && !(ways(o) ?? []).some((w) => f.en.includes(w))) return false;
  if (f.work.some((w) => w !== 'cf') && !works(o.ev).some((w) => f.work.includes(w === 'paper' ? 'noexam' : w)) || f.work.includes('cf') && o.gm !== 3) return false; // credit/fail narrows further
  if (f.nocap && !noLimit(curve(o, { last: last(o) }).short)) return false;
  return !f.req.length || f.req.some((k) => counts(o, k));
}
const bare = (o) => o.title.replace(/^\[?(the|an?)\]?\s+/i, '');
// What goes with another class or is arranged with a professor comes after the classes one chooses from.
export const addOn = (o) => /fieldwork|directed (research|reading)|supervised|independent (writing|study|research)/i.test(o.title) || (!o.m.length && /^advanced /i.test(o.title));
export const byTitle = (list) => [...list].sort((a, b) => addOn(a) - addOn(b) || bare(a).localeCompare(bare(b)) || a.sec.localeCompare(b.sec));
/** By past enrollment (size: offering -> number or null). Classes never counted come after the rest, and add-ons last. */
export const bySize = (list, size, up) => byTitle(list).map((o) => [o, size(o)]).sort(([a, x], [b, y]) => addOn(a) - addOn(b) || (x == null) - (y == null) || (up ? x - y : y - x)).map(([o]) => o);
/** The kind of course is a place in the list and not a filter. */
export const countFilters = (f) => Object.entries(f).filter(([k, v]) => k !== 'q' && k !== 'part' && (Array.isArray(v) ? v.length : v)).length;
