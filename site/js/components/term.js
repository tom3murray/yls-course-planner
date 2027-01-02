// A word of the school that a new student has not met: underlined with dots where it stands, and a press says in one sentence what it is. The one pattern for the whole site; lists and headings that explain a requirement use the same sentences.
// Rules and their sources: docs/REQUIREMENTS.md.
import { RULES } from '../lib/degree.js';
import { h, announce } from '../lib/dom.js';
import { GRADES, inShort } from '../lib/creditfail.js';
import { limitMoved, LIMIT_NEWS } from '../lib/honors.js';

export const SAYS = { get exp() { return `Learning by doing: clinics, externships, and classes that practice lawyers’ work. ${RULES.exp} units in all, in any terms.`; }, get pr() { return `The ethics rules that lawyers must follow. One course of at least ${RULES.pr} units, in any term.`; },
  ccc: 'Learning to work with people of other cultures and backgrounds. Orientation was the first of two parts, and one course or clinic that the catalog marks for it is the second.',
  crim: 'Everyone takes one course in criminal law, in any term after the first.', torts: 'Your class takes Torts after the first term.', bl: 'Core legal rules, by our estimate.', get honors() { return `${GRADES} ${limitMoved() ? `${LIMIT_NEWS}.` : 'In most classes of more than 15 students, at most 40% can get it. Smaller classes usually have no limit.'}`; }, crn: 'The number Yale gives each class.', get cf() { return inShort(); } };
const WORDS = [['exp', 'experiential units?'], ['ccc', 'cross-cultural competency'], ['pr', 'professional responsibility'], ['bl', 'black letter'], ['cf', 'credit/fail']], ANY = new RegExp(`(${WORDS.map(([, w]) => w).join('|')})`, 'i');

let count = 0;
export function term(key, text) {
  const id = 'term' + ++count, tip = h('span.term-tip', { id, popover: 'auto' }), btn = h('button.term', { type: 'button', popovertarget: id }, text);
  const shut = () => tip.hidePopover(), esc = (e) => { if (e.key !== 'Escape') return; e.preventDefault(); e.stopPropagation(); shut(); }; // only the sentence closes, not the window it stands in
  tip.addEventListener('beforetoggle', (e) => {
    const on = e.newState === 'open', r = btn.getBoundingClientRect(), low = r.bottom > innerHeight * 0.7, way = on ? 'addEventListener' : 'removeEventListener';
    window[way]('keydown', esc, true); window[way]('scroll', shut, true); if (!on) return; tip.textContent = SAYS[key]; // only now, so that a page which reads its own line aloud does not read this too
    Object.assign(tip.style, { left: `${Math.max(12, Math.min(r.left, innerWidth - 312))}px`, top: low ? 'auto' : `${r.bottom + 6}px`, bottom: low ? `${innerHeight - r.top + 6}px` : 'auto' }); announce(SAYS[key]);
  });
  return [btn, tip];
}
/** A line about how a class is graded, with the first "Honors" and the first "credit/fail" made pressable. */
export const honorsTerm = (text) => { const had = new Set(); return text.split(/(\bHonors\b|\bcredit\/fail\b)/i).map((x) => { const k = { honors: 'honors', 'credit/fail': 'cf' }[x.toLowerCase()]; return !k || had.has(k) ? x : (had.add(k), term(k, x)); }); };
/** A sentence with each such word made pressable. */
export const explain = (text) => text.split(ANY).map((x) => { const w = WORDS.find(([, w]) => new RegExp(`^${w}$`, 'i').test(x)); return w ? term(w[0], x) : x; });
