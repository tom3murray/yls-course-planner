// About this site: who runs it, where the information comes from, what the record words mean, privacy, contact. One screen.
import { h } from '../lib/dom.js';
import { sizesEnd, sizesOld } from '../lib/sizes.js';
import { date, termLabel } from '../lib/format.js';
import { ruleNews } from '../lib/dates.js';

// The repository follows from the address of the site, which is set in one place: og:url in index.html.
const repo = () => document.querySelector('meta[property="og:url"]').content.replace(/^https:\/\/([\w-]+)\.github\.io\/([^/]+)\/$/, 'https://github.com/$1/$2'), LONG = { month: 'long', day: 'numeric', year: 'numeric' };
const out = (href, text) => h('a', { href, target: '_blank', rel: 'noopener' }, text);
const part = (title, ...ps) => h('section', h('h2', title), ps.map((p) => h('p', p)));

export function mount(el, { D }) {
  const at = D.checkedAt && new Date(D.checkedAt).toLocaleString('en-US', { ...LONG, hour: 'numeric', minute: '2-digit' });
  const end = sizesEnd(D);
  el.append(h('div.page.about', h('h1', 'About this site'),
    h('p', h('strong', 'Students run this site. Yale Law School does not, and has not reviewed it. '), 'You cannot register or bid here. For anything that affects your degree, ask the registrar and check your Degree Audit, Yale’s own record.'),
    h('div.about-parts',
      part('Where the facts come from',
        ['Classes since ', D.goesBack ? termLabel(D.goesBack) : D.terms[0].label, ' come from the ', out('https://courses.law.yale.edu/', 'public YLS course catalog'), '. The site tries to read it several times a day', at && `, last on ${at}`, '.', D.freshness.examsOld && D.freshness.examsOn && ` Exam dates were last read on ${D.freshness.examsOn}.`],
        ['The number of students in each past class also comes from Yale', end && `, up to ${termLabel(end)}`, `. ${sizesOld(D) ? 'Yale shows newer numbers only after sign-in, so lists are no longer ordered by size. ' : ''}`, 'The degree requirements come from the YLS Bulletin and the registrar', ruleNews.at ? `. The site compared them with Yale’s pages on ${date(ruleNews.at, LONG)}${ruleNews.changed.length ? '. Yale no longer words these the way we know them, so ask the registrar: ' + ruleNews.changed.map((x) => x.what).join('; ') : ' and found every one'}` : '', '.']),
      part('When a course has run',
        `Yale has listed classes up to ${D.nextTerm.label}. For later semesters we do not guess. We say in how many of the last 4 falls and springs a course ran, who taught it, and how many enrolled.`,
        '“Every fall” means each of them, “Most falls” more than half, “Some falls” half or fewer, and “Not lately” neither of the last two. A newer course is counted from its first semester. A course can still change or stop.'),
      part('The limit on Honors',
        'In a class of more than 15 students, at most 40% can get Honors. With 15 or fewer the professor can lift that limit, and those classes usually have none, but in some classes it always applies. Check the class on YLS:Courses.'),
      part('Privacy',
        ['There is no account and no tracking. What you save stays in this browser, and clearing your browser data erases it, so ', h('a', { href: '#/data/backup' }, 'keep a backup'), '. Whoever has a link you shared can read what is in it. GitHub hosts the site and can log visits.']),
      part('Report a mistake',
        [out(repo() + '/issues', 'Write to us on GitHub'), ' with the class and the semester. It needs a free account, and anyone can read it.']))));
}
