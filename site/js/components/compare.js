// Two or three of the student's own schedules side by side (openCompare): a small week for each, a row for each fact that differs,
// and what is the same in a fold. compareRows() works the facts out and is pure.
import { h, dialog, mountIn } from '../lib/dom.js';
import { DAYS_LONG, workWords, date } from '../lib/format.js';
import { n, totals, withUnits, conflicts, examList, examIssues, freeDays } from '../lib/schedule.js';
import { honorsWords } from '../lib/honors.js';
import { loadSizes, sizesLoaded, lastSize, sizeWords } from '../lib/sizes.js';
import { loadDesc } from '../lib/data.js';
import { audit } from '../lib/requirements.js';
import { termsOf, isAway } from '../lib/store.js';
import { nameOf, needWords, hasExam, examWhen } from './offer.js';
import { nameOf as reqName } from './reqs.js';
import { tones, shortTitle } from './week.js';
import { miniWeek } from './suggest.js';

const and = (l) => (l.length < 3 ? l.join(' and ') : `${l.slice(0, -1).join(', ')} and ${l.at(-1)}`), MIN = 12, MAX = 16;
/** Units against the 12 to 16 of a term, in words. '' when they fit. */
export function unitNote({ lo, hi, count }) {
  if (!count) return '';
  if (hi < MIN) return `${n(MIN - hi, 'unit')} short of the minimum of ${MIN}`;
  if (lo > MAX) return `${n(lo - MAX, 'unit')} over the maximum of ${MAX}`;
  return [lo < MIN && `Short of the minimum of ${MIN} unless you choose more units`, hi > MAX && `Over the maximum of ${MAX} if you choose the most units`].filter(Boolean).join('. ');
}
const far = (iso) => date(iso, { month: 'long', day: 'numeric' }), dayOf = (iso) => Math.round(Date.parse(iso.slice(0, 10) + 'T00:00:00Z') / 864e5), NUM = ['', '', 'Two', 'Three', 'Four', 'Five'];
/** Exams on one day or on days in a row, in words. Exams whose day the student chooses, or that have no date yet, are left out. */
export function examDays(list) {
  const by = new Map(), hit = new Set(examIssues(list).filter((x) => x.k === 'overlap').map((x) => x.a.ex.s.slice(0, 10))), out = [];
  for (const x of examList(list)) if (!x.window) { const k = x.date.slice(0, 10); by.set(k, (by.get(k) ?? 0) + 1); }
  for (const [k, c] of by) if (c > 1) out.push(hit.has(k) ? `Exams at the same time on ${far(k)}` : `${NUM[c] ?? c} exams on the same day, ${far(k)}`);
  let run = []; for (const k of [...by.keys(), null]) {
    if (k && run.length && dayOf(k) - dayOf(run.at(-1)) === 1) { run.push(k); continue; }
    if (run.length > 1) out.push(run.length === 2 ? `Exams on consecutive days, ${far(run[0])} and ${far(run[1])}` : `Exams on ${run.length} days in a row, ${far(run[0])} to ${far(run.at(-1))}`);
    run = [k];
  }
  return out;
}
const REQS = ['crim', 'torts', 'pr', 'exp', 'ccc', 'saw', 'sp', 'graded2'];
/** What a schedule does for the degree, by the same count as My plan: [{key, text, sub}]. */
function degree(i, { D, state, term }) {
  const s = { ...state, sched: { ...state.sched, [term]: { ...state.sched[term], active: i } } }, second = termsOf(s).filter((t) => !isAway(s, t))[1] === term;
  return audit(s, D).items.filter((x) => REQS.includes(x.id) && (x.id === 'graded2' ? second : x.courses?.some((c) => c.on && c.term === term))).map((x) => {
    const met = x.status === 'done' || x.status === 'ontrack', have = x.have + x.planned;
    return { key: x.id, text: x.id === 'graded2' ? 'Graded units in your second term' : reqName(x), sub: x.word || x.check ? 'Possible. Its line in My plan says what to check' : x.id === 'graded2' ? `${n(have, 'unit')}${met ? '' : ', short'} of at least ${x.need}` : !met ? `${have} of ${x.need} units in your plan` : '' };
  });
}

/** cols: [{i, os, lost}], each a schedule of the student. -> [{id, title, same, cells}], a cell being {lead, items: [{key, text, sub, same}], bad: [], notes: []}.
 *  same: the row says the same of every schedule. An item that every schedule has is marked too, and comes last where the order means nothing. */
