// "More" beside a page title: a button with a short list of actions. Its looks are in css/views/next.css.
import { h, icon, mountIn } from '../lib/dom.js';
/** items() -> [[text, onClick, class]], read each time it opens. */
export function menu(label, items) {
  const box = h('div.next-menu', { hidden: true }), btn = h('button.btn', { type: 'button', 'aria-expanded': 'false', 'data-f': 'more', onClick: () => show(box.hidden) }, label, icon('down')), el = h('div.next-more', btn, box);
  const away = (e) => { if (!el.contains(e.target)) show(false); };
  function show(on) {
    if (on) mountIn(box, items().map(([text, fn, cls]) => h('button', { class: cls, type: 'button', disabled: !fn, onClick: () => { show(false); btn.focus({ preventScroll: true }); items().find((x) => x[0] === text)?.[1]?.(); /* what it says may be gone since, by another tab */ } }, text)));
    box.hidden = !on; btn.setAttribute('aria-expanded', String(on)); document[on ? 'addEventListener' : 'removeEventListener']('pointerdown', away);
    if (on) box.querySelector('button:enabled')?.focus({ preventScroll: true });
  }
  el.addEventListener('keydown', (e) => {
    if (box.hidden) return; const l = [...box.querySelectorAll('button:enabled')], i = l.indexOf(document.activeElement);
    if (e.key === 'Escape') { e.preventDefault(); show(false); btn.focus(); }
    else if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); l[(i + (e.key === 'ArrowDown' ? 1 : -1) + l.length) % l.length].focus(); }
  });
  el.addEventListener('focusout', (e) => { if (!box.hidden && e.relatedTarget && !el.contains(e.relatedTarget)) show(false); });
  return { el, off: () => show(false) };
}
