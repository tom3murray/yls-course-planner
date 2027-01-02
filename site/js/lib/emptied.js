// The browser, or a program that cleans it, emptied the storage while a tab was open. store.js keeps what the tab still had until it closes, and app.js offers it.
// It is not saved again unasked: the student may have meant it, on a computer that others use.
import { blank, lostHere, norm, replaceAll, snap, takeBack, update } from './store.js';
import { setChanged } from './copied.js';

/** had, with what cur holds beyond an empty planner on top of it. Both as snap() has them, parsed. Changes cur. */
function joined(had, cur) {
  const none = norm(blank()), one = (s) => s.plans.list[s.plans.active];
  for (const x of [cur, none]) Object.assign(one(x), { id: one(had).id, name: one(had).name });
  for (const [t, x] of Object.entries(cur.sched)) { x.list.forEach((l, i) => { l.name = had.sched[t]?.list[i]?.name ?? l.name; }); none.sched[t] = { active: x.active, list: x.list.map(({ name }) => ({ name, picks: [] })) }; }
  return takeBack(cur, none, had);
}
/** Brings back what the tab had, with what was added since. */
export function bringBack() {
  update('look', () => {}); const x = lostHere(); if (!x) return; // first what another tab has saved meanwhile
  const cur = JSON.parse(snap()), added = ({ v, prefs, ...s }) => JSON.stringify(s), fresh = added(cur) === added(norm(blank()));
  const s = [...x.texts.slice(1).map((t) => JSON.parse(t)), cur].reduce(joined, JSON.parse(x.texts[0])); lostHere(true); replaceAll({ ...s, plan: s.plans.list[s.plans.active].plan }); if (fresh && x.texts.length < 2) setChanged(x.at); // nothing new: it was last changed then, not now
}
