// Read-only view of a classmate's schedule or plan, from a link: #/s/<payload>
import { h, mountIn, toast } from '../lib/dom.js';
import { termLabel, timeRange, DAYS_LONG, meets } from '../lib/format.js';
import * as P from '../lib/planops.js';
import { edit } from '../lib/nextterm.js';
import { decodeShare } from '../lib/share.js';
import { totals, conflicts } from '../lib/schedule.js';
import { week } from '../components/week.js';
import { offeringRow } from '../components/offer.js';

const LETTERS = ['A', 'B', 'C'];
// Weekday gaps of an hour or more, 8:30 AM to 6:30 PM, when neither list has class.
function freeTime(list) {
  return [1, 2, 3, 4, 5].map((d) => {
    const busy = list.flatMap((o) => o.m.filter((m) => m[0] === d)).sort((a, b) => a[1] - b[1]);
    const gaps = []; let at = 510;
    for (const [, a, b] of busy) { if (a - at >= 60) gaps.push([at, Math.min(a, 1110)]); at = Math.max(at, b); }
    if (1110 - at >= 60) gaps.push([at, 1110]);
    return [d, gaps.filter(([a, b]) => b - a >= 60)];
  });
}
const unitText = (t) => (t.lo === t.hi ? String(t.lo) : `${t.lo} to ${t.hi}`);

export async function mount(el, { D, store, params }) {
  const data = await decodeShare(params[0]);
  if (!data || data.kind === 'backup') {
    mountIn(el, h('div.page.shared', h('h1', 'This link could not be opened'), h('p', 'It may have been cut off when it was copied. Ask your classmate to send it again, or plan your own schedule.'), h('a.btn.primary', { href: '#/next' }, 'Plan next semester')));
    return;
  }
  return data.kind === 'schedule' ? schedule(el, { D, store, data }) : plan(el, { D, store, data });
}

function schedule(el, { D, store, data }) {
  const { term, crns, name } = data;
  const list = crns.map((c) => D.offering.get(term + '-' + c)).filter(Boolean);
  const gone = crns.length - list.length;
  if (!list.length) { mountIn(el, h('div.page.shared', h('h1', 'These classes are not in the catalog'), h('p', `The link lists classes for ${termLabel(term)} that the planner does not have. They may have been cancelled.`), h('a.btn', { href: '#/courses' }, 'Browse courses'))); return; }
  const t = totals(list);
  const compare = h('div.shared-compare');
  let open = false;
  const toggle = h('button.btn', { type: 'button', 'aria-expanded': 'false', onClick: () => { open = !open; toggle.setAttribute('aria-expanded', String(open)); draw(); } }, 'Compare with mine');
  function draw() {
    if (!open) return compare.replaceChildren();
    const x = store.schedOf(term);
    const mine = (x.list[x.active]?.picks ?? []).map((c) => D.offering.get(term + '-' + c)).filter(Boolean);
    if (!mine.length) return mountIn(compare, h('section.panel', h('h2', 'Compare with mine'), h('p', `You have no classes saved for ${termLabel(term)} yet. Copy this schedule or build your own, then compare.`)));
    const theirs = new Map(list.map((o) => [o.g, o]));
    const both = mine.filter((o) => theirs.has(o.g));
    mountIn(compare, h('section.panel', h('h2', `Compared with your schedule ${x.list[x.active].name}`),
      h('h3', 'Classes you share'),
      both.length ? h('ul', both.map((o) => h('li', o.title, theirs.get(o.g).id === o.id ? ' (same section)' : ' (different sections)'))) : h('p', 'None.'),
      h('h3', 'When you are both free'),
      h('p.small.muted', 'Weekdays, 8:30 AM to 6:30 PM, gaps of an hour or more.'),
      h('dl.shared-free', freeTime([...list, ...mine]).flatMap(([d, gaps]) => [h('dt', DAYS_LONG[d]), h('dd', gaps.length ? gaps.map(([a, b]) => timeRange(a, b)).join(', ') : 'No shared gap')]))));
  }
  const copy = (i) => {
    const undo = store.update('schedule', (s) => {
      const x = (s.sched[term] ??= store.schedOf(term, s));
      x.list[i].picks = list.map((o) => o.crn); x.active = i;
    });
    toast(`Copied into your schedule ${LETTERS[i]}`, { label: 'Undo', onClick: undo });
  };
  const x = () => store.schedOf(term);
  const buttons = h('div.row.shared-actions');
  const drawButtons = () => mountIn(buttons, LETTERS.map((l, i) => {
    const n = x().list[i]?.picks.length ?? 0;
    return h('button.btn' + (i === 0 ? '.primary' : ''), { type: 'button', onClick: () => copy(i) }, `Copy into my schedule ${l}`, n ? h('span.small', ` (replaces ${n})`) : null);
  }), toggle);
  drawButtons();
  const clashes = conflicts(list).length;
  mountIn(el, h('div.page.shared',
    h('h1', `A shared ${termLabel(term)} schedule`),
    h('p', name ? `Named “${name}”. ` : '', 'This is a read-only copy. Nothing of yours changes unless you copy it.'),
    buttons, compare,
    h('p.shared-totals', `${list.length} ${list.length === 1 ? 'class' : 'classes'}, ${unitText(t)} units, ${t.days.size} days a week with class${clashes ? `, ${clashes} time ${clashes === 1 ? 'conflict' : 'conflicts'}` : ''}.`),
    gone > 0 && h('p.tag.warn.shared-wrap', `${gone} ${gone === 1 ? 'class in this link is' : 'classes in this link are'} no longer in the catalog.`),
    h('div.shared-grid', week({ offerings: list }).el, h('div.stack', list.map((o) => offeringRow(o, { D, store, term, onChange: () => {} }))))));
  const off = store.subscribe(() => { drawButtons(); draw(); });
  return { unmount: off };
}

