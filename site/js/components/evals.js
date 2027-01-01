import { h, toast } from '../lib/dom.js';
import { loadEvals, evalsLoaded, evalsInfo, evalFor, evalForProfCourse, profIdOf, removeEvals, average } from '../lib/evals.js';
import { EVALS_URL, evalPage, hasPage, pagesOfCourse, pagesOfProf, pagesFor } from '../lib/evalpages.js';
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
const line = (list, text, q, more) => list.length > 0 && h('p.evals-line.no-print', 'Student evaluations (Yale sign-in): ', list.slice(0, SHOWN).map((o, i) => [i ? '; ' : '', pageLink(o, text(o))]), list.length > SHOWN && ['; ', h('a', { href: '#/evals/' + encodeURIComponent(q), 'aria-label': `More classes: evaluations of ${q}` }, 'more classes')], more);
export const courseEvals = (g, D) => line(pagesOfCourse(g, D), (o) => `${surnames(o.prof)}, ${termLabel(o.t)}`, g.title);
export function profEvals(p, D) {
  const l = pagesOfProf(p, D), past = p.off.filter((o) => o.t < D.next), rare = past.some((o) => o.prof.length && !hasPage(o, D)) && 'Clinics and reading groups rarely have any.', late = past.findLast((o) => hasPage(o, D));
  if (!l.length) return past.length > 0 && h('p.evals-line.no-print', `Student evaluations: ${late ? `${termLabel(late.t)} may not be posted yet.` : 'none that we know of.'} `, rare);
  return line(l, (o) => `${o.title}, ${termLabel(o.t)}`, p.name, rare && '. ' + rare);
}
/** For one class of next semester or the past: its professor's latest evaluations. Where they have none in this course, whoever taught it last is named too. */
export function classEvals(o, D) {
  const all = pagesFor(o, D), l = all.slice(0, all[0]?.elsewhere ? 2 : 1), who = ({ x, other }) => surnames(other ? x.prof : x.prof.filter((n) => !o.prof.length || o.prof.includes(n)));
  return line(l.map((p) => p.x), (x) => { const p = l.find((y) => y.x === x); return `${who(p)}${p.elsewhere ? ` in ${x.title}` : ''}, ${termLabel(x.t)}`; });
}

/** Ratings that a student loaded before 2027, when this site still took them: how many, and the way to delete them. Empty for everyone else. */
export function evalsKept() {
  const el = h('p.evals-have'), draw = () => { const i = evalsInfo(); el.hidden = !i; if (i) el.replaceChildren(`You loaded ratings of ${i.total.toLocaleString('en-US')} ${i.total === 1 ? 'class' : 'classes'}. They show here, in this browser only. `, h('button.btn.link', { type: 'button', onClick: async () => { await removeEvals(); toast('Ratings deleted.'); draw(); document.querySelector('.evals h1')?.focus(); } }, 'Delete them')); };
  draw(); loadEvals().then(draw); return el;
}
