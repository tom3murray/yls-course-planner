// Browsers and their tabs, without a browser: each browser has its own storage, each tab its own copy of the site's modules (hooks.mjs). The clock stands still until it is moved.
import { register } from 'node:module';
import { pathToFileURL } from 'node:url';
register('./hooks.mjs', import.meta.url);
const Real = Date; export const clock = { now: Real.parse('2027-01-01T17:00:00Z') };
globalThis.Date = class extends Real { constructor(...a) { a.length ? super(...a) : super(clock.now); } static now() { return clock.now; } };
let here = new Map(); const KEY = 'yls-planner.v1';
Object.defineProperty(globalThis, 'localStorage', { configurable: true, value: { getItem: (k) => here.get(k) ?? null, setItem: (k, v) => { here.set(k, String(v)); }, removeItem: (k) => { here.delete(k); } } });
globalThis.dispatchEvent ??= () => true;
export const newBrowser = () => new Map(), useBrowser = (b) => { here = b; }, browserNow = () => here, saved = () => here.get(KEY) ?? '';
let n = 0;
/** root: the folder that holds js/, so that the same life can be lived on another version of the site. */
export async function openTab(root) {
  const q = `?tab=${++n}`, at = (f) => import(new URL('js/' + f + q, pathToFileURL(root + '/')).href);
  const [S, P, N, V, R, H, T, C, L, Q, U] = await Promise.all(['lib/store.js', 'lib/planops.js', 'lib/nextterm.js', 'lib/plans.js', 'lib/results.js', 'lib/share.js', 'components/dates.js', 'lib/copied.js', 'lib/data.js', 'lib/requirements.js', 'lib/planundo.js'].map(at));
  return { S, P, N, V, R, H, T, C, Q, U, index: L.indexCore, D: null, bringBack: () => at('lib/emptied.js').then((m) => m.bringBack()), show(D) { this.D = D; S.useCatalog(D); }, reload() { const x = here.get(KEY); if (x) here.set(KEY, x.endsWith(' ') ? x.trimEnd() : x + ' '); S.update('look', () => {}); if (this.D) S.useCatalog(this.D); } }; // the same text with a space at its end is read anew
}
