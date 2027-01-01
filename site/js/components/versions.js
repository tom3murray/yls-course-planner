// What one does with a second schedule: start it, or give it a name. Loaded when asked for, because most visits need neither.
import { h, toast, dialog } from '../lib/dom.js';

/** edit: changes the term's schedules and returns Undo. label, shown: as on the Schedule page. */
export function versions({ store, term, edit, label, shown }) {
  function rename() {
    const x = store.schedOf(term), i = x.active;
    dialog('Rename this schedule', (close) => { const inp = h('input.input', { id: 'next-name', maxlength: 24, value: x.list[i].name });
      return h('form.stack', { onSubmit: (e) => { e.preventDefault(); const v = inp.value.trim(); if (v) edit('schedule', (y) => { y.list[i].name = v; }); close(); } }, h('label', { for: 'next-name' }, 'Name'), inp, h('div.row', h('button.btn.primary', { type: 'submit' }, 'Save name'))); });
    document.getElementById('next-name')?.select();
  }
  function another() {
    const x = store.schedOf(term), was = x.active, i = [0, 1, 2].find((k) => !shown().includes(k));
    const start = (close, picks) => { close(); const undo = edit('schedule', (y) => { const l = y.list[was], { name } = y.list[i]; l.open = true; y.list[i] = { ...(picks.length ? structuredClone(l) : { picks: [] }), name, open: true }; y.active = i; });
      toast(`Now on ${label(i)}.`, { label: 'Undo', onClick: undo }); };
    dialog('Try another version', (close) => h('div.stack', h('p', 'Your current schedule stays as it is. You can switch between the two and compare them.'),
      h('div.row', h('button.btn.primary', { type: 'button', onClick: () => start(close, x.list[was].picks) }, 'Start from a copy'), h('button.btn', { type: 'button', onClick: () => start(close, []) }, 'Start empty'))));
  }
  return { rename, another };
}
