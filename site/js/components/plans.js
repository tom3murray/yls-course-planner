// Alternative long-term plans: start one, rename it, compare them. Loaded from the "More" menu of views/plan.js.
import { h, toast } from '../lib/dom.js';
import { termLabel } from '../lib/format.js';
import * as P from '../lib/planops.js';
import * as N from '../lib/nextterm.js';
import { audit } from '../lib/requirements.js';

const count = (n, one) => `${n} ${n === 1 ? one : one + 's'}`;

export function openNewPlan({ D, store, open }) {
  const n = store.plansOf().list.length, name = h('input.input', { value: `Plan ${n + 1}`, maxlength: 40 }), keep = h('input', { type: 'radio', name: 'plan-from', checked: true });
  const close = open('Try another plan', h('form.stack', { onSubmit: (e) => {
    e.preventDefault(); const copy = keep.checked; close(); const undo = store.addPlan(name.value, true), undo2 = !copy && store.update('plan', (s) => { for (const t of Object.keys(s.plan)) if (t > D.next) delete s.plan[t]; });
    toast(`You are now editing ${store.plansOf().list.at(-1).name}. Your other plan is unchanged.`, { label: 'Undo', onClick: () => { undo2 && undo2(); undo(); } });
  } }, h('p', 'Try a different path without losing the one you have. Finished terms and next semester are the same in every plan.'), h('label', 'Name', name),
  h('fieldset.plan-secs', h('legend', 'Start with'), h('label', keep, h('span', 'A copy of this plan')), h('label', h('input', { type: 'radio', name: 'plan-from' }), h('span', 'Empty later terms'))), h('div', h('button.btn.primary', { type: 'submit' }, 'Create plan'))));
}
export function openRename({ store, open }) {
  const p = store.plansOf(), name = h('input.input', { value: p.list[p.active].name, maxlength: 40, required: true });
  const close = open('Rename this plan', h('form.stack', { onSubmit: (e) => { e.preventDefault(); close(); store.renamePlan(p.active, name.value); } }, h('label', 'Name', name), h('div', h('button.btn.primary', { type: 'submit' }, 'Save'))));
}
export function openCompare({ D, store, open }) {
  const p = store.plansOf(), ts = store.termsOf(), sets = p.list.map((x) => N.whole({ ...store.get(), plan: x.plan }, ts, D)), at = sets.map((s) => P.placedIn(s, ts)), idOf = (e) => e.g ?? 'own:' + e.custom;
  const sums = sets.map((s) => { try { const { items } = audit(s, D), u = items.find((i) => i.id === 'units'); return [u.have + u.planned, items.filter((i) => i.status === 'short' && i.id !== 'units').map((i) => i.title)]; } catch { return [0, []]; } });
  const cell = (t, k) => { const l = sets[k].plan[t] ?? []; return h('td', { 'data-label': p.list[k].name }, l.length ? h('ul', l.map((e) => {
    const lack = sets.some((s, j) => j !== k && !(s.plan[t] ?? []).some((x) => idOf(x) === idOf(e))), else_ = lack && e.g && at.map((m, j) => j !== k && m.get(e.g)?.find((x) => x !== t)).find(Boolean);
    return h('li' + (lack ? '.diff' : ''), P.titleOf(e, D), lack && h('span.small', else_ ? `${termLabel(else_)} in another plan` : 'Not in every plan'));
  })) : h('span.muted', 'Empty'), h('span.muted.small', l.length ? count(P.totalUnits(l, t, D), 'unit') : '')); };
  open('Compare plans', h('div.scroll', { tabindex: '0', role: 'region', 'aria-label': 'Plans side by side' }, h('table.plan-compare', h('thead', h('tr', h('th', 'Term'), p.list.map((x, i) => h('th', x.name, i === p.active && ' (open now)')))),
    h('tbody', ts.map((t) => h('tr', h('th', { scope: 'row' }, termLabel(t)), p.list.map((_, k) => cell(t, k)))),
      h('tr', h('th', { scope: 'row' }, 'Total'), sums.map(([u]) => h('td', count(u, 'unit')))), h('tr', h('th', { scope: 'row' }, 'Still to plan'), sums.map(([, l]) => h('td', l.length ? h('ul', l.map((x) => h('li', x))) : 'Nothing')))))), { wide: true });
}
