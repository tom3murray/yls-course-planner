import { h, toast } from '../lib/dom.js';
import { date, termLabel } from '../lib/format.js';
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

let scriptText = null;
const script = () => (scriptText ??= fetch(new URL('../../tools/evals-export.js', import.meta.url)).then((r) => { if (!r.ok) throw new Error(r.status); return r.text(); }).catch((e) => { scriptText = null; throw e; }));

export function evalsImportPanel() {
  script().catch(() => {}); // fetched early so copying happens directly on the click
  const status = h('div.evals-status', { role: 'status' });
  const error = h('p.evals-error', { role: 'alert', hidden: true });
  const manual = h('textarea.input.evals-script', { readonly: true, rows: 6, hidden: true, 'aria-label': 'Export script' });
  const fail = (msg) => { error.textContent = msg; error.hidden = !msg; };

  const copy = h('button.btn', { type: 'button', onClick: async () => {
    let text;
    try { text = await script(); } catch { return fail('The script did not download. Check your connection and try again.'); }
    fail('');
    try { await navigator.clipboard.writeText(text); toast('Script copied'); }
    catch { manual.value = text; manual.hidden = false; manual.focus(); manual.select(); fail('Your browser did not allow copying. The script is selected below; copy it yourself.'); }
  } }, 'Copy script');

  const take = async (file) => {
    if (!file) return;
    fail(''); status.replaceChildren(h('p', 'Reading the file…'));
    try { await importFile(file); toast('Evaluations loaded'); } catch (e) { fail(e.friendly ? e.message : 'Something went wrong reading that file. Try again.'); }
    render();
  };
  const input = h('input', { type: 'file', accept: '.json,.xlsx,application/json', class: 'evals-file', onChange: (e) => { take(e.target.files[0]); e.target.value = ''; } });
  const drop = h('label.evals-drop', {
    onDragover: (e) => { e.preventDefault(); drop.classList.add('over'); },
    onDragleave: () => drop.classList.remove('over'),
    onDrop: (e) => { e.preventDefault(); drop.classList.remove('over'); take(e.dataTransfer.files[0]); },
  }, h('strong', 'Choose your file, or drop it here'), h('span.muted.small', 'The .json file from the script, or the planner spreadsheet (.xlsx)'), input);

  function render() {
    const i = evalsInfo();
    if (!i) return status.replaceChildren(h('p.muted', 'No evaluations are loaded.'));
    status.replaceChildren(...[
      h('p', h('strong', `Evaluations loaded ${date(i.loadedAt, { month: 'short', day: 'numeric', year: 'numeric' })}. `),
        `${i.matched} of ${i.total} evaluated sections in your ${i.source} match courses in this planner` + (i.older ? `, and ${i.older} older ones count toward past averages.` : '.')),
      !i.matched && !i.older && h('p', `None match yet. The planner's catalog starts in ${termLabel('202303')}, so export a recent file.`),
      !i.saved && h('p', 'This browser would not save them, so they will be gone when you close this tab.'),
      h('button.btn', { type: 'button', onClick: async () => { await removeEvals(); toast('Evaluations removed'); render(); } }, 'Remove evaluations')].filter(Boolean));
  }
  const el = h('section.evals.stack', { 'aria-label': 'Course evaluations' },
    h('h2', 'Course evaluations'),
    h('p', 'Evaluations are behind Yale sign-in, so this site does not publish them. You can load your own copy. It stays in this browser: it is not uploaded, not included in share links, and you can remove it at any time.'),
    status,
    h('ol.evals-steps',
      h('li', 'On a computer, open ', h('a', { href: 'https://oce.law.yale.edu/', target: '_blank', rel: 'noopener' }, 'oce.law.yale.edu'), ' and sign in until you see the evaluation search page.'),
      h('li', 'Copy the export script.', h('div.row', copy)),
      h('li', 'On the evaluations page, open the browser console (in Chrome: View, Developer, JavaScript Console). Paste the script and press Enter. If Chrome refuses the paste, type “allow pasting” first.'),
      h('li', 'A panel appears on the page. The quick export collects summary scores in a few minutes. The full export adds workload and response counts and takes longer. Neither collects written comments.'),
      h('li', 'Download the file, then load it here. You can delete the download afterwards.')),
    manual, drop, error);
  render();
  const refresh = () => (el.isConnected ? render() : removeEventListener('evals-changed', refresh));
  addEventListener('evals-changed', refresh);
  return el;
}
