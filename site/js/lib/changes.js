// What changed in the catalog, and which of it touches this student. Data: data/changes.json.
import { loadJSON } from './data.js';

let cache = null;
/** All published entries, newest first. */
export const loadChanges = () => (cache ??= loadJSON('changes.json').then((j) => j.entries, (e) => { cache = null; throw e; }));

/** Returns a function giving 'pick' | 'plan' | 'interest' | null for an entry. */
export function matcher(state, D) {
  const picks = new Set(), plan = new Set(), groups = new Set(), planned = new Set(), picked = new Set();
  const groupOf = (t, crn) => D.offering?.get(`${t}-${crn}`)?.g;
  for (const [t, s] of Object.entries(state.sched ?? {})) for (const l of s.list ?? []) for (const crn of l.picks ?? []) { picks.add(`${t}-${crn}`); const g = groupOf(t, crn); if (g) picked.add(g); }
  for (const [t, list] of Object.entries(state.plan ?? {})) for (const e of list ?? []) { if (e.crn) plan.add(`${t}-${e.crn}`); if (e.g) planned.add(e.g); }
  for (const [g, v] of Object.entries(state.interest ?? {})) if (v && v !== 'no') groups.add(g);
  return (e) => {
    const id = `${e.t}-${e.crn}`;
    if (picks.has(id)) return 'pick';
    if (plan.has(id)) return 'plan';
    // Another section of a course the student chose matters when it appears or disappears.
    if (e.g && e.kind !== 'changed' && picked.has(e.g)) return 'pick';
    if (e.g && planned.has(e.g)) return 'plan';
    if (e.g && groups.has(e.g)) return 'interest';
    return null;
  };
}
export const isNew = (e, seen) => !seen || e.at > seen;
/** The time up to which the student has seen changes once they have seen this list. */
export const latestAt = (entries, D) => entries.reduce((a, e) => (e.at > a ? e.at : a), D.checkedAt ?? '');
export const markSeen = (store, at) => store.update('changes seen', (s) => { const p = (s.prefs.changes ??= {}); if (!p.seen || p.seen < at) p.seen = at; });

const RANK = (e) => (e.kind === 'removed' ? 0 : ['meets', 'prof', 'exam', 'units', 'eval'].includes(e.field) ? 1 : 2);
const HOW = { pick: 0, plan: 1, interest: 2 };
/** Removed courses first, then what affects a schedule most; the student's own picks before plans and interests. */
export const byWeight = (a, b) => (RANK(a) === 0 ? 0 : 1) - (RANK(b) === 0 ? 0 : 1) || HOW[a.why] - HOW[b.why] || RANK(a) - RANK(b) || b.at.localeCompare(a.at);
/** Changes that touch the student's picks, plan or interests since they last looked, in terms that are not over. */
export async function changesFor(state, D) {
  const all = await loadChanges(), why = matcher(state, D), seen = state.prefs?.changes?.seen;
  return all.flatMap((e) => { const w = isNew(e, seen) && e.t >= D.next ? why(e) : null; return w ? [{ ...e, why: w }] : []; }).sort(byWeight);
}

const NAMES = { title: 'Title', prof: 'Professor', meets: 'Meeting time', units: 'Units', cap: 'Seat cap', enroll: 'Enrollment type', eval: 'Exam or paper', exam: 'Exam date', req: 'Requirement tags', grading: 'Grading', honors: 'Honors limit', desc: 'Description' };
export function describe(e) {
  if (e.field === 'term') return `${e.now} posted.`;
  if (e.kind === 'added') return `Added to the catalog${e.now ? `: ${e.now}` : ''}.`;
  if (e.field === 'canceled') return 'Canceled by the school.';
  if (e.kind === 'removed') return `Removed from the catalog${e.was ? ` (was ${e.was})` : ''}.`;
  if (e.field === 'desc') return 'The description changed.';
  return `${NAMES[e.field] ?? 'Listing'} changed from ${e.was} to ${e.now}.`;
}
export const KINDS = [
  ['', 'All kinds'], ['added', 'Added'], ['removed', 'Removed'], ['prof', 'Professor'], ['meets', 'Meeting time'], ['exam', 'Exam or paper'], ['other', 'Other details'],
];
export const kindOf = (e) => (e.kind !== 'changed' ? e.kind : e.field === 'eval' || e.field === 'exam' ? 'exam' : e.field === 'prof' || e.field === 'meets' ? e.field : 'other');
export const courseHref = (e, D) => (e.g && D.group.has(e.g) ? '#/course/' + encodeURIComponent(e.g) : null);
