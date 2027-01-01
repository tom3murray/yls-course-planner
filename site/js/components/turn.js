// When the site moves on to the following semester (scripts/nextterm.mjs decides when), and what the student sees of it on the Schedule page:
// before: that the next term is being posted. Once after: what changed and where the old schedule went. Until its exams end: the way back to it.
import { h } from '../lib/dom.js';
import { termLabel, yaleDay, andList } from '../lib/format.js';
import { TERM_DATES } from '../lib/dates.js';
import { loadAll } from '../lib/data.js';
const n = (k, w) => `${k} ${w}${k === 1 ? '' : 'es'}`;
/** The last day of a term, exams included. Without a calendar the usual one. */
export const lastDay = (t) => TERM_DATES[t]?.exams?.[1] ?? t.slice(0, 4) + (t.endsWith('03') ? '-12-22' : '-05-20');
/** The terms before the one being planned that have a schedule here, the latest first. */
export const before = (s, D) => Object.keys(s.sched).filter((t) => t < D.next && (s.sched[t].list[s.sched[t].active] ?? s.sched[t].list[0]).picks.length).sort().reverse();
/** What was waitlisted when the term was over for add/drop, and so was not counted as taken. */
const waited = (s, t, D) => { const x = s.sched[t], m = s.bids[t]?.status ?? {}; return x.list[x.active].picks.filter((c) => m[c] === 'wait').map((c) => D.offering.get(`${t}-${c}`)?.title).filter(Boolean); };
/** -> {moved, old, soon} or null. Pure, for the page and its tests. */
export function turnOf(s, D, today = yaleDay()) {
  const [t] = before(s, D), old = t && lastDay(t) >= today ? t : null, was = s.prefs.term, moved = t && was !== D.next && (!was || was < D.next) ? t : null;
  const soon = (D.posting ?? []).find((p) => p.code > D.next && !p.code.endsWith('02')) ?? null; return moved || old || soon ? { moved, old, soon } : null;
}
export function turnLine({ D, store }) {
  const s = store.get(), x = turnOf(s, D), here = D.nextTerm.label, seen = () => store.update('term seen', (y) => { y.prefs.term = D.next; }); if (!x?.moved && s.prefs.term !== D.next) seen(); if (!x) return null;
  const link = (t, text) => h('a', { href: '#/term/' + t }, text);
  if (x.moved) { const t = termLabel(x.moved), but = h('span');
    const el = h('div.turn-line.is-new', h('p', h('strong', `This page now plans ${here}.`), ` Your ${t} classes are in My plan`, but, '. ', link(x.moved, `Open your ${t} schedule`), '.'),
      h('button.btn.link', { type: 'button', onClick: () => { seen(); el.replaceWith(turnLine({ D, store }) ?? ''); document.querySelector('main h1').focus({ preventScroll: true }); } }, 'Got it'));
    loadAll().then(() => { const w = waited(s, x.moved, D); if (w.length) but.textContent = `, except ${andList(w)}, which you marked Waitlisted`; }).catch(() => {}); return el; } // the titles of earlier terms come after the first screen
  const say = x.soon && (x.soon.from ? `${x.soon.label} classes are posted. This page moves to them once add/drop ends.` : `YLS is posting ${x.soon.label}: ${n(x.soon.count, 'class')} so far. This page moves there once most are listed.`);
  return h('p.turn-line', x.old && link(x.old, `Your ${termLabel(x.old)} schedule`), x.old && say && ' ', say);
}
