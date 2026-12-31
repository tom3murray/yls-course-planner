// "Next semester": a filterable list of the coming term beside up to three candidate schedules.
import { h, icon, toast, dialog, mountIn, announce } from '../lib/dom.js';
import { DAYS, DAYS_LONG, time, meets, units, exam, date, seasonOf, termLabel, GRADE, ENROLL } from '../lib/format.js';
import { makeSearch } from '../lib/search.js';
import { honorsStatus } from '../lib/honors.js';
import { isBlackLetter } from '../lib/blackletter.js';
import { clashesWith, conflicts, examIssues, totals } from '../lib/schedule.js';
import { loadEvals } from '../lib/evals.js';
import { loadChanges } from '../lib/changes.js';
import { missingPre, missingPair, repeatOf } from '../lib/relations.js';
import { phaseFor } from '../lib/bids.js';
import { gaps } from '../lib/requirements.js';
import { yearsOf, isTransfer } from '../lib/planops.js';
import { vlist } from '../components/vlist.js';
import { week } from '../components/week.js';
import { offeringRow, openOffering, nameOf, notEnrolled, preText, addPair } from '../components/offer.js';
import { changeBanner } from '../components/changes.js';
import { shareButton } from '../components/share.js';
import { openScheduleBuilder } from '../components/suggest.js';

