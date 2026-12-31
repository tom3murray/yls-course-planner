// The degree as a short checklist: the units, then what is still open, each with what is missing in a few words. What is done or planned
// waits in a fold. A line opens what counts for it (components/pick.js). The rules that follow from ordinary course loads sit in one fold until one needs attention.
import { h, icon, mountIn } from '../lib/dom.js';
import { audit, resolve, RULES, SOURCES, ONE_OF } from '../lib/requirements.js';
import { isTransfer, rangeText, roomOf } from '../lib/planops.js';
import { nextTermCode, termLabel } from '../lib/format.js';

const link = (s, text = s.label) => h('a', { href: s.url, target: '_blank', rel: 'noopener' }, text);
const pct = (n, of) => `${Math.max(0, Math.min(100, (100 * n) / of))}%`;
const MAIN = ['crim', 'torts', 'pr', 'exp', 'ccc', 'saw', 'sp'];
const TOTALS = ['classroom', 'afterfirst', 'graded']; // these follow from the unit total, so they stay in the fold until the end is near
export const nameOf = (i) => i.name ?? i.title;
export function progress(i) { // "Done", "Planned", "2 of 6 units"
  const n = i.have + i.planned; if (i.word) return i.word; if (i.check) return 'Check timing'; if (i.status === 'done') return 'Done'; if (i.status === 'ontrack') return 'Planned'; if (i.status === 'over') return 'Over the limit'; if (i.status === 'info') return `${n} of up to ${i.need} units`;
  return i.id === 'writingdeadline' ? (i.end ? 'Too late' : 'Not yet') : ['crim', 'torts', 'ccc'].includes(i.id) || !n ? 'Not yet' : `${n} of ${i.need} ${i.id === 'terms' ? 'terms' : 'units'}`;
}
// What an open requirement still lacks, in a few words: "6 more units", "One ethics course, 2 units or more".
export function missing(i) {
  const n = i.have + i.planned, gap = i.need - n, more = `${gap} more ${i.id === 'terms' ? 'term' : 'unit'}${gap === 1 ? '' : 's'}`;
  if (i.status === 'over') return `${n} units, only ${i.need} count`; if (i.status !== 'short') return '';
  if (i.id === 'writingdeadline') return i.end ? `Planned for ${termLabel(i.end)}, due by ${i.due}` : `Due by ${i.due}`;
  if (i.id === 'graded2' && i.have) return `${n} of ${i.need} units listed`;
  if (i.id === 'ccc') return i.by ? `One more course, by ${termLabel(i.by)}` : 'One more course';
  return { crim: i.fit === 'either' ? 'The one you have not taken' : 'One course', torts: 'One course', pr: 'One ethics course, 2 units or more', saw: !n && 'One graded paper, 3 units', sp: !n && 'One more paper, 2 units' }[i.id] || more;
}
// Does a course count for a requirement? The same facts that lib/requirements.js reads.
const has = (k) => (x) => x.req.includes(k), paper = (u) => (x) => x.paper && x.gm !== 3 && x.kind !== 'outside' && x.hi >= u, isGraded = (x) => (x.gm === 1 || x.gm === 2) && x.kind !== 'outside';
export const FITS = { crim: (x) => x.crim, torts: (x) => x.torts, pr: (x) => x.req.includes('pr') && x.hi >= RULES.pr, exp: has('exp'), ccc: has('ccc'), saw: paper(RULES.saw), sp: paper(RULES.sp), graded: isGraded, graded2: isGraded, classroom: (x) => x.kind === 'class', afterfirst: () => true };
export const fitsFor = (i, id = i?.id) => (i?.fit ? (x) => x.torts || (i.fit === 'either' && x.crim) : FITS[id] ?? (() => true));
export const PAPER_IDS = ['saw', 'sp'];
// The seminar, the fieldwork and the "Advanced" version of one clinic share a key.
export const clinicKey = (title) => title.toLowerCase().replace(/^advanced /, '').replace(/:? *\b(fieldwork|seminar)\b.*$/, '').replace(/ clinic$/, '').trim();
/** The courses in "Want to take" that would meet requirement i: [{title, u, hi, shared}]. A clinic with its fieldwork is one. A paper is lined up only when the student said the course is for it.
 *  shared: it would also meet the professional responsibility or the experiential requirement, and one course can meet only one of them. */
