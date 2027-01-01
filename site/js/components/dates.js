// The one dialog for "your time at YLS": class, graduation, joint degree, transfer and courses finished earlier.
import { h, toast, dialog, mountIn } from '../lib/dom.js';
import { andList, termLabel } from '../lib/format.js';
import * as P from '../lib/planops.js';
import { edit } from '../lib/nextterm.js';
import { UNDECIDED } from '../lib/store.js';
import { RULES } from '../lib/requirements.js';

export function classCards(D, transfer) { // [{label, text, start, grad, off: not possible}]
  const c = P.classChoices(D.next), soon = P.addTerms(c[0].start, 2), all = [...c, { label: 'Starting next fall', start: soon, grad: P.addTerms(soon, 5) }];
  // The same four, in the same places, for everyone. A transfer student joins as a 2L, so graduates with the class but starts two terms later.
  return all.map((x, i) => { const start = transfer && i < 3 ? P.addTerms(x.start, 2) : x.start, grad = transfer && i === 3 ? P.addTerms(soon, 3) : x.grad; return { ...x, start, grad, text: `Graduating ${termLabel(grad)}`, off: !!transfer && i === 0 }; });
}
const REQ_KEYS = [['crim', 'Criminal Law and Administration'], ['pr', 'Professional responsibility'], ['saw', 'Supervised Analytic Writing'], ['sp', 'Substantial Paper'], ['ccc', 'Second cross-cultural experience']];

// p: {start, grad, joint, transfer, away, credit}. Fills in the required first-term courses. Returns undo.
export function saveDates({ D, store }, p) {
  const gone = (p.away ?? []).filter((t) => t > D.next && !store.isAway(store.get(), t)), change = (s) => {
    for (const t of gone) for (const e of [...(s.plan[t] ?? [])]) { edit(s, t, D, (l) => { l.splice(l.findIndex((x) => (e.g ? x.g === e.g : x.custom === e.custom)), 1); }); if (e.custom !== UNDECIDED) P.editRoom(s, D, (l) => { const { crn, live, from, start, ...x } = e; if (!x.g || !l.some((y) => y.g === x.g)) P.putIn(l, x, P.termSeason(t)); }); } // what stood in a term that is now away waits in "Want to take"
    const was = P.isTransfer(s), old = s.profile.start, had = s.plan[old];
    if (old && old !== p.start && (P.isPrefill(old, had) || (!was && had?.every((e) => !e.crn && !e.tag && [...P.requiredOf(old), ...P.EITHER].includes(e.g))))) delete s.plan[old]; // the assigned courses of a year that was chosen by mistake, with the answer to "Criminal Law or Torts"
    s.profile = { ...s.profile, joint: false, transfer: false, away: [], ...p };
    // A transfer student took the first-term courses elsewhere: they count through the units YLS accepted, not twice.
    if (p.transfer && !was) for (const x of [s.plan, ...s.plans.list.map((l) => l.plan)]) for (const t of new Set([old, p.start])) if (x?.[t]) { x[t] = x[t].filter((e) => !P.REQUIRED.includes(e.g) && !(t === old && !e.crn && P.requiredOf(old).includes(e.g))); if (!x[t].length) delete x[t]; }
    if (!p.transfer && !s.plan[p.start]?.length) s.plan[p.start] = P.prefill(D, p.start, s.plan);
  };
  return store.update('dates', gone.length ? P.together(D, change, edit) : change);
}

