// When the site moves on to the following semester (scripts/nextterm.mjs decides when), and what the student sees of it on the Schedule page:
// before: that the next term is being posted. Once after: what changed and where the old schedule went. Until its exams end: the way back to it.
import { h } from '../lib/dom.js';
import { termLabel, yaleDay, andList } from '../lib/format.js';
import { lastDay, termOver } from '../lib/dates.js';
import { loadAll } from '../lib/data.js';
import { canceled, isAway, sorted, tookIn } from '../lib/store.js';
const n = (k, w) => `${k} ${w}${k === 1 ? '' : 'es'}`;
export { lastDay };
/** The terms before the one being planned that have a schedule here, the latest first. */
export const before = (s, D) => Object.keys(s.sched).filter((t) => t < D.next && !isAway(s, t) && (s.sched[t].list[s.sched[t].active] ?? s.sched[t].list[0]).picks.length).sort().reverse();
/** What YLS has posted of the semester after this one, in the words of every page that says it. '' without one, and while our list is old (components/age.js): then nobody knows how far it is, and no page moves on by itself. */
export const soonLine = (D) => { const x = D.freshness?.old ? null : (D.posting ?? []).find((p) => p.code > D.next && !p.code.endsWith('02'));
  return !x ? '' : x.from ? `${x.label} classes are posted. This page moves to them once add/drop ends.` : `YLS is posting ${x.label}: ${n(x.count, 'class')} so far.`; };
/** What was waitlisted when the term was over for add/drop, and so was not counted as taken. */
const waited = (s, t, D) => { const x = s.sched[t], m = s.bids[t]?.status ?? {}; const took = tookIn(s, t, D); return x.list[x.active].picks.filter((c) => m[c] === 'wait' && !took.some((e) => e.crn === c)).map((c) => D.offering.get(`${t}-${c}`)?.title).filter(Boolean); };
/** -> {moved, old, soon: soonLine()} or null. Pure, for the page and its tests. */
const dropped = (s, t, D) => { const x = s.sched[t]; return x.list[x.active].picks.filter((c) => canceled({ g: c, crn: c }, t, D)).length; }; // no longer in the catalog
export function turnOf(s, D, today = yaleDay()) {
  const [t] = before(s, D), old = t && lastDay(t) >= today ? t : null, was = s.prefs.term, moved = t && !termOver(D.next, today) && was !== D.next && (!was || was < D.next) ? t : null;
  const soon = soonLine(D); return moved || old || soon ? { moved, old, soon } : null;
}
export function turnLine({ D, store }) {
  const s = store.get(), x = turnOf(s, D), here = D.nextTerm.label, seen = () => store.update('term seen', (y) => { y.prefs.term = D.next; }); if (!x?.moved && s.prefs.term !== D.next) seen(); if (!x) return null;
  const link = (t, text) => h('a', { href: '#/term/' + t }, text);
  if (x.moved) { const t = termLabel(x.moved), said = h('span'), asks = () => sorted(store.get(), x.moved, D).ask.length > 0;
    const say = (open, but, later = '') => said.replaceChildren(...(open ? [' ', h('a', { href: '#/plan' }, `Confirm your ${t} classes`), ' in My plan. ', later] : [` Your ${t} classes are in My plan${but}. `])); say(!s.sched[x.moved].done || asks(), '');
    const el = h('div.turn-line.is-new', h('p', h('strong', `This page now plans ${here}.`), said, link(x.moved, `Open your ${t} schedule`), '.'),
      h('button.btn.link', { type: 'button', onClick: () => { seen(); el.replaceWith(turnLine({ D, store }) ?? ''); document.querySelector('main h1').focus({ preventScroll: true }); } }, 'Got it'));
    loadAll().then(() => { const w = waited(s, x.moved, D), open = new Set(sorted(store.get(), x.moved, D).ask.map((e) => D.offering.get(`${x.moved}-${e.crn}`)?.title)), c = dropped(s, x.moved, D); const back = w.filter((x) => !open.has(x)); say(asks(), [w.length && `, except ${andList(w)}, which you marked Waitlisted`, c && `, ${w.length ? 'and' : 'except'} ${n(c, 'class')} no longer in the catalog`].filter(Boolean).join(''), back.length ? `${andList(back)}, which you marked Waitlisted, ${back.length > 1 ? 'are' : 'is'} not among them. ` : ''); }).catch(() => {}); return el; } // the titles of earlier terms come after the first screen
  return h('p.turn-line', x.old && link(x.old, `Your ${termLabel(x.old)} schedule`), x.old && x.soon && ' ', x.soon);
}
