// How the Catalog changes tab divides and words its list. Apart from lib/changes.js, which the first page loads too.
import { latestAt } from './changes.js';
import { clock, doubtsOf, termLabel } from './format.js';
import { lineOf, wholeOf } from './filters.js';
import { ROOM, canonical, clinicName, isTucked, roomOf, titleOf, whereIn } from './planops.js';
import { isAway, picksOf, schedLabel, shownScheds } from './store.js';

/** What of the student's this page looks after, by name: { scheds: how many have classes, classes, plan, absent }, each a list of { g, title, o?, t?: the term planned, doubt?: what the catalog now shows otherwise }. classes: on any schedule. plan: planned from next term on or on Want to take, and offered next term. absent: the same, not offered then. A clinic is one class, and a course stands once. */
export function watched(s, D) {
  const t = D.next, all = shownScheds(t, s).filter((i) => picksOf(t, i, s).length), picks = [...new Set(all.flatMap((i) => picksOf(t, i, s)))].map((c) => D.offering.get(`${t}-${c}`)).filter(Boolean);
  const classes = [...new Set(picks.map((o) => (picks.includes(lineOf(o, D)) ? lineOf(o, D) : o)))].map((o) => ({ g: o.g, o, title: picks.some((x) => x !== o && lineOf(x, D) === o) ? wholeOf(o, D).title : o.title, doubt: doubtsOf(o)[0] ?? picks.filter((x) => x !== o && lineOf(x, D) === o).flatMap(doubtsOf)[0] }));
  const twice = (x) => classes.some((y) => y !== x && y.title === x.title); for (const x of classes) if (twice(x) && x.o.prof?.length) x.by = x.o.prof.join(' and ');
  const had = new Set(picks.map((o) => canonical(o.g, D))), plan = [], absent = [];
  for (const [l, when] of [...Object.keys(s.plan).filter((x) => x >= t && !isAway(s, x)).sort().map((x) => [s.plan[x], x]), [roomOf(s, D)]]) for (const e of l) {
    const g = e.g && canonical(e.g, D); if (!g || had.has(g) || e.live || isTucked(e, l, D)) continue; had.add(g);
    (D.group.get(g)?.off.some((o) => o.t === t) ? plan : absent).push({ g, t: when, title: clinicName(titleOf(e, D)) });
  }
  return { scheds: all.length, classes, plan, absent };
}
/** Why a change is the student's: `why` from matcher() in lib/changes.js, in words. */
export function whyWords(e, why, s, D) {
  if (why === 'section') return 'Another section of a class on your schedule';
  if (why === 'wait') return 'On your waitlist';
  if (why === 'pick') { const all = shownScheds(e.t, s).filter((i) => picksOf(e.t, i, s).length); return all.length > 1 ? all.filter((i) => picksOf(e.t, i, s).includes(String(e.crn))).map((i) => schedLabel(e.t, i, s)).join(', ') || 'On your schedule' : 'On your schedule'; }
  const at = why === 'plan' && whereIn(s, D)(e.g); return at?.term ? `In your plan for ${termLabel(at.term)}` : `On your list “${ROOM}”`;
}
/** The day the course list was last read, in words, once that is over a day ago, else ''. Nothing on the page speaks for the time after it. */
export const readTo = (at, now = clock()) => (now - Date.parse(at) > 864e5 ? dayOf(at) : '');
const span = (since, until) => (!until ? `since ${since}` : until === since ? `on ${since}` : `from ${since} to ${until}`);
/** The answer on top: did anything change for the student, and since when? has: watched(). mine: [why] of each change that is theirs. until: readTo(). */
export function answer(has, mine, since, until = '') {
  const at = (sched, plan, wait) => [sched && `on your ${has.scheds > 1 ? 'schedules' : 'schedule'}`, wait && 'on your waitlist', plan && 'in your plan'].filter(Boolean).join(mine.length ? ' and ' : ' or '), here = mine.filter((w) => /pick|section/.test(w)).length, wait = mine.filter((w) => w === 'wait').length;
  const nothing = () => `Nothing ${at(has.classes.length, has.plan.length + has.absent.length)}`;
  if (!mine.length && has.classes.some((x) => x.doubt)) return `A class on your ${has.scheds > 1 ? 'schedules' : 'schedule'} may have changed`;
  return mine.length ? `${mine.length} change${mine.length > 1 ? 's' : ''} ${at(here, here + wait < mine.length, wait)} ${span(since, until)}` : until ? `${nothing()} changed ${span(since, until)}` : `${nothing()} has changed since ${since}`;
}

