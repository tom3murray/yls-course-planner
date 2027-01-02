// A class under a new number. When YLS posts a list again, its classes can get new course reference numbers, and what a student saved would point at nothing, or at another class.
// D.terms[].moved is {old number: new number} for the classes that are clearly the same (the build finds them). Everything saved by number follows it: schedules, plan, answers on a seat, and links.
// Notes and interests are saved by course, so they need none of this.
import { inMap } from './format.js';

export const same = (a, b, D) => { const id = (g) => D.group.get(g)?.id ?? g; return id(a) === id(b); };
/** The number that a saved one stands for today, or null where it stays. g: the course it was saved as, if known. Where the old number belongs to another class by now, only that proves that it was saved before the change. */
export function nowAt(D, t, crn, g) {
  const to = inMap(D.term.get(t)?.moved, crn), x = to && D.offering.get(`${t}-${to}`), o = D.offering.get(`${t}-${crn}`);
  return !x || x === o || (o && !(g && !same(g, o.g, D) && same(g, x.g, D))) ? null : x.crn;
}
/** Takes a saved state along. Changes s, and returns whether it did. find(t, crn, g): as nowAt. leave(t): a term that stays as it is. A class of the coming schedule goes on the list `moved` of its term, so that the Schedule tab can say so until the student has seen it. */
export function renumber(s, D, find = (t, c, g) => nowAt(D, t, c, g), leave = () => false) {
  const plans = new Set([s.plan, ...(s.plans?.list ?? []).map((p) => p.plan)].filter(Boolean)); let n = 0;
  for (const t of new Set([...Object.keys(s.sched), ...Object.keys(s.bids), ...[...plans].flatMap(Object.keys)])) {
    if (leave(t)) continue; const x = s.sched[t], b = s.bids[t], to = new Map(), at = (c) => to.get(String(c)) ?? c, list = (l) => [...new Set(l.map(at))], maps = (o) => (o && typeof o === 'object' ? o : {}), marks = ['status', 'swap', 'order', 'done', 'skip'];
    const keys = (o) => { const out = {}; for (const [k, v] of Object.entries(o)) if (!to.has(k)) out[k] = v; for (const [k, v] of Object.entries(o)) if (to.has(k)) out[to.get(k)] ??= v; return out; }; // all at once: two classes may have changed places
    for (const c of new Set([...(x?.list ?? []).flatMap((l) => [l.picks, l.out ?? [], l.paper ?? [], Object.entries(maps(l.backup)).flat()].flat()), ...Object.keys(maps(x?.g)), ...marks.flatMap((k) => Object.keys(maps(b?.[k]))), ...Object.values(maps(b?.swap))].map(String))) { const y = find(t, c, x?.other?.[c] ?? x?.g?.[c]); if (y) to.set(c, y); }
    if (to.size) { n++; if (x) {
      const had = new Set(x.list.flatMap((l) => l.picks)); if (t === D.next) { const news = [...had].filter((c) => to.has(c)).map(at); if (news.length) x.moved = [...new Set([...(x.moved ?? []).map(at), ...news])]; }
      for (const l of x.list) { l.picks = list(l.picks); for (const k of ['out', 'paper']) if (l[k]) l[k] = list(l[k]); if (l.backup) l.backup = Object.fromEntries(Object.entries(keys(l.backup)).map(([a, c]) => [a, at(c)])); }
      if (x.g) { const g = { ...x.g }; for (const c of to.keys()) if (x.other?.[c]) { g[c] = x.other[c]; delete x.other[c]; } x.g = keys(g); } if (x.auto) x.auto = list(x.auto);
    } if (b) for (const k of marks) if (b[k] && typeof b[k] === 'object') b[k] = k === 'swap' ? Object.fromEntries(Object.entries(keys(b[k])).map(([a, c]) => [a, at(c)])) : keys(b[k]); }
    for (const p of plans) if (renumbered(p, t, D, find)) n++;
  }
  return n > 0;
}
/** The same for the entries of one term of a plan, which name their course themselves. */
export function renumbered(p, t, D, find = (x, c, g) => nowAt(D, x, c, g)) {
  let n = 0; if (p[t]) p[t] = p[t].map((e) => { const c = e.crn && find(t, String(e.crn), e.g); if (!c) return e; n++; return { ...e, crn: c, g: D.offering.get(`${t}-${c}`).g }; }); return n > 0;
}
/** The classes of a schedule in a link: its numbers, and what it says by number. -> the link's data as it reads today. */
export function relink(data, D) {
  const at = (c) => nowAt(D, data.term, c, data.ids?.[c]) ?? c, keys = (o) => o && Object.fromEntries(Object.entries(o).map(([c, v]) => [at(c), v]));
  return { ...data, crns: [...new Set(data.crns.map(at))], ...(data.units && { units: keys(data.units) }), ...(data.paper && { paper: data.paper.map(at) }), ...(data.ids && { ids: keys(data.ids) }) };
}
/** What the Schedule tab says once of classes under a new number, or ''. */
export function movedLine(s, D) {
  const l = (s.sched[D.next]?.moved ?? []).filter((c) => s.sched[D.next].list.some((x) => x.picks.includes(c))).map((c) => D.offering.get(`${D.next}-${c}`)).filter(Boolean); if (!l.length) return '';
  const t = [...new Set(l.map((o) => o.title))]; return l.length === 1 ? `${t[0]} has a new number at YLS, CRN ${l[0].crn}. Your schedule has it.` : `${l.length} of your classes have new numbers at YLS, among them ${t[0]}. Your schedule has them.`;
}
