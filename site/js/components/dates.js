// The one dialog for "your time at YLS": class, graduation, joint degree, transfer and courses finished earlier.
import { h, toast, dialog, mountIn } from '../lib/dom.js';
import { andList, termLabel } from '../lib/format.js';
import * as P from '../lib/planops.js';
import { edit } from '../lib/nextterm.js';
import { firstOf, stillListing, termOver, yearAsk } from '../lib/dates.js';
import { UNDECIDED } from '../lib/store.js';
import { keepDates, moveDates } from '../lib/plans.js';
import { audit, RULES, SOURCES, visitRule } from '../lib/requirements.js';

export function classCards(transfer) { // [{label, text, start, grad, off: not possible}], the answers to yearAsk()
  const c = P.classChoices(yearAsk().fall), soon = P.addTerms(c[0].start, 2), all = [...c, { label: `Starting in ${termLabel(soon)}`, start: soon, grad: P.addTerms(soon, 5) }];
  // The same four, in the same places, for everyone. A transfer student joins as a 2L, so graduates with the class but starts two terms later.
  return all.map((x, i) => { const start = transfer && i < 3 ? P.addTerms(x.start, 2) : x.start, grad = transfer && i === 3 ? P.addTerms(soon, 3) : x.grad; return { ...x, start, grad, text: `Graduating ${termLabel(grad)}`, off: !!transfer && i === 0 }; });
}
const REQ_KEYS = [['crim', 'Criminal Law and Administration'], ['pr', 'Professional responsibility'], ['saw', 'Supervised Analytic Writing'], ['sp', 'Substantial Paper'], ['ccc', 'Second cross-cultural experience']];

// p: {start, grad, joint, transfer, away, credit, visits}. visits: the terms at another law school, each with one entry for its units; without it they stay as they are. Fills in the required first-term courses. Returns undo.
export function saveDates({ D, store }, { visits, ...p }) {
  const new_ = (visits ?? []).filter((t) => !P.isVisit(store.get(), t)), over = visits ? Object.keys(store.get().plan).filter((t) => P.isVisit(store.get(), t) && !visits.includes(t)) : [];
  const gone = [...(p.away ?? []).filter((t) => !store.isAway(store.get(), t)), ...new_].filter((t) => t > D.next), leave = (s) => {
    for (const t of over) edit(s, t, D, (l) => { l.splice(0, l.length, ...l.filter((e) => e.kind !== 'visit')); });
    for (const t of over) if (t < D.next) for (const x of [s.plan, ...s.plans.list.map((l) => l.plan)]) if (x?.[t]) { x[t] = x[t].filter((e) => e.kind !== 'visit'); if (!x[t].length) delete x[t]; } // also where it is still a question
    for (const t of gone) for (const e of [...(s.plan[t] ?? [])].filter((x) => !x.g || P.startOf(s, x.g, t, D) !== D.next)) { /* the second term of a course that starts next semester stays, with the warning that one is away */ if (store.isAway(s, t)) s.plan[t] = s.plan[t].filter((x) => x !== e); else edit(s, t, D, (l) => { l.splice(l.findIndex((x) => (e.g ? x.g === e.g : x.custom === e.custom)), 1); }); if (e.custom !== UNDECIDED && e.custom !== P.JOINT) P.editRoom(s, D, (l) => { const { crn, live, from, start, ...x } = e; if (!x.g || !l.some((y) => y.g === x.g)) P.putIn(l, x, D.group.get(x.g)?.yl?.from ?? P.termSeason(t)); }); } // what stood in a term that is now away waits in "Want to take"
    for (const t of new_) edit(s, t, D, (l) => { l.push({ g: null, custom: P.KINDS.visit, u: RULES.min, kind: 'visit' }); });
  }, change = (s) => {
    keepDates(s); const first = s.profile.start; // the other versions of the plan keep their own
    (gone.length ? P.together(D, leave, edit) : leave)(s); // before the dates change: a term away shows nothing, and the other half of a yearlong course would go with it
    const was = P.isTransfer(s), old = s.profile.start, had = s.plan[old];
    if (old && old !== p.start && (P.isPrefill(old, had) || (!was && had?.every((e) => !e.crn && !e.tag && [...P.requiredOf(old), ...P.eitherOf(old)].includes(e.g))))) for (const x of [s.plan, ...s.plans.list.map((l) => l.plan)]) { const l = x?.[old]; if (l && (x === s.plan || P.isPrefill(old, l) || same(l, had))) delete x[old]; } // the assigned courses of a year that was chosen by mistake, with the answer to "Criminal Law or Torts"
    s.profile = { ...s.profile, joint: false, transfer: false, away: [], solo: undefined, ...p }; if (!s.profile.solo) delete s.profile.solo;
    for (const [t, x] of Object.entries(s.sched)) if (x.away && !store.isAway(s, t)) { delete x.done; delete x.none; delete x.away; } // it is settled anew, by the schedule and the answers on seats
    for (const t of Object.keys(s.sched)) if (t < D.next && !store.isAway(s, t)) for (const { plan: x } of s.plans.list) if (x?.[t]) { x[t] = x[t].filter((e) => e.custom !== P.JOINT); if (!x[t].length) delete x[t]; } // a term that is over was spent the same way in every version
    for (const t of Object.keys(s.plan)) if (!s.profile.joint || !s.profile.away.includes(t)) { s.plan[t] = s.plan[t].filter((e) => e.custom !== P.JOINT); if (!s.plan[t].length) delete s.plan[t]; } // credit from the other school goes with its term
    if (first && first !== p.start || was !== !!p.transfer) moveDates(s, was !== !!p.transfer ? null : (t) => { let n = at(p.start) - at(first); for (; n > 0; n--) t = P.addTerms(t, 1); for (; n < 0; n++) t = lastTerm(t); return t; });
    // A transfer student took the first-term courses elsewhere: they count through the units YLS accepted, not twice.
    if (p.transfer && !was) for (const x of [s.plan, ...s.plans.list.map((l) => l.plan)]) for (const t of new Set([old, p.start])) if (x?.[t]) { x[t] = x[t].filter((e) => (e.crn || e.ask) && !P.requiredOf(t === old ? old : p.start).includes(e.g) || !P.assignedEver().has(e.g) && !(t === old && !e.crn && P.requiredOf(old).includes(e.g))); if (!x[t].length) delete x[t]; }
    if (!p.transfer && firstOf(p.start) && !stillListing(p.start)) for (const x of new Set([s.plan, ...s.plans.list.map((l) => l.plan)])) if (x && !x[p.start]?.length) x[p.start] = P.prefill(D, p.start, x);
  };
  return store.update('dates', change);
}

