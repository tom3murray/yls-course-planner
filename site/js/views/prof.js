// One professor: every class they teach next semester or have taught, newest first, in the same table as a course page.
import { h } from '../lib/dom.js';
import { termLabel } from '../lib/format.js';
import { backLink } from '../components/back.js';
import { profTable } from '../components/history.js';

export function mount(el, { D, params }) {
  const p = D.prof.get(params[0]), back = backLink('#/profs', 'Professors');
  if (!p) return void el.append(h('div.page.prof-page', back, h('h1', 'Professor not found'), h('p', 'This link does not match a professor in the catalog.')));
  const now = new Set(p.off.filter((o) => o.t === D.next).map((o) => o.g)).size;
  el.append(h('div.page.prof-page', back, h('h1', p.name),
    h('p.prof-now', now ? `Teaching ${now === 1 ? 'one class' : `${now} classes`} in ${termLabel(D.next)}.` : `Not teaching in ${termLabel(D.next)}, according to the course list.`),
    profTable(p, { D })));
}
