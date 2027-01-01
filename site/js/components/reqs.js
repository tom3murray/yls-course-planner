// The degree as a short checklist: the units, then what is still open, each with what is missing in a few words. What is done or planned
// waits in a fold. A line opens what counts for it (components/pick.js). The rules that follow from ordinary course loads sit in one fold until one needs attention.
import { h, icon, mountIn } from '../lib/dom.js';
import { audit, dueNow, wantedFor, RULES, SOURCES, ONE_OF } from '../lib/requirements.js';
import { clinicName, isTransfer, isAway, rangeText, WEAK } from '../lib/planops.js';
import { termsOf } from '../lib/store.js';
import { regularity, seasonChance } from '../lib/regular.js';
import { andList, nextTermCode, seasonOf, termLabel } from '../lib/format.js';

const link = (s, text = s.label) => h('a', { href: s.url, target: '_blank', rel: 'noopener' }, text);
const pct = (n, of) => `${Math.max(0, Math.min(100, (100 * n) / of))}%`;
const MAIN = ['crim', 'torts', 'pr', 'exp', 'ccc', 'saw', 'sp'];
const TOTALS = ['classroom', 'afterfirst', 'graded']; // these follow from the unit total, so they stay in the fold until the end is near
export const nameOf = (i) => i.name ?? i.title;
export function progress(i) { // "Done", "Planned", "2 of 6 units"
  const n = i.have + i.planned; if (i.word) { const x = i.word === 'Possible' && i.courses?.find((c) => c.on); return x ? `${clinicName(x.title)} may count` : i.word; } if (i.check) return 'Ask the registrar'; if (i.status === 'done') return 'Done'; if (i.status === 'ontrack') return i.ask ? 'Planned, if the professor agrees' : 'Planned'; if (i.status === 'over') return 'Over the limit'; if (i.status === 'info') return `${n} of up to ${i.need} units`;
  return i.id === 'writingdeadline' ? (i.end ? 'Too late' : 'Not yet') : ['crim', 'torts', 'ccc'].includes(i.id) || !n ? 'Not yet' : `${n} of ${i.need} ${i.id === 'terms' ? 'terms' : 'units'}`;
}
// What an open requirement still lacks, in a few words: "6 more units", "One ethics course, 2 units or more".
export function missing(i) {
  const n = i.have + i.planned, gap = i.need - n, more = `${gap} more ${i.id === 'terms' ? 'term' : 'unit'}${gap === 1 ? '' : 's'}${i.id === 'exp' ? ' of hands-on work' : ''}`;
  if (i.status === 'over') return `${n} units, only ${i.need} count`; if (i.status !== 'short') return '';
  if (i.id === 'writingdeadline') return i.end ? `Planned for ${termLabel(i.end)}, due by ${i.due}` : `Due by ${i.due}`;
  if (i.id === 'graded2' && i.over) return `Add another ${termLabel(i.term)} course`;
  if (i.id === 'ccc') return i.missed ? 'Was due by your first clinic' : i.by ? `One more course, by ${termLabel(i.by)}` : 'One more course';
  return { crim: i.fit === 'either' ? 'The one you have not taken' : 'One course', torts: 'One course', pr: 'One ethics course, 2 units or more', saw: !n && 'One graded paper, 3 units', sp: !n && 'One more paper, 2 units' }[i.id] || more;
}
// Does a course count for a requirement? The same facts that lib/requirements.js reads.
const has = (k) => (x) => x.req.includes(k), paper = (id) => (x) => ['yes', 'some'].includes(x.write?.[id].v) && x.gm !== 3 && x.kind !== 'outside' && (x.year ?? x.hi) >= RULES[id], isGraded = (x) => (x.gm === 1 || x.gm === 2) && x.kind !== 'outside';
export const FITS = { crim: (x) => x.crim, torts: (x) => x.torts, pr: (x) => x.req.includes('pr') && x.hi >= RULES.pr, exp: has('exp'), ccc: has('ccc'), saw: paper('saw'), sp: paper('sp'), graded: isGraded, graded2: isGraded, classroom: (x) => x.kind === 'class', afterfirst: () => true };
export const fitsFor = (i, id = i?.id) => (i?.fit ? (x) => x.torts || (i.fit === 'either' && x.crim) : FITS[id] ?? (() => true));
export const PAPER_IDS = ['saw', 'sp'];
// ---- can a course still meet a requirement in time?
/** The terms a student can still choose courses for. The school assigns the first one. */
export const openTerms = (state, D) => termsOf(state).filter((t) => t >= D.next && !isAway(state, t) && (t !== state.profile.start || isTransfer(state)));
/** Is term t early enough for requirement i? A paper has `pen` and `due` only while neither of the two papers is in time, `by` is the term of the first clinic. */
export const inTime = (i, t) => (i.id === 'graded2' ? t === i.term : i.missed ? false : PAPER_IDS.includes(i.id) ? !i.pen || t < i.pen : !i.by || t <= i.by);
/** Does a course run in one of these terms? 2: listed, or its usual semester. 1: it has run in that semester, but rarely. 0: no. */
export function reach(g, terms, D, r = regularity(g, D)) {
  return Math.max(0, ...terms.map((t) => { if (D.term.has(t)) return g.off.some((o) => o.t === t) ? 2 : 0; const s = r[seasonOf(t)]; return !s?.ran ? 0 : seasonChance(s.ran, s.of) >= WEAK ? 2 : 1; }));
}
export const lateText = (i) => (PAPER_IDS.includes(i.id) ? `Too late for your first paper, due by ${i.due}` : `Too late. Needed by ${termLabel(i.by)}`);
// The seminar, the fieldwork and the "Advanced" version of one clinic share a key.
export const clinicKey = (title) => title.toLowerCase().replace(/^advanced /, '').replace(/:? *\b(fieldwork|seminar)\b.*$/, '').replace(/ clinic$/, '').trim();
/** The courses in "Want to take" that are used for requirement i: [{title, u, hi}]. wanted: from wantedFor(). A clinic with its fieldwork is one. */
export function linedUp(wanted, i) {
  const out = new Map(), fits = fitsFor(i), id = i.id;
  for (const [r, job] of wanted) {
    if (r.no === id) continue; // marked for a paper it cannot have
    if (ONE_OF[id] ? job !== id || (r.tag !== id && !fits(r)) || (id === 'exp' && r.alone) : !r.g || !fits(r)) continue;
    const k = r.clinic || /fieldwork/i.test(r.title) ? clinicKey(r.title) : r.g ?? r.title, x = out.get(k);
    x ? Object.assign(x, { u: x.u + r.u, hi: x.hi + r.hi, title: x.title.replace(/:? *\b(fieldwork|seminar)$/i, '') }) : out.set(k, { title: !r.g && PAPER_IDS.includes(r.tag) ? 'a paper without a course' : r.title, u: r.u, hi: r.hi });
  }
  return [...out.values()];
}
const BY_UNITS = ['exp', 'saw', 'sp', 'classroom', 'afterfirst', 'graded'], lack = (i, l = i.lined ?? []) => (BY_UNITS.includes(i.id) ? Math.max(0, i.need - i.have - i.planned - l.reduce((n, x) => n + x.u, 0)) : 0);
export const covered = (i, l = i.lined ?? []) => i.status === 'short' && l.length > 0 && !lack(i, l); // enough is chosen
/** What is still missing once these are counted: "4 more units". */
export const gapText = (i, l = i.lined ?? []) => { const n = lack(i, l); return n ? `${l.every((x) => x.u === x.hi) ? '' : 'up to '}${n} more ${n === 1 ? 'unit' : 'units'}` : ''; };
/** Courses on the list "Want to take" that could meet a requirement: "Want to take: Trial Practice. Not in a term yet", "Want to take: 2 courses. 1 more unit needed". '' when none is. They meet nothing until they have a term,
 *  and never a rule of one term, such as the graded units of the second. */
