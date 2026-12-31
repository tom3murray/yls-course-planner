import * as dom from '../lib/dom.js';
import { h, icon, toast, dialog, mountIn } from '../lib/dom.js';
import { loadChanges } from '../lib/changes.js';
import { meets, units, date, termLabel, nextTermCode } from '../lib/format.js';
import { togglePick } from '../lib/store.js';
import { loadDesc } from '../lib/data.js';
import { descText } from '../lib/desc.js';
import { honorsStatus } from '../lib/honors.js';
import { conflicts, totals } from '../lib/schedule.js';
import { openOffering } from '../components/offer.js';
import { phaseFor, datesFor, candidates, cancelled, bidPlan, bidsOf, move, alternatives, detectMaterials, listText } from '../lib/bids.js';

export function mount(el, { D, store }) {
  const term = D.next, name = D.nextTerm.label, phase = phaseFor(term, new Date());
  const late = ['results', 'adddrop', 'done'].includes(phase.id);
  const root = h('div.page.bid'); el.append(root);
  let desc = null, failed = false, drag = null;
  const gone = new Map(); // crn -> title of a section removed from the catalog
  const span = (t) => (t.lo === t.hi ? String(t.lo) : `${t.lo} to ${t.hi}`), word = (t) => (t.hi === 1 ? 'unit' : 'units');
  const edit = (what, fn) => store.update(what, (s) => { const b = bidsOf(s, term); fn(b); s.bids[term] = b; });
  const when = (x) => (x.approx ? 'about ' : '') + date(x.start, { month: 'short', day: 'numeric', year: 'numeric' }) + (x.end ? ' to ' + date(x.end, { month: 'short', day: 'numeric' }) : '');
  const link = (o) => h('button.btn.link.bid-title', { type: 'button', onClick: () => openOffering(o, { D, store }) }, o.title);
  const facts = (o) => h('div.small.muted', [o.prof.join(', ') || 'Instructor not posted', meets(o.m), units(o), 'CRN ' + o.crn].join(' · '));

  const tags = (o) => h('div.row', h('span.tag', { title: honorsStatus(o).long }, honorsStatus(o).short), o.req.includes('nodrop') && h('span.tag.warn', 'No-drop policy'));
  // Move one choice, keep the keyboard where it was and say where the course landed.
  function reorder(cat, items, from, to, dir) {
    const o = items[from];
    edit('rank', (b) => { b.order = { ...b.order, [cat]: move(items.map((x) => x.crn), from, to) }; });
    const at = (d) => root.querySelector(`[data-key="${d}${o.crn}"]:not(:disabled)`);
    (at(dir) ?? at(dir === 'up' ? 'down' : 'up') ?? root.querySelector('h1'))?.focus();
    dom.announce?.(`${o.title} is now choice ${to + 1}`);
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
      h('span.bid-rank', { 'aria-label': 'Rank ' + (i + 1) }, String(i + 1)),
      h('div.bid-body', link(o), facts(o), tags(o),
        backups.length > 0 && h('div.small', 'Possible backup with no time clash: ', backups.map((b, k) => [k > 0 && ', ', link(b)])),
        h('button.btn.link.small', { type: 'button', onClick: () => edit('leave out', (b) => { b.skip = { ...b.skip, [o.crn]: true }; }) }, 'Leave out of this list')),
      h('div.bid-arrows', arrow('up', i - 1), arrow('down', i + 1)));
    }));
  }
  function advice(plan, s, list) {
    const lim = plan[0].items, tips = [];
    if (lim.length) {
      const top = lim[0], must = lim.find((o) => s.interest[o.g] === 'must');
      if (must && s.interest[top.g] !== 'must') tips.push(`You marked ${must.title} as a must, but ${top.title} holds your first rank. Consider moving ${must.title} up.`);
      tips.push('Give your first limited rank to the course you want most among those likely to fill. We have no demand data, so that judgment is yours.');
    }
    const clash = conflicts(list).map(([a, b]) => `${a.title} and ${b.title} meet at the same time. If both could succeed, decide which one you would keep.`);
    const t = totals(list);
    return h('section.panel.stack', h('h2', 'Before you submit'),
      h('p', `If everything succeeded you would hold ${span(t)} units across ${list.length} ${list.length === 1 ? 'course' : 'courses'}.`),
      clash.length > 0 && h('ul.bid-warn', clash.map((x) => h('li', icon('warn'), h('span', x)))),
      tips.map((x) => h('p', x)),
      h('p', 'Once you submit your cart on YLS:Courses you cannot change it, and a cart you do not submit is not considered.'));
  }
  function checklist(s, list) {
    const found = list.map((o) => [o, desc && detectMaterials(descText(desc[o.crn]))]).filter((x) => x[1]);
    const done = bidsOf(s, term).done;
    return h('section.stack', h('h2', 'Materials to prepare'),
      !desc ? h('p.muted', failed ? 'Course descriptions did not load. Reload the page, or check each description on YLS:Courses.' : 'Reading course descriptions.')
        : !found.length ? h('p.muted', 'We detected no extra materials for these courses. Check each description to be sure.')
          : [h('p.small.muted', 'Detected from course descriptions, so read each description before relying on this.'),
            h('ul.bid-check', found.map(([o, m]) => h('li', h('label', h('input', { type: 'checkbox', checked: !!done[o.crn], 'data-key': 'done' + o.crn, onChange: (e) => edit('materials', (b) => { b.done = { ...b.done, [o.crn]: e.target.checked }; }) }),
              h('span', h('strong', o.title), h('span.small.muted', ` Detected: ${m.needs.join(', ')} (“${m.quote}”)`))))))]);
  }
  async function copy(text) {
    try { await navigator.clipboard.writeText(text); toast('Copied your list.'); } catch { dialog('Copy your list', h('textarea.input', { rows: 14, readonly: true, 'aria-label': 'Your list' }, text)); }
  }
  function results(s, list) {
    const b = bidsOf(s, term), live = list.filter((o) => !b.skip[o.crn]);
    const held = live.filter((o) => b.status[o.crn] === 'in'), t = totals(held);
    const set = (o, v) => edit('result', (x) => { x.status = { ...x.status }; if (x.status[o.crn] === v) delete x.status[o.crn]; else x.status[o.crn] = v; });
    return h('div.stack',
      h('p', 'Mark what happened with each course.'),
      h('p.small', 'Waitlist offers start when results come out, and you accept or decline them. During the add/drop period you can add courses with open seats on Yale Hub, and drop courses that do not have a late-drop policy.'),
      h('p', h('strong', `You are in ${span(t)} ${word(t)} so far.`)),
      conflicts(held).map(([x, y]) => h('p.bid-warn', icon('warn'), h('span', `${x.title} and ${y.title} are both marked in but meet at the same time.`))),
      h('ul.bid-list', live.map((o) => {
        const st = b.status[o.crn];
        const alts = st === 'wait' || st === 'out' ? alternatives({ D, state: s, term, target: o, keep: held, listed: live, after: true, max: 4 }) : [];
        return h('li.bid-item.bid-result', h('div.bid-body', link(o), facts(o), tags(o)),
          h('div.seg', { role: 'group', 'aria-label': 'Result for ' + o.title }, [['in', 'In'], ['wait', 'Waitlisted'], ['out', 'Not in']].map(([v, l]) => h('button', { type: 'button', 'aria-pressed': String(st === v), 'data-key': v + o.crn, onClick: () => set(o, v) }, l))),
          (st === 'wait' || st === 'out') && h('div.bid-alts', h('h3', 'Replacements that still fit'),
            !alts.length ? h('p.small.muted', 'Nothing with open enrollment or an open waitlist fits around the courses you are in.')
              : h('ul', alts.map((a) => h('li', h('div.grow', link(a), facts(a), h('span.tag', a.en === 'open' ? 'Open enrollment' : 'Waitlist open')),
                h('button.btn', { type: 'button', 'aria-label': 'Add ' + a.title + ' to my schedule', onClick: () => { if (!store.picksOf(term).includes(a.crn)) togglePick(term, a.crn); toast('Added to your schedule.'); } }, 'Add to schedule'))))));
      })));
  }
  function render() {
    const s = store.get(), key = document.activeElement?.dataset?.key;
    const list = candidates(D, s, term), tab = s.prefs.bid?.tab ?? (late ? 'results' : 'rank');
    const plan = bidPlan(list, bidsOf(s, term)), shown = plan.flatMap((c) => c.items), skipped = list.filter((o) => bidsOf(s, term).skip[o.crn]);
    const follow = nextTermCode(term), next = datesFor(follow).find((x) => x.id === 'bidding'), open = phaseFor(follow, new Date()).id === 'bidding';
    const d0 = new Date(), today = `${d0.getFullYear()}-${String(d0.getMonth() + 1).padStart(2, '0')}-${String(d0.getDate()).padStart(2, '0')}`;
    const past = phase.dates.filter((x) => (x.end ?? x.start) < today), ahead = phase.dates.filter((x) => !past.includes(x));
    const dates = (xs) => h('ul.small', xs.map((x) => h('li', `${x.label}: ${when(x)}`, x.approx && [' ', h('span.tag.guess', 'Estimate')])));
    const lost = cancelled(D, s, term), wasOpen = root.querySelector('.bid-earlier')?.open;
    const tabBtn = (id, label) => h('button', { type: 'button', 'aria-pressed': String(tab === id), 'data-key': 'tab' + id, onClick: () => store.update('bid tab', (x) => { x.prefs.bid = { ...x.prefs.bid, tab: id }; }) }, label);
    mountIn(root,
      h('h1', { tabindex: '-1' }, 'Bidding and add/drop'),
      open && h('section.panel.bid-phase.bid-open', h('p', h('strong', `Bidding for ${termLabel(follow)} is open: ${when(next)}.`), next.approx && [' ', h('span.tag.guess', 'Estimate')]), h('a.btn.primary', { href: '#/plan' }, `Check your plan for ${termLabel(follow)}`)),
      lost.length > 0 && h('p.bid-warn', icon('warn'), h('span', `No longer in the catalog, so ${lost.length === 1 ? 'it is' : 'they are'} left off your list: ${lost.map((c) => gone.get(c) ?? 'CRN ' + c).join(', ')}. Check YLS:Courses.`)),
      h('section.panel.bid-phase', h('p', h('strong', `${name}: ${phase.label}.`), phase.estimate && h('span.tag.guess', 'Dates estimated')),
        late && h('p', 'Bidding for this term is over. Work from your results and add/drop now, and use ranked selections to practice for next time.'),
        ahead.length > 0 && dates(ahead),
        past.length > 0 && h('details.bid-earlier', { open: wasOpen }, h('summary.small', 'Earlier dates'), dates(past)),
        !open && h('p.small', `Next bidding, for ${termLabel(nextTermCode(term))}: ${when(next)}. `, h('span.tag.guess', 'Estimate')),
        phase.dates[0].source.startsWith('http') && h('p.small', h('a', { href: phase.dates[0].source, target: '_blank', rel: 'noopener' }, 'Registrar course selection slides'))),
      h('div.seg.bid-tabs', tabBtn('results', 'Results and add/drop'), tabBtn('rank', 'Ranked selections')),
      !list.length ? h('div.panel', h('p', `You have no ${name} courses yet. Add some to your schedule, or mark courses as must or want.`), h('a.btn.primary', { href: '#/next' }, `Choose ${name} courses`))
        : tab === 'results' ? results(s, list)
          : h('div.bid-cols', h('div.stack',
            h('div.row', h('button.btn.primary', { type: 'button', onClick: () => copy(listText(plan, name)) }, 'Copy my list'), h('span.small.muted', 'Then enter it in YLS:Courses.')),
            plan.filter((c) => c.items.length).map((c) => h('section', h('h2', c.label), h('p.small.muted', c.help), ranked(c, s, shown, list))),
            shown.some((o) => o.req.includes('nodrop')) && h('p.bid-warn', icon('warn'), h('span', `No-drop policy: ${shown.filter((o) => o.req.includes('nodrop')).map((o) => o.title).join(', ')}. List these only if you are sure.`)),
            skipped.length > 0 && h('p.small', 'Left out: ', skipped.map((o) => h('button.btn.link.small', { type: 'button', onClick: () => edit('include', (b) => { b.skip = { ...b.skip }; delete b.skip[o.crn]; }) }, 'Put back ' + o.title)))),
          h('div.stack', advice(plan, s, shown), checklist(s, shown))),
      h('p.small.muted', 'Rules summarized from the Registrar’s course selection slides. YLS:Courses and the Registrar have the final word.'));
    if (key) root.querySelector(`[data-key="${key}"]`)?.focus();
  }
  const off = store.subscribe(render); render();
  loadChanges().then((all) => { for (const e of all) if (e.t === term && e.kind === 'removed') gone.set(String(e.crn), e.title); if (gone.size) render(); }, () => {});
  loadDesc(term).then((d) => { desc = d; render(); }, () => { failed = true; render(); });
  return { unmount: off };
}
