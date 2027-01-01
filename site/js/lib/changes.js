// What changed in next term's classes, and which of it touches this student. Data: data/changes.json, loaded only when asked for.
// Entry: {at, p?: first shown here, t, crn?, g?, title, kind: 'added'|'removed'|'changed', field?, was?, now?, add?: [names], what?}
import { loadJSON } from './data.js';

let cache = null;
const load = () => (cache ??= loadJSON('changes.json').catch((e) => { cache = null; throw e; }));
/** All published entries, newest first. */
export const loadChanges = () => load().then((j) => j.entries);
/** When the catalog's own change log was last read, or null. */
export const logReadAt = () => load().then((j) => j.logAt ?? null);

/** Returns a function giving 'pick' (this very class is in one of the student's schedules) | 'section' (another section of one) | 'plan' | 'interest' | null. */
export function matcher(state, D) {
  const picks = new Set(), plan = new Set(), groups = new Set(), planned = new Set(), picked = new Set();
  for (const [t, s] of Object.entries(state.sched ?? {})) for (const l of s.list ?? []) for (const crn of l.picks ?? []) { picks.add(`${t}-${crn}`); const g = D.offering?.get(`${t}-${crn}`)?.g; if (g) picked.add(g); }
  for (const [t, list] of Object.entries(state.plan ?? {})) for (const e of list ?? []) { if (e.live && !picks.has(`${t}-${e.crn}`)) continue; if (e.crn) plan.add(`${t}-${e.crn}`); if (e.g) planned.add(e.g); }
  for (const [g, v] of Object.entries(state.interest ?? {})) if (v && v !== 'no') groups.add(g);
  return (e) => {
    const id = `${e.t}-${e.crn}`;
    if (picks.has(id)) return 'pick';
    if (plan.has(id)) return 'plan';
    // Another section of a course the student chose matters when it appears or disappears.
    if (e.g && e.kind !== 'changed' && picked.has(e.g)) return 'section';
    if (e.g && planned.has(e.g)) return 'plan';
    if (e.g && groups.has(e.g)) return 'interest';
    return null;
  };
}
/** An entry can reach us days after the change itself, so what counts is when it was first shown. */
const shownAt = (e) => e.p ?? e.at;
export const isNew = (e, seen) => !seen || shownAt(e) > seen;
/** The time up to which the student has seen changes once they have seen this list. */
export const latestAt = (entries, D) => entries.reduce((a, e) => (shownAt(e) > a ? shownAt(e) : a), D.checkedAt ?? '');
export const markSeen = (store, at) => store.update('changes seen', (s) => { const p = (s.prefs.changes ??= {}); if (!p.seen || p.seen < at) p.seen = at; });
/** Opens the list: counts everything as seen, and returns the time to compare with. Coming back within half an hour is the same visit, so what was new stays marked.
 *  `again` in the saved state: the page was open on an earlier occasion, hours ago. Until then no sentence says "since your last visit". */
export function visit(store, all, D, now = Date.now()) {
  const p = store.get().prefs.changes ?? {}, same = now - (p.on ?? 0) < 18e5, from = (same ? p.from : p.seen) ?? null, at = latestAt(all, D);
  store.update('changes seen', (s) => { s.prefs.changes = { ...p, seen: p.seen > at ? p.seen : at, from, on: now, again: !!p.again || (!!p.on && now - p.on > 144e5) }; });
  return from;
}
/** How many changes since the last visit are to classes in the student's schedules. For a badge: never throws, and 0 when unsure. */
export async function newForMe(D, store) {
  try {
    const all = await loadChanges(), seen = store.get().prefs.changes?.seen;
    if (!seen) return 0; // a first visit: the schedule page and the list itself start the count
    const why = matcher(store.get(), D);
    return all.filter((e) => e.t === D.next && isNew(e, seen) && why(e) === 'pick').length;
  } catch (e) { console.warn(e); return 0; }
}

const RANK = (e) => (e.kind === 'removed' ? 0 : ['meets', 'prof', 'exam', 'units', 'eval'].includes(e.field) ? 1 : 2);
const HOW = { pick: 0, section: 1, plan: 2, interest: 3 };
/** Removed courses first, then what affects a schedule most; the student's own picks before plans and interests. */
export const byWeight = (a, b) => (RANK(a) === 0 ? 0 : 1) - (RANK(b) === 0 ? 0 : 1) || HOW[a.why] - HOW[b.why] || RANK(a) - RANK(b) || b.at.localeCompare(a.at);
/** Changes that touch the student's picks, plan or interests since they last looked, in terms that are not over. */
export async function changesFor(state, D) {
  const all = await loadChanges(), why = matcher(state, D), seen = state.prefs?.changes?.seen;
  return all.flatMap((e) => { const w = isNew(e, seen) && e.t >= D.next ? why(e) : null; return w ? [{ ...e, why: w }] : []; }).sort(byWeight);
}

