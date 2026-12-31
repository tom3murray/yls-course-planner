// The Schedule tab: next semester's week, the classes on it and their exams. Classes are added on the Courses tab (#/next).
import { h, icon, toast, clearToast, dialog, mountIn, announce } from '../lib/dom.js';
import { DAYS_LONG, termLabel, date, yaleDay } from '../lib/format.js';
import { n, unitLine, conflicts, examIssues, totals, withUnits } from '../lib/schedule.js';
import { loadAll } from '../lib/data.js';
import { loadChanges } from '../lib/changes.js';
import { missingPair, repeatOf } from '../lib/relations.js';
import { week, tones } from '../components/week.js';
import { openOffering, nameOf, addPair, pairWord, pairAction, classTable, byExam, examPeriod, enrollHow, examWhen, hasExam } from '../components/offer.js';
import { changeBanner } from '../components/changes.js';

const sharing = () => import('../components/share.js');
const tools = () => Promise.all([import('../components/suggest.js'), loadAll()]).then(([m]) => m); // large, and most visits do not need it

const keepFocus = (el, paint, fallback) => { // rebuild part of the page without losing the keyboard's place
  const a = document.activeElement, k = el.contains(a) && a.dataset.f; paint();
  if (k) (el.querySelector(`[data-f="${CSS.escape(k)}"]`) ?? fallback?.())?.focus({ preventScroll: true });
};
function menu(label, items) { // a button with a short list of actions. items() -> [[text, onClick]], read each time it opens
  const box = h('div.next-menu', { hidden: true }), btn = h('button.btn', { type: 'button', 'aria-expanded': 'false', 'data-f': 'more', onClick: () => show(box.hidden) }, label, icon('down')), el = h('div.next-more', btn, box);
  const away = (e) => { if (!el.contains(e.target)) show(false); };
  function show(on) {
    if (on) mountIn(box, items().map(([text, fn, cls]) => h('button', { class: cls, type: 'button', disabled: !fn, onClick: () => { show(false); btn.focus({ preventScroll: true }); fn(); } }, text)));
    box.hidden = !on; btn.setAttribute('aria-expanded', String(on)); document[on ? 'addEventListener' : 'removeEventListener']('pointerdown', away);
    if (on) box.querySelector('button:enabled')?.focus({ preventScroll: true });
  }
  el.addEventListener('keydown', (e) => {
    if (box.hidden) return; const l = [...box.querySelectorAll('button:enabled')], i = l.indexOf(document.activeElement);
    if (e.key === 'Escape') { e.preventDefault(); show(false); btn.focus(); }
    else if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); l[(i + (e.key === 'ArrowDown' ? 1 : -1) + l.length) % l.length].focus(); }
  });
  el.addEventListener('focusout', (e) => { if (!box.hidden && e.relatedTarget && !el.contains(e.relatedTarget)) show(false); });
  return { el, off: () => show(false) };
}
export function mount(el, { D, store }) {
  const term = D.next, ctx = { D, store, term }, wide = matchMedia('(min-width:1000px)');
  let alive = true, gone = new Map(), seat = null; // seat: what a class still needs (lib/bids.js), once that is loaded
  const picks = () => store.picksOf(term).map((c) => D.offering.get(term + '-' + c)).filter(Boolean);

  const heading = h('h1', { tabindex: -1 }, `${D.nextTerm.label} schedule`), sum = h('p.next-sum'), step = h('p.next-step'), tabs = h('div.next-tabs', { role: 'group', 'aria-label': 'My schedules' });
  const issues = h('ul.next-issues', { 'aria-label': 'Problems' }), banner = h('div'), mineBox = h('section.next-mine');
  const wk = week({ offerings: picks(), onPick: (o) => openOffering(o, ctx) });
  const sums = (l) => totals(withUnits(l, store.get().plan[term]));
  const drop = (crn, title) => { const undo = store.togglePick(term, crn); toast(`${title} removed`, { label: 'Undo', onClick: undo }); };
  const edit = (what, fn) => store.update(what, (s) => fn((s.sched[term] ??= store.schedOf(term, s))));
  const label = (i) => store.schedLabel(term, i).replace(/^m/, 'M'), shown = () => store.shownScheds(term);
  function open(i) { store.setActive(term, i); announce(`${label(i)}. ${sum.textContent}.`); }
  function rename() {
    const x = store.schedOf(term), i = x.active;
    dialog('Rename this schedule', (close) => { const inp = h('input.input', { id: 'next-name', maxlength: 24, value: x.list[i].name });
      return h('form.stack', { onSubmit: (e) => { e.preventDefault(); const v = inp.value.trim(); if (v) edit('schedule', (y) => { y.list[i].name = v; }); close(); } }, h('label', { for: 'next-name' }, 'Name'), inp, h('div.row', h('button.btn.primary', { type: 'submit' }, 'Save name'))); });
    document.getElementById('next-name')?.select();
  }
  function another() { // a second or third schedule, beside the one on screen
    const x = store.schedOf(term), was = x.active, i = [0, 1, 2].find((k) => !shown().includes(k));
    const start = (close, picks) => { close(); const undo = edit('schedule', (y) => { y.list[was].open = true; Object.assign(y.list[i], { picks: [...picks], open: true }); y.active = i; });
      toast(`This is ${label(i)}. ${label(was)} has not changed.`, { label: 'Undo', onClick: undo }); };
    dialog('Try another version', (close) => h('div.stack', h('p', 'Your current schedule stays as it is. You can switch between the two and compare them.'),
      h('div.row', h('button.btn.primary', { type: 'button', onClick: () => start(close, x.list[was].picks) }, 'Start from a copy'), h('button.btn', { type: 'button', onClick: () => start(close, []) }, 'Start empty'))));
  }
  function remove() { // the last one left is simply "my schedule" again
    const i = store.schedOf(term).active, name = label(i), rest = shown().filter((k) => k !== i), undo = edit('schedule', (y) => {
      y.list[i] = { name: 'ABC'[i], picks: [] }; y.active = rest[0];
      if (rest.length === 1) { const [l] = y.list.splice(rest[0], 1); if (l.name.length === 1) l.name = 'A'; y.list = [l, ...'BC'].map((l) => l.picks ? l : { name: l, picks: [] }); y.active = 0; }
    });
    toast(`${name} deleted`, { label: 'Undo', onClick: undo });
  }
  const build = async () => (await tools()).openScheduleBuilder({ D, store, term });
  const emptyWeek = () => [h('h2', `Start your ${D.nextTerm.label} week`), h('p', 'Units, clashes and exams appear as you add.'), adder(''), h('button.btn.link', { type: 'button', onClick: build }, 'Build a schedule for me')]; // the one invitation: the button at the top waits until there is a class
  function clearSched() { const x = store.schedOf(term), undo = edit('schedule', (y) => { y.list[y.active].picks = []; }); toast('Schedule cleared', { label: 'Undo', onClick: undo }); }
  async function compare() {
    const { miniWeek } = await tools(); // my own schedules, side by side
    const x = store.schedOf(term), cols = x.list.map((l, i) => ({ l, i, os: l.picks.map((c) => D.offering.get(term + '-' + c)).filter(Boolean) })).filter((c) => c.os.length);
    const free = (os) => [1, 2, 3, 4, 5].filter((d) => !totals(os).days.has(d)).map((d) => DAYS_LONG[d]).join(', ');
    dialog('Compare schedules', (close) => h('ul.next-compare', cols.map((c) => { const t = sums(c.os), hit = conflicts(c.os);
      return h('li', h('h3', label(c.i), c.i === x.active && h('span.muted', ' (open now)')), h('p', h('strong', unitLine(t)[0]), `, ${n(t.exams, 'exam')}`, hit.length > 0 && [', ', h('span.next-warn', n(hit.length, 'clash'))]), miniWeek(c.os), h('ul', c.os.map((o) => h('li', nameOf(o, D), hasExam(o) && h('span.muted.small', `Exam: ${examWhen(o)}`)))),
        h('p.muted.small', free(c.os) ? `Free on ${free(c.os)}` : 'Class every weekday'),
        c.i !== x.active && h('button.btn', { type: 'button', onClick: () => { close(); open(c.i); } }, 'Open this one')); })), { wide: true });
  }
  const shareIt = async () => (await sharing()).openShare({ D, store, kind: 'schedule', term });
  const more = menu('More', () => {
    // What cannot be used now is greyed. Another version comes first where the page has no button for it: on a phone, or for a third one.
    const x = store.schedOf(term), mine = picks(), full = x.list[x.active].picks.length > 0, many = shown().length > 1;
    return [full && shown().length < 3 && !(version.offsetParent && !many) && ['Try another version', another], ['Build a schedule for me', build], ['Add to calendar', mine.length > 0 && (async () => (await sharing()).openCalendar({ store, term, list: mine }))], ['Print', mine.length > 0 && (() => print())],
      many && ['Rename', rename],
      many ? [`Delete ${label()}`, remove, 'next-clear'] : full && ['Clear', clearSched, 'next-clear']].filter(Boolean);
  });
  const goneTitle = (crn) => gone.get(crn) ?? D.group.get(store.get().plan[term]?.find((e) => e.crn === crn)?.g)?.title ?? `Class ${crn}`; // a class that has left the catalog
  let allBad = false;
  function problems(mine, lost) { // only what is wrong and can be fixed here
    const s = store.get(), out = [], add = (text, label, fn, key, soft) => out.push(h('li' + (soft ? '.is-soft' : ''), icon('warn'), h('p', text), label && h('button.btn.link', { type: 'button', 'data-f': key, onClick: fn }, label)));
    for (const c of lost) add(`${goneTitle(c)} is no longer in the YLS catalog.`, 'Remove it', () => drop(c, goneTitle(c)), 'gone' + c);
    // One sentence for two classes, whether they clash in class, in the exam or in both.
    const both = new Map(), pairOf = (a, b) => { const k = [a.id, b.id].sort().join(), x = both.get(k) ?? { a, b }; both.set(k, x); return x; };
    for (const [a, b] of conflicts(mine)) if (a.g !== b.g) pairOf(a, b).meet = true;
    for (const { k, a, b } of examIssues(mine)) if (k === 'overlap' && a.g !== b.g) pairOf(a, b).exam = date(a.ex.s, { month: 'long', day: 'numeric' });
    for (const { a, b, meet, exam } of both.values()) add(`${a.title} and ${b.title} ${!exam ? 'meet at the same time' : meet ? `clash, in class and in the ${exam} exam` : `have exams at the same time on ${exam}`}.`);
    mine.forEach((o, i) => { if (mine.findIndex((y) => y.g === o.g) < i) add(`Two sections of ${o.title} are on this schedule. Keep one.`); });
    for (const o of mine) {
      const was = repeatOf(o, s, D), pair = missingPair(o, mine, D);
      if (was) add(`You already took ${o.title} in ${termLabel(was)}.`, null, null, null, true);
      if (pair.length) add(`${o.title} is taken together with its ${pairWord(pair)}.`, pairAction(pair), () => addPair(o, pair, ctx), 'pair' + o.crn);
    }
    return out;
  }
  function fit() { // the whole week on one screen, as long as the hours stay readable, with the first of my classes in sight
    const top = wk.el.getBoundingClientRect().top + scrollY, bar = parseFloat(getComputedStyle(document.body).paddingBottom) || 0;
    wk.set({ fill: Math.min(wide.matches ? 1e4 : 640, innerHeight - bar - top - (wide.matches ? (picks().length ? 170 : 66) : 54)) });
  }
  let at = null; // the schedule on screen
  function paint() {
    const x = store.schedOf(term), cur = x.list[x.active], mine = picks(), t = sums(mine), lost = cur.picks.filter((c) => !D.offering.has(term + '-' + c)), [total, aside] = unitLine(t);
    if (at !== x.active) { if (at !== null) clearToast(); at = x.active; }
    const tabbed = shown(); tabs.hidden = tabbed.length < 2; if (tabs.hidden) delete heading.dataset.name; else heading.dataset.name = cur.name;
    const many = tabbed.length > 1; version.textContent = many ? 'Compare' : 'Try another version'; version.classList.toggle('is-one', !many); version.hidden = many ? x.list.filter((l) => l.picks.length).length < 2 : !mine.length;
    mountIn(sum, h('strong', total), aside); addBtn.hidden = share.hidden = !mine.length; more.el.hidden = !mine.length && !lost.length && shown().length < 2;
    keepFocus(page, () => {
      mountIn(tabs, tabbed.map((i) => h('button', { type: 'button', 'data-f': 'tab' + i, 'aria-pressed': String(i === x.active), 'aria-label': `${label(i)}, ${n(x.list[i].picks.length, 'class')}`, onClick: () => open(i) }, x.list[i].name.length === 1 && h('span', 'Schedule '), x.list[i].name)));
      const bad = problems(mine, lost), rest = allBad ? 0 : bad.length - 2; issues.hidden = !bad.length;
      mountIn(issues, rest > 0 ? bad.slice(0, 2) : bad, rest > 0 && h('li.is-more', h('button.btn.link', { type: 'button', onClick: () => { allBad = true; paint(); issues.querySelectorAll('li')[2].focus(); } }, `${rest} more`)));
      issues.querySelectorAll('li')[2]?.setAttribute('tabindex', '-1');
      mineBox.hidden = !mine.length;
      const rows = byExam(mine), when = examPeriod(mine);
      mountIn(mineBox, mine.length > 0 && [h('header', h('h2', 'My classes'), when && h('p.muted.small', when)), classTable(rows, { D, store, tones: tones(mine), step: seat, onRemove: (o) => { const i = rows.indexOf(o); drop(o.crn, o.title); const l = mineBox.querySelectorAll('.classes-x button'); (l[Math.min(i, l.length - 1)] ?? heading).focus(); } })]);
    }, () => heading);
    wk.set({ offerings: mine, empty: emptyWeek() }); fit();
  }

  const adder = (cls) => h('a.btn.primary' + cls, { href: '#/next' }, 'Add classes'), addBtn = adder('.next-open');
  const share = h('button.btn.next-share', { type: 'button', 'data-f': 'share', onClick: shareIt, 'aria-label': 'Share' }, icon('share'), h('span', 'Share'));
  const version = h('button.btn.next-ver', { type: 'button', 'data-f': 'ver', onClick: () => (shown().length > 1 ? compare() : another()) });
  const page = h('div.page.next', h('header.next-head', heading, tabs, h('div.next-acts', version, share, more.el, addBtn), h('div.next-line', sum, step)), banner, issues, wk.el, mineBox);
  el.append(page); paint();
  if (store.schedOf(term).list.some((l) => l.picks.some((c) => !D.offering.has(term + '-' + c))))
    loadChanges().then((l) => { for (const e of l) if (e.t === term && e.title && !gone.has(String(e.crn))) gone.set(String(e.crn), e.title); if (alive) paint(); }).catch(() => {});
  import('./bid.js').then((m) => { const text = m.nextStep(term); if (text) mountIn(step, h('a', { href: '#/bid' }, text)); else step.remove(); }).catch(() => {});
  import('../lib/bids.js').then((m) => { const { id } = m.phaseFor(term, yaleDay()); seat = (o) => m.seatStep(o, id, m.bidsOf(store.get(), term).status[o.crn], enrollHow(o)); if (alive) paint(); }).catch(() => {});
  changeBanner({ D, store }).then((x) => { if (alive && x) { banner.append(x); fit(); x.addEventListener('click', () => setTimeout(fit)); } }).catch(() => {});
  let width = innerWidth; const turned = () => { if (!wide.matches && innerWidth === width) return; width = innerWidth; fit(); }, again = () => paint(); // sizes and earlier terms change what the table says
  addEventListener('resize', turned); addEventListener('sizes-changed', again); document.fonts?.ready.then(() => alive && fit());
  const unsub = store.subscribe((s, what) => { if (what === 'filters' || what === 'note' || what === 'interest') return; paint(); });
  return { unmount() { alive = false; unsub(); more.off(); removeEventListener('resize', turned); removeEventListener('sizes-changed', again); } };
}