export function compareRows(cols, { D, state, term, texts }) {
  const row = (id, title, of, ordered) => {
    const cells = cols.map((c) => ({ lead: '', items: [], bad: [], notes: [], ...of(c) })), id_ = (x) => [x.key, x.text, x.sub].join('|'), sets = cells.map((c) => new Set(c.items.map(id_)));
    for (const c of cells) { for (const x of c.items) x.same = sets.every((s) => s.has(id_(x))); if (!ordered) c.items.sort((a, b) => a.same - b.same || (a.same ? a.text.localeCompare(b.text) : 0)); }
    const print = (c) => JSON.stringify([c.lead, c.items.map(id_).sort(), c.bad, c.notes]);
    return { id, title, cells, same: cells.every((c) => print(c) === print(cells[0])) };
  };
  // After the first row the names students use are enough, unless two classes would read the same.
  const names = new Map(cols.map((c) => { const l = c.os.map((o) => shortTitle(o.title)); return [c.os, new Map(c.os.map((o, i) => [o, l.indexOf(l[i]) === l.lastIndexOf(l[i]) ? l[i] : o.title]))]; }));
  const name = (c, o) => names.get(c.os).get(o), none = (l, words) => (l.length ? '' : words);
  const grouped = (c, words, order = []) => { const m = new Map(); for (const o of c.os) { const w = words(o); if (w) m.set(w, [...(m.get(w) ?? []), name(c, o)]); } const at = (w) => (order.indexOf(w) + 1 || 99); return [...m].sort((a, b) => at(a[0]) - at(b[0])).map(([w, l]) => ({ key: w, text: w, sub: l.sort().join(', ') })); };
  const clash = (c) => conflicts(c.os).map(([a, b]) => (a.g === b.g ? `Two sections of ${a.title}` : `${name(c, a)} and ${name(c, b)}`));
  const section = (o) => nameOf(o, D).slice(o.title.length).replace(/^ \(|\)$/g, ''); // said only where the schedules have different sections of a course
  return [
    row('classes', 'Classes', (c) => ({ items: c.os.map((o) => ({ key: o.crn, text: o.title, sub: cols.some((d) => d.os.some((x) => x.g === o.g && x.crn !== o.crn)) ? section(o) : '', g: o.g })), notes: c.lost ? [`${n(c.lost, 'class')} no longer in the catalog`] : [] })),
    cols.some((c) => clash(c).length) && row('clashes', 'Clashes', (c) => { const l = clash(c); return { lead: none(l, 'None'), bad: l }; }),
    row('units', 'Units', (c) => { const t = totals(withUnits(c.os, state.plan[term])), bad = unitNote(t); return { lead: t.lo === t.hi ? n(t.lo, 'unit') : `${t.lo} to ${t.hi} units`, bad: bad ? [bad] : [] }; }),
    row('exams', 'Exams', (c) => { const at = (o) => (o.ex ? o.ex.s + String(o.ex.at ?? 9999).padStart(4, '0') : 'z'), l = c.os.filter(hasExam).sort((a, b) => at(a).localeCompare(at(b)));
      return { lead: l.length ? n(l.length, 'exam') : 'None', bad: examDays(l), items: l.map((o) => ({ key: o.crn, text: examWhen(o), sub: `${name(c, o)}${o.ex?.e ? ', you choose the day' : ''}${/paper option/i.test(o.ev) ? ', or a paper' : ''}` })) }; }, true),
    row('papers', 'Papers', (c) => { const l = c.os.filter((o) => ['Paper', 'Short papers', 'Exam and paper'].includes(workWords(o))); return { lead: none(l, 'None'), items: l.map((o) => ({ key: o.crn, text: name(c, o), sub: { 'Short papers': 'Short papers', 'Exam and paper': 'As well as an exam' }[workWords(o)] ?? '' })) }; }),
    row('days', 'Days without class', (c) => { const timed = c.os.some((o) => o.m.length), free = freeDays(c.os), loose = c.os.filter((o) => !o.m.length).map((o) => name(c, o)); return { lead: !timed ? '' : free.length ? and(free.map((d) => DAYS_LONG[d])) : 'None', notes: loose.length ? [`No set time: ${loose.join(', ')}`] : [] }; }),
    row('sizes', 'Class size last time', (c) => { const l = c.os.filter((o) => o.gm === 1 || o.gm === 2); return { lead: none(l, 'No graded classes'), items: l.map((o) => { const s = lastSize(o, D); return { key: o.crn, text: name(c, o), sub: s ? sizeWords(s, '') : !sizesLoaded() ? 'Not loaded' : `No past class${o.cap ? `, ${n(o.cap, 'seat')}` : ''}` }; }) }; }),
    row('honors', 'Honors limit', (c) => ({ items: grouped(c, (o) => honorsWords(o), ['40%', '40% if over 15 enroll', 'Usually none', 'None', 'Credit/fail', 'Not stated']) })),
    row('enroll', 'Permission or limited seats', (c) => { const items = grouped(c, (o) => (o.en === 'open' ? '' : needWords(o, texts?.[o.crn]) || 'Clinic'), ['Needs permission', 'Needs permission and an application', 'Needs an application']); return { lead: none(items, 'None'), items }; }),
    row('degree', 'Degree requirements met', (c) => { const items = degree(c.i, { D, state, term }); return { lead: none(items, 'None'), items }; }),
  ].filter(Boolean);
}

// The styles come with this file, so that the first page does not carry them.
let styles; const styled = () => (styles ??= new Promise((ok) => { const l = document.createElement('link'); l.rel = 'stylesheet'; l.href = new URL('../../css/views/compare.css', import.meta.url); l.onload = l.onerror = ok; document.head.append(l); }));

