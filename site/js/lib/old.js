// What the course list no longer carries, read only when something names it. data/past.json: the classes of terms older than core.json goes back, made by the build; `since` on a
// course or professor says that there are some. data/old-courses.json: the title and units of courses last listed before the catalog's first term here.
import { loadJSON } from './data.js';

/** The title that an id spells. */
export const plain = (id) => id.split('-').map((w, i) => (i && /^(a|an|and|as|at|by|for|in|of|on|or|the|to|with)$/.test(w) ? w : w.slice(0, 1).toUpperCase() + w.slice(1))).join(' ');
/** A course is its units, or [units, title] where its id does not spell the title. 0: units not known. */
export const readOld = (j) => new Map(Object.entries(j).map(([id, x]) => { const [u, title = plain(id)] = [x].flat(); return [id, { title, ...(u && { u }) }]; }));
const reading = new WeakMap();
/** The older classes: {off: [offering], oldest first, prof: id -> name}. They also join D.offering, so that a class of a saved plan keeps its facts, and never the lists of D. */
export function loadPast(D) {
  if (!reading.has(D)) reading.set(D, loadJSON('past.json').then((j) => { for (const o of j.offerings) { o.id = `${o.t}-${o.crn}`; if (!D.offering.has(o.id)) D.offering.set(o.id, o); } return (D.past = { off: j.offerings, groups: j.groups, prof: new Map(j.profs.flatMap((p) => [...Object.values(p.was ?? {}), p.id].map((id) => [id, p.name]))) }); }).catch((e) => { reading.delete(D); throw e; }));
  return reading.get(D);
}
/** Makes D.old, Map(id -> {title, u?}), when one of these ids is not in the catalog (an entry with its own name needs none), and reads the older classes when one of these terms needs them.
 *  Without the files such a course has no name, and nothing else changes. */
export async function loadOld(D, ids, terms = []) {
  const lost = !D.old && ids.some((g) => g && !D.group.has(g)); if (D.goesBack && !D.past && (lost || terms.some((t) => t < D.terms[0].code))) await loadPast(D).catch((e) => console.warn(e));
  if (!lost) return;
  try { D.old = readOld(await loadJSON('old-courses.json')); } catch (e) { console.warn(e); }
  if (D.past) { const u = new Map(D.past.off.map((o) => [o.g, o.u])); D.old = new Map([...(D.old ?? []), ...D.past.groups.map((g) => [g.id, { title: g.title, u: u.get(g.id) }])]); }
}
/** Gives every course of these ids a name, also one that no list has any more, such as a class that was listed for a few weeks and then canceled: from the record of old courses, or else from its id, which spells the title. Only for what a student saved: an address may hold anything. */
export async function nameAll(D, ids, terms) {
  await loadOld(D, ids, terms); const lost = ids.filter((g) => g && !D.group.has(g) && !D.old?.has(g));
  if (lost.length) for (const [g, x] of readOld(Object.fromEntries(lost.map((g) => [g, 0])))) (D.old ??= new Map()).set(g, x);
}
