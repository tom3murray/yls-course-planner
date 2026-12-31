// A long list that stays fast. Every row ends up in the page (so find-in-page, screen readers and scrolling work
// natively): the first screenful is built at once, the rest while the browser is idle, and CSS content-visibility
// skips layout and paint for rows out of view. Rows are reused by key until the student's saved data changes.
import { h } from '../lib/dom.js';
import * as store from '../lib/store.js';

let generation = 0;
export const invalidateRows = () => { generation++; };
store.subscribe?.(invalidateRows);

const FIRST = 30, CHUNK = 25, FOCUSABLE = 'a[href],button,input,select,textarea,summary,[tabindex]';
const idle = (fn) => (window.requestIdleCallback ? requestIdleCallback(fn, { timeout: 200 }) : setTimeout(() => fn({ timeRemaining: () => 8 }), 16));
const cancel = (id) => (window.cancelIdleCallback ?? clearTimeout)(id);

export function vlist({ items = [], render, key, estimate = 88, empty = 'Nothing matches.' }) {
  const el = h('div.vlist', { role: 'list' }), cache = new Map();
  el.style.setProperty('--vlist-est', estimate + 'px');
  let list = [], keys = [], built = 0, job = 0;

  function row(i) {
    const k = keys[i], item = list[i];
    let c = cache.get(k);
    if (!c) { c = { node: h('div.vlist-row', { role: 'listitem' }) }; c.node.vkey = k; cache.set(k, c); }
    if (c.item !== item || c.gen !== generation) {
      const at = c.node.contains(document.activeElement) ? [...c.node.querySelectorAll(FOCUSABLE)].indexOf(document.activeElement) : -1;
      c.node.replaceChildren(render(item, i)); c.item = item; c.gen = generation;
      if (at >= 0) c.node.querySelectorAll(FOCUSABLE)[at]?.focus({ preventScroll: true });
    }
    return c.node;
  }
  // Make el's first n children the rows 0..n-1, moving as few nodes as possible.
  function fill(n) {
    let cur = el.firstChild;
    for (let i = 0; i < n; i++) {
      const node = row(i);
      if (node === cur) cur = cur.nextSibling; else el.insertBefore(node, cur);
    }
    while (cur) { const next = cur.nextSibling; cur.remove(); cur = next; }
    built = n;
  }
  function more(deadline) {
    do {
      const to = Math.min(list.length, built + CHUNK), f = document.createDocumentFragment();
      for (let i = built; i < to; i++) f.append(row(i));
      el.append(f); built = to;
    } while (built < list.length && deadline.timeRemaining() > 6);
    job = built < list.length ? idle(more) : 0;
  }
  const schedule = () => { if (!job && built < list.length) job = idle(more); };

  // The first row on screen, so that it can be held in place.
  function anchor() {
    if (!el.isConnected || el.getBoundingClientRect().top >= 0) return null;
    let lo = 0, hi = el.children.length - 1;
    while (lo < hi) { const mid = (lo + hi) >> 1; el.children[mid].getBoundingClientRect().bottom > 0 ? (hi = mid) : (lo = mid + 1); }
    const node = el.children[lo];
    return node?.vkey === undefined ? null : { key: node.vkey, top: node.getBoundingClientRect().top };
  }

  function set(next) {
    if (next === list) generation++; // the same array again means "draw these again"
    const hold = anchor(), focused = el.contains(document.activeElement) ? document.activeElement : null;
    cancel(job); job = 0;
    list = next ?? []; keys = list.map((item, i) => (key ? key(item) : i));
    if (!list.length) { built = 0; el.removeAttribute('role'); el.replaceChildren(h('p.muted.vlist-empty', { role: 'status' }, empty)); return; }
    el.setAttribute('role', 'list');
    const at = hold ? keys.indexOf(hold.key) : -1;
    fill(Math.min(list.length, Math.max(FIRST, at + FIRST)));
    if (at >= 0) scrollBy(0, el.children[at].getBoundingClientRect().top - hold.top);
    if (focused?.isConnected && document.activeElement !== focused) focused.focus({ preventScroll: true });
    if (cache.size > list.length + 800) for (const k of cache.keys()) { if (cache.size <= list.length + 400) break; if (!cache.get(k).node.isConnected) cache.delete(k); }
    schedule();
  }

  function scrollToKey(k, opts = { block: 'start' }) {
    const i = keys.indexOf(k);
    if (i < 0) return false;
    if (i >= built) { fill(Math.min(list.length, i + FIRST)); schedule(); }
    const node = el.children[i];
    node.scrollIntoView(opts);
    requestAnimationFrame(() => node.scrollIntoView(opts)); // again once the rows around it have their real heights
    return true;
  }

  // For the page router: which row is at the top of the screen, and putting it back there. restore() says how far off it was.
  el.vlist = {
    save: anchor,
    restore(a) {
      const i = keys.indexOf(a.key); if (i < 0) return null;
      if (i >= built) { cancel(job); job = 0; fill(Math.min(list.length, i + FIRST)); schedule(); }
      const off = el.children[i].getBoundingClientRect().top - a.top;
      if (Math.abs(off) > 1) scrollBy(0, off);
      return off;
    },
  };

  set(items);
  return { el, set, scrollToKey, refresh: () => { generation++; set(list); } };
}