// ---- pure helpers (tests/unit/next.test.mjs)
export const NONE = { q: '', days: [], from: 0, to: 0, fit: false, units: [], en: [], work: '', nocap: false, exp: false, pr: false, ccc: false, bl: false, small: false, field: false, nofri: false, req: false, need: '', interest: '', first: false, no: false, sort: 'title' };
export const cleanFilters = (f) => Object.fromEntries(Object.entries(NONE).map(([k, d]) => { const v = f?.[k]; return [k, v != null && typeof v === typeof d && Array.isArray(v) === Array.isArray(d) ? v : d]; }));
const WORK = { exam: 'Has an exam', noexam: 'Paper, no required exam', unposted: 'Exam or paper not posted' };
const INTEREST = { any: 'Must, want or maybe', must: 'Must take', want: 'Want', maybe: 'Maybe', unset: 'Not marked yet' };
// Needs that a link (#/next/<need>) or the strip at the top can filter by.
export const NEEDS = {
  crim: ['Criminal Law', (o) => (o.req ?? []).includes('crim') || /^criminal law and administration/i.test(o.title)], pr: ['Professional responsibility', (o) => (o.req ?? []).includes('pr')],
  exp: ['Experiential', (o) => (o.req ?? []).includes('exp')], ccc: ['Cross-cultural competency', (o) => (o.req ?? []).includes('ccc')],
  writing: ['Courses with a paper', (o) => /paper/i.test(o.ev ?? '') && !/response/i.test(o.ev ?? '')], graded: ['Graded courses', (o) => o.gm === 1 || o.gm === 2],
};
// Work done one to one or in the field has few seats by nature, so it is not what a student looking for a small class means.
const SOLO = /directed research|fieldwork|externship|independent (study|research)|supervised (research|reading)/i;
export function keeps(o, f, { picks = [], interest = {}, black = () => false } = {}) {
  const i = interest[o.g], req = o.req ?? [], mine = picks.some((p) => p.id === o.id);
  if (!f.first && req.includes('first') && !mine) return false;
  if (!f.no && i === 'no' && !mine) return false;
  if (f.days.length && !(o.m.length && o.m.every((m) => f.days.includes(m[0])))) return false;
  if ((f.from || f.to) && !(o.m.length && o.m.every((m) => m[1] >= f.from && (!f.to || m[2] <= f.to)))) return false;
  if (f.fit && clashesWith(o, picks).length) return false;
  if (f.units.length && !f.units.some((u) => (u === 5 ? (o.u2 ?? o.u) >= 5 : o.u <= u && u <= (o.u2 ?? o.u)) || (u === 1 && o.u < 1))) return false;
  if (f.en.length && !f.en.includes(o.en)) return false;
  const ev = o.ev ?? '';
  if (f.work === 'exam' && !/exam/i.test(ev)) return false;
  if (f.work === 'noexam' && (!/paper/i.test(ev) || /exam (and paper )?required|exam and paper/i.test(ev))) return false;
  if (f.work === 'unposted' && ev && !/not applicable/i.test(ev)) return false;
  if (f.nocap && !['none', 'maybe'].includes(honorsStatus(o).k)) return false;
  if (f.small && !(o.cap && o.cap <= 15 && (f.field || !SOLO.test(o.title)))) return false;
  if (f.nofri && o.m.some((m) => m[0] === 5)) return false;
  if (f.req && !['crim', 'pr', 'exp', 'ccc'].some((k) => NEEDS[k][1](o))) return false;
  if (f.need && NEEDS[f.need] && !NEEDS[f.need][1](o)) return false;
  for (const k of ['exp', 'pr', 'ccc']) if (f[k] && !req.includes(k)) return false;
  if (f.bl && !black(o.g)) return false;
  if (f.interest && !(f.interest === 'any' ? i && i !== 'no' : f.interest === 'unset' ? !i : i === f.interest)) return false;
  return true;
}
const first = (o) => (o.m.length ? Math.min(...o.m.map((m) => m[0] * 1440 + m[1])) : 1e9), rank = { must: 0, want: 1, maybe: 2, no: 4 };
const last = (o) => (o.prof[0] ?? '\uffff').replace(/,? (Jr|Sr|II|III|IV)\.?$/, '').split(' ').at(-1);
export function sortOffers(list, by, interest = {}) {
  const bare = (o) => o.title.replace(/^\[?(the|an?)\]?\s+/i, ''), t = (a, b) => bare(a).localeCompare(bare(b)) || a.sec.localeCompare(b.sec);
  const cmp = { title: t, time: (a, b) => first(a) - first(b) || t(a, b), units: (a, b) => (b.u2 ?? b.u) - (a.u2 ?? a.u) || t(a, b), interest: (a, b) => (rank[interest[a.g]] ?? 3) - (rank[interest[b.g]] ?? 3) || t(a, b), prof: (a, b) => last(a).localeCompare(last(b)) || t(a, b) }[by] ?? t;
  return [...list].sort(cmp);
}
export function activeFilters(f) { // -> [{k, label, off: patch that removes it}]
  const out = [], add = (on, k, label, off = { [k]: NONE[k] }) => on && out.push({ k, label, off });
  add(NEEDS[f.need], 'need', 'Meets: ' + NEEDS[f.need]?.[0]);
  add(f.days.length, 'days', 'Only ' + [...f.days].sort().map((d) => DAYS[d]).join(', '));
  add(f.from, 'from', `Starts ${time(f.from)} or later`); add(f.to, 'to', `Ends by ${time(f.to)}`);
  add(f.units.length, 'units', [...f.units].sort().map((u) => (u === 5 ? '5+' : u)).join(' or ') + (f.units.length === 1 && f.units[0] === 1 ? ' unit' : ' units'));
  for (const e of f.en) add(true, 'en-' + e, ENROLL[e] ?? e, { en: f.en.filter((x) => x !== e) });
  add(f.work, 'work', WORK[f.work]); add(f.nocap, 'nocap', 'Usually no Honors cap'); add(f.exp, 'exp', 'Experiential'); add(f.pr, 'pr', 'Professional responsibility'); add(f.ccc, 'ccc', 'Cross-cultural');
  add(f.interest, 'interest', 'My interest: ' + (INTEREST[f.interest] ?? '').toLowerCase()); add(f.field, 'field', 'Small classes include fieldwork and research'); add(f.first, 'first', 'Showing first-term courses'); add(f.no, 'no', 'Showing courses marked “Not for me”');
  return out;
}
export function unitRule({ lo, hi, count }) { // the 12 to 16 units per term rule, in words
  const n = (x) => `${x} unit${x === 1 ? '' : 's'}`;
  if (!count) return { ok: true, text: 'Most terms need 12 to 16 units.' };
  if (hi < 12) return { ok: false, text: `Add at least ${n(12 - hi)} to reach the 12 unit minimum.` };
  if (lo > 16) return { ok: false, text: `${n(lo - 16)} over the 16 unit maximum.` };
  if (lo < 12) return { ok: true, text: 'Reaches 12 units only if you take the higher unit option.' };
  if (hi > 16) return { ok: true, text: 'Stays within 16 units only if you take the lower unit option.' };
  return { ok: true, text: 'Within the 12 to 16 units allowed each term.' };
}

