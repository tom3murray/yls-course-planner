// Which of the eight class colors a course has on the student's schedules. Saved with the schedule (sched[term].c), so that a class keeps its color through reloads, in Compare and everywhere else.
import { inMap } from './format.js';
export const ORDER = [0, 3, 1, 5, 2, 4, 7, 6]; // neighbors in this list look least alike: blue, gold, green, pink, violet, teal, lime, indigo

/** x: state.sched[term] with x.g (class -> course). Gives a color to every course that has none, different from those beside it. The color of a class that left waits for it as long as others are free. */
export function assignTones(x) {
  const c = { ...x.c }, of = (g) => inMap(c, g), lists = x.list.map((l) => [...new Set([...l.picks, ...(l.out ?? [])].map((crn) => x.g?.[crn]).filter(Boolean))]);
  for (const l of lists) l.forEach((g, i) => {
    if (of(g) != null && !l.slice(0, i).some((y) => of(y) === of(g))) return;
    const near = new Set(lists.filter((y) => y.includes(g)).flat().filter((y) => y !== g).map(of)), ever = new Set(Object.values(c));
    c[g] = ORDER.find((t) => !near.has(t) && !ever.has(t)) ?? ORDER.find((t) => !near.has(t)) ?? of(g) ?? ORDER[i % 8];
  });
  if (Object.keys(c).length) x.c = c;
}
/** Course -> color for a list of classes: the saved ones first, and others for classes that are only being looked at. */
export function tonesFor(list, saved = {}) {
  const m = new Map(), used = new Set(), own = new Set(Object.values(saved)), put = (g, t) => { used.add(t); m.set(g, t); };
  for (const { g } of list) if (!m.has(g) && inMap(saved, g) != null && !used.has(saved[g])) put(g, saved[g]);
  for (const { g } of list) if (!m.has(g)) put(g, ORDER.find((t) => !used.has(t) && !own.has(t)) ?? ORDER.find((t) => !used.has(t)) ?? ORDER[m.size % 8]);
  return m;
}
