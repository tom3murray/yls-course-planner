// What changed in next term's classes, and which of it touches this student. Data: data/changes.json, loaded only when asked for.
// Entry: {at, p?: first shown here, t, crn?, g?, title, kind: 'added'|'removed'|'changed', field?, was?, now?, add?: [names], what?, crns?: the classes of an entry for many at once}
import { loadJSON, onNewList } from './data.js';
import { lineOf, otherHalf, wholeOf } from './halves.js';
import { termOver } from './dates.js';
import { isAway } from './store.js';

let cache = null;
const load = () => (cache ??= loadJSON('changes.json').catch((e) => { cache = null; throw e; }));
onNewList(async () => { const j = cache && (await loadJSON('changes.json')); return () => { cache = j && Promise.resolve(j); }; });
/** Many classes that were posted at once are one entry. Those among them that are the student's get an entry of their own beside it. */
export function withMine(all, state, D) {
  const why = matcher(state, D), told = new Set(all.flatMap((e) => (e.kind === 'added' && e.crn ? [`${e.t}-${e.crn}`] : [])));
  return all.flatMap((e) => { if (!Array.isArray(e.crns)) return [e]; const own = e.crns.flatMap((crn) => { const k = `${e.t}-${crn}`, o = told.has(k) ? null : D.offering?.get(k), x = o && { at: e.at, ...(e.p && { p: e.p }), t: e.t, crn: o.crn, g: o.g, title: o.title, kind: 'added' }; return x && why(x) ? [x] : []; }), is = new Set(own.map((x) => x.crn)); return [...own, { ...e, crns: e.crns.filter((c) => !is.has(c)) }]; });
}
/** All published entries, newest first. */
export const loadChanges = () => load().then((j) => j.entries);
/** When the catalog's own change log was last read, or null. */
export const logReadAt = () => load().then((j) => j.logAt ?? null);

/** A clinic is one class: the same news of its seminar and its fieldwork is one entry with the clinic's name. Units or a time belong to one half, and keep its name. */
export function oneClass(all, D) {
  const out = new Map(), half = /(:| [-–—])? *\b(seminar|fieldwork)$/i;
  all.forEach((e, i) => {
    const o = D.offering?.get(`${e.t}-${e.crn}`), l = o && otherHalf(o, D) && lineOf(o, D), both = ['prof', 'desc'].includes(e.field), whole = l && { ...e, crn: l.crn, g: l.g, title: wholeOf(l, D).title };
    const k = both && l ? l.id + JSON.stringify([e.field, e.was, e.now, e.add]) : e.kind !== 'changed' && (l?.id ?? (!o && half.test(e.title) && e.t + e.title.replace(half, ''))) ? e.kind + (l?.id ?? e.t + e.title.replace(half, '')) : i, had = out.get(k);
    out.set(k, both && l ? had ?? whole : had ? { ...(/fieldwork$/i.test(had.title) ? e : had), title: whole?.title ?? had.title.replace(half, '') } : e);
  });
  return [...out.values()];
}

