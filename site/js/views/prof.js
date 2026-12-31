// One professor: every class they teach next semester or have taught, newest first, in the same table as a course page.
import { h } from '../lib/dom.js';
import { termLabel } from '../lib/format.js';
import { backLink } from '../components/back.js';
import { profTable, pastTable } from '../components/history.js';
import { loadPast, pastLoaded } from '../lib/past.js';

export function mount(el, { D, params }) {
  const p = D.prof.get(params[0]), back = backLink('#/profs', 'Professors');
  if (!p) return void el.append(h('div.page.prof-page', back, h('h1', 'Professor not found'), h('p', 'This link does not match a professor in the catalog.')));
  const before = h('div');
  const now = [...new Map(p.off.filter((o) => o.t === D.next).map((o) => [o.g, o])).values()], last = p.off.filter((o) => o.t < D.next).map((o) => o.t).sort().at(-1), link = (o) => h('a', { href: '#/course/' + encodeURIComponent(o.g) }, o.title);
  el.append(h('div.page.prof-page', back, h('h1', p.name),
    h('p.prof-now', !now.length ? `Not teaching in ${termLabel(D.next)}, according to the course list.${last ? ` Last taught in ${termLabel(last)}.` : ''}`
      : [`Teaching ${now.length > 3 ? now.length + ' classes ' : ''}in ${termLabel(D.next)}`, now.length < 4 && [': ', now.map((o, i, l) => [i ? (i === l.length - 1 ? ' and ' : ', ') : '', link(o)])], '.']),
    profTable(p, { D }), before));
  const fill = (P) => { const t = pastTable(P?.prof.get(p.name)?.off, { D, prof: p.name }); if (t) before.replaceChildren(t); };
  if (pastLoaded()) fill(pastLoaded()); else loadPast(D).then(fill);
}
