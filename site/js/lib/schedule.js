// Schedule engine: meeting clashes, exam issues and totals. Pure functions, no DOM.
import { date, time } from './format.js';

const meetings = (o) => o.m ?? [];
const sameTerm = (a, b) => !a.t || !b.t || a.t === b.t;
// Touching (one ends at the minute the other starts) is not a clash.
const overlaps = (a, b) => a[0] === b[0] && a[1] < b[2] && b[1] < a[2];

export const clashesWith = (o, list) => list.filter((x) => x.id !== o.id && sameTerm(o, x) && meetings(x).some((a) => meetings(o).some((b) => overlaps(a, b))));
export const conflicts = (list) => list.flatMap((a, i) => clashesWith(a, list.slice(i + 1)).map((b) => [a, b]));

// Exam kinds in the catalog. Scheduled: SE, BS (EBB blocked), US (EBB unblocked), SR (remote).
// Self-scheduled windows: SS, RS, SB, SU (the student picks when, so they never clash).
// SD is a one-day exam and OR an oral exam: a known day but no fixed hour.
const WINDOW = new Set(['SS', 'RS', 'SB', 'SU']);
const TIMED = new Set(['SE', 'BS', 'US', 'SR']);
const DEFAULT_MINUTES = 180; // used when the catalog gives no length

const dayNumber = (iso) => Math.round(Date.parse(iso.slice(0, 10) + 'T00:00:00Z') / 864e5);
const span = (e) => (TIMED.has(e.k) && e.at >= 300 ? [e.at, e.at + (e.h ? e.h * 60 : DEFAULT_MINUTES)] : null);

export function examList(list) {
  return list.filter((o) => o.ex?.s).map((o) => {
    const e = o.ex, window = WINDOW.has(e.k);
    return { o, k: e.k, label: e.d || 'Exam', date: e.s, end: window ? e.e ?? null : null, at: span(e)?.[0] ?? null, h: e.h ?? null, window };
  }).sort((a, b) => a.date.localeCompare(b.date) || (a.at ?? 1e4) - (b.at ?? 1e4) || a.o.title.localeCompare(b.o.title));
}

export function examIssues(list) {
  const fixed = examList(list).filter((x) => !x.window), out = [];
  for (let i = 0; i < fixed.length; i++) for (let j = i + 1; j < fixed.length; j++) {
    const x = fixed[i], y = fixed[j], a = x.o, b = y.o;
    if (a.id === b.id || !sameTerm(a, b)) continue;
    const gap = dayNumber(y.date) - dayNumber(x.date);
    const p = span(a.ex), q = span(b.ex);
    if (gap === 0 && p && q && p[0] < q[1] && q[0] < p[1]) out.push({ k: 'overlap', a, b, text: `The exams for ${a.title} and ${b.title} overlap on ${date(x.date)}${x.at === y.at ? ' at ' + time(x.at) : ''}.` });
    else if (gap === 0) out.push({ k: 'sameday', a, b, text: `${a.title} and ${b.title} both have exams on ${date(x.date)}.` });
    else if (gap === 1) out.push({ k: 'backtoback', a, b, text: `${a.title} and ${b.title} have exams on back-to-back days (${date(x.date)} and ${date(y.date)}).` });
  }
  return out;
}

const far = (iso) => date(iso, { month: 'long', day: 'numeric' }), NUM = ['', '', 'Two', 'Three', 'Four', 'Five'];
/** Exams on one day or on days in a row, in words. Exams whose day the student chooses, or that have no date yet, are left out. */
export function examDays(list) {
  const by = new Map(), hit = new Set(examIssues(list).filter((x) => x.k === 'overlap').map((x) => x.a.ex.s.slice(0, 10))), out = [];
  for (const x of examList(list)) if (!x.window) { const k = x.date.slice(0, 10); by.set(k, (by.get(k) ?? 0) + 1); }
  for (const [k, c] of by) if (c > 1) out.push(hit.has(k) ? `Exams at the same time on ${far(k)}` : `${NUM[c] ?? c} exams on the same day, ${far(k)}`);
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
  let lo = own, hi = own, waitLo = 0, waitHi = 0, open = 0, graded = 0, exams = 0, papers = 0; const days = new Set();
  for (const o of list) {
    lo += o.u ?? 0; hi += o.u2 ?? o.u ?? 0; if (o.wait) { waitLo += o.u ?? 0; waitHi += o.u2 ?? o.u ?? 0; } if (o.u2) open++; // open: how many units is still to be chosen
    if (o.gm === 1 || o.gm === 2) graded++;
    if (o.ex || /^Exam/.test(o.ev ?? '')) exams++;
    else if (/Paper/.test(o.ev ?? '')) papers++;
    for (const m of meetings(o)) days.add(m[0]);
  }
  const tied = (o) => /fieldwork/i.test(o.title ?? '') && o.pair?.length === 1 && list.some((x) => x.t === o.t && x.crn === o.pair[0] && x.pair?.length === 1 && x.pair[0] === o.crn); // the fieldwork of a clinic whose seminar is there: one class, as in the lists
  return { lo, hi, waitLo, waitHi, open, own, count: list.filter((o) => !tied(o)).length, graded, days, exams, papers };
}

// Weekdays (1 = Monday) with no class meeting.
export function freeDays(list) {
  const { days } = totals(list);
  return [1, 2, 3, 4, 5].filter((d) => !days.has(d));
}

// Breaks between classes on the same day: [{day, start, end, minutes}].
export function gaps(list) {
  const all = list.flatMap(meetings).sort((a, b) => a[0] - b[0] || a[1] - b[1]), out = [];
  let day = 0, end = 0;
  for (const [d, a, b] of all) {
    if (d !== day) { day = d; end = b; continue; }
    if (a > end) out.push({ day, start: end, end: a, minutes: a - end });
    end = Math.max(end, b);
  }
  return out;
}

export const n = (x, w) => `${x} ${w}${x === 1 ? '' : /(sh|ch|s)$/.test(w) ? 'es' : 's'}`;
/** ", 3 of them waitlisted", right after a number of units. '' when every class is sure. */
export const waitWords = ({ lo, hi, waitLo, waitHi }) => (!waitHi ? '' : waitLo === lo && waitHi === hi ? ', all waitlisted' : `, ${waitLo === waitHi ? waitLo : `${waitLo} to ${waitHi}`} of them waitlisted`);
/** -> [total, what is worth knowing about it]. Terms need 12 to 16 units. */
export function unitLine(t) {
  const { lo, hi, count, open, own } = t, wait = waitWords(t);
  if (!count && !own) return ['No classes yet', ''];
  const total = lo === hi ? n(lo, 'unit') : `${lo} to ${hi} units`;
  return [total, (hi < 12 ? ` of at least 12${wait}` : lo > 16 ? `${wait}, over the maximum of 16` : lo === 16 ? `${wait}, the maximum` : hi > 16 ? `${wait}, maximum 16` : wait || ` in ${n(count, 'class')}${own ? ' and other work' : ''}`) + (open ? `. Choose units for ${n(open, 'class')}` : '')];
}
