// For browsers of 2023 that have no popover yet (iOS 16, Firefox before 125): the menu and the sentences that explain a word open and close here.
// app.js loads it only there. css/base.css shows what has data-open. Everything else uses the real thing.
let open = null;
function turn(el, on) {
  if (!el || on === (open === el)) return; if (on && open) turn(open, false);
  el.dispatchEvent(Object.assign(new Event('beforetoggle'), { newState: on ? 'open' : 'closed' })); el.toggleAttribute('data-open', on); open = on ? el : null;
}
const buttonOf = (e) => e.composedPath().find((x) => x.matches?.('[popovertarget]'));
HTMLElement.prototype.hidePopover = function () { turn(this, false); };
addEventListener('pointerdown', (e) => { if (open && !e.composedPath().includes(open) && buttonOf(e)?.getAttribute('popovertarget') !== open.id) turn(open, false); }, true);
addEventListener('click', (e) => { const b = buttonOf(e), el = b && document.getElementById(b.getAttribute('popovertarget')); if (el) turn(el, el !== open); });
addEventListener('keydown', (e) => { if (e.key === 'Escape' && open) { e.preventDefault(); e.stopPropagation(); turn(open, false); } }, true);