// What this spring's class says of its time, exam or seats means nothing for a term that is years ahead.
const ONLY_NOW = ['meets', 'exam', 'room', 'cap', 'enroll', 'other'];
/** A term students can still hear about: the one being planned, and the one that is running until its exams are over. */
const current = (e, D) => e.t >= D.next || !termOver(e.t);
/** The news for the page: all of the term being planned, and of the running term what happened to the student's own classes. */
export const newsFor = (all, state, D) => { const why = matcher(state, D); return all.filter((e) => e.t >= D.next || (current(e, D) && why(e))); };
/** Which news is the student's, for the page, the number on its tab and the line on Schedule: a function giving 'pick' (this very class is in one of their schedules) | 'wait' (on their waitlist, and on none of them) | 'section' (another section of one) | 'plan' (planned from next term on) | 'interest' (Want to take) | null. */
export function matcher(state, D) {
  const picks = new Set(), waits = new Set(), picked = new Set(), groups = new Set(), planned = new Map();
  for (const [t, s] of Object.entries(state.sched ?? {})) for (const l of t < D.next ? [s.list?.[s.active]] : s.list ?? []) for (const crn of l?.picks ?? []) { picks.add(`${t}-${crn}`); const g = t >= D.next && D.offering?.get(`${t}-${crn}`)?.g; if (g) picked.add(g); }
  for (const [t, b] of Object.entries(state.bids ?? {})) for (const [crn, v] of Object.entries(b?.status ?? {})) if (v === 'wait') waits.add(`${t}-${crn}`);
  for (const [g, v] of Object.entries(state.interest ?? {})) if (v && v !== 'no') groups.add(g);
  for (const [t, l] of Object.entries(state.plan ?? {})) for (const e of l ?? []) if (t < D.next) { if (!e.ask) { groups.delete(e.g); if (e.crn) picks.add(`${t}-${e.crn}`); } } else if (e.g && !e.live && !isAway(state, t) && !(planned.get(e.g) < t)) planned.set(e.g, t);
  return (e) => {
    if (picks.has(`${e.t}-${e.crn}`)) return 'pick'; if (waits.has(`${e.t}-${e.crn}`)) return 'wait'; if (e.t < D.next) return null; // of a term that has begun, only the student's own classes
    // Another section of a course the student chose matters when it appears or disappears.
    if (!e.g) return null; if (picked.has(e.g)) return e.kind !== 'changed' ? 'section' : null;
    const t = planned.get(e.g); if (t) return t > e.t && ONLY_NOW.includes(e.field) ? null : 'plan';
    return groups.has(e.g) ? 'interest' : null;
  };
}
/** An entry can reach us days after the change itself, so what counts is when it was first shown. */
const shownAt = (e) => e.p ?? e.at;
export const isNew = (e, seen) => !seen || shownAt(e) > seen;
/** The time up to which the student has seen changes once they have seen this list. */
export const latestAt = (entries, D) => entries.reduce((a, e) => (shownAt(e) > a ? shownAt(e) : a), D.checkedAt ?? '');
export const markSeen = (store, at) => store.update('changes seen', (s) => { const p = (s.prefs.changes ??= {}); if (!p.seen || p.seen < at) p.seen = at; });
/** How many of the student's own changes are new since the last visit: the rows that Catalog changes marks as New. For a badge: never throws, and 0 when unsure. */
export async function newForMe(D, store) {
  try {
    const all = oneClass(withMine(await loadChanges(), store.get(), D), D), seen = store.get().prefs.changes?.seen;
    if (!seen) return 0; // a first visit: the schedule page and the list itself start the count
    const why = matcher(store.get(), D);
    return all.filter((e) => (e.t === D.next || (e.t < D.next && current(e, D))) && isNew(e, seen) && why(e)).length;
  } catch (e) { console.warn(e); return 0; }
}

const RANK = (e) => (e.kind === 'removed' ? 0 : ['meets', 'prof', 'exam', 'units', 'eval'].includes(e.field) ? 1 : 2);
const HOW = { pick: 0, wait: 0, section: 1, plan: 2, interest: 3 };
/** Removed courses first, then what affects a schedule most; the student's own picks before plans and interests. */
export const byWeight = (a, b) => (RANK(a) === 0 ? 0 : 1) - (RANK(b) === 0 ? 0 : 1) || HOW[a.why] - HOW[b.why] || RANK(a) - RANK(b) || b.at.localeCompare(a.at);
/** Changes that touch the student's picks, plan or interests since they last looked, in terms that are not over. */
export async function changesFor(state, D) {
  const all = oneClass(withMine(await loadChanges(), state, D), D), why = matcher(state, D), seen = state.prefs?.changes?.seen;
  return all.flatMap((e) => { const w = isNew(e, seen) && current(e, D) ? why(e) : null; return w ? [{ ...e, why: w }] : []; }).sort(byWeight);
}
