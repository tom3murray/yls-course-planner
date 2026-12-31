// historyTable(gid, {D, current}): every time a course was offered, side by side. It answers "what is this class really
// like?", above all how many people were in it. profTable(p, {D}): the same table for every class one professor taught.
// On a narrow page or in a dialog each offering becomes a card (css/views/history.css).
// A custom element, so it listens for enrollment and evaluations only while it is on screen.
import { honorsWords } from '../lib/honors.js';
import { h, mountIn } from '../lib/dom.js';
import { meets, units, termLabel, ENROLL } from '../lib/format.js';
import { loadSizes, sizesLoaded, sizeOf } from '../lib/sizes.js';
import { loadEvals, evalsLoaded, evalFor } from '../lib/evals.js';

const SHOWN = 10, SPARE = 2; // more rows than this wait behind one button, unless there are only a couple more

export function workWords(o) {
  const e = o.ev ?? '';
  if (!e) return o.ex || o.exu ? 'Exam' : 'Not posted';
  if (/not applicable/i.test(e)) return 'None';
  if (/exam and paper/i.test(e)) return 'Exam and paper';
  if (/paper option/i.test(e)) return 'Exam or paper';
  if (/response/i.test(e)) return 'Short papers';
  return /exam/i.test(e) ? 'Exam' : /paper/i.test(e) ? 'Paper' : e;
}
const cell = (cls, ...kids) => h('td.' + cls, { role: 'cell' }, ...kids);
// Words that only the card layout needs, because it has no column headings.
const extra = (text) => h('span.hist-card', text);
const quiet = (text) => h('span.hist-quiet', text);

function row(o, { D, current, multi, rated, slugs, loading, prof }) {
  const s = sizeOf(o, D), n = s?.n, cap = s?.cap, wait = loading && o.t < D.next, // an empty cell of the right height until the number arrives
    limit = honorsWords(o, o.t < D.next ? s : null), coming = o.t >= D.next;
  const curve = limit.startsWith('40%'), on = current && o.id === current;
  const names = (list) => list.map((n, i, l) => [i ? ' ' : '', h('span.hist-name', slugs.has(n) ? h('a', { href: '#/prof/' + encodeURIComponent(slugs.get(n)) }, n) : n, i < l.length - 1 && ',')]);
  const term = [termLabel(o.t), multi && h('span.hist-sec', ` Section ${o.sec}`)], others = prof && o.prof.filter((n) => n !== prof);
  const rating = rated && evalFor(o)?.rating;
  return h('tr' + (on ? '.is-current' : ''), { role: 'row', 'data-id': o.id, 'aria-current': on ? 'true' : null },
    prof ? [h('th.hist-class', { role: 'rowheader', scope: 'row' }, h('a', { href: '#/course/' + encodeURIComponent(o.g) }, o.title), others.length > 0 && h('span.hist-with', 'With ', names(others))), cell('hist-term', term)]
      : [h('th.hist-term', { role: 'rowheader', scope: 'row' }, term), cell('hist-prof', o.prof.length ? names(o.prof) : quiet('Not posted'))],
    cell('hist-units', units(o).replace(/ units?$/, ''), extra(o.u === 1 && !o.u2 ? ' unit' : ' units')),
    cell('hist-meets', o.m.length ? meets(o.m).split('; ').map((p, i, l) => [i ? ' ' : '', h('span', p + (i < l.length - 1 ? ';' : ''))]) : quiet('No set time')),
    cell('hist-work', workWords(o) === 'Not posted' ? [extra('Exam or paper: '), quiet('Not posted')] : workWords(o)),
    cell('hist-type', ENROLL[o.en] ?? o.en, o.en !== 'clinic' && extra(' enrollment')),
    cell('hist-limit', extra('Honors limit: '), /^(Not |None|Credit)/.test(limit) ? quiet(limit) : limit),
    n != null || wait ? h('td.hist-n' + (curve ? '.is-curve' : ''), { role: 'cell' }, h('strong', n ?? '\u00a0'), n != null && extra(' enrolled' + (cap ? ',' : ''))) : cell('hist-n.is-none', quiet(coming ? 'Not known yet' : 'Not known')),
    cell('hist-cap' + (cap || (n == null && !wait) ? '' : '.is-none'), wait && !cap ? '' : cap ? [String(cap), extra(cap === 1 ? ' seat' : ' seats')] : [extra('Seats: '), quiet('Not posted')]),
    rated && cell('hist-rate', rating != null && rating !== false ? [extra('Rated '), rating.toFixed(1), extra(' of 5')] : [extra('Rating: '), quiet('None')]));
}

