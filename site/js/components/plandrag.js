// Dragging on My plan, with a mouse, a pen or a finger. The page says what can be picked up and where it may go; this file only follows the pointer.
// Everything a drag can do is also in the course's own dialog, for keyboards and for phones where the terms are far apart.
// A mouse drags after a few pixels. A finger scrolls the page as usual, and picks a course up after a short press, or at once by its handle.
import { h } from '../lib/dom.js';

const PRESS = 320, SLOP = 6, EDGE = 84, RIM = 20, HAND = 180;
/** mark(item): words on the page that stay for the drag; returns what takes them off again. bar(item): an element at the top edge that is there only during the drag, or null. pick(el) -> item or null. aim(item, el under the pointer, y) -> { show(), drop(), el: the place on the page } or null. Returns stop(). */
export function dragOn(page, { pick, aim, clear, bar, mark }) {
  let d = null; // { el, item, id, touch, x, y, dx, dy, ghost, at, timer, frame }
  const reach = (e) => { if (!d || e.pointerId !== d.id) return; d.x = e.clientX; d.y = e.clientY;
    const far = Math.hypot(d.x - d.x0, d.y - d.y0) > SLOP;
    if (!d.ghost) { if (!far) return; if (d.touch) return end(); lift(); }
    e.preventDefault(); follow(); };
  function lift() {
    if (!d) return; clearTimeout(d.timer); if (!d.el.isConnected) return end(); const r = d.el.getBoundingClientRect(); d.dx = d.x0 - r.left; d.dy = d.y0 - r.top;
    d.ghost = h('div.plan.plan-ghost', { 'aria-hidden': 'true', style: { width: r.width + 'px' } }, d.el.cloneNode(true)); document.body.append(d.ghost);
    d.el.classList.add('dragging'); document.documentElement.classList.add('is-dragging'); getSelection()?.removeAllRanges(); d.bar = bar?.(d.item); d.unmark = mark?.(d.item); follow(); d.frame = requestAnimationFrame(glide);
  }
  function follow() {
    d.ghost.style.transform = `translate(${d.x - d.dx}px,${d.y - d.dy}px)`;
    clear(); const low = d.bar?.getBoundingClientRect().bottom ?? 0; d.out ||= d.y > low || Math.hypot(d.x - d.x0, d.y - d.y0) > 24; // picked up under the bar and let go again: no move
    d.at = d.y <= low && !d.out ? null : aim(d.item, document.elementFromPoint(d.x, d.y), d.y); d.at?.show();
    const now = performance.now(); if (d.at?.el !== d.over?.el) { d.was = { at: d.over, until: now }; d.since = now; } d.over = d.at;
  }
  function glide() { // near the top or the bottom of the screen the page moves along
    if (!d?.ghost) return; const css = getComputedStyle(document.documentElement), held = d.bar?.getBoundingClientRect().bottom, top = held ?? (parseFloat(css.getPropertyValue('--top-h')) || 0), edge = held ? 56 : EDGE, low = innerHeight - (document.querySelector('.tabs')?.getBoundingClientRect().top > innerHeight / 2 ? 58 : 0);
    // A place that is all in view holds still while the course is over it, so that letting go there is safe. Only the last few pixels of the screen move the page then.
    const at = !held && d.at?.el?.getBoundingClientRect(), calm = at && at.top >= top && at.bottom <= low, zone = calm ? RIM : edge;
    const by = held && d.y <= held ? 0 : d.y < top + zone ? d.y - top - zone : d.y > low - zone ? d.y - low + zone : 0;
    if (by) { const was = scrollY; scrollBy({ top: Math.max(-9, Math.min(9, calm ? by / 3 : by / 8)), behavior: 'instant' }); if (scrollY !== was) { d.moved = performance.now(); follow(); } }
    d.frame = requestAnimationFrame(glide);
  }
  function end(drop) {
    if (!d) return; const { ghost, el, timer, frame, bar: b, unmark, moved, since, was } = d, now = performance.now();
    const onBar = b && d.y <= b.getBoundingClientRect().bottom, at = !onBar && now - moved < HAND && now - since < HAND && was?.at ? was.at : d.at; d = null; // the bar never slides
    // the page was moving and another place has just slid under the hand: the one the student saw when they decided to let go
    b?.remove(); unmark?.(); clearTimeout(timer); cancelAnimationFrame(frame);
    for (const [k, f] of during) removeEventListener(k, f, true); if (!ghost) return;
    ghost.remove(); el.classList.remove('dragging'); document.documentElement.classList.remove('is-dragging'); clear();
    const eat = (e) => { if (e.detail) { e.stopPropagation(); e.preventDefault(); } }; addEventListener('click', eat, true); addEventListener('pointerdown', () => removeEventListener('click', eat, true), { once: true, capture: true }); // letting go is not a click
    if (drop) at?.drop();
  }
  const during = [['pointermove', reach], ['pointerup', (e) => { if (e.pointerId === d?.id) end(true); }], ['pointercancel', (e) => { if (e.pointerId === d?.id) end(); }], ['blur', (e) => { if (e.target === window) end(); }],
    ['keydown', (e) => { if (e.key === 'Escape' && d?.ghost) { e.preventDefault(); e.stopPropagation(); end(); } }]];
  const down = (e) => {
    if (d) return end(); if (e.button || !e.isPrimary) return; const el = e.target.closest?.('[data-drag]'), item = el && pick(el); if (!item) return;
    const grip = !!e.target.closest('.plan-grip'), touch = e.pointerType === 'touch' && !grip;
    d = { el, item, id: e.pointerId, touch, x: e.clientX, y: e.clientY, x0: e.clientX, y0: e.clientY };
    if (touch) d.timer = setTimeout(lift, PRESS);
    for (const [k, f] of during) addEventListener(k, f, true);
  };
  const hold = (e) => { if (d?.ghost && e.cancelable) e.preventDefault(); }, menu = (e) => { if (d && (d.touch || d.ghost)) e.preventDefault(); }; // while a course is held, the page does not scroll and no menu opens
  page.addEventListener('pointerdown', down); page.addEventListener('touchmove', hold, { passive: false }); page.addEventListener('contextmenu', menu);
  return () => { end(); page.removeEventListener('pointerdown', down); page.removeEventListener('touchmove', hold); page.removeEventListener('contextmenu', menu); };
}
