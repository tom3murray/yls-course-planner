// Tells an open page when a newer course list or a newer version of the site is out. app.js loads it once the page is up, or when the worker has news.
// A page left open compares the coming term with the server itself: private windows have no worker, and on a first visit the worker does not know the page's list.
import { h, announce } from './dom.js';
import { D, askTime, loadJSON } from './data.js';
import { yaleDay } from './format.js';

/** What the server lists for the coming term at this moment: Map(crn -> title), null where that is another term by now. A page left open asks before it calls a class gone. */
export const newest = async (term) => { const l = await loadJSON('next.json?now'); return l.next === term ? new Map(l.offerings.filter((o) => o.t === term).map((o) => [o.crn, o.title])) : null; };
/** sw: navigator.serviceWorker, or null. inUse(): has the student touched the page? renew(): shows the newest list, unless they touch it meanwhile; true when it did. redraw(): draws the page again from what it has. */
export function watch({ sw, inUse, renew, redraw, aged }) {
  const notes = new Map(), main = document.getElementById('main');
  const news = async (type, key = type) => {
    if (/^(data|checked)$/.test(type) && !inUse()) try { if (await renew()) return; } catch (x) { console.warn(x); } // touched meanwhile, or a list this code cannot read: then only the note
    const text = { data: 'The course list was updated.', code: 'A new version of this site is ready.' }[type];
    if (!text || Date.now() - notes.get(key) < 7 * 864e5) return; // "Not now" holds for a week, or until the next term
    notes.set(key, Date.now()); document.querySelector('.update-note')?.remove();
    const note = h('div.update-note', { role: 'group', 'aria-label': 'Update' }, h('span', text),
      h('button.btn.primary', { type: 'button', onClick: () => location.reload() }, 'Reload'),
      h('button.btn', { type: 'button', onClick: () => { note.remove(); main.focus({ preventScroll: true }); } }, 'Not now'));
    document.body.append(note); announce(text + ' A reload button is at the end of the page.');
  };
  let checked = Date.now();
  const facts = (d) => d.next + d.offerings.filter((o) => o.t === d.next).map((o) => JSON.stringify([o.crn, o.title, o.prof, o.u, o.en, o.ev, o.m, o.ex, o.gm, o.cap, o.req])).sort();
  const look = async () => {
    if (document.visibilityState !== 'visible' || Math.abs(Date.now() - checked) < 15 * 60e3) return;
    checked = Date.now(); sw?.controller?.postMessage({ type: 'check' });
    await askTime(); // the clock may have been put right while the page was open
    try { const now = await loadJSON('next.json?now'); if (D && now.builtAt !== D.builtAt) { const same = facts(now) === facts(D); if (same) Object.assign(D, { checkedAt: now.checkedAt, examsCheckedAt: now.examsCheckedAt }); else D.newer = 1; /* what age.js says of a tab that stays open */ await news(same ? 'checked' : 'data', now.next === D.next ? 'data' : now.next); aged?.(); } } catch (e) { console.warn(e); } // offline: next time
  };
  // A page left open over night says what was true yesterday, such as "until January 26". It is drawn again, but not under an open window or while something is typed.
  let day = yaleDay(); const turn = () => {
    if (document.visibilityState !== 'visible' || day === yaleDay() || document.querySelector('dialog[open],.data-confirm,:is(input:not([type=checkbox]),textarea,select):focus')) return;
    day = yaleDay(); redraw();
  };
  document.addEventListener('visibilitychange', look); setInterval(look, 36e5); for (const [on, k] of [[document, 'visibilitychange'], [window, 'pageshow']]) on.addEventListener(k, turn); setInterval(turn, 6e4);
  return news;
}
