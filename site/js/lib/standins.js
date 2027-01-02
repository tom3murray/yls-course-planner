// A chosen class that is gone, where the data has no map of old and new numbers (lib/moved.js): one class of the same course, with the same professors at the same time, takes its place. Loaded after the first page.
import { inMap, meets } from './format.js';
import { renumber, same } from './moved.js';

const names = (who, D) => who.split(/, (?!(?:Jr|Sr|I{2,3}|IV)\b)/).map((n) => D.named?.get(n) ?? n).sort().join('|');
/** Classes of the coming term that are gone, and that no map explains: {old: new} where exactly one class of today is the same course with the same professors at the same time. entries: the change list, which says who and when a class was. when(m): a time in its words. */
export function standIns(s, D, entries, when) {
  const t = D.next, x = s.sched[t], all = new Set((x?.list ?? []).flatMap((l) => [...l.picks, ...(l.out ?? [])])), out = {}, used = new Map();
  for (const c of all) { if (D.offering.has(`${t}-${c}`)) continue;
    const e = entries.find((y) => y.t === t && String(y.crn) === c && y.kind === 'removed' && y.was), i = e?.was.indexOf('; ') ?? -1, g = x.g?.[c] ?? e?.g; if (i < 0 || !g) continue;
    const who = e.was.slice(0, i), at = e.was.slice(i + 2); if (who === 'not named' || at === 'not stated') continue;
    const fit = D.byTerm.get(t).filter((o) => same(o.g, g, D) && o.prof.length > 0 && names(o.prof.join(', '), D) === names(who, D) && !o.m.some((m) => !m[0]) && when(o.m) === at); if (fit.length !== 1 || all.has(fit[0].crn)) continue;
    out[c] = fit[0].crn; used.set(fit[0].crn, (used.get(fit[0].crn) ?? 0) + 1); }
  return Object.fromEntries(Object.entries(out).filter(([, c]) => used.get(c) === 1));
}
/** Asks the change list about them, when there are any. */
export async function followLost(D, store) {
  const lost = () => (store.get().sched[D.next]?.list ?? []).some((l) => [...l.picks, ...(l.out ?? [])].some((c) => !D.offering.has(`${D.next}-${c}`))); if (!lost()) return;
  const { loadChanges } = await import('./changes.js'), entries = await loadChanges(), when = (m) => (m.length ? meets([...m].sort((a, b) => a[0] - b[0] || a[1] - b[1])) : 'no meeting time');
  const to = standIns(store.get(), D, entries, when); if (Object.keys(to).length) store.rewrite((s) => renumber(s, D, (t, c) => (t === D.next ? inMap(to, c) : null) ?? null));
}
