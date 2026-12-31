// Interest picker: must / want / maybe / not for me. Radio semantics; choosing the current choice again clears it.
// It is a custom element so that it listens to the store only while it is on screen. Recycled or removed rows cannot leak.
import { h } from '../lib/dom.js';
import { setInterest } from '../lib/store.js';
export const LEVELS = [['must', 'Must'], ['want', 'Want'], ['maybe', 'Maybe'], ['no', 'Not for me']];

if (typeof customElements !== 'undefined' && !customElements.get('interest-picker')) {
  customElements.define('interest-picker', class extends HTMLElement {
    connectedCallback() { this.off?.(); this.off = this.store.subscribe(() => this.sync()); this.sync(); }
    disconnectedCallback() { this.off?.(); this.off = null; }
    sync() {
      const v = this.store.get().interest[this.gid];
      [...this.children].forEach((b, i) => {
        const on = b.value === v;
        b.setAttribute('aria-checked', String(on));
        b.tabIndex = on || (!v && i === 0) ? 0 : -1;
      });
    }
  });
}

export function interestPicker(groupId, { store }) {
  const pick = (v) => setInterest(groupId, store.get().interest[groupId] === v ? null : v);
  const el = h('interest-picker.interest', {
    role: 'radiogroup', 'aria-label': 'Your interest', 'data-gid': groupId,
    onKeydown: (e) => {
      const i = LEVELS.findIndex(([v]) => v === e.target.value);
      const step = e.key === 'ArrowRight' ? 1 : e.key === 'ArrowLeft' ? -1 : 0;
      if (!step || i < 0) return;
      e.preventDefault(); e.stopPropagation();
      const n = (i + step + LEVELS.length) % LEVELS.length;
      setInterest(groupId, LEVELS[n][0]); el.children[n].focus();
    },
  });
  el.gid = groupId; el.store = store;
  for (const [v, label] of LEVELS) el.append(h('button', { type: 'button', role: 'radio', value: v, 'data-v': v, onClick: () => pick(v) }, label));
  el.sync?.();
  return el;
}
