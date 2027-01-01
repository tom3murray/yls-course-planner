// "Interested in": a way into a long list for someone with no course or name in mind. Choosing a subject is the same as typing it in the search below. Used by Courses. Professors has the same subjects as a list.
import { h } from '../lib/dom.js';
import { SUBJECTS, subjectOf } from '../lib/search.js';

/** onPick(text): the subject, or '' for anything. show(q): what the search says now, so that the two never differ: another search takes this choice away. */
export function interestedIn(onPick) {
  const sel = h('select', { onChange: () => onPick(sel.value) }, h('option', { value: '' }, 'Any topic'), SUBJECTS.map((s) => h('option', { value: s }, s))), el = h('label.cinterest', h('span', 'Interested in'), sel);
  return { el, show: (q) => { const on = subjectOf(q); sel.value = on; el.classList.toggle('is-on', !!on); el.classList.toggle('is-off', !on && !!q.trim()); } };
}