if (typeof customElements !== 'undefined' && !customElements.get('course-history')) {
  customElements.define('course-history', class extends HTMLElement {
    connectedCallback() {
      this.off?.(); const draw = () => this.draw?.();
      addEventListener('sizes-changed', draw); addEventListener('evals-changed', draw);
      this.off = () => { removeEventListener('sizes-changed', draw); removeEventListener('evals-changed', draw); };
      loadSizes().then((ok) => { if (!ok) { this.gaveUp = true; draw(); } }); loadEvals(); draw();
    }
    disconnectedCallback() { this.off?.(); this.off = null; }
  });
}

/** gid: course id. current: id of the offering being looked at, which is marked. */
export const historyTable = (gid, { D, current = null }) => table(D.group.get(gid)?.off ?? [], { D, label: 'Past offerings', current: current?.id ?? current });
/** p: a professor from D.profs. */
export const profTable = (p, { D }) => table(p.off, { D, label: `Classes taught by ${p.name}`, prof: p.name });

function table(offerings, { D, label, current, prof }) {
  const list = [...offerings].sort((a, b) => b.t.localeCompare(a.t) || a.title.localeCompare(b.title) || String(a.sec).localeCompare(String(b.sec)));
  // Section numbers help only where they differ; some terms number every section 01.
  const secs = new Map(), key = (o) => o.t + o.g; for (const o of list) secs.set(key(o), (secs.get(key(o)) ?? new Set()).add(o.sec));
  const slugs = new Map(D.profs.map((p) => [p.name, p.id]));
  const el = h('course-history.hist' + (prof ? '.hist-by-class' : '')); let all = list.length <= SHOWN + SPARE;
  el.draw = () => {
    const rated = evalsLoaded() && list.some((o) => evalFor(o)?.rating != null), focus = el.contains(document.activeElement);
    const heads = [...(prof ? [['Class'], ['Term']] : [['Term'], ['Professor']]), ['Units', 'hist-units'], ['Meets'], ['Exam or paper'], ['Enrollment type'], ['Honors limit'], ['Enrolled', 'hist-n'], ['Seats', 'hist-cap'], rated && ['Rating', 'hist-rate', 'Professor rating from student evaluations, out of 5']].filter(Boolean);
    mountIn(el,
      h('table', { role: 'table', 'aria-label': label },
        h('thead', { role: 'rowgroup' }, h('tr', { role: 'row' }, heads.map(([t, c, title]) => h('th', { role: 'columnheader', scope: 'col', class: c, title }, t)))),
        h('tbody', { role: 'rowgroup' }, (all ? list : list.slice(0, SHOWN)).map((o) => row(o, { D, current, multi: secs.get(key(o)).size > 1, rated, slugs, loading: !sizesLoaded() && !el.gaveUp, prof })))),
      !all && h('button.btn.hist-more', { type: 'button', onClick: () => { all = true; el.draw(); el.querySelectorAll('tbody tr')[SHOWN]?.querySelector('a')?.focus(); } }, `Show all ${list.length}`));
    if (focus && !el.contains(document.activeElement)) el.querySelector('a,button')?.focus({ preventScroll: true });
  };
  el.draw(); return el;
}