const QUICK = [['fit', 'Fits my schedule'], ['small', '15 seats or fewer'], ['bl', 'Black letter (estimate)'], ['nofri', 'No Friday class'], ['req', 'Meets a requirement']];
const andList = (l) => (l.length < 3 ? l.join(' and ') : l.slice(0, -1).join(', ') + ' and ' + l.at(-1));
const SHOW = { crim: 'Criminal Law', pr: 'professional responsibility', exp: 'experiential courses', ccc: 'cross-cultural courses', writing: 'courses with a paper' };
const midway = (t) => (/^(Criminal Law|Supervised Analytic|Substantial Paper)/.test(t) ? t : t[0].toLowerCase() + t.slice(1)); // a title used inside a sentence
const day = (iso) => date(iso, { month: 'long', day: 'numeric' });
export function phaseText({ id, dates }) { // where bidding stands, in one or two sentences
  const at = (k) => dates.find((x) => x.id === k), about = (x) => (x.approx ? 'about ' : '') + day(x.start);
  if (id === 'before') return `Bidding opens ${about(at('bidding'))}.`;
  if (id === 'bidding') return `Bidding is open until ${day(at('bidding').end)}.`;
  if (id === 'review') return `Bidding is over. Results are expected ${about(at('results'))}.`;
  if (id === 'results') return 'Bidding is over. Waitlists and add/drop are what is left.';
  if (id === 'adddrop') return `Add/drop is open until ${at('adddrop').approx ? 'about ' : ''}${day(at('adddrop').end)}.`;
  return 'Bidding and add/drop are over for this term.';
}
const honorsLine = (o) => (o.gm === 3 ? 'Credit/fail' : `${GRADE[o.gm] ?? 'Grading not posted'} · ${honorsStatus(o).short}`);
const plural = (n, w) => `${n} ${w}${n === 1 ? '' : /(sh|ch|s)$/.test(w) ? 'es' : 's'}`;
const keepFocus = (el, paint, fallback) => { // rebuild part of the page without losing the keyboard's place
  const a = document.activeElement, k = el.contains(a) && a.dataset.f; paint();
  if (k) (el.querySelector(`[data-f="${CSS.escape(k)}"]`) ?? fallback?.())?.focus({ preventScroll: true });
};

