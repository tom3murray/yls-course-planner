// The filters of the long-term list: what each one asks, and which courses pass it. Pure, apart from what the caller gives.
import { isBlackLetter } from './blackletter.js';
import { bucket, COUNTS, counts, UNITS, inUnits, works, OFF, offOf, keepsFree } from './filters.js';
import { seasonOf, termLabel, units, workWords } from './format.js';
import { startsIn, unitSpan } from './regular.js';
import { lately, record } from './record.js';
import { lastSizes } from './usual.js';
import { sized, sizeOf, sizesOld } from './sizes.js';
import { halfOf } from './planops.js';
import { gradeRecord } from './grading.js';
import { steady } from './requirements.js';

// Several values in one filter widen the list, different filters narrow it.
export const LONG = { when: [], reg: false, dom: [], plan: [], req: [], kind: [], size: [], units: [], work: [], off: [], from: [], until: [], part: '' };
/** The semester that a choice under "When it has run" speaks of. */
export const seasonFor = (v, D) => (v === 'next' ? seasonOf(D.next) : v);
/** A course as it is in one semester: only its fall classes, or only its spring ones. Without a season, the course itself. */
const halves = new WeakMap();
export function inSeason(g, season) {
  if (!season) return g; if (!halves.has(g)) halves.set(g, {}); const h = halves.get(g);
  return (h[season] ??= { ...g, off: g.off.filter((o) => seasonOf(o.t) === season) });
}
/** How many students take a course in a year, the average of its falls and that of its springs, over the last four school years or since its first listing here, but never over less than two. Only a term with numbers counts: one that has none yet, for the site or for this course, says nothing.
 *  "Most taken" goes by this and by nothing else. The required first-year classes, which nobody chooses, do not count. */
export function studentsAYear(g, D) {
  const past = D.terms.map((t) => t.code).filter((t) => t < D.next).filter(sized).slice(-8), began = g.since ?? g.off[0]?.t ?? '', by = new Map();
  for (const o of g.off) if (past.includes(o.t) && !o.req?.includes('first')) { const n = sizeOf(o, D)?.n; by.set(o.t, n == null ? by.get(o.t) ?? null : (by.get(o.t) ?? 0) + n); }
  return Math.round(['fall', 'spring'].reduce((sum, s) => { const l = past.filter((t) => seasonOf(t) === s && by.get(t) !== null), of = Math.max(l.filter((t) => t >= began).length, Math.min(l.length, 2)); return sum + (of ? l.reduce((n, t) => n + (by.get(t) ?? 0), 0) / of : 0); }, 0));
}
export const MANY = 50; // a class year is about 200 students, so one in four takes it at some point
/** The sections of the term a student would go by: the coming one if the course is listed, else the latest. */
export const latestOf = (g) => g.off.filter((o) => o.t === g.off.at(-1).t);
// THE RULE for units and requirements: a course passes by what it usually was, in the last four terms it ran, or by what it was the last time. Where its row does not show that by itself, a line says why it passed.
/** Does it count for a requirement? 'yes', also where it counted in the last two terms it ran (steady in lib/requirements.js, the rule of every other page), 'sometimes' when not every class or section did, 'usually' when it did in most of the last four terms and not in the latest, else ''. */
export const countsFor = (g, k) => {
  if (latestOf(g).some((o) => counts(o, k))) return g.off.every((o) => counts(o, k)) || steady(g, k) ? 'yes' : 'sometimes';
  const ran = [...new Set(g.off.map((o) => o.t))].slice(-4); return ran.filter((t) => g.off.some((o) => o.t === t && counts(o, k))).length * 2 > ran.length ? 'usually' : '';
};
/** What its row says when it did not count each time. '' when it did, or never does. */
export const countsNot = (g, k) => { const v = countsFor(g, k), at = termLabel(g.off.at(-1).t); return v === 'sometimes' ? `Only sometimes counts toward ${COUNTS[k]}. It did in ${at}.` : v === 'usually' ? `Usually counts toward ${COUNTS[k]}, but did not in ${at}.` : ''; };
/** The class that lets a course pass the units asked for, where the units in its row do not: "3 units in Fall 2035". */
export function unitsThen(g, l, D, season) {
  const at = inSeason(g, season), x = at.off.length ? at : g, span = g.yl ? (g.yl.u ? { u: g.yl.u } : g.off.at(-1)) : unitSpan(x, D); /* as the row says it */ if (!span || halfOf(g.id, D) || !l.length || l.some((u) => inUnits(span, u))) return '';
  const o = x.off.findLast((y) => l.some((u) => inUnits(y, u))); return o ? `${units(o)[0].toUpperCase()}${units(o).slice(1)} in ${termLabel(o.t)}`.replace('–', ' to ') : '';
}

/** Its classes of the latest fall and the latest spring: their days and times are what we know of its usual ones. A required first-year class says nothing about the others. */
export const lastMet = (g) => ['fall', 'spring'].flatMap((s) => { const l = inSeason(g, s).off, open = l.filter((o) => !o.req?.includes('first')), use = open.length ? open : l; return use.filter((o) => o.t === use.at(-1).t); });
/** Did one of them keep all these days and hours free? 2 yes, 1 not known because none had a set time, 0 no. */
export const metFree = (g, off) => lastMet(g).reduce((best, o) => Math.max(best, !o.m.length ? 1 : keepsFree(o, off) ? 2 : 0), 0);

