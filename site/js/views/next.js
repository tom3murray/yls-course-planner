// The Schedule tab: next semester's week, the classes on it and their exams. Classes are added on the Courses tab (#/next).
import { h, icon, toast, clearToast, dialog, mountIn, announce } from '../lib/dom.js';
import { DAYS_LONG, brief, termLabel, date, yaleDay, catalogURL } from '../lib/format.js';
import { n, unitLine, conflicts, examIssues, examDays, totals, withUnits } from '../lib/schedule.js';
import { loadAll } from '../lib/data.js';
import { loadChanges } from '../lib/changes.js';
import { missingPair, repeatOf, sameWords, halvesWith } from '../lib/relations.js';
import { otherHalf } from '../lib/filters.js';
import { week, tones } from '../components/week.js';
import { openOffering, openClash, addPair, pairWord, pairAction, classTable, asLines, wholeToggle, byExam, examPeriod, enrollHow, textOf, examWhen, hasExam } from '../components/offer.js';
import { changeBanner } from '../components/changes.js';

const sharing = () => import('../components/share.js');
const dressed = () => new Promise((ok) => { const l = document.querySelector('link[href$="suggest.css"]'); if (!l || l.sheet) return ok(); l.onload = l.onerror = ok; }); // its style sheet comes after the first screen
const tools = () => Promise.all([import('../components/suggest.js'), loadAll(), dressed()]).then(([m]) => m); // large, and most visits do not need it

