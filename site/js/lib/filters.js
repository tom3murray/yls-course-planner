// Which of next term's classes to show: the filters, what each one means, and the order of the list.
import { honorsStatus } from './honors.js';
import { clashesWith, examIssues } from './schedule.js';
import { halvesWith } from './relations.js';

export const NONE = { q: '', fit: false, plan: false, off: [], units: [], work: [], size: [], nocap: false, en: [], req: [], at: '', part: '' };
export const COUNTS = { exp: 'Experiential', pr: 'Professional responsibility (ethics)', ccc: 'Cross-cultural', crim: 'Criminal law' };
// A link from another page can ask for one thing, such as #/next/pr.
export const askedFor = (k) => (COUNTS[k] ? { req: [k] } : k === 'writing' ? { work: ['noexam'] } : k === 'small' ? { nocap: true } : /^at-\d+$/.test(k ?? '') ? { at: k.slice(3) } : null);
export const counts = (o, k) => (o.req ?? []).includes(k) || (k === 'crim' && /^criminal law and administration/i.test(o.title));
export const UNITS = [1, 2, 3, 4]; // 4 stands for 4 or more
export const inUnits = (o, u) => (u === 4 ? (o.u2 ?? o.u) >= 4 : o.u <= u && u <= (o.u2 ?? o.u)) || (u === 1 && o.u < 1);
/** What a class is finished with: ['exam', 'paper'] when the student may choose, and when both are required. */
export const works = (ev = '') => [/exam/i.test(ev) && 'exam', /paper/i.test(ev) && 'paper'].filter(Boolean);
/** The four class sizes one can ask for. The Honors limit begins above 15, and a class of 16 to 30 has the tightest curve. */
export const SIZES = [['small', '15 or fewer'], ['to30', '16 to 30'], ['to60', '31 to 60'], ['over60', 'Over 60']];
export const bucket = (n) => (n <= 15 ? 'small' : n <= 30 ? 'to30' : n <= 60 ? 'to60' : 'over60');
const OLD_SIZES = { mid: ['to30', 'to60'], large: ['to60', 'over60'], huge: ['over60'] }; // 16 to 40, 41 to 80 and over 80 in links made before 2027: the sizes that hold them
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
  return { ...o, title: o.title.replace(/:? *\bseminar$/i, ''), half: f, u, u2: hi > u ? hi : undefined, m: [...o.m, ...f.m.filter((x) => !o.m.some((y) => x.join() === y.join()))], req: [...new Set([...(o.req ?? []), ...(f.req ?? [])])] };
}
/** How one gets into a clinic, by its description. */
export function howIn(html) {
  const t = String(html ?? '').replace(/<[^>]+>|&nbsp;/g, ' ').replace(/\s+/g, ' '), perm = /permission of (the )?instructors?\b(?! (is|are) not)/i.test(t), app = /\b(submit|upload|provide)\b[^.]{0,140}\b(statement|paragraph|resume|résumé|CV)\b/i.test(t);
  return perm ? `Needs the instructor’s permission${app ? ' and an application' : ''}` : app ? 'Needs an application' : 'See YLS:Courses for how to enroll';
}
/** The ways into a class: 'open', 'limited', 'permission', 'application'. how: what its row and details say of a clinic (enrollHow in components/offer.js). Null when they do not say. */
export function waysIn(o, how = '') {
  if (o.en !== 'clinic') return [o.en];
  const l = ['permission', 'application'].filter((w) => how.toLowerCase().includes(w)); return l.length ? l : null;
}
/** planned: offering -> is its course in the student's plan? size: offering -> students last time, or null. A class with at most 15 seats is small whatever happened before. Several values in one filter: any of them will do. */
export function keeps(o, f, { picks = [], size, swap, planned, ways = waysIn } = {}) {
  // swap: the class in f.at. What could take its place meets at one of its times and fits the rest of the schedule.
  if (f.at && swap) {
    const gone = [swap, ...halvesWith(swap, picks)], rest = picks.filter((p) => !gone.some((x) => x.id === p.id)); // its fieldwork goes with it
    if (o.id === swap.id || !clashesWith(o, [swap]).length || clashesWith(o, rest).length || rest.some((p) => p.g && p.g === o.g) || examIssues([o, ...rest]).some((e) => e.k === 'overlap' && [e.a, e.b].includes(o))) return false;
  }
  // First-term courses are assigned, not chosen, so they show only when someone searches for one.
  if (!f.q.trim() && (o.req ?? []).includes('first') && !picks.some((p) => p.id === o.id)) return false;
  if (f.off.length && o.m.some((m) => f.off.some((d) => (d > 7 ? m[1] < d : m[0] === d)))) return false; // days, and above 7 the minute before which nothing may start. A class with no set time keeps every day free
  if (f.plan && !planned?.(o)) return false;
  if (f.fit && clashesWith(o, picks.filter((p) => !p.g || p.g !== o.g)).length) return false; // another section would take the place of the one that is there
  if (f.size.length) { const n = size?.(o), at = o.cap <= 15 ? 'small' : n != null ? bucket(n) : null; if (!f.size.includes(at)) return false; }
  if (f.units.length && !f.units.some((u) => inUnits(o, u))) return false;
  if (f.en.length && !(ways(o) ?? []).some((w) => f.en.includes(w))) return false;
  if (f.work.length && !works(o.ev).some((w) => f.work.includes(w === 'paper' ? 'noexam' : w))) return false;
  if (f.nocap && !['none', 'maybe'].includes(honorsStatus(o).k)) return false;
  return !f.req.length || f.req.some((k) => counts(o, k));
}
const bare = (o) => o.title.replace(/^\[?(the|an?)\]?\s+/i, '');
// Fieldwork, directed research and the like go with another class or are arranged with a professor, so they come after the classes one chooses from.
export const addOn = (o) => /fieldwork|directed (research|reading)|supervised|independent (writing|study|research)/i.test(o.title) || (!o.m.length && /^advanced /i.test(o.title));
export const byTitle = (list) => [...list].sort((a, b) => addOn(a) - addOn(b) || bare(a).localeCompare(bare(b)) || a.sec.localeCompare(b.sec));
/** Largest or smallest first by past enrollment (size: offering -> number or null). Classes never counted come after the rest, and add-ons last. */
export const bySize = (list, size, up) => byTitle(list).map((o) => [o, size(o)]).sort(([a, x], [b, y]) => addOn(a) - addOn(b) || (x == null) - (y == null) || (up ? x - y : y - x)).map(([o]) => o);
export const countFilters = (f) => Object.entries(f).filter(([k, v]) => k !== 'q' && (Array.isArray(v) ? v.length : v)).length;

