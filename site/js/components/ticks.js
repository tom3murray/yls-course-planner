// A filter that takes several values: one button that says the choice in words, and a short list of checkboxes that stays open while ticking.
import { h, icon, mountIn } from '../lib/dom.js';

// On a computer a list lies over the page, one at a time, and a press elsewhere closes it. On a phone it pushes what is below it down,
// so there a press elsewhere closes nothing above the finger: the control one aimed at must still be there when the finger lifts.
const narrow = () => matchMedia('(max-width:760px)').matches, all = new Set();
let open = null;
const away = (e) => { if (open && !open.el.contains(e.target)) open.show(false); };
/** opts: [value, words]. value() -> the values that are on. counts() -> {value: number}, asked for only while the list is open. foot: one more control, under a line. also(): its words when it is on. */
export function ticks({ key, legend, opts, any, value, counts, onChange, foot, also }) {
  const id = 'f-' + key, words = h('span.tick-words'), name = h('span', { id: id + '-name' }, legend), sum = h('span.sr-only', { id: id + '-now' });
  const btn = h('button.input.tick-btn', { type: 'button', 'data-filter': key, 'aria-expanded': 'false', 'aria-controls': id, 'aria-labelledby': `${id}-name ${id}-now`, onClick: () => show(list.hidden) }, words, icon('down'), sum);
  const rows = opts.map(([v, text]) => {
    const box = h('input', { type: 'checkbox', value: v, onChange: () => { const on = opts.map(([x]) => x).filter((x) => (x === v ? box.checked : value().includes(x))); onChange(on); } }), num = h('span.tick-n');
    return { v, box, num, el: h('label', box, h('span', text), num) };
  });
  const list = h('div.tick-list', { id, role: 'group', 'aria-labelledby': id + '-name', hidden: true }, rows.map((r) => r.el), foot && h('div.tick-foot', foot));
  const el = h('div.cpick.ticks', name, btn, list), me = { el, show, isOpen: () => !list.hidden, top: () => btn.getBoundingClientRect().top };
  function show(on) {
    const y = btn.getBoundingClientRect(), phone = narrow(); for (const x of all) if (!x.el.isConnected) all.delete(x); all.add(me);
    if (phone) { if (on) { for (const x of all) if (x !== me && x.isOpen() && x.top() >= y.top - 1) x.show(false); list.classList.toggle('is-right', y.left > innerWidth / 2 - 20); } if (open === me) { open = null; removeEventListener('pointerdown', away, true); } }
    else if (on) { if (open && open !== me) open.show(false); open = me; addEventListener('pointerdown', away, true); } else if (open === me) { open = null; removeEventListener('pointerdown', away, true); }
    list.hidden = !on; btn.setAttribute('aria-expanded', String(on)); if (on) { sync(); list.scrollIntoView?.({ block: 'nearest' }); }
  }
  el.addEventListener('focusout', (e) => { const to = e.relatedTarget; if (to && !narrow() && !el.contains(to) && !to.contains(el)) show(false); }); // a tap on the words of a choice gives the focus to the sheet around it for a moment: the list must still be there for the tick
  el.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && !list.hidden) { e.preventDefault(); e.stopPropagation(); show(false); return btn.focus(); } // the list closes, and not the sheet it stands in
    const step = { ArrowDown: 1, ArrowUp: -1 }[e.key]; if (!step) return; e.preventDefault(); if (list.hidden) show(true);
    const at = rows.findIndex((r) => r.box === document.activeElement); rows[Math.min(rows.length - 1, Math.max(0, at + step))].box.focus();
  });
  function sync() {
    const on = value(), said = opts.filter(([v]) => on.includes(v)).map(([, t], i) => (i ? t.replace(/^(?!Fall|Spring)./, (x) => x.toLowerCase()) : t)).join(', '), more = also?.(), now = said && more ? `${said}, ${more}` : said || (more ? more[0].toUpperCase() + more.slice(1) : '');
    words.textContent = sum.textContent = now || any; btn.value = on.join('.'); btn.classList.toggle('is-on', !!now);
    const n = list.hidden ? null : counts();
    for (const r of rows) { r.box.checked = on.includes(r.v); if (n) { const k = n[r.v] ?? 0; mountIn(r.num, String(k)); r.el.classList.toggle('is-none', !k); } }
  }
  return { el, sync, close: () => show(false) };
}
