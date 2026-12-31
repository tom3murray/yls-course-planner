// The one dialog for "your time at YLS": class, graduation, joint degree, transfer and courses finished earlier.
import { h, toast, dialog, mountIn } from '../lib/dom.js';
import { termLabel } from '../lib/format.js';
import * as P from '../lib/planops.js';

export function classCards(D, transfer) { // [{key, label, text, start, grad}]
  const c = P.classChoices(D.next), soon = P.addTerms(c[0].start, 2), all = [...c, { label: 'Starting next fall', text: termLabel(soon), start: soon, grad: P.addTerms(soon, 5) }];
  if (!transfer) return all;
  return [...all.slice(1, 3).map((x) => { const start = P.addTerms(x.start, 2); return { ...x, start, text: `Joined in ${termLabel(start)}` }; }), { ...all[3], grad: P.addTerms(soon, 3) }];
}
const REQ_KEYS = [['crim', 'Criminal Law and Administration'], ['pr', 'Professional responsibility'], ['saw', 'Supervised Analytic Writing'], ['sp', 'Substantial Paper']];

// p: {start, grad, joint, transfer, away, credit}. Fills in the required first-term courses. Returns undo.
export function saveDates({ D, store }, p) {
  return store.update('dates', (s) => {
    const was = P.isTransfer(s), old = s.profile.start, had = s.plan[old];
    if (old && old !== p.start && had?.length === P.REQUIRED.length && had.every((e) => P.REQUIRED.includes(e.g) && !e.crn)) delete s.plan[old];
    s.profile = { ...s.profile, joint: false, transfer: false, away: [], ...p };
    // A transfer student took the first-term courses elsewhere: they count through the units YLS accepted, not twice.
    if (p.transfer && !was) for (const x of [s.plan, ...s.plans.list.map((l) => l.plan)]) for (const t of new Set([old, p.start])) if (x?.[t]) { x[t] = x[t].filter((e) => !P.REQUIRED.includes(e.g)); if (!x[t].length) delete x[t]; }
    if (!p.transfer && !s.plan[p.start]?.length) s.plan[p.start] = P.prefill(D);
  });
}

