// Degree requirements: the unit total, then what is still missing with the next step for each, and everything settled in one fold.
// refresh() redraws only when the student's data changed.
import { h, icon, mountIn } from '../lib/dom.js';
import { audit, SOURCES } from '../lib/requirements.js';
import { isTransfer } from '../lib/planops.js';

const link = (s, text = s.label) => h('a', { href: s.url, target: '_blank', rel: 'noopener' }, text);
const pct = (n, of) => `${Math.max(0, Math.min(100, (100 * n) / of))}%`;
const TOTALS = ['classroom', 'afterfirst', 'graded']; // these follow from the unit total, so they sit under it until the end is near
const soFar = (i) => (['crim', 'writingdeadline', 'ccc'].includes(i.id) || !(i.have + i.planned) ? 'Not yet' : `${i.have + i.planned} of ${i.need} ${i.id === 'terms' ? 'terms' : 'units'}`);

// What to show for a state: {units, totals, left, over, settled, headline}. Pure, so tests can read it.
export function reqsView(state, D) {
  const { items, headline, blank } = audit(state, D), units = items.find((i) => i.id === 'units'), rest = items.filter((i) => i !== units), short = rest.filter((i) => i.status === 'short');
  const totals = headline && !blank.length ? [] : short.filter((i) => TOTALS.includes(i.id));
  // No paper yet is one fact, already said by the two paper requirements. The deadline is a row of its own only when a planned paper comes too late.
  const none = (id) => { const i = items.find((x) => x.id === id); return i.have + i.planned === 0; }, late = short.find((i) => i.id === 'writingdeadline'), quiet = late && none('saw') && none('sp') ? late : null;
  // A second term with nothing entered says nothing about graded units. The line at the top asks for its courses.
  const hide = (i) => totals.includes(i) || i === quiet || (i.id === 'graded2' && blank.length > 0 && none('graded2'));
  const left = short.filter((i) => !hide(i)).map((i) => ({ ...i, step: `${i.step ?? i.text}${quiet && i.id === 'saw' ? ' ' + quiet.text : ''}` }));
  return { units, totals, left, over: rest.filter((i) => i.status === 'over'), settled: rest.filter((i) => i.status === 'done' || i.status === 'ontrack' || (i.status === 'info' && i.have + i.planned > 0)), headline };
}

export function reqsPanel({ D, store }) {
  const el = h('section.reqs', { 'aria-label': 'Degree requirements' }), open = new Set(); let last = null;
  const fold = (id) => ({ open: open.has(id), onToggle: (e) => { e.currentTarget.open ? open.add(id) : open.delete(id); } });
  const row = (i, note, text = i.text) => h('li', h('p.reqs-line', h('strong', i.title), h('span', note)), h('p', text, i.need_key && [' ', h('a', { href: `#/courses/${i.need_key}`, 'aria-label': `Find courses: ${i.title}` }, 'Find courses')]));
  function refresh() {
    const s = store.get(), key = JSON.stringify([s.plan, s.profile, s.sched, isTransfer(s)]);
    if (key === last) return; last = key;
    const { units: u, totals, left, over, settled, headline } = reqsView(s, D), all = u.have + u.planned;
    mountIn(el,
      h('h2', 'Degree requirements'),
      headline && h('p.reqs-headline', { 'data-tone': headline.tone }, headline.text),
      h('p.reqs-line', h('strong', `${all} of ${u.need} units`), u.planned > 0 && h('span', `${u.have} taken, ${u.planned} planned`)),
      h('span.reqs-bar', { 'aria-hidden': 'true' }, h('span.reqs-have', { style: { width: pct(u.have, u.need) } }), h('span.reqs-plan', { style: { width: pct(Math.min(u.planned, u.need - u.have), u.need) } })),
      over.length > 0 && h('ul.reqs-list.reqs-over', over.map((i) => row(i, 'Over the limit'))),
      left.length > 0 && [h('h3', 'Still to plan'), h('ul.reqs-list', left.map((i) => row(i, soFar(i), i.step)))],
      totals.length > 0 && h('details', fold('totals'), h('summary', 'How the units must add up', icon('down')), h('ul.reqs-list', totals.map((i) => row(i, soFar(i), i.step)))),
      settled.length > 0 && h('details', fold('settled'), h('summary', `${settled.length} done or planned`, icon('down')), h('ul.reqs-list', settled.map((i) => row(i, { done: 'Done', ontrack: 'Planned' }[i.status])))),
      h('p.reqs-final.small.muted', 'This is a planning aid. The registrar and ', link(SOURCES.degreeAudit), ' have the final word. Rules: ', link(SOURCES.bulletin, 'YLS Bulletin'), ' and ', link(SOURCES.writing, 'writing requirements'), '.'));
  }
  refresh(); return { el, refresh };
}
