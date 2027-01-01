// Course evaluations: where Yale shows them, and, only for those who want it, how to see the ratings in this planner.
import { h } from '../lib/dom.js';
import { evalsLink, evalsPanel } from '../components/evals.js';

export function mount(el) {
  el.append(h('div.page.evals', h('h1', 'Course evaluations'),
    h('p', 'After each semester, students rate their classes and write comments on the teaching and the workload. Yale shows these only after you sign in, so they are not on this site.'),
    h('p', evalsLink('Open Yale’s course evaluations', '.btn.primary')),
    h('p.muted.small', 'It opens oce.law.yale.edu. Sign in there, then search for the course or the professor.'),
    evalsPanel()));
}