const lastTerm = (t) => (t.endsWith('03') ? t.slice(0, 4) + '01' : +t.slice(0, 4) - 1 + '03');
let uid = 0;
export function openDates({ D, store, onDone, preset }) { // preset: {transfer, joint, start, grad}, what the student said before opening it. leave: a term away is why it opens, with the term when one is known
  const pr = { ...store.get().profile, ...preset }, id = 'dates' + ++uid, before = lastTerm(D.next), first = !store.get().profile.start, c0 = pr.credit ?? {};
  let transfer = preset?.transfer ?? P.isTransfer(store.get()), joint = !!pr.joint, away = new Set([...(pr.away ?? []), ...(pr.leave > (pr.start ?? '') && /^\d/.test(pr.leave) ? [pr.leave] : [])]), start = pr.start, grad = pr.grad;
  const late = (n) => { if (joint || !start) return; for (let k = n; k > 0; k--) grad = P.addTerms(grad, 1); for (let k = n; k < 0; k++) grad = lastTerm(grad); };
  if (start && !grad) grad = P.addTerms(start, transfer ? 3 : joint ? 7 : 5); if (away.size > (pr.away ?? []).length) late(1);
  const usual = () => start && P.addTerms(start, (transfer ? 3 : 5) + (joint ? 2 : away.size)); // a leave puts the graduation off, and a joint degree takes a year more
  const cards = h('fieldset.dates-cards'), end = h('select.input', { onChange: () => { grad = end.value; drawAway(); } }), other = h('select.input', { onChange: () => { start = other.value; grad = usual(); draw(); } });
  const awayBox = h('fieldset.dates-away'), problem = h('p.dates-problem', { role: 'alert' }), rest = h('div.stack'), credit = h('details.dates-more', { open: transfer || Object.keys(c0).some((k) => k !== 'asOf') });
  const check = (text, on, fn, props) => h('label.dates-check', h('input', { type: 'checkbox', checked: on, onChange: (e) => fn?.(e.target.checked), ...props }), h('span', text));
  const num = (k, text, max, toward) => h('label.dates-num', h('span', text, ' ', h('span.muted.small', `toward ${toward}`)), h('input.input', { name: k, type: 'number', inputmode: 'decimal', min: 0, max, step: 0.5, value: c0[k] ? String(c0[k]) : '' }));

  function draw() {
    jointBox.querySelector('input').disabled = transfer && !joint; // transfer students cannot petition for a joint degree
    creditNote.textContent = transfer ? 'Enter what YLS accepted from your first law school, at most 28 units. Leave blank what you do not know.' : `Enter your totals through ${termLabel(before)}, including your first term. Courses in your plan are not counted twice.`;
    const list = classCards(D, transfer);
    mountIn(cards, h('legend', 'What year of law school are you in now?'), h('div', list.map((x) => h('label.dates-card', h('input', { type: 'radio', name: id, checked: !x.off && x.start === start, disabled: x.off, onChange: () => { start = x.start; grad = usual(); draw(); cards.querySelector(':checked')?.focus(); } }), h('strong', x.label), h('span.muted.small', x.off ? 'Transfers join as 2Ls' : `Graduating ${termLabel(P.addTerms(x.grad, joint ? 2 : x.start === start ? away.size : 0))}`)))));
    const base = +P.classChoices(D.next)[0].start.slice(0, 4), starts = new Set(start ? [start] : []); for (let y = base + 1; y > base - 6; y--) { starts.add(y + '03'); if (transfer) starts.add(y + '01'); }
    other.replaceChildren(...(start ? [] : [h('option', { value: '' }, 'Choose')]), ...[...starts].sort().reverse().map((t) => h('option', { value: t, selected: t === start }, termLabel(t))));
    if (!start) { end.replaceChildren(); return drawAway(); } // the rest stands there from the start, so that the button never moves
    end.replaceChildren(...Array.from({ length: 11 }, (_, i) => P.addTerms(start, i + 1)).map((t) => h('option', { value: t, selected: t === grad }, termLabel(t))));
    if (!end.value) { grad = usual(); end.value = grad; }
    drawAway();
  }
  function drawAway() {
    awayBox.hidden = !start; (joint ? rest : more)[joint ? 'prepend' : 'append'](awayBox); if (awayBox.hidden) return;
    const ts = []; for (let t = P.addTerms(start, 1); t <= grad; t = P.addTerms(t, 1)) ts.push(t);
    mountIn(awayBox, h('legend', joint ? 'Which terms will you spend at your other school?' : 'Will you be away for a term?'), h('div', ts.map((t) => check(termLabel(t), away.has(t), (on) => { if (on === away.has(t)) return; on ? away.add(t) : away.delete(t); if (joint) return; late(on ? 1 : -1); draw(); [...awayBox.querySelectorAll('input')].find((x) => x.value === t)?.focus(); }, { value: t }))), h('p.muted.small', !joint ? `A term away stays empty. You need six terms at the Law School, so ${away.size ? `you would graduate in ${termLabel(grad)}` : 'each one puts off graduation by a term'}. Hoping to earn units elsewhere, such as in an externship? Ask the registrar first. If it counts, add it to that term instead.` : 'Your plan leaves these terms empty. A joint degree can supply one of the six terms you need, so plan at least five at the Law School.'));
  }
  const creditNote = h('p.muted.small'), jointBox = check('I am in a joint degree program', joint, (on) => { joint = on; grad = usual(); draw(); });
  mountIn(credit, h('summary', 'Count courses I already finished'), creditNote,
    h('div.dates-nums', num('units', 'Total units', 83, RULES.units), num('graded', 'Graded', 83, RULES.graded), num('exp', 'Experiential', 30, RULES.exp)),
    h('fieldset', h('legend', 'Requirements you have already met'), REQ_KEYS.map(([k, t]) => check(t, !!c0[k], null, { name: k }))));
  const odd = !!start && !classCards(D, transfer).some((x) => !x.off && x.start === start && P.addTerms(x.grad, joint ? 2 : away.size) === grad) || (!joint && away.size > 0);
  const more = h('details.dates-more', { open: odd || pr.leave != null }, h('summary', 'I start or graduate in a different term, or will be away'), h('div.dates-nums', h('label.dates-num', h('span', 'First term at YLS'), other), h('label.dates-num', h('span', 'Last term'), end)));
  mountIn(rest, credit, more);

  const form = h('form.dates.stack', { onSubmit: (e) => {
    e.preventDefault(); if (!start) { problem.textContent = 'Say what year you are in first.'; cards.querySelector('input').focus(); return; }
    const c = {}; for (const i of credit.querySelectorAll('input')) if (i.type === 'checkbox') { if (i.checked) c[i.name] = true; } else if (+i.value > 0) c[i.name] = +i.value;
    if ((c.graded ?? 0) > (c.units ?? 0) || (c.exp ?? 0) > (c.units ?? 0)) { credit.open = true; problem.textContent = 'Graded and experiential units cannot be more than the units you finished.'; credit.querySelector('input').focus(); return; }
    if (Object.keys(c).length && !transfer) { const same = c0.asOf && ['units', 'graded', 'exp'].every((k) => (c[k] ?? 0) === (c0[k] ?? 0)); c.asOf = same ? c0.asOf : D.next; }
    const left = [...away].filter((t) => t > start && t <= grad).sort(), fresh = left.filter((t) => !store.isAway(store.get(), t)), held = () => P.roomOf(store.get(), D).length, before_ = held();
    close(); const undo = saveDates({ D, store }, { start, grad, joint, transfer, away: left, credit: c });
    toast(first ? `Your plan: ${termLabel(start)} to ${termLabel(grad)}.` : fresh.length && !joint ? `${andList(fresh.map(termLabel))} ${fresh.length > 1 ? 'are' : 'is'} left empty, and you graduate in ${termLabel(grad)}.${held() > before_ ? ` What you had there is in ${P.ROOM}.` : ''}` : 'Dates saved.', { label: 'Undo', onClick: undo }); onDone?.();
  } }, cards, h('div.dates-kind', check('I transferred to YLS from another law school', transfer, (on) => {
    const i = classCards(D, !on).findIndex((x) => x.start === start); transfer = on; if (on) credit.open = true;
    if (start) { const x = classCards(D, on)[i < 0 ? 1 : i]; start = x.off ? null : x.start; if (start) grad = usual(); } draw();
  }), jointBox), rest, problem, h('div.dates-foot', h('button.btn.primary', { type: 'submit' }, first && !onDone ? 'Show my plan' : 'Save')));
  draw(); const close = dialog('Your time at YLS', form); if (pr.leave != null && start) { more.scrollIntoView({ block: 'nearest' }); awayBox.querySelector(':checked, input')?.focus(); } return close;
}
