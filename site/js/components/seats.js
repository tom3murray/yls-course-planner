// Where the student stands with each class on the Schedule page: what it still needs, the one question "Got a seat?" once results are out, and the classes that are not on the schedule. Loaded after the first screen.
import { h, icon, toast, announce, linkIn, mountIn } from '../lib/dom.js';
import { yaleDay, catalogURL } from '../lib/format.js';
import { halvesWith } from '../lib/relations.js';
import { addOver, phaseFor, stageLine, seatStep, stillOpen, SEATS } from '../lib/bids.js';
import { canAnswer, setResult, forget, offText } from '../lib/results.js';
import { paperOf, workLine } from '../lib/exams.js';
import { openOffering, enrollHow, textOf } from './offer.js';

const ANSWERS = [['', 'Got a seat?'], ['in', 'In'], ['wait', 'Waitlisted'], ['out', 'Not in']];
/** says: () -> what the top of the page now says. */
export function seats(ctx, { heading, says }) {
  const { D, store, term, left } = ctx, { id } = phaseFor(term, yaleDay()), late = id === 'results' || id === 'adddrop', marks = () => store.get().bids[term]?.status ?? {}, asked = () => (open ||= canAnswer(store.get(), term)), was = new Set(), missed = h('ul.next-missed', { role: 'list', 'aria-label': 'Not on this schedule' });
  let open = false; // stays true once it was, so that taking back the last answer does not take away the question
  const act = (fn, said) => { const undo = store.update('schedule', fn); toast(said + left(), { label: 'Undo', onClick: undo }); };
  function set(o, v) { was[marks()[o.crn] === 'wait' ? 'add' : 'delete'](o.crn); // was: waitlisted until now, and so again with "Put back"
    // "Not in" takes the class off the schedule, and the line under My classes has the way back
    const change = (s) => setResult(s, D, o, v); if (v !== 'out') { store.update('schedule', change); return announce(says()); }
    act(change, offText(o, store.get())); const next = missed.querySelector(`[data-f="mb${o.crn}"]`);
    next?.scrollIntoView({ block: 'center' }); (next ?? heading).focus({ preventScroll: true }); // in sight, and clear of the message
  }
  const back = (fn, said) => { act(fn, said); if (!missed.contains(document.activeElement)) (missed.querySelector('button,a') ?? heading).focus({ preventScroll: true }); };
  const ask = (o) => {
    const said = marks()[o.crn], open = !said && stillOpen(o, textOf(o)); if (open || (late && said !== 'wait')) return ''; const text = seatStep(o, id, said, enrollHow(o), textOf(o), D); // the line under the name says already whom to ask, or by when to apply
    return /^See/.test(text) ? h('a', { href: catalogURL(o, D), target: '_blank', rel: 'noopener', 'aria-label': `${text}: ${o.title}, on YLS:Courses` }, text) : text;
  };
  return {
    shut: addOver(term), // nothing can be added any more, so nothing is suggested
    stage: () => linkIn(stageLine(term), 'YLS:Courses', SEATS),
    work: (mine) => workLine(mine, true, paperOf(store.get(), term)),
    /** From the top of the page to the first question, which stands below the week. null once one is answered. */
    step(o) {
      const x = store.schedOf(term), paper = x.list[x.active].paper?.includes(o.crn) && h('span.is-advice', 'Choose the paper, not the exam'), l = [ask(o), paper].filter(Boolean);
      return l.length ? l.map((t, i) => [i > 0 && ' ', t]) : '';
    },
    get pick() { return asked() && ((o) => { const now = marks()[o.crn] ?? ''; return h('select.input.seat-pick' + (now ? '' : '.is-unset'), { 'aria-label': `Your seat in ${o.title}`, 'data-f': 's' + o.crn, onChange: (e) => set(o, e.target.value || null) }, ANSWERS.map(([v, text]) => h('option', { value: v, selected: v === now }, text))); }); },
    /** What stands under the classes: those that are off the schedule, one quiet line each, then where one's seats show, and the school's notice when it is about a waitlist the student is on. */
    foot(mine) {
      const x = store.schedOf(term), m = marks(), swap = store.get().bids[term]?.swap ?? {}, all = (x.list[x.active].out ?? []).map((c) => D.offering.get(term + '-' + c)).filter(Boolean), half = (o) => /fieldwork/i.test(o.title) && all.some((y) => halvesWith(y, all).includes(o));
      const l = all.filter((o) => !half(o) && (m[o.crn] === 'wait' || !x.list[x.active].picks.includes(swap[o.crn]))); missed.hidden = !l.length; // one that another class replaced needs no line
      mountIn(missed, l.map((o) => { return h('li', h('p', m[o.crn] === 'wait' ? 'Waitlisted: ' : 'Not in: ', h('button.offer-title', { type: 'button', 'data-f': 'm' + o.crn, onClick: () => openOffering(o, ctx) }, o.title), halvesWith(o, all).length > 0 && ' and its fieldwork'),
        h('button.btn.link', { type: 'button', 'data-f': 'mb' + o.crn, 'aria-label': `Put back ${o.title}`, onClick: () => back((s) => setResult(s, D, o, m[o.crn] === 'wait' || was.has(o.crn) ? 'wait' : null), `${o.title} is back on your schedule`) }, 'Put back'), // still on its waitlist
        h('button.btn.icon-btn', { type: 'button', 'data-f': 'mx' + o.crn, 'aria-label': `Remove ${o.title} from this list`, onClick: () => back((s) => forget(s, D, o), `${o.title} removed`) }, icon('x'))); }));
      return [l.length > 0 && missed, late && mine.some((o) => !m[o.crn]) && h('p.next-held', 'We cannot see who has a seat. ', h('a', { href: SEATS, target: '_blank', rel: 'noopener' }, 'YLS:Courses'), ' shows yours after you sign in.'),
        late && !D.freshness.old && /wait/i.test(D.notice) && mine.some((o) => m[o.crn] === 'wait') && h('p.next-held', `YLS:Courses says: “${D.notice}”`)].filter(Boolean);
    },
  };
}