/** " But you need 1 more term at the Law School to graduate.", when these dates hold too few of the six terms. */
export const tooFewTerms = (state, D) => { const i = audit(state, D).items.find((x) => x.id === 'terms'), n = i?.status === 'short' ? i.need - i.have - i.planned : 0; return n > 0 ? ` But you need ${n} more ${n === 1 ? 'term' : 'terms'} at the Law School to graduate.` : ''; };
/** What new dates do to the day the first paper is due. was, now: the item writingdeadline of audit(), or null. Nothing when that day has passed: My plan says so. */
export const paperMoved = (was, now, joint) => (was && now && !now.passed && was.due !== now.due ? ` Your first paper is now due by ${now.due}, before you register for ${termLabel(now.pen)}, your ${joint ? 'fourth term here' : 'next-to-last term'}.` : '');
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const FIVE = RULES.terms - 1; // at the Law School, for a joint degree
const at = (t) => +t.slice(0, 4) * 2 + t.endsWith('03');
const lastTerm = (t) => (t.endsWith('03') ? t.slice(0, 4) + '01' : +t.slice(0, 4) - 1 + '03');
let uid = 0;
export function openDates({ D, store, onDone, preset }) { // preset: {transfer, joint, start, grad}, what the student said before opening it. leave: a term away is why it opens, with the term when one is known
  const pr = { ...store.get().profile, ...preset }, id = 'dates' + ++uid, before = ((t) => { while (!termOver(t)) t = lastTerm(t); return t; })(D.next) /* the last term that is over: another one may still run while the next is planned */, first = !store.get().profile.start, c0 = pr.credit ?? {};
  const text = () => JSON.stringify(store.get().profile, (_, v) => (v && typeof v === 'object' && !Array.isArray(v) ? Object.fromEntries(Object.entries(v).sort()) : v)), seen = text();
  let transfer = preset?.transfer ?? P.isTransfer(store.get()), joint = !!pr.joint, there = new Set(Object.keys(store.get().plan).filter((t) => t > (pr.start ?? '') && P.isVisit(store.get(), t))), away = new Set([...(pr.away ?? []), ...(pr.leave > (pr.start ?? '') && /^\d/.test(pr.leave) ? [pr.leave] : [])]), start = pr.start, grad = pr.grad;
  let spare = pr.solo ?? null; // the dates without the joint degree, or with it, whichever is not on screen: unticking brings back what the tick changed
  const late = (n) => { if (joint || !start) return; for (let k = n; k > 0; k--) grad = P.addTerms(grad, 1); for (let k = n; k < 0; k++) grad = lastTerm(grad); };
  if (start && !grad) grad = P.addTerms(start, transfer ? 3 : joint ? 7 : 5); if (away.size > (pr.away ?? []).length) late(1);
  const usual = () => start && P.addTerms(start, (transfer ? 3 : 5) + (joint ? 2 : away.size)); // a leave puts the graduation off, and a joint degree takes a year more
  const cards = h('fieldset.dates-cards'), end = h('select.input', { onChange: () => { grad = end.value; drawAway(); } }), other = h('select.input', { onChange: () => { start = other.value; spare = null; grad = usual(); draw(); } });
  const awayBox = h('fieldset.dates-away'), problem = h('p.dates-problem', { role: 'alert' }), rest = h('div.stack'), credit = h('details.dates-more', { open: transfer || Object.keys(c0).some((k) => k !== 'asOf') });
  const check = (text, on, fn, props) => h('label.dates-check', h('input', { type: 'checkbox', checked: on, onChange: (e) => fn?.(e.target.checked), ...props }), h('span', text));
  const num = (k, text, max, toward) => h('label.dates-num', h('span', text, ' ', h('span.muted.small', `toward ${toward}`)), h('input.input', { name: k, type: 'number', inputmode: 'decimal', min: 0, max, step: 0.5, value: c0[k] ? String(c0[k]) : '' }));

  function draw() {
    jointBox.querySelector('input').disabled = transfer && !joint; // transfer students cannot petition for a joint degree
    creditNote.textContent = transfer ? `Enter what YLS accepted from your first law school, at most ${RULES.transfer} units. Leave blank what you do not know.` : c0.asOf && c0.asOf <= before && c0.units ? `Your total is through ${termLabel(lastTerm(c0.asOf))}, and courses since then count from your plan. If you change the total units, enter all three through ${termLabel(before)}.` : `Enter your totals through ${termLabel(before)}, including your first term. Courses in your plan are not counted twice.`;
    credit.hidden = !transfer && !!start && start > before; // nothing is finished yet
    const list = classCards(transfer);
    mountIn(cards, h('legend', yearAsk().text), h('div', list.map((x) => h('label.dates-card', h('input', { type: 'radio', name: id, checked: !x.off && x.start === start, disabled: x.off, onChange: () => { start = x.start; spare = null; grad = usual(); draw(); cards.querySelector(':checked')?.focus(); } }), h('strong', x.label), h('span.muted.small', x.off ? 'Transfers join as 2Ls' : `Graduating ${termLabel(P.addTerms(x.grad, joint ? 2 : x.start === start ? away.size : 0))}`)))));
    const base = +yearAsk().fall.slice(0, 4), starts = new Set(start ? [start] : []); for (let y = base + 1; y > base - 10; y--) { starts.add(y + '03'); if (transfer) starts.add(y + '01'); }
    other.replaceChildren(...(start ? [] : [h('option', { value: '' }, 'Choose')]), ...[...starts].sort().reverse().map((t) => h('option', { value: t, selected: t === start }, termLabel(t))));
    if (!start) { end.replaceChildren(); return drawAway(); } // the rest stands there from the start, so that the button never moves
    end.replaceChildren(...Array.from({ length: 19 }, (_, i) => P.addTerms(start, i + 1)).map((t) => h('option', { value: t, selected: t === grad }, termLabel(t))));
    if (!end.value) { grad = usual(); end.value = grad; }
    drawAway();
  }
  function drawAway() {
    awayBox.hidden = !start; (joint ? rest : more)[joint ? 'prepend' : 'append'](awayBox); if (awayBox.hidden) return;
    const ts = []; for (let t = P.addTerms(start, 1); t <= grad; t = P.addTerms(t, 1)) ts.push(t);
    const again = (t, sel) => { draw(); [...awayBox.querySelectorAll('input')].find((x) => x.value === t && (!sel || x.checked && x.type === 'radio'))?.focus({ preventScroll: true }); (awayBox.querySelector('.dates-which ~ p:last-child') ?? awayBox).scrollIntoView({ block: 'nearest' }); };
    const tick = (t, on) => { if (on === (away.has(t) || there.has(t))) return; if (!on && there.delete(t)) return again(t); on ? away.add(t) : away.delete(t); if (joint) return here(); late(on ? 1 : -1); again(t); };
    const units = (t, on) => { if (on) { away.delete(t); there.add(t); } else { there.delete(t); away.add(t); } late(on ? -1 : 1); again(t, true); };
    const gone = joint ? [] : ts.filter((t) => away.has(t) || there.has(t)), leaves = gone.some((t) => away.has(t)), which = (t, on, text) => h('label.dates-check', h('input', { type: 'radio', name: `${id}-${t}`, value: t, checked: there.has(t) === on, onChange: () => units(t, on) }), h('span', text)), note = (...x) => h('p.muted.small', x);
    const joint_ = h('p.muted.small', { 'aria-live': 'polite' }), here = () => { const n = 1 + ts.filter((t) => !away.has(t)).length; joint_.textContent = `Your plan leaves these terms empty. ${n < FIVE ? `${n} ${n === 1 ? 'is' : 'are'} left at the Law School, and you need at least five.` : 'A joint degree can supply one of the six terms you need, so plan at least five at the Law School.'}`; }; here();
    mountIn(awayBox, h('legend', joint ? 'Which terms will you spend at your other school?' : 'Will you be away for a term?'), h('div', ts.map((t) => check(termLabel(t), away.has(t) || there.has(t), (on) => tick(t, on), { value: t }))),
      gone.map((t) => h('fieldset.dates-which', h('legend', `${termLabel(t)}: with or without units?`), which(t, false, 'Without, on leave'), which(t, true, 'With, at another law school'))),
      joint ? joint_
        : !gone.length ? note('Without units, you graduate a term later. With units from another law school you do not, but the dean must agree.')
          : [leaves && note(`A leave needs the dean’s permission and earns nothing. You still need ${RULES.terms} terms, so you would graduate in ${termLabel(grad)}.`),
            gone.some((t) => there.has(t)) && note(`${leaves ? 'Units from another law school:' : `You would still graduate in ${termLabel(grad)}.`} ${visitRule()} The `, h('a', { href: SOURCES.bulletin.url, target: '_blank', rel: 'noopener' }, 'Bulletin'), ' does not say whether a law school abroad counts, so ask that too.')]);
  }
  const creditNote = h('p.muted.small'), jointBox = check('Plan for a joint degree', joint, (on) => {
    const visits = [...there].filter((t) => t >= D.next), was = { grad, away: [...away], ...(visits.length && { visits }) }; joint = on;
    if (spare) { grad = spare.grad; away = new Set(spare.away); } else { if (!on) away = new Set(); grad = usual(); }
    if (on) for (const t of visits) { there.delete(t); away.add(t); } else for (const t of spare?.visits ?? []) if (t >= D.next) { away.delete(t); there.add(t); } // in a joint degree, a term elsewhere is one at the other school
    spare = was; draw(); });
  mountIn(credit, h('summary', 'Count courses I already finished'), creditNote,
    h('div.dates-nums', num('units', 'Total units', RULES.units, RULES.units), num('graded', 'Graded', RULES.units, RULES.graded), num('exp', 'Experiential', 30, RULES.exp)),
    h('fieldset', h('legend', 'Requirements you have already met'), REQ_KEYS.map(([k, t]) => check(t, !!c0[k], null, { name: k }))));
  const odd = !!start && !classCards(transfer).some((x) => !x.off && x.start === start && P.addTerms(x.grad, joint ? 2 : away.size) === grad) || (!joint && away.size + there.size > 0);
  const more = h('details.dates-more', { open: odd || pr.leave != null }, h('summary', 'I start or graduate in a different term, or will be away'), h('div.dates-nums', h('label.dates-num', h('span', 'First term at YLS'), other), h('label.dates-num', h('span', 'Last term'), end)));
  mountIn(rest, credit, more);

  const form = h('form.dates.stack', { onSubmit: (e) => {
    e.preventDefault(); if (!start) { problem.textContent = 'Choose your year first.'; cards.querySelector('input').focus(); return; }
    if (text() !== seen) { close(); openDates({ D, store, onDone }); return toast('These dates were changed in another window. Here is what is saved now.'); }
    const c = {}; for (const i of credit.querySelectorAll('input')) if (i.type === 'checkbox') { if (i.checked) c[i.name] = true; } else if (+i.value > 0) c[i.name] = +i.value;
    if ((c.graded ?? 0) > (c.units ?? 0) || (c.exp ?? 0) > (c.units ?? 0)) { credit.open = true; problem.textContent = 'Graded and experiential units cannot be more than the units you finished.'; credit.querySelector('input').focus(); return; }
    if (Object.keys(c).length && !transfer) { const same = c0.asOf && (c.units ?? 0) === (c0.units ?? 0) && (c.units || ['graded', 'exp'].every((k) => (c[k] ?? 0) === (c0[k] ?? 0))); c.asOf = same ? c0.asOf : P.addTerms(before, 1); /* the same total is through the same term, and what was taken since still counts from the plan */ }
    const left = [...away].filter((t) => t > start && t <= grad).sort(), fresh = left.filter((t) => !store.isAway(store.get(), t));
    const visits = [...there].filter((t) => t > start && t <= grad).sort(), anew = visits.filter((t) => !P.isVisit(store.get(), t));
    const mine = () => P.roomOf(store.get(), D).filter((e, _, l) => !P.isTucked(e, l, D)).map((e) => P.clinicName(P.titleOf(e, D))), had = mine(), paper = () => { const i = !first && audit(store.get(), D).items.find((x) => x.id === 'writingdeadline'); return i && i.status !== 'done' ? i : null; }, due = paper();
    close(); const undo = saveDates({ D, store }, { start, grad, joint, transfer, away: left, credit: c, visits, ...(joint && spare && { solo: spare }) }), moved = mine().filter((x) => !had.includes(x)), now = paper();
    const few = tooFewTerms(store.get(), D), kept = `${moved.length ? ` ${andList(moved.length > 3 ? [...moved.slice(0, 2), `${moved.length - 2} more`] : moved)} ${moved.length > 1 ? 'are' : 'is'} now in ${P.ROOM}.` : ''}${few ? few : paperMoved(due, now, joint)}`;
    toast(first ? `Your plan: ${termLabel(start)} to ${termLabel(grad)}.${few}` : fresh.length && !joint && !fresh.some((t) => store.get().plan[t]?.length) ? `${andList(fresh.map(termLabel))} ${fresh.length > 1 ? 'are' : 'is'} left empty, and you graduate in ${termLabel(grad)}.${kept}` : anew.length ? `${andList(anew.map(termLabel))} ${anew.length > 1 ? 'are' : 'is'} at another law school, if the dean agrees.${kept}` : `Dates saved.${kept}`, { label: 'Undo', onClick: undo }); onDone?.();
  } }, cards, h('div.dates-kind', check('I transferred to YLS from another law school', transfer, (on) => {
    const i = classCards(!on).findIndex((x) => x.start === start); transfer = on; spare = null; if (on) credit.open = true;
    if (start) { const x = classCards(on)[i < 0 ? 1 : i]; start = x.off ? null : x.start; if (start) grad = usual(); } draw();
  }), jointBox), rest, problem, h('div.dates-foot', h('button.btn.primary', { type: 'submit' }, first && !onDone ? 'Show my plan' : 'Save')));
  draw(); const close = dialog('Your time at YLS', form); if (pr.leave != null && start) { more.scrollIntoView({ block: 'nearest' }); awayBox.querySelector(':checked, input')?.focus(); } return close;
}
