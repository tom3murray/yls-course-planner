import { h, mountIn, toast } from '../lib/dom.js';
import { loadEvals, evalsLoaded, evalsInfo, evalFor, evalForProfCourse, profIdOf, importFiles, removeEvals, average } from '../lib/evals.js';

loadEvals(); // fires `evals-changed` if this browser already holds evaluations

const one = (n) => n.toFixed(1);
const parts = (e) => [e.rating != null && `${one(e.rating)} prof`, e.rec != null && `${Math.round(e.rec)}% recommend`, e.work != null && `workload ${one(e.work)}`, e.rating == null && e.value != null && `class value ${one(e.value)}`].filter(Boolean).join(', ');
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
  return h('span.tag.evals-badge', { title: long }, h('span', { 'aria-hidden': 'true' }, (past ? 'Past average: ' : '') + short), h('span.evals-sr', long));
}

/** Where Yale shows them. The registrar's public page "Course Evaluations" links here. Nothing on this site ever reads it. */
export const EVALS_URL = 'https://oce.law.yale.edu/';
export const evalsLink = (text, cls = '') => h('a' + cls, { href: EVALS_URL, target: '_blank', rel: 'noopener' }, text);

export function evalsPanel() {
  const what = h('p'), say = h('p.evals-say', { role: 'alert', hidden: true }), row = h('div.row');
  const tell = (msg, busy) => { say.textContent = msg; say.hidden = !msg; say.classList.toggle('is-busy', !!busy); };
  const input = h('input', { type: 'file', multiple: true, accept: '.html,.htm,text/html,.xlsx,.json,application/json', hidden: true, 'aria-label': 'Evaluations file', onChange: async () => {
    const files = [...input.files]; input.value = ''; if (!files.length) return;
    tell('Reading.', true); pick.disabled = true;
    try { await importFiles(files); tell(''); toast('Evaluations loaded.'); } catch (e) { tell(e.friendly ? e.message : 'That file could not be read. Try again.'); }
    pick.disabled = false; render();
  } });
  const pick = h('button.btn', { type: 'button', onClick: () => input.click() });
  const remove = h('button.btn.link', { type: 'button', onClick: async () => { await removeEvals(); toast('Evaluations removed.'); render(); pick.focus(); } }, 'Remove');
  function render() {
    const i = evalsInfo(); what.hidden = !i;
    what.textContent = i ? `Ratings of ${i.total.toLocaleString('en-US')} ${i.total === 1 ? 'class' : 'classes'} are loaded, in this browser only.${i.saved ? '' : ' This browser would not save them, so they will be gone when you close this tab.'}` : '';
    pick.textContent = i ? 'Add another page' : 'Choose the saved page'; if (i) fold.open = true;
    if (!!i !== remove.isConnected || !pick.isConnected) mountIn(row, pick, i && remove);
  }
  const fold = h('details.evals-how', h('summary', 'Advanced, and optional: see ratings in this planner'),
    h('p', 'You can show the ratings beside each class here, from a page you save yourself. The page is read in this browser and stays in it. No link or backup includes it.'),
    h('ol', h('li', 'On a computer, search on Yale’s site until you see the list of classes you want.'),
      h('li', 'Save that page: Command and S on a Mac, Control and S on Windows.'),
      h('li', 'Choose the saved .html file here. A long list has several pages, and you can add each one.')),
    h('p.muted', 'We have not been able to test this with a real page from Yale, because only signed-in people can see one. If it finds nothing, read the evaluations on Yale’s site instead.'),
    what, say, row, input);
  render(); loadEvals().then(render);
  return fold;
}
