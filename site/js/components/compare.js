// Two or three of the student's own schedules side by side (openCompare): a small week for each, a row for each fact that differs,
// and what is the same in a fold. compareRows() works the facts out and is pure.
import { h, dialog, mountIn } from '../lib/dom.js';
import { DAYS_LONG, doubtsOf, surnames, termLabel, workWords } from '../lib/format.js';
import { n, totals, unitSum, withUnits, waitWords, conflicts, examDays, examList, examSays, freeDays, hasExam } from '../lib/schedule.js';
import { curve } from '../lib/honors.js';
import { loadSizes, sizesLoaded, lastSize, noSize, sizeWords, fewSeats } from '../lib/sizes.js';
import { loadDesc } from '../lib/data.js';
import { audit } from '../lib/requirements.js';
import { termsOf, isAway } from '../lib/store.js';
import { RULES } from '../lib/degree.js';
import { wayOf } from '../lib/catches.js';
import { eitherWay, mustWrite, paperOf, workLine } from '../lib/exams.js';
import { lineOf, wholeOf } from '../lib/filters.js';
import { nameOf, asLines, examWhen } from './offer.js';
import { nameOf as reqName } from './reqs.js';
import { nicks, tones } from './week.js';
import { miniWeek } from './suggest.js';

const and = (l) => (l.length < 3 ? l.join(' and ') : `${l.slice(0, -1).join(', ')} and ${l.at(-1)}`);
/** Units against the least and the most of a term, in words. '' when they fit. */
export function unitNote({ lo, hi, count }) {
  if (!count) return '';
  const { min: MIN, max: MAX } = RULES; if (hi < MIN) return `${n(MIN - hi, 'unit')} short of the minimum of ${MIN}`;
  if (lo > MAX) return `${n(lo - MAX, 'unit')} over the maximum of ${MAX}`;
  return [lo < MIN && `Short of the minimum of ${MIN} unless you choose more units`, hi > MAX && `Over the maximum of ${MAX} if you choose the most units`].filter(Boolean).join('. ');
}
const REQS = ['crim', 'torts', 'pr', 'exp', 'ccc', 'saw', 'sp', 'graded2'];
/** What a schedule adds to the degree, by the same count as My plan: [{key, text, sub}]. Units that go on in other terms say how many of them stand here. */
function degree(i, { D, state, term }) {
  const s = { ...state, sched: { ...state.sched, [term]: { ...state.sched[term], active: i } } }, second = termsOf(s).filter((t) => !isAway(s, t))[1] === term;
  return audit(s, D).items.filter((x) => REQS.includes(x.id) && (x.id === 'graded2' ? second : x.courses?.some((c) => c.on && c.term === term))).map((x) => {
    const met = x.status === 'done' || x.status === 'ontrack', have = x.have + x.planned, here = (x.courses ?? []).reduce((k, c) => k + (c.on && c.term === term ? c.u : 0), 0);
    if (x.id === 'exp' && here < x.need) return { key: x.id, text: `${here} of ${x.need} experiential units`, sub: '' };
    return { key: x.id, text: x.id === 'graded2' ? 'Graded units in your second term' : reqName(x), sub: x.word || x.check ? 'May count. Its line in My plan says what to check' : x.id === 'graded2' ? `${n(have, 'unit')}${met ? '' : ', short'} of at least ${x.need}` : !met ? `${have} of ${x.need} units in your plan` : '' };
  });
}

/** cols: [{i, os, lost}], each a schedule of the student. -> [{id, title, same, cells}], a cell being {lead, items: [{key, text, sub, note, same}], bad: [], notes: []}.
 *  same: the row says the same of every schedule. An item that every schedule has is marked too, and comes last where the order means nothing. */
