// The filters of the long-term list: what each one asks, and which courses pass it. Pure, apart from what the caller gives.
import { isBlackLetter } from './blackletter.js';
import { bucket, COUNTS, counts, isClinic, UNITS, inUnits, works } from './filters.js';
import { regularity } from './regular.js';
import { recentSizes } from './usual.js';

// Several values in one filter widen the list, different filters narrow it. One value of `when` narrows by itself: 'reg', only what is offered regularly.
export const LONG = { when: [], plan: [], req: [], kind: [], size: [], units: [], work: [] };
/** The sections of the term a student would go by: the coming one if the course is listed, else the latest. */
export const latestOf = (g) => g.off.filter((o) => o.t === g.off.at(-1).t);
/** Does it count for a requirement? 'yes', 'sometimes' when not every past class or section did, '' when it does not in the term one would go by. */
export const countsFor = (g, k) => (!latestOf(g).some((o) => counts(o, k)) ? '' : g.off.every((o) => counts(o, k)) ? 'yes' : 'sometimes');

// Each filter gives the answers a course fits. With null among them our record does not say it all, so the course might fit another one too.
// r: a row of the list (views/courses.js). c: {D, state, where: course id -> whereInPlan()}.
const OF = {
  when: (r, { D }) => { const s = r.gone ? '' : regularity(r.g, D).season; return [r.terms.has(D.next) && 'next', ['fall', 'either'].includes(s) && 'fall', ['spring', 'either'].includes(s) && 'spring']; },
  often: (r, { D }) => [!r.gone && regularity(r.g, D).regular && 'reg'],
  plan: (r, c) => { const w = c.where(r.key); return [!w ? 'out' : w.taken ? 'taken' : 'in']; }, // in: in a term, or without one yet
  req: (r) => (r.gone ? [null] : Object.keys(COUNTS).filter((k) => countsFor(r.g, k))),
  kind: (r, c) => [isBlackLetter(r.g, c.state).v && 'bl', isClinic(r.latest) && 'clinic', (/^reading group/i.test(r.g.title) || r.latest.req?.includes('rg')) && 'rg'],
  size: (r, { D }) => { const l = r.gone ? [] : recentSizes(r.g, D); return l.length ? l.map((x) => bucket(x.n)) : r.latest.cap <= 15 ? ['small'] : [null]; },
  units: (r) => latestOf(r.g).flatMap((o) => (o.u == null ? [null] : UNITS.filter((u) => inUnits(o, u)))),
  work: (r) => { const l = latestOf(r.g), said = l.some((o) => o.ev) ? l : [r.saysWork]; return said.flatMap((o) => (o.ev ? works(o.ev) : [null])); },
};
const KEYS = Object.keys(OF), MINE = ['plan', 'kind']; // these two depend on what the student has done
const asked = (f, k) => (k === 'often' ? f.when.filter((v) => v === 'reg') : k === 'when' ? f.when.filter((v) => v !== 'reg') : f[k]);

/** One list of courses and one state of the student. forget(): the student changed something. */
export function longFilters(c) {
  const facts = new Map(), of = (r, k) => { let m = facts.get(k); if (!m) facts.set(k, (m = new Map())); if (!m.has(r)) m.set(r, new Set(OF[k](r, c).filter((v) => v !== false))); return m.get(r); };
  // First-term courses are assigned, not chosen: they show in a search, and among the student's own.
  const shown = (r, plan, all) => all || !r.first || plan.some((v) => v !== 'out' && of(r, 'plan').has(v));
  return {
    forget() { for (const k of MINE) facts.delete(k); },
    /** {yes, maybe}. maybe: nothing rules the course out, but the record does not answer every filter. */
    pick(rows, f, all = false) {
      const on = KEYS.map((k) => [k, asked(f, k)]).filter(([, l]) => l.length), yes = [], maybe = [];
      for (const r of rows) {
        if (!shown(r, f.plan, all)) continue; let sure = true, out = false;
        for (const [k, l] of on) { const v = of(r, k); if (l.some((x) => v.has(x))) continue; if (v.has(null)) sure = false; else { out = true; break; } }
        if (!out) (sure ? yes : maybe).push(r);
      }
      return { yes, maybe };
    },
    /** How many courses each choice has by itself, with the other filters as they are: {plan: {in: 9}, ...}. */
    tally(rows, f, all = false) {
      const on = KEYS.map((k) => [k, asked(f, k)]).filter(([, l]) => l.length), n = Object.fromEntries(KEYS.map((k) => [k, {}]));
      for (const r of rows) {
        const miss = on.filter(([k, l]) => !l.some((x) => of(r, k).has(x))).map(([k]) => k); if (miss.length > 1) continue;
        for (const k of miss.length ? miss : KEYS) for (const v of of(r, k)) if (v && shown(r, k === 'plan' ? [v] : f.plan, all)) n[k][v] = (n[k][v] ?? 0) + 1;
      }
      const { often, ...rest } = n; Object.assign(rest.when, often); return rest;
    },
  };
}
