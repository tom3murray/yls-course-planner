// Minimal DOM helpers. All data goes in as text, never as markup.
export function h(tag, props, ...kids) {
  const [t, ...cls] = tag.split('.'); const el = document.createElement(t || 'div');
  if (cls.length) el.className = cls.join(' ');
  if (props != null && (typeof props !== 'object' || props.nodeType || Array.isArray(props))) { kids.unshift(props); props = null; }
  for (const [k, v] of Object.entries(props ?? {})) {
    if (v == null || v === false) continue;
    if (k.startsWith('on')) el.addEventListener(k.slice(2).toLowerCase(), v);
    else if (k === 'class') el.className = (el.className + ' ' + v).trim();
    else if (k === 'style' && typeof v === 'object') for (const [a, b] of Object.entries(v)) a.startsWith('--') ? el.style.setProperty(a, b) : (el.style[a] = b);
    else if (k === 'value' || k === 'checked' || k === 'selected' || k === 'disabled' || k === 'open' || k === 'indeterminate') el[k] = v;
    else el.setAttribute(k, v === true ? '' : v);
  }
  add(el, kids); return el;
}
function add(el, kids) { for (const k of kids) { if (k == null || k === false || k === true) continue; Array.isArray(k) ? add(el, k) : el.append(k.nodeType ? k : String(k)); } }
export const frag = (...kids) => { const f = document.createDocumentFragment(); add(f, kids); return f; };
/** A sentence with one of its words as a link, which opens beside the page. */
export const linkIn = (text, word, href) => text.split(word).flatMap((t, i) => (i ? [h('a', { href, target: '_blank', rel: 'noopener' }, word), t] : [t]));
/** Where to write to the people who run the site. index.html says it, once. */
export const contact = () => document.querySelector('link[rel=help]')?.href;
/** The nearest element around a press that fits, like `closest`. It also finds it when an earlier listener has taken the pressed word off the page, and a browser that translates puts every word in an element of its own. */
export const around = (e, sel) => e.composedPath().find((x) => x.matches?.(sel)) ?? null;
/** The style sheets that the Schedule tab can do without (`data-href` in index.html). Every other page waits for them, and every window that comes in a file of its own. One that did not arrive is asked for again the next time. */
export const styled = () => Promise.all([...document.querySelectorAll('link[data-href]')].map((l) => new Promise((ok) => {
  l.addEventListener('load', () => { l.removeAttribute('data-href'); ok(); }); l.addEventListener('error', () => { l.removeAttribute('href'); ok(); }); setTimeout(ok, 5000); // a page with less style beats no page
  if (!l.hasAttribute('href')) l.href = l.dataset.href;
})));
export const mountIn = (el, ...kids) => { el.replaceChildren(frag(...kids)); return el; };
const NS = 'http://www.w3.org/2000/svg';
const ICONS = { // 20x20 stroke paths
  plus: 'M10 4v12M4 10h12', check: 'M4 10.5l4 4 8-9', x: 'M5 5l10 10M15 5L5 15', search: 'M9 15a6 6 0 1 1 0-12 6 6 0 0 1 0 12zm4.5-1.5L17 17',
  share: 'M13 6l-3-3-3 3M10 3v9M5 9v7h10V9', down: 'M5 8l5 5 5-5', right: 'M8 5l5 5-5 5', left: 'M12 5l-5 5 5 5',
  warn: 'M10 3l7.5 13.5h-15zM10 8v4M10 14v.5',
};
export function icon(name, label) {
  const s = document.createElementNS(NS, 'svg'), p = document.createElementNS(NS, 'path');
  s.setAttribute('viewBox', '0 0 20 20'); s.setAttribute('class', 'icon'); label ? (s.setAttribute('role', 'img'), s.setAttribute('aria-label', label)) : s.setAttribute('aria-hidden', 'true');
  p.setAttribute('d', ICONS[name] ?? ''); s.append(p); return s;
}
// ---- messages. Each layer (the page, and every open dialog, which blocks the page beneath it) has one permanent live area.
function layer(host) {
  const say = h('p.sr-only', { role: 'status', 'aria-live': 'polite' }), box = h('div.toasts', { role: 'status', 'aria-live': 'polite' });
  host.append(say, box); return { say, box };
}
let page = null;
const base = () => (page?.box.isConnected ? page : (page = layer(document.body)));
const top = () => stack.findLast((x) => !x.side)?.layer ?? base(); // a panel beside the page speaks where the page does
if (typeof document !== 'undefined' && document.body) base();
let speaking;
// Tells screen readers something that the page shows without words. Not visible.
let refused = false; globalThis.addEventListener?.('store-newer', () => { refused = true; setTimeout(() => { refused = false; }); }); // the change was not made (lib/store.js), so nothing says that it was
export function announce(text) {
  if (refused) return;
  const { say } = top(); say.textContent = ''; clearTimeout(speaking); speaking = setTimeout(() => { say.textContent = text; }, 60);
}
// On a phone, and for a window, a message stands at the bottom of the screen (css/base.css). Buttons that are fixed there stay in sight: it stands above them.
const FEET = '.offer-foot,.plan-pickfoot,.plan-edit-foot,.cmp-foot,.hg-choice,.cdone,.cbar,.update-note';
function place() {
  const { box } = top(), d = box.closest('dialog'), phone = matchMedia('(max-width:760px)').matches; if (!box.firstChild) return;
  const tops = (d && !phone && innerHeight - d.getBoundingClientRect().bottom >= 46) || (!d && !phone) ? [] : [...(d ?? document).querySelectorAll(FEET)].filter((e) => /sticky|fixed/.test(getComputedStyle(e).position) && (d || !e.closest('dialog'))).map((e) => e.getBoundingClientRect()).filter((r) => r.height && r.top < innerHeight && r.bottom > innerHeight / 2).map((r) => r.top);
  box.style.setProperty('--feet', `${tops.length ? Math.round(innerHeight - Math.min(...tops)) : 0}px`);
  // What a student presses next stays free: a message that would lie on a main button stands above it.
  box.style.translate = ''; const r = box.getBoundingClientRect(), t = box.lastChild.getBoundingClientRect(); let up = 0;
  const main = [...(d ?? document.getElementById('main') ?? document).querySelectorAll('.btn.primary,.week-empty .btn')].filter((e) => !box.contains(e) && e.checkVisibility?.()).map((e) => e.getBoundingClientRect()).filter((b) => b.height && b.left < t.right && b.right > t.left).sort((a, b) => b.top - a.top);
  for (const b of main) if (b.top < r.bottom - up + 8 && b.bottom > r.top - up - 8) up = r.bottom - b.top + 8;
  if (up && r.top - up > 0) box.style.translate = `0 ${-Math.round(up)}px`;
}
globalThis.addEventListener?.('scroll', () => { if (hideToast) requestAnimationFrame(place); }, { passive: true, capture: true });
let hideToast = null, hinted = false;
// Every change a message offered to undo, newest last, so that Control Z goes back one at a time. ready: nothing was changed since without such a message.
let steps = [], ready = false; const noted = () => globalThis.dispatchEvent?.(new Event('undo-noted'));
export const forgetUndo = (all) => { ready = false; if (all) steps = []; noted(); };
// What Undo would take back, in words, or ''.
export const undoable = () => (ready && steps.at(-1)?.what) || '';
export const undoSteps = (l) => { if (l) { steps = l; ready = l.length > 0; noted(); } return steps; }; // lib/planundo.js
export const undoLast = () => { const f = ready && steps.at(-1), was = hideToast; if (!f) return false; f(true); if (!hideToast || hideToast === was) toast(f.undone ? `Undone. ${f.undone()}` : `Undone: ${f.what}.`); return true; };
export const clearToast = () => hideToast?.(); // the page it speaks about is no longer on screen
globalThis.addEventListener?.('hashchange', () => { clearToast(); forgetUndo(true); while (stack.at(-1)?.side) stack.at(-1).close(); });
/** What was done, for the name of Undo: the first sentence of its message. A dot in a title ends nothing ("Marbury v. Madison", "Canada Const. Law"): our own first sentences end in a whole small word, a number or a quotation mark. */
export const firstSentence = (text) => text.replace(/(\b[a-z]{3,}|\d|[”)])\. .*$/, '$1').replace(/\.$/, '');
export function toast(msg, action) { // action: {label, onClick, more: a second {label, onClick} before it}, e.g. Undo. undo: it undoes under another name, such as "Back to Spring 2028". what: what was done, where the message does not open with it
  hideToast?.(); if (action) ignoreSecond(350); if (refused) return; let timer, held = 0; if (action?.onClick?.also) msg = `${msg.replace(/\.?$/, '.')} ${action.onClick.also}`;
  const undo = action?.undo || action?.label === 'Undo', act = (quiet) => { const i = steps.indexOf(act); if (i >= 0) steps.splice(i, 1); action.onClick(); hide(); if (undo) { ready = true; if (quiet !== true) announce('Undone.'); noted(); } }, hint = undo && !hinted; if (undo) { act.what = action.what ?? firstSentence([msg].flat().map((x) => x?.textContent ?? x).join('')); act.undone = action.undone; act.of = action.undos ?? [action.onClick]; steps = [...steps.slice(-19), act]; ready = hinted = true; }
  let came = null; const t = h('div.toast', h('span', msg, hint && h('span.sr-only', ` ${/Mac/.test(navigator.userAgent) ? 'Command' : 'Control'} Z undoes it. `)), action?.more && h('button.btn.link', { type: 'button', onClick: () => { hide(); action.more.onClick(); } }, action.more.label), action && h('button.btn.link', { type: 'button', 'aria-keyshortcuts': undo && 'Control+Z Meta+Z', onClick: act }, action.label));
  const hide = () => { clearTimeout(timer); const had = t.contains(document.activeElement); t.remove(); if (hideToast === hide) { hideToast = null; } if (!had) return; if (came?.el.isConnected && came.el.checkVisibility?.()) came.el.focus({ preventScroll: true }); else refocus(came); };
  const run = () => { clearTimeout(timer); if (!held) timer = setTimeout(hide, action ? 10000 : 4000); };
  const hold = (bit, on) => () => { held = on ? held | bit : held & ~bit; run(); }; // stays while the pointer or the focus is on it
  t.addEventListener('pointerenter', hold(1, true)); t.addEventListener('pointerleave', hold(1, false));
  t.addEventListener('focusin', (e) => { if (e.relatedTarget && !t.contains(e.relatedTarget)) came = twinOf(e.relatedTarget); }); // where the focus goes back to
  t.addEventListener('focusin', hold(2, true)); t.addEventListener('focusout', hold(2, false));
  hideToast = hide; noted(); top().box.append(t); place(); requestAnimationFrame(place); for (const ms of [250, 1000]) setTimeout(place, ms); run(); // again once the page has drawn what was changed
}

