// About this site: who runs it, where the information comes from, what is a guess, privacy, contact. One screen.
import { h } from '../lib/dom.js';
import { loadJSON } from '../lib/data.js';
import { date } from '../lib/format.js';

const REPO = 'https://github.com/tom3murray/yls-course-planner', LONG = { month: 'long', day: 'numeric', year: 'numeric' };
const out = (href, text) => h('a', { href, target: '_blank', rel: 'noopener' }, text);
const part = (title, ...ps) => h('section', h('h2', title), ps.map((p) => h('p', p)));

export function mount(el, { D }) {
  const at = D.checkedAt && new Date(D.checkedAt).toLocaleString('en-US', { ...LONG, hour: 'numeric', minute: '2-digit' });
  const sizes = h('span'); // the date comes with the numbers, so it stays right when they are refreshed
  loadJSON('enrollment.json').then((j) => { if (j.asOf) sizes.textContent = `, as of ${date(j.asOf, LONG)}`; }).catch(() => {});
  el.append(h('div.page.about', h('h1', 'About this site'),
    h('p', h('strong', 'This site is unofficial and run by students. '), 'Yale Law School does not run it and has not reviewed it. You cannot register or bid here. For anything that affects your degree, rely on the Registrar and your Degree Audit.'),
    h('div.about-parts',
      part('Where the information comes from',
        ['Classes since ', D.terms[0].label, ' come from the ', out('https://courses.law.yale.edu/', 'public YLS course catalog'), ', which the site reads about every four hours', at && `, last on ${at}`, '.', [D.freshness.note, D.freshness.examsNote].filter(Boolean).map((x) => ' ' + x)],
        ['Enrollment is known for past terms since ', D.terms[0].label, sizes, '. Degree requirements come from the YLS Bulletin.']),
      part('What is an estimate',
        `Only the classes listed for ${D.nextTerm.label} are certain. When a course may run after that, and who may teach it, is our estimate from past terms. A course that ran in most recent falls is “Likely” in the fall, in about half of them “Possible”, and in fewer “Unlikely”.`,
        'In tests on past terms, more than three in four “Likely” courses were offered, about one in three “Possible” ones, and about one in eight “Unlikely” ones. A professor we call “Probably” was right more than nine times in ten. We cannot know about leaves, visitors or curriculum plans.'),
      part('The Honors limit',
        'In classes with more than 15 students, at most 40% can receive Honors. With 15 or fewer at the end of add/drop, the professor may choose an exemption, and those classes usually are exempt. Some classes have the limit at any size. Confirm on YLS:Courses.'),
      part('Privacy',
        ['There is no account and no tracking. What you save, and any course evaluations you add, stay in this browser. Clearing your browser data erases them, so ', h('a', { href: '#/data' }, 'download a backup'), '. Anyone who has a link you shared can read what it holds. GitHub hosts the site and can log visits.']),
      part('Report a problem',
        [out(REPO + '/issues', 'Open an issue on GitHub'), ' with the class title and term. You need a free GitHub account. Issues are public, so leave out personal details.']))));
}