/** onUse(i): the student chose schedule i. */
export async function openCompare({ D, store, term, onUse }) {
  await Promise.all([styled(), sizesLoaded() || Promise.race([loadSizes(), new Promise((r) => setTimeout(r, 700))])]);
  const x = store.schedOf(term), label = (i) => store.schedLabel(term, i).replace(/^m/, 'M'), narrow = matchMedia('(max-width:760px)');
  const all = x.list.map((l, i) => { const os = l.picks.map((c) => D.offering.get(term + '-' + c)).filter(Boolean); return { i, os, lost: l.picks.length - os.length }; }).filter((c) => x.list[c.i].picks.length);
  const pairs = all.flatMap((a, k) => all.slice(k + 1).map((b) => [a, b])); let pair = pairs.find((p) => p.some((c) => c.i === x.active)) ?? pairs[0], open = false, texts = null, close;
  const box = h('div.cmp'), short = (i) => x.list[i].name;
  const line = (t, cls) => h('p' + cls, String(t).split(/(\d+ in (?:Spring|Summer|Fall) \d{4})/).map((s, k) => (k % 2 ? h('span.cmp-size', s) : s))); // a size and its term stay on one line
  const cell = (c, tone) => [c.lead && h('p.cmp-lead', c.lead), c.bad.map((t) => h('p.cmp-bad', t)),
    c.items.length > 0 && h('ul', c.items.map((it) => h('li' + (it.same && !tone?.all ? '.is-same' : ''), it.g && tone?.color && h('i.classes-dot.week-t' + tone.color.get(it.g)), h('span.cmp-text', it.text), it.sub && line(it.sub, '')))), c.notes.map((t) => h('p.cmp-note', t))];
  function paint() {
    const two = narrow.matches && all.length > 2, cols = two ? pair : all, rows = compareRows(cols, { D, state: store.get(), term, texts }), diff = rows.filter((r) => !r.same), same = rows.filter((r) => r.same), both = cols.length > 2 ? 'all three' : 'both';
    const act = box.contains(document.activeElement) && document.activeElement.dataset.f, colors = cols.map((c) => tones(c.os, false)), others = cols.filter((c) => c.i !== x.active).length; box.style.setProperty('--cols', String(cols.length));
    mountIn(box,
      two && h('div.cmp-pairs', { role: 'group', 'aria-label': 'Schedules to compare' }, pairs.map((p, k) => h('button.btn', { type: 'button', 'data-f': 'p' + k, 'aria-pressed': String(p === pair), onClick: () => { pair = p; paint(); } }, `${short(p[0].i)} and ${short(p[1].i)}`))),
      h('table', { role: 'table', 'aria-label': 'What differs' },
        h('thead', { role: 'rowgroup' }, h('tr', { role: 'row' }, h('td.cmp-corner', { role: 'cell' }), cols.map((c) => h('th', { role: 'columnheader', scope: 'col' }, h('span.cmp-name', label(c.i)), miniWeek(c.os))))),
        h('tbody', { role: 'rowgroup' }, diff.map((r) => h('tr', { role: 'row', 'data-row': r.id }, h('th', { role: 'rowheader', scope: 'row' }, r.title), r.cells.map((c, k) => h('td', { role: 'cell' }, cell(c, { color: colors[k] }))))))),
      !diff.length && h('p', `Nothing here differs between ${cols.length > 2 ? 'these three' : 'the two'}.`),
      same.length > 0 && h('details.cmp-same', { open, onToggle: (e) => { open = e.currentTarget.open; } }, h('summary', { 'data-f': 'same' }, `The same in ${both}: ${and(same.map((r) => r.title.replace(/^[A-GI-Z]/, (c) => c.toLowerCase())))}`),
        h('dl', same.map((r) => h('div', { 'data-row': r.id }, h('dt', r.title), h('dd', cell(r.cells[0], { all: true, color: colors[0] })))))),
      h('div.cmp-foot', h('span.cmp-corner'), cols.map((c) => h('div', h('span.cmp-who', { 'aria-hidden': 'true' }, label(c.i)), c.i === x.active ? h('p', h('span.sr-only', label(c.i) + ': '), 'In use now')
        : h('button.btn' + (others === 1 ? '.primary' : ''), { type: 'button', 'data-f': 'use' + c.i, 'aria-label': `Use this one: ${label(c.i)}`, onClick: () => { close(); onUse(c.i); } }, 'Use this one')))));
    if (act) box.querySelector(`[data-f="${act}"]`)?.focus({ preventScroll: true });
  }
  paint(); close = dialog('Compare schedules', box, { wide: true });
  const again = () => box.isConnected && paint(); narrow.addEventListener('change', again); addEventListener('sizes-changed', again);
  box.closest('dialog').addEventListener('close', () => { narrow.removeEventListener('change', again); removeEventListener('sizes-changed', again); });
  if (all.some((c) => c.os.some((o) => o.en === 'clinic'))) loadDesc(term).then((m) => { texts = m; again(); }).catch(() => {}); // how to get into a clinic is in its description
}
