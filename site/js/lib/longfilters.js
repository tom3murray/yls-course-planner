// The filters of the long-term list: what each one asks, and which courses pass it. Pure, apart from what the caller gives.
import { isBlackLetter } from './blackletter.js';
import { COUNTS, counts, UNITS, inUnits, works } from './filters.js';
import { usualSize } from './usual.js';

export const LONG = { plan: '', req: '', when: '', kind: '', size: '', units: '', work: '', since: '' };
const LIKELY = 0.5; // the same line as the word "Likely" in the list
export const bucket = (n) => (n <= 15 ? 'small' : n <= 40 ? 'mid' : n <= 80 ? 'large' : 'huge');

// Each filter gives the answers a course fits, or null when our record does not say. r: a row of the list (views/courses.js).
// c: {D, state, falls, where: course id -> whereInPlan()}.
const OF = {
  plan: (r, c) => { const w = c.where(r.key); return [!w ? 'out' : w.room ? 'room' : 'in']; },
  req: (r) => (r.gone ? null : Object.keys(COUNTS).filter((k) => r.g.off.some((o) => counts(o, k)))), // printed bulletins do not say
  when: (r, { D }) => [r.terms.has(D.next) && 'next', r.g.fc?.fall >= LIKELY && 'fall', r.g.fc?.spring >= LIKELY && 'spring'],
  kind: (r, c) => [isBlackLetter(r.g, c.state).v && 'bl', (r.gone ? /\bclinic\b/i.test(r.g.title) : r.latest.en === 'clinic') && 'clinic', (/^reading group/i.test(r.g.title) || r.latest.req.includes('rg')) && 'rg'],
  size: (r, { D }) => { const n = r.gone ? null : usualSize(r.g, D); return n != null ? [bucket(n)] : r.latest.cap <= 15 ? ['small'] : null; },
  units: (r) => (r.latest.u == null ? null : UNITS.filter((u) => inUnits(r.latest, u)).map(String)),
  work: (r) => (r.gone && !r.saysWork.ev ? null : works(r.saysWork.ev)),
  since: (r, c) => c.falls.filter((t) => t <= r.latest.t),
};
const KEYS = Object.keys(OF), MINE = ['plan', 'kind']; // these two depend on what the student has done

/** One list of courses and one state of the student. forget(): the student changed something. */
export function longFilters(c) {
  const facts = new Map(), of = (r, k) => { let m = facts.get(k); if (!m) facts.set(k, (m = new Map())); if (!m.has(r)) m.set(r, OF[k](r, c)); return m.get(r); };
  // First-term courses are assigned, not chosen: they show in a search, and among the student's own.
  const shown = (r, f, all) => all || !r.first || f.plan === 'in';
  return {
    forget() { for (const k of MINE) facts.delete(k); },
    /** {yes, maybe}. maybe: nothing rules the course out, but the record does not answer every filter. */
    pick(rows, f, all = false) {
      const on = KEYS.filter((k) => f[k]), yes = [], maybe = [];
      for (const r of rows) {
        if (!shown(r, f, all)) continue; let sure = true, out = false;
        for (const k of on) { const v = of(r, k); if (!v) sure = false; else if (!v.includes(f[k])) { out = true; break; } }
        if (!out) (sure ? yes : maybe).push(r);
      }
      return { yes, maybe };
    },
    /** How many courses each choice would leave with the other filters as they are: {plan: {in: 9}, ...}. */
    tally(rows, f, all = false) {
      const on = KEYS.filter((k) => f[k]), n = Object.fromEntries(KEYS.map((k) => [k, {}]));
      for (const r of rows) {
        const miss = on.filter((k) => !of(r, k)?.includes(f[k])); if (miss.length > 1) continue;
        for (const k of miss.length ? miss : KEYS) for (const v of of(r, k) ?? []) if (v && shown(r, { ...f, [k]: v }, all)) n[k][v] = (n[k][v] ?? 0) + 1;
      }
      return n;
    },
  };
}
