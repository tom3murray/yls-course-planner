// profTable(p, {D}): every class one professor teaches or taught, newest first, with all its facts, above all how many people were in it.
// On a narrow page or in a dialog each offering becomes a card (css/views/offered.css).
// A custom element, so it listens for enrollment and evaluations only while it is on screen.
import { curve, honorsWords } from '../lib/honors.js';
import { h, mountIn } from '../lib/dom.js';
import { entryWord, wayOf } from '../lib/catches.js';
import { GRADE, meets, units, termLabel, workWords } from '../lib/format.js';
import { otherHalf, wholeOf } from '../lib/filters.js';
import { lastSize, loadSizes, sizesEnd, sizesLoaded, sizesOld, sizeOf } from '../lib/sizes.js';
import { loadEvals, evalsLoaded, evalFor } from '../lib/evals.js';

const SHOWN = 10, SPARE = 2; // on screen, more rows than this wait behind one button (paper has them all), unless there are only a couple more

const cell = (cls, ...kids) => h('td.' + cls, { role: 'cell' }, ...kids);
// Words that only the card layout needs, because it has no column headings.
const extra = (text) => h('span.past-card', text);
const quiet = (text) => h('span.past-quiet', text);

/** How a class is graded, in the words of its row under Courses (curve in lib/honors.js). */
export function gradingWords(o, D) { const size = o.t < D.next ? sizeOf(o, D) : null, w = honorsWords(o, size); return curve(o, { size, last: lastSize(o, D) }).short || (w === 'None then' ? GRADE[o.gm] ?? 'Not stated' : w); }
function row(x, { D, multi, rated, slugs, loading, prof }) {
  const o = prof ? wholeOf(x, D) : x, s = sizeOf(x, D), n = s?.n, cap = s?.cap, wait = loading && o.t < D.next, // an empty cell of the right height until the number arrives
    coming = o.t >= D.next, limit = gradingWords(o, D);
  const names = (list) => list.map((n, i, l) => [i ? ' ' : '', h('span.past-name', slugs.has(n) ? h('a', { href: '#/prof/' + encodeURIComponent(slugs.get(n)) }, n) : n, i < l.length - 1 && ',')]);
  const term = [termLabel(o.t), multi && h('span.past-sec', ` Section ${o.sec}`)], others = prof && o.prof.filter((n) => n !== prof);
  const rating = rated && evalFor(o)?.rating;
  return h('tr', { role: 'row', 'data-id': o.id },
    prof ? [h('th.past-class', { role: 'rowheader', scope: 'row' }, h('a', { href: '#/course/' + encodeURIComponent(o.g) }, o.title.replace(/^RdgGrp:\s*/i, 'Reading Group: ')), o.half && h('span.past-with', 'Seminar and fieldwork'), others.length > 0 && h('span.past-with', 'With ', names(others))), cell('past-term', term)]
      : [h('th.past-term', { role: 'rowheader', scope: 'row' }, term), cell('past-prof', o.prof.length ? names(o.prof) : quiet('Not posted'))],
    cell('past-units', units(o).replace(/ units?$/, ''), extra(o.u === 1 && !o.u2 ? ' unit' : ' units')),
    cell('past-meets', o.m.length ? meets(o.m).split('; ').map((p, i, l) => [i ? ' ' : '', h('span', p + (i < l.length - 1 ? ';' : ''))]) : quiet('No set time')),
    cell('past-work', workWords(o) === 'None' ? [extra('Exam or paper: '), quiet('None listed')] : workWords(o)),
    cell('past-type', (coming && wayOf(o, { D })?.text) || entryWord(o)),
    cell('past-limit', extra('Grading: '), /^(Not|No|Credit|Graded)/.test(limit) ? quiet(limit) : limit),
    n != null || wait ? h('td.past-n', { role: 'cell' }, h('strong', n ?? '\u00a0'), n != null && extra(' enrolled' + (cap ? ',' : ''))) : cell('past-n.is-none', quiet(coming ? 'Not known yet' : sizesOld(D) && o.t > sizesEnd(D) ? '' : 'Not known')),
    cell('past-cap' + (cap || (n == null && !wait) ? '' : '.is-none'), wait && !cap ? '' : cap ? [String(cap), extra(cap === 1 ? ' seat' : ' seats')] : [extra('Seats: '), quiet('Not posted')]),
    rated && cell('past-rate', rating != null && rating !== false ? [extra('Rated '), rating.toFixed(1), extra(' of 5')] : [extra('Rating: '), quiet('None')]));
}

if (typeof customElements !== 'undefined' && !customElements.get('course-offered')) {
  customElements.define('course-offered', class extends HTMLElement {
    connectedCallback() {
      this.off?.(); const draw = () => this.draw?.();
      addEventListener('sizes-changed', draw); addEventListener('evals-changed', draw);
      this.off = () => { removeEventListener('sizes-changed', draw); removeEventListener('evals-changed', draw); };
      loadSizes().then((ok) => { if (!ok) { this.gaveUp = true; draw(); } }); loadEvals(); draw();
    }
    disconnectedCallback() { this.off?.(); this.off = null; }
  });
}

/** p: a professor from D.profs. */
export const profTable = (p, { D }) => table(p.off, { D, label: `Classes taught by ${p.name}`, prof: p.name });

function table(offerings, { D, label, prof }) {
  const all_ = new Set(offerings), list = offerings.filter((o) => !(prof && /fieldwork/i.test(o.title) && all_.has(otherHalf(o, D)))).sort( // a clinic and its fieldwork are one class
    (a, b) => b.t.localeCompare(a.t) || a.title.localeCompare(b.title) || String(a.sec).localeCompare(String(b.sec)));
  // Section numbers help only where they differ; some terms number every section 01.
  const secs = new Map(), key = (o) => o.t + o.g; for (const o of list) secs.set(key(o), (secs.get(key(o)) ?? new Set()).add(o.sec));
  const slugs = new Map(D.profs.map((p) => [p.name, p.id]));
  const el = h('course-offered.past' + (prof ? '.past-by-class' : '')); let all = list.length <= SHOWN + SPARE;
  el.draw = () => {
    const rated = evalsLoaded() && list.some((o) => evalFor(o)?.rating != null), focus = el.contains(document.activeElement);
    const heads = [...(prof ? [['Class'], ['Term']] : [['Term'], ['Professor']]), ['Units', 'past-units'], ['Meets'], ['Exam or paper'], ['How to enroll'], ['Grading'], ['Enrolled', 'past-n'], ['Seats', 'past-cap'], rated && ['Rating', 'past-rate', 'Professor rating from student evaluations, out of 5']].filter(Boolean);
    mountIn(el,
      h('table', { role: 'table', 'aria-label': label },
        h('thead', { role: 'rowgroup' }, h('tr', { role: 'row' }, heads.map(([t, c, title]) => h('th', { role: 'columnheader', scope: 'col', class: c, title }, t)))),
        h('tbody', { role: 'rowgroup' }, list.map((o, i) => { const tr = row(o, { D, multi: secs.get(key(o)).size > 1, rated, slugs, loading: !sizesLoaded() && !el.gaveUp, prof }); if (!all && i >= SHOWN) tr.classList.add('is-rest'); return tr; }))),
      !all && h('button.btn.past-more', { type: 'button', onClick: () => { all = true; el.draw(); el.querySelectorAll('tbody tr')[SHOWN]?.querySelector('a')?.focus(); } }, `Show all ${list.length}`));
    if (focus && !el.contains(document.activeElement)) el.querySelector('a,button')?.focus({ preventScroll: true });
  };
  el.draw(); return el;
}