export function mount(el, { D, store, params = [] }) {
  const term = D.next, all = D.byTerm.get(term), search = makeSearch(D), ctx = { D, store, term };
  let acted = 0, F = cleanFilters(store.get().prefs.next), tab = 'list', saveT, sayT, shown = [], alive = true, interest0 = { ...store.get().interest };
  const asked = NEEDS[params[0]] ? { need: params[0] } : params[0] === 'small' ? { small: true } : null;
  if (asked) F = { ...NONE, sort: F.sort, ...asked };
  const picks = () => store.picksOf(term).map((c) => D.offering.get(term + '-' + c)).filter(Boolean);

  // ---- list
  const rows = new Map(), row = (o) => { let r = rows.get(o.id); if (!r) rows.set(o.id, (r = offeringRow(o, ctx))); return r; };
  const list = vlist({ items: [], render: row, key: (o) => o.id, estimate: 128, empty: '' });
  const none = h('div.next-none.panel', { hidden: true }), count = h('p.next-count'), chips = h('div.next-chips'), more = h('span.next-badge', { hidden: true });
  const box = h('input.input', { type: 'search', id: 'next-q', placeholder: 'Course or professor', 'aria-label': 'Search courses', autocomplete: 'off', value: F.q, onInput: () => set({ q: box.value }) });
  const bestOpt = h('option', { value: 'title' }, 'Title');
  const sort = h('select.input', { 'aria-label': 'Sort courses', onChange: () => set({ sort: sort.value }) }, bestOpt, [['time', 'Meeting time'], ['units', 'Units'], ['interest', 'My interest'], ['prof', 'Professor']].map(([v, l]) => h('option', { value: v }, l)));
  const persist = () => { clearTimeout(saveT); saveT = null; store.update('filters', (s) => { s.prefs.next = { ...F, need: '' }; }); };
  function set(patch) {
    F = { ...F, ...patch };
    if (asked && Object.entries(asked).some(([k, v]) => F[k] !== v) && location.hash.startsWith('#/next/')) history.replaceState(history.state, '', '#/next'); // the address follows the chip
    clearTimeout(saveT); saveT = setTimeout(persist, 500); paintList(true);
    if ('need' in patch) paintStrip();
    clearTimeout(sayT); sayT = setTimeout(() => alive && announce(count.textContent), 700);
  }
  const clear = () => { box.value = ''; set({ ...NONE, sort: F.sort }); };
  function result(f) {
    const s = store.get(), c = { picks: picks(), interest: s.interest, black: (g) => { const x = D.group.get(g); return !!x && isBlackLetter(x, s).v; } };
    const hits = search.offerings(term, f.q), l = (hits ?? all).filter((o) => keeps(o, f, c));
    return hits && f.sort === 'title' ? l : sortOffers(l, f.sort, s.interest);
  }
  function paintList(byUser) {
    shown = result(F); list.set(shown);
    const act = activeFilters(F), on = act.length + QUICK.filter(([k]) => F[k]).length, hidden = none.hidden;
    count.textContent = shown.length === all.length ? `${plural(all.length, 'course')}` : `${shown.length} of ${plural(all.length, 'course')}`;
    keepFocus(chips, () => mountIn(chips,
      act.map((a) => h('button.next-chip.is-on', { type: 'button', 'data-f': a.k, 'aria-label': 'Remove filter: ' + a.label, onClick: () => set(a.off) }, a.label, icon('x'))),
      QUICK.map(([k, l]) => h('button.next-chip', { type: 'button', 'data-f': k, 'aria-pressed': String(F[k]), onClick: () => set({ [k]: !F[k] }) }, l, F[k] && icon('x'))),
      on > 0 && h('button.btn.link', { type: 'button', 'data-f': 'clear', onClick: clear }, 'Clear all')), () => box);
    more.hidden = !act.length; more.textContent = act.length; bestOpt.textContent = F.q.trim() ? 'Best match' : 'Title'; sort.value = F.sort;
    if (!panel.hidden) syncPanel();
    if (act.length !== acted) { acted = act.length; chips.scrollLeft = 0; }
    none.hidden = !!shown.length;
    if (!shown.length) {
      const free = F.q.trim() && on ? result({ ...NONE, q: F.q }).length : 0;
      mountIn(none, h('p', F.q.trim() ? `Nothing in ${D.nextTerm.label} matches “${F.q.trim()}”${on ? ' with these filters' : ''}.` : 'No course passes every filter.'),
        h('div.row', free > 0 && h('button.btn', { type: 'button', onClick: () => set({ ...NONE, q: F.q, sort: F.sort }) }, `Show ${plural(free, 'match')} without filters`), h('button.btn', { type: 'button', onClick: clear }, 'Clear search and filters'), F.q.trim() && h('a.btn.link', { href: '#/courses' }, 'Look in past terms')));
    }
    if (byUser) { const top = listTop.getBoundingClientRect().top, bar = stickyBottom(); if (top < bar - 1) scrollBy(0, top - bar); }
  }

  // ---- filter panel: built once, then kept in step with F
  const syncs = [], syncPanel = () => syncs.forEach((f) => f());
  const btns = (k, opts) => h('div.next-opts', opts.map(([v, l, long]) => { const b = h('button.next-chip', { type: 'button', 'aria-label': long, onClick: () => set({ [k]: F[k].includes(v) ? F[k].filter((x) => x !== v) : [...F[k], v] }) }, l); syncs.push(() => b.setAttribute('aria-pressed', F[k].includes(v))); return b; }));
  const check = (k, l) => { const c = h('input', { type: 'checkbox', onChange: () => set({ [k]: c.checked }) }); syncs.push(() => { c.checked = F[k]; }); return h('label.next-check', c, l); };
  const select = (k, l, opts, num) => { const s = h('select.input', { onChange: () => set({ [k]: num ? +s.value : s.value }) }, opts.map(([v, t]) => h('option', { value: String(v) }, t))); syncs.push(() => { s.value = String(F[k]); }); return h('label.next-field', h('span', l), s); };
  const group = (l, ...k) => h('fieldset', h('legend', l), ...k);
  const hrs = (a, b, w) => [[0, 'Any time'], ...Array.from({ length: b - a + 1 }, (_, i) => [(a + i) * 60, w + ' ' + time((a + i) * 60)])];
  const satSun = all.some((o) => o.m.some((m) => m[0] > 5));
  const panel = h('div.next-filters.panel', { id: 'next-filters', hidden: true },
    group('Meets only on', btns('days', (satSun ? [1, 2, 3, 4, 5, 6, 7] : [1, 2, 3, 4, 5]).map((d) => [d, DAYS[d], DAYS_LONG[d]])), h('p.muted.small', 'Day and time filters leave out courses with no posted time.')),
    group('Time of day', h('div.next-pair', select('from', 'Starts', hrs(9, 18, 'After'), true), select('to', 'Ends', hrs(10, 21, 'By'), true))),
    group('Units', btns('units', [[1, '1'], [2, '2'], [3, '3'], [4, '4'], [5, '5+']])),
    group('Enrollment', btns('en', Object.entries(ENROLL))),
    group('Work, grading and interest', h('div.next-pair', select('work', 'Exam or paper', [['', 'Any'], ...Object.entries(WORK)]), select('interest', 'My interest', [['', 'Any'], ...Object.entries(INTEREST)])), check('nocap', 'Usually no Honors cap')),
    group('Counts toward', check('exp', 'Experiential'), check('pr', 'Professional responsibility'), check('ccc', 'Cross-cultural competency')),
    group('Hidden by default', check('field', 'Count fieldwork and directed research as small classes'), check('first', 'Show first-term courses'), check('no', 'Show courses I marked “Not for me”')));
  const filterBtn = h('button.btn', { type: 'button', 'aria-expanded': 'false', 'aria-controls': 'next-filters', onClick: () => { panel.hidden = !panel.hidden; filterBtn.setAttribute('aria-expanded', !panel.hidden); syncPanel(); } }, icon('filter'), 'Filters', more);
  const listTop = h('div'), countRow = h('div.next-countrow', count, h('label.next-sort', h('span', 'Sort by'), sort)), bar = h('div.next-bar', h('div.next-search', h('div.next-q', icon('search'), box), filterBtn), chips);
  const stickyBottom = () => Math.max(0, document.querySelector('.top')?.getBoundingClientRect().bottom ?? 0) + bar.offsetHeight + countRow.offsetHeight + 8; // on a phone too, so the box being typed in stays in view

  // ---- schedule panel
  const head = h('div.next-tabs'), sum = h('div.next-sum'), picked = h('div.next-picked'), acts = h('div.next-acts'); let ghost = null, gone = new Map();
  const wk = week({ offerings: picks(), compact: matchMedia('(min-width:1001px)').matches, onPick: (o) => openOffering(o, ctx) });
  const drop = (crn, title) => { const undo = store.togglePick(term, crn); toast(`${title} removed`, { label: 'Undo', onClick: undo }); };
  const edit = (what, fn) => store.update(what, (s) => fn((s.sched[term] ??= store.schedOf(term, s))));
  function rename() {
    const x = store.schedOf(term), i = x.active;
    dialog('Rename schedule', (close) => { const inp = h('input.input', { id: 'next-name', maxlength: 24, value: x.list[i].name });
      return h('form.stack', { onSubmit: (e) => { e.preventDefault(); const v = inp.value.trim(); if (v) edit('schedule', (y) => { y.list[i].name = v; }); close(); } }, h('label', { for: 'next-name' }, 'Name'), inp, h('div.row', h('button.btn.primary', { type: 'submit' }, 'Save name'))); });
    const inp = document.getElementById('next-name'); inp?.select();
    // Saving redraws the panel, so the button that opened this is a new one.
    inp?.closest('dialog')?.addEventListener('close', () => setTimeout(() => side.querySelector('[data-f=ren]')?.focus({ preventScroll: true })));
  }
  function copyTo(i) { const x = store.schedOf(term), from = x.list[x.active], to = x.list[i]; const undo = edit('schedule', (y) => { y.list[i].picks = [...from.picks]; y.active = i; }); toast(`Copied to ${to.name}. You are now editing ${to.name}.`, { label: 'Undo', onClick: undo }); }
  function clearSched() { const x = store.schedOf(term); const undo = edit('schedule', (y) => { y.list[y.active].picks = []; }); toast(`Schedule ${x.list[x.active].name} cleared`, { label: 'Undo', onClick: undo }); }
  const range = (t) => (t.lo === t.hi ? String(t.lo) : `${t.lo}–${t.hi}`);
  const long = (name) => (name.length === 1 ? 'Schedule ' + name : name);
  // A picked section that has left the catalog: what we still know about it.
  const goneTitle = (crn) => gone.get(crn) ?? D.group.get(store.get().plan[term]?.find((e) => e.crn === crn)?.g)?.title;
  function similar(name) { box.value = name ?? ''; set({ ...NONE, sort: F.sort, ...(name ? { q: name } : { fit: true }) }); show('list'); box.focus({ preventScroll: true }); }
  function issuesOf(mine, lost, rule) { // everything that needs a decision, worst first
    const s = store.get(), out = [], name = (o) => nameOf(o, D), add = (text, soft, ...act) => out.push(h('li' + (soft ? '.is-soft' : ''), icon(soft ? 'clock' : 'warn'), h('div', h('p', text), act.length > 0 && h('div.row', act))));
    const btn = (f, label, onClick) => h('button.btn.link', { type: 'button', 'data-f': f, onClick }, label);
    for (const c of lost) { const t = goneTitle(c); add(`${t ? `${t} (CRN ${c})` : `CRN ${c}`} is no longer in the YLS catalog.`, false, btn('gr' + c, 'Remove', () => drop(c, t ?? 'CRN ' + c)), btn('gs' + c, 'Find similar', () => similar(t))); }
    for (const [a, b] of conflicts(mine)) if (a.g !== b.g) add(`${a.title} and ${b.title} meet at the same time.`);
    mine.forEach((o, i) => { const x = mine.find((y) => y.g === o.g); if (mine.indexOf(x) < i) add(`Two sections of ${o.title} are picked: ${[x, o].map((y) => name(y).slice(o.title.length + 2, -1) || 'section ' + y.sec).join(' and ')}. Keep one.`); });
    if (mine.length && !rule.ok && rule.over) add(rule.text);
    for (const o of mine) {
      const was = repeatOf(o, s, D), pre = was ? [] : missingPre(o, s, D), pair = missingPair(o, mine, D);
      if (was) add(`You took ${o.title} in ${termLabel(was)}.`);
      if (pair.length) add(pair.length === 1 ? `${o.title} is taken together with ${pair[0].title}.` : `${o.title} is taken together with one of ${pair.length} matching sections.`, false, btn('pa' + o.crn, pair.length === 1 ? 'Add both' : 'Choose a section', () => addPair(o, pair, ctx)));
      if (o.req.includes('nodrop')) add(`${o.title} has a no-drop policy, so be sure before you enroll.`, true);
      if (pre.length) add(`${o.title}: ${preText(o, pre, D).replace(/^U/, 'u')}.`, true);
    }
    for (const e of [...examIssues(mine)].sort((a, b) => a.a.ex.s.localeCompare(b.a.ex.s))) add(e.text, e.k !== 'overlap');
    return out;
  }
  function compare() { // my own schedules, side by side
    const x = store.schedOf(term), cols = x.list.map((l, i) => ({ l, i, os: l.picks.map((c) => D.offering.get(term + '-' + c)).filter(Boolean) })).filter((c) => c.os.length);
    const none_ = () => h('span.muted', 'None'), free = (os) => [1, 2, 3, 4, 5].filter((d) => !totals(os).days.has(d)).map((d) => DAYS[d]).join(', ');
    const facts = [['Units', (os) => range(totals(os))], ['Classes', (os) => h('ul', os.map((o) => h('li' + (cols.some((c) => !c.os.some((y) => y.crn === o.crn)) ? '.is-diff' : ''), nameOf(o, D))))],
      ['Clashes', (os) => { const c = conflicts(os).length; return c ? h('span.next-barwarn', icon('warn'), plural(c, 'clash')) : none_(); }], ['Days with no class', (os) => free(os) || none_()],
      ['Exams', (os) => totals(os).exams || none_()], ['Honors capped', (os) => os.filter((o) => honorsStatus(o).k === 'cap').length || none_()]];
    dialog('Compare my schedules', (close) => h('div.scroll', { tabindex: 0, role: 'region', 'aria-label': 'Schedules side by side' }, h('table.next-compare',
      h('thead', h('tr', h('td'), cols.map((c) => h('th', { scope: 'col' }, long(c.l.name))))),
      h('tbody', facts.map(([k, f]) => h('tr', h('th', { scope: 'row' }, k), cols.map((c) => h('td', f(c.os))))),
        h('tr', h('td'), cols.map((c) => h('td', h('button.btn', { type: 'button', disabled: c.i === x.active, onClick: () => { close(); store.setActive(term, c.i); } }, c.i === x.active ? 'Open now' : 'Open'))))))), { wide: true });
  }
  function paintSched() {
    const x = store.schedOf(term), cur = x.list[x.active], mine = picks(), t = totals(mine), rule = unitRule(t), clash = conflicts(mine), lost = cur.picks.filter((c) => !D.offering.has(term + '-' + c));
    const exams = mine.filter((o) => o.ex).sort((a, b) => a.ex.s.localeCompare(b.ex.s) || (a.ex.at ?? 1e4) - (b.ex.at ?? 1e4)), undated = mine.filter((o) => !o.ex && (o.exu || /^Exam/.test(o.ev ?? '')));
    wk.set({ offerings: mine, ghost }); side.classList.toggle('is-empty', !cur.picks.length);
    keepFocus(side, () => {
      mountIn(head, h('div.seg', { role: 'group', 'aria-label': 'Candidate schedules' }, x.list.map((l, i) => h('button', { type: 'button', 'data-f': 'tab' + i, 'aria-pressed': String(i === x.active), 'aria-label': `${long(l.name)}, ${plural(l.picks.length, 'course')}`, onClick: () => store.setActive(term, i) }, h('span', long(l.name)), l.picks.length > 0 && h('small', l.picks.length)))));
      const issues = issuesOf(mine, lost, { ...rule, over: t.lo > 16 });
      mountIn(sum, !cur.picks.length && h('p.next-empty', 'Add courses from the list, or let the planner build a schedule.'),
        cur.picks.length > 0 && [h('p.next-units', h('strong', range(t), t.hi === 1 ? ' unit' : ' units'), h('span.muted', [plural(t.count, 'course'), `${t.graded} graded`, t.exams > 0 && plural(t.exams, 'exam'), t.papers > 0 && plural(t.papers, 'paper')].filter(Boolean).join(', '))),
          t.lo <= 16 && h('p.next-rule.muted', rule.text)],
        issues.length > 0 && h('ul.next-issues', { 'aria-label': 'Things to check' }, issues));
      mountIn(picked,
        mine.length > 0 && [h('h3', 'Courses'), h('ul.next-mine', mine.map((o) => h('li', h('div.grow', h('button.offer-title', { type: 'button', 'data-f': 'o' + o.crn, onClick: () => openOffering(o, ctx) }, nameOf(o, D)), h('p.muted.small', `${meets(o.m)} · ${units(o)}`), h('p.muted.small', honorsLine(o))), h('button.btn.icon-btn', { type: 'button', 'data-f': 'rm' + o.crn, 'aria-label': 'Remove ' + nameOf(o, D), onClick: () => drop(o.crn, o.title) }, icon('x')))))],
        exams.length + undated.length > 0 && [h('h3', 'Exams in date order'), h('ul.next-exams', [...exams, ...undated].map((o) => h('li', h('span', o.title), h('span.muted', o.ex || o.exu ? exam(o) : 'Date not posted yet'))))]);
      mountIn(acts, x.list.filter((l) => l.picks.length).length > 1 && h('button.btn.link', { type: 'button', 'data-f': 'cmp', onClick: compare }, 'Compare schedules'), h('button.btn.link', { type: 'button', 'data-f': 'ren', onClick: rename }, 'Rename'), cur.picks.length > 0 && [x.list.map((l, i) => i !== x.active && h('button.btn.link', { type: 'button', 'data-f': 'cp' + i, onClick: () => copyTo(i) }, 'Copy to ' + l.name)), h('button.btn.link', { type: 'button', 'data-f': 'clr', onClick: clearSched }, 'Clear')]);
    }, () => title);
    mountIn(barText, h('strong', range(t), t.hi === 1 ? ' unit' : ' units'), h('span', plural(t.count, 'course')), clash.length > 0 && h('span.next-barwarn', icon('warn'), plural(clash.length, 'clash')));
    mineTab.textContent = `My schedule (${cur.picks.length})`;
  }
  const title = h('h2', { tabindex: -1 }, 'My schedule');
  const phase = phaseFor(term), bidding = ['before', 'bidding'].includes(phase.id) ? 'Plan my bids' : 'Bidding and waitlists';
  const build = h('button.btn.primary.next-build', { type: 'button', onClick: () => openScheduleBuilder({ D, store, term }) }, 'Build schedules for me');
  const side = h('section.next-side', { 'aria-label': 'My schedule' }, h('div.next-sidehead', title, shareButton({ D, store, kind: 'schedule', term })), head, build, sum, h('div.next-week', wk.el), picked, acts, h('div.next-cta', h('a.btn', { href: '#/bid' }, bidding)));

  // ---- the strip at the top: what is still needed, and where the term stands
  const strip = h('div.next-strip');
  function paintStrip() {
    const s = store.get(), away = notEnrolled(ctx), key = term + phase.id, season = seasonOf(term);
    if (away) return mountIn(strip, h('div.next-tip.is-away', h('p', away), h('a.btn.link', { href: '#/plan' }, 'Change my terms')));
    if (s.prefs.nextTip === key) return strip.replaceChildren();
    const start = s.profile.start, open = start ? gaps(s, D) : [], year = start && yearsOf(store.termsOf(s), isTransfer(s)).find((y) => y.terms.includes(term))?.label;
    const need = !start ? 'Set the term you started, and this page will list what you still need.' : open.length ? `As a ${year ?? 'student'} this ${season} you still need ${andList(open.length > 3 ? [...open.slice(0, 2).map((g) => midway(g.title)), `${open.length - 2} other things`] : open.map((g) => midway(g.title)))}.` : null;
    keepFocus(strip, () => mountIn(strip, h('div.next-tip',
      h('div.grow', need && h('p', need, open.some((g) => /already took it/.test(g.text)) && [' ', h('a', { href: '#/plan' }, 'Add courses you already took')]), h('p', phaseText(phase), ' ', h('a', { href: '#/bid' }, 'See dates and next steps'))),
      h('div.next-tipacts', !start && h('a.btn', { href: '#/' }, 'Set my start term'),
        open.filter((g) => NEEDS[g.key] && g.key !== 'graded').slice(0, 4).map((g) => h('button.btn', { type: 'button', 'data-f': 'need-' + g.key, 'aria-pressed': String(F.need === g.key), onClick: () => { set({ ...NONE, sort: F.sort, need: F.need === g.key ? '' : g.key }); box.value = ''; show('list'); } }, 'Show ' + SHOW[g.key]))),
      h('button.btn.icon-btn.next-tipx', { type: 'button', 'aria-label': 'Hide these tips', onClick: () => { store.update('filters', (y) => { y.prefs.nextTip = key; }); strip.replaceChildren(); chips.querySelector('button')?.focus({ preventScroll: true }); } }, icon('x')))), () => box);
  }

  // ---- phone tabs and bottom bar
  const ys = { list: 0, mine: 0 };
  const listTab = h('button', { type: 'button', onClick: () => show('list') }, 'Courses'), mineTab = h('button', { type: 'button', onClick: () => show('mine') });
  const barText = h('div.next-bartext'), barBtn = h('button.btn', { type: 'button', onClick: () => show(tab === 'list' ? 'mine' : 'list') });
  function show(t, jump = true) {
    if (jump) ys[tab] = scrollY; const same = t === tab; tab = t; page.dataset.tab = t; listTab.setAttribute('aria-pressed', t === 'list'); mineTab.setAttribute('aria-pressed', t === 'mine'); barBtn.textContent = t === 'list' ? 'See schedule' : 'See courses';
    if (jump && !same) { dispatchEvent(new Event('resize')); scrollTo(0, ys[t]); }
  }
  const banner = h('div.next-banner');
  const page = h('div.page.next', h('div.next-head', h('h1', `Plan ${D.nextTerm.label}`)), strip, banner,
    h('div.seg.next-switch', { role: 'group', 'aria-label': 'Show' }, listTab, mineTab),
    h('div.next-grid', h('section.next-list', { 'aria-label': 'Courses' }, h('h2.next-sr', 'Courses'), bar, panel, countRow, listTop, list.el, none), side),
    h('div.next-bottom.no-print', barText, barBtn));

  // Preview the row under the pointer or keyboard focus in the week grid.
  const preview = (o) => { if (o === ghost) return; ghost = o; wk.set({ offerings: picks(), ghost }); };
  const over = (e) => { const r = e.target.closest?.('.offer'), o = r && D.offering.get(r.dataset.id); preview(o && !store.picksOf(term).includes(o.crn) ? o : null); };
  if (matchMedia('(hover:hover)').matches) { list.el.addEventListener('mouseover', over); list.el.addEventListener('mouseleave', () => preview(null)); }
  list.el.addEventListener('focusin', over); list.el.addEventListener('focusout', (e) => { if (!list.el.contains(e.relatedTarget)) preview(null); });

  const header = document.querySelector('.top');
  el.append(page); show('list', false); paintSched(); paintList(); paintStrip();
  if (store.picksOf(term).some((c) => !D.offering.has(term + '-' + c)) || store.schedOf(term).list.some((l) => l.picks.some((c) => !D.offering.has(term + '-' + c))))
    loadChanges().then((l) => { for (const e of l) if (e.t === term && e.title && !gone.has(String(e.crn))) gone.set(String(e.crn), e.title); if (alive) paintSched(); }).catch(() => {});
  // On a phone the keyboard takes half the screen: bring the search box to the top so that results show under it.
  box.addEventListener('focus', () => { if (matchMedia('(max-width:1000px) and (pointer:coarse)').matches) setTimeout(() => { if (document.activeElement === box) scrollBy(0, bar.getBoundingClientRect().top - Math.max(0, header?.getBoundingClientRect().bottom ?? 0)); }, 60); });
  const size = () => page.style.setProperty('--top', (header?.offsetHeight ?? 56) + 'px');
  size(); addEventListener('resize', size);
  changeBanner({ D, store }).then((n) => { if (alive && n) banner.append(n); }).catch(() => {});
  loadEvals().then((ok) => { if (alive && ok) for (const r of rows.values()) r.refresh(); }).catch(() => {});
  const unsub = store.subscribe((s, what) => {
    if (what === 'filters' || what === 'note') return;
    if (what === 'interest') {
      const nos = (m) => Object.keys(m).filter((k) => m[k] === 'no').sort().join(), moved = nos(s.interest) !== nos(interest0);
      const g = Object.keys(s.interest).find((k) => s.interest[k] === 'no' && interest0[k] !== 'no'), was = interest0[g]; interest0 = { ...s.interest };
      const o = g && !F.no && shown.find((x) => x.g === g), at = shown.indexOf(o); if (o && !store.picksOf(term).includes(o.crn)) toast(`${o.title} is hidden because you marked it “Not for me”`, { label: 'Undo', onClick: () => store.setInterest(g, was ?? null) });
      if (moved || F.interest || F.sort === 'interest') paintList();
      if (at >= 0 && !list.el.contains(document.activeElement) && (document.activeElement === document.body || !document.activeElement)) list.el.children[Math.min(at, shown.length - 1)]?.querySelector('.offer-title')?.focus({ preventScroll: true });
      return;
    }
    interest0 = { ...s.interest }; ghost = null; paintSched(); paintList(); paintStrip();
  });
  return { unmount() { alive = false; unsub(); removeEventListener('resize', size); if (saveT) persist(); } };
}
