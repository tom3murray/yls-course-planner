// Bidding and add/drop: what to do now and by when. Until bidding closes, a ranked list; after that, results and add/drop.
import * as dom from '../lib/dom.js';
import { h, icon, toast, dialog, mountIn } from '../lib/dom.js';
import { loadChanges } from '../lib/changes.js';
import { meets, units, andList, date, termLabel, nextTermCode, yaleDay } from '../lib/format.js';
import { togglePick } from '../lib/store.js';
import { loadDesc } from '../lib/data.js';
import { descText } from '../lib/desc.js';
import { conflicts, totals } from '../lib/schedule.js';
import { openOffering } from '../components/offer.js';
import { phaseFor, datesFor, candidates, cancelled, bidPlan, bidsOf, move, alternatives, detectMaterials, listText } from '../lib/bids.js';

const near = { weekday: 'long', month: 'long', day: 'numeric' }, far = { month: 'long', day: 'numeric' };
// "Tuesday, January 26", or "about January 26" when the date is not firm.
const day = (x, iso = x.start) => (x.approx ? 'about ' + date(iso, far) : date(iso, near));

/** What to do now and by when: {text, more, used: ids of the dates it already gives}. */
export function nowText(phase, name, today) {
  const at = (id) => phase.dates.find((x) => x.id === id), bid = at('bidding'), add = at('adddrop'), confirm = at('confirm');
  const rules = 'Add and drop classes on Yale Hub.', waitlist = 'Answer any waitlist offer you get.';
  const closed = `Bidding is closed. If you missed it, you can still add classes with open seats ${phase.id === 'adddrop' ? 'until' : `from ${day(add)} to`} ${day(add, add.end)}.`;
  switch (phase.id) {
    case 'before': return { text: `Put your ${name} classes in order, then submit them on YLS:Courses from ${day(bid)} to ${day(bid, bid.end)}.`, more: 'That is bidding: you rank the classes you want, and where seats are limited your rank counts.', used: ['bidding'] };
    case 'bidding': return { text: `Submit your ranked list on YLS:Courses by ${day(bid, bid.end)}.`, more: 'You cannot change your cart after you submit it, and a cart you do not submit is not considered.', used: ['bidding'] };
    case 'review': return { text: closed, more: `Results and waitlist offers come out ${at('results').approx ? '' : 'on '}${day(at('results'))}.`, used: ['bidding', 'review', 'results', 'adddrop'] };
    case 'results': return today <= confirm.start
      ? { text: closed, more: `Got into a class marked “cannot be dropped”? Confirm it by ${day(confirm)}. ${waitlist}`, used: ['results', 'confirm', 'adddrop'] }
      : { text: closed, more: `${waitlist} ${rules}`, used: ['results', 'adddrop'] };
    case 'adddrop': return { text: closed, more: `${waitlist} ${rules}`, used: ['adddrop'] };
    default: return { text: `Add/drop for ${name} has ended, so there is nothing to do now.`, used: ['adddrop'] };
  }
}
/** The next dated step in a few words, for the schedule page. '' when none is left this term. */
export function nextStep(term, today = yaleDay()) {
  const { id, dates } = phaseFor(term, today), at = (k) => dates.find((x) => x.id === k), d = (iso) => date(iso, far), about = (x) => (x.approx ? 'about ' : '');
  const span = (x) => about(x) + d(x.start) + ' to ' + (x.start.slice(0, 7) === x.end.slice(0, 7) ? +x.end.slice(8) : d(x.end)), bid = at('bidding'), add = at('adddrop'), confirm = at('confirm');
  switch (id) {
    case 'before': return `Bidding runs ${span(bid)}`;
    case 'bidding': return `Submit your bids by ${about(bid)}${d(bid.end)}`;
    case 'review': return `Bidding results: ${about(at('results'))}${d(at('results').start)}`;
    case 'results': return today <= confirm.start ? `Confirm no-drop classes by ${about(confirm)}${d(confirm.start)}` : `Add/drop runs ${span(add)}`;
    case 'adddrop': return `Add/drop ends ${about(add)}${d(add.end)}`;
    default: return '';
  }
}

