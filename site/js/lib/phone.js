// What a phone app does and a web page does not. Loaded by app.js on phones only (see also css/phone.css and css/sheet.css).
const root = document.documentElement, small = matchMedia('(max-width:760px)'), css = (k, v) => (v === null ? root.style.removeProperty(k) : root.style.setProperty(k, v));
const sheets = document.createElement('link'); sheets.rel = 'stylesheet'; sheets.href = new URL('../../css/sheet.css', import.meta.url); document.head.append(sheets);

// The top row leaves while you scroll down and returns as soon as you scroll up.
let y = scrollY, up = 0;
const down = (on) => root.toggleAttribute('data-down', on);
addEventListener('scroll', () => {
  const now = Math.max(0, Math.min(scrollY, root.scrollHeight - innerHeight)), d = now - y; y = now; // the bounce at either end is not a scroll
  if (!small.matches || now < 80) return down(false);
  if (d > 0) { up = 0; if (d < innerHeight) down(true); } else if ((up -= d) > 24) down(false);
}, { passive: true });
addEventListener('hashchange', () => down(false));
document.querySelector('.top').addEventListener('focusin', () => down(false));

// Large text, set in the phone or the browser, grows the letters but not the lengths in the style sheets. html[data-big] tells those that need to know.
const probe = document.createElement('span'); probe.textContent = '0'; probe.ariaHidden = 'true'; probe.style.cssText = 'position:absolute;visibility:hidden;font-size:20px;line-height:1';
const big = () => { document.body.append(probe); root.toggleAttribute('data-big', probe.offsetHeight > 23); probe.remove(); };
big(); addEventListener('resize', big);

// A tap on the tab you are on goes back to the top.
document.querySelector('.top').addEventListener('click', (e) => {
  if (small.matches && e.target.closest('.tabs a')?.getAttribute('href') === (location.hash || '#/')) scrollTo({ top: 0, behavior: scrollY > 6000 || matchMedia('(prefers-reduced-motion:reduce)').matches ? 'instant' : 'smooth' });
});

// The keyboard covers the bottom of the screen without telling the page. Sheets sit on top of it.
const vv = window.visualViewport; let typing = false;
function fit() {
  const kb = innerHeight - vv.height - vv.offsetTop, on = small.matches && vv.scale < 1.05 && innerHeight - vv.height > 120;
  css('--kb', on ? Math.max(0, kb) + 'px' : null); css('--seen', on ? vv.height + 'px' : null);
  root.toggleAttribute('data-kb', on);
  if (typing && !on && vv.scale < 1.05) document.activeElement?.matches('input,textarea') && document.activeElement.blur(); // Android: Back hides the keyboard but leaves the focus, and with it the bars hidden
  if (on && !typing) requestAnimationFrame(() => document.querySelector('dialog :focus')?.scrollIntoView({ block: 'nearest' }));
  typing = on;
}
if (vv) for (const k of ['resize', 'scroll']) vv.addEventListener(k, fit);

// Pull a sheet down by its top to close it.
let drag = null;
addEventListener('touchstart', (e) => {
  const head = small.matches && e.touches.length === 1 && e.target.closest?.('.dialog-head'); drag = null;
  if (head) drag = { d: head.parentNode, head, y: e.touches[0].clientY, at: e.timeStamp, by: 0 };
}, { passive: true });
addEventListener('touchmove', (e) => {
  if (!drag) return; drag.by = Math.max(0, e.touches[0].clientY - drag.y);
  drag.d.style.cssText = `transition:none;translate:0 ${drag.by}px`;
}, { passive: true });
for (const k of ['touchend', 'touchcancel']) addEventListener(k, (e) => {
  if (!drag) return; const { d, head, by, at } = drag; drag = null; if (!by) return;
  const shut = k === 'touchend' && (by > Math.min(160, d.offsetHeight / 3) || (by > 40 && by / (e.timeStamp - at) > 0.5));
  if (!shut) { d.style.cssText = 'transition:translate .2s ease-out'; return; }
  d.style.cssText = 'transition:translate .16s ease-in;translate:0 100%'; setTimeout(() => head.querySelector('button').click(), 150);
});
