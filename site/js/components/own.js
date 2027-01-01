// Adds work that is not a class in the catalog: supervised research, an externship, a journal, a course elsewhere (lib/own.js). What the rules allow stands there before it is added.
// Loaded when first opened from views/plan.js or the picker.
import { h, mountIn } from '../lib/dom.js';
import { termLabel } from '../lib/format.js';
import { KINDS, ROOM } from '../lib/planops.js';
import { OWN, runsInto, UNDECIDED, withOwn } from '../lib/own.js';
import { asksGrade, ONE_OF, RULES } from '../lib/requirements.js';

const USES = { research: ['saw', 'sp'], field: ['exp'] }, SAYS = { get saw() { return `Supervised Analytic Writing, at least ${RULES.saw} units`; }, get sp() { return `Substantial Paper, at least ${RULES.sp} units`; }, exp: 'Experiential units' };
const GRADES = [['', 'Not decided yet'], ['g', 'Graded'], ['cf', 'Credit/fail']], UNMARKED = 'Until you decide, these units are not counted toward the 51 graded units you need.';
/** The question only the student can answer, here and in the window of a card. */
export const gradeField = (on, pick, props) => h('label', 'Graded or credit/fail?', h('select.input', { ...props, onChange: (e) => pick(e.target.value) }, GRADES.map(([v, t]) => h('option', { value: v, selected: v === (on ?? '') }, t))));
/** term: where it goes unless the student says otherwise ('room' is Want to take). preset: {kind, title} from a search. places: terms on offer. opens(id): is this requirement still open? add([[entry, term], ...]). */
export function openOwn(term, preset, { D, store, open, places, opens, add }) {
  if (preset.title === UNDECIDED) { places = places.filter((t) => t > D.next); if (!places.includes(term)) term = places[0] ?? term; } // these units stand in for a later term
  const option = (v, t, on) => h('option', { value: v, selected: on }, t), kind = h('select.input', { onChange: () => fresh() }, Object.entries(KINDS).map(([k, t]) => option(k, t, k === preset.kind)));
  let typed = false, gr = ''; const number = (onInput) => h('input.input', { type: 'number', min: 0.5, max: 16, step: 0.5, required: true, onInput });
  const title = h('input.input', { maxlength: 120, autocomplete: 'off' }), prof = h('input.input', { maxlength: 80, autocomplete: 'off' }), u = number(() => { typed = true; tell(); }), u2 = number(() => tell()), use = h('select.input', { onChange: () => { suggest(); tell(); } });
  const when = h('select.input', { onChange: () => tell() }, preset.title !== UNDECIDED && (term === 'room' || places.some((t) => t > D.next)) && option('room', `No term yet (${ROOM})`, term === 'room'), places.map((t) => option(t, termLabel(t), t === term)));
  const two = h('input', { type: 'checkbox', onChange: () => { if (two.checked && !u2.value) u2.value = '1'; suggest(); tell(); } }), twoText = h('span'), twoBox = h('label.own-two', two, twoText), u2Text = h('span'), second = h('label', u2Text, u2);
  const fields = h('div.stack'), rule = h('p.small'), catches = h('div.stack', { role: 'status' }), grade = h('div'), unmarked = h('p.small.muted', UNMARKED);
  const supervised = () => ['research', 'reading'].includes(kind.value), follows = () => (kind.value === 'research' && /^\d/.test(when.value) && places.find((t) => t > when.value)) || null;
  const suggest = () => { if (!typed) { const all = use.value && use.value !== 'exp' ? RULES[use.value] : OWN[kind.value].u; u.value = String(two.checked ? Math.max(1, all - 1) : all); } }; // a number the student typed stays
  const entry = (units = +u.value || 0) => ({ g: null, custom: title.value.trim(), u: units, kind: kind.value, ...(supervised() && prof.value.trim() && { prof: prof.value.trim() }), ...(use.value && { tag: use.value }), ...(gr && use.value !== 'saw' && asksGrade({ kind: kind.value }) && { gr }) });
  const entries = () => [[entry(), when.value], ...(two.checked && follows() ? [[entry(+u2.value || 0), follows()]] : [])];
  function tell() {
    const t2 = follows(); twoBox.hidden = !t2; if (!t2) two.checked = false; second.hidden = !two.checked; u2.disabled = !two.checked; if (t2) { twoText.textContent = `Continue it in ${termLabel(t2)}`; u2Text.textContent = `Units in ${termLabel(t2)}`; }
    const asks = asksGrade({ kind: kind.value }); grade.hidden = !asks || use.value === 'saw'; unmarked.hidden = grade.hidden || !!gr;
    let s = store.get(); const said = new Set(), l = entries(), units = l.reduce((n, [e]) => n + e.u, 0); for (const [e, t] of l) { const x = { ...e, custom: e.custom || KINDS[kind.value] }; for (const w of runsInto(x, t, s, D)) said.add(w); s = withOwn(x, t, s, D); }
    const low = RULES[use.value] > units && use.value !== 'exp' ? `${use.value === 'sp' ? 'The Substantial Paper' : ONE_OF[use.value]} needs at least ${RULES[use.value]} units in all${t2 && !two.checked ? `. You can continue it in ${termLabel(t2)}.` : '.'}` : '';
    mountIn(catches, [low, ...said].filter(Boolean).map((t) => h('p.plan-note', t)));
  }
  function fresh() { // the questions of this kind of work, and only those
    const k = kind.value, x = OWN[k], uses = (USES[k] ?? []).filter(opens); title.value = k === preset.kind && preset.title ? preset.title : x.title; title.required = true; typed = false; two.checked = false;
    mountIn(use, option('', 'Units only', k !== 'field'), uses.map((id) => option(id, SAYS[id], id === 'exp'))); suggest();
    mountIn(grade, gradeField(gr, (v) => { gr = v; tell(); }), unmarked);
    mountIn(fields, h('label', 'Title', title), supervised() && h('label', 'Supervising professor, if you know', prof), h('div.plan-pair', h('label', 'Units', u), h('label', 'Term', when)), twoBox, second, uses.length > 0 && h('label', 'Counts for', use), grade);
    rule.textContent = x.rule; rule.hidden = !x.rule; tell();
  }
  fresh();
  const close = open('Add research, a journal or other work', h('form.stack', { onSubmit: (e) => { e.preventDefault(); const l = entries(); if (!l[0][0].custom) return title.focus(); close(); add(l); } },
    h('label', 'What is it?', kind), fields, rule, catches, h('div', h('button.btn.primary', { type: 'submit' }, 'Add'))));
}
