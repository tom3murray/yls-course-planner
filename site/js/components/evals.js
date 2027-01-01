import { h, mountIn, toast } from '../lib/dom.js';
import { loadEvals, evalsLoaded, evalsInfo, evalFor, evalForProfCourse, profIdOf, importFile, removeEvals, average } from '../lib/evals.js';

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

let text = null; // the script a signed-in student can run on Yale's evaluations page
const script = () => (text ??= fetch(new URL('../../tools/evals-export.js', import.meta.url)).then((r) => { if (!r.ok) throw new Error(r.status); return r.text(); }).catch((e) => { text = null; throw e; }));

export function evalsPanel() {
  const what = h('p'), say = h('p.evals-say', { role: 'alert', hidden: true }), row = h('div.row');
  const tell = (msg, busy) => { say.textContent = msg; say.hidden = !msg; say.classList.toggle('is-busy', !!busy); };
  const input = h('input', { type: 'file', accept: '.xlsx,.json,application/json', hidden: true, 'aria-label': 'Evaluations file', onChange: async () => {
    const file = input.files[0]; input.value = ''; if (!file) return;
    tell('Reading the file.', true); pick.disabled = true;
    try { await importFile(file); tell(''); toast('Evaluations loaded.'); } catch (e) { tell(e.friendly ? e.message : 'That file could not be read. Try again.'); }
    pick.disabled = false; render();
  } });
  const pick = h('button.btn', { type: 'button', onClick: () => input.click() });
  const remove = h('button.btn.link', { type: 'button', onClick: async () => { await removeEvals(); toast('Evaluations removed.'); render(); pick.focus(); } }, 'Remove');
  function render() {
    const i = evalsInfo();
    what.textContent = !i ? 'Yale keeps course evaluations private, so this site has none. Add your own copy from Yale to see ratings beside each class. Only you will see them: the file stays in this browser, and no backup or shared link includes it.'
      : `Evaluations of ${i.total.toLocaleString('en-US')} classes are loaded, in this browser only.${i.saved ? '' : ' This browser would not save them, so they will be gone when you close this tab.'}`;
    pick.textContent = i ? 'Choose another file' : 'Choose a file';
    if (!!i !== remove.isConnected || !pick.isConnected) mountIn(row, pick, i && remove);
  }
  const box = h('textarea.input.evals-script', { readonly: true, rows: 5, hidden: true, 'aria-label': 'Evaluations script' }), problem = h('p.evals-say', { role: 'alert', hidden: true });
  const fail = (msg) => { problem.textContent = msg; problem.hidden = false; };
  const copy = h('button.btn', { type: 'button', onPointerenter: () => script().catch(() => {}), onClick: async () => { // fetched early, so that copying happens directly on the click
    problem.hidden = true; let t; try { t = await script(); } catch { return fail('The script did not download. Check your connection and try again.'); }
    try { await navigator.clipboard.writeText(t); toast('Script copied.'); } catch { box.value = t; box.hidden = false; box.focus(); box.select(); fail('Your browser did not allow copying. The script is selected below, so copy it yourself.'); }
  } }, 'Copy script');
  const el = h('section', h('h2', 'Course evaluations'), what, say, row, input,
    h('details.evals-how', h('summary', 'How to get your copy from Yale'),
      h('ol',
        h('li', 'On a computer, open ', h('a', { href: 'https://oce.law.yale.edu/', target: '_blank', rel: 'noopener' }, 'oce.law.yale.edu'), ' in Chrome and sign in until you see the search page.'),
        h('li', 'Copy this script, which collects the evaluations you can already see there.', copy, problem, box),
        h('li', 'On the search page, open Chrome’s console: Command, Option and J on a Mac, or Control, Shift and J on Windows. Paste the script and press Enter. If Chrome blocks the paste, type “allow pasting” first.'),
        h('li', 'Download the file it makes, then choose it above.'))));
  render(); loadEvals().then(render);
  return el;
}
