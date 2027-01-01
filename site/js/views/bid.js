// Bidding and add/drop: what to do now and by when. Until bidding closes, a ranked list; after that, results and add/drop.
import { term as term_ } from '../components/term.js';
import * as dom from '../lib/dom.js';
import { h, icon, toast, dialog, mountIn } from '../lib/dom.js';
import { loadChanges } from '../lib/changes.js';
import { meets, units, andList, date, termLabel, nextTermCode, yaleDay, catalogURL } from '../lib/format.js';
import { wholeOf } from '../lib/filters.js';
import { lastSize, sizeWords } from '../lib/sizes.js';
import { loadDesc } from '../lib/data.js';
import { descText } from '../lib/desc.js';
import { conflicts, totals, withUnits } from '../lib/schedule.js';
import { openOffering, openClash, wantSizes, workOf } from '../components/offer.js';
import { setResult, forget, replace, replacements, whyNone, halvesOf, standIn, askFor, offText } from '../lib/results.js';
import { wayOf } from '../lib/catches.js';
import { unsure } from '../lib/waiting.js';
import { phaseFor, datesFor, candidates, cancelled, bidPlan, bidsOf, move, lateChances, detectMaterials, listText, seatStep, situations, SEATS } from '../lib/bids.js';

const near = { weekday: 'long', month: 'long', day: 'numeric' }, far = { month: 'long', day: 'numeric' };
// "Tuesday, January 26", or "about January 26" when the date is not firm.
const day = (x, iso = x.start) => (x.approx ? 'about ' + date(iso, far) : date(iso, near));

