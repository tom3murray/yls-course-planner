// Courses last listed before the first term we cover (data/old-courses.json), for a saved plan, a link or a backup that still names one.
// Read only when that happens. A course is its units, or [units, title] where its id does not spell the title. 0: units not known.
import { loadJSON } from './data.js';

const plain = (id) => id.split('-').map((w, i) => (i && /^(a|an|and|as|at|by|for|in|of|on|or|the|to|with)$/.test(w) ? w : w.slice(0, 1).toUpperCase() + w.slice(1))).join(' ');
export const readOld = (j) => new Map(Object.entries(j).map(([id, x]) => { const [u, title = plain(id)] = [x].flat(); return [id, { title, ...(u && { u }) }]; }));
/** Makes D.old, Map(id -> {title, u?}), when one of these ids is not in the catalog (an entry with its own name needs none). Without the file such a course has no name, and nothing else changes. */
export async function loadOld(D, ids) {
  if (D.old || !ids.some((g) => g && !D.group.has(g))) return;
  try { D.old = readOld(await loadJSON('old-courses.json')); } catch (e) { console.warn(e); }
}
