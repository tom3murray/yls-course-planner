// About this site: who runs it, where the information comes from, what the record words mean, privacy, contact. One screen.
import { contact, h } from '../lib/dom.js';
import { sizesEnd, sizesOld } from '../lib/sizes.js';
import { date, termLabel } from '../lib/format.js';
import { ruleNews } from '../lib/dates.js';
import { limitMoved, LIMIT_NEWS } from '../lib/honors.js';

const LONG = { month: 'long', day: 'numeric', year: 'numeric' };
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
        ['The number of students in each past class also comes from Yale', end && `, up to ${termLabel(end)}`, `. ${sizesOld(D) ? 'Lists are no longer ordered by size, because these numbers are old. ' : ''}`, 'The degree requirements come from the YLS Bulletin and the registrar', ruleNews.at ? `. The site compared them with Yale’s pages on ${date(ruleNews.at, LONG)}${ruleNews.more ? `. Yale has changed what it says about the degree since ${date(ruleNews.more.since, LONG)}, so ask the registrar` : ''}${ruleNews.changed.length ? '. Yale no longer words these the way we know them, so ask the registrar: ' + ruleNews.changed.map((x) => x.what).join('; ') : ruleNews.more ? '' : ' and found the sentences these rules rest on'}` : '', '.']),
      part('When a course has run',
        `Yale has listed classes up to ${D.nextTerm.label}. For later semesters we do not guess. We say in how many of the last 4 falls and springs a course ran, who taught it, and how many enrolled.`,
        '“Every fall” means each of them, “Most falls” more than half, “Some falls” half or fewer, and “Not in the last 2 falls” neither of the two latest. A course that was first listed in these years is counted from its first semester. Next semester counts once bidding for it opens, because classes are still added until then. A course can still change or stop.'),
      part('The limit on Honors',
        limitMoved() ? `${LIMIT_NEWS}.` : 'In a class of more than 15 students, at most 40% can get Honors. With 15 or fewer the professor can lift that limit, and those classes usually have none, but in some classes it always applies. Check the class on YLS:Courses.'),
      part('Privacy',
        ['There is no account and no tracking. What you save stays in this browser. Clearing your browser data erases it, and so does closing a private window, so ', h('a', { href: '#/data/backup' }, 'keep a backup'), '. Whoever has a link you shared can read what is in it. GitHub hosts the site and can log visits.']),
      part('Report a mistake',
        [out(contact(), 'Write to us on GitHub'), ' with the class and the semester. It needs a free account, and anyone can read it.']))));
}