// Each filter gives the answers a course fits. With null among them our record does not say it all, so the course might fit another one too.
// r: a row of the list (views/courses.js). c: {D, state, where: course id -> whereInPlan(), domains: course -> its domain types}.
const OF = {
  when: (r, { D }) => [r.terms.has(D.next) && 'next', ...['fall', 'spring'].filter((s) => lately(record(r.g, D)[s]) && startsIn(r.g, s))],
  reg: (r, { D }, s) => [(s ? ['every', 'most'].includes(record(r.g, D)[s].level) : record(r.g, D).regular) ? 'yes' : 'rare'], // with Fall chosen: every or most falls
  plan: (r, c) => { const w = c.where(r.key); return [!w ? 'out' : w.taken ? 'taken' : 'in']; }, // in: in a term, or without one yet
  dom: (r, c) => c.domains?.(r.g) ?? [],
  kind: (r, c) => [isBlackLetter(r.g, c.state).v && 'bl'],
};
// These differ between the fall and the spring class of one course. g: the course, or its classes of the semester that was asked for (inSeason).
const BY_CLASS = {
  req: (g, { D }) => { const o = halfOf(g.id, D); return Object.keys(COUNTS).filter((k) => countsFor(g, k) || (o && countsFor(o, k))); },
  size: (g, { D }) => { const l = ['fall', 'spring'].flatMap((s) => lastSizes(g, s, D)); return l.length ? l.map(bucket) : g.off.at(-1).cap <= 15 ? ['small'] : [null]; },
  units: (g, { D }) => { // a clinic with its fieldwork, as the row says it
    const o = halfOf(g.id, D), [a, b] = [g, o].map((x) => x?.off.at(-1)), l = o && a.u != null && b.u != null ? [{ u: a.u + b.u, u2: (a.u2 ?? a.u) + (b.u2 ?? b.u) }] : [unitSpan(g, D), ...latestOf(g)].filter(Boolean);
    return l.flatMap((x) => (x.u == null ? [null] : UNITS.filter((u) => inUnits(x, u))));
  },
  off: (g) => lastMet(g).flatMap((o) => (o.m.length ? OFF.filter((d) => keepsFree(o, [d])) : [null])),
  cf: (g, { D }, season) => [/cf|some/.test(gradeRecord(g.id, D, { season }).v) && 'cf'], // as its row says it: "credit/fail with Amar" too
  work: (g) => said(g).flatMap((o) => (works(o.ev).length ? works(o.ev) : [null])),
};
/** The same for a row, in words: "exam", "exam or paper" where the student chooses, "exam or paper depends on the class" where one section has the one and another the other. '' when the catalog has never said, or its sections differ in some other way. */
const said = (g) => { const l = latestOf(g); return l.some((o) => o.ev) ? l : [g.off.findLast((o) => o.ev) ?? l[0]]; };
/** All the ways it is finished, as said: ['Exam', 'Paper']. */
export const worksOf = (g) => [...new Set(said(g).map(workWords))];
const was = (g) => { const o = g.off.findLast((x) => workWords(x) !== 'None'); return o && worksOf(g).includes(workWords(o)) ? `${workWords(o).toLowerCase()} in ${termLabel(o.t)}` : ''; };
export const workNow = (g) => { const last = g.off.at(-1); if (last && g.off.filter((o) => o.t === last.t).every((o) => workWords(o) === 'None')) return was(g); /* the latest class lists neither, so an older word stands with its term */ const l = worksOf(g).filter((x) => x !== 'None'); return l.length > 1 && l.every((x) => /^(Exam|Paper|Exam or paper)$/.test(x)) ? 'exam or paper depends on the class' : l.length === 1 ? l[0].toLowerCase() : ''; };
const REST = ['reg', 'plan', 'kind', 'dom', ...Object.keys(BY_CLASS)], KEYS = ['when', ...REST], MINE = ['plan', 'kind']; // these two depend on what the student has done
// Two choices stand in a group with others and narrow it all the same: "Less often" under "When it has run", and "Credit/fail" beside Exam and Paper. Each is a filter of its own here.
const asked = (f, k) => (k === 'reg' ? [f.reg && 'yes', f.when.includes('rare') && 'rare'].filter(Boolean) : k === 'cf' ? f.work.filter((v) => v === 'cf') : k === 'work' ? f.work.filter((v) => v !== 'cf') : k === 'off' ? offOf(f) : f[k]);
/** The semesters that were chosen under "When it has run". */
export const whenOf = (f) => f.when.filter((v) => v !== 'rare');

/** One list of courses and one state of the student. forget(): the student changed something. */
export function longFilters(c) {
  const facts = new Map();
  const of = (r, k, season) => {
    const id = (BY_CLASS[k] || k === 'reg') && season ? k + season : k; let m = facts.get(id); if (!m) facts.set(id, (m = new Map()));
    if (!m.has(r)) { const g = BY_CLASS[k] && inSeason(r.g, season); m.set(r, new Set((g ? (g.off.length ? BY_CLASS[k](g, c, season) : []) : OF[k](r, c, season)).filter((v) => v !== false))); } return m.get(r);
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
