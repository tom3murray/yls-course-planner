// Is the semester the site plans the right one? Written from the rules in words, apart from scripts/nextterm.mjs:
// it never goes back, never moves while students can still add or drop classes, and is never behind the semester that students are in when that one was posted.
const usual = (t) => (t.endsWith('03') ? [`${t.slice(0, 4)}-08-24`, `${t.slice(0, 4)}-09-05`] : [`${t.slice(0, 4)}-01-14`, `${t.slice(0, 4)}-01-28`]);
/** Days on which students can add and drop classes of a term. The calendar's, or the usual ones. */
export const addDrop = (t, calendar) => calendar.terms?.[t]?.adddrop ?? usual(t);
/** The fall or spring that students are in, or are about to begin, on a day. */
export const semesterOn = (day) => { const y = day.slice(0, 4), md = day.slice(5); return md < '05-25' ? y + '01' : md <= '12-25' ? y + '03' : +y + 1 + '01'; };

/** was: what the site planned at the step before. posted: {term: classes listed}. usualSize: of a whole term. -> [what is wrong] */
export function nextProblems({ day, was, next, posted, calendar, usualSize }) {
  const bad = [], mains = Object.keys(posted).filter((t) => !t.endsWith('02')).sort();
  if (was && next < was) bad.push(`the site went back from ${was} to ${next}`);
  if (was && next > was) for (const t of mains) { const [from, to] = addDrop(t, calendar); if (t >= was && t < next && day >= from && day <= to) bad.push(`the site moved on to ${next} on ${day}, while students can still add or drop classes of ${t} (until ${to})`); }
  if (!mains.includes(next)) bad.push(`the site plans ${next}, which is not posted`);
  const now = semesterOn(day), whole = (t) => posted[t] > usualSize * 0.75, here = mains.filter((t) => t <= now && whole(t)).at(-1); if (here && next < here) bad.push(`the site still plans ${next} on ${day}, though ${here} is posted and has begun or is about to`);
  const busy = mains.some((t) => { const [from, to] = addDrop(t, calendar); return day >= from && day <= to; }), newest = mains.at(-1); if (!busy && whole(newest) && next !== newest) bad.push(`the site plans ${next} on ${day}, though all of ${newest} is posted and nobody can add or drop`);
  return bad;
}
