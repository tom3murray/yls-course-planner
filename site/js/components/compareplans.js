// Two versions of the long-term plan side by side, in the table of Compare schedules: what each still needs, and every term that differs.
import { h, dialog, mountIn } from '../lib/dom.js';
import { andList, termLabel } from '../lib/format.js';
import * as P from '../lib/planops.js';
import { worksOfTerm } from '../lib/usual.js';
import { plansOf } from '../lib/store.js';
import { paperOf } from '../lib/exams.js';
import { withPlan } from '../lib/plans.js';
import { reqsView } from './reqs.js';
import { styled, cell } from './compare.js';

/** states: the student with each plan (withPlan). -> [{id, title, same, cells}], as compareRows() of compare.js. Every number is that of My plan. */
export function planRows(states, D) {
  const terms = [...new Set(states.flatMap((s) => [...P.termCodes(s, D), ...Object.keys(s.plan)]))].filter((t) => t > D.next || (t === D.next && new Set(states.map((s) => P.isAway(s, t))).size > 1) || states.some((s) => P.askedIn(s, t, D).length)).sort(); // a term that has begun is the same in every version, but for a term away next and for what was only planned in one of them
  const row = (id, title, of) => {
    const cells = states.map((s) => ({ lead: '', items: [], bad: [], notes: [], ...of(s) })), sets = cells.map((c) => new Set(c.items.map((x) => x.key)));
    for (const c of cells) { for (const x of c.items) x.same = sets.every((s) => s.has(x.key)); c.items.sort((a, b) => a.same - b.same); }
    const print = (c) => JSON.stringify([c.lead, c.items.map((x) => x.key).sort(), c.notes]); return { id, title, cells, same: cells.every((c) => print(c) === print(cells[0])) };
  };
  const list = (l, where) => l.filter((e) => !P.isTucked(e, l, D)).map((e) => { const text = P.halfWith(e, l, D) ? P.clinicName(P.titleOf(e, D)) : P.titleOf(e, D); return { key: [e.g ?? text, e.ask ? 'ask' : e.prof ?? '', where === 'term' ? e.u ?? '' : e.season].join('|'), text, sub: e.ask ? P.UNCONFIRMED : e.prof ?? '' }; });
  return [
    row('needs', 'Degree', (s) => { const v = reqsView(s, D), sum = [v.sum].flat().filter(Boolean).map((x) => x.text ?? x).join('. '); return { lead: `${v.units.have + v.units.planned} of ${v.units.need} units`, notes: [sum || 'Everything you need is planned'] }; }),
    row('dates', 'Graduation', (s) => { const v = reqsView(s, D).items.find((i) => i.id === 'writingdeadline'), ts = P.termCodes(s, D), away = ts.filter((t) => P.isAway(s, t)); return { lead: s.profile.start ? termLabel(ts.at(-1)) : 'Not chosen yet', notes: [away.length > 0 && `${s.profile.joint ? 'At your other school' : 'Away'}: ${andList(away.map(termLabel))}`, v && v.status !== 'done' && `First paper due by ${v.due}`].filter(Boolean) }; }),
    ...terms.map((t) => row(t, termLabel(t), (s) => { const away = P.isAway(s, t), l = away ? P.creditThere(s, t) : t <= D.next ? P.effectiveTerm(s, t, D).entries : s.plan[t] ?? [], open = P.askedIn(s, t, D).map((e) => ({ ...e, ask: 1 })), items = [...list(l, 'term'), ...list(open, 'term')]; if (away) return { items: list(open, 'term'), lead: `${s.profile.joint ? 'At your other school' : 'Away'}${l.length ? `, ${P.rangeText(P.totalUnits(l, t, D))}` : ''}` }; if (!l.length && s.profile.start && !P.termCodes(s, D).includes(t)) return { lead: 'After graduation' }; return { lead: l.length ? `${P.rangeText(P.totalUnits(l, t, D), P.maxUnits(l, t, D))}${worksOfTerm(l, t, D, paperOf(s, t)).replace(/^./, ', $&')}` : t < D.next ? 'Nothing confirmed' : 'Nothing planned yet', items }; })),
    row('room', P.ROOM, (s) => { const l = P.roomOf(s, D); return { lead: l.length ? '' : 'Nothing', items: list(l, 'room') }; }),
  ];
}

/** onUse(i): the student chose plan i. */
export async function openComparePlans({ D, onUse }) {
  await styled(); const { active, list } = plansOf(), others = list.map((_, i) => i).filter((i) => i !== active); let to = others[0], close;
  const box = h('div.cmp', { style: { '--cols': '2' } }), name = (i) => list[i].name;
  function paint() {
    const cols = [active, to], rows = planRows(cols.map(withPlan), D), diff = rows.filter((r) => !r.same), same = rows.filter((r) => r.same), had = box.contains(document.activeElement);
    mountIn(box,
      others.length > 1 && h('div.cmp-pairs', { role: 'group', 'aria-label': `Compare ${name(active)} with` }, others.map((i) => h('button.btn', { type: 'button', 'aria-pressed': String(i === to), onClick: () => { to = i; paint(); } }, name(i)))),
      h('table', { role: 'table', 'aria-label': 'What differs' },
        h('thead', { role: 'rowgroup' }, h('tr', { role: 'row' }, h('td.cmp-corner', { role: 'cell' }), cols.map((i) => h('th', { role: 'columnheader', scope: 'col' }, h('span.cmp-name', name(i)))))),
        h('tbody', { role: 'rowgroup' }, diff.map((r) => h('tr', { role: 'row', 'data-row': r.id }, h('th', { role: 'rowheader', scope: 'row' }, r.title), r.cells.map((c) => h('td', { role: 'cell' }, cell(c))))))),
      !diff.length ? h('p', 'Nothing differs between the two.') : same.length > 0 && h('p.cmp-note', `The same in both: ${same.map((r) => r.title.replace(/^(Degree|Graduation)/, (x) => x.toLowerCase())).join(', ')}.`),
      h('div.cmp-foot', h('span.cmp-corner'), h('div', h('span.cmp-who', { 'aria-hidden': 'true' }, name(active)), h('p', h('span.sr-only', name(active) + ': '), 'In use now')),
        h('div', h('span.cmp-who', { 'aria-hidden': 'true' }, name(to)), h('button.btn.primary', { type: 'button', 'aria-label': `Use this one: ${name(to)}`, onClick: () => { const i = plansOf().list.findIndex((x) => x.name === name(to)); close(); if (i >= 0) onUse(i); } }, 'Use this one'))));
    if (had) box.querySelector('[aria-pressed=true]')?.focus({ preventScroll: true });
  }
  paint(); close = dialog('Compare plans', box, { wide: true });
}
