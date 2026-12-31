// Which of next term's classes to show: the filters, what each one means, and the order of the list.
import { ENROLL } from './format.js';
import { honorsStatus } from './honors.js';
import { clashesWith } from './schedule.js';

export const NONE = { q: '', fit: false, days: [], units: [], work: '', nocap: false, en: [], req: [] };
export const COUNTS = { exp: 'Experiential', pr: 'Professional responsibility', ccc: 'Cross-cultural', crim: 'Criminal law' };
const OPTIONS = { days: [1, 2, 3, 4, 5, 6, 7], units: [1, 2, 3, 4], work: ['', 'exam', 'noexam'], en: Object.keys(ENROLL), req: Object.keys(COUNTS) };
// Saved filters come back only if the panel still has a control for them. A search is never saved.
export const cleanFilters = (f) => Object.fromEntries(Object.entries(NONE).map(([k, d]) => {
  const v = f?.[k], ok = OPTIONS[k];
  if (Array.isArray(d)) return [k, Array.isArray(v) ? [...new Set(v.filter((x) => ok.includes(x)))] : []];
  return [k, k !== 'q' && typeof v === typeof d && (!ok || ok.includes(v)) ? v : d];
}));
// A link from another page can ask for one thing, such as #/next/pr.
export const askedFor = (k) => (COUNTS[k] ? { req: [k] } : k === 'writing' ? { work: 'noexam' } : k === 'small' ? { nocap: true } : null);
const counts = (o, k) => (o.req ?? []).includes(k) || (k === 'crim' && /^criminal law and administration/i.test(o.title));
export function keeps(o, f, { picks = [] } = {}) {
  // First-term courses are assigned, not chosen, so they show only when someone searches for one.
  if (!f.q.trim() && (o.req ?? []).includes('first') && !picks.some((p) => p.id === o.id)) return false;
  if (f.days.length && !(o.m.length && o.m.every((m) => f.days.includes(m[0])))) return false;
  if (f.fit && clashesWith(o, picks).length) return false;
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
const addOn = (o) => /fieldwork|directed (research|reading)|supervised|independent (writing|study|research)/i.test(o.title) || (!o.m.length && /^advanced /i.test(o.title));
export const byTitle = (list) => [...list].sort((a, b) => addOn(a) - addOn(b) || bare(a).localeCompare(bare(b)) || a.sec.localeCompare(b.sec));
export const countFilters = (f) => Object.entries(f).filter(([k, v]) => k !== 'q' && (Array.isArray(v) ? v.length : v)).length;
