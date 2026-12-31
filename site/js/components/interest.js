// interestPicker(gid, {store}) shows all four choices. With {compact: true} it is one "Rate" button that opens a menu.
// Interest picker: must / want / maybe / not for me. Radio semantics; choosing the current choice again clears it.
// It is a custom element so that it listens to the store only while it is on screen. Recycled or removed rows cannot leak.
import { h, icon, mountIn, announce } from '../lib/dom.js';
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
  customElements.define('interest-menu', class extends HTMLElement {
    connectedCallback() { this.off?.(); this.off = this.store.subscribe(() => this.sync()); this.sync(); }
    disconnectedCallback() { this.off?.(); this.off = null; }
    sync() { this.paint(); }
  });
}

function rateMenu(groupId, { store, title }) {
  const now = () => store.get().interest[groupId], label = (v) => LEVELS.find(([k]) => k === v)?.[1], of = title ? ' ' + title : '';
  const btn = h('button.btn.rate-btn', { type: 'button', 'aria-haspopup': 'menu', 'aria-expanded': 'false', onClick: () => (isOpen() ? shut() : show()) });
  const menu = h('div.rate-menu', { role: 'menu', popover: 'auto', 'aria-label': 'Rate' + of });
  const isOpen = () => menu.matches(':popover-open'), shut = () => { if (isOpen()) menu.hidePopover(); }, items = () => [...menu.children];
  const choose = (v) => { shut(); btn.focus({ preventScroll: true }); setInterest(groupId, v); announce(v ? `Rated ${label(v)}.` : 'Rating cleared.'); };
  const away = (e) => { if (!menu.contains(e.target)) shut(); };
  function show() {
    const v = now();
    mountIn(menu, LEVELS.map(([k, l]) => h('button', { type: 'button', role: 'menuitemradio', tabindex: -1, 'data-v': k, 'aria-checked': String(k === v), onClick: () => choose(k) }, h('span.rate-tick', k === v && icon('check')), l)),
      v && h('button.rate-clear', { type: 'button', role: 'menuitem', tabindex: -1, onClick: () => choose(null) }, h('span.rate-tick'), 'Clear rating'));
    menu.showPopover();
    const b = btn.getBoundingClientRect(), m = menu.getBoundingClientRect(), under = b.bottom + 4 + m.height <= innerHeight - 8;
    menu.style.left = Math.max(8, Math.min(b.right - m.width, innerWidth - m.width - 8)) + 'px';
    menu.style.top = Math.max(8, under ? b.bottom + 4 : b.top - 4 - m.height) + 'px';
    (items().find((x) => x.getAttribute('aria-checked') === 'true') ?? menu.firstChild).focus({ preventScroll: true });
  }
  menu.addEventListener('toggle', (e) => {
    const on = e.newState === 'open'; btn.setAttribute('aria-expanded', String(on));
    on ? addEventListener('scroll', away, true) : removeEventListener('scroll', away, true);
  });
  menu.addEventListener('keydown', (e) => {
    const l = items(), i = l.indexOf(document.activeElement), to = { ArrowDown: i + 1, ArrowUp: i - 1, Home: 0, End: l.length - 1 }[e.key];
    if (e.key === 'Tab') return shut();
    if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); shut(); btn.focus({ preventScroll: true }); return; }
    if (to === undefined) return;
    e.preventDefault(); e.stopPropagation(); l[(to + l.length) % l.length].focus();
  });
  const el = h('interest-menu.rate', { 'data-gid': groupId }, btn, menu);
  el.store = store;
  el.paint = () => { const v = now(); btn.classList.toggle('is-set', !!v); btn.dataset.v = v ?? ''; btn.setAttribute('aria-label', v ? `${label(v)}: change your rating${title ? ' of ' + title : ''}` : `Rate${of}`); mountIn(btn, v ? label(v) : 'Rate', icon('down')); };
  el.paint(); return el;
}

export function interestPicker(groupId, { store, compact = false, title }) {
  if (compact) return rateMenu(groupId, { store, title });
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
