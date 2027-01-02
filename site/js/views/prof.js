// One professor: what they teach next semester, what they taught in recent falls and springs, then every class they teach or have taught, newest first, each with all its facts.
import { h, mountIn } from '../lib/dom.js';
import { andList, meets, ownLine, termLabel } from '../lib/format.js';
import { missingIn } from '../lib/dates.js';
import { fullName, halfOf, isRunning } from '../lib/planops.js';
import { lastWords, loadSizes, sizesNote } from '../lib/sizes.js';
import { lineOf, wholeOf } from '../lib/filters.js';
import { sizeIn, sizeSaid } from '../lib/usual.js';
import { held, SIDES, windowOf } from '../lib/record.js';
import { backLink } from '../components/back.js';
import { profEvals } from '../components/evals.js';
import { profTable } from '../components/offered.js';
import { earlier, pastList } from '../components/earlier.js';
import { loadPast } from '../lib/old.js';
import { catchLine } from '../lib/catches.js';
import { lawPage } from '../lib/lawpages.js';
import { loadDesc } from '../lib/data.js';
import { paintAdd, swapFor, toggle } from '../components/offer.js';
import { get, subscribe } from '../lib/store.js';

/** A clinic has one page and one name, its seminar's. */
export const whole = (g, D) => (/fieldwork/i.test(g.title) ? halfOf(g.id, D) : null) ?? g;
/** What this professor taught in the last four falls or springs: [{g, title, terms: ['202603', ...], size, first}], newest first, and required first-year courses last. A clinic is one course. size: how many enrolled in their own latest class of it there (lib/usual.js). */
export function taughtIn(p, s, D) {
  const win = windowOf(s, D), out = new Map();
  for (const o of p.off.filter((x) => win.includes(x.t) && held(x)).sort((a, b) => /fieldwork/.test(a.g) - /fieldwork/.test(b.g) || b.t.localeCompare(a.t))) {
    const g = D.group.get(o.g); if (!g) continue; const one = whole(g, D), x = out.get(one.id) ?? { g: one.id, title: fullName(one, D), terms: [], first: !!o.req?.includes('first'), size: sizeIn(one, [p.name], s, D) ?? sizeIn(g, [p.name], s, D) }; out.set(one.id, x); if (!x.terms.includes(o.t)) x.terms.push(o.t);
  }
  return [...out.values()].map((x) => ({ ...x, terms: x.terms.sort().reverse() })).sort((a, b) => a.first - b.first || b.terms[0].localeCompare(a.terms[0]) || b.terms.length - a.terms.length || a.title.localeCompare(b.title));
}

/** "2026 and 2025. 60 enrolled in 2026". One year is said once: "13 enrolled in 2025". */
export const yearsSaid = ({ terms, size }) => [(terms.length > 1 || size?.t !== terms[0]) && andList(terms.map((t) => t.slice(0, 4))), sizeSaid(size)].filter(Boolean).join('. ');

export async function mount(el, { D, store, params }) {
  const p = D.prof.get(params[0]), back = backLink('#/profs', 'Professors');
  if (!p && D.goesBack) try { const { off, prof } = await loadPast(D), name = prof.get(params[0]); if (name) return void el.append(h('div.page.prof-page', back, h('h1', name), h('p', `No class since ${D.terms[0].label}.`), pastList(off.filter((o) => o.prof.includes(name)), true))); } catch (e) { console.warn(e); }
  if (!p) return void el.append(h('div.page.prof-page', back, h('h1', 'Professor not found'), h('p', 'This link does not match a professor in the catalog.')));
  const page = [p.name, ...Object.keys(p.was ?? {})].map(lawPage).find(Boolean); // Yale's list may have an earlier spelling
  const link = (g, name) => h('a', { href: '#/course/' + encodeURIComponent(g) }, name);
  const last = p.off.filter((o) => o.t < D.next && held(o)).map((o) => o.t).sort().at(-1), now = [...new Set(p.off.filter((o) => o.t === D.next).map((o) => lineOf(o, D)))]; // a clinic's seminar and fieldwork are one
  const box = h('section.prof-next', { 'aria-label': 'What they teach' }), ctx = { D, store, said: true };
  const addTo = (o, name) => { const b = h('button.btn.no-print', { type: 'button', 'data-crn': o.crn, onClick: () => toggle(o, ctx) }); paintAdd(b, o, store, name, false, swapFor(o, ctx)); return b; };
  // Next semester is a fact, with the time and the size of the last time. Beside it stands the record of the last four falls and springs.
  const NOTHING = { yet: 'Nothing listed yet.', sofar: 'Nothing in the list so far.', never: 'Did not teach.' };
  const listed = () => now.map((o) => { const g = D.group.get(o.g), one = g && whole(g, D), x = wholeOf(o, D), name = one ? fullName(one, D) : o.title; return h('li', link(one?.id ?? o.g, name), h('p', [x.m.length ? meets(x.m) : 'No set time', lastWords(o, D)].filter(Boolean).join(', ')), o.own && h('p', ownLine(o)), ((t) => t && h('p', t + '.'))(catchLine(o, { D, state: get() })), addTo(o, name)); });
  const taught = (s) => taughtIn(p, s, D).map((c) => h('li', link(c.g, c.title), h('p', yearsSaid(c))));
  function ahead() {
    const held = box.contains(document.activeElement) && (document.activeElement.getAttribute('href') ?? document.activeElement.dataset.crn), list = (l, none) => (l.length ? h('ul', l) : h('p', none));
    mountIn(box, h('div.prof-terms', h('div', h('h2', termLabel(D.next)), list(listed(), `${NOTHING[missingIn(D.next)]}${last ? ` ${isRunning(last, D) ? 'Teaching' : 'Last taught'} in ${termLabel(last)}.` : ''}`)),
      SIDES.map((s) => h('div', h('h2', `Recent ${s}s`), list(taught(s), 'None.')))));
    if (held) [...box.querySelectorAll('a,button')].find((a) => (a.getAttribute('href') ?? a.dataset.crn) === held)?.focus({ preventScroll: true });
  }
  ahead(); const again = () => box.isConnected && ahead(); loadSizes().then(again, () => {}); if (now.length) loadDesc(D.next).then(again, () => {}); // how one gets into a clinic is in its description
  el.append(h('div.page.prof-page', back, h('div.prof-top', h('h1', p.name), h('button.btn', { type: 'button', onClick: () => print() }, 'Print')),
    page && h('p.no-print', h('a', { href: page, target: '_blank', rel: 'noopener' }, 'Profile on law.yale.edu')),
    box, profEvals(p, D), h('h2', 'Every class since ' + D.terms[0].label), sizesNote(D) && h('p.muted.small', sizesNote(D)), profTable(p, { D }), earlier(p, D, true)));
  return { unmount: subscribe(again) };
}
