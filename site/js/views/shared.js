// Read-only view of a classmate's schedule or plan, from a link: #/s/<payload>
import { h, mountIn, toast } from '../lib/dom.js';
import { termLabel, timeRange, DAYS_LONG, meets, seasonOf } from '../lib/format.js';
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
    mountIn(el, h('div.page.shared', h('h1', 'This link could not be opened'), h('p', 'It may have been cut off when it was copied. Ask your classmate to send it again, or plan your own schedule.'), h('a.btn.primary', { href: '#/next' }, 'Plan next term')));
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
  const terms = Object.keys(data.plan).sort();
  const info = (t, e) => {
    const o = e.crn ? D.offering.get(t + '-' + e.crn) : null;
    return { title: e.custom ?? D.group.get(e.g)?.title ?? o?.title ?? 'A course no longer in the catalog', prof: o?.prof.join(', '), when: o ? meets(o.m) : '', u: e.u ?? o?.u };
  };
  const copy = () => {
    let added = 0;
    const undo = store.update('plan', (s) => {
      for (const t of terms) {
        const mine = (s.plan[t] ??= []);
        for (const e of data.plan[t]) if (!mine.some((m) => (e.g ? m.g === e.g : m.custom === e.custom))) { mine.push({ ...e }); added++; }
      }
      s.profile.start ??= data.start; s.profile.grad ??= data.grad;
    });
    toast(added ? `Added ${added} ${added === 1 ? 'class' : 'classes'} to your plan` : 'Your plan already has all of these', added ? { label: 'Undo', onClick: undo } : undefined);
  };
  mountIn(el, h('div.page.shared',
    h('h1', 'A shared course plan'),
    h('p', 'This is a read-only copy. Copying adds the classes you do not already have and keeps yours.'),
    h('p.small.muted', 'This is a classmate’s plan. A course in a future term is not a promise that it will be offered.'),
    h('div.row.shared-actions', h('button.btn.primary', { type: 'button', onClick: copy }, 'Copy into my plan'), h('a.btn', { href: '#/plan' }, 'Open my plan')),
    h('div.shared-terms', terms.map((t) => {
      const rows = data.plan[t].map((e) => info(t, e));
      return h('section.panel', h('h2', termLabel(t)),
        !D.term.has(t) && h('p', h('span.tag.guess.shared-wrap', `Planned. No ${seasonOf(t)} listing is published yet.`)),
        h('ul', rows.map((r) => h('li', h('strong', r.title), h('div.small.muted', [r.prof, r.when, r.u ? `${r.u} units` : ''].filter(Boolean).join(' · '))))),
        h('p.small', `${rows.reduce((n, r) => n + (r.u ?? 0), 0)} units listed`));
    }))));
}