export function linedText(i, l = i.lined ?? []) {
  if (!l.length) return ''; const gap = gapText(i, l);
  return `Want to take: ${l.length === 1 ? clinicName(l[0].title) : `${l.length} courses`}. ${gap ? `${gap[0].toUpperCase()}${gap.slice(1)} needed` : i.by ? `Needed by ${termLabel(i.by)}` : 'Not in a term yet'}`;
}
/** "1 done, 2 planned, 3 still needed": every line of the checklist once. */
export function tally(rows) {
  const n = {}; for (const i of rows) { const k = i.status === 'over' ? 'over the limit' : i.check || i.word ? 'to confirm with the registrar' : i.status === 'done' ? 'done' : i.status === 'ontrack' ? 'planned' : 'still needed'; n[k] = (n[k] ?? 0) + 1; }
  return ['done', 'planned', 'still needed', 'over the limit', 'to confirm with the registrar'].filter((k) => n[k]).map((k) => `${n[k]} ${k}`).join(', ');
}
const settledRow = (i) => ['done', 'ontrack'].includes(i.status) && !i.check && !i.word && !i.ask;

// A rule of this term in its own words: how many graded units there are so far, and that the required course can wait.
const nowWords = (i, second) => { const n = i.have + i.planned, open = i.status === 'short'; return !second ? {} : i.id === 'graded2' ? { label: `At least ${i.need} graded units`, note: !open ? '' : n ? `${n} so far, ${i.need - n} more` : 'Not credit/fail' } : ['crim', 'torts'].includes(i.id) && open ? { note: 'Now or in a later term' } : {}; };
// What to show for a state. rows: the checklist, in order; `sub` is the date a paper must meet and `urgent` marks a missing item with little time left.
// papers: {text, late}, the same date in one line for under the two papers, which stand together. Null when no date is ahead, or one is met.
// left, totals, over, settled: every item is in exactly one. Pure, so tests can read it.
export function reqsView(state, D) {
  const open = openTerms(state, D), canStill = (x, i) => !x.g || !state.profile.start || reach(D.group.get(x.g), PAPER_IDS.includes(i.id) ? open : open.filter((t) => inTime(i, t)), D) > 0; // a course that will not run again in time meets nothing
  const { items, headline, blank, notes, terms } = audit(state, D), wanted = wantedFor(state, D, items); for (const i of items) if (i.status === 'short' && i.id !== 'graded2') i.lined = linedUp(wanted.filter(([x]) => canStill(x, i)), i);
  const due = dueNow(state, D, { items, blank }), units = items.find((i) => i.id === 'units'), rest = items.filter((i) => i !== units), short = rest.filter((i) => i.status === 'short');
  const near = !!headline && !blank.length, totals = near ? [] : short.filter((i) => TOTALS.includes(i.id) || (i.id === 'graded2' && i.have + i.planned === 0 && !blank.length)); // the second term has no courses yet: nothing to warn about
  // No paper yet is one fact, already said by the two paper requirements. The deadline is a row of its own only when a planned paper comes too late.
  const none = (id) => { const i = items.find((x) => x.id === id); return i.have + i.planned === 0; }, late = short.find((i) => i.id === 'writingdeadline'), quiet = late && none('saw') && none('sp') ? late : null;
  // A second term with nothing entered says nothing about graded units. The line at the top asks for its courses.
  const hide = (i) => totals.includes(i) || i === quiet || (i.id === 'graded2' && blank.length > 0 && none('graded2'));
  const gone = quiet && !blank.length && quiet.pen <= D.next, soon = quiet && !blank.length && quiet.pen <= nextTermCode(D.next); // a passed deadline means nothing until the finished terms are filled in
  const first = late && !(blank.length && late.pen <= D.next) ? late : null, is = first?.pen <= D.next ? 'was' : 'is'; // neither paper is in time yet
  const told = quiet && (gone || quiet.pen > D.next), paper = (i) => i.id === 'saw' || i.id === 'sp', paperText = told && (gone ? `Written one already? Open it and count it. The first was due by ${quiet.due}.` : `Finish one of your two papers by ${quiet.due}.`);
  const dress = (i) => ({ ...i, late: (paper(i) && gone) || (i.id === 'writingdeadline' && i.status === 'short'), urgent: i.status === 'short' && !blank.length && (paper(i) && gone ? false : near || (paper(i) && soon)), ...(first && paper(i) && { pen: first.pen, due: first.due }),
    sub: first && paper(i) ? (first.end ? `Your other paper comes too late to be the first, so this one ${is} due by ${first.due}` : `This paper or your other one ${is} due by ${first.due}`) : '',
    help: gone && paper(i) ? `One of your two papers was due by ${quiet.due}. Written already? Count it below, or add it to the term when you wrote it. If not, ask the registrar before you register for more classes.` : i.missed ? i.text : '' });
  const left = short.filter((i) => !hide(i)).map(dress), over = rest.filter((i) => i.status === 'over');
  // What is due now stands apart from what the degree needs by graduation: {title, text, rows, term}, or null. In the second term those are its own rules, and once they are met one line says so.
  const paperRows = told && due.items.includes(quiet) ? rest.filter((i) => paper(i) && i.status === 'short') : [], nowRows = [...due.items.filter((i) => i !== quiet), ...paperRows].map((i) => ({ ...dress(i), ...nowWords(i, due.second) })), full = (terms.find((t) => t.code === D.next)?.hi ?? 0) >= RULES.min;
  const now = nowRows.length ? { title: `For ${termLabel(D.next)}`, text: paperRows.length ? paperText : due.second && full && nowRows.every((i) => i.status !== 'short') ? 'Your classes meet the rules for this term.' : '', rows: nowRows, term: due.second } : null; // term: these are rules of the second term
  return { units, totals, left, now, papers: told ? { late: !!gone, text: paperText } : null, pen: items.find((i) => i.id === 'writingdeadline')?.pen, // the term the first paper must come before
     over, near, settled: rest.filter((i) => i.status === 'done' || i.status === 'ontrack' || (i.status === 'info' && i.have + i.planned > 0)), headline,
    blank, notes, wanted, rows: [...MAIN.map((id) => rest.find((i) => i.id === id)).filter(Boolean).map(dress), ...left.filter((i) => !MAIN.includes(i.id)), ...over] };
}

