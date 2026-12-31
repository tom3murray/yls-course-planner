// "A class on your schedule changed" notice: one short line above the week. Returns null when there is nothing to say.
import { h } from '../lib/dom.js';
import { changesFor, loadChanges, latestAt, markSeen, describe } from '../lib/changes.js';

export async function changeBanner({ D, store }) {
  let all, mine;
  try {
    all = await loadChanges();
    // First visit: start counting from now instead of listing history the student never saw.
    if (!store.get().prefs.changes?.seen) { markSeen(store, latestAt(all, D)); return null; }
    mine = await changesFor(store.get(), D);
  } catch (e) { console.warn(e); return null; }
  // Only classes on a schedule, and only what can be checked here. A class that is gone has its own line on the page.
  mine = mine.filter((e) => e.why === 'pick' && e.t === D.next && e.kind === 'changed' && e.field !== 'desc');
  if (!mine.length) return null;
  const count = new Set(mine.map((e) => e.crn)).size;
  const el = h('div.changes-line', { role: 'status' },
    h('p', mine.length === 1 ? `${mine[0].title} ${describe(mine[0])}` : `${count === 1 ? `${mine[0].title} has` : `${count} of your classes have`} changed since your last visit.`),
    mine.length > 1 && h('a.btn.link', { href: '#/changes' }, 'See what changed'),
    h('button.btn.link', { type: 'button', onClick: () => { markSeen(store, latestAt(all, D)); el.remove(); document.querySelector('main h1').focus({ preventScroll: true }); } }, 'Got it'));
  return el;
}
