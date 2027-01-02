// What one does with a whole schedule: start a second one, name it, delete or clear it. Loaded when asked for, because most visits need neither.
import { h, toast, dialog } from '../lib/dom.js';
import { cleared } from '../lib/results.js';
import { freeName } from '../lib/store.js';

/** edit: changes the term's schedules and returns Undo. label, shown: as on the Schedule page. */
export function versions({ store, term, edit, label, shown }) {
  function rename() {
    const x = store.schedOf(term), was = x.list[x.active].name;
    dialog('Rename this schedule', (close) => { const inp = h('input.input', { id: 'next-name', maxlength: 24, value: was });
      return h('form.stack', { onSubmit: (e) => { e.preventDefault(); const v = inp.value.trim(); if (v) edit('schedule', (y) => { const i = y.list[y.active].name === was ? y.active : y.list.findIndex((l) => l.name === was && (l.open || l.picks.length)); if (i >= 0) y.list[i].name = freeName(v, y.list.filter((l, k) => k !== i && l.open !== false && (l.open || l.picks.length))); }); close(); } }, h('label', { for: 'next-name' }, 'Name'), inp, h('div.row', h('button.btn.primary', { type: 'submit' }, 'Save name'))); });
    document.getElementById('next-name')?.select();
  }
  function another() {
    const spot = () => [0, 1, 2].find((k) => !shown().includes(k));
    const start = (close, copy) => { close(); const i = spot(), was = store.schedOf(term).active; if (i == null) return; /* another tab has used the last one */ const undo = edit('schedule', (y) => { const l = y.list[was], { name } = y.list[i]; l.open = true; y.list[i] = { ...(copy && l.picks.length ? structuredClone(l) : { picks: [] }), name, open: true }; y.active = i; });
      toast(`Now on ${label(i)}.`, { label: 'Undo', onClick: undo }); };
    dialog('Try another version', (close) => h('div.stack', h('p', 'Your current schedule stays as it is.'),
      h('div.row', h('button.btn.primary', { type: 'button', onClick: () => start(close, true) }, 'Start from a copy'), h('button.btn', { type: 'button', onClick: () => start(close, false) }, 'Start empty'))));
  }
  function remove() { // the last one left is "my schedule" again
    const i = store.schedOf(term).active, name = label(i), rest = shown().filter((k) => k !== i), undo = edit('schedule', (y, s) => { const out = [...y.list[i].picks, ...(y.list[i].out ?? [])]; cleared(s, term, i); // a class the student waits for stays with the schedule that is left
      if (out.length) { const l = y.list[rest[0]]; l.out = [...new Set([...(l.out ?? []), ...out.filter((c) => s.bids[term]?.status?.[c] === 'wait' && !l.picks.includes(c))])]; }
      y.list[i] = { name: 'ABC'[i], picks: [] }; y.active = rest[0];
      if (rest.length === 1) { const [l] = y.list.splice(rest[0], 1); if (l.name.length === 1) l.name = 'A'; y.list = [l, ...'BC'].map((l) => l.picks ? l : { name: l, picks: [] }); y.active = 0; }
    });
    toast(`${name} deleted`, { label: 'Undo', onClick: undo });
  }
  function clear() { const undo = edit('schedule', (y, s) => cleared(s, term, y.active)); toast('Schedule cleared', { label: 'Undo', onClick: undo }); }
  return { rename, another, remove, clear };
}
