// One plain line on top of the page when what it shows is old. Nothing for the first week: a date on Courses and in About says enough.
//  A week without a reading: the date of the list, on the pages of next semester. Long term hardly changes in that time.
//  A month or more: also where to tell the people who run the site, because nothing else may have told them.
//  Bidding for the semester after it has begun since the last reading, or the semester on screen is over and there was none for a month: the site is out of date, on every page. A week without one in June proves nothing, as little changes then, so it only gives the date.
//  The semester is over, the readings go on, and YLS has not posted the next one yet: that is said too.
import { contact, h } from '../lib/dom.js';
import { bidStart, SEATS } from '../lib/bids.js';
import { lastDay, TERM_DATES } from '../lib/dates.js';
import { askTime } from '../lib/data.js';
import { nextTermCode, termLabel, yaleDay } from '../lib/format.js';

/** -> {head?, text, link, after, every?, tell?, more?} or null. more: what else is so, in the same form. every: on all pages. tell: for a month or more. Pure, for the page and its tests. */
export function ageOf(D, today = yaleDay()) {
  const f = D.freshness, t = D.next, then = nextTermCode(t), name = termLabel(t), over = today > lastDay(t), since = f.on ? ` ${f.on}` : ' a day we do not know';
  const bid = bidStart(then), due = today >= bid; // has bidding for the semester after it begun?
  if (D.newer) return { text: 'This page still shows an older course list. Reload it to see the newest.', every: over || due }; // it was open while the list changed (lib/uptodate.js)
  if (f.old && ((due && !(f.at >= bid)) || (f.month && (over || due)))) return { head: 'This site is out of date.', text: ` Its newest classes are ${name}, last read on${since}. `, link: 'See YLS:Courses', after: ' for current ones.', every: true, tell: f.month };
  if (!f.old && over) return { text: `${name} is over. ${termLabel(then)} classes will show here once YLS has posted most of them. `, link: 'See YLS:Courses', after: ' for what is there now.' };
  const [first, ...more] = [f.old && { text: `This course list is from${since}. `, link: 'See YLS:Courses', after: ' for changes since then.', tell: f.month },
    f.examsOld && { text: `Exam dates were last checked on${f.examsOn ? ` ${f.examsOn}` : since}. `, link: 'Confirm yours on YLS:Courses', after: '.' }, f.kept && { text: f.kept + ' ', link: 'See YLS:Courses', after: ' for the current ones.' },
    !over && TERM_DATES[t]?.doubt && { text: `The dates of ${name} may have changed. `, link: 'Check them on the YLS calendar', href: TERM_DATES[t].doubt.url, after: '.' }].filter(Boolean);
  return first ? { ...first, ...(more.length && { more }) } : null;
}
let asked = false;
/** Puts the line above the page, or takes it away. The first time it asks the server what day it is, because the clock of the device may be wrong, and the saved list of a repeat visit cannot tell. -> was the day wrong? */
export async function showAge(D, main) {
  const fixed = !asked && ((asked = true), await askTime()), x = ageOf(D), now = document.querySelector('.age');
  const line = x && h('p.age' + (x.every ? '.is-out' : ''), h('span', x.head && h('strong', x.head), [x, ...(x.more ?? [])].map((y, i) => [i > 0 && ' ', y.text, y.link && h('a', { href: y.href ?? SEATS, target: '_blank', rel: 'noopener' }, y.link), y.after]), x.tell && contact() && [' Please ', h('a', { href: contact(), target: '_blank', rel: 'noopener' }, 'tell us'), ' that it stopped updating.']));
  if (now) now.replaceWith(line || ''); else if (line) main.before(line); return fixed;
}
