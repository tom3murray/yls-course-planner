// The Schedule tab: next semester's week, the classes on it and their exams. Classes are added on the Courses tab (#/next).
import { h, icon, toast, clearToast, mountIn, announce } from '../lib/dom.js';
import { andList, brief, termLabel } from '../lib/format.js';
import { n, unitLine, waitWords, clashPairs, examDays, totals, withUnits } from '../lib/schedule.js';
import { loadAll, loadDesc } from '../lib/data.js';
import { loadChanges } from '../lib/changes.js';
import { sizesNote } from '../lib/sizes.js';
import { yearAsk } from '../lib/dates.js';
import { idle } from '../lib/store.js';
import { missingPair } from '../lib/relations.js';
import { movedLine } from '../lib/moved.js';
import { otherHalf, wholeOf } from '../lib/filters.js';
import { week, tones } from '../components/week.js';
import { openOffering, openClash, addPair, pairWord, pairAction, classTable, asLines, wholeToggle, byExam, examPeriod, withCatches } from '../components/offer.js';
import { menu } from '../components/menu.js';
import { changeBanner } from '../components/changes.js';

const sharing = () => import('../components/share.js');
const dressed = () => new Promise((ok) => { const l = document.querySelector('link[href$="suggest.css"]'); if (!l || l.sheet) return ok(); l.onload = l.onerror = ok; }); // its style sheet comes after the first screen
const tools = () => Promise.all([import('../components/suggest.js'), loadAll(), dressed()]).then(([m]) => m); // large, and most visits do not need it