const keepFocus = (el, paint, fallback) => { // rebuild part of the page without losing the keyboard's place
  const a = document.activeElement, k = el.contains(a) && a.dataset.f; paint();
  if (!k) return; el.querySelector(`[data-f="${CSS.escape(k)}"]`)?.focus({ preventScroll: true }); if (document.activeElement?.dataset.f !== k) fallback().focus({ preventScroll: true }); // gone, or hidden by now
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
  const term = D.next, ctx = { D, store, term, left: () => left() }, wide = matchMedia('(min-width:1000px)');
  let alive = true, gone = new Map(), seat = null; // seat: what a class still needs (lib/bids.js), once that is loaded
  const picks = () => store.picksOf(term).map((c) => D.offering.get(term + '-' + c)).filter(Boolean);

  const heading = h('h1', { tabindex: -1 }, `${D.nextTerm.label} schedule`), sum = h('p.next-sum'), step = h('p.next-step'), tabs = h('div.next-tabs', { role: 'group', 'aria-label': 'My schedules' });
  const issues = h('ul.next-issues', { 'aria-label': 'Problems' }), banner = h('div'), mineBox = h('section.next-mine'), held = h('p.next-held'); // held: where to see one's seats, once bidding is over
  const wk = week({ offerings: picks(), onPick: (o) => openOffering(o, ctx) });
  const sums = (l) => totals(withUnits(l, store.get().plan[term]));
  const drop = (crn, title) => { const undo = store.togglePick(term, crn); toast(`${title} removed${left()}`, { label: 'Undo', onClick: undo }); };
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
    const start = (close, picks) => { close(); const undo = edit('schedule', (y) => { y.list[was].open = true; Object.assign(y.list[i], { picks: [...picks], open: true, ...(picks.length && y.list[was].out && { out: [...y.list[was].out] }) }); y.active = i; });
      toast(`Now on ${label(i)}.`, { label: 'Undo', onClick: undo }); };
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
  let stage = ''; // what one can do now. A full schedule has backups in the place of its last words
  const isFull = (t) => t.lo >= 12 && /^[YB]/.test(stage), paintStep = (full) => keepFocus(step, () => mountIn(step, stage && h('a', { href: '#/bid' }, full ? stage.replace(/ Bidding is over\.$/, '') : stage), full && [' ', h('button.btn.link', { type: 'button', 'data-f': 'backup', onClick: build }, 'Find backups in case one is full')]), () => heading);
  const build = async () => (await tools()).openScheduleBuilder({ D, store, term });
  let rules = null, met = [], had = []; const needs = h('div.next-needs', { hidden: true }); // what this student must take, once the rules are loaded. met, had: the requirements now and before the last change
  const count = () => { had = met; met = rules && store.get().profile.start ? rules.reqsView(store.get(), D).items : []; }, left = () => { const t = had.length && met.length ? rules.reopened(had, met) : ''; return t && `. ${t.replace(/\.$/, '')}`; }; // after a class is removed: which requirement is open again
  async function setYear(i) { const m = await import('../components/dates.js'), x = m.classCards(D)[i], undo = m.saveDates({ D, store }, { start: x.start, grad: x.grad }); heading.focus({ preventScroll: true }); toast(`Saved: ${x.label}, graduating ${termLabel(x.grad)}.`, { label: 'Undo', onClick: undo }); if (needs.textContent) announce(needs.textContent); }
  const askYear = (text) => h('span.next-year', h('span', { 'aria-hidden': 'true' }, text), h('span.seg', { role: 'group', 'aria-label': 'What year of law school are you in now?' }, ['1L', '2L', '3L'].map((x, i) => h('button', { type: 'button', 'data-f': 'y' + i, onClick: () => setYear(i) }, x)), h('button', { type: 'button', 'aria-label': 'Other: transfer, joint degree or not started yet', onClick: async () => (await import('../components/dates.js')).openDates({ D, store, onDone() {} }) }, 'Other')));
  const emptyWeek = () => [h('h2', `Start your ${D.nextTerm.label} week`), h('p', 'Units are credits. A semester takes 12 to 16, about four classes.'), adder(''), h('button.btn.link', { type: 'button', onClick: build }, 'Build a schedule for me')]; // the one invitation: the button at the top waits until there is a class
  function clearSched() { const x = store.schedOf(term), undo = edit('schedule', (y) => { y.list[y.active].picks = []; delete y.list[y.active].out; }); toast('Schedule cleared', { label: 'Undo', onClick: undo }); }
  const compare = async () => (await Promise.all([import('../components/compare.js'), loadAll()]))[0].openCompare({ D, store, term, onUse(i) {
    const undo = store.setActive(term, i); toast(`Now on ${label(i)}.`, { label: 'Undo', onClick: undo });
  } }); // my own schedules, side by side
  let pal = null; import('../lib/friend.js').then((m) => { pal = m.friend(term); }).catch(() => {}); // a friend's schedule that was opened here
  const shareIt = async () => (await sharing()).openShare({ D, store, kind: 'schedule', term });
  const more = menu('More', () => {
    // What cannot be used now is greyed.
    const x = store.schedOf(term), mine = picks(), full = x.list[x.active].picks.length > 0, many = shown().length > 1;
    return [full && shown().length < 3 && ['Try another version', another], !isFull(sums(mine)) && ['Build a schedule for me', build], ['Share', mine.length > 0 && shareIt], pal && [pal.by ? `${pal.by}’s schedule` : 'The schedule sent to me', () => { location.hash = '#/s/' + pal.link; }], ['Add to calendar', mine.length > 0 && (async () => (await sharing()).openCalendar({ store, term, list: mine }))], ['Print', mine.length > 0 && (() => print())],
      many && ['Rename', rename],
      many ? [`Delete ${label()}`, remove, 'next-clear'] : full && ['Clear', clearSched, 'next-clear']].filter(Boolean);
  });
  // Classes marked "Not in" under Bidding count nowhere. They wait here, in one quiet line each, until the student replaces them or puts them back.
  const missedBox = h('ul.next-missed', { role: 'list', 'aria-label': 'Not on this schedule' });
  const mark = async (o, how, said) => { const r = await import('../lib/results.js'), undo = store.update('schedule', (s) => r[how](s, D, o, null)); toast(said, { label: 'Undo', onClick: undo }); if (!missedBox.contains(document.activeElement)) (missedBox.querySelector('button,a') ?? heading).focus({ preventScroll: true }); };
  function paintMissed() {
    const s = store.get(), x = store.schedOf(term), b = s.bids[term] ?? {}, all = (x.list[x.active].out ?? []).map((c) => D.offering.get(term + '-' + c)).filter(Boolean), half = (o) => /fieldwork/i.test(o.title) && all.some((y) => halvesWith(y, all).includes(o));
    const l = all.filter((o) => !half(o) && !x.list[x.active].picks.includes(b.swap?.[o.crn])); missedBox.hidden = !l.length; // one that was replaced stands under Bidding only
    mountIn(missedBox, l.map((o) => h('li', h('p', b.status?.[o.crn] === 'wait' ? 'Waitlisted: ' : 'Not in: ', h('button.offer-title', { type: 'button', 'data-f': 'm' + o.crn, onClick: () => openOffering(o, ctx) }, o.title), halvesWith(o, all).length > 0 && ' and its fieldwork'),
      h('a', { href: '#/bid/' + o.crn, 'data-f': 'mr' + o.crn, 'aria-label': `Find a replacement for ${o.title}` }, 'Find a replacement'),
      h('button.btn.link', { type: 'button', 'data-f': 'mb' + o.crn, 'aria-label': `Put back ${o.title}`, onClick: () => mark(o, 'setResult', `${o.title} is back on your schedule`) }, 'Put back'),
      h('button.btn.icon-btn', { type: 'button', 'data-f': 'mx' + o.crn, 'aria-label': `Remove ${o.title} from this list`, onClick: () => mark(o, 'forget', `${o.title} removed`) }, icon('x')))));
  }
  const goneTitle = (crn) => gone.get(crn) ?? D.group.get(store.get().plan[term]?.find((e) => e.crn === crn)?.g)?.title ?? `Class ${crn}`; // a class that has left the catalog
  let allBad = false;
  function problems(mine, lost) { // only what is wrong and can be fixed here
    const s = store.get(), out = [], add = (text, label, fn, key, soft) => out.push(h('li' + (soft ? '.is-soft' : ''), icon('warn'), h('p', text, label && [' ', h('button.btn.link', { type: 'button', 'data-f': key, onClick: fn }, label)])));
    for (const c of lost) add(`${goneTitle(c)} is no longer in the YLS catalog.`, 'Remove it', () => drop(c, goneTitle(c)), 'gone' + c);
    // One sentence for two classes, whether they clash in class, in the exam or in both.
    const both = new Map(), pairOf = (a, b) => { const k = [a.id, b.id].sort().join(), x = both.get(k) ?? { a, b }; both.set(k, x); return x; };
    for (const [a, b] of conflicts(mine)) if (a.g !== b.g) pairOf(a, b).meet = true;
    for (const { k, a, b } of examIssues(mine)) if (k === 'overlap' && a.g !== b.g) pairOf(a, b).exam = date(a.ex.s, { month: 'long', day: 'numeric' });
    for (const { a, b, meet, exam } of both.values()) add(`${brief(a.title)} and ${brief(b.title)} ${!exam ? 'meet at the same time' : meet ? `clash, in class and in the ${exam} exam` : `have exams at the same time on ${exam}`}.`, 'Choose one', () => openClash(a, b, ctx), `pick${a.crn}/${b.crn}`);
    mine.forEach((o, i) => { const k = mine.findIndex((y) => y.g === o.g); if (k < i) add(`Two sections of ${o.title} are on this schedule.`, 'Choose one', () => openClash(mine[k], o, ctx), `pick${mine[k].crn}/${o.crn}`); });
    for (const o of mine) {
      const was = repeatOf(o, s, D), pair = missingPair(o, mine, D);
      if (was) add(sameWords(o.g, s, D) ? `${sameWords(o.g, s, D)}. ${o.title} is the same course.` : `You already took ${o.title} in ${termLabel(was)}.`, null, null, null, true);
      if (pair.length) add(`${o.title} is taken together with its ${pairWord(pair)}.`, pairAction(pair), () => addPair(o, pair, ctx), 'pair' + o.crn);
    }
    return out;
  }
  function fit() { // the whole week on one screen, as long as the hours stay readable, with the first of my classes in sight
    const top = wk.el.getBoundingClientRect().top + scrollY, bar = parseFloat(getComputedStyle(document.body).paddingBottom) || 0;
    wk.set({ fill: Math.min(wide.matches ? 1e4 : 640, innerHeight - bar - top - (wide.matches ? (picks().length ? 170 : 66) : 54)) });
  }
  function toUnits(o) { const e = mineBox.querySelector(`[data-f="u${o.crn}"]`); if (!e) return; e.scrollIntoView({ block: 'center' }); e.focus({ preventScroll: true }); } // to the one open question
  const findRules = () => Promise.all([import('../lib/needs.js'), import('../components/reqs.js'), loadAll()]).then(([a, b]) => { rules = { ...a, ...b }; if (alive) { count(); paint(); } }).catch(() => {});
  function paintNeeds() {
    // The question stands there from the start. The rules, which most of a first visit does without, follow.
    const l = (rules ? rules.openNeeds(store.get(), D) : store.get().profile.start ? [] : [{ ask: 'See what you must take:' }]).filter((x) => !x.met || !conflicts(picks()).length); needs.hidden = !l.length;
    keepFocus(needs, () => mountIn(needs, l.map((x) => (x.ask ? askYear(x.ask) : [x.before, x.key || x.href ? h('a', { href: x.href ?? '#/next/' + x.key, 'data-f': x.key ?? 'need' }, x.text) : x.text]))), () => heading); if (!rules && picks().length) findRules(); // the first classes of a student who has not said their year
    return l.some((x) => !x.ask && !x.met);
  }
  let asked = false, at = null; // at: the schedule on screen
  function paint() {
    const x = store.schedOf(term), cur = x.list[x.active], mine = picks(), t = sums(mine), lost = cur.picks.filter((c) => !D.offering.has(term + '-' + c)), full = isFull(t), [total, aside] = unitLine(t), plans = paintNeeds();
    if (at !== x.active) { if (at !== null) clearToast(); at = x.active; }
    const tabbed = shown(); tabs.hidden = tabbed.length < 2; if (tabs.hidden) delete heading.dataset.name; else heading.dataset.name = cur.name;
    version.hidden = tabbed.length < 2 || x.list.filter((l) => l.picks.length).length < 2;
    paintStep(full);
    const unset = mine.filter((o) => o.u2 && !store.get().plan[term]?.find((e) => e.crn === o.crn)?.u), had = sum.contains(document.activeElement);
    mountIn(sum, h('strong', total), plans && mine.length && t.hi <= 16 ? ', 12 to 16 needed' : aside.replace(/\. Choose units.*/, ''), unset.length > 0 && ['. ', h('button.btn.link', { type: 'button', onClick: () => toUnits(unset[0]) }, `Choose units for ${unset.length === 1 ? brief(unset[0].title) : n(unset.length, 'class')}`)]); if (had) (sum.querySelector('button') ?? heading).focus({ preventScroll: true }); addBtn.hidden = !mine.length; more.el.hidden = !mine.length && !lost.length && shown().length < 2;
    keepFocus(page, () => {
      mountIn(tabs, tabbed.map((i) => h('button', { type: 'button', 'data-f': 'tab' + i, 'aria-pressed': String(i === x.active), 'aria-label': `${label(i)}, ${n(x.list[i].picks.length, 'class')}`, onClick: () => open(i) }, x.list[i].name.length === 1 && h('span', 'Schedule '), x.list[i].name)));
      const bad = problems(mine, lost), rest = allBad ? 0 : bad.length - 2; issues.hidden = !bad.length;
      mountIn(issues, rest > 0 ? bad.slice(0, 2) : bad, rest > 0 && h('li.is-more', h('button.btn.link', { type: 'button', onClick: () => { allBad = true; paint(); issues.querySelectorAll('li')[2].focus(); } }, `${rest} more`)));
      issues.querySelectorAll('li')[2]?.setAttribute('tabindex', '-1');
      const rows = asLines(byExam(mine), D), close = examDays(mine).filter((x) => !/same time/.test(x)), when = [examPeriod(mine), ...close].filter(Boolean).join('. '); paintMissed(); mineBox.hidden = !mine.length && missedBox.hidden; // exams at the same time are among the problems above
      mountIn(mineBox, [mine.length > 0 && [h('header', h('h2', 'My classes'), when && h('p.muted.small', when)), classTable(byExam(mine), { D, store, tones: tones(mine), step: seat, onRemove: (o) => { const i = rows.indexOf(o); mine.includes(otherHalf(o, D)) ? wholeToggle(o, ctx, false) : drop(o.crn, o.title); const l = mineBox.querySelectorAll('.classes-x button'); (l[Math.min(i, l.length - 1)] ?? heading).focus(); } }), ], missedBox, mine.length > 0 && held.hasChildNodes() && held]);
    }, () => heading);
    wk.set({ offerings: mine, empty: emptyWeek() }); fit(); if (!rules && !asked && store.get().profile.start) { asked = true; findRules(); }
  }

  const adder = (cls) => h('a.btn.primary' + cls, { href: '#/next' }, 'Add classes'), addBtn = adder('.next-open');
  const version = h('button.btn.next-ver', { type: 'button', 'data-f': 'ver', onClick: compare }, 'Compare');
  const page = h('div.page.next', h('header.next-head', heading, tabs, h('div.next-acts', version, more.el, addBtn), h('div.next-line', sum, step)), needs, banner, issues, wk.el, mineBox);
  el.append(page); paint();
  if (store.schedOf(term).list.some((l) => l.picks.some((c) => !D.offering.has(term + '-' + c))))
    loadChanges().then((l) => { for (const e of l) if (e.t === term && e.title && !gone.has(String(e.crn))) gone.set(String(e.crn), e.title); if (alive) paint(); }).catch(() => {});
  import('../lib/bids.js').then((m) => {
    const { id } = m.phaseFor(term, yaleDay()); stage = m.stageLine(term);
    const linked = (text, o) => (/^See/.test(text) ? h('a', { href: catalogURL(o), target: '_blank', rel: 'noopener', 'aria-label': `${text}: ${o.title}, on YLS:Courses` }, text) : text);
    seat = (o) => { const said = m.bidsOf(store.get(), term).status[o.crn], open = !said && m.stillOpen(o, textOf(o)); return open ? `Apply by ${date(open, { month: 'long', day: 'numeric' })}` : linked(m.seatStep(o, id, said, enrollHow(o)), o); };
    if (['results', 'adddrop'].includes(id)) mountIn(held, 'We cannot see who has a seat. ', h('a', { href: m.SEATS, target: '_blank', rel: 'noopener' }, 'YLS:Courses'), ' shows yours after you sign in.');
    if (alive) { paint(); fit(); }
  }).catch(() => step.remove());
  changeBanner({ D, store }).then((x) => { if (alive && x) { banner.append(x); fit(); x.addEventListener('click', () => setTimeout(fit)); } }).catch(() => {});
  let width = innerWidth; const turned = () => { if (!wide.matches && innerWidth === width) return; width = innerWidth; fit(); }, again = () => paint(); // sizes and earlier terms change what the table says
  addEventListener('resize', turned); addEventListener('sizes-changed', again); document.fonts?.ready.then(() => alive && fit());
  const unsub = store.subscribe((s, what) => { if (what === 'filters' || what === 'note' || what === 'interest') return; if (rules) count(); paint(); });
  return { unmount() { alive = false; unsub(); more.off(); removeEventListener('resize', turned); removeEventListener('sizes-changed', again); } };
}
