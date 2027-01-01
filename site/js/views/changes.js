// #/changes: what changed in next term's classes. The student's own classes and planned courses come first, then everyone's, the changes that matter most first.
import { h, icon, mountIn } from '../lib/dom.js';
import { ago } from '../lib/data.js';
import { stageLine } from '../lib/bids.js';
import { termLabel } from '../lib/format.js';
import { ROOM, roomOf, whereInPlan } from '../lib/planops.js';
import { totals } from '../lib/schedule.js';
import { picksOf, schedOf, shownScheds } from '../lib/store.js';
import { norm } from '../lib/search.js';
import { openOffering } from '../components/offer.js';
import { loadChanges, logReadAt, matcher, isNew, describe, byWeight, oneClass } from '../lib/changes.js';
import { visit, courseHref, kindOf, tagOf, dayOf, quiet, KINDS } from '../lib/changelist.js';

/** The answer on top: did anything change for the student, and since when? inS, inP: how many changes to classes on a schedule, and to the plan. has: what is theirs (ownCounts). */
export function answer(has, inS, inP, since) {
  const sched = has.scheds > 1 ? `your ${has.scheds} schedules` : `your ${n(has.classes, 'class', 'classes')}`, rest = [has.classes && !inS && sched, has.plan && !inP && 'your plan'].filter(Boolean).join(' or '), hit = [inS && (has.scheds > 1 ? 'schedules' : 'classes'), inP && 'plan'].filter(Boolean).join(' and ');
  return hit ? `${n(inS + inP, 'change')} to your ${hit} since ${since}${rest && `, none to ${rest}`}` : `No change to ${rest} since ${since}`;
}
const PAGE = 5, MANY = 25, n = (k, one, many = one + 's') => `${k} ${k === 1 ? one : many}`;
/** What of next semester and the plan is the student's. classes: how many, on the schedule in use, a clinic being one, as on the Schedule page. scheds: how many schedules have classes. */
export function ownCounts(s, D) {
  const t = D.next, all = shownScheds(t, s).filter((i) => picksOf(t, i, s).length), groups = new Set(all.flatMap((i) => picksOf(t, i, s)).map((c) => D.offering.get(`${t}-${c}`)?.g));
  const use = all.find((i) => i === schedOf(t, s).active) ?? all[0], crns = use == null ? [] : picksOf(t, use, s);
  return { classes: totals(crns.map((c) => D.offering.get(`${t}-${c}`)).filter(Boolean)).count, scheds: all.length, plan: [...Object.entries(s.plan).flatMap(([x, l]) => (x >= t ? l : [])), ...roomOf(s, D)].some((e) => e.g && !groups.has(e.g)) };
}
export async function mount(el, { D, store }) {
  const term = termLabel(D.next), fresh = D.freshness, title = h('h1', `What changed in ${term}`);
  let all, logAt;
  try { [all, logAt] = await Promise.all([loadChanges(), logReadAt()]); } catch (e) {
    console.warn(e);
    mountIn(el, h('div.page.changes-page', title, h('p', 'The list of changes did not load. Check your connection, then reload.'))); return;
  }
  all = oneClass(all, D); const seen = visit(store, all, D), been = store.get().prefs.changes.again, fresh_ = seen ? all.filter((e) => isNew(e, seen)).length : 0, someOld = seen && fresh_ < all.length; // when everything is new, a mark on each says nothing
  // Say when each source was read. When one is late, say that instead of hiding it.
  const late = !logAt || Date.now() - Date.parse(logAt) > 864e5, stage = stageLine(D.next);
  const notes = [
    late && h('p.changes-notice', `${logAt ? `The change log on YLS:Courses could not be read lately. It was last read ${ago(logAt)}.` : 'The change log on YLS:Courses has not been read yet.'} We also compare the course list itself, last checked ${ago(D.checkedAt)}, so changes still appear here.`),
    fresh.note && h('p.changes-notice', fresh.note),
    ...D.posting.filter((t) => !t.code.endsWith('02')).map((t) => h('p.changes-notice', `${t.label} is being posted: ${n(t.count, 'course')} so far. You can plan with it here once most courses are listed.`)),
    D.notice && h('p.changes-notice', h('strong', 'Notice from YLS:Courses: '), D.notice)];
  const asOf = h('p.muted.changes-asof', [!late && `Checked ${ago(logAt)}.`, seen && (fresh_ || been) && all.length > 0 && (fresh_ ? `${n(fresh_, 'change')} since your last visit.` : 'Nothing new since your last visit.')].filter(Boolean).join(' '));
  const next = !/^Add\/drop ended/.test(stage) && h('p', stage, ' ', h('a', { href: '#/bid' }, 'Bidding and add/drop'));
  if (!all.length) {
    mountIn(el, h('div.page.changes-page', title, asOf, h('p.changes-none', icon('check'), `Nothing has changed in ${term} so far.`), h('p', 'New classes, cancellations, and changes of time, professor, units or exam will show here, yours first.'), next, notes));
    return;
  }

  // What is the student's: the classes on their schedules, then the courses of their plan, "Want to take" included.
  const mySchedules = () => store.shownScheds(D.next).filter((i) => store.picksOf(D.next, i).length), many = () => mySchedules().length > 1;
  const holds = (e) => mySchedules().filter((i) => store.picksOf(D.next, i).includes(String(e.crn))).map((i) => store.schedLabel(D.next, i)).join(', ');
  const classOf = (e) => (e.crn ? D.offering.get(`${e.t}-${e.crn}`) : null);
  /** Each entry that is theirs -> {why, text}. */
  function own() {
    const why = matcher(store.get(), D), out = new Map();
    for (const e of all) {
      const w = why(e), at = w === 'pick' || w === 'section' ? null : e.g && whereInPlan(e.g);
      if (w === 'pick') out.set(e, { why: w, text: many() ? holds(e) : 'On your schedule' });
      else if (w === 'section') out.set(e, { why: w, text: 'Another section of a class on your schedule' });
      else if (at?.want) out.set(e, { why: 'interest', text: `On your list “${ROOM}”` });
      else if (at?.term > D.next && !at.taken) out.set(e, { why: 'plan', text: `You plan to take it in ${termLabel(at.term)}` });
    }
    return out;
  }
  const now = h('div.changes-now', next, notes), text = new Map(all.map((e) => { const o = classOf(e); return [e, ' ' + norm([e.title, describe(e), tagOf(e), e.crn, o?.num, ...(o?.prof ?? [])].filter(Boolean).join(' '))]; }));
  const list = h('div'), whole = new Set(); // whole: the kinds shown to the end
  const query = h('input.input', { type: 'search', 'aria-label': 'Search the changes', placeholder: 'Search by class or professor', onInput: () => draw() }), status = h('p.sr-only', { role: 'status' });

  function row(e, mine) {
    const o = classOf(e), href = courseHref(e, D);
    // A link, so that a long name wraps like text. It opens the class here; in a new tab it opens the course page.
    const show = (ev) => { if (!o || ev.metaKey || ev.ctrlKey || ev.shiftKey || (ev.type === 'click' && String(getSelection()))) return; ev.preventDefault(); openOffering(o, { D, store }); };
    const name = href ? h('a.changes-title', { href }, e.title) : h('strong', e.title), sub = [dayOf(e.at), mine?.text, e.t !== D.next && e.field !== 'term' && termLabel(e.t)].filter(Boolean).join('. ');
    return h('li' + (o ? '.is-open' : ''), { onClick: show }, h('p', someOld && isNew(e, seen) && [h('strong.changes-new', 'New'), ' '], name, ' ', describe(e)), h('p.muted.small', sub));
  }
  function draw() {
    const words = norm(query.value).split(' ').filter(Boolean), ours = own(), has = ownCounts(store.get(), D);
    const found = all.filter((e) => words.every((w) => text.get(e).includes(' ' + w))), mine = found.filter((e) => ours.has(e)).map((e) => ({ ...e, why: ours.get(e).why, e })).sort((a, b) => (a.field === 'desc') - (b.field === 'desc') || byWeight(a, b)).map((x) => x.e), rest = found.filter((e) => !ours.has(e));
    const inS = mine.filter((e) => /pick|section/.test(ours.get(e).why)).length;
    status.textContent = words.length ? n(found.length, 'change') : '';
    const kinds = KINDS.map(([k, label]) => [k, label, rest.filter((e) => (e.field === 'desc' ? 'desc' : kindOf(e)) === k)]).filter((x) => x[2].length);
    const part = ([k, label, l]) => {
      if (k === 'desc') return h('section', h('h3', label), h('p', [...new Map(l.map((e) => [e.title, e])).values()].map((e, i) => { const href = courseHref(e, D); return [i ? ', ' : '', href ? h('a', { href }, e.title) : e.title]; })));
      const cut = !whole.has(k) && !words.length && l.length > PAGE + 2 ? PAGE : l.length, ul = h('ul', l.slice(0, cut).map((e) => row(e)));
      return h('section', h('h3', label), h('div', ul, cut < l.length && h('button.btn.link', { type: 'button', 'aria-label': `Show all ${l.length}: ${label}`, onClick: (ev) => { whole.add(k); ev.currentTarget.remove(); ul.append(...l.slice(cut).map((e) => row(e))); const li = ul.children[cut]; li.tabIndex = -1; li.focus(); } }, `Show all ${l.length}`)));
    };
    mountIn(list,
      (has.classes > 0 || has.plan) && (mine.length > 0 || !words.length) && h('section.changes-mine', h('h2', !mine.length && icon('check'), words.length ? 'Your classes and plan' : answer(has, inS, mine.length - inS, dayOf(all.at(-1).at))),
        h('div', mine.length > 0 && h('ul', mine.map((e) => row(e, ours.get(e)))))),
      !words.length && !has.classes && !has.plan && h('p', h('a', { href: '#/next' }, 'Add classes'), ', and changes to them will stand here first.'),
      !words.length && now,
      !found.length && h('p.changes-empty', 'No changes match. ', h('button.btn.link', { type: 'button', onClick: () => { query.value = ''; draw(); query.focus(); } }, 'Show all changes')),
      found.length > 0 && (kinds.length > 0 || !words.length) && [h('h2', has.classes || has.plan ? 'All other classes' : 'All classes'), !words.length && quiet(all) && h('p', quiet(all)), kinds.map(part)]);
  }
  mountIn(el, h('div.page.changes-page', title, asOf, all.length >= MANY && h('div.changes-filters', query), status, list));
  list.className = 'changes-list'; draw();
  const off = store.subscribe((_, what) => { if (what !== 'changes seen') draw(); });
  return { unmount: off };
}
