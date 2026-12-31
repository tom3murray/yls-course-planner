// The front page: next semester's week, the classes on it, and one list to add from.
import { h, icon, toast, dialog, mountIn, announce } from '../lib/dom.js';
import { DAYS, DAYS_LONG, termLabel, ENROLL } from '../lib/format.js';
import { makeSearch } from '../lib/search.js';
import { honorsStatus } from '../lib/honors.js';
import { clashesWith, conflicts, examIssues, totals, withUnits } from '../lib/schedule.js';
import { loadChanges } from '../lib/changes.js';
import { missingPair, repeatOf } from '../lib/relations.js';
import { vlist } from '../components/vlist.js';
import { week, tones } from '../components/week.js';
import { offeringRow, openOffering, nameOf, addPair, classTable, examList } from '../components/offer.js';
import { changeBanner } from '../components/changes.js';

const sharing = () => import('../components/share.js');
const tools = () => import('../components/suggest.js'); // large, and most visits do not need it

// ---- pure helpers (tests/unit/next.test.mjs)
export const NONE = { q: '', fit: false, days: [], units: [], work: '', nocap: false, en: [], req: [] };
export const COUNTS = { exp: 'Experiential', pr: 'Professional responsibility', ccc: 'Cross-cultural', crim: 'Criminal law' };
const OPTIONS = { days: [1, 2, 3, 4, 5, 6, 7], units: [1, 2, 3, 4], work: ['', 'exam', 'noexam'], en: Object.keys(ENROLL), req: Object.keys(COUNTS) };
// Saved filters come back only if the panel still has a control for them. A search is never saved.
export const cleanFilters = (f) => Object.fromEntries(Object.entries(NONE).map(([k, d]) => {
  const v = f?.[k], ok = OPTIONS[k];
  if (Array.isArray(d)) return [k, Array.isArray(v) ? [...new Set(v.filter((x) => ok.includes(x)))] : []];
  return [k, k !== 'q' && typeof v === typeof d && (!ok || ok.includes(v)) ? v : d];
}));
// A link from another page can ask for one thing, such as #/next/pr.
export const askedFor = (k) => (COUNTS[k] ? { req: [k] } : k === 'writing' ? { work: 'noexam' } : k === 'small' ? { nocap: true } : null);
const counts = (o, k) => (o.req ?? []).includes(k) || (k === 'crim' && /^criminal law and administration/i.test(o.title));
export function keeps(o, f, { picks = [] } = {}) {
  // First-term courses are assigned, not chosen, so they show only when someone searches for one.
  if (!f.q.trim() && (o.req ?? []).includes('first') && !picks.some((p) => p.id === o.id)) return false;
  if (f.days.length && !(o.m.length && o.m.every((m) => f.days.includes(m[0])))) return false;
  if (f.fit && clashesWith(o, picks).length) return false;
  if (f.units.length && !f.units.some((u) => (u === 4 ? (o.u2 ?? o.u) >= 4 : o.u <= u && u <= (o.u2 ?? o.u)) || (u === 1 && o.u < 1))) return false;
  if (f.en.length && !f.en.includes(o.en)) return false;
  const ev = o.ev ?? '';
  if (f.work === 'exam' && !/exam/i.test(ev)) return false;
  if (f.work === 'noexam' && (!/paper/i.test(ev) || /exam (and paper )?required|exam and paper/i.test(ev))) return false;
  if (f.nocap && !['none', 'maybe'].includes(honorsStatus(o).k)) return false;
  return !f.req.length || f.req.some((k) => counts(o, k));
}
const bare = (o) => o.title.replace(/^\[?(the|an?)\]?\s+/i, '');
// Fieldwork, directed research and the like go with another class or are arranged with a professor, so they come after the classes one chooses from.
const addOn = (o) => /fieldwork|directed (research|reading)|supervised|independent (writing|study|research)/i.test(o.title) || (!o.m.length && /^advanced /i.test(o.title));
export const byTitle = (list) => [...list].sort((a, b) => addOn(a) - addOn(b) || bare(a).localeCompare(bare(b)) || a.sec.localeCompare(b.sec));
export const countFilters = (f) => Object.entries(f).filter(([k, v]) => k !== 'q' && (Array.isArray(v) ? v.length : v)).length;
const n = (x, w) => `${x} ${w}${x === 1 ? '' : /(sh|ch|s)$/.test(w) ? 'es' : 's'}`;
export function unitLine({ lo, hi, count }) { // -> [total, what is worth knowing about it]. Terms need 12 to 16 units.
  if (!count) return ['No classes yet', ''];
  const total = lo === hi ? n(lo, 'unit') : `${lo} to ${hi} units`;
  return [total, hi < 12 ? ' of at least 12' : lo > 16 ? ', over the maximum of 16' : ` in ${n(count, 'class')}`];
}

