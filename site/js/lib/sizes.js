// Actual enrollment and seat caps of past classes, from data/enrollment.json. The maintainer refreshes that file with
// scripts/update-enrollment.mjs. It holds {terms: {term: {crn: [enrolled, seats or 0]}}} and never the coming term.
import { D as coreD, loadJSON } from './data.js';

let terms = null, loading = null;
export const useSizes = (t) => { terms = t; }; // tests
/** Loads the file once and fires `sizes-changed`. Without it the site works, and enrollment reads as not known. A failed try may be repeated. */
export const loadSizes = () => (loading ??= loadJSON('enrollment.json').then((j) => {
  if (!j?.terms || typeof j.terms !== 'object') throw new Error('enrollment.json has no terms');
  terms = j.terms; dispatchEvent(new CustomEvent('sizes-changed')); return true;
}).catch((e) => { console.warn(e); loading = null; return false; }));
export const sizesLoaded = () => !!terms;

/** {n, cap} of one offering; either may be null. null when neither is known. Enrollment in the coming term is never final, so it is not given. */
export function sizeOf(o, D = coreD) {
  if (!o) return null;
  const row = terms?.[o.t]?.[o.crn], n = row && !(D && o.t >= D.next) ? row[0] : null, cap = o.cap ?? (row?.[1] || null);
  return n == null && cap == null ? null : { n, cap };
}
/** The most recent past enrollment of this course, the same professor preferred: {n, cap, term, prof, sameProf}|null. */
export function lastSize(o, D = coreD) {
  if (!terms || !o || !D) return null;
  const past = (D.group.get(o.g)?.off ?? []).filter((x) => x.t < o.t).map((x) => ({ x, ...sizeOf(x, D) })).filter((y) => y.n > 0);
  const same = past.filter((y) => y.x.prof.some((p) => o.prof.includes(p)));
  const [top] = (same.length ? same : past).sort((a, b) => b.x.t.localeCompare(a.x.t) || (b.x.sec === o.sec) - (a.x.sec === o.sec) || b.n - a.n);
  return top ? { n: top.n, cap: top.cap, term: top.x.t, prof: top.x.prof, sameProf: same.length > 0 } : null;
}
