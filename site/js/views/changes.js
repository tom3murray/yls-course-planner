// #/changes: recent catalog changes, grouped by day.
import { h, mountIn } from '../lib/dom.js';
import { termLabel } from '../lib/format.js';
import { loadChanges, matcher, isNew, latestAt, markSeen, describe, courseHref, kindOf, KINDS } from '../lib/changes.js';

const PAGE = 100;
const ago = (iso) => {
  const min = Math.max(0, Math.round((Date.now() - Date.parse(iso)) / 60000));
  const say = (n, w) => `${n} ${w}${n === 1 ? '' : 's'} ago`;
  return min < 1 ? 'just now' : min < 60 ? say(min, 'minute') : min < 48 * 60 ? say(Math.floor(min / 60), 'hour') : say(Math.floor(min / 1440), 'day');
};
const day = (iso) => new Date(iso).toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric', year: 'numeric' });

export async function mount(el, { D, store }) {
  const stale = !(Date.now() - Date.parse(D.checkedAt) < 24 * 3600e3);
  const head = [
    h('h1', 'Catalog changes'),
    h('p.muted', `Checked ${ago(D.checkedAt)}.`),
    stale && h('p.changes-stale', 'The catalog has not been checked for more than a day, so this list may be out of date. Confirm anything important on YLS:Courses.'),
    D.notice && h('p.changes-notice', h('strong', 'Notice from YLS:Courses: '), D.notice),
  ];
  let all;
  try { all = await loadChanges(); }
  catch (e) {
    console.warn(e);
    mountIn(el, h('div.page.changes-page', head, h('p', 'The list of changes did not load. Check your connection, then reload.')));
    return;
  }
  // Remember what was new on arrival, then count it as seen.
  const seen = store.get().prefs.changes?.seen;
  markSeen(store, latestAt(all, D));

  let limit = PAGE;
  const list = h('div.changes-list');
  const mineBox = h('input', { type: 'checkbox', onChange: () => redraw() });
  const select = (label, options) => h('select.input', { 'aria-label': label, onChange: () => redraw() }, options.map(([value, text]) => h('option', { value }, text)));
  const termSel = select('Term', [['', 'All terms'], ...[...new Set(all.map((e) => e.t))].sort().reverse().map((t) => [t, termLabel(t)])]);
  const kindSel = select('Kind of change', KINDS);
  const redraw = () => { limit = PAGE; draw(); };

  function draw() {
    const why = matcher(store.get(), D);
    const found = all.filter((e) => (!mineBox.checked || why(e)) && (!termSel.value || e.t === termSel.value) && (!kindSel.value || kindOf(e) === kindSel.value));
    if (!found.length) {
      mountIn(list, h('p.changes-empty', !all.length ? 'No changes have been recorded yet. The site compares each new read of the catalog with the one before, and anything that differs will be listed here.'
        : mineBox.checked ? 'None of the recorded changes touch your picks, plan or interests.' : 'No recorded changes match these filters.'));
      return;
    }
    const days = new Map();
    for (const e of found.slice(0, limit)) { const d = day(e.at); if (!days.has(d)) days.set(d, []); days.get(d).push(e); }
    const WHY = { pick: 'In your schedule', plan: 'In your plan', interest: 'On your interest list' };
    mountIn(list,
      [...days].map(([d, entries]) => h('section', h('h2', d), h('ul', entries.map((e) => {
        const href = courseHref(e, D), w = why(e);
        return h('li',
          h('div.row', href ? h('a.changes-title', { href }, e.title) : h('span.changes-title', e.title),
            h('span.muted.small', termLabel(e.t)), w && h('span.tag.ok', WHY[w]), seen && isNew(e, seen) && h('span.tag.warn', 'New')),
          h('p', describe(e)));
      })))),
      found.length > limit && h('button.btn', { type: 'button', onClick: () => { limit += PAGE; draw(); } }, `Show more changes (${found.length - limit} left)`));
  }

  mountIn(el, h('div.page.changes-page', head,
    all.length > 0 && h('div.changes-filters', h('label.changes-mine', mineBox, ' My courses only'), termSel, kindSel),
    list));
  draw();
}
