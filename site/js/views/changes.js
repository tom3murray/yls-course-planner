// #/changes: what changed in next term's classes, newest first. The student's own classes come before the rest.
import { h, icon, mountIn } from '../lib/dom.js';
import { ago } from '../lib/data.js';
import { termLabel } from '../lib/format.js';
import { norm } from '../lib/search.js';
import { openOffering } from '../components/offer.js';
import { loadChanges, logReadAt, matcher, isNew, visit, describe, courseHref, kindOf, tagOf, dayOf, KINDS } from '../lib/changes.js';

const PAGE = 60, MANY = 25, noYear = (s) => s.replace(`, ${new Date().getFullYear()}`, '');

export async function mount(el, { D, store }) {
  const term = termLabel(D.next), fresh = D.freshness, title = h('h1', `What changed in ${term}`);
  let all, logAt;
  try { [all, logAt] = await Promise.all([loadChanges(), logReadAt()]); } catch (e) {
    console.warn(e);
    mountIn(el, h('div.page.changes-page', title, h('p', 'The list of changes did not load. Check your connection, then reload.'))); return;
  }
  const compared = ` We also compare the course list itself, last checked ${ago(D.checkedAt)}, so changes still appear here.`;
  const seen = visit(store, all, D), oldest = all.at(-1);
  // Say when each source was read. When one is late, say that instead of hiding it.
  const late = !logAt || Date.now() - Date.parse(logAt) > 864e5;
  const notes = [
    late && h('p.changes-notice', `${logAt ? `The change log on YLS:Courses could not be read lately. It was last read ${ago(logAt)}.` : 'The change log on YLS:Courses has not been read yet.'}${compared}`),
    fresh.note && h('p.changes-notice', fresh.note),
    ...D.posting.filter((t) => !t.code.endsWith('02')).map((t) => h('p.changes-notice', `${t.label} is being posted: ${t.count} course${t.count === 1 ? '' : 's'} so far. You can plan with it here once most courses are listed.`)),
    D.notice && h('p.changes-notice', h('strong', 'Notice from YLS:Courses: '), D.notice)];
  const short = (iso) => noYear(dayOf(iso)).replace(/^\w+, /, '');
  // When YLS last changed something, and how fresh that is, before anything else.
  const asOf = h('p.muted.changes-asof', all.length > 0 && `YLS last changed a class on ${noYear(dayOf(all[0].at))}.`, !late && ` We checked ${ago(logAt)}.`);
  if (!all.length) {
    mountIn(el, h('div.page.changes-page', title, h('p.changes-none', icon('check'), `Nothing has changed in ${term} so far.`), asOf, h('p', 'New classes, cancellations, and changes of time, professor, units or exam will show here, yours first.'), notes));
    return;
  }

  // The student's schedules that hold classes, so that the page can say which ones it looked at.
  const mySchedules = () => store.shownScheds(D.next).filter((i) => store.picksOf(D.next, i).length), many = () => store.shownScheds(D.next).length > 1, named = () => mySchedules().map((i) => store.schedLabel(D.next, i)).join(' and ').replace(/ and (?=.* and )/, ', ');
  const holds = (e) => many() && mySchedules().filter((i) => store.picksOf(D.next, i).includes(String(e.crn))).map((i) => store.schedLabel(D.next, i)).join(', ');
  let limit = PAGE; const someOld = seen && all.some((e) => !isNew(e, seen)); // when everything is new, a mark on each says nothing
  const classOf = (e) => (e.crn ? D.offering.get(`${e.t}-${e.crn}`) : null);
  const text = new Map(all.map((e) => { const o = classOf(e); return [e, ' ' + norm([e.title, describe(e), tagOf(e), e.crn, o?.num, ...(o?.prof ?? [])].filter(Boolean).join(' '))]; }));
  const redraw = () => { limit = PAGE; draw(); }, list = h('div.changes-list'), top = h('div.changes-list');
  const count = (k) => all.filter((e) => !k || kindOf(e) === k).length;
  const kind = h('select.input', { 'aria-label': 'Kind of change', onChange: redraw }, KINDS.filter(([k]) => count(k)).map(([value, label]) => h('option', { value }, `${label} (${count(value)})`)));
  const query = h('input.input', { type: 'search', 'aria-label': 'Search the changes', placeholder: 'Search by class or professor', onInput: redraw });
  const status = h('p.sr-only', { role: 'status' });

  function row(e, mine) {
    const o = classOf(e), href = courseHref(e, D);
    // A link, so that a long name wraps like text. It opens the class here; in a new tab it opens the course page.
    const show = (ev) => { if (!o || ev.metaKey || ev.ctrlKey || ev.shiftKey || (ev.type === 'click' && String(getSelection()))) return; ev.preventDefault(); openOffering(o, { D, store }); };
    const name = href ? h('a.changes-title', { href }, e.title) : h('strong', e.title), sub = [mine && short(e.at), e.t !== D.next && termLabel(e.t), mine && holds(e)].filter(Boolean).join(', ');
    return h('li' + (o ? '.is-open' : ''), { onClick: show },
      h('p', someOld && isNew(e, seen) && [h('strong.changes-new', 'New'), ' '], name, ' ', describe(e)), sub && h('p.muted.small', sub));
  }
  function draw() {
    const why = matcher(store.get(), D), words = norm(query.value).split(' ').filter(Boolean);
    const found = all.filter((e) => (!kind.value || kindOf(e) === kind.value) && words.every((w) => text.get(e).includes(' ' + w)));
    const mine = found.filter((e) => why(e) === 'pick'), rest = found.filter((e) => !mine.includes(e) && e.field !== 'desc'), texts = found.filter((e) => !mine.includes(e) && e.field === 'desc'), days = new Map();
    for (const e of rest.slice(0, limit)) { const d = dayOf(e.at); if (!days.has(d)) days.set(d, []); days.get(d).push(e); }
    status.textContent = `${found.length} ${found.length === 1 ? 'change' : 'changes'}`;
    const chose = Object.values(store.get().sched[D.next]?.list ?? {}).some((l) => l.picks.length), plain = !kind.value && !words.length;
    mountIn(top,
      mine.length > 0 && h('section.changes-mine', h('h2', `On ${many() ? named() : 'your schedule'}`), h('ul', mine.map((e) => row(e, true)))),
      !mine.length && chose && plain && h('p.changes-none', icon('check'), `None of the classes on ${many() ? named() : 'your schedule'} changed${oldest ? ` since ${short(oldest.at)}` : ''}.`));
    mountIn(list,
      !found.length && h('p.changes-empty', 'No changes match. ', h('button.btn.link', { type: 'button', onClick: () => { kind.value = ''; query.value = ''; redraw(); query.focus(); } }, 'Show all changes')),
      [...days].map(([d, l]) => h('section', h('h2', noYear(d)), h('ul', l.map((e) => row(e))))),
      rest.length > limit && h('button.btn', { type: 'button', onClick: () => { const was = list.querySelectorAll('li').length; limit += PAGE; draw(); const li = list.querySelectorAll('li')[was]; if (li) { li.tabIndex = -1; li.focus(); } } }, `Show older changes (${rest.length - limit})`),
      texts.length > 0 && h('section.changes-texts', h('h2', 'New descriptions'), h('p.muted', [...new Map(texts.map((e) => [e.title, e])).values()].map((e, i) => { const href = courseHref(e, D); return [i ? ', ' : '', href ? h('a', { href }, e.title) : e.title]; }))));
  }
  mountIn(el, h('div.page.changes-page', title, asOf, top, notes, all.length >= MANY && h('div.changes-filters', query, kind), status, list));
  draw();
  const off = store.subscribe((_, what) => { if (/schedule|undo|import|other tab/.test(what)) draw(); });
  return { unmount: off };
}
