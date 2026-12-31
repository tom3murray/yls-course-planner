// yearsTable(rows, {D, codes}): who has taught a course and in which terms, one line per professor on a shared time line, with
// how many people shared the class. The marks of a line are one button that says its terms in words, so the line works by touch and by keyboard. rows come from byProfessor() in lib/usual.js, newest first. codes: every term we have; the line starts with the first one the course was listed in.
import { h, mountIn } from '../lib/dom.js';
import { termLabel, seasonOf } from '../lib/format.js';
import { profId } from '../lib/profhist.js';

const SHOWN = 7, SPARE = 2;
/** The marks in words, short enough to listen to: "Fall 2001, 2003, 2010 to 2026. Spring 2012". */
export function termWords(terms) {
  return ['03', '02', '01'].map((s) => {
    const ys = [...new Set(terms.filter((t) => t.endsWith(s)).map((t) => +t.slice(0, 4)))].sort((a, b) => a - b), runs = [];
    for (const y of ys) runs.at(-1)?.at(-1) === y - 1 ? runs.at(-1).push(y) : runs.push([y]);
    return ys.length && `${termLabel(ys[0] + s).split(' ')[0]} ${runs.flatMap((r) => (r.length > 2 ? `${r[0]} to ${r.at(-1)}` : r)).join(', ')}`;
  }).filter(Boolean).join('. ');
}
/** "Enrolled: 123 in Spring 2024, 116 in Spring 2025." from the sizes of byProfessor(). '' without any. */
export const sizeList = (sizes = {}) => { const l = Object.keys(sizes).sort().map((t) => `${sizes[t].join(' and ')} in ${termLabel(t)}`); return l.length ? `Enrolled: ${l.join(', ')}.` : ''; };
const slot = (t) => +t.slice(0, 4) * 2 + (seasonOf(t) === 'fall' ? 1 : 0);

export function yearsTable(rows, { D, codes }) {
  if (!rows.some((x) => x.prof.length) || (rows.length < 2 && rows[0].terms.length < 3)) return null; // the table of past classes says it all
  const next = D.next, every = [...codes].sort(), first = rows.flatMap((x) => x.terms).sort()[0], all = every.filter((t, i) => t >= first || i >= every.length - 8), from = slot(all[0]), n = slot(all.at(-1)) - from + 1, at = (s) => `${((s - from) / n) * 100}%`, wide = n > 16;
  const years = []; for (let y = +all[0].slice(0, 4); y <= +all.at(-1).slice(0, 4); y++) if ((wide ? y % 5 === 0 : true) && y * 2 >= from && y * 2 - from <= n - 2) years.push(y);
  const lines = () => years.map((y) => h('i.years-line', { style: { left: at(y * 2) } }));
  const name = (p) => { const id = profId(p, D); return D.prof.has(id) ? h('a', { href: '#/prof/' + encodeURIComponent(id) }, p) : p; };
  const when = ({ terms }) => {
    const past = terms.filter((t) => t < next), now = terms.includes(next), one = past.length === 1;
    if (now) return termLabel(next) + (past.length ? ` and ${one ? termLabel(past[0]) : `${past.length} earlier terms`}` : '');
    return one ? termLabel(past[0]) : `${past.length} terms, last ${termLabel(past.at(-1))}`;
  };
  const known = rows.some((x) => x.lo), body = h('tbody'), more = h('button.btn', { type: 'button', onClick: () => { draw(rows.length); body.children[SHOWN]?.querySelector('a,button')?.focus(); } });
  // The terms in words, under the line they belong to.
  const tell = (btn, x) => { const tr = btn.closest('tr'), open = btn.getAttribute('aria-expanded') !== 'true'; btn.setAttribute('aria-expanded', String(open)); if (!open) return void tr.nextElementSibling.remove(); tr.after(h('tr.years-told', h('td', { colspan: known ? 3 : 2 }, h('p', termWords(x.terms) + '.'), x.lo != null && h('p', sizeList(x.sizes))))); };
  const row = (x) => h('tr', h('th', { scope: 'row' }, x.prof.length ? x.prof.map((p, i, l) => [i ? (i === l.length - 1 ? ' and ' : ', ') : '', name(p)]) : h('span.years-none', 'No professor listed'), h('small', when(x))),
    h('td.years-strip', h('button', { type: 'button', 'aria-expanded': 'false', 'aria-label': `Terms with ${x.prof.join(' and ') || 'no professor listed'}`, onClick: (e) => tell(e.currentTarget, x) }, lines(), x.terms.map((t) => h('b', { title: termLabel(t), style: { left: at(slot(t)), width: `${78 / n}%` } })))),
    known && h('td.years-n', x.lo == null ? '' : x.lo === x.hi ? String(x.lo) : `${x.lo} to ${x.hi}`));
  function draw(to) { mountIn(body, rows.slice(0, to).map(row)); more.hidden = to >= rows.length; more.textContent = `Show all ${rows.length}`; }
  draw(rows.length > SHOWN + SPARE ? SHOWN : rows.length);
  return h('div.years', h('table', { 'aria-label': 'Who has taught it' }, h('thead', h('tr', h('th', { scope: 'col' }, 'Professor'), h('th.years-strip', { scope: 'col' }, h('span.sr-only', 'Terms'), h('div', { 'aria-hidden': 'true' }, years.map((y) => h('span', { style: { left: at(y * 2) } }, String(y))))), known && h('th.years-n', { scope: 'col' }, 'Enrolled'))), body),
    more, h('p.muted.small', 'Each mark is a term it was listed.', h('span.no-print', ' Select a line to read its terms.'), known && codes.some((t) => t < D.terms[0].code) && ` Enrollment is known since ${termLabel(D.terms[0].code)}.`));
}
