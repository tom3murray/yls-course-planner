// Asks the browser to keep this site's storage when it makes room, once in a visit and only for a student who has saved something.
// Chrome, Edge and Safari answer by themselves, and a later visit may get another answer. Firefox would put a question on the screen, so it is left alone.
// It does not stop Safari from clearing a site that is not used: only a copy elsewhere helps there, or the app on the Home Screen.
import { get, subscribe } from './store.js';

const some = (o) => Object.keys(o ?? {}).length > 0;
/** Has the student saved something they would miss? Their year alone is not enough. */
export const hasWork = (s) => some(s.interest) || some(s.notes) || Object.values(s.sched).some((x) => x.list.some((l) => l.picks.length || l.out?.length)) || [s.plan, ...s.plans.list.map((p) => p.plan)].some((p) => Object.values(p ?? {}).some((l) => l.length));
const asks = (nav) => /\bGecko\//.test(nav.userAgent); // Firefox alone: the others say "like Gecko"
export function keepStorage(nav = navigator) {
  if (!nav.storage?.persist || asks(nav)) return;
  const ask = async () => { try { if (!(await nav.storage.persisted())) await nav.storage.persist(); } catch { /* not allowed here: nothing changes */ } };
  if (hasWork(get())) return void ask();
  const off = subscribe((s) => { if (hasWork(s)) { off(); ask(); } });
}
