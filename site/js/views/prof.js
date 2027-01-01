// One professor: every class they teach next semester or have taught, newest first, each with all its facts.
import { h } from '../lib/dom.js';
import { termLabel } from '../lib/format.js';
import { fullName } from '../lib/planops.js';
import { backLink } from '../components/back.js';
import { profTable } from '../components/offered.js';

export function mount(el, { D, params }) {
  const p = D.prof.get(params[0]), back = backLink('#/profs', 'Professors');
  if (!p) return void el.append(h('div.page.prof-page', back, h('h1', 'Professor not found'), h('p', 'This link does not match a professor in the catalog.')));
  const now = new Map(), last = p.off.filter((o) => o.t < D.next).map((o) => o.t).sort().at(-1); for (const o of p.off) { const g = D.group.get(o.g), name = g ? fullName(g, D) : o.title; if (o.t === D.next && !now.has(name)) now.set(name, h('a', { href: '#/course/' + encodeURIComponent(o.g) }, name)); } // a clinic's seminar and fieldwork are one
  const l = [...now.values()];
  el.append(h('div.page.prof-page', back, h('h1', p.name),
    h('p.prof-now', !l.length ? `Not teaching in ${termLabel(D.next)}.${last ? ` Last taught in ${termLabel(last)}.` : ''}`
      : [`Teaching ${l.length > 3 ? l.length + ' classes ' : ''}in ${termLabel(D.next)}`, l.length < 4 && [': ', l.map((a, i) => [i ? (i === l.length - 1 ? ' and ' : ', ') : '', a])], '.']),
    profTable(p, { D })));
}