const keepFocus = (el, paint, fallback) => { // rebuild part of the page without losing the keyboard's place
  const a = document.activeElement, k = el.contains(a) && a.dataset.f; paint();
  if (k) (el.querySelector(`[data-f="${CSS.escape(k)}"]`) ?? fallback?.())?.focus({ preventScroll: true });
};
function menu(label, items) { // a button with a short list of actions. items() -> [[text, onClick]], read each time it opens
  const box = h('div.next-menu', { hidden: true }), btn = h('button.btn', { type: 'button', 'aria-expanded': 'false', 'data-f': 'more', onClick: () => show(box.hidden) }, label, icon('down')), el = h('div.next-more', btn, box);
  const away = (e) => { if (!el.contains(e.target)) show(false); };
  function show(on) {
    if (on) mountIn(box, items().map(([text, fn, cls]) => h('button', { class: cls, type: 'button', onClick: () => { show(false); btn.focus({ preventScroll: true }); fn(); } }, text)));
    box.hidden = !on; btn.setAttribute('aria-expanded', String(on)); document[on ? 'addEventListener' : 'removeEventListener']('pointerdown', away);
    if (on) box.querySelector('button')?.focus({ preventScroll: true });
  }
  el.addEventListener('keydown', (e) => {
    if (box.hidden) return; const l = [...box.children], i = l.indexOf(document.activeElement);
    if (e.key === 'Escape') { e.preventDefault(); show(false); btn.focus(); }
    else if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); l[(i + (e.key === 'ArrowDown' ? 1 : -1) + l.length) % l.length].focus(); }
  });
  el.addEventListener('focusout', (e) => { if (!box.hidden && e.relatedTarget && !el.contains(e.relatedTarget)) show(false); });
  return { el, off: () => show(false) };
}
let lastQ = ''; // a search survives a look at a course page, but not a new visit

