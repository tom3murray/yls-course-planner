// #/changes: did anything change for me? The answer first, then what changed with its old and new value, then by name what did not, the next date, and everyone else's changes in one fold.
import { h, icon, linkIn, mountIn } from '../lib/dom.js';
import { ago } from '../lib/data.js';
import { addOver, stageLine, SEATS } from '../lib/bids.js';
import { notListed } from '../lib/planops.js';
import { clock, surnames, termLabel } from '../lib/format.js';
import { norm } from '../lib/search.js';
import { openOffering } from '../components/offer.js';
import { soonLine } from '../components/turn.js';
import { loadChanges, logReadAt, matcher, newsFor, isNew, byWeight, oneClass, withMine } from '../lib/changes.js';
import { describe } from '../lib/changewords.js';
import { visit, courseHref, kindOf, tagOf, dayOf, quiet, KINDS, watched, whyWords, answer, inShort, readTo } from '../lib/changelist.js';

const PAGE = 5, MANY = 25, n = (k, one, many = one + 's') => `${k} ${k === 1 ? one : many}`;
export async function mount(el, { D, store }) {
  const term = termLabel(D.next), title = [h('h1', `Changes to ${term} classes`), h('p.changes-lead', `When YLS adds, cancels or changes a ${term} class, it is listed here. Your own classes come first.`)];
  let all, logAt;
  try { [all, logAt] = await Promise.all([loadChanges(), logReadAt()]); } catch (e) {
    console.warn(e);
    mountIn(el, h('div.page.changes-page', title, h('p', 'The list of changes did not load. Check your connection, then reload.'))); return;
  }
  all = newsFor(oneClass(withMine(all, store.get(), D), D), store.get(), D); const seen = visit(store, all, D), been = store.get().prefs.changes.again, fresh_ = seen ? all.filter((e) => isNew(e, seen)).length : 0, someOld = seen && fresh_ < all.length; // when everything is new, a mark on each says nothing
  // Say when each source was read. When one is late, say that instead of hiding it.
  const late = D.freshness.old ? false : !logAt || clock() - Date.parse(logAt) > 864e5, until = readTo(all.reduce((t, e) => (e.at > t ? e.at : t), D.checkedAt ?? '')), stage = stageLine(D.next);
  const notes = [
    late && h('p.changes-notice', `${logAt ? `The change log on YLS:Courses was last read ${ago(logAt)}.` : 'The change log on YLS:Courses has not been read yet.'} The course list itself was last read ${ago(D.checkedAt)}.`),
    soonLine(D) && h('p.changes-notice', soonLine(D))], notice = D.notice && !D.freshness.old && ['Notice from YLS:Courses', D.notice];
  const asOf = h('p.muted.changes-asof', [!late && logAt && `Checked ${ago(logAt)}.`, seen && (fresh_ || (been && !until)) && all.length > 0 && (fresh_ ? `${n(fresh_, 'change')} since you last opened this page.` : 'Nothing new since you last opened this page.')].filter(Boolean).join(' '));
  const next = !addOver(D.next) && h('p', linkIn(stage, 'YLS:Courses', SEATS));
  if (!all.length) {
    const odd = watched(store.get(), D).classes.filter((x) => x.doubt);
    mountIn(el, h('div.page.changes-page', title, asOf, odd.length > 0 ? h('p.changes-notice', odd.map((x) => `${x.title}: ${x.doubt}.`).join(' ')) : h('p.changes-none', icon('check'), until ? `Nothing had changed in ${term} when we last checked.` : `Nothing has changed in ${term} so far.`), !D.freshness.old && h('p', 'New classes, cancellations, and changes of time, professor, units or exam will show here, yours first.'), next, notice && h('p.changes-notice', h('strong', notice[0] + ': '), notice[1]), notes));
    return;
  }

  const classOf = (e) => (e.crn ? D.offering.get(`${e.t}-${e.crn}`) : null);
  const text = new Map(all.map((e) => { const o = classOf(e); return [e, ' ' + norm([e.title, describe(e), tagOf(e), e.crn, o?.num, ...(o?.prof ?? [])].filter(Boolean).join(' '))]; }));
  const top = h('div.changes-list'), others = h('div.changes-list'), whole = new Set(), since = dayOf(all.at(-1).at); // whole: the kinds shown to the end
  const query = h('input.input', { type: 'search', 'aria-label': 'Search the changes', placeholder: 'Search by class or professor', onInput: () => drawOthers() }), status = h('p.sr-only', { role: 'status' });
  const sum = h('summary'), fold = h('details.changes-others', sum, all.length >= MANY && h('div.changes-filters', query), status, others);
  let ours = new Map(), plans = new Map(), told = false; // told: the heading says already why each row is there. plans: the term of each course planned for later

  // A link, so that a long name wraps like text. It opens the class here; in a new tab it opens the course page.
  const opens = (o) => (ev) => { if (!o || ev.metaKey || ev.ctrlKey || ev.shiftKey || (ev.type === 'click' && String(getSelection()))) return; ev.preventDefault(); openOffering(o, { D, store }); };
  const section = (e, o) => (o?.prof.length && e.field !== 'prof' && D.byTerm.get(e.t).some((x) => x.g === o.g && x !== o) ? ` with ${surnames(o.prof)}` : ''); // which one, where a course has two
  function row(e) {
    const o = classOf(e), href = courseHref(e, D), why = ours.get(e);
    const name = href ? h('a.changes-title', { href }, e.title) : h('strong', e.title), later = !why && e.g && plans.get(e.g), sub = [dayOf(e.at), why && !told && whyWords(e, why, store.get(), D), later && `About ${termLabel(e.t)}, and your plan has it in ${termLabel(later)}`, e.t !== D.next && e.field !== 'term' && termLabel(e.t)].filter(Boolean).join('. ');
    return h('li' + (o ? '.is-open' : ''), { onClick: opens(o) }, h('p', someOld && isNew(e, seen) && [h('strong.changes-new', 'New'), ' '], name, section(e, o), ' ', describe(e)), h('p.muted.small', sub));
  }
  const names = (l) => l.map((x, i) => [i > 0 && ', ', h('a', { href: '#/course/' + encodeURIComponent(x.g), onClick: x.o && opens(x.o) }, x.title), x.by && ` with ${x.by}`, x.doubt && ` (${x.doubt})`]);
  const line = (label, ...kids) => h('div', h('dt', label), h('dd', kids));
  function draw() {
    const s = store.get(), has = watched(s, D), why = matcher(s, D); let any = has.classes.length + has.plan.length + has.absent.length > 0;
    ours = new Map(all.flatMap((e) => { const w = why(e); return w ? [[e, w]] : []; })); any ||= ours.size > 0;
    told = has.scheds < 2 && [...ours.values()].every((w) => w === 'pick');
    plans = new Map(has.plan.flatMap((x) => (x.t > D.next ? [[x.g, x.t]] : [])));
    const mine = [...ours].map(([e, w]) => ({ ...e, why: w, e })).sort((a, b) => (a.field === 'desc') - (b.field === 'desc') || byWeight(a, b)).map((x) => x.e);
    const hit = new Set(mine.flatMap((e) => (ours.get(e) === 'pick' ? [e.crn] : ours.get(e) === 'section' ? [] : [e.g]))), same = (l) => l.filter((x) => !hit.has(x.o ? x.o.crn : x.g)), all_ = same(has.classes), on = all_.filter((x) => !x.doubt), odd = all_.filter((x) => x.doubt), plan = same(has.plan), absent = same(has.absent), still = mine.length ? 'Unchanged on' : 'On';
    mountIn(top,
      any ? h('section.changes-mine', h('h2', !mine.length && !odd.length && icon('check'), answer(has, mine.map((e) => ours.get(e)), since, until)), mine.length > 0 && h('ul', mine.map(row)))
        : h('p', h('a', { href: '#/next' }, 'Add classes'), ' or ', h('a', { href: '#/plan' }, 'plan courses'), ', and changes to them will stand here first.'),
      h('dl.changes-watch',
        odd.length > 0 && line('May have changed', names(odd)),
        on.length > 0 && line(`${still} your ${has.scheds > 1 ? `${has.scheds} schedules` : 'schedule'}`, names(on)),
        plan.length > 0 && line(mine.length ? 'Also in your plan' : 'In your plan', names(plan)),
        absent.length > 0 && line(`In your plan, ${notListed(D.next).replace(/^./, (x) => x.toLowerCase())}`, names(absent)),
        next && line('Next date', next), notice && line(...notice)),
      notes,
      any && h('p.muted', `We send no email. A number on the “Catalog changes” tab means news for you${absent.length ? `, also when a course of your plan is added to ${term}` : ''}.`));
    const rest = all.filter((e) => !ours.has(e)); fold.hidden = !rest.length;
    sum.replaceChildren(h('h2', any ? 'Other classes' : 'All classes'), h('span', inShort(rest)));
    drawOthers(); return any;
  }
  function drawOthers() {
    const words = norm(query.value).split(' ').filter(Boolean), rest = all.filter((e) => (words.length ? words.every((w) => text.get(e).includes(' ' + w)) : !ours.has(e)));
    status.textContent = words.length ? n(rest.length, 'change') : '';
    const kinds = KINDS.map(([k, label]) => [k, label, rest.filter((e) => (e.field === 'desc' ? 'desc' : kindOf(e)) === k)]).filter((x) => x[2].length);
    const part = ([k, label, l]) => {
      const bare = k === 'desc' ? l.filter((e) => !e.was && !e.now) : []; if (bare.length) l = l.filter((e) => e.was || e.now); // with the words that came and went it is a row, without them only a name
      const titles = bare.length > 0 && h('p', [...new Map(bare.map((e) => [e.title, e])).values()].map((e, i) => { const href = courseHref(e, D); return [i ? ', ' : '', href ? h('a', { href }, e.title) : e.title]; }));
      if (!l.length) return h('section', h('h3', label), titles);
      const cut = !whole.has(k) && !words.length && l.length > PAGE + 2 ? PAGE : l.length, ul = h('ul', l.slice(0, cut).map(row));
      return h('section', h('h3', label), h('div', ul, cut < l.length && h('button.btn.link', { type: 'button', 'aria-label': `Show all ${l.length}: ${label}`, onClick: (ev) => { whole.add(k); ev.currentTarget.remove(); ul.append(...l.slice(cut).map(row)); const li = ul.children[cut]; li.tabIndex = -1; li.focus(); } }, `Show all ${l.length}`), titles && h('p', 'Also ', [...titles.childNodes])));
    };
    mountIn(others, !words.length && quiet(all, until) && h('p', quiet(all, until)),
      words.length > 0 && !rest.length && h('p.changes-empty', 'No changes match. ', h('button.btn.link', { type: 'button', onClick: () => { query.value = ''; drawOthers(); query.focus(); } }, 'Show all changes')), kinds.map(part));
  }
  mountIn(el, h('div.page.changes-page', title, asOf, top, fold));
  fold.open = !draw();
  const off = store.subscribe((_, what) => { if (what !== 'changes seen') draw(); });
  return { unmount: off };
}
