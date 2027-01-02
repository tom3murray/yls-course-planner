// Schedule engine: meeting clashes, exam issues and totals. Pure functions, no DOM.
import { date, time } from './format.js';
/** What a term may hold, in units: the numbers of the degree rules, which lib/degree.js puts here for the class of the student. It stands here because the first screen does without that file. */
export const RANGE = { min: 12, max: 16 };

const meetings = (o) => o.m ?? [];
const sameTerm = (a, b) => !a.t || !b.t || a.t === b.t;
// Touching (one ends at the minute the other starts) is not a clash.
const overlaps = (a, b) => a[0] === b[0] && a[1] < b[2] && b[1] < a[2];

export const clashesWith = (o, list) => list.filter((x) => x.id !== o.id && sameTerm(o, x) && meetings(x).some((a) => meetings(o).some((b) => overlaps(a, b))));
export const conflicts = (list) => list.flatMap((a, i) => clashesWith(a, list.slice(i + 1)).map((b) => [a, b]));

export const hasExam = (o) => !!(o.ex || o.exu || /exam/i.test(o.ev ?? '')); // what a schedule is finished with is counted in lib/exams.js
// THE ONE LIST of exam kinds in the catalog, each with its words there. Scheduled: SE, BS, US, SR (remote). EBB is the exam software.
// Self-scheduled windows: SS, RS, SB, SU (the student picks when, so they never clash).
// SD is a one-day exam and OR an oral exam: a known day but no fixed hour.
const KINDS = { SE: 'Scheduled', BS: 'Scheduled EBB Blocked', US: 'Scheduled EBB Unblocked', SR: 'Scheduled Remote', SS: 'Self-Scheduled', RS: 'Self-Scheduled Remote', SB: 'Self-Scheduled EBB Blocked', SU: 'Self-Scheduled EBB Unblocked', SD: 'Scheduled One-Day', OR: 'Oral Exam' };
const bare = (s) => s.toLowerCase().replace(/[^a-z\d]/g, ''), WORDS = new Map(Object.entries(KINDS).flatMap(([k, w]) => [[bare(w), k], [bare(k), k]]));
/** The kind of an exam {k: code, d: words}: one of the list, '' when the catalog names none, null when it names one we do not know. The words decide, and the code only where there are none. */
export const kindOf = ({ k = '', d = '' }) => (d ? WORDS.get(bare(d)) ?? null : !k ? '' : Object.hasOwn(KINDS, k) ? k : null);
const kindIn = (o) => kindOf(o.ex ?? { d: o.exu });
/** Yale's own words for a kind we do not know: nothing is claimed about it. '' for the others. */
export const oddKind = (o) => (kindIn(o) === null && (o.ex?.d ?? o.exu) ? `listed as “${o.ex?.d ?? o.exu}”` : '');
export const choosesDay = (o) => WINDOW.has(kindIn(o)), isRemote = (o) => ['SR', 'RS'].includes(kindIn(o)), isOral = (o) => kindIn(o) === 'OR';
/** What to say beside the date of an exam. */
export const examSays = (o) => (o.ex && choosesDay(o) ? ', you choose the day' : '') + (oddKind(o) && `, ${oddKind(o)}`);
const WINDOW = new Set(['SS', 'RS', 'SB', 'SU']);
const UNTIMED = new Set([...WINDOW, 'SD', 'OR']); // an hour given for these is no fixed start. Every other kind has one, also a kind in new words
/** THE ONE LIST of a class's exams, earliest first, each in the form of `ex`. The data keeps the last one in `ex` and those before it in `ex.also`, as [day, minute, the rest]: nothing else reads `also`. */
export const examsOf = ({ ex: e }) => (e ? [...(e.also ?? []).map(([s, at, rest]) => ({ s, ...(at && { at }), ...rest })), e] : []);
/** May this exam be on another day than its first? Then it is no fixed date: the student chooses, or the catalog gives a span and no kind we know. */
export const anyDay = (e) => WINDOW.has(kindOf(e)) || (!kindOf(e) && !!e.e);
const DEFAULT_MINUTES = 180; // used when the catalog gives no length