export function linedUp(state, D, i) {
  const at = nextTermCode(D.next), out = new Map(), fits = fitsFor(i);
  for (const e of roomOf(state, D)) {
    const r = resolve(e, at, D), id = i.id; if (e.tag ? e.tag !== id && (PAPER_IDS.includes(id) || ['pr', 'exp'].includes(id)) : false) continue;
    if (e.tag !== id && (!e.g || PAPER_IDS.includes(id) || !fits(r))) continue;
    const k = r.clinic || /fieldwork/i.test(r.title) ? clinicKey(r.title) : e.g ?? r.title, x = out.get(k), shared = !e.tag && ['pr', 'exp'].includes(id) && FITS.pr(r) && FITS.exp(r);
    x ? Object.assign(x, { u: x.u + r.u, hi: x.hi + r.hi, shared: x.shared || shared, title: x.title.replace(/:? *\b(fieldwork|seminar)$/i, '') }) : out.set(k, { title: r.title, u: r.u, hi: r.hi, shared });
  }
  return [...out.values()];
}
const BY_UNITS = ['exp', 'classroom', 'afterfirst', 'graded', 'graded2'];
/** "Trial Practice lined up", "2 courses lined up, 5 units. That would be enough." '' when nothing is. */
export function linedText(i, l) {
  if (!l.length) return ''; const lo = l.reduce((n, x) => n + x.u, 0), hi = l.reduce((n, x) => n + x.hi, 0), gap = i.need - i.have - i.planned, byUnits = BY_UNITS.includes(i.id);
  const what = l.length === 1 ? `${l[0].title} lined up` : `${l.length} courses lined up`; if (!byUnits) return what;
  return `${what}, ${rangeText(lo, hi)}. ${lo >= gap ? 'That would be enough' : hi >= gap ? 'That could be enough' : `${gap - hi} more would be needed`}`;
}
const settledRow = (i) => ['done', 'ontrack'].includes(i.status) && !i.check && !i.word;

// What to show for a state. rows: the checklist, in order; `sub` is the date a paper must meet and `urgent` marks a missing item with little time left.
// papers: {text, late}, the same date in one line for under the two papers, which stand together. Null when no date is ahead, or one is met.
// left, totals, over, settled: every item is in exactly one. Pure, so tests can read it.
export function reqsView(state, D) {
  const { items, headline, blank, notes } = audit(state, D), units = items.find((i) => i.id === 'units'), rest = items.filter((i) => i !== units), short = rest.filter((i) => i.status === 'short');
  const near = !!headline && !blank.length, totals = near ? [] : short.filter((i) => TOTALS.includes(i.id) || (i.id === 'graded2' && i.have + i.planned === 0 && !blank.length)); // the second term has no courses yet: nothing to warn about
  // No paper yet is one fact, already said by the two paper requirements. The deadline is a row of its own only when a planned paper comes too late.
  const none = (id) => { const i = items.find((x) => x.id === id); return i.have + i.planned === 0; }, late = short.find((i) => i.id === 'writingdeadline'), quiet = late && none('saw') && none('sp') ? late : null;
  // A second term with nothing entered says nothing about graded units. The line at the top asks for its courses.
  const hide = (i) => totals.includes(i) || i === quiet || (i.id === 'graded2' && blank.length > 0 && none('graded2'));
  const gone = quiet && !blank.length && quiet.pen <= D.next, soon = quiet && !blank.length && quiet.pen <= nextTermCode(D.next); // a passed deadline means nothing until the finished terms are filled in
  const told = quiet && (gone || quiet.pen > D.next), paper = (i) => i.id === 'saw' || i.id === 'sp';
  const dress = (i) => ({ ...i, late: (paper(i) && gone) || (i.id === 'writingdeadline' && i.status === 'short'), urgent: i.status === 'short' && !blank.length && (near || (paper(i) && soon)), sub: told && paper(i) ? `This paper or your other one ${gone ? 'was' : 'is'} due by ${quiet.due}` : '',
    help: gone && paper(i) ? `One of your two papers was due by ${quiet.due}. If you finished one, count it below. If not, ask the registrar now, before you register for more classes.` : '' });
  const left = short.filter((i) => !hide(i)).map(dress), over = rest.filter((i) => i.status === 'over');
  return { units, totals, left, papers: told ? { late: !!gone, text: gone ? `One of these two papers was due by ${quiet.due}.` : `Finish either of these two papers by ${quiet.due}.` } : null, pen: items.find((i) => i.id === 'writingdeadline')?.pen, // the term the first paper must come before
     over, settled: rest.filter((i) => i.status === 'done' || i.status === 'ontrack' || (i.status === 'info' && i.have + i.planned > 0)), headline,
    blank, notes, rows: [...MAIN.map((id) => rest.find((i) => i.id === id)).filter(Boolean).map(dress), ...left.filter((i) => !MAIN.includes(i.id)), ...over] };
}

