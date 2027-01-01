// The filters of the long-term list: what each one asks, and which courses pass it. Pure, apart from what the caller gives.
import { isBlackLetter } from './blackletter.js';
import { bucket, COUNTS, counts, UNITS, inUnits, works, OFF, offOf, keepsFree } from './filters.js';
import { seasonOf, termLabel, workWords } from './format.js';
import { expectedIn, regularity, startsIn } from './regular.js';
import { recentSizes } from './usual.js';
import { sizeOf, sizesEnd, sizesOld } from './sizes.js';
import { halfOf } from './planops.js';
import { gradeRecord } from './grading.js';

// Several values in one filter widen the list, different filters narrow it.
export const LONG = { when: [], reg: false, dom: [], plan: [], req: [], kind: [], size: [], units: [], work: [], off: [], from: [], until: [], part: '' };
/** The semester that a choice under "When to expect it" speaks of. */
export const seasonFor = (v, D) => (v === 'next' ? seasonOf(D.next) : v);
/** A course as it is in one semester: only its fall classes, or only its spring ones. Without a season, the course itself. */
const halves = new WeakMap();
export function inSeason(g, season) {
  if (!season) return g; if (!halves.has(g)) halves.set(g, {}); const h = halves.get(g);
  return (h[season] ??= { ...g, off: g.off.filter((o) => seasonOf(o.t) === season) });
}
/** THE RULE for the size filter: how large a course regularly is in one semester, 'fall' or 'spring'. Of its classes in the last four of those semesters it ran, in order of size, the middle one; of two in the
 *  middle the smaller. So at least half of them were this large or larger, and one unusual year decides nothing. null when we know none. Each semester is judged by itself, and never the two together:
 *  a course passes when one of its semesters does, or, with a semester ticked, when that one does. */
export function typicalSize(g, season, D) { if (sizesOld(D)) return null; const l = recentSizes(inSeason(g, season), D).map((x) => x.n).sort((a, b) => a - b); return l[(l.length - 1) >> 1] ?? null; }
/** How many students take a course in a year, on average over the terms whose sizes we have: everyone in its past classes, divided by the school years. "Most taken" goes by this and by nothing else. The required first-year classes,
 *  which nobody chooses, do not count. */
export function studentsAYear(g, D) { const past = D.terms.filter((t) => t.code <= sizesEnd(D)), years = past.length / 2; return years ? Math.round(g.off.reduce((n, o) => n + (o.t < D.next && !o.req?.includes('first') ? sizeOf(o, D)?.n ?? 0 : 0), 0) / years) : 0; }
export const MANY = 50; // a class year is about 200 students, so one in four takes it at some point
/** The sections of the term a student would go by: the coming one if the course is listed, else the latest. */
export const latestOf = (g) => g.off.filter((o) => o.t === g.off.at(-1).t);
/** Does it count for a requirement? 'yes', 'sometimes' when not every past class or section did, '' when it does not in the term one would go by. */
export const countsFor = (g, k) => (!latestOf(g).some((o) => counts(o, k)) ? '' : g.off.every((o) => counts(o, k)) ? 'yes' : 'sometimes');

/** Its classes of the latest fall and the latest spring: their days and times are what we know of its usual ones. A required first-year class says nothing about the others. */
export const lastMet = (g) => ['fall', 'spring'].flatMap((s) => { const l = inSeason(g, s).off, open = l.filter((o) => !o.req?.includes('first')), use = open.length ? open : l; return use.filter((o) => o.t === use.at(-1).t); });
/** Did one of them keep all these days and hours free? 2 yes, 1 not known because none had a set time, 0 no. */
export const metFree = (g, off) => lastMet(g).reduce((best, o) => Math.max(best, !o.m.length ? 1 : keepsFree(o, off) ? 2 : 0), 0);