export function mount(el, { D, store }) {
  const term = D.next, name = D.nextTerm.label;
  const root = h('div.page.bid'); el.append(root);
  let desc = null, failed = false, drag = null;
  const gone = new Map(); // crn -> title of a section removed from the catalog
  const at = (key) => root.querySelector(`[data-key="${key}"]:not(:disabled)`);
  const span = (t) => (t.lo === t.hi ? String(t.lo) : `${t.lo} to ${t.hi}`), word = (t) => (t.hi === 1 ? 'unit' : 'units');
  const edit = (what, fn) => store.update(what, (s) => { const b = bidsOf(s, term); fn(b); s.bids[term] = b; });
  const link = (o) => h('button.offer-title.bid-title', { type: 'button', 'data-key': 'open' + o.crn, onClick: () => openOffering(o, { D, store }) }, o.title);
  const facts = (o, more) => [h('p', andList(o.prof) || 'Professor not posted'), h('p.small.muted', [meets(o.m), units(o), 'CRN ' + o.crn, o.req.includes('nodrop') && 'cannot be dropped', more].filter(Boolean).join(', '))];
  const warn = (text) => h('p.bid-warn', icon('warn'), h('span', text));

  // Move one choice, keep the keyboard where it was and say where the course landed.
  function reorder(cat, items, from, to, dir) {
    const o = items[from];
    edit('rank', (b) => { b.order = { ...b.order, [cat]: move(items.map((x) => x.crn), from, to) }; });
    (at(dir + o.crn) ?? at((dir === 'up' ? 'down' : 'up') + o.crn) ?? root.querySelector('h1'))?.focus();
    dom.announce(`${o.title} is now choice ${to + 1}`);
  }

  function ranked(c, s, list, listed) {
    return h('ol.bid-list', c.items.map((o, i) => {
      const backups = c.id === 'limited' ? alternatives({ D, state: s, term, target: o, keep: list.filter((x) => x !== o), listed: list, max: 2 }) : [];
      const arrow = (dir, to) => h('button.btn.icon-btn.bid-' + dir, { type: 'button', 'data-key': dir + o.crn, disabled: to < 0 || to >= c.items.length, 'aria-label': `Move ${o.title} ${dir}`, onClick: () => reorder(c.id, c.items, i, to, dir) }, icon('down'));
      return h('li.bid-item', {
        draggable: 'true',
        onDragstart: (e) => { drag = { cat: c.id, i }; e.dataTransfer.setData('text/plain', o.title); },
        onDragover: (e) => { if (drag?.cat === c.id) e.preventDefault(); },
        onDrop: (e) => { if (drag?.cat !== c.id) return; e.preventDefault(); reorder(c.id, c.items, drag.i, i, 'up'); },
      },
      h('span.bid-rank', h('span.sr-only', 'Choice '), String(i + 1)),
      h('div.bid-body', link(o), facts(o),
        backups.length > 0 && h('div.small', 'Possible backup with no time clash: ', backups.map((b) => h('div', link(b)))),
        h('button.btn.link.small', { type: 'button', 'data-key': 'out' + o.crn, 'aria-label': `Leave out of this list: ${o.title}`, onClick: () => { const l = c.items, near = l[i + 1] ?? l[i - 1]; edit('leave out', (b) => { b.skip = { ...b.skip, [o.crn]: true }; }); (at('out' + near?.crn) ?? root.querySelector('[data-key^=out]') ?? root.querySelector('h1')).focus(); dom.announce(`${o.title} left out. You can put it back below the list.`); } }, 'Leave out of this list')),
      c.items.length > 1 && h('div.bid-arrows', arrow('up', i - 1), arrow('down', i + 1)));
    }));
  }
  function checklist(s, list) {
    const found = list.map((o) => [o, desc && detectMaterials(descText(desc[o.crn]))]).filter((x) => x[1]);
    const done = bidsOf(s, term).done;
    return h('section', h('h2', 'Materials to prepare'),
      !desc ? h('p.muted', failed ? 'Course descriptions did not load. Reload the page, or check each description on YLS:Courses.' : 'Reading course descriptions.')
        : !found.length ? h('p.muted', 'We detected no extra materials for these courses. Check each description to be sure.')
          : [h('p.small.muted', 'Detected from course descriptions, so read each description before relying on this.'),
            h('ul.bid-check', found.map(([o, m]) => h('li', h('label', h('input', { type: 'checkbox', checked: !!done[o.crn], 'data-key': 'done' + o.crn, onChange: (e) => edit('materials', (b) => { b.done = { ...b.done, [o.crn]: e.target.checked }; }) }),
              h('span', h('strong', o.title), h('span.small.muted', ` Detected: ${m.needs.join(', ')} (“${m.quote}”)`))))))]);
  }
  async function copy(text) {
    try { await navigator.clipboard.writeText(text); toast('Copied your list.'); } catch { dialog('Copy your list', h('textarea.input', { rows: 14, readonly: true, 'aria-label': 'Your list' }, text)); }
  }
  function results(s, list, marks) {
    const b = bidsOf(s, term), live = list.filter((o) => !b.skip[o.crn]);
    const held = live.filter((o) => b.status[o.crn] === 'in'), t = totals(held);
    const set = (o, v) => { edit('result', (x) => { x.status = { ...x.status }; if (x.status[o.crn] === v) delete x.status[o.crn]; else x.status[o.crn] = v; });
      const n = v !== 'in' && at(v + o.crn)?.closest('li').querySelectorAll('.bid-alts li').length; if (n) dom.announce(`${n} replacement${n === 1 ? '' : 's'} listed below.`); }; // they appear without a word otherwise
    return h('section', h('h2', marks ? 'Your results' : `Your ${name} classes`),
      held.length > 0 ? h('p', `You are in ${span(t)} ${word(t)} so far.`) : marks && !live.some((o) => b.status[o.crn]) && h('p', 'Mark where you got in. For a class you missed, we list what still fits.'),
      conflicts(held).map(([x, y]) => warn(`You are in both ${x.title} and ${y.title}, which meet at the same time.`)),
      h('ul.bid-list', live.map((o) => {
        const st = marks && b.status[o.crn], lost = st === 'wait' || st === 'out';
        const alts = lost ? alternatives({ D, state: s, term, target: o, keep: held, listed: live, after: true, max: 4 }) : [];
        return h('li.bid-item.bid-result', h('div.bid-body', link(o), facts(o)),
          marks && h('div.seg', { role: 'group', 'aria-label': 'Result for ' + o.title }, [['in', 'In'], ['wait', 'Waitlisted'], ['out', 'Not in']].map(([v, l]) => h('button', { type: 'button', 'aria-pressed': String(st === v), 'data-key': v + o.crn, onClick: () => set(o, v) }, l))),
          lost && h('div.bid-alts', h('h3', 'Replacements that still fit'),
            !alts.length ? h('p.small.muted', 'Nothing with open enrollment or an open waitlist fits around the classes you are in.')
              : h('ul', alts.map((a) => h('li', h('div.grow', link(a), facts(a, a.en === 'open' ? 'open enrollment' : 'waitlist open')),
                h('button.btn', { type: 'button', 'aria-label': 'Add ' + a.title + ' to my schedule', onClick: () => { if (!store.picksOf(term).includes(a.crn)) togglePick(term, a.crn); toast('Added to your schedule.'); } }, 'Add'))))));
      })));
  }
  function ranking(s, list) {
    const plan = bidPlan(list, bidsOf(s, term)), shown = plan.flatMap((c) => c.items), skipped = list.filter((o) => bidsOf(s, term).skip[o.crn]);
    return [
      conflicts(shown).map(([a, b]) => warn(`${a.title} and ${b.title} meet at the same time. You can keep only one of them.`)),
      plan.filter((c) => c.items.length).map((c) => h('section', h('h2', c.label), h('p.small.muted', c.help), ranked(c, s, shown, list))),
      skipped.length > 0 && h('p.small', 'Left out: ', skipped.map((o) => h('button.btn.link.small', { type: 'button', onClick: () => { edit('include', (b) => { b.skip = { ...b.skip }; delete b.skip[o.crn]; }); at('out' + o.crn)?.focus(); dom.announce(`${o.title} is back on the list.`); } }, 'Put back ' + o.title))),
      shown.length > 0 && h('p.bid-copy', h('button.btn.primary', { type: 'button', onClick: () => copy(listText(plan, name)) }, 'Copy my list')),
      checklist(s, shown),
    ];
  }
  function render() {
    const s = store.get(), had = root.contains(document.activeElement), key = document.activeElement?.dataset?.key, list = candidates(D, s, term), lost = cancelled(D, s, term);
    const today = yaleDay(), phase = phaseFor(term, today), now = nowText(phase, name, today);
    const follow = nextTermCode(term), next = datesFor(follow).find((x) => x.id === 'bidding'), open = phaseFor(follow, today).id === 'bidding';
    const guess = () => next.approx && [' ', h('span.tag.guess', 'Estimate')];
    const dates = phase.dates.filter((x) => (x.end ?? x.start) >= today && !now.used.includes(x.id)).sort((a, b) => a.start.localeCompare(b.start));
    mountIn(root,
      h('h1', { tabindex: '-1' }, 'Bidding and add/drop'),
      open && h('p.bid-now', `Bidding for ${termLabel(follow)} is open until ${day(next, next.end)}. `, h('a', { href: '#/plan' }, `Check your plan for ${termLabel(follow)}`), guess()),
      h('p.bid-now', now.text), now.more && h('p', now.more),
      h('div.bid-cols', h('div',
      lost.length > 0 && warn(`No longer in the catalog, so ${lost.length === 1 ? 'it is' : 'they are'} left off your list: ${lost.map((c) => gone.get(c) ?? 'CRN ' + c).join(', ')}. Check YLS:Courses.`),
      !list.length ? h('section', h('p', `You have no ${name} classes yet.`), h('a.btn.primary', { href: '#/next' }, `Choose ${name} classes`))
        : ['before', 'bidding'].includes(phase.id) ? ranking(s, list) : results(s, list, phase.id !== 'review')),
      h('section.panel', h('h2', 'Later dates'), h('ul.bid-dates',
        dates.map((x) => h('li', `${x.label}: ${day(x)}${x.end ? ` to ${date(x.end, x.approx ? far : near)}` : ''}`)),
        !open && h('li', `Bidding for ${termLabel(follow)}, when you rank the classes you want: ${day(next)} to ${date(next.end, far)}`, guess())),
      h('p.small.muted.bid-end', phase.dates[0].source.startsWith('http') ? ['Before you act, check the Registrar’s ', h('a', { href: phase.dates[0].source, target: '_blank', rel: 'noopener' }, 'course selection slides'), '.'] : 'Before you act, check the dates with the Registrar.'))));
    if (had) (root.querySelector(`[data-key="${key}"]:not(:disabled)`) ?? root.querySelector('h1')).focus({ preventScroll: true }); // the heading has it when the page opens, and the descriptions arrive after that
  }
  const off = store.subscribe(render); render();
  loadChanges().then((all) => { for (const e of all) if (e.t === term && e.kind === 'removed') gone.set(String(e.crn), e.title); if (gone.size) render(); }, () => {});
  loadDesc(term).then((d) => { desc = d; render(); }, () => { failed = true; render(); });
  return { unmount: off };
}
