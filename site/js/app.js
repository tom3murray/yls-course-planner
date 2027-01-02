import { h, around, mountIn, styled, navigate, announce, nameOf, undoLast, forgetUndo, clearToast, toast } from './lib/dom.js';
import { D, loadNext, loadAll } from './lib/data.js';
import * as store from './lib/store.js';
if (document.documentElement.hasAttribute('data-old')) throw new Error('This browser is too old.'); // index.html has said so
if (!HTMLElement.prototype.showPopover) import('./lib/popover.js').catch(() => {});
// route -> lazy view module. Each exports mount(el, { D, store, params, go, view }) and may return { unmount(), refresh(), space }.
const ROUTES = {
  '': () => import('./views/next.js'), next: () => import('./views/courses.js'), plan: () => import('./views/plan.js'), courses: () => import('./views/courses.js'),
  course: () => import('./views/course.js'), profs: () => import('./views/profs.js'), prof: () => import('./views/prof.js'),
  changes: () => import('./views/changes.js'), data: () => import('./views/mydata.js'), about: () => import('./views/about.js'), s: () => import('./views/shared.js'), term: () => import('./views/term.js'),
};
const LIKELY = { '': ['next', 'course'], next: ['course', ''], plan: ['course', 'courses'], courses: ['course', 'plan'], course: ['prof'], profs: ['prof'], prof: ['course'] };
// The site is two places, and the header wears the colours of the one you are in. A page that belongs to neither, such as
// a course, keeps the place it was opened from, also after Back or a reload. Each place remembers its last tab.
const SPACE = { home: 'next', next: 'next', changes: 'next', term: 'next', courses: 'long', plan: 'long', profs: 'long' }, BAND = { next: ['#00356b', '#0b2748'], long: ['#0f4a30', '#0d3021'] }, root = document.documentElement;
let last = {}; try { last = JSON.parse(sessionStorage.getItem('tabs')) ?? {}; } catch { /* no storage: the first tab */ }
function enter(name, space = SPACE[name] ?? (Object.hasOwn(BAND, history.state?.space ?? '') ? history.state.space : root.dataset.space)) { // -> has the place changed?
  const turned = root.dataset.space !== space; root.dataset.space = space;
  if (history.state?.space !== space) history.replaceState({ ...history.state, space }, '');
  const of = /^(course|profs?)$/.test(name) && (space === 'next' ? 'next' : 'courses'); // a course or a professor belongs to the Courses tab of its place
  const mark = (a, on, how) => (on ? a.setAttribute('aria-current', how) : a.removeAttribute('aria-current'));
  for (const a of document.querySelectorAll('[data-nav]')) { const on = a.dataset.nav === name; mark(a, on || (a.dataset.nav === of), on ? 'page' : 'true'); if (on && a.closest('.tabs')) last[space] = a.getAttribute('href'); }
  for (const a of document.querySelectorAll('[data-go]')) { const k = a.dataset.go; mark(a, k === space, 'true'); if (/^#\/(next|changes|courses|plan)?$/.test(last[k])) a.href = last[k]; }
  try { sessionStorage.setItem('tabs', JSON.stringify(last)); } catch { /* as above */ }
  if (D) for (const e of document.querySelectorAll('[data-go=next],.tabs[data-for=next]')) e.matches('a') ? (e.textContent = D.nextTerm.label) : e.setAttribute('aria-label', D.nextTerm.label);
  document.querySelectorAll('meta[name=theme-color]').forEach((m, i) => { m.content = BAND[space][i]; });
  return turned;
}
const main = document.getElementById('main'); let current = null, token = 0, shown = null;
export const go = navigate;
const idle = (fn) => (window.requestIdleCallback ? requestIdleCallback(fn, { timeout: 3000 }) : setTimeout(fn, 1200));

// Scroll position per history entry, so Back returns to the same place.
history.scrollRestoration = 'manual';
const places = new Map(), isPhone = matchMedia('(max-width:760px)');
// On a phone a tab returns to where you left it, as in an app: after a look at the schedule, the same place in the list.
const left = new Map(); let tapped = null, viewing = '';
addEventListener('click', (e) => { tapped = isPhone.matches && around(e, '.tabs a,.switch a,a.next-open') ? e.timeStamp : null; }, true);
function entry() {
  let k = history.state?.vk;
  if (!k) { k = Math.random().toString(36).slice(2); history.replaceState({ ...history.state, vk: k }, ''); }
  return k;
}
const lists = () => [...main.querySelectorAll('.vlist')].filter((e) => e.vlist);
// What had the focus when the student left, so that Back returns the keyboard to it, and not only the scroll position.
const place = () => { const e = document.activeElement, on = main.contains(e) && e.matches('a,button,article'); return { y: scrollY, rows: lists().map((e) => e.vlist.save()), on: on && [e.localName, nameOf(e)] }; };
// Rows of a long list get their real heights only once they are near the screen, so a scroll offset alone can miss by
// many rows. A list says which row was at the top instead, and it is held there until the page has settled.
function restore({ y = 0, rows = [], on } = {}, my) {
  const until = performance.now() + 1500; let calm = 0, taken = false;
  const mine = () => { taken = true; }, kinds = ['wheel', 'touchstart', 'pointerdown', 'keydown'];
  for (const k of kinds) addEventListener(k, mine, { once: true, passive: true });
  const at = rows.findIndex(Boolean);
  const step = () => {
    if (my !== token || taken) return done();
    let off = null;
    if (at >= 0) off = lists()[at]?.vlist.restore(rows[at]) ?? null;
    if (off === null) { scrollTo(0, y); off = scrollY - y; }
    calm = Math.abs(off) <= 2 ? calm + 1 : 0;
    if (calm < (at >= 0 ? 8 : 2) && performance.now() < until) requestAnimationFrame(step); else done();
  };
  const done = () => {
    for (const k of kinds) removeEventListener(k, mine);
    if (on && !taken && my === token && document.activeElement?.localName === 'h1') [...main.querySelectorAll(on[0])].find((e) => nameOf(e) === on[1])?.focus({ preventScroll: true });
  };
  step();
}

// The Schedule tab needs the coming term only. The rest of the list follows once that is on screen, and every other page waits for it.
const address = () => location.hash.replace(/^#/, '').split('/').slice(1), light = (name = '') => name === '' || !Object.hasOwn(ROUTES, name);
let whole = false; // are the earlier terms in? Saved classes are matched with the catalog only then
const everything = async (again) => { await loadAll(again); if (!whole || again) { whole = true; store.useCatalog(D); if (store.get().plan[D.next]?.length) (await import('./lib/planned.js')).planned(D); } };
async function route(again) {
  const my = ++token; const [name = '', ...rest] = address(); const params = rest.map((p) => { try { return decodeURIComponent(p); } catch { return p; } });
  const first = shown === null; if (!first) { const at = place(); places.set(shown, at); left.set(viewing, at); }
  const key = entry(), was = tapped !== null && performance.now() - tapped < 1000, back = places.get(key) ?? (was && /^(next|courses|plan)$/.test(name) && !params.length ? left.get(name) : undefined); shown = key; viewing = name; tapped = null;
  const known = Object.hasOwn(ROUTES, name), turned = enter(known && name ? name : 'home') && !first;
  const load = known ? ROUTES[name] : ROUTES['']; let mod;
  const busy = h('div.wait'), wait = isPhone.matches && setTimeout(() => { if (my === token) document.body.append(busy); }, 400), arrived = () => { clearTimeout(wait); busy.remove(); }; // a slow signal: say that the tap was heard
  try { [mod] = await Promise.all([load(), light(name) || everything(), light(name) || styled()]); arrived(); } catch (e) { arrived(); console.error(e); failed(); if (my === token) mountIn(main, h('div.page', h('h1', 'This page did not load'), h('p', 'Check your connection, then reload.'), h('button.btn.primary', { type: 'button', onClick: () => location.reload() }, 'Reload'))); return; }
  if (known && /^(plan|term|changes)$/.test(name)) { const l = store.plansOf().list.map((x) => x.plan ?? {}); await (await import('./lib/old.js')).nameAll(D, l.flatMap((p) => Object.values(p).flat().map((e) => !e.custom && e.g)).concat(Object.keys(store.get().interest)), l.concat(store.get().sched).flatMap(Object.keys)); }
  if (my !== token) return;
  current?.unmount?.(); current = null;
  const el = h('div.view' + (turned ? '.turn' : ''), { 'data-view': name || 'home' }); main.replaceChildren(el);
  let view = null;
  try { view = (await mod.mount(el, { D, store, params, go, view: { next: 'next', courses: 'long' }[name] })) ?? null; } catch (e) { console.error(e); failed(); mountIn(el, h('div.page', h('h1', 'Something went wrong here'), h('p', 'Your saved picks are safe. Try another page or reload.'), h('button.btn.primary', { type: 'button', onClick: () => location.reload() }, 'Reload'))); }
  if (my !== token) { view?.unmount?.(); return; }
  current = view; if (view?.space) enter(name, view.space);
  document.title = (el.querySelector('h1')?.textContent ?? 'Course planner') + ' · YLS Course Planner';
  if (!first && !again && !main.contains(document.activeElement)) { // the heading says which page this is. A change of place also changes the tabs above it, so that is said too
    const to = el.querySelector('h1') ?? main; to.tabIndex = -1; to.focus({ preventScroll: true });
    if (turned) announce(`${root.dataset.space === 'long' ? 'Long term' : D.nextTerm.label} pages.`);
  }
  restore(back, my); aged(); if (again) recount();
  idle(() => { if (Object.hasOwn(LIKELY, name)) LIKELY[name].forEach(ahead); });
}
// How old the list is, in one line above the page, once that is worth saying (components/age.js). A wrong clock that it finds out about draws the page again.
const aged = () => import('./components/age.js').then((m) => m.showAge(D, main)).then((wrong) => wrong && (inUse() ? warn('The clock of this device is wrong.', ' Reload the page to see the right dates.', 'Reload', () => location.reload()) : route(true))).catch((e) => console.warn(e));
const ahead = (name) => { if (!navigator.connection?.saveData) ROUTES[name]().catch(() => {}); };

// How many changes to the student's own classes they have not seen yet, on the Catalog changes tab. recount: a page that is drawn again, with a newer list or on another day, counts them again.
let recount = () => {};
function badge() {
  const tab = document.querySelector('[data-nav=changes]'); let last = 0;
  const count = async () => {
    const my = ++last, n = await (await import('./lib/changes.js')).newForMe(D, store); if (my !== last) return;
    tab.querySelector('.badge')?.remove(); if (n) tab.append(h('span.badge', String(n), h('span.sr-only', ' new for you')));
  };
  recount = count; store.subscribe((_, what) => { if (/schedule|changes|plan|undo|import|other tab/.test(what)) count(); }); count();
}

// Evaluations the student imported into this browser. Never blocks the first screen.
async function evals() {
  try {
    const m = await import('./lib/evals.js');
    if (!(await m.loadEvals())) return;
    (await import('./components/vlist.js')).invalidateRows();
    current?.refresh?.();
  } catch (e) { console.warn(e); }
}

// A saved copy opens the page at once, and the newest list arrives a moment later. Until the student has touched the page it simply
// takes its place; after that nothing may move under their hands, so a note offers a reload.
let touched = false;
for (const k of ['wheel', 'touchstart', 'pointerdown', 'keydown', 'click', 'input']) addEventListener(k, () => { touched = true; }, { once: true, passive: true, capture: true }); // click, input: a screen reader, dictation
const worker = (() => { try { return navigator.serviceWorker ?? null; } catch { return null; } })(); // a browser that refuses all storage may refuse even the question
const inUse = () => touched || !!document.querySelector('dialog[open],.data-confirm');

// The page could not open: its saved code may be too old for the list. The worker asks the server first next time, and an untouched page tries that once by itself.
function failed() {
  const sw = worker?.controller; if (!sw) return; sw.postMessage({ type: 'failed' }); if (inUse()) return;
  try { if (Date.now() - sessionStorage.getItem('retried') < 864e5) return; sessionStorage.setItem('retried', Date.now()); } catch { return; }
  setTimeout(() => { if (!inUse()) location.reload(); }, 500);
}

// Offline copy and instant repeat visits (sw.js). Off on localhost unless the address has ?sw, so edits show at once.
function offline() {
  const sw = ['localhost', '127.0.0.1'].includes(location.hostname) && !location.search.includes('sw') ? null : worker; let news = null;
  const renew = async () => { await everything(true); if (inUse()) return false; await route(true); return true; }, watch = () => (news ??= import('./lib/uptodate.js').then((m) => m.watch({ sw, inUse, renew, redraw: () => route(true), aged }))); idle(() => watch().catch(() => {}));
  if (!sw) return;
  sw.addEventListener('message', async (e) => { try { (await watch())(e.data?.type); } catch (x) { console.warn(x); } });
  sw.startMessages?.();
  const register = () => sw.register(new URL('../sw.js', import.meta.url), { updateViaCache: 'none' }).catch((e) => console.warn(e));
  document.readyState === 'complete' ? idle(register) : addEventListener('load', () => idle(register), { once: true });
}

// A button whose window comes in a file of its own: without a connection, or where that file is of a newer version by now, it says so and does not stay silent.
addEventListener('unhandledrejection', (e) => { if (touched && /import|export|fetch|load|network|\.json \d/i.test(e.reason?.message)) toast('This did not load. Check your connection, then reload the page.'); });

// Undo from the keyboard: what messages on this page offered to undo, the last one first, until something else changes.
addEventListener('keydown', (e) => {
  if (e.key?.toLowerCase() !== 'z' || !(e.ctrlKey || e.metaKey) || e.shiftKey || e.target.closest?.('input,textarea,select')) return;
  if (undoLast()) e.preventDefault();
});
// The browser cannot save (storage full, blocked, or private browsing), or this page is older than what is saved. The warning stays on every page until a change is saved again.
let unsaved = null;
function warn(strong, text, button, onClick) {
  unsaved?.remove();
  unsaved = h('div.no-print', { role: 'alert', style: { position: innerHeight > 480 ? 'sticky' : 'static', top: 'var(--top-h)', zIndex: 19, background: 'var(--panel)', borderBottom: '1px solid var(--edge)' } },
    h('div', { style: { maxWidth: '1400px', margin: 'auto', padding: '8px 16px', display: 'flex', flexWrap: 'wrap', gap: '8px 16px', alignItems: 'center' } },
      h('p', { style: { margin: 0, flex: '1 1 260px', maxWidth: 'none' } }, h('strong', strong), text), h('button.btn', { type: 'button', onClick }, button)));
  main.before(unsaved); noteFits(); dispatchEvent(new Event('resize'));
}
addEventListener('store-full', () => {
  if (unsaved) return; idle(() => import('./views/mydata.js').catch(() => {}));
  warn('This browser is not saving your changes.', ' Its storage is full or blocked, so they will be gone when you close this tab.', 'Download a backup', async () => (await import('./views/mydata.js')).downloadBackup(store));
});
addEventListener('store-newer', () => { // lib/store.js. The worker then asks the server first, so that the reload brings the newest page
  worker?.controller?.postMessage({ type: 'failed' }); warn('This page is out of date, so your change was not saved.', ' Reload it, then make the change again.', 'Reload', () => location.reload());
});
addEventListener('store-gone', () => warn('This browser’s storage was emptied, and your plan with it.', ' This tab still has it.', 'Bring it back', async () => { const { bringBack } = await import('./lib/emptied.js'); unsaved?.remove(); unsaved = null; dispatchEvent(new Event('resize')); bringBack(); }));
const noteFits = () => (unsaved && innerHeight > 480 ? root.style.setProperty('--top', `calc(var(--top-h) + ${unsaved.offsetHeight}px)`) : root.style.removeProperty('--top')); // what sticks to the top stays below the warning
addEventListener('resize', noteFits);
addEventListener('store-ok', () => { unsaved?.remove(); unsaved = null; dispatchEvent(new Event('resize')); });
idle(() => import('./lib/paper.js').catch(() => {})); offline(); if (isPhone.matches || matchMedia('(pointer:coarse)').matches) import('./lib/phone.js').catch(() => {});
try {
  if (!light(address()[0])) styled(); // at the same time as the list
  await (light(address()[0]) ? loadNext().catch(() => everything()) : everything()); store.subscribe((_, what) => { if (what === 'other tab') clearToast(); if (!/^undo/.test(what)) forgetUndo(what === 'other tab'); }); document.documentElement.classList.add('ready');
  // Only "#/..." is a route. A plain anchor such as the skip link moves focus without leaving the page.
  addEventListener('click', (e) => {
    const a = around(e, 'a[href^="#"]:not([href^="#/"])'); const to = a && a.hash && document.getElementById(a.hash.slice(1));
    if (to) { e.preventDefault(); to.focus(); to.scrollIntoView(); }
  });
  addEventListener('hashchange', () => { if (!location.hash || location.hash.startsWith('#/')) route(); });
  await route(); evals(); styled(); const text = store.unreadable(); if (text) warn('What was saved in this browser could not be read.', ' Download it as it is before you start again.', 'Download', () => import('./components/share.js').then((m) => m.saveFile('yls-planner-saved.txt', 'text/plain', text)));
  if (!whole) try { // the page is usable already, so a failure here is only told by the pages that need the rest
    ahead('next'); const { builtAt, next } = D; await everything();
    if (D.builtAt === builtAt && D.next === next) dispatchEvent(new CustomEvent('sizes-changed')); else await route(true); // another list went live in between
  } catch (e) { console.warn(e); failed(); }
  idle(badge); idle(() => import('./lib/persist.js').then((m) => m.keepStorage()).catch(() => {}));
} catch (e) { console.error(e); failed(); mountIn(main, h('div.page', h('h1', 'The course list did not load'), h('p', 'Check your connection, then reload. Your saved picks are safe.'), h('button.btn.primary', { type: 'button', onClick: () => location.reload() }, 'Reload'))); }
