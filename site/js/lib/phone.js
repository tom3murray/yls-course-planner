// What a phone app does and a web page does not. Loaded by app.js on phones only (see also css/phone.css and css/sheet.css).
const root = document.documentElement, small = matchMedia('(max-width:760px)'), css = (k, v) => (v === null ? root.style.removeProperty(k) : root.style.setProperty(k, v));
const sheets = document.createElement('link'); sheets.rel = 'stylesheet'; sheets.href = new URL('../../css/sheet.css', import.meta.url); document.head.append(sheets);

import { clearToast, around } from './dom.js';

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
// A larger letter size set in the browser counts too, although the style sheets use fixed sizes.
const asked = parseFloat(getComputedStyle(root).fontSize) / 16; if (asked > 1.05) root.style.webkitTextSizeAdjust = Math.round(Math.min(asked, 2) * 100) + '%';
const big = () => { document.body.append(probe); const size = probe.offsetHeight; root.toggleAttribute('data-big', size > 23); css('--big', size > 23 ? size / 20 : null); probe.remove(); };
big(); addEventListener('resize', big);

// A tap on the tab you are on goes back to the top.
document.querySelector('.top').addEventListener('click', (e) => {
  if (small.matches && around(e, '.tabs a')?.getAttribute('href') === (location.hash || '#/')) scrollTo({ top: 0, behavior: scrollY > 6000 || matchMedia('(prefers-reduced-motion:reduce)').matches ? 'instant' : 'smooth' });
});

// The keyboard covers the bottom of the screen without telling the page. Sheets sit on top of it.
const vv = window.visualViewport; let typing = false;
function fit() {
  const kb = innerHeight - vv.height - vv.offsetTop, on = small.matches && vv.scale < 1.05 && innerHeight - vv.height > 120;
  css('--kb', on ? Math.max(0, kb) + 'px' : null); css('--seen', on ? vv.height + 'px' : null);
  root.toggleAttribute('data-kb', on);
  if (typing && !on && vv.scale < 1.05) document.activeElement?.matches('input,textarea') && document.activeElement.blur(); // Android: Back hides the keyboard but leaves the focus, and with it the bars hidden
  if (on && !typing) { clearToast(); requestAnimationFrame(() => document.querySelector('dialog :focus')?.scrollIntoView({ block: 'nearest' })); seek(); }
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

// A search on a page goes to the top of the screen, so that its results have the room above the keyboard.
function seek() {
  const e = document.activeElement, page = e?.matches('#main input[type=search]') && e.closest('.page'); if (!page) return;
  const by = e.getBoundingClientRect().top - 8; if (by < 8) return;
  page.style.minHeight = Math.ceil(by + innerHeight - page.getBoundingClientRect().top) + 'px'; scrollBy(0, by); // the height stays when a search leaves few results, so that nothing jumps
}
// In a window that adds one course after another, a tap on the last search selects it: the next word replaces it.
let came = 0; addEventListener('focusin', (e) => { if (e.target.matches?.('dialog input[type=search]') && e.target.value) came = e.timeStamp; });
addEventListener('click', (e) => { if (came && e.target.matches?.('dialog input[type=search]') && e.timeStamp - came < 700) e.target.select(); came = 0; });

// A message leaves when it is pushed down, or once the reader has scrolled on. One that asks something stays its time.
let msg = null, from = 0, push = null;
addEventListener('touchstart', (e) => { const t = e.target.closest?.('.toast'); push = t && { t, y: e.touches[0].clientY, by: 0 }; }, { passive: true });
addEventListener('touchmove', (e) => {
  if (push) { push.by = Math.max(0, e.touches[0].clientY - push.y); push.t.style.translate = `0 ${push.by}px`; return; }
  const t = document.querySelector('body>.toasts .toast'); if (!t || t !== msg) { msg = t; from = scrollY; return; }
  if (!t.querySelector('.cask') && Math.abs(scrollY - from) > innerHeight / 2) clearToast();
}, { passive: true });
for (const k of ['touchend', 'touchcancel']) addEventListener(k, () => { if (push?.by > 24) clearToast(); else if (push?.by) push.t.style.translate = ''; push = null; });