const lastTerm = (t) => (t.endsWith('03') ? t.slice(0, 4) + '01' : +t.slice(0, 4) - 1 + '03');
let uid = 0;
export function openDates({ D, store, onDone }) {
  const pr = store.get().profile, id = 'dates' + ++uid, before = lastTerm(D.next), first = !pr.start, c0 = pr.credit ?? {};
  let transfer = P.isTransfer(store.get()), joint = !!pr.joint, away = new Set(pr.away ?? []), start = pr.start, grad = pr.grad;
  if (start && !grad) grad = P.addTerms(start, transfer ? 3 : joint ? 7 : 5);
  const usual = () => P.addTerms(start, (transfer ? 3 : 5) + (joint ? 2 : 0));
  const cards = h('fieldset.dates-cards'), end = h('select.input', { onChange: () => { grad = end.value; drawAway(); } }), other = h('select.input', { onChange: () => { start = other.value; grad = usual(); draw(); } });
  const awayBox = h('fieldset.dates-away'), problem = h('p.dates-problem', { role: 'alert' }), rest = h('div.stack'), credit = h('details.dates-more', { open: transfer || Object.keys(c0).some((k) => k !== 'asOf') });
  const check = (text, on, fn, props) => h('label.dates-check', h('input', { type: 'checkbox', checked: on, onChange: (e) => fn?.(e.target.checked), ...props }), h('span', text));
  const num = (k, text, max) => h('label.dates-num', h('span', text), h('input.input', { name: k, type: 'number', inputmode: 'decimal', min: 0, max, step: 0.5, value: c0[k] ? String(c0[k]) : '' }));

  function draw() {
    jointBox.hidden = transfer && !joint; // transfer students cannot petition for a joint degree
    creditNote.textContent = transfer ? 'Enter what YLS accepted from your first law school. At most 28 units transfer.' : `Enter your totals through ${termLabel(before)}, including your first term. Courses listed in your plan are not counted twice.`;
    const list = classCards(D, transfer);
    mountIn(cards, h('legend', transfer ? 'Which class did you join?' : 'Which class are you in?'), h('div', list.map((x) => h('label.dates-card', h('input', { type: 'radio', name: id, checked: x.start === start, onChange: () => { start = x.start; grad = usual(); draw(); cards.querySelector(':checked')?.focus(); } }), h('strong', x.label), h('span.muted.small', x.text)))));
    rest.hidden = !start; if (!start) return;
    const base = +P.classChoices(D.next)[0].start.slice(0, 4), starts = new Set([start]); for (let y = base + 1; y > base - 6; y--) { starts.add(y + '03'); if (transfer) starts.add(y + '01'); }
    other.replaceChildren(...[...starts].sort().reverse().map((t) => h('option', { value: t, selected: t === start }, termLabel(t))));
    end.replaceChildren(...Array.from({ length: 11 }, (_, i) => P.addTerms(start, i + 1)).map((t) => h('option', { value: t, selected: t === grad }, termLabel(t))));
    if (!end.value) { grad = usual(); end.value = grad; }
    drawAway();
  }
  function drawAway() {
    awayBox.hidden = !joint; if (!joint) return;
    const ts = []; for (let t = P.addTerms(start, 1); t <= grad; t = P.addTerms(t, 1)) ts.push(t);
    mountIn(awayBox, h('legend', 'Which terms will you spend at your other school?'), h('div', ts.map((t) => check(termLabel(t), away.has(t), (on) => { on ? away.add(t) : away.delete(t); }))), h('p.muted.small', 'Your plan leaves these terms empty. A joint degree can supply one of the six terms you need, so plan at least five at the Law School.'));
  }
  const creditNote = h('p.muted.small'), jointBox = check('I am in a joint degree program', joint, (on) => { joint = on; grad = usual(); draw(); });
  mountIn(credit, h('summary', 'Count courses I already finished'), creditNote,
    h('div.dates-nums', num('units', 'Units finished', 83), num('graded', 'Of those, graded', 83), num('exp', 'Of those, experiential', 30)),
    h('fieldset', h('legend', 'Requirements you have already met'), REQ_KEYS.map(([k, t]) => check(t, !!c0[k], null, { name: k }))));
  mountIn(rest,
    h('label.dates-num', h('span', 'Last term before you graduate'), end),
    jointBox,
    awayBox, credit,
    h('details.dates-more', h('summary', 'I started in a different term'), h('label.dates-num', h('span', 'First term at YLS'), other)));

  const form = h('form.dates.stack', { onSubmit: (e) => {
    e.preventDefault(); if (!start) { problem.textContent = 'Choose your class first.'; cards.querySelector('input').focus(); return; }
    const c = {}; for (const i of credit.querySelectorAll('input')) if (i.type === 'checkbox') { if (i.checked) c[i.name] = true; } else if (+i.value > 0) c[i.name] = +i.value;
    if ((c.graded ?? 0) > (c.units ?? 0) || (c.exp ?? 0) > (c.units ?? 0)) { credit.open = true; problem.textContent = 'Graded and experiential units cannot be more than the units you finished.'; credit.querySelector('input').focus(); return; }
    if (Object.keys(c).length && !transfer) { const same = c0.asOf && ['units', 'graded', 'exp'].every((k) => (c[k] ?? 0) === (c0[k] ?? 0)); c.asOf = same ? c0.asOf : D.next; }
    close(); const undo = saveDates({ D, store }, { start, grad, joint, transfer, away: joint ? [...away].filter((t) => t > start && t <= grad).sort() : [], credit: c });
    toast(first ? `Your plan runs from ${termLabel(start)} to ${termLabel(grad)}.` : 'Your dates are saved.', { label: 'Undo', onClick: undo }); onDone?.();
  } }, cards, check('I transferred to YLS from another law school', transfer, (on) => {
    const i = classCards(D, !on).findIndex((x) => x.start === start); transfer = on; if (on) credit.open = true;
    if (start) { start = classCards(D, on)[on ? Math.max(0, i - 1) : i < 0 ? 1 : i + 1]?.start ?? start; grad = usual(); } draw();
  }), rest, problem, h('div.dates-foot', h('button.btn.primary', { type: 'submit' }, first ? 'Show my plan' : 'Save')));
  draw(); const close = dialog('Your time at YLS', form); return close;
}