const dayNumber = (iso) => Math.round(Date.parse(iso.slice(0, 10) + 'T00:00:00Z') / 864e5);
const span = (e) => (!UNTIMED.has(kindOf(e) ?? e.k) && !anyDay(e) && e.at >= 300 ? [e.at, e.at + (e.h ? e.h * 60 : DEFAULT_MINUTES)] : null);

/** Every exam with a date, as they happen: a class stands here once for each of its exams. */
export function examList(list) {
  return list.flatMap((o) => examsOf(o).filter((e) => e.s).map((e) => ({ o, e, date: e.s, at: span(e)?.[0] ?? null, window: anyDay(e) }))).sort((a, b) => a.date.localeCompare(b.date) || (a.at ?? 1e4) - (b.at ?? 1e4) || a.o.title.localeCompare(b.o.title));
}

/** Does the student sit the exam? Not in a class where they write the paper in its place. paper: those classes, by number (paperOf in lib/exams.js). One that gives no such choice any more has its exam. */
const sits = (paper) => (o) => !(paper?.includes(o.crn) && /paper option/i.test(o.ev ?? ''));
/** on: the day of the (first) exam. Two classes are here once for each pair of their exams. */
export function examIssues(list, paper) {
  const fixed = examList(list.filter(sits(paper))).filter((x) => !x.window), out = [];
  for (let i = 0; i < fixed.length; i++) for (let j = i + 1; j < fixed.length; j++) {
    const x = fixed[i], y = fixed[j], a = x.o, b = y.o;
    if (a.id === b.id || !sameTerm(a, b)) continue;
    const gap = dayNumber(y.date) - dayNumber(x.date);
    const p = span(x.e), q = span(y.e), on = x.date;
    if (gap === 0 && p && q && p[0] < q[1] && q[0] < p[1]) out.push({ k: 'overlap', a, b, on, text: `The exams for ${a.title} and ${b.title} overlap on ${date(x.date)}${x.at === y.at ? ' at ' + time(x.at) : ''}.` });
    else if (gap === 0) out.push({ k: 'sameday', a, b, on, text: `${a.title} and ${b.title} both have exams on ${date(x.date)}.` });
    else if (gap === 1) out.push({ k: 'backtoback', a, b, on, text: `${a.title} and ${b.title} have exams on back-to-back days (${date(x.date)} and ${date(y.date)}).` });
  }
  return out;
}

const far = (iso) => date(iso, { month: 'long', day: 'numeric' });
/** One sentence for two classes, whether they clash in class, in an exam or in both: [{a, b, text}]. say: a class -> its name. Two sections of one course are left out. paper: as for examIssues. */
export function clashPairs(list, say, paper) {
  const by = new Map(), of = (a, b) => { const k = [a.id, b.id].sort().join(), x = by.get(k) ?? { a, b, on: [] }; by.set(k, x); return x; };
  for (const [a, b] of conflicts(list)) if (a.g !== b.g) of(a, b).meet = true;
  for (const { k, a, b, on } of examIssues(list, paper)) if (k === 'overlap' && a.g !== b.g) of(a, b).on.push(far(on));
  return [...by.values()].map(({ a, b, meet, on }) => { const days = on.join(' and '); return { a, b, text: `${say(a)} and ${say(b)} ${!days ? 'meet at the same time' : meet ? `clash, in class and in the ${days} exam${on.length > 1 ? 's' : ''}` : `have exams at the same time on ${days}`}.` }; });
}
/** Exams on one day or on days in a row, in words. Exams whose day the student chooses, or that have no date yet, are left out. */
export function examDays(list, paper) {
  list = list.filter(sits(paper)); const by = new Map(), hit = new Set(examIssues(list).filter((x) => x.k === 'overlap').map((x) => x.on.slice(0, 10))), out = [];
  for (const x of examList(list)) if (!x.window) { const k = x.date.slice(0, 10); by.set(k, (by.get(k) ?? 0) + 1); }
  for (const [k, c] of by) if (c > 1) out.push(hit.has(k) ? `Exams at the same time on ${far(k)}` : `Exams on the same day, ${far(k)}`);
  let run = []; for (const k of [...by.keys(), null]) {
    if (k && run.length && dayNumber(k) - dayNumber(run.at(-1)) === 1) { run.push(k); continue; }
    if (run.length > 1) out.push(run.length === 2 ? `Exams on consecutive days, ${far(run[0])} and ${far(run[1])}` : `Exams on ${run.length} days in a row, ${far(run[0])} to ${far(run.at(-1))}`);
    run = [k];
  }
  return out;
}