/** Opens the list: counts everything as seen, and returns the time to compare with. Coming back within half an hour is the same visit, so what was new stays marked.
 *  `again` in the saved state: the page was open on an earlier occasion, hours ago. Until then no sentence says "since you last opened this page". */
export function visit(store, all, D, now = clock()) {
  const p = store.get().prefs.changes ?? {}, same = Math.abs(now - (p.on ?? 0)) < 18e5, from = (same ? p.from : p.seen) ?? null, at = latestAt(all, D);
  store.update('changes seen', (s) => { s.prefs.changes = { ...p, seen: p.seen > at ? p.seen : at, from, on: now, again: !!p.again || (!!p.on && now - p.on > 144e5) }; });
  return from;
}
/** The groups of the list, what can upset a plan first. */
export const KINDS = [
  ['removed', 'Canceled'], ['added', 'Added'], ['meets', 'Moved to another time'], ['prof', 'Professors'], ['work', 'Exams and papers'], ['units', 'Units'], ['enroll', 'How to enroll'], ['other', 'Other details'], ['desc', 'New descriptions'],
];
export const kindOf = (e) => (e.kind !== 'changed' ? e.kind : ['eval', 'exam'].includes(e.field) ? 'work' : ['meets', 'prof', 'units', 'enroll'].includes(e.field) ? e.field : 'other');
/** The word in front of an entry. */
export const tagOf = (e) => (e.field === 'term' ? 'Term' : e.kind === 'added' ? 'Added' : e.kind === 'removed' ? (e.field === 'canceled' ? 'Canceled' : 'Removed') : e.field === 'desc' ? 'Description' : e.field === 'room' ? 'Room' : kindOf(e) === 'other' ? 'Detail' : { work: 'Exam or paper', enroll: 'Enrollment' }[kindOf(e)] ?? KINDS.find(([k]) => k === kindOf(e))[1]);
export const courseHref = (e, D) => (e.g && D.group.has(e.g) ? '#/course/' + encodeURIComponent(e.g) : null);
/** The day of a change at the school, whatever the student's own clock says: "December 21", with the year once that is not plain. */
export const dayOf = (iso) => new Date(iso).toLocaleDateString('en-US', { timeZone: 'America/New_York', month: 'long', day: 'numeric', ...(Date.now() - Date.parse(iso) > 300 * 864e5 && { year: 'numeric' }) });
/** What did not happen: "No class was canceled or added since December 10." '' when all of it did. */
export function quiet(all, until = '') {
  const l = [['removed', 'canceled'], ['added', 'added'], ['meets', 'moved to another time']].flatMap(([k, w]) => (all.some((e) => kindOf(e) === k) ? [] : [w]));
  return l.length ? `No class was ${l.length > 1 ? `${l.slice(0, -1).join(', ')} or ` : ''}${l.at(-1)} ${span(dayOf(all.at(-1).at), until)}.` : '';
}
/** Everyone else's changes in one line: "1 canceled, 2 new, 5 changes of professor". */
export function inShort(l) {
  const of = { removed: () => 'canceled', added: () => 'added', meets: () => 'moved to another time', prof: (k) => (k > 1 ? 'changes of professor' : 'change of professor'), work: (k) => (k > 1 ? 'changes of exam or paper' : 'change of exam or paper'), units: () => 'with other units', enroll: () => 'with another way to enroll', other: (k) => (k > 1 ? 'other details' : 'other detail'), desc: (k) => (k > 1 ? 'new descriptions' : 'new description') };
  const many = (e) => (e.field === 'term' && e.kind === 'added' ? e.crns?.length ?? (parseInt(e.now, 10) || 1) : 1); // "45 more sections" are one entry
  return KINDS.map(([k]) => [k, l.filter((e) => (e.field === 'desc' ? 'desc' : kindOf(e)) === k).reduce((n, e) => n + many(e), 0)]).filter(([, c]) => c).map(([k, c]) => `${c} ${of[k](c)}`).join(', ');
}