// ---- a double click does what a single click does. Its second half lands on whatever stands there by now: a dialog that has just opened, the page under one
// that has just closed, or a button that now says something else. It presses nothing, and it selects no text, on a row or a card either.
let changed = -1e4; export const ignoreSecond = (ms = 600) => { changed = Math.max(changed, performance.now() - 600 + ms); }; // ms: less where the next row may rightly be pressed soon
const second = (e) => { if (!(e.detail > 1)) return; if (performance.now() - changed < 600) { e.preventDefault(); e.stopImmediatePropagation(); } else if (e.type === 'mousedown' && around(e, '.crow,.plan-card')) e.preventDefault(); };
for (const k of ['mousedown', 'click', 'dblclick']) globalThis.addEventListener?.(k, second, true);
let entered = -1e4, button = null; globalThis.addEventListener?.('mousedown', () => { button = null; }, true); globalThis.addEventListener?.('keydown', (e) => { if (e.key !== 'Enter') return void (button = null); const b = around(e, 'button,a,[role=button]'), name = b ? b.ariaLabel ?? b.textContent : '', fast = e.timeStamp - entered < 300 && button != null && name !== button; entered = e.timeStamp; button = name; if (b && (e.repeat || (fast && performance.now() - changed < 600))) { e.preventDefault(); e.stopImmediatePropagation(); } }, true); // the same for Enter, held, or pressed twice where the second lands on another button

