// The two halves of a clinic, its seminar and its fieldwork, and how one gets into it. The first page needs this much of
// lib/filters.js and lib/relations.js, which pass it on and load later. One whose halves are taken together is one line of the list.
import { denies, spares } from './denies.js';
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
  const l = String(html ?? '').replace(/<[^>]+>|&nbsp;/g, ' ').replace(/\s+/g, ' ').split(/(?<=[.!?;])\s/), perm = l.some((s) => /permission of (the )?instructors?\b/i.test(s) && !denies(s)), app = l.some((s) => /\b(submit|upload|provide)\b[^.]{0,140}\b(statement|paragraph|resume|résumé|CV)\b/i.test(s) && !spares(s));
  return perm ? `Needs the professor’s permission${app ? ' and an application' : ''}` : app ? 'Needs an application' : 'Ask the clinic how to enroll';
}
/** The other half that must be taken in the same term. Several results are alternatives: any one is enough. picks: crns or offerings. */
export function missingPair(o, picks, D) {
  if (!o.pair?.length) return []; const have = new Set((picks ?? []).map((x) => x?.crn ?? x));
  return o.pair.some((c) => have.has(c)) ? [] : o.pair.map((c) => D.offering.get(`${o.t}-${c}`)).filter(Boolean);
}
/** The other half of o that is in `list` only because of it, so that it goes where o goes. */
export function halvesWith(o, list) {
  const pair = (a, b) => !!(a.pair?.includes(b.crn) || b.pair?.includes(a.crn));
  return list.filter((x) => x.crn !== o.crn && pair(o, x) && !list.some((y) => y.crn !== o.crn && y.crn !== x.crn && pair(y, x)));
}
