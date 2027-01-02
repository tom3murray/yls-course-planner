// What was planned for a semester goes on its schedule as soon as that is the next one, whichever page is open, so that a class taken off later stays off.
import { get } from './store.js';
import { settle } from './nextterm.js';
import { tidily } from './copied.js';
export function planned(D) {
  const of = (x) => JSON.stringify([x.plan[D.next], x.sched[D.next]]), copy = structuredClone(get());
  settle(copy, D); if (of(copy) !== of(get())) tidily((x) => settle(x, D));
}
