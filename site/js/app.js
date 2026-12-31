import { h, mountIn, navigate } from './lib/dom.js';
import { loadCore } from './lib/data.js';
import * as store from './lib/store.js';
// route -> lazy view module. Each exports mount(el, { D, store, params, go }) and may return { unmount(), refresh() }.
const ROUTES = {
  '': () => import('./views/home.js'), next: () => import('./views/next.js'), plan: () => import('./views/plan.js'), courses: () => import('./views/courses.js'),
  course: () => import('./views/course.js'), profs: () => import('./views/profs.js'), prof: () => import('./views/prof.js'), bid: () => import('./views/bid.js'),
  changes: () => import('./views/changes.js'), data: () => import('./views/mydata.js'), about: () => import('./views/about.js'), s: () => import('./views/shared.js'),
};
const LIKELY = { '': ['next', 'plan', 'courses'], next: ['course', 'plan', 'bid'], plan: ['course', 'next'], courses: ['course', 'next'], course: ['prof', 'courses'], profs: ['prof'], prof: ['course'] };
const main = document.getElementById('main'); let current = null, token = 0, shown = null;
export const go = navigate;
const idle = (fn) => (window.requestIdleCallback ? requestIdleCallback(fn, { timeout: 3000 }) : setTimeout(fn, 1200));

// Scroll position per history entry, so Back returns to the same place.
history.scrollRestoration = 'manual';
const places = new Map();
function entry() {
  let k = history.state?.vk;
  if (!k) { k = Math.random().toString(36).slice(2); history.replaceState({ ...history.state, vk: k }, ''); }
  return k;
}
const lists = () => [...main.querySelectorAll('.vlist')].filter((e) => e.vlist);
const place = () => ({ y: scrollY, rows: lists().map((e) => e.vlist.save()) });
// Rows of a long list get their real heights only once they are near the screen, so a scroll offset alone can miss by
// many rows. A list says which row was at the top instead, and it is held there until the page has settled.
function restore({ y = 0, rows = [] } = {}, my) {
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
  const done = () => { for (const k of kinds) removeEventListener(k, mine); };
  step();
}

async function route(D) {
  const my = ++token; const [, name = '', ...rest] = location.hash.replace(/^#/, '').split('/'); const params = rest.map((p) => { try { return decodeURIComponent(p); } catch { return p; } });
  const first = shown === null; if (!first) places.set(shown, place());
  const key = entry(), back = places.get(key); shown = key;
  const load = Object.hasOwn(ROUTES, name) ? ROUTES[name] : ROUTES['']; let mod;
  try { mod = await load(); } catch (e) { console.error(e); if (my === token) mountIn(main, h('div.page', h('h1', 'This page did not load'), h('p', 'Check your connection, then reload.'), h('button.btn.primary', { type: 'button', onClick: () => location.reload() }, 'Reload'))); return; }
  if (my !== token) return;
  current?.unmount?.(); current = null;
  const el = h('div.view', { 'data-view': name || 'home' }); main.replaceChildren(el);
  let view = null;
  try { view = (await mod.mount(el, { D, store, params, go })) ?? null; } catch (e) { console.error(e); mountIn(el, h('div.page', h('h1', 'Something went wrong here'), h('p', 'Your saved picks are safe. Try another page or reload.'), h('button.btn.primary', { type: 'button', onClick: () => location.reload() }, 'Reload'))); }
  if (my !== token) { view?.unmount?.(); return; }
  current = view;
  for (const a of document.querySelectorAll('[data-nav]')) { const on = a.dataset.nav.split(' ').includes(name || 'home'); on ? a.setAttribute('aria-current', 'page') : a.removeAttribute('aria-current'); }
  document.title = (el.querySelector('h1')?.textContent ?? 'Course planner') + ' · YLS Course Planner';
  if (!first && !main.contains(document.activeElement)) main.focus({ preventScroll: true });
  restore(back, my);
  idle(() => { if (!navigator.connection?.saveData) for (const n of (Object.hasOwn(LIKELY, name) ? LIKELY[name] : [])) ROUTES[n]().catch(() => {}); });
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

// Offline copy and instant repeat visits (sw.js). Off on localhost unless the address has ?sw, so edits show at once.
function offline() {
  const sw = navigator.serviceWorker;
  if (!sw || (['localhost', '127.0.0.1'].includes(location.hostname) && !location.search.includes('sw'))) return;
  const notes = new Set();
  sw.addEventListener('message', (e) => {
    const text = { data: 'The course list was updated.', code: 'A new version of this site is ready.' }[e.data?.type];
    if (!text || notes.has(e.data.type)) return;
    notes.add(e.data.type); document.querySelector('.update-note')?.remove();
    const note = h('div.update-note', { role: 'status' }, h('span', text),
      h('button.btn.primary', { type: 'button', onClick: () => location.reload() }, 'Reload'),
      h('button.btn', { type: 'button', onClick: () => note.remove() }, 'Not now'));
    document.body.append(note);
  });
  sw.startMessages?.();
  const register = () => sw.register(new URL('../sw.js', import.meta.url), { updateViaCache: 'none' }).catch((e) => console.warn(e));
  document.readyState === 'complete' ? idle(register) : addEventListener('load', () => idle(register), { once: true });
  let checked = Date.now();
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState !== 'visible' || Date.now() - checked < 15 * 60e3) return;
    checked = Date.now(); sw.controller?.postMessage({ type: 'check' });
  });
}

offline();
try {
  const D = await loadCore(); store.applyAliases(D); document.documentElement.classList.add('ready');
  // Only "#/..." is a route. A plain anchor such as the skip link moves focus without leaving the page.
  addEventListener('click', (e) => {
    const a = e.target.closest?.('a[href^="#"]:not([href^="#/"])'); const to = a && a.hash && document.getElementById(a.hash.slice(1));
    if (to) { e.preventDefault(); to.focus(); to.scrollIntoView(); }
  });
  addEventListener('hashchange', () => { if (!location.hash || location.hash.startsWith('#/')) route(D); });
  await route(D); evals();
} catch (e) { console.error(e); mountIn(main, h('div.page', h('h1', 'The course list did not load'), h('p', 'Check your connection, then reload. Your saved picks are safe.'), h('button.btn.primary', { type: 'button', onClick: () => location.reload() }, 'Reload'))); }
