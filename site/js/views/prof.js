// One professor: what they teach next semester and probably after it, then every class they teach or have taught, newest first, each with all its facts.
import { h, mountIn } from '../lib/dom.js';
import { chance, meets, nextTermCode, seasonOf, surnames, termLabel } from '../lib/format.js';
import { fullName, halfOf } from '../lib/planops.js';
import { lastWords, loadSizes, sizesNote } from '../lib/sizes.js';
import { lineOf, wholeOf } from '../lib/filters.js';
import { sizeRange, whoIn } from '../lib/usual.js';
import { offYear } from '../lib/regular.js';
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
    const who = w.kind === 'many' ? 'One of several professors' : w.each ? '' : w.people.length > 1 ? w.people.map((x) => x.text).join(' or ') : others.length ? `With ${others.length > 2 ? `${others[0]} and others` : others.join(' and ')}` : w.word === 'Probably' || w.word === 'Usually' ? '' : `${w.word} ${w.people[0].text}`;
    out.set(one.id, { or: w.kind === 'unclear' && w.people.length > 1 && w.people.map((x) => surnames(x.names)).join(' or '), g: id, title, odds, chance: offYear(g, t, D) ? 'May skip this year' : chance(odds), who, size: (w.kind === 'many' && sizeRange(own, D).replace(/^[\d to]+$/, '$& enrolled')) || w.size, first: last.every((o) => o.req?.includes('first')), from: g.yl?.from && g.yl.from !== s ? g.yl.from : '' });
  }
  return [...out.values()].sort((a, b) => a.first - b.first || b.odds - a.odds || a.title.localeCompare(b.title));
}

export async function mount(el, { D, store, params }) {
  const p = D.prof.get(params[0]), back = backLink('#/profs', 'Professors');
  if (!p && D.goesBack) try { const { off, prof } = await loadPast(D), name = prof.get(params[0]); if (name) return void el.append(h('div.page.prof-page', back, h('h1', name), h('p', `No class since ${D.terms[0].label}.`), pastList(off.filter((o) => o.prof.includes(name)), true))); } catch (e) { console.warn(e); }
  if (!p) return void el.append(h('div.page.prof-page', back, h('h1', 'Professor not found'), h('p', 'This link does not match a professor in the catalog.')));
  const link = (g, name) => h('a', { href: '#/course/' + encodeURIComponent(g) }, name);
  const last = p.off.filter((o) => o.t < D.next).map((o) => o.t).sort().at(-1), now = [...new Set(p.off.filter((o) => o.t === D.next).map((o) => lineOf(o, D)))]; // a clinic's seminar and fieldwork are one
  const later = [nextTermCode(D.next), nextTermCode(nextTermCode(D.next))], box = h('section.prof-next', { 'aria-label': 'What to expect' }), ctx = { D, store, said: true };
  const addTo = (o, name) => { const b = h('button.btn.no-print', { type: 'button', 'data-crn': o.crn, onClick: () => toggle(o, ctx) }); paintAdd(b, o, store, name, false, swapFor(o, ctx)); return b; };
  // Next semester is a fact, with the time and the size of the last time. The two terms after it are our estimate.
  const listed = () => now.map((o) => { const g = D.group.get(o.g), one = g && whole(g, D), x = wholeOf(o, D), name = one ? fullName(one, D) : o.title; return h('li', link(one?.id ?? o.g, name), h('p', [x.m.length ? meets(x.m) : 'No set time', lastWords(o, D)].filter(Boolean).join(', ')), ((t) => t && h('p', t + '.'))(catchLine(o, { D, state: get() })), addTo(o, name)); });
  const guessed = (t) => teachesNext(p, t, D).map((c) => h('li', link(c.g, c.title), h('p', h('strong', c.chance), `. ${c.first ? 'First-year course. ' : ''}${c.from ? `Only if you took it in ${c.from}. ` : ''}${[c.who, c.size].filter(Boolean).join(', ')}`)));
  function ahead() {
    const held = box.contains(document.activeElement) && (document.activeElement.getAttribute('href') ?? document.activeElement.dataset.crn), list = (l, none) => (l.length ? h('ul', l) : h('p', none));
    mountIn(box, h('div.prof-terms', h('div', h('h2', termLabel(D.next)), list(listed(), `Not teaching.${last ? ` Last taught in ${termLabel(last)}.` : ''}`)),
      later.map((t) => h('div', h('h2', termLabel(t), ' ', h('span.tag.guess', 'Our estimate')), list(guessed(t), `Past ${seasonOf(t)}s show no pattern.`)))));
    if (held) [...box.querySelectorAll('a,button')].find((a) => (a.getAttribute('href') ?? a.dataset.crn) === held)?.focus({ preventScroll: true });
  }
  ahead(); const again = () => box.isConnected && ahead(); loadSizes().then(again, () => {}); if (now.length) loadDesc(D.next).then(again, () => {}); // how one gets into a clinic is in its description
  el.append(h('div.page.prof-page', back, h('div.prof-top', h('h1', p.name), h('button.btn', { type: 'button', onClick: () => print() }, 'Print')),
    lawPage(p.name) && h('p.no-print', h('a', { href: lawPage(p.name), target: '_blank', rel: 'noopener' }, 'Profile on law.yale.edu'), ', where most professors give an email address'),
    box, profEvals(p, D), h('h2', 'Every class since ' + D.terms[0].label), sizesNote(D) && h('p.muted.small', sizesNote(D)), profTable(p, { D }), earlier(p, D, true)));
  return { unmount: subscribe(again) };
}