// ---- the address holds the words and the filters, such as #/courses/plan=in&size=small, so that a list can be shared and Back returns to it.
/** f: the filters that differ from `empty`, as text. '' when there are none. */
export function toAddress(f, empty) {
  const p = new URLSearchParams(); for (const [k, none] of Object.entries(empty)) { const v = f[k]; if (Array.isArray(v) ? v.length : v && v !== none) p.set(k, Array.isArray(v) ? v.join('.') : v === true ? '1' : v); }
  return p.toString();
}
/** The filters in an address, or null when it names none. Anything that is not a choice here is left out. valid: (key, value) -> is it one? */
export function fromAddress(hash, empty, valid) {
  const text = (hash.split('/')[2] ?? '').replace(/\bplan=room\b/, 'plan=in').replace(/\bsmall=1\b/, 'size=small').replace(/\bkind=(bl\.)?clinic\b/, 'part=clinic').replace(/\bkind=(bl\.)?rg\b/, 'part=group').replace(/\bwhen=([a-z.]*)\breg\b/, 'reg=1&when=$1'); // as older links say it
  if (!text.includes('=')) return null; const out = {};
  for (const [k, v] of new URLSearchParams(text)) if (Object.hasOwn(empty, k)) {
    const none = empty[k]; if (k === 'q') out.q = v.slice(0, 200); else if (none === false) out[k] = v === '1';
    else if (Array.isArray(none)) out[k] = [...new Set(v.split('.').flatMap((x) => (k === 'size' && Object.hasOwn(OLD_SIZES, x) ? OLD_SIZES[x] : x)))].map((x) => (/^\d+$/.test(x) ? +x : x)).filter((x) => valid(k, x)); else if (valid(k, v)) out[k] = v;
  }
  return { ...empty, ...out };
}