export function mount(el, { D, store, params = [] }) {
  const term = D.next, name = D.nextTerm.label, all = D.byTerm.get(term), search = makeSearch(D), ctx = { D, store, term }, wide = matchMedia('(min-width:1000px)');
  const asked = askedFor(params[0]); let F = asked ? { ...NONE, ...asked } : { ...cleanFilters(store.get().prefs.next), q: lastQ }, alive = true, saveT, sayT, ghost = null, close = null, gone = new Map();
  const picks = () => store.picksOf(term).map((c) => D.offering.get(term + '-' + c)).filter(Boolean);

  // ---- the list to add from
  const rows = new Map(), row = (o) => { let r = rows.get(o.id); if (!r) rows.set(o.id, (r = offeringRow(o, ctx))); return r; };
  const list = vlist({ items: [], render: row, key: (o) => o.id, estimate: 122, empty: '' }); let shown = null;
  const none = h('div.next-none', { hidden: true }), done = h('button.btn.primary.next-done', { type: 'button', onClick: () => { togglePanel(); filterBtn.focus({ preventScroll: true }); } }), count = h('p.next-count'), clearBtn = h('button.btn.link', { type: 'button', onClick: () => { set(NONE); box.value = ''; box.focus({ preventScroll: true }); } }, 'Clear filters');
  const box = h('input.input', { type: 'search', id: 'next-q', placeholder: 'Class or professor', 'aria-label': 'Search classes', autocomplete: 'off', value: F.q, onInput: () => set({ q: box.value }) });
  const persist = () => { clearTimeout(saveT); saveT = null; store.update('filters', (s) => { const { q, ...keep } = F; s.prefs.next = keep; }); };
  function set(patch) {
    F = { ...F, ...patch }; lastQ = F.q; clearTimeout(saveT); saveT = setTimeout(persist, 400); paintList(true);
    clearTimeout(sayT); sayT = setTimeout(() => alive && announce(count.textContent), 700);
  }
  const result = (f) => { const hits = search.offerings(term, f.q), c = { picks: picks() }, l = (hits ?? all).filter((o) => keeps(o, f, c)); return hits ? l : byTitle(l); };
  function paintList(top) {
    const next = result(F), on = countFilters(F), y = scrollY, total = all.filter((o) => keeps(o, NONE, { picks: picks() })).length;
    if (top) scroller.scrollTop = 0;
    if (!shown || next.length !== shown.length || next.some((o, i) => o !== shown[i])) { list.set((shown = next)); if (scrollY !== y) scrollTo(0, y); } // the list scrolls in its own box, never the page
    count.textContent = next.length === total ? n(total, 'class') : `${next.length} of ${n(total, 'class')}`;
    done.textContent = `Show ${n(next.length, 'class')}`; clearBtn.hidden = !on; badge.textContent = on || ''; filterBtn.setAttribute('aria-label', on ? `Filters, ${on} on` : 'Filters'); syncs.forEach((f) => f());
    none.hidden = next.length > 0; list.el.hidden = !next.length; if (next.length) return;
    const q = F.q.trim(), free = q && on ? result({ ...NONE, q }).length : 0;
    mountIn(none, h('p', q ? `Nothing in ${name} matches “${q}”${on ? ' with these filters' : ''}.` : 'No class passes every filter.'),
      free > 0 ? h('button.btn', { type: 'button', onClick: () => set({ ...NONE, q: F.q }) }, `Show ${free === 1 ? 'the 1 match' : `all ${free} matches`}`) : q && !on && h('p.muted', 'It may be offered in another term. ', h('a', { href: '#/courses' }, 'Look through all courses')));
  }

  // ---- filters: built once, then kept in step with F
  const syncs = [], group = (l, ...k) => h('fieldset', h('legend', l), ...k), flip = (l, v) => (l.includes(v) ? l.filter((x) => x !== v) : [...l, v]);
  const toggles = (k, opts) => h('div.next-opts', opts.map(([v, l, long]) => { const b = h('button', { type: 'button', 'aria-label': long, onClick: () => set({ [k]: Array.isArray(F[k]) ? flip(F[k], v) : F[k] === v ? '' : v }) }, l); syncs.push(() => b.setAttribute('aria-pressed', String(Array.isArray(F[k]) ? F[k].includes(v) : F[k] === v))); return b; }));
  const check = (k, l) => { const c = h('input', { type: 'checkbox', onChange: () => set({ [k]: c.checked }) }); syncs.push(() => { c.checked = F[k]; }); return h('label.next-check', c, l); };
  const weekend = all.some((o) => o.m.some((m) => m[0] > 5));
  const panel = h('div.next-filters', { id: 'next-filters', role: 'group', 'aria-label': 'Filters', hidden: true },
    check('fit', 'Fits my schedule'),
    group('Exam or paper', toggles('work', [['exam', 'Exam'], ['noexam', 'Paper']])),
    check('nocap', 'Usually no Honors limit'),
    group('Units', toggles('units', [[1, '1', '1 unit'], [2, '2', '2 units'], [3, '3', '3 units'], [4, '4+', '4 or more units']])),
    group('Meets only on', toggles('days', (weekend ? [1, 2, 3, 4, 5, 6, 7] : [1, 2, 3, 4, 5]).map((d) => [d, DAYS[d], DAYS_LONG[d]]))),
    group('Enrollment type', toggles('en', Object.entries({ ...ENROLL, clinic: 'Clinic' }))),
    group('Counts toward', toggles('req', Object.entries(COUNTS))), done);
  const badge = h('span.next-badge');
  const filterBtn = h('button.btn', { type: 'button', 'aria-expanded': 'false', 'aria-controls': 'next-filters', onClick: togglePanel }, 'Filters', badge);
  function togglePanel() { panel.hidden = !panel.hidden; filterBtn.setAttribute('aria-expanded', String(!panel.hidden)); scroller.scrollTop = 0; }
  const scroller = h('div.next-scroll', panel, list.el, none);
  const adder = h('section.next-add', { 'aria-label': 'Add classes' }, h('div.next-search', h('div.next-q', icon('search'), box), filterBtn), h('div.next-countrow', count, clearBtn), scroller);
  // The page router puts long lists back where they were. This one scrolls inside its own box.
  list.el.vlist = { save: () => null, restore: () => null };

  // ---- the schedule
  const heading = h('h1', { tabindex: -1 }, `${name} schedule`), sum = h('p.next-sum'), tabs = h('div.next-tabs', { role: 'group', 'aria-label': 'My schedules' });
  const issues = h('ul.next-issues', { 'aria-label': 'Problems' }), banner = h('div'), mineBox = h('section.next-mine'), side = h('section.next-main', { 'aria-label': 'My schedule' });
  const wk = week({ offerings: picks(), onPick: (o) => openOffering(o, ctx) });
  const sums = (l) => totals(withUnits(l, store.get().plan[term]));
  const drop = (crn, title) => { const undo = store.togglePick(term, crn); toast(`${title} removed`, { label: 'Undo', onClick: undo }); };
  const edit = (what, fn) => store.update(what, (s) => fn((s.sched[term] ??= store.schedOf(term, s))));
  const long = (x) => (x.length === 1 ? 'Schedule ' + x : x);
  function rename() {
    const x = store.schedOf(term), i = x.active;
    dialog('Rename this schedule', (close) => { const inp = h('input.input', { id: 'next-name', maxlength: 24, value: x.list[i].name });
      return h('form.stack', { onSubmit: (e) => { e.preventDefault(); const v = inp.value.trim(); if (v) edit('schedule', (y) => { y.list[i].name = v; }); close(); } }, h('label', { for: 'next-name' }, 'Name'), inp, h('div.row', h('button.btn.primary', { type: 'submit' }, 'Save name'))); });
    document.getElementById('next-name')?.select();
  }
  function copyTo(i, from = store.schedOf(term).active) {
    const x = store.schedOf(term), undo = edit('schedule', (y) => { y.list[i].picks = [...x.list[from].picks]; y.active = i; });
    toast(`Copied. You are now on ${long(x.list[i].name).replace(/^S/, 's')}.`, { label: 'Undo', onClick: undo });
  }
  function copy() { // an empty schedule is used without asking
    const x = store.schedOf(term), i = x.list.findIndex((l) => !l.picks.length); if (i >= 0) return copyTo(i);
    dialog('Which schedule should it replace?', (close) => h('div.stack', x.list.map((l, k) => k !== x.active && h('button.btn', { type: 'button', onClick: () => { close(); copyTo(k); } }, `${long(l.name)}, ${n(l.picks.length, 'class')}`))));
  }
  const emptyWeek = (x) => [wide.matches ? 'Your week is empty. Choose a class from the list and press Add.' : 'Your week is empty. Press “Add classes” to start.',
    x.active > 0 && x.list[0].picks.length > 0 && h('button.btn', { type: 'button', onClick: () => { copyTo(x.active, 0); heading.focus({ preventScroll: true }); } }, `Start from a copy of ${long(x.list[0].name).replace(/^S/, 's')}`)];
  function clearSched() { const x = store.schedOf(term), undo = edit('schedule', (y) => { y.list[y.active].picks = []; }); toast(`${long(x.list[x.active].name)} cleared`, { label: 'Undo', onClick: undo }); }
  async function compare() {
    const { miniWeek } = await tools(); // my own schedules, side by side
    const x = store.schedOf(term), cols = x.list.map((l, i) => ({ l, i, os: l.picks.map((c) => D.offering.get(term + '-' + c)).filter(Boolean) })).filter((c) => c.os.length);
    const free = (os) => [1, 2, 3, 4, 5].filter((d) => !totals(os).days.has(d)).map((d) => DAYS_LONG[d]).join(', ');
    dialog('Compare schedules', (close) => h('ul.next-compare', cols.map((c) => { const t = sums(c.os), hit = conflicts(c.os);
      return h('li', h('h3', long(c.l.name), c.i === x.active && h('span.muted', ' (open now)')), h('p', h('strong', unitLine(t)[0]), `, ${n(t.exams, 'exam')}`, hit.length > 0 && [', ', h('span.next-warn', n(hit.length, 'clash'))]), miniWeek(c.os), h('ul', c.os.map((o) => h('li', nameOf(o, D)))),
        h('p.muted.small', free(c.os) ? `Free on ${free(c.os)}` : 'Class every weekday'),
        c.i !== x.active && h('button.btn', { type: 'button', onClick: () => { close(); store.setActive(term, c.i); } }, 'Open this one')); })), { wide: true });
  }
  const shareIt = async () => (await sharing()).openShare({ D, store, kind: 'schedule', term });
  const more = menu('More', () => {
    const x = store.schedOf(term), mine = picks(), full = x.list[x.active].picks.length > 0;
    return [['Build a schedule for me', async () => (await tools()).openScheduleBuilder({ D, store, term })],
      x.list.filter((l) => l.picks.length).length > 1 && ['Compare schedules', compare],
      full && ['Copy to another schedule', copy],
      ['Rename', rename], mine.length > 0 && ['Add to calendar', async () => (await sharing()).openCalendar({ store, term, list: mine })], mine.length > 0 && ['Print', async () => (await sharing()).printSchedule({ term, name: x.list[x.active].name, list: mine })],
      full && ['Clear', clearSched, 'next-clear']].filter(Boolean);
  });
  const goneTitle = (crn) => gone.get(crn) ?? D.group.get(store.get().plan[term]?.find((e) => e.crn === crn)?.g)?.title ?? `A class (CRN ${crn})`; // a class that has left the catalog
  function problems(mine, lost, t) { // only what is wrong and can be fixed here
    const s = store.get(), out = [], add = (text, label, fn, key) => out.push(h('li', icon('warn'), h('p', text), label && h('button.btn.link', { type: 'button', 'data-f': key, onClick: fn }, label)));
    for (const c of lost) add(`${goneTitle(c)} is no longer in the YLS catalog.`, 'Remove it', () => drop(c, goneTitle(c)), 'gone' + c);
    for (const [a, b] of conflicts(mine)) if (a.g !== b.g) add(`${a.title} and ${b.title} meet at the same time.`);
    mine.forEach((o, i) => { if (mine.findIndex((y) => y.g === o.g) < i) add(`Two sections of ${o.title} are on this schedule. Keep one.`); });
    if (t.lo > 16) add(`This is ${n(t.lo - 16, 'unit')} over the maximum of 16.`);
    for (const o of mine) {
      const was = repeatOf(o, s, D), pair = missingPair(o, mine, D);
      if (was) add(`You already took ${o.title} in ${termLabel(was)}.`);
      if (pair.length) add(`${o.title} is taken together with ${pair.length === 1 ? pair[0].title : `one of ${pair.length} matching sections`}.`, pair.length === 1 ? 'Add it' : 'Choose one', () => addPair(o, pair, ctx), 'pair' + o.crn);
    }
    for (const e of examIssues(mine)) if (e.k === 'overlap') add(e.text);
    return out;
  }
  function fit() { // the whole week on one screen, as long as the hours stay readable
    const top = wk.el.getBoundingClientRect().top + scrollY, untimed = picks().some((o) => !o.m.length), bar = parseFloat(getComputedStyle(document.body).paddingBottom) || 0;
    wk.set({ fill: Math.min(wide.matches ? 1e4 : 640, innerHeight - bar - top - (wide.matches ? 66 : 54) - (untimed && wide.matches ? 48 : 0)) });
  }
  function paint() {
    const x = store.schedOf(term), cur = x.list[x.active], mine = picks(), t = sums(mine), lost = cur.picks.filter((c) => !D.offering.has(term + '-' + c)), [total, aside] = unitLine(t);
    mountIn(sum, h('strong', total), aside);
    keepFocus(side, () => {
      mountIn(tabs, x.list.map((l, i) => h('button', { type: 'button', 'data-f': 'tab' + i, 'aria-pressed': String(i === x.active), 'aria-label': `${long(l.name)}, ${n(l.picks.length, 'class')}`, onClick: () => store.setActive(term, i) }, l.name)));
      const bad = problems(mine, lost, t); issues.hidden = !bad.length; mountIn(issues, bad);
      const exams = examList(mine), near = examIssues(mine).filter((e) => e.k !== 'overlap');
      mineBox.hidden = !mine.length;
      mountIn(mineBox, mine.length > 0 && [h('h2', 'My classes'), classTable(mine, { D, store, tones: tones(mine), onRemove: (o) => drop(o.crn, o.title) }),
        exams && [h('h2', 'Exams'), exams, near.length > 0 && h('p.muted', near.map((e) => e.text).join(' '))]]);
    }, () => heading);
    wk.set({ offerings: mine, ghost, empty: emptyWeek(x) }); fit();
  }

  // ---- on a phone the list opens over the whole screen
  function openList() {
    if (close) return; ghost = null; const shut = dialog('Add classes', adder); close = shut;
    const d = adder.closest('dialog'); d.classList.add('next-sheet'); d.addEventListener('close', () => { close = null; if (alive) grid.append(adder); });
  }
  const addBtn = h('button.btn.primary.next-open', { type: 'button', onClick: openList }, icon('plus'), 'Add classes');
  const share = h('button.btn.next-share', { type: 'button', 'data-f': 'share', onClick: shareIt, 'aria-label': 'Share' }, icon('share'), h('span', 'Share'));
  side.append(h('header.next-head', h('div.next-title', heading, sum), tabs, h('div.next-acts', share, more.el), addBtn), banner, issues, wk.el, mineBox);
  const grid = h('div.next-grid', side, adder), page = h('div.page.next', grid);

  // Preview the class under the pointer or keyboard focus on the week.
  const preview = (o) => { if (o === ghost || !wide.matches) return; ghost = o; wk.set({ offerings: picks(), ghost }); };
  const over = (e) => { const r = e.target.closest?.('.offer'), o = r && D.offering.get(r.dataset.id); preview(o && !store.picksOf(term).includes(o.crn) ? o : null); };
  if (matchMedia('(hover:hover)').matches) { list.el.addEventListener('mouseover', over); list.el.addEventListener('mouseleave', () => preview(null)); }
  list.el.addEventListener('focusin', (e) => { if (e.target.matches(':focus-visible')) over(e); }); list.el.addEventListener('focusout', (e) => { if (!list.el.contains(e.relatedTarget)) preview(null); });

  el.append(page); paint(); paintList();
  if (asked) { set({}); history.replaceState(history.state, '', '#/next'); } // a link that asks for something is a filter like any other: it can be changed or cleared, so the address must not bring it back
  if (store.schedOf(term).list.some((l) => l.picks.some((c) => !D.offering.has(term + '-' + c))))
    loadChanges().then((l) => { for (const e of l) if (e.t === term && e.title && !gone.has(String(e.crn))) gone.set(String(e.crn), e.title); if (alive) paint(); }).catch(() => {});
  changeBanner({ D, store }).then((x) => { if (alive && x) { banner.append(x); fit(); x.addEventListener('click', () => setTimeout(fit)); } }).catch(() => {});
  let width = innerWidth; const turned = () => { if (!wide.matches && innerWidth === width) return; width = innerWidth; if (wide.matches) close?.(); fit(); }, again = () => paint(); // sizes change what the table says
  addEventListener('resize', turned); addEventListener('sizes-changed', again); document.fonts?.ready.then(() => alive && fit());
  const unsub = store.subscribe((s, what) => { if (what === 'filters' || what === 'note' || what === 'interest') return; ghost = null; paint(); paintList(); });
  return { unmount() { alive = false; document.querySelector('.toast')?.remove(); unsub(); more.off(); close?.(); removeEventListener('resize', turned); removeEventListener('sizes-changed', again); if (saveT) persist(); } };
}
