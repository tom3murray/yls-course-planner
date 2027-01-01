// "Days and times": the days without class, when the first class may start and when the last one has to end. One control for Courses, in both views, and for the builder.
import { h } from '../lib/dom.js';
import { DAYS, DAYS_LONG } from '../lib/format.js';
import { EARLIEST, LATEST } from '../lib/filters.js';

export const hourWords = (m) => (m === 720 ? 'noon' : `${m > 720 ? m / 60 - 12 : m / 60} ${m > 720 ? 'PM' : 'AM'}`);
/** The words of a choice, for a chip: "No class on Friday", "Starts at 10 AM or later", "Ends by 4 PM". */
export const timeWords = { off: (d) => `No class on ${DAYS_LONG[d]}`, from: (m) => `Starts at ${hourWords(m)} or later`, until: (m) => `Ends by ${hourWords(m)}` };
/** value() -> {off: [day], from: [minute] or [], until: [minute] or []}. onChange(patch). days: 1 to 5, or to 7 where a class meets on a weekend. note: a line under it. */
export function timesControl({ id, legend = 'Days and times', value, onChange, days = [1, 2, 3, 4, 5], note }) {
  const bs = days.map((d) => h('button', { type: 'button', 'aria-label': timeWords.off(d), onClick: () => { const l = value().off; onChange({ off: l.includes(d) ? l.filter((x) => x !== d) : [...l, d].sort((a, b) => a - b) }); } }, DAYS[d]));
  const hour = (key, label, l) => { const el = h('select.input', { id: `${id}-${key}`, 'data-filter': key, onChange: () => onChange({ [key]: el.value ? [+el.value] : [] }) }, h('option', { value: '' }, 'Any time'), l.map((m) => h('option', { value: m }, hourWords(m).replace('noon', 'Noon')))); return { key, el, row: h('label.times-hour', { for: el.id }, h('span', label), el) }; };
  const hours = [hour('from', 'Starts at or after', EARLIEST), hour('until', 'Ends by', LATEST)];
  const el = h('fieldset.times', h('legend', legend), h('div.times-row', h('div.times-days', { role: 'group', 'aria-label': 'No class on' }, h('span', { 'aria-hidden': 'true' }, 'No class on'), h('div.copts', bs)), hours.map((x) => x.row)), note && h('p.cabout.muted.small', note));
  return { el, sync() { const v = value(); bs.forEach((b, i) => b.setAttribute('aria-pressed', String(v.off.includes(days[i])))); for (const x of hours) { x.el.value = v[x.key][0] ?? ''; x.el.classList.toggle('is-on', v[x.key].length > 0); } } };
}
