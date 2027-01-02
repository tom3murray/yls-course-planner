// How one change reads to a student. Apart from lib/changes.js, which the first page loads: these words are needed only once something changed.
// describe() finishes a sentence that starts with the name of the class.
const NONE = /^(not named|no meeting time|not stated|not posted|not shown|none|(?!.*earlier one).*, date not posted)$/; // the last: an exam of a known kind, without its day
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
  if (f === 'desc') return e.was || now ? [now && `has new words in its description: “${now}”`, e.was && `${now ? 'They replace' : 'no longer says in its description'}${now ? '' : ':'} “${e.was}”`].filter(Boolean).join(' ') : 'has a new description. We do not have the old one to compare.';
  if (f === 'crn') return `has a new number: CRN ${now}.${was(e)} Schedules on this site follow it.`;
  if (f === 'room') return 'has a new room. YLS shows rooms only after you sign in to YLS:Courses.';
  if (f === 'title') return e.was ? `is the new name of ${e.was}.` : 'has a new name.';
  if (f === 'other') return `updated its ${(e.what ?? 'details').toLowerCase()}${now ? `: ${now}` : ''}.`;
  if (e.was === 'not stated' && known && LABEL[f]) return `now has its ${LABEL[f]} here: ${now}. Before, it was not stated.`; // it may have been so at Yale all the time, and only not readable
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
  const kind = f === 'exam' && now && !known && !(e.was && !NONE.test(e.was)) && now.replace(/, date not posted$/, '').split(', ').at(-1); // "Oral Exam" without its day
  if (kind && kind !== now) return `has ${/exam$/i.test(kind) ? `${/^[aeiou]/i.test(kind) ? 'an' : 'a'} ${kind.toLowerCase()}` : `an exam (${kind})`}. Its date is not posted.`;
  if (f === 'exam') return known ? (e.was && NONE.test(e.was) ? `has an exam date: ${now}.` : `now lists its exam as ${now}.${was(e)}`) : `${now ? 'no longer has an exam date' : 'has a new exam date'}.${was(e)}`;
  if (f === 'units') return known ? `is now ${now} ${now === '1' ? 'unit' : 'units'}.${was(e)}` : 'has a new number of units.';
  if (f === 'cap') return known ? `now has ${now} seats.${was(e)}` : now ? `no longer shows its number of seats.${was(e)}` : 'has a new number of seats.';
  const label = LABEL[f] ?? 'listing';
  return now ? `changed its ${label} to ${now}.${was(e)}` : `has a new ${label}.${was(e)}`;
}