export function compareRows(cols, { D, state, term, texts }) {
  const row = (id, title, of, ordered) => {
    const cells = cols.map((c) => ({ lead: '', items: [], bad: [], notes: [], ...of(c) })), id_ = (x) => [x.key, x.text, x.sub, x.note].join('|'), sets = cells.map((c) => new Set(c.items.map(id_)));
    for (const c of cells) { for (const x of c.items) x.same = sets.every((s) => s.has(id_(x))); if (!ordered) c.items.sort((a, b) => a.same - b.same || (a.same ? a.text.localeCompare(b.text) : 0)); }
    const print = (c) => JSON.stringify([c.lead, c.items.map(id_).sort(), c.bad, c.notes]);
    return { id, title, cells, same: cells.every((c) => print(c) === print(cells[0])) };
  };
  // After the first row the names students use are enough, with the professor where two classes share one (nicks).
  const rows = new Map(cols.map((c) => [c, asLines(c.os, D)])), titleIn = (c, o) => (c.os.includes(wholeOf(o, D).half) ? wholeOf(o, D).title : o.title); // a clinic is one class here too: its seminar with its fieldwork
  const lines = cols.flatMap((c) => rows.get(c).map((o) => ({ c, o, crn: o.crn, prof: o.prof, title: titleIn(c, o) }))), called = nicks(lines);
  const name = (c, o) => { const l = lines.find((x) => x.c === c && x.o === o); return !l ? `${name(c, lineOf(o, D))} fieldwork` : /fieldwork/i.test(l.title) ? l.title : called.get(l); }, none = (l, words) => (l.length ? '' : words);
  const grouped = (c, words, order = []) => { const m = new Map(); for (const o of rows.get(c)) { const w = words(o); if (w) m.set(w, [...(m.get(w) ?? []), name(c, o)]); } const at = (w) => (order.indexOf(w) + 1 || 99); return [...m].sort((a, b) => at(a[0]) - at(b[0])).map(([w, l]) => ({ key: w, text: w, sub: l.sort().join(', ') })); };
  const clash = (c) => conflicts(c.os).map(([a, b]) => (a.g === b.g ? `Two sections of ${a.title}` : `${name(c, a)} and ${name(c, b)}`));
  const section = (o) => nameOf(o, D).slice(o.title.length).replace(/^ \(|\)$/g, ''); // with the time, where the schedules have different sections of a course
  const writes = (c, o) => paperOf(state, term, c.i).includes(o.crn); // a backup built on the paper in place of the exam
  return [
    row('classes', 'Classes', (c) => ({ items: rows.get(c).map((o) => ({ key: o.crn, text: titleIn(c, o), sub: cols.some((d) => d.os.some((x) => x.g === o.g && x.crn !== o.crn)) ? section(o) : surnames(o.prof), g: o.g })), notes: (c.lost ? [`${n(c.lost, 'class')} no longer in the catalog`] : []).concat(c.os.flatMap((o) => doubtsOf(o).map((x) => `${name(c, o)}: ${x}`))) })),
    cols.some((c) => clash(c).length) && row('clashes', 'Clashes', (c) => { const l = clash(c); return { lead: none(l, 'None'), bad: l }; }),
    row('units', 'Units', (c) => { const t = totals(withUnits(c.os, state.plan[term], state.bids?.[term]?.status), state.plan[term]), bad = unitNote(t); return { lead: unitSum(t) + waitWords(t), bad: bad ? [bad] : [] }; }),
    row('exams', 'Exams', (c) => { const l = c.os.filter((o) => hasExam(o) && !writes(c, o)), each = [...examList(l).map(({ o, e }) => [o, { ex: e }]), ...l.filter((o) => !o.ex).map((o) => [o, o])];
      return { lead: workLine(c.os, false, paperOf(state, term, c.i)), bad: examDays(l), items: each.map(([o, x]) => ({ key: o.crn, text: examWhen(x), sub: `${name(c, o)}${examSays(x)}${eitherWay(o) ? ', or a paper' : ''}` })) }; }, true),
    row('papers', 'Papers', (c) => { const l = [...c.os.filter(mustWrite), ...c.os.filter(eitherWay)]; return { lead: none(l, 'None'), items: l.map((o) => ({ key: o.crn, text: name(c, o), sub: writes(c, o) ? 'Choose the paper, not the exam' : { 'Short papers': 'Short papers', 'Exam and paper': 'As well as an exam', 'Exam and short papers': 'Short papers, as well as an exam', 'Exam or paper': 'Or the exam' }[workWords(o)] ?? '' })) }; }),
    row('days', 'Days without class', (c) => { const timed = c.os.some((o) => o.m.some((m) => m[0])), free = freeDays(c.os), loose = c.os.filter((o) => !o.m.some((m) => m[0])).map((o) => name(c, o)); return { lead: !timed ? '' : free.length ? and(free.map((d) => DAYS_LONG[d])) : 'None', notes: loose.length ? [`No set time: ${loose.join(', ')}`] : [] }; }),
    row('sizes', 'Class size', (c) => ({ lead: none(c.os, 'None'), items: rows.get(c).map((o) => { const last = lastSize(o, D); return { key: o.crn, text: name(c, o), sub: !sizesLoaded() ? 'Not loaded' : last ? sizeWords({ ...last, newer: null, was: /seats/.test(last.was) ? '' : last.was }) : noSize(o, D) || 'Not known', note: fewSeats(o, last) ? `${n(o.cap, 'seat')} in ${termLabel(term)}` : '' }; }) })), // what is past and what is now, each with its term
    cols.some((c) => c.os.some((o) => o.gm === 3)) && row('creditfail', 'Credit/fail', (c) => { const l = rows.get(c).filter((o) => o.gm === 3); return { lead: none(l, 'None'), items: l.map((o) => ({ key: o.crn, text: name(c, o) })) }; }),
    sizesLoaded() && row('honors', 'Honors', (c) => { const items = grouped(c, (o) => o.gm !== 3 && curve(o, { last: lastSize(o, D) }).short); return { lead: none(items, 'Not stated'), items }; }),
    row('enroll', 'Permission or limited seats', (c) => { const items = grouped(c, (o) => wayOf(o, { D, state, html: texts?.[o.crn] })?.text, ['Needs the professor’s permission', 'Needs the professor’s permission and an application', 'Needs an application']); return { lead: none(items, 'None'), items }; }),
    row('degree', 'Toward the degree', (c) => { const items = degree(c.i, { D, state, term }); return { lead: none(items, 'None'), items }; }),
  ].filter(Boolean);
}

