// A long list that stays fast. Up to LARGE rows, every row ends up in the page (so find-in-page, screen readers and
// scrolling work natively): the first screenful is built at once, the rest while the browser is idle, and CSS
// content-visibility skips layout and paint for rows out of view. A larger list keeps only SPAN rows around the screen,
// with empty space in place of the others. Rows are reused by key until the student's saved data changes.
import { h } from '../lib/dom.js';
import * as store from '../lib/store.js';

let generation = 0;
export const invalidateRows = () => { generation++; };
store.subscribe?.(invalidateRows);

const FIRST = 30, CHUNK = 25, LARGE = 700, SPAN = 120, BEFORE = 40, FOCUSABLE = 'a[href],button,input,select,textarea,summary,[tabindex]';
const idle = (fn) => (window.requestIdleCallback ? requestIdleCallback(fn, { timeout: 200 }) : setTimeout(() => fn({ timeRemaining: () => 8 }), 16));
const cancel = (id) => (window.cancelIdleCallback ?? clearTimeout)(id);

export function vlist({ items = [], render, key, estimate = 88, empty = 'Nothing matches.', box }) { // box: () => the element the list scrolls in, when that is not the page
  const edge = () => box?.().getBoundingClientRect().top ?? 0, topOf = (n) => n.getBoundingClientRect().top - edge(), move = (y) => (box?.() ?? window).scrollBy(0, y);
  const el = h('div.vlist', { role: 'list' }), cache = new Map();
  el.style.setProperty('--vlist-est', estimate + 'px');
  let list = [], keys = [], from = 0, built = 0, goal = 0, job = 0, large = false, watching = false; // the page holds rows from..built-1, and is to hold them up to goal
  const tall = (i) => cache.get(keys[i])?.tall ?? estimate, space = (a, b) => { let y = 0; for (let i = a; i < b; i++) y += tall(i); return y; };

  function row(i) {
    const k = keys[i], item = list[i];
    let c = cache.get(k);
    if (!c) { c = { node: h('div.vlist-row', { role: 'listitem' }) }; c.node.vkey = k; cache.set(k, c); }
    if (c.item !== item || c.gen !== generation) {
      c.node.replaceChildren(render(item, i)); c.item = item; c.gen = generation;
    }
    if (large) { c.node.ariaPosInSet = i + 1; c.node.ariaSetSize = list.length; }
    return c.node;
  }
  const pad = () => { el.style.paddingTop = large && from ? space(0, from) + 'px' : ''; el.style.paddingBottom = large && built < list.length ? space(built, list.length) + 'px' : ''; };
  // Make el's children the rows a..b-1, moving as few nodes as possible. A row that moves or is drawn again keeps the focus it had.
  function fill(a, b) {
    for (const n of el.children) if (large && n.vkey !== undefined) { const c = cache.get(n.vkey); if (c) c.tall = n.offsetHeight || c.tall; }
    const used = el.contains(document.activeElement) ? document.activeElement : null, home = used?.closest('.vlist-row'), nth = home ? [...home.querySelectorAll(FOCUSABLE)].indexOf(used) : -1;
    const stay = new Set(keys.slice(a, b)); for (const n of [...el.children]) if (!stay.has(n.vkey)) n.remove(); // first, or every row after them would have to move
    let cur = el.firstChild;
    for (let i = a; i < b; i++) {
      const node = row(i);
      if (node === cur) cur = cur.nextSibling; else el.insertBefore(node, cur);
    }
    while (cur) { const next = cur.nextSibling; cur.remove(); cur = next; }
    from = a; built = b; pad();
    if (used && home?.isConnected && !el.contains(document.activeElement)) (used.isConnected ? used : home.querySelectorAll(FOCUSABLE)[nth])?.focus({ preventScroll: true });
  }
  function more(deadline) {
    do {
      const to = Math.min(goal, built + CHUNK), f = document.createDocumentFragment();
      for (let i = built; i < to; i++) f.append(row(i));
      el.append(f); built = to;
    } while (built < goal && deadline.timeRemaining() > 6);
    pad(); job = built < goal ? idle(more) : 0;
  }
  const schedule = () => { if (!job && built < goal) job = idle(more); };
  // Make sure that row i is in the page, with rows after it.
  function reach(i, all) {
    cancel(job); job = 0; const a = large ? Math.max(0, i - BEFORE) : 0; goal = large ? Math.min(list.length, a + SPAN) : list.length;
    fill(a, all ? goal : Math.min(goal, Math.max(a + FIRST, i + FIRST))); schedule();
  }
  // A large list follows the scroll position.
  function follow() {
    if (!el.isConnected) return; const top = topOf(el), high = box?.().clientHeight ?? innerHeight, view = -top; // how far the screen is into the list
    const a = parseFloat(el.style.paddingTop) || 0, b = el.offsetHeight - (parseFloat(el.style.paddingBottom) || 0);
    if ((view - high >= a || from === 0) && (view + 2 * high <= b || built === list.length)) return;
    const hold = anchor(); let i = 0, y = 0;
    if (hold) i = keys.indexOf(hold.key); else for (; i < list.length - 1 && y + tall(i) <= view; i++) y += tall(i);
    reach(i, true); if (hold) { const n = el.children[i - from]; if (n) { const off = topOf(n) - hold.top; if (Math.abs(off) > 1) move(off); } }
  }
  const onScroll = () => { if (large) follow(); if (!el.isConnected || !large) { document.removeEventListener('scroll', onScroll, true); watching = false; } };
  const watch = () => { if (large && !watching) { watching = true; document.addEventListener('scroll', onScroll, { capture: true, passive: true }); } };

  // The first row on screen, so that it can be held in place.
  function anchor(still) {
    if (!el.isConnected || topOf(el) >= 0 || !el.children.length) return null;
    let lo = 0, hi = el.children.length - 1;
    while (lo < hi) { const mid = (lo + hi) >> 1; el.children[mid].getBoundingClientRect().bottom > edge() ? (hi = mid) : (lo = mid + 1); }
    if (still) while (lo < el.children.length - 1 && el.children[lo].querySelector(':scope>.is-in,:scope>.cpart')) lo++; // a class just added moves to the top of the list the next time
    const node = el.children[lo], top = topOf(node);
    return node.vkey === undefined || top > (box?.().clientHeight ?? innerHeight) || top + node.offsetHeight <= 0 ? null : { key: node.vkey, top };
  }

  function set(next) {
    if (next === list) generation++; // the same array again means "draw these again"
    const inRow = el.contains(document.activeElement) ? document.activeElement.closest('.vlist-row') : null, near = inRow?.getBoundingClientRect(), hold = near && near.bottom > edge() && near.top < innerHeight && topOf(el) < 0 ? { key: inRow.vkey, top: topOf(inRow) } : anchor(); // the row in use, or else the first on screen, stays where it is
    cancel(job); job = 0;
    list = next ?? []; keys = list.map((item, i) => (key ? key(item) : i)); large = list.length > LARGE;
    if (!list.length) { from = built = goal = 0; pad(); el.removeAttribute('role'); el.replaceChildren(h('p.muted.vlist-empty', { role: 'status' }, empty)); return; }
    el.setAttribute('role', 'list');
    const at = hold ? keys.indexOf(hold.key) : -1;
    reach(Math.max(0, at)); watch();
    const kept = inRow ? keys.indexOf(inRow.vkey) : -1; if (kept >= built && kept < goal) fill(from, kept + 1); // the row in use stays in the page, wherever it went
    if (at >= 0) move(topOf(el.children[at - from]) - hold.top);
    if (cache.size > list.length + 800) for (const k of cache.keys()) { if (cache.size <= list.length + 400) break; if (!cache.get(k).node.isConnected) cache.delete(k); }
  }

  function scrollToKey(k, opts = { block: 'start' }) {
    const i = keys.indexOf(k);
    if (i < 0) return false;
    if (i < from || i >= built) reach(i);
    const node = el.children[i - from];
    node.scrollIntoView(opts);
    requestAnimationFrame(() => node.scrollIntoView(opts)); // again once the rows around it have their real heights
    return true;
  }

  // For the page router: which row is at the top of the screen, and putting it back there. restore() says how far off it was.
  el.vlist = {
    save: () => anchor(true),
    restore(a) {
      const i = keys.indexOf(a.key); if (i < 0) return null;
      if (i < from || i >= built) reach(i);
      const off = topOf(el.children[i - from]) - a.top;
      if (Math.abs(off) > 1) move(off);
      return off;
    },
  };

  set(items);
  return { el, set, scrollToKey, refresh: () => { generation++; set(list); } };
}
