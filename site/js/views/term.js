// #/term/<code>: the schedule of a semester the site has moved on from, to look at, print or put in a calendar. Nothing here can be changed: what was taken is corrected in My plan.
import { h } from '../lib/dom.js';
import { termLabel, andList } from '../lib/format.js';
import { examDays } from '../lib/schedule.js';
import { effectiveTerm, maxUnits, rangeText, titleOf, totalUnits } from '../lib/planops.js';
import { tookIn } from '../lib/store.js';
import { week, tones } from '../components/week.js';
import { openOffering, classTable, byExam, examPeriod, withCatches } from '../components/offer.js';
import { termOver } from '../lib/dates.js';
import { before } from '../components/turn.js';
/** The units of a finished term are those of My plan: what its record says was taken, also work that is no class. -> {units, wait, rest, more}
 *  wait, rest: the classes of its schedule that the record does not count, waitlisted or for another reason. more: what it counts beside them, by name. */
export function termRecord(s, term, D) {
  const { entries, origin } = effectiveTerm(s, term, D), took = origin === 'before' ? tookIn(s, term, D) : entries, x = s.sched[term], { picks } = x.list[x.active], list = picks.map((c) => D.offering.get(`${term}-${c}`)).filter(Boolean);
  const is = (e, o) => (e.crn ? e.crn === o.crn : e.g === o.g), out = list.filter((o) => !took.some((e) => is(e, o))), waits = (o) => s.bids[term]?.status?.[o.crn] === 'wait';
  return { units: rangeText(totalUnits(took, term, D), maxUnits(took, term, D)), wait: out.filter(waits), rest: out.filter((o) => !waits(o)), more: took.filter((e) => !picks.includes(e.crn) && !list.some((o) => is(e, o))).map((e) => titleOf(e, D)) };
}
export async function mount(el, { D, store, params: [term] }) {
  const s = store.get(), all = before(s, D); if (term === D.next || !all.length) { location.replace('#/'); return; } if (!all.includes(term)) term = all[0];
  await withCatches().catch(() => {});
  const ctx = { D, store, term, look: true }, name = termLabel(term), x = s.sched[term], cur = x.list[x.active], list = cur.picks.map((c) => D.offering.get(term + '-' + c)).filter(Boolean), gone = cur.picks.filter((c) => !D.offering.has(term + '-' + c)).map((c) => D.group.get(x.g?.[c])?.title ?? `Class ${c}`);
  const { units, wait, rest, more } = termRecord(s, term, D), when = [examPeriod(list, cur.paper), ...examDays(list.filter((o) => !cur.paper?.includes(o.crn)))].filter(Boolean).join('. ');
  const wk = week({ offerings: list, onPick: (o) => openOffering(o, ctx) }); wk.set({ offerings: list, wait: new Set(wait), ask: new Set(rest), fill: 560, key: rest.length ? 'Dashed: not counted' : 'Dashed: waitlisted' });
  el.append(h('div.page.next.is-past', h('header.next-head', h('h1', { tabindex: -1 }, `${name} schedule`),
    h('div.next-acts', h('button.btn', { type: 'button', onClick: async () => (await import('../components/share.js')).openCalendar({ store, term, list }) }, 'Add to calendar'), h('button.btn', { type: 'button', onClick: () => print() }, 'Print')),
    h('div.next-line', h('p.next-sum', h('strong', units)))),
  h('p.turn-line', wait.length > 0 && `Waitlisted when add/drop ended: ${andList(wait.map((o) => o.title))}. `, rest.length > 0 && `Not confirmed, so not counted: ${andList(rest.map((o) => o.title))}. `, more.length > 0 && `Also counted: ${andList(more)}. `, gone.length > 0 && `No longer in the YLS catalog: ${andList(gone)}. `, `To ${rest.length ? 'confirm' : 'correct'} what you ${termOver(term) ? 'took' : 'are taking'}, go to `, h('a', { href: '#/plan' }, 'My plan'), '.', all.length > 1 && [' Earlier: ', all.filter((c) => c !== term).map((c, i) => [i > 0 && ', ', h('a', { href: '#/term/' + c }, termLabel(c))])]),
  wk.el, h('section.next-mine', h('header', h('h2', 'My classes'), when && h('p.muted.small', when)), classTable(byExam(list), { D, store, tones: tones(list), look: true }))));
  return { space: 'next' };
}
