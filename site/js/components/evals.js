import { h, mountIn, toast } from '../lib/dom.js';
import { loadEvals, evalsLoaded, evalsInfo, evalFor, evalForProfCourse, profIdOf, importFiles, removeEvals, average } from '../lib/evals.js';
import { EVALS_URL, evalPage, pagesOfCourse, pagesOfProf, pageFor } from '../lib/evalpages.js';
import { surnames, termLabel } from '../lib/format.js';

loadEvals(); // fires `evals-changed` if this browser already holds evaluations

const one = (n) => n.toFixed(1);
const parts = (e) => [e.rating != null && `professor ${one(e.rating)} of 5`, e.rec != null && `${Math.round(e.rec)}% recommend`, e.work != null && `workload ${one(e.work)} of 5`, e.rating == null && e.value != null && `class time ${one(e.value)} of 5`].filter(Boolean).join(', ').replace(/^./, (c) => c.toUpperCase());
export const ratingWords = (o) => { const e = evalFor(o); return e ? parts(e) : ''; };
const spoken = (e) => [e.rating != null && `professor rated ${one(e.rating)} out of 5`, e.rec != null && `${Math.round(e.rec)} percent recommend`, e.work != null && `workload ${one(e.work)} out of 5`, e.value != null && `class time value ${one(e.value)} out of 5`, e.n > 0 && `${e.n} responses`].filter(Boolean).join(', ');

export function evalBadge(o) {
  if (!o || !evalsLoaded()) return null;
  let e = evalFor(o), past = false;
  if (!e) {
    // No evaluation for this section: average each listed professor's past sections of this course.
    const each = (o.prof ?? []).map((name) => evalForProfCourse(profIdOf(name), o.g)).filter(Boolean);
    if (!each.length) return null;
    e = each.length === 1 ? each[0] : average(each.map((x) => ({ ...x, term: '' })));
    past = true;
  }
  const short = parts(e); if (!short) return null;
  const long = (past ? 'Past average for this professor teaching this course: ' : 'Evaluation of this section: ') + spoken(e) + '. From evaluations loaded in this browser.';
  return h('span.tag.evals-badge', { title: long }, h('span', { 'aria-hidden': 'true' }, (past ? 'Past average: ' + short[0].toLowerCase() + short.slice(1) : short)), h('span.evals-sr', long));
}

const away = (href, text, props) => h('a', { href, target: '_blank', rel: 'noopener noreferrer', ...props }, text);
export const evalsLink = (text) => away(EVALS_URL, text);
/** A link to Yale's page for one class. */
export const pageLink = (o, text = `${surnames(o.prof)}, ${termLabel(o.t)}`) => away(evalPage(o), text, { 'aria-label': `${text}: evaluations of ${o.title} on Yale’s site, opens in a new tab` });

const SHOWN = 3;
const line = (list, text, q) => list.length > 0 && h('p.evals-line.no-print', 'Student evaluations (Yale sign-in): ', list.slice(0, SHOWN).map((o, i) => [i ? '; ' : '', pageLink(o, text(o))]), list.length > SHOWN && ['; ', h('a', { href: '#/evals/' + encodeURIComponent(q), 'aria-label': `More classes: evaluations of ${q}` }, 'more classes')]);
export const courseEvals = (g, D) => line(pagesOfCourse(g, D), (o) => `${surnames(o.prof)}, ${termLabel(o.t)}`, g.title);
export const profEvals = (p, D) => line(pagesOfProf(p, D), (o) => `${o.title}, ${termLabel(o.t)}`, p.name);
/** For one class of next semester or the past: its professor's latest evaluations, in this course if there are any. */
export function classEvals(o, D) {
  const x = pageFor(o, D); if (!x) return null;
  const who = surnames(x.prof.filter((n) => o.prof.includes(n)));
  return line([x], () => `${who}${x.g === o.g ? '' : ` in ${x.title}`}, ${termLabel(x.t)}`);
}

export function evalsPanel() {
  const what = h('p.evals-have'), say = h('p.evals-say', { role: 'alert', hidden: true }), row = h('div.row');
  const tell = (msg, busy) => { say.textContent = msg; say.hidden = !msg; say.classList.toggle('is-busy', !!busy); };
  const input = h('input', { type: 'file', multiple: true, accept: '.html,.htm,text/html,.webarchive,.mhtml,.xlsx,.json,application/json', hidden: true, 'aria-label': 'Evaluations file', onChange: async () => {
    const files = [...input.files]; input.value = ''; if (!files.length) return;
    tell('Reading.', true); pick.disabled = true;
    try { await importFiles(files); tell(''); toast('Ratings loaded.'); } catch (e) { tell(e.friendly ? e.message : 'That file could not be read. Try again.'); }
    pick.disabled = false; render();
  } });
  const pick = h('button.btn', { type: 'button', onClick: () => input.click() });
  const remove = h('button.btn.link', { type: 'button', onClick: async () => { await removeEvals(); toast('Ratings removed.'); render(); pick.focus(); } }, 'Remove');
  const sample = h('figure.evals-sample', h('figcaption', 'Example with invented numbers'), h('p', h('strong', 'Law of Teapots'), ', Professor Example'), h('span.tag', parts({ rating: 4.5, rec: 90 })));
  function render() {
    const i = evalsInfo(), hits = i && i.matched + i.older; what.hidden = !i; sample.hidden = !!i;
    what.textContent = i ? `Ratings of ${i.total.toLocaleString('en-US')} ${i.total === 1 ? 'class' : 'classes'} are loaded, in this browser only.${hits ? '' : ' None of them is a class in this planner, so nothing shows yet.'}${i.saved ? '' : ' This browser would not save them, so they will be gone when you close this tab.'}` : '';
    pick.textContent = i ? 'Add another page' : 'Choose the saved page'; if (i) fold.open = true;
    if (!!i !== remove.isConnected || !pick.isConnected) mountIn(row, pick, i && remove);
  }
  const fold = h('details.evals-how', h('summary', 'Show ratings in this planner (not tested yet)'),
    h('p', 'Save a list of classes from Yale’s site, choose the file here, and those classes show their ratings in this planner. The file stays in this browser.'), sample,
    h('ol', h('li', 'On a computer, ', evalsLink('open Yale’s site'), ', sign in and search, until you see a list of classes.'),
      h('li', 'Save that page with Control and S, or Command and S on a Mac.'),
      h('li', 'Choose the saved file here. If the list has more pages, add each one.')),
    h('p.muted.small', 'We could not test this with a real page from Yale, so it may find nothing. The links above work without it.'),
    what, say, row, input);
  render(); loadEvals().then(render);
  return fold;
}