/** What to do now and by when: {text, more, used: ids of the dates it already gives}. */
export function nowText(phase, name) {
  const at = (id) => phase.dates.find((x) => x.id === id), bid = at('bidding'), add = at('adddrop');
  const closed = `You can add ${name} classes with free seats ${phase.id === 'adddrop' ? 'until' : `from ${day(add)} to`} ${day(add, add.end)}. Bidding is over.`;
  switch (phase.id) {
    case 'before': return { text: `Put your ${name} classes in order, then submit them on YLS:Courses from ${day(bid)} to ${day(bid, bid.end)}.`, more: 'That is bidding: you rank the classes you want, and where seats are limited your rank counts.', used: ['bidding'] };
    case 'bidding': return { text: `Submit your ranked list on YLS:Courses by ${day(bid, bid.end)}.`, more: 'You cannot change your cart after you submit it, and a cart you do not submit is not considered.', used: ['bidding'] };
    case 'review': return { text: closed, more: `Results and waitlist offers come out ${at('results').approx ? '' : 'on '}${day(at('results'))}.`, used: ['bidding', 'review', 'results', 'adddrop'] };
    case 'results': return { text: closed, used: ['results', 'confirm', 'adddrop'] }; // what to do is in situations(), by what the student got
    case 'adddrop': return { text: closed, used: ['adddrop'] };
    default: return { text: `Add/drop for ${name} has ended, so there is nothing to do now.`, used: ['adddrop'] };
  }
}
const PAGES = { 'YLS:Courses': SEATS, Registrar: 'https://law.yale.edu/about-yale-law-school/offices-services/registrar/course-registration', 'First-year students can begin clinics in spring': 'https://law.yale.edu/clinics', 'registrar.law@yale.edu': 'mailto:registrar.law@yale.edu' };
/** The cases other pages lead to: #/bid/wait, #/bid/clinic, #/bid/changed. */
const partOf = (who) => (/waitlist/.test(who) ? 'wait' : /clinic/.test(who) ? 'clinic' : /changes/.test(who) && 'changed');
const linked = (text) => { const used = new Set(); return text.split(new RegExp(`(${Object.keys(PAGES).join('|')})`)).map((x) => (PAGES[x] && !used.has(x) && used.add(x) ? h('a', { href: PAGES[x], ...(!/^mailto/.test(PAGES[x]) && { target: '_blank', rel: 'noopener' }) }, x) : x)); };
export function mount(el, { D, store, params = [] }) {
  const term = D.next, name = D.nextTerm.label;
  const root = h('div.page.bid'); el.append(root);
  let desc = null, failed = false, drag = null, read = null, search = null; // read: what the student typed under "Interested in" in the builder
  const gone = new Map(); // crn -> title of a section removed from the catalog
  const at = (key) => root.querySelector(`[data-key="${key}"]:not(:disabled)`);
  const span = (t) => (t.lo === t.hi ? String(t.lo) : `${t.lo} to ${t.hi}`), word = (t) => (t.hi === 1 ? 'unit' : 'units');
  const edit = (what, fn) => store.update(what, (s) => { const b = bidsOf(s, term); fn(b); s.bids[term] = b; });
  const titleOf = (o) => (/fieldwork/i.test(o.title) ? o.title : wholeOf(o, D).title); // a clinic is one class
  const link = (o) => h('button.offer-title.bid-title', { type: 'button', 'data-key': 'open' + o.crn, onClick: () => openOffering(o, { D, store }) }, titleOf(o));
  let named = false; const crn = () => (named ? 'CRN' : ((named = true), term_('crn', 'CRN'))); // explained once, in the first row
  const facts = (o, more) => [h('p', andList(o.prof) || 'Professor not posted'), h('p.small.muted', `${[meets(o.m), units(o)].join(', ')}, `, crn(), ` ${[o.crn, o.req.includes('nodrop') && 'cannot be dropped', more].filter(Boolean).join(', ')}`)];
  const warn = (text) => h('p.bid-warn', icon('warn'), h('span', text));

  // Move one choice, keep the keyboard where it was and say where the course landed.
  function reorder(cat, items, from, to, dir) {
    const o = items[from];
    edit('rank', (b) => { b.order = { ...b.order, [cat]: move(items.map((x) => x.crn), from, to) }; });
    (at(dir + o.crn) ?? at((dir === 'up' ? 'down' : 'up') + o.crn) ?? root.querySelector('h1'))?.focus();
    dom.announce(`${titleOf(o)} is now choice ${to + 1}`);
  }

  function ranked(c, s, list, listed) {
    return h('ol.bid-list', c.items.map((o, i) => {
      const backups = c.id === 'limited' ? replacements({ ...askFor(o, { D, state: s, read, search }), max: 5 }).map((x) => x.o).filter((x) => !listed.some((y) => y.g === x.g && y !== o)).slice(0, 2) : [];
      const arrow = (dir, to) => h('button.btn.icon-btn.bid-' + dir, { type: 'button', 'data-key': dir + o.crn, disabled: to < 0 || to >= c.items.length, 'aria-label': `Move ${titleOf(o)} ${dir}`, onClick: () => reorder(c.id, c.items, i, to, dir) }, icon('down'));
      return h('li.bid-item', {
        draggable: 'true',
        onDragstart: (e) => { drag = { cat: c.id, i }; e.dataTransfer.setData('text/plain', titleOf(o)); },
        onDragover: (e) => { if (drag?.cat === c.id) e.preventDefault(); },
        onDrop: (e) => { if (drag?.cat !== c.id) return; e.preventDefault(); reorder(c.id, c.items, drag.i, i, 'up'); },
      },
      h('span.bid-rank', h('span.sr-only', 'Choice '), String(i + 1)),
      h('div.bid-body', link(o), facts(o),
        backups.length > 0 && h('div.small', 'Possible backup with no time clash: ', backups.map((b) => h('div', link(b)))),
        h('button.btn.link.small', { type: 'button', 'data-key': 'out' + o.crn, 'aria-label': `Leave out of this list: ${titleOf(o)}`, onClick: () => { const l = c.items, near = l[i + 1] ?? l[i - 1]; edit('leave out', (b) => { b.skip = { ...b.skip, [o.crn]: true }; }); (at('out' + near?.crn) ?? root.querySelector('[data-key^=out]') ?? root.querySelector('h1')).focus(); dom.announce(`${titleOf(o)} left out. You can put it back below the list.`); } }, 'Leave out of this list')),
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
              h('span', h('strong', titleOf(o)), h('span.small.muted', ` Detected: ${m.needs.join(', ')} (“${m.quote}”)`))))))]);
  }
  async function copy(text) {
    try { await navigator.clipboard.writeText(text); toast('Copied your list.'); } catch { dialog('Copy your list', h('textarea.input', { rows: 14, readonly: true, 'aria-label': 'Your list' }, text)); }
  }
  const places = []; // a class keeps its place on this page when it leaves the schedule and when it returns
  /** Each class with what the student heard. "Not in" takes it off the schedule (lib/results.js) and lists what truly fits in its place. */
  function results(s, list, marks) {
    const b = bidsOf(s, term), all = list.filter((o) => !b.skip[o.crn]), halves = new Map(all.map((o) => [o, halvesOf(o, s, D).filter((x) => all.includes(x))])), under = new Set(all.filter((o) => !/fieldwork/i.test(titleOf(o))).flatMap((o) => halves.get(o))); // a clinic is one row
    for (const o of all) if (!places.includes(o.crn)) places.push(o.crn);
    const live = all.filter((o) => !under.has(o)).sort((x, y) => places.indexOf(x.crn) - places.indexOf(y.crn)), on = new Set(store.picksOf(term, undefined, s)), mine = all.filter((o) => on.has(o.crn));
    const open = new Set(unsure(s, D)), unsaid = live.filter((o) => open.has(o) && !b.status[o.crn]), got = (v) => totals(withUnits(mine.filter((o) => b.status[o.crn] === v), s.plan[term])), t = got('in'), w = got('wait');
    const set = (o, v) => { const off = b.status[o.crn] === v, gone = offText({ ...o, title: titleOf(o) }, s); store.update('schedule', (x) => setResult(x, D, o, off ? null : v));
      const n = v !== 'in' && !off ? at(v + o.crn)?.closest('li').querySelectorAll('.bid-alts li').length : 0, text = [v === 'out' && !off && `${gone}.`, n && `${n} replacement${n === 1 ? '' : 's'} listed below.`].filter(Boolean).join(' '); if (text) dom.announce(text); }; // they appear without a word otherwise
    const undoable = (text, fn, next) => { const undo = store.update('schedule', fn); toast(text, { label: 'Undo', onClick: undo }); if (!root.contains(document.activeElement) || document.activeElement.localName === 'h1') (at(next) ?? root.querySelector('h1')).focus({ preventScroll: true }); };
    const other = (x) => h('p.small.muted', `${/fieldwork/i.test(x.title) ? 'With its fieldwork' : 'With its seminar'}, ${[x.m.length && meets(x.m), units(x)].filter(Boolean).join(', ')}`);
    return h('section', h('h2', `Your ${name} classes`),
      t.count + w.count > 0 ? h('p', `You are ${[t.count && `in ${span(t)} ${word(t)}`, w.count && `waitlisted for ${span(w)}${t.count ? '' : ` ${word(w)}`}`].filter(Boolean).join(' and ')}${marks && unsaid.length ? `, with no confirmed seat yet in ${andList(unsaid.map(titleOf))}` : ''}.`) : marks && !live.some((o) => b.status[o.crn]) && h('p', 'Mark what you got. “Not in” takes a class off your schedule and lists what still fits.'),
      marks && conflicts(mine).map(([x, y]) => h('p.bid-warn', icon('warn'), h('span', `${x.title} and ${y.title} meet at the same time. `, h('button.btn.link', { type: 'button', 'data-key': `clash${x.crn}/${y.crn}`, onClick: () => openClash(x, y, { D, store, term }) }, 'Choose one')))),
      h('ul.bid-list', live.map((o) => {
        const ask = askFor(o, { D, state: s, read, search }), { topics } = ask, st = marks && b.status[o.crn], lost = st === 'wait' || st === 'out', now = lost && standIn(o, s, D), alts = lost && !now ? replacements(ask) : [], none = topics.filter((t) => !t.wait && !alts.some((x) => t.crns.includes(x.o.crn))), step = marks && wayOf(o, { D, state: s })?.k !== 'only' && seatStep(o, phaseFor(term, yaleDay()).id, st, '', desc ? desc[o.crn] ?? '' : undefined), does = st === 'wait' && on.has(o.crn) ? 'Take for now' : 'Add';
        return h('li.bid-item.bid-result' + (lost && !on.has(o.crn) ? '.is-off' : ''), h('div.bid-body', link(o), facts(o), halves.get(o).map(other), step && h('p.small', /^Ask/.test(step) ? h('a', { href: catalogURL(o), target: '_blank', rel: 'noopener', 'aria-label': `${step}: ${titleOf(o)}, on YLS:Courses` }, step) : `${step}.`),
          lost && !on.has(o.crn) && h('p.bid-off', now ? `${now.title} has its place on your schedule. ` : 'Not on your schedule. ', h('button.btn.link', { type: 'button', 'data-key': 'forget' + o.crn, 'aria-label': `Remove ${titleOf(o)} from this list`, onClick: () => undoable(`${titleOf(o)} removed`, (x) => forget(x, D, o)) }, 'Remove'))),
          marks && h('div.seg', { role: 'group', 'aria-label': 'Result for ' + titleOf(o) }, [['in', 'In'], ['wait', 'Waitlisted'], ['out', 'Not in']].map(([v, l]) => h('button', { type: 'button', 'aria-pressed': String(st === v), 'data-key': v + o.crn, onClick: () => set(o, v) }, l))),
          lost && !now && h('div.bid-alts', h('h3', st === 'wait' ? 'Until you get in' : 'Possible replacements'),
            !alts.length ? h('p.small', whyNone(ask))
              : [none.length > 0 && h('p.small.muted', `None of these matches ${none.map((t) => `“${t.word}”`).join(' or ')}.`), h('ul', alts.map(({ o: a, also, counts, paper, why, against, mine }) => h('li', h('div.grow', link(a), h('p', andList(a.prof) || 'Professor not posted'),
                h('p.small.muted', [mine && 'Your backup', meets(a.m) || 'No set time', units(a), workOf(a).toLowerCase(), ((l) => l && sizeWords({ ...l, was: '', newer: null }))(lastSize(a, D)), a.en === 'open' ? 'open to anyone' : `${(wayOf(a, { D, state: s })?.text ?? 'Limited seats').replace(/^./, (x) => x.toLowerCase())}${a.wl && a.en === 'limited' ? ', and if it is full you can join its waitlist' : ''}`, counts.length && `counts toward ${andList(counts.map((x) => x[0].toLowerCase() + x.slice(1).replace(/ \(.*/, '')))}`, paper && `could be your ${paper === 'saw' ? 'Supervised Analytic Writing' : 'Substantial Paper'} if the professor agrees`].filter(Boolean).join(', ')), why && h('p.small', `${why}.`), against.length > 0 && warn(`Not what you asked for in the builder: ${andList(against)}`), also.map(other)),
                h('button.btn', { type: 'button', 'data-key': 'add' + a.crn, 'aria-label': does !== 'Add' ? `Take ${a.title} for now, until you get into ${titleOf(o)}` : `Add ${a.title} to my schedule`, onClick: () => undoable(does !== 'Add' ? `${a.title} added. ${titleOf(o)} stays on your waitlist, here under Bidding` : `${a.title} added to your schedule`, (x) => replace(x, D, o, [a, ...also]), st + o.crn) }, does))))]));
      })));
  }
  function ranking(s, list) {
    const plan = bidPlan(list, bidsOf(s, term)), shown = plan.flatMap((c) => c.items), skipped = list.filter((o) => bidsOf(s, term).skip[o.crn]);
    return [
      conflicts(shown).map(([a, b]) => warn(`${a.title} and ${b.title} meet at the same time. You can keep only one of them.`)),
      plan.filter((c) => c.items.length).map((c) => h('section', h('h2', c.label), h('p.small.muted', c.help), ranked(c, s, shown, list))),
      skipped.length > 0 && h('p.small', 'Left out: ', skipped.map((o) => h('button.btn.link.small', { type: 'button', onClick: () => { edit('include', (b) => { b.skip = { ...b.skip }; delete b.skip[o.crn]; }); at('out' + o.crn)?.focus(); dom.announce(`${titleOf(o)} is back on the list.`); } }, 'Put back ' + titleOf(o)))),
      shown.length > 0 && h('p.bid-copy', h('button.btn.primary', { type: 'button', onClick: () => copy(listText(plan, name)) }, 'Copy my list')),
      checklist(s, shown),
    ];
  }
  function render() {
    named = false;
    const s = store.get(), had = root.contains(document.activeElement), key = document.activeElement?.dataset?.key, lost = cancelled(D, s, term);
    const today = yaleDay(), phase = phaseFor(term, today), now = nowText(phase, name), early = ['before', 'bidding'].includes(phase.id), cases = situations(term, { notice: D.notice ?? '', today });
    const list = candidates(D, s, term).filter((o) => early || s.bids[term]?.status?.[o.crn] || store.picksOf(term, undefined, s).includes(String(o.crn))); // once bidding is over, a course one only wants to take is not one of “your classes”
    const follow = nextTermCode(term), next = datesFor(follow).find((x) => x.id === 'bidding'), open = phaseFor(follow, today).id === 'bidding';
    const guess = () => next.approx && [' ', h('span.tag.guess', 'Estimate')];
    const dates = phase.dates.filter((x) => (x.end ?? x.start) >= today && !now.used.includes(x.id)).sort((a, b) => a.start.localeCompare(b.start));
    mountIn(root,
      h('h1', { tabindex: '-1' }, 'Bidding and add/drop'),
      open && h('p.bid-now', `Bidding for ${termLabel(follow)} is open until ${day(next, next.end)}. `, h('a', { href: '#/plan' }, `Check your plan for ${termLabel(follow)}`), guess()),
      h('div.bid-cols', h('div', h('p.bid-now', now.text), !early && lateChances(D.byTerm.get(term), desc, today).map(({ o, day: x }) => h('p', 'You can still apply to ', h('button.offer-title.bid-title', { type: 'button', 'data-key': 'due' + o.crn, onClick: () => openOffering(o, { D, store }) }, titleOf(o)), `, until ${day({ start: x })}.`)), now.more && h('p', linked(now.more)), cases.length > 0 && h('dl.bid-cases', cases.map(([who, what]) => h('div', h('dt', ((k) => k && { 'data-key': k, tabindex: '-1' })(partOf(who)), who), h('dd', linked(what), /clinic/.test(who) && [' ', h('a', { href: '#/next/part=clinic' }, 'See the clinics and their professors')], /full/.test(who) && list.length > 0 && [' ', h('button.btn.link', { type: 'button', 'data-key': 'backups', onClick: async () => (await import('../components/backups.js')).openBackups({ D, store, term }) }, 'Find backups')])))),
      D.notice && !cases.some((x) => x[1].includes(D.notice)) && h('p', h('strong', 'Notice from YLS:Courses: '), D.notice),
      lost.length > 0 && warn(`No longer in the catalog, so ${lost.length === 1 ? 'it is' : 'they are'} left off your list: ${lost.map((c) => gone.get(c) ?? 'CRN ' + c).join(', ')}. Check YLS:Courses.`),
      !list.length ? h('section', h('p', `You have no ${name} classes yet.`), h('a.btn.primary', { href: '#/next' }, `Choose ${name} classes`))
        : early ? ranking(s, list) : results(s, list, phase.id !== 'review')),
      h('section.panel', h('h2', 'Later dates'), h('ul.bid-dates',
        dates.map((x) => h('li', `${x.label}: ${day(x)}${x.end ? ` to ${date(x.end, x.approx ? far : near)}` : ''}`)),
        !open && h('li', `Bidding for ${termLabel(follow)}: ${day(next)} to ${date(next.end, far)}`, guess())),
      h('p.small.muted.bid-end', phase.dates[0].source.startsWith('http') ? ['Before you act, check the Registrar’s ', h('a', { href: phase.dates[0].source, target: '_blank', rel: 'noopener' }, 'course selection slides'), '.'] : 'Before you act, check the dates with the Registrar.'))));
    if (had) (root.querySelector(`[data-key="${key}"]:not(:disabled)`) ?? root.querySelector('h1')).focus({ preventScroll: true }); // the heading has it when the page opens, and the descriptions arrive after that
  }
  const off = store.subscribe(render); wantSizes(); addEventListener('sizes-changed', render); render();
  if (/^(\d+|changed|wait|clinic)$/.test(params[0] ?? '')) setTimeout(() => { const first = at(/^\d/.test(params[0]) ? 'open' + params[0] : params[0]); if (!first) return; (first.closest('li') ?? first).scrollIntoView({ block: 'start' }); first.focus({ preventScroll: true }); }, 60); // from a class on the schedule page, or from What changed
  // The subject of the lost class, and what the student typed under "Interested in" in the builder, put matching replacements first.
  Promise.all([import('../lib/interests.js'), import('../lib/search.js')]).then(([a, b]) => { search = b.makeSearch(D); read = a.interests({ D, S: search, onRead: render }); render(); }).catch(() => {});
  loadChanges().then((all) => { for (const e of all) if (e.t === term && e.kind === 'removed') gone.set(String(e.crn), e.title); if (gone.size) render(); }, () => {});
  loadDesc(term).then((d) => { desc = d; render(); }, () => { failed = true; render(); });
  return { unmount() { off(); removeEventListener('sizes-changed', render); } };
}
