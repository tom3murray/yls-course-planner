// Degree requirements panel. refresh() recomputes only when the plan, profile, or active schedule changed.
import { h, icon, mountIn } from '../lib/dom.js';
import { audit, SOURCES } from '../lib/requirements.js';
import { termLabel } from '../lib/format.js';
import { picksOf } from '../lib/store.js';

const LOOK = { done: ['check', 'Done'], ontrack: ['clock', 'Planned'], short: ['warn', 'Still needed'], over: ['warn', 'Over the limit'], info: ['check', 'Within limit'] };
const link = (s) => h('a', { href: s.url, target: '_blank', rel: 'noopener' }, s.label);
const pct = (n, of) => `${Math.max(0, Math.min(100, (100 * n) / of))}%`;

export function reqsPanel({ D, store }) {
  const el = h('section.reqs', { 'aria-label': 'Degree requirements' }), open = new Set(); let last = null;
  const row = (i) => {
    const [ic, word] = LOOK[i.status];
    return h('details.reqs-item', { 'data-status': i.status, open: open.has(i.id), onToggle: (e) => { e.currentTarget.open ? open.add(i.id) : open.delete(i.id); } },
      h('summary', h('span.reqs-ic', icon(ic)), h('span.reqs-name', i.title, i.need > 2 && i.id !== 'terms' && h('span.reqs-count', `${i.have + i.planned} of ${i.need} units`)), h('span.reqs-word', word), icon('down')),
      h('div.reqs-more', h('p', i.text), h('p.small', 'Source: ', link(i.source))));
  };
  function refresh() {
    const s = store.get(), key = JSON.stringify([s.plan, s.profile, picksOf(D.next, undefined, s)]);
    if (key === last) return; last = key;
    const { items, terms } = audit(s, D), u = items.find((i) => i.id === 'units');
    const order = { short: 0, ontrack: 1, done: 2 }, needs = items.filter((i) => i !== u && i.status in order).sort((a, b) => order[a.status] - order[b.status]);
    const limits = items.filter((i) => !(i.status in order)), over = limits.some((i) => i.status === 'over'), warns = terms.filter((t) => t.warnings.length);
    mountIn(el,
      h('h2', 'Degree requirements'),
      h('div.reqs-bar', { 'aria-hidden': 'true' }, h('span.reqs-have', { style: { width: pct(u.have, u.need) } }), h('span.reqs-plan', { style: { width: pct(Math.min(u.planned, u.need - u.have), u.need) } })),
      h('p.reqs-total', h('b', u.text)),
      h('p.reqs-key.small.muted', h('span.reqs-have'), `${u.have} taken before ${termLabel(D.next)}`, h('span.reqs-plan'), `${u.planned} planned`),
      !s.profile.start && h('p.small', 'Set your start term to check first-term credit, writing deadlines, and second-term grades.'),
      warns.length > 0 && h('div.reqs-warn', h('h3', 'Check these terms'), h('ul', warns.flatMap((t) => t.warnings.map((w) => h('li', h('b', termLabel(t.code) + ': '), w))))),
      h('div.reqs-list', needs.map(row)),
      h('details.reqs-limits', { open: over || open.has('limits'), onToggle: (e) => { e.currentTarget.open ? open.add('limits') : open.delete('limits'); } }, h('summary', over ? 'Limits on some kinds of credit: over the limit' : 'Limits on some kinds of credit'), h('div.reqs-list', limits.map(row))),
      h('p.reqs-final.small', 'This is a planning aid. The registrar and ', link(SOURCES.degreeAudit), ' have the final word.'));
  }
  refresh(); return { el, refresh };
}
