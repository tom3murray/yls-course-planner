// "Your courses changed" notice. Returns null when there is nothing to say.
import { h } from '../lib/dom.js';
import { changesFor, loadChanges, latestAt, markSeen, describe, courseHref } from '../lib/changes.js';
import { termLabel } from '../lib/format.js';


export async function changeBanner({ D, store }) {
  let all, mine;
  try {
    all = await loadChanges();
    // First visit: start counting from now instead of listing history the student never saw.
    if (!store.get().prefs.changes?.seen) { markSeen(store, latestAt(all, D)); return null; }
    mine = await changesFor(store.get(), D);
  } catch (e) { console.warn(e); return null; }
  if (!mine.length) return null;
  const count = new Set(mine.map((e) => e.g ?? e.crn)).size;
  const el = h('div.changes-banner', { role: 'status' },
    h('p.changes-banner-title', h('strong', `${count} of your courses changed since your last visit.`)),
    h('ul', mine.slice(0, 3).map((e) => {
      const href = courseHref(e, D);
      return h('li', href ? h('a', { href }, e.title) : h('span', e.title), ` (${termLabel(e.t)}): ${describe(e)}`);
    })),
    h('div.row',
      h('a.btn', { href: '#/changes' }, mine.length > 3 ? `See all ${mine.length} changes` : 'See all changes'),
      h('button.btn', { type: 'button', onClick: () => { markSeen(store, latestAt(all, D)); el.remove(); } }, 'Dismiss')));
  return el;
}