// ---- dialogs and the Back button. An open dialog owns a history entry (state.dlg = how many dialogs are open), so Back
// closes it and leaves the page alone. Closing it any other way takes that entry off again.
const stack = []; let backing = false, waiting = [], late = 0;
const depth = () => history.state?.dlg ?? 0;
function settle() { // make the history match the dialogs that are open
  if (backing) return;
  const have = depth(), want = stack.length;
  if (have > want && globalThis.navigation?.currentEntry?.index < have - want) history.replaceState({ ...history.state, dlg: want }, ''); // a reload in the instant a dialog opened: the entry before this one is another site
  else if (have > want) { backing = true; history.go(want - have); clearTimeout(late); late = setTimeout(landed, 400, true); } // the timer covers a browser that ignores go()
  else for (let n = have + 1; n <= want; n++) history.pushState({ ...history.state, dlg: n }, '');
}
function landed(slow) { // slow: no answer yet, so what waits goes ahead. The step may still come, and asking for it twice would leave the page, or the site
  if (!backing) return; backing = false; clearTimeout(late); const run = waiting; waiting = []; for (const f of run) f(); if (!slow || depth() <= stack.length) settle();
}
if (typeof addEventListener === 'function' && typeof history !== 'undefined') {
  addEventListener('popstate', () => {
    if (backing) return landed();
    while (stack.length > depth()) stack.at(-1).close();
    setTimeout(settle); // an entry whose dialog is gone (Forward, reload) is stepped over
  });
  if (depth()) setTimeout(settle);
  addEventListener('click', (e) => { // a link inside a dialog takes the place of the dialog's entry
    const a = around(e, backing || stack.at(-1)?.side ? 'a[href^="#/"]' : 'dialog a[href^="#/"]'); // while the entry of a closed dialog is coming off, a new page would be lost with it. Beside a panel the page's own links work too
    if (!a || a.target || e.defaultPrevented || e.button || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
    e.preventDefault(); navigate(a.getAttribute('href').slice(2));
  });
}
// Go to a page of this site: navigate('course/torts'). Safe right after closing a dialog.
export function navigate(path) {
  if (backing) { waiting.push(() => navigate(path)); return; }
  const to = '#/' + path;
  for (const x of stack) x.d.dispatchEvent(new Event('leave')); // a dialog that wants to come back after Back notes its place
  if (depth()) { while (stack.length) stack.at(-1).close(); location.hash === to ? settle() : location.replace(to); } else location.hash = to;
}

// The control that opened a dialog may have been drawn again meanwhile. Find its twin, or else use the page heading.
export const nameOf = (e) => e.getAttribute('aria-label') ?? e.textContent;
const twinOf = (e) => (e && e !== document.body ? { el: e, tag: e.localName, id: e.id, f: e.dataset.f, name: nameOf(e) } : null);
function refocus(opener) {
  requestAnimationFrame(() => {
    const shown = (e) => e.checkVisibility?.() ?? e.getClientRects().length > 0, now = document.activeElement; if (now && now !== document.body && shown(now)) return; // a control that has just been hidden loses the focus a moment later
    const host = stack.at(-1)?.d ?? document.getElementById('main'); if (!host) return;
    let to = opener?.el.isConnected && opener.el !== document.body && shown(opener.el) ? opener.el : null;
    if (!to && opener) to = [...host.querySelectorAll(opener.tag)].find((e) => shown(e) && (opener.id ? e.id === opener.id : opener.f ? e.dataset.f === opener.f : nameOf(e) === opener.name));
    if (!to) { to = host.querySelector('h1,h2') ?? host; if (!to.hasAttribute('tabindex')) to.tabIndex = -1; }
    to.focus({ preventScroll: true });
  });
}
function lock(from) { // the page beneath stays still, and keeps the width of its scroll bar
  const r = document.documentElement, on = stack.some((x) => !x.side), beside = stack.some((x) => x.side);
  if (beside !== r.classList.contains('beside')) { // a list gets narrower beside a panel: the row that was opened, or else the one in the middle, stays where it is
    const row = (beside && from?.closest('.vlist-row')) || document.elementFromPoint(40, innerHeight / 2)?.closest('.vlist-row'), y = row?.getBoundingClientRect().top;
    r.classList.toggle('beside', beside); if (row && (scrollY > 0 || row.getBoundingClientRect().bottom > innerHeight - 80)) scrollBy(0, row.getBoundingClientRect().top - y); // from the top of the page nothing moves, so that the heading is not cut by the tabs
  }
  if (on === r.classList.contains('locked')) return;
  if (on && innerWidth > r.clientWidth) r.classList.add('gutter');
  if (!on) r.classList.remove('gutter');
  r.classList.toggle('locked', on);
}
// Accessible modal. body: node or (close, side)=>node. Returns close().
// side: on a computer it stands beside the page instead, which stays in use; opening another one takes its place. key: what it is about, when the title does not say.
export function dialog(title, body, { wide, side, key = title } = {}) {
  side &&= matchMedia('(min-width:1100px) and (min-height:481px)').matches && !stack.some((x) => !x.side); // over a window that blocks the page it is a window too
  const now = performance.now(), last = stack.at(-1); if (last?.key === key && (last.side || now - last.at < 600)) return last.close; // a double click asks twice while the first dialog is still loading
  const from = document.activeElement, opener = twinOf(from); clearToast(); if (side) while (stack.at(-1)?.side) stack.at(-1).close();
  const d = h('dialog.dialog' + (side ? '.side' : wide ? '.wide' : ''), { 'aria-label': title }), me = { d, close, layer: null, key, side, at: now };
  function gone() { // runs once, however the dialog was closed
    const i = stack.indexOf(me); if (i < 0) return;
    stack.splice(i, 1); lock(); setTimeout(settle); ignoreSecond();
    if (me.layer.box.firstChild) { top().box.append(...me.layer.box.childNodes); place(); }
  }
  function close() { gone(); d.close(); }
  d.append(h('header.dialog-head', h('h2', title), h('button.btn.icon-btn', { type: 'button', 'aria-label': 'Close', onClick: close }, icon('x'))), h('div.dialog-body', typeof body === 'function' ? body(close, side) : body));
  let down = null; // a drag that starts inside, such as selecting text, and ends outside must not close it
  d.addEventListener('pointerdown', (e) => { down = e.target; });
  d.addEventListener('click', (e) => { if (!side && e.target === d && down === d && performance.now() - now > 400) close(); }); // not on the second half of a double click
  d.addEventListener('close', (e) => { if (e.target !== d) return; gone(); d.remove(); refocus(opener); });
  me.layer = layer(d); document.body.append(d);
  if (matchMedia('(max-width:760px) and (pointer:coarse)').matches) for (const e of d.querySelectorAll('input[autofocus]')) { e.removeAttribute('autofocus'); const t = d.querySelector('h2'); t.tabIndex = -1; t.setAttribute('autofocus', ''); } // the keyboard waits until it is asked for
  side ? d.show() : d.showModal(); stack.push(me); lock(from); settle(); ignoreSecond(); return close;
}

globalThis.document?.addEventListener?.('keydown', (e) => { const x = stack.at(-1); if (e.key === 'Escape' && x?.side && !e.defaultPrevented) { e.preventDefault(); x.close(); } });

// ---- typing on a phone: html[data-typing] hides the fixed bars, which would sit on top of the keyboard.
if (typeof document !== 'undefined' && document.addEventListener) {
  const typed = (e) => e?.matches?.('textarea,[contenteditable=true],input:not([type=checkbox],[type=radio],[type=button],[type=submit],[type=range],[type=file],[type=color])');
  document.addEventListener('focusin', (e) => document.documentElement.toggleAttribute('data-typing', !!typed(e.target) && matchMedia('(max-width:760px)').matches));
  document.addEventListener('focusout', (e) => { if (!typed(e.relatedTarget)) document.documentElement.removeAttribute('data-typing'); });
}
