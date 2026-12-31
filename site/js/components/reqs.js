// Degree requirements panel: what is missing first, everything settled tucked away. refresh() redraws only when the student's data changed.
import { h, icon, mountIn } from '../lib/dom.js';
import { audit, SOURCES } from '../lib/requirements.js';
import { rangeText, isTransfer, isAway } from '../lib/planops.js';
import { termLabel } from '../lib/format.js';
import { termsOf } from '../lib/store.js';

const LOOK = { done: ['check', 'Done'], ontrack: ['clock', 'Planned'], short: ['warn', 'Still needed'], over: ['warn', 'Over the limit'], info: ['check', 'Within limit'] };
const link = (s) => h('a', { href: s.url, target: '_blank', rel: 'noopener' }, s.label);
const pct = (n, of) => `${Math.max(0, Math.min(100, (100 * n) / of))}%`;

export function reqsPanel({ D, store }) {
  const el = h('section.reqs', { 'aria-label': 'Degree requirements' }), open = new Set(); let last = null;
  const fold = (id) => ({ open: open.has(id), onToggle: (e) => { e.currentTarget.open ? open.add(id) : open.delete(id); } });
  const row = (i, find) => {
    const [ic, word] = LOOK[i.status];
    return h('div.reqs-item', { 'data-status': i.status },
      h('details', fold(i.id),
        h('summary', h('span.reqs-ic', icon(ic)), h('span.reqs-name', i.title, i.need > 2 && i.id !== 'terms' && h('span.reqs-count', `${i.have + i.planned} of ${i.need} units`)), h('span.reqs-word', word), icon('down')),
        h('div.reqs-more', h('p', i.text), h('p.small', 'Source: ', link(i.source)))),
      find && h('a.reqs-find', { href: `#/next/${i.need_key}`, 'aria-label': `Find courses: ${i.title}` }, 'Find courses'));
  };
  function refresh() {
    const s = store.get(), key = JSON.stringify([s.plan, s.profile, s.sched, isTransfer(s)]);
    if (key === last) return; last = key;
    const { items, terms, headline } = audit(s, D), u = items.find((i) => i.id === 'units'), { start } = s.profile;
    // Plain unit counters stay short until the plan is nearly full, so they are tucked away until the end is near.
    const counters = headline ? [] : items.filter((i) => i.status === 'short' && ['classroom', 'afterfirst', 'graded'].includes(i.id));
    const needs = items.filter((i) => i !== u && i.status === 'short' && !counters.includes(i)), settled = items.filter((i) => i !== u && (i.status === 'done' || i.status === 'ontrack')).sort((a, b) => (a.status === b.status ? 0 : a.status === 'ontrack' ? -1 : 1));
    const limits = items.filter((i) => i.status === 'info' || i.status === 'over'), over = limits.filter((i) => i.status === 'over');
    // The link leads to next semester, so it appears only when the student can choose courses for it. The deadline row needs no link of its own.
    const choosing = !start || (termsOf(s).includes(D.next) && !isAway(s, D.next) && (D.next !== start || isTransfer(s)));
    const find = (i) => choosing && !!i.need_key && i.id !== 'writingdeadline';
    mountIn(el,
      h('h2', 'Degree requirements'),
      headline && h('p.reqs-headline', { 'data-tone': headline.tone }, icon(headline.tone === 'ok' ? 'check' : 'warn'), h('span', headline.text)),
      h('div.reqs-bar', { 'aria-hidden': 'true' }, h('span.reqs-have', { style: { width: pct(u.have, u.need) } }), h('span.reqs-plan', { style: { width: pct(Math.min(u.planned, u.need - u.have), u.need) } })),
      h('p.reqs-total', h('b', u.text)),
      h('p.reqs-key.small.muted', h('span.reqs-k', h('span.reqs-have'), `${u.have} taken`), h('span.reqs-k', h('span.reqs-plan'), `${rangeText(u.planned, u.hi - u.have).replace(/ units?$/, '')} planned`)),
      !start && h('p.small', 'Set your start term to check first-term credit, writing deadlines, and second-term grades.'),
      (needs.length > 0 || over.length > 0) && h('div.reqs-list', over.map((i) => row(i)), needs.map((i) => row(i, find(i)))),
      counters.length > 0 && h('details.reqs-fold', fold('counters'), h('summary', icon('down'), counters.length === 1 ? '1 unit total is not reached yet' : `${counters.length} unit totals are not reached yet`), h('div.reqs-list', counters.map((i) => row(i)))),
      settled.length > 0 && h('details.reqs-fold', fold('settled'), h('summary', icon('down'), `${settled.length} ${settled.length === 1 ? 'requirement is' : 'requirements are'} done or planned`), h('div.reqs-list', settled.map((i) => row(i)))),
      h('details.reqs-fold', fold('limits'), h('summary', icon('down'), 'Limits on some kinds of credit'), h('div.reqs-list', limits.filter((i) => i.status === 'info').map((i) => row(i)))),
      h('p.reqs-final.small', 'This is a planning aid. The registrar and ', link(SOURCES.degreeAudit), ' have the final word.'));
  }
  refresh(); return { el, refresh };
}
