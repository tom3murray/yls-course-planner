// The one way to mark a course: a star that saves it, or not. Older ratings (must, want, maybe) read as saved; see isSaved in lib/planops.js.
import { h, icon } from '../lib/dom.js';
import { setInterest, subscribe, get } from '../lib/store.js';
import { isSaved } from '../lib/planops.js';

export function interestPicker(g, { title = '' } = {}) {
  const text = h('span'), el = h('button.btn.save-btn', { type: 'button', 'aria-label': `Save ${title || 'this course'}`, onClick: () => setInterest(g, isSaved(get(), g) ? null : 'want') }, icon('star'), text);
  el.sync = () => { const on = isSaved(get(), g); el.setAttribute('aria-pressed', String(on)); text.textContent = on ? 'Saved' : 'Save'; };
  el.sync(); return el;
}
subscribe(() => { for (const b of document.querySelectorAll('.save-btn')) b.sync?.(); });
