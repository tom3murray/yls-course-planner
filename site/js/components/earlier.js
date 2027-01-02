// The classes older than the course list goes back (lib/old.js), behind one button, as a plain list: the term, who taught it or what it was. Nothing stands there for a course or professor without any.
import { h, mountIn } from '../lib/dom.js';
import { surnames, termLabel } from '../lib/format.js';
import { loadPast } from '../lib/old.js';

/** off: the older classes, latest first, one line for each term and class. */
export const pastList = (off, prof) => { const by = new Map(); for (const o of [...off].reverse()) { const k = o.t + (prof ? o.g : ''); by.set(k, [...(by.get(k) ?? []), o]); }
  return h('ul.past-old', [...by.values()].map((l) => h('li', h('b', termLabel(l[0].t)), ': ', prof ? l[0].title : surnames([...new Set(l.flatMap((o) => o.prof))]) || 'Professor not posted'))); };
/** x: a course or a professor of D, with `since` when it goes back further. prof: is it a professor? */
export function earlier(x, D, prof) {
  if (!x.since) return null; const box = h('div.past-earlier.no-print'), fits = (o) => (prof ? o.prof.includes(x.name) : o.g === x.id);
  const btn = h('button.btn', { type: 'button', onClick: async () => { btn.disabled = true;
    try { const { off } = await loadPast(D); mountIn(box, h('h3', { tabindex: -1 }, `Before ${D.terms[0].label}`), pastList(off.filter(fits), prof)); box.firstChild.focus({ preventScroll: true }); }
    catch { btn.disabled = false; btn.textContent = 'This did not load. Try again'; } } }, `Show classes before ${D.terms[0].label}`);
  box.append(btn); return box;
}