// The courses behind a requirement: what counts, then what does not and why. onMove(course, requirement id) moves one; without it the list is only to read.
export function courseList(i, onMove) {
  const l = i.courses ?? [], on = l.filter((x) => x.on), off = l.filter((x) => !x.on), units = on.reduce((n, x) => n + x.u, 0);
  const line = (x) => h('li', h('div.grow', h('strong', x.title), h('span.muted.small', [termLabel(x.term), rangeText(x.u, x.hi), x.why].filter(Boolean).join(' · '))),
    onMove && x.to.map((k) => h('button.btn', { type: 'button', onClick: () => onMove(x, k), 'aria-label': `Count ${x.title} for ${ONE_OF[k]}` }, x.on ? `Count for ${ONE_OF[k]}` : 'Count it here')));
  const part = (title, list) => list.length > 0 && (list.length > 6 ? h('details', h('summary', title), h('ul.plan-pick.reqs-list', list.map(line))) : h('div', h('h3', title), h('ul.plan-pick.reqs-list', list.map(line))));
  return [part(['crim', 'torts', 'pr', 'ccc'].includes(i.id) ? 'Counted' : `Counted: ${rangeText(units)}`, on), part('Not counted', off)];
}
export function reqsPanel({ D, store, onOpen, all: whole = false }) { // all: no fold on a phone
  const el = h('section.reqs', { 'aria-label': 'Degree requirements' }); let last = null, fold = false, shown = whole, met = whole, span = ''; const stay = new Set(); // stay: what was open when the page came up keeps its place once it is planned // shown: the whole list on a phone, where at first only what is urgent shows
  const says = (i) => missing(i) || ((i.check || i.word) && progress(i));
  const lined = (i) => (i.status === 'short' && MAIN.includes(i.id) ? linedText(i, linedUp(store.get(), D, i)) : '');
  const row = (i, up = lined(i)) => h('li', h('button.reqs-row', { type: 'button', 'data-s': i.check || i.word ? 'check' : i.status, 'data-urgent': i.urgent || i.status === 'over', 'data-f': 'req|' + i.id, 'aria-haspopup': 'dialog', onClick: () => onOpen(i.id) },
    h('span.reqs-dot', { 'aria-hidden': 'true' }, i.check || i.word ? '?' : i.status === 'done' && icon('check')), h('span.reqs-name', nameOf(i), says(i) && [' ', h('span' + (i.id === 'writingdeadline' ? '.is-late' : ''), says(i))], up && [' ', h('span.reqs-up', up)]), !says(i) && h('span.reqs-note', progress(i)), (i.check || i.word || i.status === 'short') && icon('right')));
  function refresh() {
    const s = store.get(), key = JSON.stringify([s.plan, s.profile, s.sched, s.interest, s.prefs?.room, isTransfer(s), shown, met]);
    if (key === last) return; last = key;
    const { units: u, totals, left, over, settled, rows, blank, headline, notes, papers } = reqsView(s, D), all = u.have + u.planned, others = [...totals, ...settled].filter((i) => !MAIN.includes(i.id)), open = shown;
    const now = [s.profile.start, s.profile.grad, isTransfer(s)].join(); if (now !== span) { span = now; stay.clear(); } for (const i of rows) if (!settledRow(i)) stay.add(i.id);
    const list = rows.filter((i) => stay.has(i.id)).flatMap((i) => [row(i), i.id === 'sp' && papers && h('li.reqs-due' + (papers.late ? '.is-late' : ''), { 'data-urgent': !!i.urgent }, papers.text)]), folded = rows.filter((i) => !stay.has(i.id)), count = (k, w) => { const n = folded.filter((i) => i.status === k).length; return n > 0 && `${n} ${w}`; };
    el.toggleAttribute('data-open', open);
    mountIn(el,
      h('h2', 'Degree requirements'),
      h('p.reqs-units', h('strong', `${u.hi > all ? `${all}–${u.hi}` : all} of ${u.need} units`), u.planned > 0 && h('span', `${u.have} taken, ${u.planned} planned`)),
      h('span.reqs-bar', { 'aria-hidden': 'true' }, h('span.reqs-have', { style: { width: pct(u.have, u.need) } }), h('span.reqs-plan', { style: { width: pct(Math.min(u.planned, u.need - u.have), u.need) } })),
      isTransfer(s) && h('p.reqs-blank', s.profile.credit?.units ? `Includes ${Math.min(28, s.profile.credit.units)} units from the first law school.` : 'Does not include units from the first law school yet.'),
      blank.length > 0 && h('p.reqs-blank', headline.text),
      !whole && h('button.btn.link.reqs-peek.no-print', { type: 'button', 'data-f': 'req|peek', 'aria-expanded': String(open), onClick: () => { shown = !open; refresh(); el.querySelector('.reqs-peek').focus(); } }, left.length + over.length ? `${left.length + over.length} still to plan` : 'All planned', icon('down')),
      h('div.reqs-body', h('ul', list),
        folded.length > 0 && list.length > 0 && h('button.btn.link.reqs-fold.no-print', { type: 'button', 'data-f': 'req|met', 'aria-expanded': String(met), onClick: () => { met = !met; refresh(); el.querySelector('.reqs-fold').focus(); } }, [count('done', 'done'), count('ontrack', 'planned')].filter(Boolean).join(', '), icon('down')),
        folded.length > 0 && h('ul', { class: met || !list.length ? null : 'reqs-shut' }, folded.map((i) => row(i))),
        h('details', { open: fold, onToggle: (e) => { fold = e.currentTarget.open; } }, h('summary', { 'data-f': 'req|more' }, h('span', 'Other rules'), icon('down')),
          h('ul.reqs-rules', others.map((i) => h('li', h('p', i.courses?.length ? h('button.btn.link', { type: 'button', 'data-f': 'req|' + i.id, 'aria-haspopup': 'dialog', onClick: () => onOpen(i.id) }, nameOf(i)) : h('strong', nameOf(i)), h('span.reqs-note', progress(i))), h('p', i.text))), notes.map((n) => h('li', h('p', h('strong', n.title)), h('p', n.text)))),
          h('p.small.muted', 'Rules: ', link(SOURCES.bulletin, 'YLS Bulletin'), ' and ', link(SOURCES.writing, 'writing requirements'), '.')),
        h('p.small.muted.reqs-final', 'A planning aid. The registrar and ', link(SOURCES.degreeAudit), ' have the final word.')));
  }
  refresh(); return { el, refresh };
}
