// The head of every printed page: what this is, from whom, and how old the facts are. Loaded after the first page.
import { h, mountIn } from './dom.js';
import { D } from './data.js';
const paper = h('div.paper', { 'aria-hidden': 'true' }); document.querySelector('main').before(paper);
const day = (at) => new Date(at).toLocaleDateString('en-US', { timeZone: 'America/New_York', month: 'long', day: 'numeric', year: 'numeric' });
function draw() {
  const by = /^(#\/(plan)?)?$/.test(location.hash) && document.documentElement.dataset.by?.replace(/\s+/g, ' ').trim(); // the name typed in Share, on one's own pages
  mountIn(paper, h('p', h('strong', 'YLS Course Planner'), ` ${location.host}${location.pathname.replace(/\/$/, '')}`), h('p', `${by ? `${by}, printed` : 'Printed'} ${day(Date.now())}`),
    h('p', `An unofficial site, run by students. Facts are from Yale’s course catalog${D?.checkedAt ? ` as of ${day(D.checkedAt)}` : ''}. Estimates are the site’s own.`));
}
draw(); addEventListener('beforeprint', draw);