// Each filter gives the answers a course fits. With null among them our record does not say it all, so the course might fit another one too.
// r: a row of the list (views/courses.js). c: {D, state, where: course id -> whereInPlan(), domains: course -> its domain types}.
const OF = {
  when: (r, { D }) => [r.terms.has(D.next) && 'next', ...['fall', 'spring'].filter((s) => expectedIn(r.g, s) && startsIn(r.g, s))],
  reg: (r, { D }) => [regularity(r.g, D).regular ? 'yes' : 'rare'],
  plan: (r, c) => { const w = c.where(r.key); return [!w ? 'out' : w.taken ? 'taken' : 'in']; }, // in: in a term, or without one yet
  dom: (r, c) => c.domains?.(r.g) ?? [],
  kind: (r, c) => [isBlackLetter(r.g, c.state).v && 'bl'],
};
// These differ between the fall and the spring class of one course. g: the course, or its classes of the semester that was asked for (inSeason).
const BY_CLASS = {
  req: (g, { D }) => { const o = halfOf(g.id, D); return Object.keys(COUNTS).filter((k) => countsFor(g, k) || (o && countsFor(o, k))); },
  size: (g, { D }) => { const l = ['fall', 'spring'].map((s) => typicalSize(g, s, D)).filter((n) => n != null); return l.length ? l.map(bucket) : g.off.at(-1).cap <= 15 ? ['small'] : [null]; },
  units: (g, { D }) => { // a clinic with its fieldwork, as the row says it
    const o = halfOf(g.id, D), [a, b] = [g, o].map((x) => x?.off.at(-1)), l = o && a.u != null && b.u != null ? [{ u: a.u + b.u, u2: (a.u2 ?? a.u) + (b.u2 ?? b.u) }] : latestOf(g);
    return l.flatMap((x) => (x.u == null ? [null] : UNITS.filter((u) => inUnits(x, u))));
  },
  off: (g) => lastMet(g).flatMap((o) => (o.m.length ? OFF.filter((d) => keepsFree(o, [d])) : [null])),
  cf: (g, { D }, season) => [/cf|some/.test(gradeRecord(g.id, D, { season }).v) && 'cf'], // as its row says it: "credit/fail with Amar" too
  work: (g) => said(g).flatMap((o) => (o.ev ? works(o.ev) : [null])),
};
/** The same for a row, in words: "exam", "exam or paper". '' when the catalog has never said, or its sections differ in some other way. */
const said = (g) => { const l = latestOf(g); return l.some((o) => o.ev) ? l : [g.off.findLast((o) => o.ev) ?? l[0]]; };
/** All the ways it is finished, as said: ['Exam', 'Paper']. */
export const worksOf = (g) => [...new Set(said(g).map(workWords))];
const was = (g) => { const o = g.off.findLast((x) => workWords(x) !== 'None'); return o && worksOf(g).includes(workWords(o)) ? `${workWords(o).toLowerCase()} in ${termLabel(o.t)}` : ''; };
export const workNow = (g) => { const last = g.off.at(-1); if (last && g.off.filter((o) => o.t === last.t).every((o) => workWords(o) === 'None')) return was(g); /* the latest class lists neither, so an older word stands with its term */ const l = worksOf(g).filter((x) => x !== 'None'); return l.length > 1 && l.every((x) => /^(Exam|Paper|Exam or paper)$/.test(x)) ? 'exam or paper' : l.length === 1 ? l[0].toLowerCase() : ''; };
const REST = ['reg', 'plan', 'kind', 'dom', ...Object.keys(BY_CLASS)], KEYS = ['when', ...REST], MINE = ['plan', 'kind']; // these two depend on what the student has done
// Two choices stand in a group with others and narrow it all the same: "Not offered regularly" under "When to expect it", and "Credit/fail" beside Exam and Paper. Each is a filter of its own here.
const asked = (f, k) => (k === 'reg' ? [f.reg && 'yes', f.when.includes('rare') && 'rare'].filter(Boolean) : k === 'cf' ? f.work.filter((v) => v === 'cf') : k === 'work' ? f.work.filter((v) => v !== 'cf') : k === 'off' ? offOf(f) : f[k]);
/** The semesters that were chosen under "When to expect it". */
export const whenOf = (f) => f.when.filter((v) => v !== 'rare');

/** One list of courses and one state of the student. forget(): the student changed something. */
export function longFilters(c) {
  const facts = new Map();
  const of = (r, k, season) => {
    const id = BY_CLASS[k] && season ? k + season : k; let m = facts.get(id); if (!m) facts.set(id, (m = new Map()));
    if (!m.has(r)) { const g = BY_CLASS[k] && inSeason(r.g, season); m.set(r, new Set((g ? (g.off.length ? BY_CLASS[k](g, c, season) : []) : OF[k](r, c)).filter((v) => v !== false))); } return m.get(r);
  };
  // Does a course pass one filter? 2 yes, 1 our record does not say, 0 no. Any value will do, but one class has to keep every chosen day and hour free.
  const passes = (r, k, l, s) => { const v = of(r, k, s); return k === 'off' ? metFree(inSeason(r.g, s), l) : l.some((x) => v.has(x)) ? 2 : +v.has(null); };
  // First-term courses are assigned, not chosen: they show in a search, and among the student's own.
  const shown = (r, plan, all) => all || !r.first || plan.some((v) => v !== 'out' && of(r, 'plan').has(v));
  const narrowed = (f) => REST.map((k) => [k, asked(f, k)]).filter(([, l]) => l.length);
  // The semesters to judge a course by. With Fall and Spring both ticked it has to fit as a whole in one of them; with neither, all its classes count.
  const sides = (r, when) => (when.length ? when.filter((v) => of(r, 'when').has(v)).map((v) => seasonFor(v, c.D)) : [undefined]);
  return {
    forget() { for (const k of MINE) facts.delete(k); },
    /** {yes, maybe}. maybe: nothing rules the course out, but the record does not answer every filter. */
    pick(rows, f, all = false) {
      const on = narrowed(f), yes = [], maybe = [];
      for (const r of rows) {
        if (!shown(r, f.plan, all)) continue; let best = 0;
        for (const s of sides(r, whenOf(f))) {
          let fit = 2; for (const [k, l] of on) { fit = Math.min(fit, passes(r, k, l, s)); if (!fit) break; }
          best = Math.max(best, fit);
        }
        if (best) (best === 2 ? yes : maybe).push(r);
      }
      return { yes, maybe };
    },
    /** How many courses each choice has by itself, with the other filters as they are: {plan: {in: 9}, ...}. */
    tally(rows, f, all = false) {
      const on = narrowed(f), n = Object.fromEntries(KEYS.map((k) => [k, {}])), misses = (r, s) => on.filter(([k, l]) => passes(r, k, l, s) < 2).map(([k]) => k);
      for (const r of rows) {
        const got = new Set();
        for (const s of sides(r, whenOf(f))) { const miss = misses(r, s); if (miss.length < 2) for (const k of miss.length ? miss : REST) for (const v of of(r, k, s)) if (v && shown(r, k === 'plan' ? [v] : f.plan, all)) got.add(k + ' ' + v); }
        if (shown(r, f.plan, all)) for (const v of of(r, 'when')) if (!misses(r, seasonFor(v, c.D)).length) got.add('when ' + v);
        for (const x of got) { const [k, v] = x.split(' '); n[k][v] = (n[k][v] ?? 0) + 1; }
      }
      n.when.rare = n.reg.rare; n.work.cf = n.cf.cf; return n;
    },
  };
}