// Classes with the units the student chose for them, where the catalog gives a range. entries: state.plan[term]. marks: state.bids[term]?.status, so that totals() knows which are waitlisted.
export const withUnits = (list, entries, marks) => list.map((o) => { const u = o.u2 && entries?.find((e) => e.crn === o.crn)?.u, x = u ? { ...o, u, u2: undefined } : o; return marks?.[o.crn] === 'wait' ? { ...x, wait: true } : x; });
/** entries: the plan's entries of the term, whose own work (supervised research, a journal) also takes units, as in My plan. */
export function totals(list, entries) {
  const own = (entries ?? []).reduce((k, e) => k + (e.g ? 0 : +e.u || 0), 0);
  let lo = own, hi = own, waitLo = 0, waitHi = 0, open = 0; const days = new Set();
  for (const o of list) {
    lo += o.u ?? 0; hi += o.u2 ?? o.u ?? 0; if (o.wait) { waitLo += o.u ?? 0; waitHi += o.u2 ?? o.u ?? 0; } if (o.u2) open++; // open: how many units is still to be chosen
    for (const m of meetings(o)) days.add(m[0]);
  }
  const tied = (o) => /fieldwork/i.test(o.title ?? '') && o.pair?.length === 1 && list.some((x) => x.t === o.t && x.crn === o.pair[0] && x.pair?.length === 1 && x.pair[0] === o.crn); // the fieldwork of a clinic whose seminar is there: one class, as in the lists
  return { lo, hi, waitLo, waitHi, open, own, unsaid: list.filter((o) => o.u == null).length, count: list.filter((o) => !tied(o)).length, days };
}

// Weekdays (1 = Monday) with no class meeting.
export function freeDays(list) {
  const { days } = totals(list);
  return [1, 2, 3, 4, 5].filter((d) => !days.has(d));
}

export const n = (x, w) => `${x} ${w}${x === 1 ? '' : /(sh|ch|s)$/.test(w) ? 'es' : 's'}`;
/** The one sentence for a class on a schedule that is not in the list, on Schedule and in My plan. fresh: newest() of lib/uptodate.js, what the server lists at this moment, as an open page may be old. */
/* the number, because another class of the course may well be listed */
export const lostLine = (crn, title, fresh) => (fresh?.has(crn) === false ? `${title.endsWith(crn) ? title : `${title} (CRN ${crn})`} is no longer in the YLS catalog.` : `${fresh?.get(crn) ?? title} is not in the list on this page, which may be old.`);
/** What such a class was called: its course, which the store keeps beside the number. */
export const lostTitle = (crn, t, s, D) => D.group.get(s.sched[t]?.g?.[crn] ?? s.plan[t]?.find((e) => e.crn === crn)?.g)?.title ?? `Class ${crn}`;
/** ", 3 of them waitlisted", right after a number of units. '' when every class is sure. */
export const waitWords = ({ lo, hi, waitLo, waitHi }) => (!waitHi ? '' : waitLo === lo && waitHi === hi ? ', all waitlisted' : `, ${waitLo === waitHi ? waitLo : `${waitLo} to ${waitHi}`} of them waitlisted`);
/** The units of a schedule in words. What the catalog does not state is not counted, and said. */
export const unitSum = ({ lo, hi, unsaid }) => (lo === hi ? n(lo, 'unit') : `${lo} to ${hi} units`) + (unsaid ? ` and ${unsaid === 1 ? 'a class' : `${unsaid} classes`} with units not stated` : '');
/** -> [total, what is worth knowing about it]. A term needs RANGE.min to RANGE.max units. */
export function unitLine(t) {
  const { lo, hi, count, open, own } = t, { min, max } = RANGE, wait = waitWords(t);
  if (!count && !own) return ['No classes yet', ''];
  const total = unitSum(t);
  return [total, (hi < min ? ` of at least ${min}${wait}` : lo > max ? `${wait}, over the maximum of ${max}` : lo === max ? `${wait}, the maximum` : hi > max ? `${wait}, maximum ${max}` : wait || ` in ${n(count, 'class')}${own ? ' and other work' : ''}`) + (open ? `. Choose units for ${n(open, 'class')}` : '')];
}
