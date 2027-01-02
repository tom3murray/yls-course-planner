// Everything about one offering. On a computer a panel beside the page, on a phone a sheet. Opened through openOffering in offer.js.
import { h, dialog, mountIn, toast } from '../lib/dom.js';
import { inMap, meets, units, termLabel, catalogURL, REQ, surnames, workWords, andList } from '../lib/format.js';
import { loadDesc } from '../lib/data.js';
import { descNode } from '../lib/desc.js';
import { curve } from '../lib/honors.js';
import { sizeOf, lastSize, noSize, sizesLoaded, sizeWords } from '../lib/sizes.js';
import { ranWords, recordOf } from '../lib/record.js';
import { yearWords } from '../lib/regular.js';
import { yearUnits } from '../lib/planops.js';
import { lineOf, wholeOf } from '../lib/filters.js';
import { wayIn, bidsOf } from '../lib/bids.js';
import { clinicSays } from '../lib/clinics.js';
import { choosesDay, clashesWith, examIssues, isOral, isRemote } from '../lib/schedule.js';
import { SAYS, honorsTerm, term } from './term.js';
import { profLinks, picksIn, nameOf, wantSizes, toggle, paintAdd, unitPick, examLine, hasExam, swapFor } from './offer.js';
import { PLACES, placesIn, quoteOf, saysDue, SEND, SEATS_150, shortPapers, weeklyPapers } from '../lib/says.js';
import { catchesOf, entryKind, entryWord, notesOf, wayOf } from '../lib/catches.js';

// What else to know about an exam, in plain words. The catalog's own labels ("Scheduled EBB Blocked") explain nothing.
const examHow = (o) => [choosesDay(o) && !o.ex && 'you choose the day', isRemote(o) && 'taken remotely', isOral(o) && 'oral exam'].filter(Boolean).map((x) => ', ' + x).join('');
/** What we did not find is said of our search, and never of Yale: a description may say it in words that we do not know. */
const gap = (text) => (String(text ?? '').trim() ? 'Not found in the description' : 'Not posted');
/** What the catalog leaves open about an exam, said here once. text: the description, which now and then says it. */
const examRest = (o, text) => { const t = String(text ?? '').replace(/<[^>]+>/g, ' '), hours = o.ex?.h > 0 && o.ex.h <= 12 && String(o.ex.h).replace('.5', '½'); // some entries give the whole window as the length
  return /\b(hours?|take[- ]?home|open[- ]book|closed[- ]book|in-class)[^.]{0,60}\bexam|\bexam(ination)?\b[^.]{0,60}\b(hours?|take[- ]?home|open[- ]book|closed[- ]book|in class)\b/i.test(t) ? 'The description says more about it' : hours ? `${o.ex.also ? 'The last exam takes ' : ''}${hours} hours. ${gap(text)}: open book or not` : `${gap(text)}: its length, open book or not`; };
/** The same for a paper: its due date, which the catalog has no field for. */
const paperRest = (o, text) => { const many = /short|response/i.test(o.ev) && !/^exam/i.test(o.ev), all = many && /week$/.test(shortPapers(text)); return all ? '' : !many && weeklyPapers(text) ? 'The description asks for weekly response papers' : saysDue(text) ? `The description says more about when ${many ? 'they are' : 'it is'} due` : `${gap(text)}: ${many ? 'when they are' : 'when it is'} due`; };
/** Who can enroll, how many seats there are in all, and what one sends along. seats: a number, or nothing. html: the description, while one can still ask. text: the description, which now and then has another number. When and whom to ask stands above (wayIn in lib/bids.js). */
const enrollLine = (o, seats, next, html, text) => { const how = next && o.en === 'clinic' ? '' : o.en === 'permission' ? 'Needs the professor’s permission' : entryWord(o), asks = html && quoteOf(html, SEND), says = seats && placesIn(text);
  return [[how, seats && `${seats}${o.en === 'limited' ? '' : seats === 1 ? ' seat' : ' seats'} in all`].filter(Boolean).join(', '), says && says !== seats && `The description says ${quoteOf(text, PLACES)}`, asks && `To apply: ${asks}`].filter(Boolean).join('. '); };
