// One plain line on top of the page when what it shows is old. Nothing for the first week: a date on Courses and in About says enough.
//  A week without a reading: the date of the list, on the pages of next semester. Long term hardly changes in that time.
//  A month or more: also where to tell the people who run the site, because nothing else may have told them.
//  The semester on screen is over, or bidding for the one after it has begun, and still no reading: the site is out of date, on every page.
//  The semester is over, the readings go on, and YLS has not posted the next one yet: that is said too.
import { contact, h } from '../lib/dom.js';
import { bidStart, SEATS } from '../lib/bids.js';
import { lastDay, TERM_DATES } from '../lib/dates.js';
import { nextTermCode, setClock, termLabel, yaleDay } from '../lib/format.js';

/** -> {head?, text, link, after, every?, tell?} or null. every: on all pages. tell: for a month or more. Pure, for the page and its tests. */
export function ageOf(D, today = yaleDay()) {
  const f = D.freshness, t = D.next, then = nextTermCode(t), name = termLabel(t), over = today > lastDay(t), since = f.on ? ` ${f.on}` : ' a day we do not know';
  if (f.old && (over || today >= bidStart(then))) return { head: 'This site is out of date.', text: ` Its newest classes are ${name}, last read on${since}. `, link: 'See YLS:Courses', after: ' for current ones.', every: true, tell: f.month };
  if (f.old) return { text: `This course list is from${since}. `, link: 'See YLS:Courses', after: ' for changes since then.', tell: f.month };
  if (over) return { text: `${name} is over. ${termLabel(then)} classes will show here once YLS has posted most of them. `, link: 'See YLS:Courses', after: ' for what is there now.' };
  return f.examsOld ? { text: `Exam dates were last checked on${since && f.examsOn ? ` ${f.examsOn}` : since}. `, link: 'Confirm yours on YLS:Courses', after: '.' } : f.kept ? { text: f.kept + ' ', link: 'See YLS:Courses', after: ' for the current ones.' } : TERM_DATES[t]?.doubt ? { text: `The dates of ${name} may have changed. `, link: 'Check them on the YLS calendar', href: TERM_DATES[t].doubt.url, after: '.' } : null;
}
let asked = false;
/** Puts the line above the page, or takes it away. Before it says anything it asks the server what time it is, because the clock of the device may be wrong. -> was it wrong? */
export async function showAge(D, main) {
  let x = ageOf(D), fixed = false; const now = document.querySelector('.age');
  if (x && !asked) { asked = true; fixed = await fetch(new URL('../../data/next.json', import.meta.url), { method: 'HEAD', cache: 'no-store' }).then((r) => r.ok && setClock(Date.parse(r.headers.get('date')), true), () => false); if (fixed) x = ageOf(D); }
  const line = x && h('p.age' + (x.every ? '.is-out' : ''), h('span', x.head && h('strong', x.head), x.text, h('a', { href: x.href ?? SEATS, target: '_blank', rel: 'noopener' }, x.link), x.after, x.tell && contact() && [' Please ', h('a', { href: contact(), target: '_blank', rel: 'noopener' }, 'tell us'), ' that it stopped updating.']));
  if (now) now.replaceWith(line || ''); else if (line) main.before(line); return fixed;
}
