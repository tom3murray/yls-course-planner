// One professor: what they will probably teach after next semester, then every class they teach or have taught, newest first, each with all its facts.
import { h, mountIn } from '../lib/dom.js';
import { chance, nextTermCode, seasonOf, termLabel } from '../lib/format.js';
import { fullName, halfOf } from '../lib/planops.js';
import { loadSizes } from '../lib/sizes.js';
import { sizeRange, whoIn } from '../lib/usual.js';
import { backLink, printedBy } from '../components/back.js';
import { evalsLink } from '../components/evals.js';
import { profTable } from '../components/offered.js';

/** A clinic has one page and one name, its seminar's. */
const whole = (g, D) => (/fieldwork/i.test(g.title) ? halfOf(g.id, D) : null) ?? g;
/** What this professor may teach in a later term: [{g, title, chance, who, size, first}], the likeliest first, and required first-year courses last, because whoever plans ahead has taken them. The same estimate as on each course page (lib/usual.js), so a course stands
 *  here exactly when its own page names them for that semester. A course that several teach at once names no one there, and counts when they taught it the last time it ran, with the size of their own classes.
 *  Their own name is left out: the page is about them. */
export function teachesNext(p, t, D) {
  const s = seasonOf(t), out = new Map();
  for (const id of [...new Set(p.off.map((o) => o.g))].sort((a, b) => /fieldwork/.test(a) - /fieldwork/.test(b))) { // the seminar speaks for its clinic where it names them
    const g = D.group.get(id), odds = g?.fc?.[s] ?? 0; if (odds < 0.25 || D.groups.some((x) => x.was === id)) continue;
    const w = whoIn(g, s, D, t); if (!w) continue; const ran = g.off.filter((o) => seasonOf(o.t) === s), last = ran.filter((o) => o.t === ran.map((x) => x.t).sort().at(-1));
    const mine = w.kind === 'many' ? last.some((o) => o.prof.includes(p.name)) : w.people.some((x) => x.names.includes(p.name)); if (!mine) continue;
    const one = whole(g, D), title = fullName(one, D); if (out.has(one.id)) continue; const own = ran.filter((o) => o.prof.includes(p.name)), others = w.people.length === 1 ? w.people[0].names.filter((n) => n !== p.name) : [];
    const who = w.kind === 'many' ? 'One of several professors' : w.people.length > 1 ? w.people.map((x) => x.text).join(' or ') : others.length ? `With ${others.length > 2 ? `${others[0]} and others` : others.join(' and ')}` : w.word === 'Probably' || w.word === 'Usually' ? '' : `${w.word} ${w.people[0].text}`;
    out.set(one.id, { g: id, title, odds, chance: chance(odds), who, size: (w.kind === 'many' && sizeRange(own, D).replace(/^[\d to]+$/, '$& enrolled')) || w.size, first: last.every((o) => o.req?.includes('first')) });
  }
  return [...out.values()].sort((a, b) => a.first - b.first || b.odds - a.odds || a.title.localeCompare(b.title));
}

export function mount(el, { D, params }) {
  const p = D.prof.get(params[0]), back = backLink('#/profs', 'Professors');
  if (!p) return void el.append(h('div.page.prof-page', back, h('h1', 'Professor not found'), h('p', 'This link does not match a professor in the catalog.')));
  const link = (g, name) => h('a', { href: '#/course/' + encodeURIComponent(g) }, name);
  const now = new Map(), last = p.off.filter((o) => o.t < D.next).map((o) => o.t).sort().at(-1); for (const o of p.off) { const g = D.group.get(o.g), one = g && whole(g, D), name = one ? fullName(one, D) : o.title; if (o.t === D.next && !now.has(name)) now.set(name, link(one?.id ?? o.g, name)); } // a clinic's seminar and fieldwork are one
  const l = [...now.values()], later = [nextTermCode(D.next), nextTermCode(nextTermCode(D.next))], box = h('section.prof-next', { 'aria-labelledby': 'prof-next' });
  function ahead() {
    const terms = later.map((t) => [t, teachesNext(p, t, D)]), none = terms.every(([, x]) => !x.length);
    const held = box.contains(document.activeElement) && document.activeElement.getAttribute('href');
    mountIn(box, h('h2', { id: 'prof-next' }, `What to expect after ${termLabel(D.next)} `, h('span.tag.guess', 'Our estimate')),
      none ? h('p', `Past classes show no pattern for ${later.map(termLabel).join(' or ')}. The catalog does not say who is on leave.`)
        : h('div.prof-terms', terms.map(([t, x]) => h('div', h('h3', termLabel(t)), x.length ? h('ul', x.map((c) => h('li', link(c.g, c.title), h('p', h('strong', c.chance), `. ${c.first ? 'First-year course. ' : ''}${[c.who, c.size].filter(Boolean).join(', ')}`)))) : h('p', 'Nothing that past falls or springs point to.'.replace('falls or springs', seasonOf(t) + 's'))))));
    if (held) [...box.querySelectorAll('a')].find((a) => a.getAttribute('href') === held)?.focus({ preventScroll: true });
  }
  ahead(); loadSizes().then((ok) => { if (ok && box.isConnected) ahead(); }).catch(() => {});
  el.append(h('div.page.prof-page', back, h('h1', p.name),
    h('p.prof-now', !l.length ? `Not teaching in ${termLabel(D.next)}.${last ? ` Last taught in ${termLabel(last)}.` : ''}`
      : [`Teaching ${l.length > 3 ? l.length + ' classes ' : ''}in ${termLabel(D.next)}`, l.length < 4 && [': ', l.map((a, i) => [i ? (i === l.length - 1 ? ' and ' : ', ') : '', a])], '.']),
    h('p.prof-evals.no-print', 'How students rated their teaching: ', evalsLink('Yale’s course evaluations'), ', after you sign in there.'),
    box, h('h2', 'Every class since ' + D.terms[0].label), profTable(p, { D }), printedBy(D)));
}