const TASKS = { Exam: 'an exam', Paper: 'a paper', 'Exam and paper': 'an exam and a paper', 'Exam or paper': 'an exam or a paper', 'Exam and short papers': 'an exam and short papers', 'Short papers': 'short papers' };
/** The latest class of the same professor, when it asked for something else: exam or paper. null otherwise. */
const wasOther = (o, last, D) => (last && D.byTerm.get(last.term)?.find((x) => x.g === o.g && x.prof.some((n) => o.prof.includes(n)) && ![workWords(o), 'None'].includes(workWords(x)))) || null;
const PAPERS = /\b(?:write|submit|complete)\b[^.]{0,200}\bpapers?\b|\breflection papers?\b/i; // work that only the description names
/** Where the description says more than the catalog's own field for exam or paper, both. '' otherwise. */
export const bothSay = (o) => { const was = inMap(TASKS, workWords({ ev: o.evc })), now = inMap(TASKS, workWords(o)) ?? workWords(o).toLowerCase(); return !('evc' in o) ? '' : was ? `The catalog lists ${was}, its description ${now}` : `Only its description names ${now}`; };
/** Exam or paper in one line, with what the catalog leaves open and what changed. due: say that of a paper too, in a class still ahead. */
export const workLine = (o, was, text, due) => { const few = /short|response/i.test(o.ev) && shortPapers(text), exam = hasExam(o) && text !== null && examRest(o, text), paper = due && /paper/i.test(o.ev) && text !== null && paperRest(o, text), same = exam && exam.includes(`${gap(text)}:`) && String(paper).includes(`${gap(text)}:`);
  return [`${examLine(o, { how: examHow })}${few && !hasExam(o) ? `: ${few}` : ''}${!hasExam(o) && workWords(o) === 'None' ? (o.wk ? ', but the description names other graded work' : PAPERS.test(String(text ?? '').replace(/<[^>]+>/g, ' ')) ? ', but the description mentions papers' : '') : ''}`, bothSay(o), was && `In ${termLabel(was.t)} it had ${inMap(TASKS, workWords(was)) ?? workWords(was).toLowerCase()}`, few && hasExam(o) && `Short papers: ${few}`, same ? `${exam}, and ${/short|response/i.test(o.ev) ? 'when the papers are due' : 'when the paper is due'}` : exam, !same && paper].filter(Boolean).join('. '); };
/** How often it runs: whether it can wait. */
const again = (g, o, D) => { const t = o.yl || !g ? '' : ranWords(g, D, true); return t && !g.since && new Set(recordOf(g, D).map((x) => x.t)).size < 2 ? `Not offered before in our records, which start in ${D.terms[0].label}` : t; };

const SHOWN = 6;
// The terms before this one: who taught it and how many came. Units and the like only where they were different. The course page has every fact.
function pastTerms(o, D, was) { // was: the class whose exam or paper is named above already
  const unitsOf = (x) => units(wholeOf(x, D)).replace('–', ' to '), g = D.group.get(o.g);
  const list = (g ? recordOf(g, D) : []).filter((x) => x.id !== o.id && x.t < D.next).sort((a, b) => b.t.localeCompare(a.t) || String(a.sec).localeCompare(String(b.sec))); if (!list.length) return null;
  return [h('ul.offer-past', { role: 'list' }, list.slice(0, SHOWN).map((x) => {
    const s = sizeOf(x, D), other = [unitsOf(x) !== unitsOf(o) && unitsOf(x), x !== was && workWords(x) !== workWords(o) && (workWords(x) === 'None' ? 'no exam or paper listed' : workWords(x).toLowerCase()), entryKind(x) !== entryKind(o) && entryWord(x).replace(/^./, (c) => c.toLowerCase())].filter(Boolean).join(', ');
    return h('li', h('span', termLabel(x.t)), h('span', surnames(x.prof) || 'Professor not posted'), h('span', s?.n != null ? `${s.n} enrolled${s.cap && s.n > s.cap ? `, ${s.cap} seats` : ''}` : s?.cap ? `${s.cap} seats` : ''), other && h('small', other[0].toUpperCase() + other.slice(1)));
  })), list.length > SHOWN && h('p.muted.small', `${list.length - SHOWN} earlier on the course page`)];
}