const keepFocus = (el, paint, fallback) => { // rebuild part of the page without losing the keyboard's place
  const a = document.activeElement, k = el.contains(a) && a.dataset.f; paint();
  if (!k) return; el.querySelector(`[data-f="${CSS.escape(k)}"]`)?.focus({ preventScroll: true }); if (document.activeElement?.dataset.f !== k) fallback().focus({ preventScroll: true }); // gone, or hidden by now
};
export function mount(el, { D, store }) {
  const term = D.next, ctx = { D, store, term, left: () => left() }, wide = matchMedia('(min-width:1000px)');
  let C = null, alive = true, gone = new Map(), seat = null; // seat: where the student stands with each class (components/seats.js), once that is loaded
  const picks = (i) => store.picksOf(term, i).map((c) => D.offering.get(term + '-' + c)).filter(Boolean);

  const heading = h('h1', { tabindex: -1 }, `${D.nextTerm.label} schedule`), sum = h('p.next-sum'), step = h('p.next-step'), tabs = h('div.next-tabs', { role: 'group', 'aria-label': 'My schedules' });
  const issues = h('ul.next-issues', { 'aria-label': 'Problems' }), banner = h('div'), numbers = h('div'), mineBox = h('section.next-mine'), ownBox = h('p.next-own', { hidden: true }); // ownBox: work of this term that is no class, whose units are in the total
  const wk = week({ offerings: picks(), onPick: (o) => openOffering(o, ctx) });
  const sums = (l) => totals(withUnits(l, store.get().plan[term], marks()), store.get().plan[term]), marks = () => store.get().bids[term]?.status ?? {};
  const drop = (crn, title) => { const undo = store.togglePick(term, crn); toast(`${title} removed${left()}`, { label: 'Undo', onClick: undo }); };
  const edit = (what, fn) => store.update(what, (s) => fn((s.sched[term] ??= store.schedOf(term, s)), s));
  const label = (i) => store.schedLabel(term, i).replace(/^m/, 'M'), shown = () => store.shownScheds(term);
  function open(i) { store.setActive(term, i); announce(`${label(i)}. ${sum.textContent}.`); }
  const versions = (k) => async () => (await import('../components/versions.js')).versions({ store, term, edit, label, shown })[k]();
  let stage = ''; // what one can do now, and by when
  const off = () => idle(store.get(), term); // why there is nothing to choose: first term, away, graduated
  const paintStep = () => keepFocus(step, () => mountIn(step, stage && !(off() && !picks().length) && stage), () => heading);
  const build = async () => (await tools()).openScheduleBuilder({ D, store, term });
  let rules = null, good = '', met = [], had = []; const needs = h('div.next-needs', { hidden: true }); // what this student must take, once the rules are loaded. good: they are met. met, had: the requirements now and before the last change
  const count = () => { had = met; met = rules && store.get().profile.start ? rules.reqsView(store.get(), D).items : []; }, left = () => { const t = had.length && met.length ? rules.reopened(had, met) : ''; return t && `. ${t.replace(/\.$/, '')}`; }; // after a class is removed: which requirement is open again
  async function setYear(i) { const m = await import('../components/dates.js'), x = m.classCards()[i], undo = m.saveDates({ D, store }, { start: x.start, grad: x.grad }); heading.focus({ preventScroll: true }); toast(`${x.label}, graduating ${termLabel(x.grad)}.`, { label: 'Undo', onClick: undo }); if (rules) announce(needs.textContent || sum.textContent); }
  const askYear = (text, ask = yearAsk()) => h('span.next-year', h('span', { 'aria-hidden': 'true' }, ask.short || text), h('span.seg', { role: 'group', 'aria-label': ask.text }, ['1L', '2L', '3L'].map((x, i) => h('button', { type: 'button', 'data-f': 'y' + i, onClick: () => setYear(i) }, x)), h('button', { type: 'button', 'aria-label': 'Other: transfer, joint degree or not started yet', onClick: async () => (await import('../components/dates.js')).openDates({ D, store, onDone() {} }) }, 'Other')));
  const planned = () => { const l = (store.isAway(store.get(), term) ? [] : store.get().plan[term] ?? []).filter((e) => e.g).map((e) => D.group.get(e.g)?.title).filter(Boolean); return l.length > 0 && h('p', `From My plan: ${andList(l.length > 4 ? [...l.slice(0, 3), `${l.length - 3} more`] : l)}.`); }; // what was planned for this term long ago waits here
  const emptyWeek = () => [h('h2', `Start your ${D.nextTerm.label} week`), h('p', 'Units are credits. A semester takes 12 to 16, about four classes.'), planned(), app && !store.get().profile.start && h('p.small', 'Is your planner in your browser? This app keeps its own. ', h('a', { href: '#/data' }, 'Bring it here')), adder(''), !seat?.shut && h('button.btn.link', { type: 'button', onClick: build }, 'Build a schedule for me')]; // the one invitation: the button at the top waits until there is a class
  const compare = async () => (await Promise.all([import('../components/compare.js'), loadAll()]))[0].openCompare({ D, store, term, onUse(i) {
    const undo = store.setActive(term, i); toast(`Now on ${label(i)}.`, { label: 'Undo', onClick: undo });
  } }); // my own schedules, side by side
  let kept = null, app = false;
  let pal = null; import('../lib/friend.js').then((m) => { pal = m.friend(term); }).catch(() => {}); // a friend's schedule that was opened here
  const shareIt = async () => (await sharing()).openShare({ D, store, kind: 'schedule', term });
  const more = menu('More', () => {
    // What cannot be used now is greyed.
    const x = store.schedOf(term), mine = picks(), full = x.list[x.active].picks.length > 0, many = shown().length > 1;
    return [full && shown().length < 3 && ['Try another version', versions('another')], !off() && !seat?.shut && ['Build a schedule for me', build], ['Share', mine.length > 0 && shareIt], pal && [pal.by ? `${pal.by}’s schedule` : 'The schedule sent to me', () => { location.hash = '#/s/' + pal.link; }], ['Add to calendar', mine.length > 0 && (async () => (await sharing()).openCalendar({ store, term, list: mine }))], ['Print', mine.length > 0 && (() => print())],
      many && ['Rename', versions('rename')],
      many ? [`Delete ${label()}`, versions('remove'), 'next-clear'] : full && ['Clear', versions('clear'), 'next-clear']].filter(Boolean);
  });
  const goneTitle = (crn) => gone.get(crn) ?? D.group.get(store.get().plan[term]?.find((e) => e.crn === crn)?.g)?.title ?? `Class ${crn}`; // a class that has left the catalog
  let allBad = false, fresh, asks = ''; // fresh: the list of the server at this moment (lib/uptodate.js), asked once for each class that is missing here: it may be newer than an open page
  function problems(mine, lost, paper) { // only what is wrong and can be fixed here
    const s = store.get(), rows = asLines(mine, D), out = [], add = (text, label, fn, key, soft) => out.push(h('li' + (soft ? '.is-soft' : ''), icon('warn'), h('p', text, label && [' ', h('button.btn.link', { type: 'button', 'data-f': key, onClick: fn }, label)])));
    for (const c of lost) fresh?.has(c) === false ? add(`${goneTitle(c)} is no longer in the YLS catalog.`, 'Remove it', () => drop(c, goneTitle(c)), 'gone' + c) : add(`${fresh?.get(c) ?? goneTitle(c)} is not in the list on this page, which may be old.`, 'Reload', () => location.reload(), 'gone' + c);
    for (const o of mine) { const was = s.sched[term]?.other?.[o.crn]; if (!was || D.group.get(was)?.id === o.g) continue; const t = D.group.get(was)?.title; // the school gave the number to another course
      add(`Class ${o.crn} is now ${o.title}. ${t ? `It was ${t}` : 'It had another title'} when you chose it.`, 'Remove it', () => drop(o.crn, o.title), 'other' + o.crn); out.at(-1).lastChild.append(' ', h('button.btn.link', { type: 'button', onClick: () => store.update('schedule', (y) => { delete y.sched[term].other[o.crn]; }) }, 'Keep it')); }
    const say = ({ title: t }) => (mine.some((x) => x.title !== t && x.title.startsWith(brief(t))) ? t : brief(t)); // two with one short name have their full titles
    for (const { a, b, text } of clashPairs(mine, say, paper)) add(text, 'Choose one', () => openClash(a, b, ctx), `pick${a.crn}/${b.crn}`);
    mine.forEach((o, i) => { const k = mine.findIndex((y) => y.g === o.g); if (k < i) add(`Two sections of ${o.title} are on this schedule.`, 'Choose one', () => openClash(mine[k], o, ctx), `pick${mine[k].crn}/${o.crn}`); });
    const two = new Set(); for (const o of mine) {
      const pair = missingPair(o, mine, D);
      if (rows.includes(o)) for (const c of C?.catchesOf(o, { D, state: s }) ?? []) { // in the words of the page it was added from. What it usually needs first stands in its row
        const name = wholeOf(o, D).title; if (!['only', 'taken', 'two'].includes(c.k) || two.has(name + c.other)) continue; if (c.other) two.add(c.other + name); // two clinics are one sentence
        add(`${name}: ${c.text.replace(/^(Only|You|Usually|Not|May)/, (w) => w.toLowerCase())}.`, null, null, null, c.soft || c.k === 'taken');
      }
      if (pair.length) add(`${o.title} is taken together with its ${pairWord(pair)}.`, pairAction(pair), () => addPair(o, pair, ctx), 'pair' + o.crn);
    }
    return out;
  }
  function fit() { // the whole week on one screen, as long as the hours stay readable, with the first of my classes in sight
    const top = wk.el.getBoundingClientRect().top + scrollY, bar = parseFloat(getComputedStyle(document.body).paddingBottom) || 0;
    wk.set({ fill: Math.min(wide.matches ? 1e4 : 640, innerHeight - bar - top - (wide.matches ? (picks().length ? 170 : 66) : 54)) });
  }
  function toUnits(o) { const e = mineBox.querySelector(`[data-f="u${o.crn}"]`); if (!e) return; e.scrollIntoView({ block: 'center' }); e.focus({ preventScroll: true }); } // to the one open question
  const findRules = () => Promise.all([import('../lib/needs.js'), import('../components/reqs.js'), import('../components/term.js'), loadAll(), loadDesc(term).catch(() => {})]).then(async (m) => { const all = Object.assign({}, ...m.slice(0, 3)); await all.nameLost(store.get(), D); rules = all; if (alive) { count(); paint(); } }).catch(() => {});
  function paintNeeds() {
    // The question stands there from the start. The rules, which most of a first visit does without, follow.
    const none = off(), l = (none ?? (rules ? rules.openNeeds(store.get(), D) : store.get().profile.start ? [] : [{ ask: 'See what you must take:' }])); good = l.find((x) => x.met)?.before.trim() ?? ''; needs.hidden = good !== '' || !l.length;
    keepFocus(needs, () => mountIn(needs, good ? [] : l.map((x) => [x.before, x.ask ? askYear(x.ask) : x.key || x.href ? h('a', { href: x.href ?? '#/next/' + x.key, 'data-f': x.key ?? 'need' }, x.text) : x.text && rules.explain(x.text)])), () => heading); if (!rules && picks().length) findRules(); // the first classes of a student who has not said their year
    return !none && l.some((x) => !x.ask && !x.met);
  }
  let asked = false, at = null; // at: the schedule on screen
  function paint() {
    const x = store.schedOf(term), cur = x.list[x.active], mine = picks(), none = off(), t = sums(mine), lost = cur.picks.filter((c) => !D.offering.has(term + '-' + c)), [total, aside] = unitLine(t), plans = paintNeeds();
    if (lost.length && asks !== (asks = lost.join())) import('../lib/uptodate.js').then((m) => m.newest(term)).then((l) => { fresh = l; if (alive) paint(); }).catch(() => {});
    if (at !== x.active) { if (at !== null) clearToast(); at = x.active; }
    const tabbed = shown(); tabs.hidden = tabbed.length < 2; if (tabs.hidden) delete heading.dataset.name; else heading.dataset.name = cur.name;
    version.hidden = tabbed.length < 2 || x.list.filter((l) => l.picks.length).length < 2;
    const line = movedLine(store.get(), D); mountIn(numbers, line && h('div.changes-line', { role: 'status' }, h('p', line), h('button.btn.link', { type: 'button', onClick: () => { store.update('changes seen', (s) => { delete s.sched[term].moved; }); heading.focus({ preventScroll: true }); } }, 'Got it')));
    paintStep(); const own = (store.get().plan[term] ?? []).filter((e) => !e.g && +e.u > 0); ownBox.hidden = !own.length; mountIn(ownBox, own.length > 0 && [`Includes ${andList(own.map((e) => `${e.custom} (${n(e.u, 'unit')})`))} from `, h('a', { href: '#/plan' }, 'My plan'), '.']);
    const unset = mine.filter((o) => o.u2 && !store.get().plan[term]?.find((e) => e.crn === o.crn)?.u), had = sum.contains(document.activeElement);
    mountIn(sum, (!none || t.hi > 0) && h('strong', total), none ? '' : good && mine.length > 0 ? `. ${good}` : [plans && mine.length > 0 && t.hi <= 16 && waitWords(t), plans && mine.length && t.hi <= 16 ? t.lo < 12 && ', 12 to 16 needed' : aside.replace(/\. Choose units.*/, '')], unset.length > 0 && [good ? ' ' : '. ', h('button.btn.link', { type: 'button', onClick: () => toUnits(unset[0]) }, 'Choose units')]); if (had) (sum.querySelector('button') ?? heading).focus({ preventScroll: true }); addBtn.hidden = !mine.length || !!none; more.el.hidden = !mine.length && !lost.length && shown().length < 2;
    keepFocus(page, () => {
      mountIn(tabs, tabbed.map((i) => h('button' + (x.list[i].name.length > 12 ? '.is-named' : ''), { type: 'button', 'data-f': 'tab' + i, 'aria-pressed': String(i === x.active), 'aria-label': `${label(i)}, ${n(totals(picks(i)).count, 'class')}`, onClick: () => open(i) }, x.list[i].name.length === 1 && h('span', 'Schedule '), x.list[i].name)));
      const bad = problems(mine, lost, cur.paper), rest = allBad ? 0 : bad.length - 2; issues.hidden = !bad.length; if (rest > 0) bad.slice(2).forEach((x) => x.classList.add('is-rest')); // paper has them all
      mountIn(issues, bad, rest > 0 && h('li.is-more', h('button.btn.link', { type: 'button', onClick: () => { allBad = true; paint(); issues.querySelectorAll('li')[2].focus(); } }, `${rest} more`)));
      issues.querySelectorAll('li')[2]?.setAttribute('tabindex', '-1');
      const rows = asLines(byExam(mine), D), close = examDays(mine, cur.paper).filter((x) => !/same time/.test(x)), when = [mine.length > 0 && seat?.work(mine), examPeriod(mine, cur.paper), ...close].filter(Boolean).join('. '); const foot = seat?.foot(mine) ?? []; mineBox.hidden = !mine.length && !foot.length; // exams at the same time are among the problems above
      mountIn(mineBox, [mine.length > 0 && [h('header', h('h2', 'My classes'), when && h('p.muted.small', when)), classTable(byExam(mine), { D, store, tones: tones(mine), paper: cur.paper, step: seat?.step, seat: seat?.pick, onRemove: (o) => { const i = rows.indexOf(o); mine.includes(otherHalf(o, D)) ? wholeToggle(o, ctx, false) : drop(o.crn, o.title); const l = mineBox.querySelectorAll('.classes-x button'); (l[Math.min(i, l.length - 1)] ?? heading).focus(); } })], foot, mine.length > 0 && kept && ((line) => line && h('p.muted.small.no-print', line))(kept(true)), mine.length > 0 && sizesNote(D) && h('p.muted.small', sizesNote(D))]);
    }, () => heading);
    const m = marks(), said = mine.some((o) => m[o.crn] === 'in'), ask = mine.filter((o) => said && m[o.crn] !== 'in'); wk.el.hidden = !!none && !mine.length; wk.set({ offerings: mine, wait: new Set(mine.filter((o) => m[o.crn] === 'wait')), ask: new Set(ask), // once one is In, only In is solid, as in unsure() of lib/waiting.js
      empty: emptyWeek() }); fit(); if (!rules && !asked && store.get().profile.start) { asked = true; findRules(); }
  }

  const adder = (cls) => h('a.btn.primary' + cls, { href: '#/next' }, 'Add classes'), addBtn = adder('.next-open');
  const version = h('button.btn.next-ver', { type: 'button', 'data-f': 'ver', onClick: compare }, 'Compare');
  const switched = h('div', { hidden: true }); // the semester has changed, or is about to (components/turn.js). Most of the year there is nothing to say
  if (D.posting.length || Object.keys(store.get().sched).some((t) => t < term)) import('../components/turn.js').then((m) => { const x = m.turnLine({ D, store }); if (x && alive) { switched.replaceWith(x); fit(); } }).catch(() => {});
  const page = h('div.page.next', h('header.next-head', heading, tabs, h('div.next-acts', version, more.el, addBtn), h('div.next-line', sum, step)), switched, needs, ownBox, numbers, banner, issues, wk.el, mineBox);
  el.append(page); paint();
  if (store.schedOf(term).list.some((l) => l.picks.some((c) => !D.offering.has(term + '-' + c))))
    loadChanges().then((l) => { for (const e of l) if (e.t === term && e.title && !gone.has(String(e.crn))) gone.set(String(e.crn), e.title); if (alive) paint(); }).catch(() => {});
  Promise.all([import('../components/seats.js'), withCatches()]).then(([m, c]) => { C = c;
    seat = m.seats(ctx, { heading, says: () => `${sum.textContent}. ${needs.textContent}` }); stage = seat.stage();
    if (alive) { paint(); fit(); }
  }).catch(() => step.remove());
  import('../lib/copied.js').then((m) => { app = m.inApp(); if (!app && !m.forgets()) return; kept = app ? null : m.keptLine; if (alive) paint(); }).catch(() => {}); // Safari may clear what is saved, and some students never open My plan
  changeBanner({ D, store }).then((x) => { if (alive && x) { banner.append(x); fit(); x.addEventListener('click', () => setTimeout(fit)); } }).catch(() => {});
  let width = innerWidth; const turned = () => { if (!wide.matches && innerWidth === width) return; width = innerWidth; fit(); }, again = () => paint(); // sizes and earlier terms change what the table says
  addEventListener('resize', turned); addEventListener('sizes-changed', again); document.fonts?.ready.then(() => alive && fit());
  const unsub = store.subscribe((s, what) => { if (what === 'filters' || what === 'note' || what === 'interest') return; if (rules) count(); paint(); });
  return { unmount() { alive = false; unsub(); more.off(); removeEventListener('resize', turned); removeEventListener('sizes-changed', again); } };
}
