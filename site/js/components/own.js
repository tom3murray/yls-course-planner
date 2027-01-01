// Adds work that is not a class in the catalog: supervised research, an externship, a journal, a course elsewhere (lib/own.js). What the rules allow stands there before it is added.
// Loaded when first opened from views/plan.js or the picker.
import { h, mountIn } from '../lib/dom.js';
import { termLabel } from '../lib/format.js';
import { KINDS, ROOM } from '../lib/planops.js';
import { OWN, runsInto, UNDECIDED } from '../lib/own.js';
import { ONE_OF, RULES } from '../lib/requirements.js';

const USES = { research: ['saw', 'sp'], field: ['exp'] }, SAYS = { saw: `Supervised Analytic Writing, at least ${RULES.saw} units`, sp: `Substantial Paper, at least ${RULES.sp} units`, exp: 'Experiential units' };
/** term: where it goes unless the student says otherwise ('room' is Want to take). preset: {kind, title} from a search. places: terms on offer. opens(id): is this requirement still open? add(entry, term). */
export function openOwn(term, preset, { D, store, open, places, opens, add }) {
  if (preset.title === UNDECIDED) { places = places.filter((t) => t > D.next); if (!places.includes(term)) term = places[0] ?? term; } // these units stand in for a later term
  const option = (v, t, on) => h('option', { value: v, selected: on }, t), kind = h('select.input', { onChange: () => fresh() }, Object.entries(KINDS).map(([k, t]) => option(k, t, k === preset.kind)));
  const title = h('input.input', { maxlength: 120, autocomplete: 'off' }), prof = h('input.input', { maxlength: 80, autocomplete: 'off' }), u = h('input.input', { type: 'number', min: 0.5, max: 16, step: 0.5, required: true, onInput: () => tell() }), use = h('select.input', { onChange: () => { if (RULES[use.value] > +u.value && use.value !== 'exp') u.value = RULES[use.value]; else if (use.value === 'sp' && +u.value === OWN.research.u) u.value = RULES.sp; tell(); } });
  const when = h('select.input', { onChange: () => tell() }, preset.title !== UNDECIDED && (term === 'room' || places.some((t) => t > D.next)) && option('room', `No term yet (${ROOM})`, term === 'room'), places.map((t) => option(t, termLabel(t), t === term)));
  const fields = h('div.stack'), rule = h('p.small'), catches = h('div', { role: 'status' });
  const supervised = () => ['research', 'reading'].includes(kind.value);
  const entry = () => ({ g: null, custom: title.value.trim(), u: +u.value || 0, kind: kind.value, ...(supervised() && prof.value.trim() && { prof: prof.value.trim() }), ...(use.value && { tag: use.value }) });
  function tell() {
    const l = runsInto({ ...entry(), custom: entry().custom || KINDS[kind.value] }, when.value, store.get(), D), low = RULES[use.value] > +u.value && use.value !== 'exp' ? `${use.value === 'sp' ? 'The Substantial Paper' : ONE_OF[use.value]} needs at least ${RULES[use.value]} units in all. You can spread them over two terms.` : '';
    mountIn(catches, [low, ...l].filter(Boolean).map((t) => h('p.plan-note', t)));
  }
  function fresh() { // the questions of this kind of work, and only those
    const k = kind.value, x = OWN[k], uses = (USES[k] ?? []).filter(opens); title.value = k === preset.kind && preset.title ? preset.title : x.title; title.required = true; u.value = String(x.u);
    mountIn(use, option('', 'Units only', k !== 'field'), uses.map((id) => option(id, SAYS[id], id === 'exp')));
    mountIn(fields, h('label', 'Title', title), supervised() && h('label', 'Supervising professor, if you know', prof), h('div.plan-pair', h('label', 'Units', u), h('label', 'Term', when)), uses.length > 0 && h('label', 'Counts for', use));
    rule.textContent = x.rule; rule.hidden = !x.rule; tell();
  }
  fresh();
  const close = open('Add research, a journal or other work', h('form.stack', { onSubmit: (e) => { e.preventDefault(); const x = entry(); if (!x.custom) return title.focus(); close(); add(x, when.value); } },
    h('label', 'What is it?', kind), fields, rule, catches, h('div', h('button.btn.primary', { type: 'submit' }, 'Add'))));
}
