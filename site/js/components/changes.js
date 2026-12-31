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
  // A course that is gone matters most, so it is named in the first line.
  const gone = [...new Set(mine.filter((e) => e.kind === 'removed').map((e) => e.title))];
  const rest = gone.length <= 3 ? mine.filter((e) => e.kind !== 'removed') : mine; // do not say it twice
  const title = gone.length === 1 ? `${gone[0]} was removed from the catalog.` : gone.length ? `${gone.length} of your courses were removed from the catalog: ${gone.slice(0, 3).join('; ')}${gone.length > 3 ? '; and more' : ''}.`
    : `${count} of your courses changed since your last visit.`;
  const el = h('div.changes-banner', { role: 'status' },
    h('p.changes-banner-title', h('strong', title)),
    rest.length > 0 && h('ul', rest.slice(0, 3).map((e) => {
      const href = courseHref(e, D);
      return h('li', href ? h('a', { href }, e.title) : h('span', e.title), ` (${termLabel(e.t)}): ${describe(e)}`);
    })),
    h('div.row',
      h('a.btn', { href: '#/changes' }, mine.length > 3 ? `See all ${mine.length} changes` : 'See all changes'),
      h('button.btn', { type: 'button', onClick: () => { markSeen(store, latestAt(all, D)); el.remove(); } }, 'Dismiss')));
  return el;
}