/** ctx.look: opened from a window to come back to, such as the schedule builder. It only informs: nothing is added here, and its links open in a new tab. */
export function openOffering(x, ctx) { // a clinic is one thing: its seminar and the fieldwork taken with it
  const { D, store, look } = ctx, o = lineOf(x, D), whole = wholeOf(o, D), f = whole.half, name = f ? whole.title : nameOf(o, D), has = (x) => store.picksOf(o.t).includes(x.crn), target = () => (f && has(o) && !has(f) ? f : o), g = D.group.get(o.g), next = o.t === D.next; let unsub = () => {}, timer, evals = null, posted, ready = false, choice = '', who_ = ''; wantSizes();
  return dialog(whole.title, (close, side) => {
    const desc = h('div.offer-desc', h('p.muted', 'Loading the description…'));
    const load = () => loadDesc(o.t).then((m) => {
      posted = m[o.crn] ?? m[f?.crn]; ready = true; // the catalog's own field says graded or credit/fail. Whether a graded class also offers credit/fail is only in some descriptions
      if (next) who_ = clinicSays(o, `${posted ?? ''} ${(f && m[f.crn]) ?? ''}`, store.get());
      if (o.gm !== 3 && /credit\s?\/\s?fail/i.test(posted ?? '')) choice = /not available on a credit\s?\/\s?fail/i.test(posted) ? 'You cannot take it credit/fail' : 'The description says more about taking it credit/fail'; else if (o.gm === 1 && next) choice = 'Credit/fail only on request'; paint();
      if (!posted) return mountIn(desc, h('p.muted', 'No description is posted.'));
      const text = h('div.offer-clip', descNode(posted)), all = h('button.btn.link', { type: 'button', onClick: () => { text.classList.remove('offer-clip'); if (all === document.activeElement) { text.tabIndex = -1; text.focus({ preventScroll: true }); } all.remove(); } }, 'Read the full description');
      mountIn(desc, text, all); requestAnimationFrame(() => { if (text.scrollHeight < text.clientHeight + 40) all.click(); }); // a long one must not push the past terms out of reach
    })
      .catch(() => { ready = true; paint(); mountIn(desc, h('p', 'The description did not load. ', h('button.btn.link', { type: 'button', onClick: () => { desc.tabIndex = -1; desc.focus({ preventScroll: true }); load(); } }, 'Try again'))); });
    const add = next && !look && h('button.btn.offer-main', { type: 'button', onClick: () => { if (side && !ctx.swap) return toggle(target(), ctx); save(); close(); toggle(target(), { ...ctx, said: true }); } }); // the panel stays, and its button says what happened
    const notes = h('ul.offer-notes'), who = h('p.offer-who', profLinks(o, D)), when = h('div.offer-when'), stage = h('p.offer-stage', { hidden: !next }), facts = h('ul.offer-facts', { role: 'list' }), past = h('section');
    const others = next && !look ? D.byTerm.get(o.t).filter((y) => y.g === o.g && y !== o && !y.hid && lineOf(y, D) === y) : []; // the other sections
    const paint = () => {
      if (add) paintAdd(add, target(), store, name, true, swapFor(target(), ctx));
      const said = (whole.req ?? []).flatMap((r) => D.labels?.[r] ?? []), half = f && has(o) !== has(f), mine = next && !look && (has(o) || !!f && has(f)), size = sizeOf(o, D), last = next && lastSize(o, D), was = next && wasOther(o, last, D), way = next && wayOf(o, { D, state: store.get(), html: posted })?.k, badge = evals?.evalBadge(o), one = ['pr', 'exp'].filter((r) => whole.req?.includes(r)), two = one.length > 1, counts = [...one, ...(whole.req ?? []).filter((r) => REQ[r] && !one.includes(r) && !['nodrop', 'first', 'rg', 'remote'].includes(r))].map((r, i) => [i > 0 && (two && i === 1 ? ' or ' : ', '), SAYS[r] && !['crim', 'torts'].includes(r) ? term(r, two && i === 1 ? REQ[r].toLowerCase() : REQ[r]) : REQ[r], two && i === 1 && ', not both']);
      const clash = mine ? picksIn(o, D, store).find((x) => x !== o && (x.g === o.g || clashesWith(o, [x]).length)) : null, list = [...(o.yl && g?.yl ? [{ soft: true, text: `${yearWords(g)}. ${yearUnits(g, D)}` }] : []), ...[...(half && next && !look ? [{ k: 'half', text: `Only its ${has(o) ? 'seminar' : 'fieldwork'} is on your schedule` }] : []), ...notesOf(o, ctx, true)].filter((n) => !look || !['clash', 'twin', 'units'].includes(n.k))], many = units(o).replace('–', ' to '), timeOf = (x) => (x.m.length ? meets(x.m) : 'No set time'), at = timeOf(o);
      const used = facts.contains(document.activeElement) ? document.activeElement : null; // drawn again below, it keeps the focus
      notes.hidden = !list.length; mountIn(notes, list.map((n) => h('li' + (n.soft || n.k !== 'clash' ? '' : '.is-warn'), n.text + '.', clash && ['clash', 'twin'].includes(n.k) && [' ', h('button.btn.link', { type: 'button', onClick: () => openClash(o, clash, ctx) }, 'Choose one')])));
      const typing = when.contains(document.activeElement); mountIn(when, f ? [h('span', `${units(whole).replace('–', ' to ')}, seminar and fieldwork`), [['Seminar', o], ['Fieldwork', f]].map(([k, x]) => h('span.offer-half', `${k}: ${timeOf(x).replace(/^No/, 'no')}, ${units(x).replace('–', ' to ')}`, x.u2 && mine && [' ', unitPick(x, ctx)]))] : [h('span', o.u2 && mine ? at : `${at}, ${many}`), o.u2 && mine && unitPick(o, ctx)], o.own && h('span.offer-half', o.own), mine && !clash && o.m.length > 0 && h('a.offer-why', { href: `#/next/at-${o.crn}` }, 'Find another class at this time'), others.map((x) => h('button.btn.link.offer-other', { type: 'button', onClick: () => { save(); close(); openOffering(x, ctx); } }, `Also with ${surnames(x.prof) || `section ${x.sec}`}, ${x.m.length ? meets(x.m) : 'no set time'}`))); if (typing) when.querySelector('select,a')?.focus();
      mountIn(facts, [next && !sizesLoaded() ? '' : honorsTerm(`${curve(o, { size, last, none: noSize(o, D) }).text}${choice && ` ${choice}.`}`), workLine(o, was, ready ? posted : null, next), enrollLine(o, size?.cap, next, ['closed', 'permission'].includes(way) && posted, posted), who_, counts.length > 0 && ['Counts toward ', counts], ...said, next && again(g, o, D), badge, evals?.classEvals(o, D)].filter(Boolean).map((x) => h('li', x)));
      if (next && ready) { const text = wayIn(o, { D, html: posted, status: bidsOf(store.get(), o.t).status[o.crn] }); const [first, ...more] = text.split(/(?<=\.) /); if (stage.textContent !== text) mountIn(stage, h('strong', first), more.length > 0 && ` ${more.join(' ')}`); stage.hidden = !text; }
      const l = pastTerms(o, D, was); past.hidden = !l; if (l) mountIn(past, h('h3', 'Past terms'), l);
      if (used) (used.isConnected ? used : [...facts.querySelectorAll(used.localName)].find((e) => e.textContent === used.textContent))?.focus({ preventScroll: true });
      if (next && o.en === 'open' && size?.cap === 150) [...facts.children].find((e) => /150 seats in all$/.test(e.textContent))?.append(`. ${SEATS_150}.`); // the one place that explains the number
    };
    import('./evals.js').then((m) => { evals = m; paint(); }).catch(() => {});
    paint(); load(); unsub = store.subscribe((_, w) => { if (!typed) note.value = inMap(store.get().notes, o.g) ?? ''; if (w !== 'note') paint(); }); addEventListener('sizes-changed', paint);
    let typed = false; const save = () => { clearTimeout(timer); if (typed) { typed = false; store.setNote(o.g, note.value); } }; // only what was typed here, as in views/course.js
    const note = h('textarea.input', { id: 'offer-note', rows: 2, placeholder: 'Only you can see this. It stays in this browser.', value: inMap(store.get().notes, o.g) ?? '', onInput: () => { typed = true; clearTimeout(timer); timer = setTimeout(save, 500); }, onBlur: save });
    const body = h('div.offer-full', h('div.offer-lead', who, when, stage, facts), notes, h('section', h('h3', 'Description'), desc), past,
      h('section', h('h3', h('label', { for: 'offer-note' }, 'My note')), note),
      h('div.offer-foot', add, h('a.btn.link', { href: catalogURL(o, D), target: '_blank', rel: 'noopener' }, 'Open in YLS:Courses'), g && h('a.btn.link', { href: '#/course/' + encodeURIComponent(o.g) }, 'Course page')));
    body.addEventListener('click', (e) => { const a = e.target.closest('a[href^="#"]'); if (a && look) a.target = '_blank'; else if (a) { save(); close(); } });
    queueMicrotask(() => body.closest('dialog')?.addEventListener('close', () => { save(); unsub(); removeEventListener('sizes-changed', paint); }));
    return body;
  }, { side: true, key: o.id });
}

