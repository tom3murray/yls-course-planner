// The degree as a short checklist: the units, then one line per requirement, always in the same order. A line opens what
// counts for it (components/pick.js). The rules that follow from ordinary course loads sit in one fold until one needs attention.
import { h, icon, mountIn } from '../lib/dom.js';
import { audit, SOURCES } from '../lib/requirements.js';
import { isTransfer } from '../lib/planops.js';
import { nextTermCode, termLabel } from '../lib/format.js';

const link = (s, text = s.label) => h('a', { href: s.url, target: '_blank', rel: 'noopener' }, text);
const pct = (n, of) => `${Math.max(0, Math.min(100, (100 * n) / of))}%`;
const MAIN = ['crim', 'pr', 'exp', 'ccc', 'saw', 'sp'], NAME = { crim: 'Criminal Law' };
const TOTALS = ['classroom', 'afterfirst', 'graded']; // these follow from the unit total, so they stay in the fold until the end is near
export const nameOf = (i) => NAME[i.id] ?? i.title;
export function progress(i) { // "Done", "Planned", "2 of 6 units"
  const n = i.have + i.planned; if (i.status === 'done') return 'Done'; if (i.status === 'ontrack') return 'Planned'; if (i.status === 'over') return 'Over the limit'; if (i.status === 'info') return `${n} of up to ${i.need} units`;
  return i.id === 'writingdeadline' ? 'Too late' : ['crim', 'ccc'].includes(i.id) || !n ? 'Not yet' : `${n} of ${i.need} ${i.id === 'terms' ? 'terms' : 'units'}`;
}

// What to show for a state. rows: the checklist, in order; `sub` is a second line and `urgent` marks a missing item with little time left.
// left, totals, over, settled: every item is in exactly one. Pure, so tests can read it.
export function reqsView(state, D) {
  const { items, headline, blank } = audit(state, D), units = items.find((i) => i.id === 'units'), rest = items.filter((i) => i !== units), short = rest.filter((i) => i.status === 'short');
  const near = !!headline && !blank.length, totals = near ? [] : short.filter((i) => TOTALS.includes(i.id) || (i.id === 'graded2' && i.have + i.planned === 0 && !blank.length)); // the second term has no courses yet: nothing to warn about
  // No paper yet is one fact, already said by the two paper requirements. The deadline is a row of its own only when a planned paper comes too late.
  const none = (id) => { const i = items.find((x) => x.id === id); return i.have + i.planned === 0; }, late = short.find((i) => i.id === 'writingdeadline'), quiet = late && none('saw') && none('sp') ? late : null;
  // A second term with nothing entered says nothing about graded units. The line at the top asks for its courses.
  const hide = (i) => totals.includes(i) || i === quiet || (i.id === 'graded2' && blank.length > 0 && none('graded2'));
  const gone = quiet && quiet.pen <= D.next, soon = quiet && quiet.pen <= nextTermCode(D.next);
  const dress = (i) => ({ ...i, late: (i.id === 'saw' && soon) || (i.id === 'writingdeadline' && i.status === 'short'), urgent: i.status === 'short' && !blank.length && (near || (i.id === 'saw' && soon)), sub: quiet && i.id === 'saw' ? (gone ? `First paper was due by ${quiet.due}` : `First paper due ${quiet.due.replace(/^the /, '')}`) : '' });
  const left = short.filter((i) => !hide(i)).map(dress), over = rest.filter((i) => i.status === 'over');
  return { units, totals, left, pen: items.find((i) => i.id === 'writingdeadline')?.pen, // the term the first paper must come before
     over, settled: rest.filter((i) => i.status === 'done' || i.status === 'ontrack' || (i.status === 'info' && i.have + i.planned > 0)), headline,
    blank, rows: [...MAIN.map((id) => rest.find((i) => i.id === id)).filter(Boolean).map(dress), ...left.filter((i) => !MAIN.includes(i.id)), ...over] };
}

export function reqsPanel({ D, store, onOpen }) {
  const el = h('section.reqs', { 'aria-label': 'Degree requirements' }); let last = null, fold = false, shown = false; // shown: the whole list on a phone, where at first only what is urgent shows
  const row = (i) => h('li', h('button.reqs-row', { type: 'button', 'data-s': i.status, 'data-urgent': i.urgent || i.status === 'over', 'data-f': 'req|' + i.id, 'aria-haspopup': 'dialog', onClick: () => onOpen(i.id) },
    h('span.reqs-dot', { 'aria-hidden': 'true' }, i.status === 'done' && icon('check')), h('span.reqs-name', nameOf(i), i.sub && h('span' + (i.late ? '.is-late' : ''), i.sub)), h('span.reqs-note' + (i.late && !i.sub ? '.is-late' : ''), progress(i)), i.status === 'short' && icon('right')));
  function refresh() {
    const s = store.get(), key = JSON.stringify([s.plan, s.profile, s.sched, isTransfer(s), shown]);
    if (key === last) return; last = key;
    const { units: u, totals, left, over, settled, rows, blank } = reqsView(s, D), all = u.have + u.planned, others = [...totals, ...settled].filter((i) => !MAIN.includes(i.id)), open = shown;
    el.toggleAttribute('data-open', open);
    mountIn(el,
      h('h2', 'Degree requirements'),
      h('p.reqs-units', h('strong', `${all} of ${u.need} units`), u.planned > 0 && h('span', `${u.have} taken, ${u.planned} planned`)),
      h('span.reqs-bar', { 'aria-hidden': 'true' }, h('span.reqs-have', { style: { width: pct(u.have, u.need) } }), h('span.reqs-plan', { style: { width: pct(Math.min(u.planned, u.need - u.have), u.need) } })),
      blank.length > 0 && h('p.reqs-blank', `Not counted yet: ${blank.map(termLabel).join(', ')}.`),
      h('button.btn.link.reqs-peek.no-print', { type: 'button', 'data-f': 'req|peek', 'aria-expanded': String(open), onClick: () => { shown = !open; refresh(); el.querySelector('.reqs-peek').focus(); } }, left.length + over.length ? `${left.length + over.length} still to plan` : 'All planned', icon('down')),
      h('div.reqs-body', h('ul', rows.map(row)),
        h('details', { open: fold, onToggle: (e) => { fold = e.currentTarget.open; } }, h('summary', { 'data-f': 'req|more' }, h('span', 'Other rules'), h('span.reqs-note', totals.length > 0 && `${totals.length} still to plan`), icon('down')),
          h('ul.reqs-rules', others.map((i) => h('li', h('p', h('strong', nameOf(i)), h('span.reqs-note', progress(i))), h('p', i.text)))),
          h('p.small.muted', 'Rules: ', link(SOURCES.bulletin, 'YLS Bulletin'), ' and ', link(SOURCES.writing, 'writing requirements'), '.')),
        h('p.small.muted.reqs-final', 'A planning aid. The registrar and ', link(SOURCES.degreeAudit), ' have the final word.')));
  }
  refresh(); return { el, refresh };
}
