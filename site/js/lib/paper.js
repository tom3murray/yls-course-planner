// The head of every printed page: what this is, from whom, and how old the facts are. Loaded after the first page.
import { h, mountIn } from './dom.js';
import { D } from './data.js';
import { get } from './store.js';
import { seatNote } from './waiting.js';
import { date, yaleDay } from './format.js';
import { datesFor } from './bids.js';
import { TERM_DATES } from './dates.js';
const paper = h('div.paper', { 'aria-hidden': 'true' }); document.querySelector('main').before(paper);
const day = (at) => new Date(at).toLocaleDateString('en-US', { timeZone: 'America/New_York', month: 'long', day: 'numeric', year: 'numeric' });
// What a schedule on a wall needs besides its week: when classes run, and until when it can still change.
function days() {
  const t = D?.nextTerm, cal = t && TERM_DATES[t.code], add = t && datesFor(t.code).find((x) => x.id === 'adddrop' && !x.approx), far = (x) => date(x, { month: 'long', day: 'numeric' }), span = (a, b) => `${far(a)} to ${a.slice(0, 7) === b.slice(0, 7) ? +b.slice(8) : far(b)}`;
  return cal && document.querySelector('.page.next h1')?.textContent.includes(t.label) && `Classes run ${span(cal.start, cal.end)}.${add && yaleDay() <= add.end ? ` Add or drop ${span(add.start, add.end)}, on Yale Hub.` : ''}`;
}
function draw() {
  const when = [D?.nextTerm && document.querySelector('.page.next:not(.shared)') && /^(#\/)?$/.test(location.hash) && seatNote(get(), D), days()].filter(Boolean).join(' ');
  const by = /^(#\/(plan)?)?$/.test(location.hash) && document.documentElement.dataset.by?.replace(/\s+/g, ' ').trim(); // the name typed in Share, on one's own pages
  mountIn(paper, h('p', h('strong', 'YLS Course Planner'), ` ${location.host}${location.pathname.replace(/\/$/, '')}`), h('p', `${by ? `${by}, printed` : 'Printed'} ${day(Date.now())}`),
    h('p', `An unofficial site, run by students. Facts are from Yale’s course catalog${D?.checkedAt ? ` as of ${day(D.checkedAt)}` : ''}. Estimates are the site’s own.`), when && h('p.paper-days', when));
}
draw(); addEventListener('beforeprint', draw);