/** What else changes with another section of a course, before one takes it: ["3 units instead of 4", "Exam and paper instead of exam"]. */
export const sectionDiffers = (o, x) => [[units(o), units(x)], [workWords(o), workWords(x)].map((w) => (w === 'None' ? 'No exam or paper listed' : w))].filter(([a, b]) => a !== b).map(([a, b], i) => `${b.replace('–', ' to ')} instead of ${i ? a[0].toLowerCase() + a.slice(1) : a.replace('–', ' to ').replace(/ units?$/, '')}`);
// Two classes that clash, side by side with what decides between them. A press keeps one and takes the other off. Another section of either that fits is offered too.
export function openClash(a, b, ctx) {
  const { D, store } = ctx, rest = picksIn(a, D, store).filter((x) => x !== a && x !== b), twins = a.g === b.g;
  const swap = (o, x) => { const undo = store.update('schedule', (s) => { const l = s.sched[o.t].list[s.sched[o.t].active].picks, i = l.indexOf(o.crn); if (i >= 0) l[i] = x.crn; }); toast(`${o.title} is now with ${surnames(x.prof) || 'another professor'}`, { label: 'Undo', onClick: undo }); };
  return dialog(twins ? 'Which section do you keep?' : 'Which one do you keep?', (close) => h('div.offer-clash', h('ul', { role: 'list' }, [[a, b], [b, a]].map(([o, other]) => {
    const s = lastSize(o, D), now = [...rest, other], free = twins ? [] : D.byTerm.get(o.t).filter((x) => x.g === o.g && x !== o && !x.hid && !clashesWith(x, now).length && !examIssues([x, other]).some((e) => e.k === 'overlap'));
    return h('li', h('div', h('strong', o.title), [andList(o.prof) || 'Professor not posted', o.m.length ? meets(o.m).replace(/ (?=[AP]M)/g, '\u00a0').replace(/–/g, '–\u2060') : 'No set time', units(o).replace('–', ' to '), examLine(o), s && sizeWords({ ...s, was: '', newer: null })].map((x) => x && h('p', x))),
      h('button.btn', { type: 'button', 'aria-label': `Keep this one: ${nameOf(o, D)}`, onClick: () => { close(); if (picksIn(o, D, store).includes(other)) toggle(other, ctx); } }, 'Keep this one'),
      free.map((x) => [x, catchesOf(x, { D, state: store.get(), swap: o }).filter((c) => !['yl', 'limited'].includes(c.k))]).sort((a, b) => a[1].length - b[1].length).slice(0, 2).map(([x, no]) => h('div.offer-also', h('p', `Keep both: take ${o.title} with ${surnames(x.prof) || `section ${x.sec}`}, ${x.m.length ? meets(x.m) : 'no set time'}.`), ((l) => l.length > 0 && h('p', l.join('. ') + '.'))([...sectionDiffers(o, x), ...no.map((c) => c.text)]), h('button.btn', { type: 'button', 'aria-label': `Keep both: ${nameOf(x, D)}`, onClick: () => { close(); swap(o, x); } }, 'Keep both'))));
  })), h('a.btn.link', { href: '#/next/fit', onClick: () => close() }, 'See other classes that fit')));
}
