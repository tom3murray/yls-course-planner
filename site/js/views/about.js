// How this works: status, sources, estimates, privacy, limits, contact.
import { h } from '../lib/dom.js';
const REPO = 'https://github.com/tom3murray/yls-course-planner';
const out = (href, text) => h('a', { href, target: '_blank', rel: 'noopener' }, text);
const list = (...xs) => h('ul', xs.map((x) => h('li', x)));
export function mount(el, { D }) {
  const at = D.checkedAt && new Date(D.checkedAt).toLocaleString('en-US', { month: 'long', day: 'numeric', year: 'numeric', hour: 'numeric', minute: '2-digit' });
  el.append(h('div.page.about', h('h1', 'How this works'),
    h('p', h('strong', 'This site is unofficial. '), 'Students built it for other students. Yale Law School did not make it, does not run it and has not reviewed it. You cannot register or bid here. Do that in Yale’s own systems, and rely on the registrar and your Degree Audit for anything that affects your degree.'),

    h('h2', 'Where the information comes from'),
    h('p', 'Course listings come from the ', out('https://courses.law.yale.edu/', 'public YLS course catalog'), `, which anyone can read without signing in. That covers titles, professors, meeting times, units, exams, seat caps and requirements. The planner holds ${D.terms.length} terms, from ${D.terms[0].label} through ${D.nextTerm.label}.`),
    h('p', 'Degree requirements come from the law school’s Bulletin. Rules change, so check the current version before you rely on one.'),

    h('h2', 'How often it updates'),
    h('p', 'The planner is set to read the catalog about every four hours and publish what it finds. If a reading fails, the last good listing stays up.', at && ` The last successful check was ${at}.`),
    h('p', 'Listings can change between checks. ', h('a', { href: '#/changes' }, 'What changed'), ' shows additions, removals and edits.'),

    h('h2', 'What is a listing and what is an estimate'),
    h('p', `Only terms the catalog has published are listings. Everything about a later term is our estimate, and it is marked in purple: `, h('span.tag.guess', 'Estimate')),
    h('dl', [
      ['A course coming back', `We compare each course with how often courses like it have returned: whether it was listed the last time that season came around, how regularly it appears, and who teaches it. Tested on past terms, about four in five courses marked “Very likely” were listed. Records start in ${D.terms[0].label}, and the estimate cannot know about leaves, visitors or curriculum plans.`],
      ['Who will teach it', 'This is based on who taught the course before, and how recently.'],
      ['Black letter', 'There is no official list. The label is a judgment you can change on any course.'],
      ['Honors limit', 'Courses with more than 15 students are limited to 40% Honors. Smaller ones are usually exempt, but the instructor decides. Confirm on YLS:Courses.'],
    ].map(([a, b]) => h('div', h('dt', a), h('dd', b)))),

    h('h2', 'Privacy'),
    list('There is no account. Your schedules, plans, marks and notes are saved in this browser on this device, and the planner does not send them to us.',
      'The planner has no analytics, advertising or tracking cookies. GitHub hosts the site and, like any web host, can log visits, including IP addresses.',
      'A share link holds a copy of what you chose to share. Anyone who has the link can read it.',
      'If you load course evaluations, they stay in your browser and are not published or added to share links.',
      ['Clearing your browser data erases your plan. Save a backup in ', h('a', { href: '#/data' }, 'My data'), ' if you would miss it.']),

    h('h2', 'What it does not know'),
    list('Course evaluations and enrollment counts, which are behind Yale sign-in.', 'Your transcript, waivers, or anything on your Degree Audit.', 'Your chance of getting into a limited or permission course.', 'Courses in other Yale schools.'),

    h('h2', 'Report a problem'),
    h('p', 'If something is wrong or missing, ', out(REPO + '/issues', 'open an issue on GitHub'), '. Include the course title and term. Issues are public, so leave out personal details. You need a free GitHub account.'),
    h('p', 'The code and the course data are ', out(REPO, 'open for anyone to read'), '.')));
}