function plan(el, { D, store, data }) {
  const terms = Object.keys(data.plan).sort(), next = D.next;
  const words = (e, t) => { const o = P.offeringOf(e, t, D); return [P.rangeText(P.unitsOf(e, t, D).v, P.unitsOf(e, t, D).max), o ? o.prof.join(', ') : e.g ? '' : P.KINDS[e.kind], o && t === next && meets(o.m)].filter(Boolean).join(' · '); };
  const has = (l, e) => l.some((m) => (e.g ? m.g === e.g : m.custom === e.custom));
  const own = () => Object.values(store.get().plan).some((l) => l.length) || store.picksOf(next).length > 0;
  const view = h('a.btn', { href: '#/plan' }, 'Open my plan');
  const intoMine = () => {
    let added = 0;
    const undo = store.update('plan', (s) => {
      for (const t of terms) edit(s, t, D, (mine) => { for (const e of data.plan[t]) if (!has(mine, e)) { mine.push({ ...e }); added++; } });
      s.profile.start ??= data.start; s.profile.grad ??= data.grad;
    });
    toast(added ? `Added ${added} ${added === 1 ? 'course' : 'courses'} to your plan.` : 'Your plan already has all of these.', added ? { label: 'Undo', onClick: undo } : undefined); view.focus();
  };
  // A separate plan gets their later terms. Finished terms and next semester belong to the student and are the same in every plan.
  const intoNew = () => {
    const before = store.plansOf().list.length, undo = store.addPlan(data.name || 'Shared plan', true);
    if (store.plansOf().list.length === before) return toast('You already have the most plans we can keep. Delete one first.');
    const name = store.plansOf().list.at(-1).name, crns = (data.plan[next] ?? []).map((e) => P.offeringOf(e, next, D)?.crn).filter(Boolean), slot = store.schedOf(next).list.findIndex((x, i, l) => !x.picks.length && i !== store.schedOf(next).active);
    const undo2 = store.update('plan', (s) => {
      for (const t of Object.keys(s.plan)) if (t > next) delete s.plan[t];
      for (const t of terms) if (t > next) s.plan[t] = structuredClone(data.plan[t]);
      if (crns.length && slot >= 0) (s.sched[next] ??= store.schedOf(next, s)).list[slot].picks = crns;
    });
    toast(`Saved their later terms as ${name}.${crns.length && slot >= 0 ? ` Their ${termLabel(next)} courses are in your schedule ${store.schedOf(next).list[slot].name}.` : ''}`, { label: 'Undo', onClick: () => { undo2(); undo(); } }); view.focus();
  };
  const mine = own() && store.get().profile.start;
  mountIn(el, h('div.page.shared',
    h('h1', 'A shared course plan'),
    h('p', data.name ? `Named “${data.name}”. ` : '', 'This is a copy to read. Your own plan stays as it is unless you choose a button below.'),
    h('div.row.shared-actions', mine && h('button.btn.primary', { type: 'button', onClick: intoNew }, 'Copy into a new plan'), h('button.btn' + (mine ? '' : '.primary'), { type: 'button', onClick: intoMine }, 'Copy into my plan'), view),
    mine && h('p.small.muted', 'A new plan lets you compare theirs with yours. Copying into your plan adds the courses you do not have yet.'),
    h('div.shared-terms', terms.map((t) => { const l = data.plan[t];
      return h('section.panel', h('header', h('h2', termLabel(t)), h('span.small', P.rangeText(P.totalUnits(l, t, D), P.maxUnits(l, t, D)))),
        h('ul', l.map((e) => h('li', h('strong', P.titleOf(e, D)), h('div.small.muted', words(e, t))))));
    })),
    terms.some((t) => !D.term.has(t) && t > next) && h('p.small.muted', 'Later terms are plans, not promises. Their course lists are not out yet.')));
}
