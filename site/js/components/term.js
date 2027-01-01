// A word of the school that a new student has not met: underlined with dots where it stands, and a press says in one sentence what it is. The one pattern for the whole site; lists and headings that explain a requirement use the same sentences.
// Rules and their sources: docs/REQUIREMENTS.md.
import { h, announce } from '../lib/dom.js';

export const SAYS = { exp: 'Learning by doing: clinics, externships, and classes that practice lawyers’ work. 6 units in all.', pr: 'The ethics rules that lawyers must follow. One course of at least 2 units.',
  ccc: 'Learning to work with people of other cultures and backgrounds. Orientation was the first of two parts, and one course or clinic that counts is the second.',
  crim: 'Everyone takes one course in criminal law after the first term.', torts: 'Your class takes Torts after the first term.', bl: 'Core legal rules, by our estimate.', honors: 'The top grade. In most classes of more than 15 students, at most 40% can get it. Smaller classes usually have no limit.', crn: 'The number Yale gives each class.' };
const WORDS = [['exp', 'experiential units?'], ['ccc', 'cross-cultural competency'], ['pr', 'professional responsibility'], ['bl', 'black letter']], ANY = new RegExp(`(${WORDS.map(([, w]) => w).join('|')})`, 'i');

let count = 0;
export function term(key, text) {
  const id = 'term' + ++count, tip = h('span.term-tip', { id, popover: 'auto' }, SAYS[key]), btn = h('button.term', { type: 'button', popovertarget: id }, text);
  const shut = () => tip.hidePopover(), esc = (e) => { if (e.key !== 'Escape') return; e.preventDefault(); e.stopPropagation(); shut(); }; // only the sentence closes, not the window it stands in
  tip.addEventListener('beforetoggle', (e) => {
    const on = e.newState === 'open', r = btn.getBoundingClientRect(), low = r.bottom > innerHeight * 0.7, way = on ? 'addEventListener' : 'removeEventListener';
    window[way]('keydown', esc, true); window[way]('scroll', shut, true); if (!on) return;
    Object.assign(tip.style, { left: `${Math.max(12, Math.min(r.left, innerWidth - 312))}px`, top: low ? 'auto' : `${r.bottom + 6}px`, bottom: low ? `${innerHeight - r.top + 6}px` : 'auto' }); announce(SAYS[key]);
  });
  return [btn, tip];
}
/** A line about the limit on Honors, with the word made pressable. */
export const honorsTerm = (text) => { const [a, ...b] = text.split(/\bHonors\b/); return b.length ? [a, term('honors', 'Honors'), b.join('Honors')] : text; };
/** A sentence with each such word made pressable. */
export const explain = (text) => text.split(ANY).map((x) => { const w = WORDS.find(([, w]) => new RegExp(`^${w}$`, 'i').test(x)); return w ? term(w[0], x) : x; });
