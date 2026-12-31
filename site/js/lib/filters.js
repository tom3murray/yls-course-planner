// Which of next term's classes to show: the filters, what each one means, and the order of the list.
import { honorsStatus } from './honors.js';
import { clashesWith } from './schedule.js';

export const NONE = { q: '', fit: false, days: [], units: [], work: '', small: false, nocap: false, en: [], req: [] };
export const COUNTS = { exp: 'Experiential', pr: 'Professional responsibility', ccc: 'Cross-cultural', crim: 'Criminal law' };
// A link from another page can ask for one thing, such as #/next/pr.
export const askedFor = (k) => (COUNTS[k] ? { req: [k] } : k === 'writing' ? { work: 'noexam' } : k === 'small' ? { nocap: true } : null);
const counts = (o, k) => (o.req ?? []).includes(k) || (k === 'crim' && /^criminal law and administration/i.test(o.title));
/** size: offering -> students last time, or null. A class with at most 15 seats is small whatever happened before. */
const SMALL = 15;
export function keeps(o, f, { picks = [], size } = {}) {
  // First-term courses are assigned, not chosen, so they show only when someone searches for one.
  if (!f.q.trim() && (o.req ?? []).includes('first') && !picks.some((p) => p.id === o.id)) return false;
  if (f.days.length && !(o.m.length && o.m.every((m) => f.days.includes(m[0])))) return false;
  if (f.fit && clashesWith(o, picks).length) return false;
  if (f.small && !(o.cap <= SMALL || (size?.(o) ?? Infinity) <= SMALL)) return false;
  if (f.units.length && !f.units.some((u) => (u === 4 ? (o.u2 ?? o.u) >= 4 : o.u <= u && u <= (o.u2 ?? o.u)) || (u === 1 && o.u < 1))) return false;
  if (f.en.length && !f.en.includes(o.en)) return false;
  const ev = o.ev ?? '';
  if (f.work === 'exam' && !/exam/i.test(ev)) return false;
  if (f.work === 'noexam' && (!/paper/i.test(ev) || /exam (and paper )?required|exam and paper/i.test(ev))) return false;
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
