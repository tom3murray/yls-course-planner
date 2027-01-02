// "A class on your schedule changed" notice: one short line above the week. Returns null when there is nothing to say.
import { h } from '../lib/dom.js';
import { termLabel } from '../lib/format.js';
import { changesFor, loadChanges, latestAt, markSeen } from '../lib/changes.js';

export async function changeBanner({ D, store }) {
  let all, mine;
  try {
    all = await loadChanges();
    // First visit: start counting from now instead of listing history the student never saw.
    if (!store.get().prefs.changes?.seen) { markSeen(store, latestAt(all, D)); return null; }
    mine = await changesFor(store.get(), D);
  } catch (e) { console.warn(e); return null; }
  // Classes on a schedule, with what can be checked here, and a course of the plan that is offered after all. A class that is gone from the schedule has its own line on the page, and one that was only waited for has not.
  mine = mine.filter((e) => e.t <= D.next && (e.why === 'wait' ? e.field !== 'desc' : e.why === 'pick' ? e.kind === 'changed' && e.field !== 'desc' : e.kind === 'added' && e.why !== 'section'));
  if (!mine.length) return null;
  const { describe } = await import('../lib/changewords.js'), [e] = mine, titles = [...new Set(mine.map((x) => x.title))];
  const el = h('div.changes-line', { role: 'status' },
    h('p', mine.length === 1 ? `${e.title}${e.t < D.next ? `, ${termLabel(e.t)},` : ''} ${describe(e)}${{ pick: '', wait: ` You ${e.kind === 'removed' ? 'were' : 'are'} on its waitlist.` }[e.why] ?? ' It is in your plan.'}` : `News on ${titles.length > 3 ? `${titles.slice(0, 2).join(', ')} and ${titles.length - 2} more classes` : [titles.slice(0, -1).join(', '), titles.at(-1)].filter(Boolean).join(' and ')} since your last visit.`),
    mine.length > 1 && h('a.btn.link', { href: '#/changes' }, 'See what changed'),
    h('button.btn.link', { type: 'button', onClick: () => { markSeen(store, latestAt(all, D)); el.remove(); document.querySelector('main h1').focus({ preventScroll: true }); } }, 'Got it'));
  return el;
}