// ---- words. describe() finishes a sentence that starts with the name of the class.
const NONE = /^(not named|no meeting time|not stated|not posted|not shown|none)$/;
const names = (s) => (s && !NONE.test(s) ? s.split(/, (?!(?:Jr|Sr|II|III|IV)\b)/) : []);
const and = (l) => (l.length > 2 ? `${l.slice(0, -1).join(', ')} and ${l.at(-1)}` : l.join(' and '));
/** "Jane Doe; Tue 10:10 AM–12:00 PM" -> "Jane Doe, Tue 10:10 AM–12:00 PM", without the parts that are not known. */
const who = (s) => { const i = (s ?? '').indexOf('; '), l = i < 0 ? [s] : [s.slice(0, i), s.slice(i + 2)]; return l.filter((x) => x && !NONE.test(x)).join(', '); };
const was = (e, word = 'It was') => (e.was && !NONE.test(e.was) ? ` ${word} ${e.was}.` : '');
const LABEL = { eval: 'exam or paper', enroll: 'enrollment type', grading: 'grading', honors: 'Honors limit', req: 'requirement tags', cap: 'number of seats', units: 'number of units', exam: 'exam', meets: 'meeting time', prof: 'professor' };
export const describe = (e) => words(e).replace(/\.\.(?= |$)/g, '.'); // a name can end in "Jr."
function words(e) {
  const { field: f, now } = e, known = now && !NONE.test(now);
  if (f === 'term') return `(${now}).`;
  if (e.kind === 'added') return `is a new class.${who(now) ? ` ${who(now)}.` : ''}`;
  if (e.kind === 'removed') return `${f === 'canceled' ? 'was canceled' : 'is no longer listed'}.${who(e.was) ? ` It was ${who(e.was)}.` : ''}`;
  if (f === 'desc') return 'has a new description.';
  if (f === 'room') return 'has a new room. YLS shows rooms only after you sign in to YLS:Courses.';
  if (f === 'title') return e.was ? `is the new name of ${e.was}.` : 'has a new name.';
  if (f === 'other') return `updated its ${(e.what ?? 'details').toLowerCase()}${now ? `: ${now}` : ''}.`;
  if (f === 'prof') {
    if (e.add) return e.add.length ? `added ${and(e.add)} as ${e.add.length > 1 ? 'professors' : 'a professor'}.` : 'added a professor.';
    const a = names(e.was), b = names(now), gone = a.filter((x) => !b.includes(x)), more = b.filter((x) => !a.includes(x));
    if (!b.length) return `no longer names a professor.${was(e)}`;
    if (e.was && !a.length) return `will be taught by ${and(b)}. No professor was named before.`;
    if (a.length > gone.length) return [more.length && `added ${and(more)} as ${more.length > 1 ? 'professors' : 'a professor'}`, gone.length && `no longer lists ${and(gone)}`].filter(Boolean).join(' and ') + '.';
    return `is now taught by ${and(b)}.${a.length ? ` It was ${and(a)}.` : ''}`;
  }
  if (f === 'meets') return known ? `${e.was && NONE.test(e.was) ? 'now meets' : 'moved to'} ${now}.${e.was && NONE.test(e.was) ? ' No time was set before.' : was(e)}` : `${now ? 'no longer has a set meeting time' : 'has a new meeting time'}.${was(e)}`;
  const set = f === 'exam' && /^(?:Scheduled, )?([A-Z][a-z]+ \d+)(?:, \d{4})?(?: at|,) (\d+:\d\d [AP]M)$/.exec(now ?? ''); if (set) return `has its exam set for ${set[1]}, ${set[2]}.${was(e)}`;
  if (f === 'exam') return known ? (e.was && NONE.test(e.was) ? `has an exam date: ${now}.` : `now lists its exam as ${now}.${was(e)}`) : `${now ? 'no longer has an exam date' : 'has a new exam date'}.${was(e)}`;
  if (f === 'units') return known ? `is now ${now} ${now === '1' ? 'unit' : 'units'}.${was(e)}` : 'has a new number of units.';
  if (f === 'cap') return known ? `now has ${now} seats.${was(e)}` : now ? `no longer shows its number of seats.${was(e)}` : 'has a new number of seats.';
  const label = LABEL[f] ?? 'listing';
  return now ? `changed its ${label} to ${now}.${was(e)}` : `has a new ${label}.${was(e)}`;
}
/** The groups of the list, what can upset a plan first. */
export const KINDS = [
  ['removed', 'Canceled'], ['added', 'New classes'], ['meets', 'Moved to another time'], ['prof', 'Professors'], ['work', 'Exams and papers'], ['units', 'Units'], ['enroll', 'How to enroll'], ['other', 'Other details'], ['desc', 'New descriptions'],
];
export const kindOf = (e) => (e.kind !== 'changed' ? e.kind : ['eval', 'exam'].includes(e.field) ? 'work' : ['meets', 'prof', 'units', 'enroll'].includes(e.field) ? e.field : 'other');
/** The word in front of an entry. */
export const tagOf = (e) => (e.field === 'term' ? 'Term' : e.kind === 'added' ? 'New class' : e.kind === 'removed' ? (e.field === 'canceled' ? 'Canceled' : 'Removed') : e.field === 'desc' ? 'Description' : e.field === 'room' ? 'Room' : kindOf(e) === 'other' ? 'Detail' : { work: 'Exam or paper', enroll: 'Enrollment' }[kindOf(e)] ?? KINDS.find(([k]) => k === kindOf(e))[1]);
export const courseHref = (e, D) => (e.g && D.group.has(e.g) ? '#/course/' + encodeURIComponent(e.g) : null);
/** The day of a change at the school, whatever the student's own clock says: "December 21", with the year once that is not plain. */
export const dayOf = (iso) => new Date(iso).toLocaleDateString('en-US', { timeZone: 'America/New_York', month: 'long', day: 'numeric', ...(Date.now() - Date.parse(iso) > 300 * 864e5 && { year: 'numeric' }) });
/** What did not happen: "No class was canceled or added since December 10." '' when all of it did. */
export function quiet(all) {
  const l = [['removed', 'canceled'], ['added', 'added'], ['meets', 'moved to another time']].flatMap(([k, w]) => (all.some((e) => kindOf(e) === k) ? [] : [w]));
  return l.length ? `No class was ${l.length > 1 ? `${l.slice(0, -1).join(', ')} or ` : ''}${l.at(-1)} since ${dayOf(all.at(-1).at)}.` : '';
}
