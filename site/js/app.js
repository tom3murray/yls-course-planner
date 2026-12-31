import { h, mountIn } from './lib/dom.js';
import { loadCore } from './lib/data.js';
import * as store from './lib/store.js';
// route -> lazy view module. Each exports mount(el, { D, store, params, go }) and may return { unmount() }.
const ROUTES = {
  '': () => import('./views/home.js'), next: () => import('./views/next.js'), plan: () => import('./views/plan.js'), courses: () => import('./views/courses.js'),
  course: () => import('./views/course.js'), profs: () => import('./views/profs.js'), prof: () => import('./views/prof.js'), bid: () => import('./views/bid.js'),
  changes: () => import('./views/changes.js'), data: () => import('./views/mydata.js'), about: () => import('./views/about.js'), s: () => import('./views/shared.js'),
};
const main = document.getElementById('main'); let current = null, token = 0;
export const go = (path) => { location.hash = '#/' + path; };
async function route(D) {
  const my = ++token; const [, name = '', ...rest] = location.hash.replace(/^#/, '').split('/'); const params = rest.map(decodeURIComponent);
  const load = ROUTES[name] ?? ROUTES['']; let mod;
  try { mod = await load(); } catch (e) { console.error(e); if (my === token) mountIn(main, h('div.page', h('h1', 'This page did not load'), h('p', 'Check your connection, then reload.'))); return; }
  if (my !== token) return;
  current?.unmount?.(); const el = h('div.view', { 'data-view': name || 'home' }); main.replaceChildren(el);
  try { current = (await mod.mount(el, { D, store, params, go })) ?? null; } catch (e) { console.error(e); mountIn(el, h('div.page', h('h1', 'Something went wrong here'), h('p', 'Your saved picks are safe. Try another page or reload.'))); }
  for (const a of document.querySelectorAll('[data-nav]')) { const on = a.dataset.nav.split(' ').includes(name || 'home'); on ? a.setAttribute('aria-current', 'page') : a.removeAttribute('aria-current'); }
  document.title = (el.querySelector('h1')?.textContent ?? 'Course planner') + ' · YLS Course Planner'; scrollTo(0, 0);
}
try { const D = await loadCore(); document.documentElement.classList.add('ready'); addEventListener('hashchange', () => route(D)); await route(D); }
catch (e) { console.error(e); mountIn(main, h('div.page', h('h1', 'The course list did not load'), h('p', 'Check your connection, then reload. Your saved picks are safe.'), h('button.btn.primary', { onClick: () => location.reload() }, 'Reload'))); }
