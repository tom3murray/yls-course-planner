// The one way to put a course in the long-term plan, from the list and from its own page: choose a term, or the list "If there's room" (lib/planops.js).
import { h, icon, toast, dialog, mountIn } from '../lib/dom.js';
import { get as read } from '../lib/store.js';
import { termLabel, chance } from '../lib/format.js';
import * as P from '../lib/planops.js';
import * as N from '../lib/nextterm.js';

const NOUN = { schedule: (D) => `your ${termLabel(D.next)} schedule` };
/** Where a course stands: {terms, room}. terms: next semester and after. room: on the list, with no term. */
export function planned(g, { D, store }) {
  const s = store.get(), terms = [...new Set([D.next, ...Object.keys(s.plan).filter((t) => t > D.next)])].filter((t) => N.entriesOf(s, t, D).some((e) => e.g === g)).sort();
  return { terms, room: !terms.length && !!(store.get === read ? P.whereInPlan(g) : P.whereIn(s, D)(g))?.room };
}
/** "In your plan for Fall 2027". '' when it is not in the plan. */
export function planWords(g, { D, store }) {
  const { terms, room } = planned(g, { D, store }), ahead = terms.filter((t) => t > D.next);
  return room ? `On your list “${P.ROOM}”` : [terms[0] === D.next && `On ${NOUN.schedule(D)}`, ahead.length && `${terms[0] === D.next ? 'in' : 'In'} your plan for ${ahead.map(termLabel).join(' and ')}`].filter(Boolean).join(', ');
}
export const planButton = (g, ctx, cls = '', inPlan = 'In plan') => {
  const b = h('button.btn.plan-it' + cls, { type: 'button', 'aria-haspopup': 'dialog', onClick: () => openPlan(g, ctx) });
  b.refresh = () => { const on = !!planWords(g.id, ctx); mountIn(b, on ? [inPlan === 'In plan' && icon('check'), inPlan] : 'Add to plan'); b.classList.toggle('is-on', on); b.setAttribute('aria-label', on ? `${inPlan}: ${g.title}, ${planWords(g.id, ctx)}` : `Add to plan: ${g.title}`); };
  b.refresh(); return b;
};

let opening = false; // a double click must not open it twice
export function openPlan(g, { D, store }) {
  if (opening) return; opening = true;
  const S = () => store.get(), body = h('div.stack'); let close;
  const without = (s, keep) => { // takes it out of every term but one, and from the courses without a term
    const was = P.leaveRoom(s, g.id, D);
    for (const t of planned(g.id, { D, store: { get: () => s } }).terms) if (t !== keep) N.edit(s, t, D, (l) => { l.splice(0, l.length, ...l.filter((e) => e.g !== g.id)); });
    return was;
  };
  const done = (text, fn) => { const undo = store.update('plan', fn); close(); toast(text, { label: 'Undo', onClick: undo }); };
  const noted = (s) => Object.entries(s.plan).flatMap(([k, l]) => (k > D.next ? l : [])).find((e) => e.g === g.id); // what the student noted about it moves along
  const put = (t, crn) => done(t === D.next ? `${g.title} added to ${NOUN.schedule(D)}` : `${g.title} added to ${termLabel(t)}`, (s) => {
    const { crn: _, live, ...own } = noted(s) ?? {}, was = without(s); if (was) Object.assign(own, was); N.edit(s, t, D, (l) => { l.push({ ...own, ...P.makeEntry(g.id, t, D), ...(crn && { crn }) }); });
  });
  const room = () => (planned(g.id, { D, store }).room ? close() : done(`${g.title} added to your list “${P.ROOM}”`, (s) => { const { crn, live, ...own } = noted(s) ?? { g: g.id }; without(s); P.editRoom(s, D, (l) => { l.push(own); }); }));
  const choice = (text, small, on, onClick) => h('button.btn', { type: 'button', 'aria-pressed': String(on), onClick }, h('span', text, small && h('span.small', small)));
  async function draw() {
    const at = planned(g.id, { D, store }), unplaced = choice(P.ROOM, 'No term yet', at.room, room);
    if (!S().profile.start) { // the plan needs to know the student's terms: asked once, here
      const { classCards, saveDates, openDates } = await import('./dates.js');
      return mountIn(body, h('h3', 'First, which class are you in?'), h('div.plan-when', classCards(D).map((x) => choice(x.label, x.text, false, () => { saveDates({ D, store }, { start: x.start, grad: x.grad }); draw().then(() => body.querySelector('button')?.focus()); }))),
        h('p', h('button.btn.link', { type: 'button', onClick: () => { close(); openDates({ D, store, onDone: () => openPlan(g, { D, store }) }); } }, 'I transferred, or I am in a joint degree')), h('div.plan-when', unplaced));
    }
    const s = S(), terms = store.termsOf().filter((t) => t >= D.next && !P.isAway(s, t) && !(t === s.profile.start && !P.isTransfer(s))), secs = terms.includes(D.next) ? P.sections(g.id, D.next, D) : [], fc = terms.filter((t) => t > D.next);
    const now = N.entriesOf(s, D.next, D).find((e) => e.g === g.id), some = secs.length <= 4 ? secs : [];
    const L = termLabel(terms.at(-1) ?? store.termsOf().at(-1)), any = secs.length + fc.length > 0;
    mountIn(body, h('h3', any ? 'When will you take it?' : 'No term is left for this course'), !any && h('p', terms.length ? `It is not offered in ${L}, the last term in your plan. ` : `Your plan ends in ${L}. `,
      h('button.btn.link', { type: 'button', onClick: async () => { const m = await import('./dates.js'); close(); m.openDates({ D, store, onDone: () => openPlan(g, { D, store }) }); } }, 'Change my dates')), h('div.plan-when',
      some.map((o) => choice(termLabel(D.next), o.prof.length ? `With ${o.prof.length > 2 ? `${o.prof[0]} and others` : o.prof.join(' and ')}` : `Section ${o.sec}`, now?.crn === o.crn, () => put(D.next, o.crn))),
      secs.length > some.length && choice(termLabel(D.next), `${secs.length} sections`, !!now, () => put(D.next)),
      fc.map((t) => choice(termLabel(t), chance(P.chanceIn(g.id, t, D)), at.terms.includes(t), () => put(t))), (any || at.room) && unplaced),
    fc.length > 0 && h('p.muted.small', `Terms after ${termLabel(D.next)} are our estimates from past terms.`),
    (at.terms.length > 0 || at.room) && h('p', h('button.btn', { type: 'button', onClick: () => done(`${g.title} removed`, (x) => without(x)) }, at.terms[0] === D.next ? 'Remove from my schedule and plan' : 'Remove from plan')));
  }
  draw().finally(() => { opening = false; }).then(() => { close = dialog(g.title, body); body.closest('dialog').classList.add('plan-dlg'); (body.querySelector('[aria-pressed=true]') ?? body.querySelector('button')).focus(); });
}