// The courses behind a requirement: what counts, then what does not and why. onMove(course, requirement id) moves one; without it the list is only to read.
export function courseList(i, onMove) {
  const l = i.courses ?? [], on = l.filter((x) => x.on), off = l.filter((x) => !x.on), units = on.reduce((n, x) => n + x.u, 0);
  const line = (x) => h('li', h('div.grow', h('strong', x.title), h('span.muted.small', [termLabel(x.term), rangeText(x.u, x.hi), x.why].filter(Boolean).join(' · '))),
    onMove && x.to.map((k) => h('button.btn', { type: 'button', onClick: () => onMove(x, k), 'aria-label': `Count ${x.title} for ${ONE_OF[k]}` }, x.on ? `Count for ${ONE_OF[k]}` : 'Count it here')));
  const part = (title, list) => list.length > 0 && (list.length > 6 ? h('details', h('summary', title), h('ul.plan-pick.reqs-list', list.map(line))) : h('div', h('h3', title), h('ul.plan-pick.reqs-list', list.map(line))));
  return [part(i.word === 'Possible' ? 'May count' : ['crim', 'torts', 'pr', 'ccc'].includes(i.id) ? 'Counted' : `Counted: ${rangeText(units)}`, on), part('Not counted', off)];
}
export function reqsPanel({ D, store, onOpen, all: whole = false, reader }) { // reader: someone else's plan, so nothing asks to be filled in
  // all: no fold on a phone
  const el = h('section.reqs', { 'aria-label': 'Degree requirements' }); let last = null, fold = false, shown = whole, met = whole, span = ''; const stay = new Set(), was = new Map(); // was: what each line said, so that a new choice can be shown
  // stay: what was open when the page came up keeps its place once it is planned // shown: the whole list on a phone, where at first only what is urgent shows
  const says = (i) => i.note || missing(i) || ((i.check || i.word || i.ask) && progress(i));
  const row = (i) => { const up = MAIN.includes(i.id) && linedText(i), odd = i.check || i.word, says_ = !up && says(i), now = up || i.status, fresh = was.has(i.id) && was.get(i.id) !== now && (up || i.status === 'ontrack'); was.set(i.id, now); return h('li', { 'data-left': !settledRow(i) }, h('button.reqs-row' + (fresh ? '.is-new' : ''), { type: 'button', 'data-s': odd ? 'check' : up && covered(i) ? 'lined' : i.status, 'data-urgent': i.urgent || i.status === 'over', 'data-f': 'req|' + i.id, 'aria-haspopup': 'dialog', onClick: () => onOpen(i.id) },
    h('span.reqs-dot', { 'aria-hidden': 'true' }, odd ? '?' : i.status === 'done' && icon('check')), h('span.reqs-name', i.label ?? nameOf(i), up ? [' ', h('span.reqs-up', up)] : says_ && [' ', h('span' + (i.id === 'writingdeadline' ? '.is-late' : ''), says_)]), !up && !says_ && h('span.reqs-note', progress(i)), (odd || i.status === 'short') && icon('right'))); };
  function refresh() {
    const s = store.get(), key = JSON.stringify([s.plan, s.profile, s.sched, s.interest, s.prefs?.room, isTransfer(s), shown, met]);
    if (key === last) return; last = key;
    const { units: u, totals, settled, rows, blank, headline, notes, papers, near, now: due } = reqsView(s, D), all = u.have + u.planned, open = shown;
    const now = [s.profile.start, s.profile.grad, isTransfer(s)].join(); if (now !== span) { span = now; stay.clear(); } for (const i of [...rows, ...(due?.rows ?? [])]) if (!settledRow(i)) stay.add(i.id);
    const dueRows = (due?.rows ?? []).filter((i) => stay.has(i.id)), apart = new Set(dueRows.map((i) => i.id)), rest = rows.filter((i) => !apart.has(i.id)), others = [...totals, ...settled].filter((i) => !MAIN.includes(i.id) && !apart.has(i.id));
    const list = rest.filter((i) => stay.has(i.id)).flatMap((i) => [row(i), i.id === 'sp' && papers && h('li.reqs-due', { 'data-urgent': !!i.urgent }, papers.text)]), folded = rest.filter((i) => !stay.has(i.id)), sums = tally(rest).replace(/still needed$/, (w) => (due && s.profile.start ? `${w} by ${termLabel(termsOf(s).at(-1))}` : w)), kinds = ['done', 'ontrack'].filter((k) => folded.some((i) => i.status === k)).join();
    el.toggleAttribute('data-open', open); el.toggleAttribute('data-near', near); // near the end a phone shows everything that is open without a press, and before that only the date of the paper
    mountIn(el,
      due && (dueRows.length > 0 || due.text) && h('div.reqs-now', h('h2', due.title), (!due.term || !dueRows.length) && due.text && h('p', due.text), h('ul', dueRows.map(row))),
      h('h2', 'Degree requirements'),
      h('p.reqs-units', h('strong', `${u.hi > all ? `${all}–${u.hi}` : all} of ${u.need} units`), u.planned > 0 && h('span', `${u.have} taken, ${u.planned} planned`)),
      h('span.reqs-bar', { 'aria-hidden': 'true' }, h('span.reqs-have', { style: { width: pct(u.have, u.need) } }), h('span.reqs-plan', { style: { width: pct(Math.min(u.planned, u.need - u.have), u.need) } })),
      isTransfer(s) && h('p.reqs-blank', s.profile.credit?.units ? `Includes ${Math.min(28, s.profile.credit.units)} units from the first law school.` : 'Does not include units from the first law school yet.'),
      blank.length > 0 && h('p.reqs-blank', reader ? `${andList(blank.map(termLabel))} ${blank.length > 1 ? 'are' : 'is'} not entered, so the units taken may be higher.` : headline.text),
      !whole && h('button.btn.link.reqs-peek.no-print', { type: 'button', 'data-f': 'req|peek', 'aria-expanded': String(open), onClick: () => { shown = !open; refresh(); el.querySelector('.reqs-peek').focus(); } }, sums, icon('down')), h('p.reqs-sum', { class: whole && 'is-shown' }, sums),
      h('div.reqs-body', h('ul', list),
        folded.length > 0 && list.length > 0 && h('button.btn.link.reqs-fold.no-print', { type: 'button', 'data-f': 'req|met', 'aria-expanded': String(met), onClick: () => { met = !met; refresh(); el.querySelector('.reqs-fold').focus(); } }, h('span', { done: 'Done', ontrack: 'Planned' }[kinds] ?? 'Done and planned', !met && h('span.reqs-names', `: ${folded.map(nameOf).join(', ')}`)), icon('down')),
        folded.length > 0 && h('ul', { class: met || !list.length ? null : 'reqs-shut' }, folded.map((i) => row(i))),
        h('details', { open: fold, onToggle: (e) => { fold = e.currentTarget.open; } }, h('summary', { 'data-f': 'req|more' }, h('span', 'Other rules'), icon('down')),
          h('ul.reqs-rules', others.map((i) => h('li', h('p', i.courses?.length ? h('button.btn.link', { type: 'button', 'data-f': 'req|' + i.id, 'aria-haspopup': 'dialog', onClick: () => onOpen(i.id) }, nameOf(i)) : h('strong', nameOf(i)), h('span.reqs-note', progress(i))), h('p', i.text))), notes.map((n) => h('li', h('p', h('strong', n.title)), h('p', n.text)))),
          h('p.small.muted', 'Rules: ', link(SOURCES.bulletin, 'YLS Bulletin'), ' and ', link(SOURCES.writing, 'writing requirements'), '.')),
        h('p.small.muted.reqs-final', 'A planning aid. The registrar and ', link(SOURCES.degreeAudit), ' have the final word.')));
  }
  refresh(); return { el, refresh };
}
