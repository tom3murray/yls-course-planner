// My plan shows next semester, but its classes are chosen on the pages of Next semester. Whoever goes there from My plan finds the way back at the top of those pages.
import { h, icon } from '../lib/dom.js';

let out = false, watch = null;
const PAGES = ['home', 'next']; // Schedule and Courses of next semester
function put() {
  const view = document.querySelector('main .view'), page = view?.querySelector('.page'); if (!view || view.dataset.view === 'plan') return;
  if (!PAGES.includes(view.dataset.view)) return stop(); // gone elsewhere: the trip is over
  if (page && !page.querySelector('.plan-back')) page.prepend(h('a.back.plan-back.no-print', { href: '#/plan' }, icon('left'), 'Back to My plan'));
}
const stop = () => { watch?.disconnect(); watch = null; out = false; };
/** Press on a link from My plan to next semester. */
export function takeAlong(e) { if (e?.metaKey || e?.ctrlKey || e?.shiftKey) return; stop(); out = true; watch = new MutationObserver(put); watch.observe(document.querySelector('main'), { childList: true, subtree: true }); }
/** Is this the return from such a trip? Asked once, when My plan opens. */
export const cameBack = () => { const was = out; stop(); return was; };