// The styles come with this file, so that the first page does not carry them.
let styles; export const styled = () => (styles ??= new Promise((ok) => { const l = document.createElement('link'); l.rel = 'stylesheet'; l.href = new URL('../../css/views/compare.css', import.meta.url); l.onload = l.onerror = ok; document.head.append(l); }));

const line = (t, cls) => h('p' + cls, String(t).split(/(\d+ enrolled|(?:Spring|Summer|Fall) \d{4})/).map((s, k) => (k % 2 ? h('span.cmp-size', s) : s))); // a number and a term are never cut in two
/** One cell of a row, for the plans too (components/compareplans.js). */
export const cell = (c, tone) => [c.lead && h('p.cmp-lead', c.lead), c.bad.map((t) => h('p.cmp-bad', t)),
    c.items.length > 0 && h('ul', c.items.map((it) => h('li' + (it.same && !tone?.all ? '.is-same' : ''), it.g && tone?.color && h('i.classes-dot.week-t' + tone.color.get(it.g)), h('span.cmp-text', it.text), it.sub && line(it.sub, ''), it.note && h('p.cmp-note', it.note)))), c.notes.map((t) => h('p.cmp-note', t))];

/** onUse(i): the student chose schedule i. */
export async function openCompare({ D, store, term, onUse }) {
  await Promise.all([styled(), sizesLoaded() || Promise.race([loadSizes(), new Promise((r) => setTimeout(r, 700))])]);
  const x = store.schedOf(term), label = (i) => store.schedLabel(term, i).replace(/^m/, 'M'), narrow = matchMedia('(max-width:760px)');
  const all = x.list.map((l, i) => { const os = l.picks.map((c) => D.offering.get(term + '-' + c)).filter(Boolean); return { i, os, lost: l.picks.length - os.length }; }).filter((c) => x.list[c.i].picks.length);
  const pairs = all.flatMap((a, k) => all.slice(k + 1).map((b) => [a, b])); let pair = pairs.find((p) => p.some((c) => c.i === x.active)) ?? pairs[0], open = false, texts = null, close;
  const box = h('div.cmp'), short = (i) => x.list[i].name;
  function paint() {
    const two = narrow.matches && all.length > 2, cols = two ? pair : all, rows = compareRows(cols, { D, state: store.get(), term, texts }), diff = rows.filter((r) => !r.same), same = rows.filter((r) => r.same), both = cols.length > 2 ? 'all three' : 'both';
    const act = box.contains(document.activeElement) && document.activeElement.dataset.f, colors = cols.map((c) => tones(c.os)), others = cols.filter((c) => c.i !== x.active).length; box.style.setProperty('--cols', String(cols.length));
    mountIn(box,
      two && h('div.cmp-pairs', { role: 'group', 'aria-label': 'Schedules to compare' }, pairs.map((p, k) => h('button.btn', { type: 'button', 'data-f': 'p' + k, 'aria-pressed': String(p === pair), onClick: () => { pair = p; paint(); } }, `${short(p[0].i)} and ${short(p[1].i)}`))),
      h('table', { role: 'table', 'aria-label': 'What differs' },
        h('thead', { role: 'rowgroup' }, h('tr', { role: 'row' }, h('td.cmp-corner', { role: 'cell' }), cols.map((c) => h('th', { role: 'columnheader', scope: 'col' }, h('span.cmp-name', label(c.i)), miniWeek(c.os, { times: true }))))),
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
