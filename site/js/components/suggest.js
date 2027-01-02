// The schedule builder's dialog (openScheduleBuilder), and the small week that Compare and a shared schedule use.
import { h, icon, toast, dialog, mountIn, announce } from '../lib/dom.js';
import { inMap, andList, DAYS, DAYS_LONG, lastName, meets, termLabel, time, yaleDay } from '../lib/format.js';
import { markOf, buildSchedules, openWith, isFull, groupsOf, leadOf, meetsLine, needsCrim } from '../lib/suggest.js';
import { makeSearch, DOMAINS } from '../lib/search.js';
import { topicsOf } from '../lib/interests.js';
import { askNow } from '../lib/bids.js';
import { halvesWith } from '../lib/relations.js';
import { lineOf, wholeOf } from '../lib/filters.js';
import { lastSize, loadSizes, sizesLoaded, sizesOld, sizeWords } from '../lib/sizes.js';
import { saveDates } from './dates.js';
import { classChoices } from '../lib/planops.js';
import { yearAsk } from '../lib/dates.js';
import { workCount } from '../lib/exams.js';
import { schedOf, schedLabel, picksOf } from '../lib/store.js';
import { openOffering, examLine } from './offer.js';
import { ticks } from './ticks.js';
import { timesControl } from './times.js';
import { week, tones, shortTitle } from './week.js';
import { assignTones } from '../lib/tones.js';

const low = (t) => (/^[A-Z][a-z]/.test(t) ? t[0].toLowerCase() + t.slice(1) : t), n = (k, one) => `${k} ${one}${k === 1 ? '' : 's'}`;

// A week small enough to compare at a glance. The list beneath it says the same in words.
export function miniWeek(os, { times, free, color = tones(os) } = {}) { // times: say when each class starts. free: say which days have no class
  const m = os.flatMap((o) => (o.m ?? []).filter((x) => x[0] && x[0] < 6).map((x) => [x, o])), lo = Math.min(540, ...m.map(([x]) => x[1])), hi = Math.max(1080, ...m.map(([x]) => x[2])), y = (t) => ((t - lo) / (hi - lo)) * 100 + '%';
  return h('div.sg-week', { 'aria-hidden': 'true' }, [1, 2, 3, 4, 5].map((d) => h('div', h('span', DAYS[d]), h('div.sg-day', free && !m.some(([x]) => x[0] === d) && h('b', 'Free'), m.filter(([x]) => x[0] === d).map(([x, o], i, l) => { const hit = l.filter(([z]) => z[1] < x[2] && x[1] < z[2]), k = hit.findIndex(([z]) => z === x), side = hit.length > 1 ? { left: `${(k / hit.length) * 100}%`, width: `${100 / hit.length}%` } : {}; return h('i.week-block.week-t' + color.get(o.g), { title: o.title, style: { ...side, top: y(x[1]), height: `calc(${((x[2] - x[1]) / (hi - lo)) * 100}% - 1px)` } }, times && hit.length < 2 && x[2] - x[1] > 60 && time(x[1]).slice(0, -3)); })))));
}

/** A few wishes beside one schedule at a time, drawn as the Schedule page draws it. A press leaves out a class, or shows another schedule. Nothing of the student's own changes until they take one. */
export async function openScheduleBuilder({ D, store }) {
  const term = D.next, S = makeSearch(D), of = (crn) => D.offering.get(`${term}-${crn}`), state = () => store.get(), saved = state().prefs.suggest ?? {};
  if (!sizesLoaded()) await Promise.race([loadSizes(), new Promise((r) => setTimeout(r, 1500))]); // how many usually enroll is part of the order, which must not change under a hand
  const now = picksOf(term, undefined, state()).filter((x) => D.offering.has(`${term}-${x}`)), isIn = (x) => markOf(of(x), state()) === 'in', closed = askNow(term);
  // What the student asks for. Settings of earlier versions that have no control any more are not read, because nobody could see or change them.
  const one = (v) => [v].flat().filter((x) => x > 0), own = { dom: (saved.own?.dom ?? []).filter((k) => DOMAINS.some(([x]) => x === k)), off: (saved.own?.off ?? []).filter((d) => d > 0 && d < 6), from: one(saved.own?.from), until: one(saved.own?.until) };
  const wishes = () => ({ off: own.off, from: own.from[0] ?? null, until: own.until[0] ?? null });
  const first = openWith({ D, state: state(), keep: now, own: wishes(), closed }), full = isFull(now.map(of), state());
  let keep = first.keep, extra = {}, close, asked = false; // extra: what a press on "Allow ..." changed that has no control here
  const not = new Map(); // the courses the student does not want here: id -> name
  const half = new Map(); for (const x of now) if (!half.has(x)) for (const o of halvesWith(of(x), now.map(of))) half.set(o.crn, x); // a clinic and its fieldwork are kept or let go together
  const nameOf = (o) => wholeOf(lineOf(o, D), D).title, who = (o) => o.prof.map(lastName).join(', ') || 'Professor not posted';
  const asks = yearAsk(), years = classChoices(asks.fall), noYear = () => !state().profile.start;

  // ---- the schedules: those made so far, and the one on screen
  let made = [], at = 0, out = null, done = false;
  function more() { // up to three that differ from all before
    const gone = groupsOf(now, D).filter((g) => !groupsOf(keep, D).includes(g)), mine = schedOf(term, state()).list.map((l) => l.picks).filter((l) => l.length);
    out = buildSchedules({ D, state: state(), choices: { ...first.choices, ...wishes(), ...extra }, keep, skip: [...gone, ...not.keys()], shown: [...new Set(made.flatMap((r) => r.chosen))], never: [...mine, ...made.map((r) => r.crns)], topics: topicsOf(own.dom, { D, S }), seen: made, fixes: !made.length });
    for (const r of out) r.missed = out.missed; made = [...made, ...out]; done = out.length < 3;
  }
  function again(say = true) { made = []; at = 0; more(); paint(say); }
  const change = (patch) => { Object.assign(own, patch); extra = {}; asked = true; again(); };
  const save = () => { if (asked) store.update('suggest settings', (s) => { s.prefs.suggest = { own: { ...own } }; }); };

  // ---- the wishes
  const dom = ticks({ key: 'sg-dom', legend: 'Domain type', any: 'Any domain', opts: DOMAINS, value: () => own.dom, counts: () => Object.fromEntries(DOMAINS.map(([k]) => [k, topicsOf([k], { D, S })[0].crns.filter((x) => lineOf(of(x), D) === of(x)).length])), onChange: (l) => change({ dom: l }) });
  const hours = timesControl({ id: 'sg', value: () => own, onChange: change });
  const mineBox = h('fieldset.sg-keep', { hidden: !now.length }, h('legend', 'Keep my classes')), notBox = h('div.sg-not', { role: 'group', 'aria-label': 'Left out' }), year = h('div.sg-year');
  function paintWishes() {
    dom.sync(); hours.sync();
    const f = mineBox.contains(document.activeElement) && document.activeElement.value;
    mountIn(mineBox, h('legend', 'Keep my classes'), now.filter((x) => !half.has(x)).map((x) => h('label.ccheck', h('input', { type: 'checkbox', value: x, checked: keep.includes(x), disabled: isIn(x), onChange: (e) => keeps(x, e.target.checked) }), h('span', shortTitle(nameOf(of(x))), isIn(x) && h('span.muted', ', you are in')))));
    if (f) mineBox.querySelector(`[value="${f}"]`)?.focus({ preventScroll: true });
    notBox.hidden = !not.size; mountIn(notBox, h('span', 'Left out'), [...not].map(([g, t]) => h('button.btn.cchip', { type: 'button', 'aria-label': `${shortTitle(t)}, left out. Allow it again`, onClick: () => { not.delete(g); again(); results.focus({ preventScroll: true }); } }, shortTitle(t), icon('x'))));
    year.hidden = !noYear(); mountIn(year, noYear() && [h('span', { id: 'sg-year' }, asks.text), h('div.seg', { role: 'group', 'aria-labelledby': 'sg-year' }, years.map((y) => h('button', { type: 'button', onClick: () => { saveDates({ D, store }, { start: y.start, grad: y.grad }); again(); results.focus({ preventScroll: true }); } }, y.label)))]);
  }
  function keeps(x, on) { const both = now.filter((y) => y === x || half.get(y) === x); keep = on ? now.filter((y) => keep.includes(y) || both.includes(y)) : keep.filter((y) => !both.includes(y)); again(); }

  // ---- the schedule on screen
  const wk = week({ offerings: [], onPick: (o) => openOffering(o, { D, store, look: true }) }), results = h('section.sg-out', { tabindex: '-1', 'aria-label': 'Suggested schedule' });
  const place = (r) => { // the schedule it goes to: the same one where it only adds to it, else one that is empty
    const x = schedOf(term, state()), cur = x.list[x.active].picks, adds = cur.every((c) => r.crns.includes(c)), empty = x.list.findIndex((l) => !l.picks.length); return { x, adds, to: adds ? x.active : empty };
  };
  const label = (i) => schedLabel(term, i, { sched: { [term]: { ...schedOf(term, state()), list: schedOf(term, state()).list.map((l) => ({ ...l, open: true })) } } }); // also names one that is still empty
  function use(r, to, adds) {
    save(); const was = schedOf(term, state()).list[to].picks.length, one = state().sched[term]?.list?.every((l, i) => i === to || !l.picks.length) ?? true; close();
    const undo = store.update('schedule', (s) => { const y = (s.sched[term] ??= schedOf(term, s)), l = y.list[to]; l.picks = [...r.crns]; if (!adds) delete l.out; delete l.backup; delete l.paper; if (r.papers.length) l.paper = [...r.papers]; y.active = to; });
    toast(adds ? (one ? 'Added to your schedule' : `Added to ${label(to)}`) : was ? `${label(to).replace(/^m/, 'M')} replaced` : `Saved as ${label(to)}`, { label: 'Undo', onClick: undo });
  }
  function useRow(r) {
    const { x, adds, to } = place(r), box = h('div.sg-use');
    mountIn(box, h('button.btn.primary', { type: 'button', 'data-f': 'use', onClick: () => {
      const now_ = place(r); if (now_.to !== to || now_.adds !== adds) return paint(true); // another tab changed the schedule
      if (to >= 0) return use(r, to, adds);
      mountIn(box, h('div.sg-which', { role: 'group', 'aria-label': 'Replace which one?' }, h('span', { 'aria-hidden': 'true' }, 'Replace which one?'), x.list.map((l, i) => h('button.btn', { type: 'button', onClick: () => use(r, i, false) }, label(i).replace(/^m/, 'M'))))); box.querySelector('button').focus({ preventScroll: true }); // all three are in use
    } }, adds || to < 0 ? 'Use this schedule' : `Save as ${label(to)}`)); return box;
  }
  const leave = (o) => { const x = half.get(o.crn) ?? o.crn; if (keep.includes(x)) return keeps(x, false); for (const y of [o, ...halvesWith(o, made[at].crns.map(of))]) not.set(y.g, nameOf(o)); for (const g of [...not.keys()].filter((g, i, l) => l.findIndex((k) => not.get(k) === not.get(g)) !== i)) twin.add(g); again(); };
  const twin = new Set(); // the other half of a clinic that is left out: it has no button of its own
  const size = (o) => { const s = lastSize(o, D); return s ? sizeWords({ ...s, was: '', newer: null }) : sizesOld(D) ? '' : 'No past enrollment'; };
  function row(x, r, os, color) {
    const o = os.some((y) => y !== x && lineOf(y, D) === x) ? wholeOf(x, D) : x, mine = now.includes(x.crn), work = r.papers.includes(x.crn) ? 'Paper' : examLine(o) || 'No exam or paper listed';
    return h('li', h('i.classes-dot.week-t' + color.get(x.g), { 'aria-hidden': 'true' }), h('div', h('button.offer-title', { type: 'button', 'data-f': 'o' + x.crn, onClick: () => openOffering(x, { D, store, look: true }) }, o.title), mine && h('span.sg-mine', 'Yours'),
      h('p', `${who(o)}. ${meets(o.m) || 'No set time'}`), h('p', [n(o.u, 'unit').replace(/^(\d+)/, o.u2 ? `$1 to ${o.u2}` : '$1'), work, size(o)].filter(Boolean).join(' · '))),
      !isIn(x.crn) && h('button.btn.icon-btn', { type: 'button', 'aria-label': `Leave out ${o.title} and build again`, title: 'Leave out', onClick: () => { leave(x); results.focus({ preventScroll: true }); } }, icon('x')));
  }
  const fixes = (l) => l.length > 0 && h('div.row', l.map((f) => h('button.btn', { type: 'button', onClick: () => { if (f.drop) keep = keep.filter((x) => !f.drop.includes(x)); if (f.patch) { const { off, from, until, ...rest } = f.patch; if (off) own.off = off; if (from !== undefined) own.from = one(from ?? 0); if (until !== undefined) own.until = one(until ?? 0); extra = { ...extra, ...rest }; asked = true; } again(); results.focus({ preventScroll: true }); } }, f.label)));
  function nothing() {
    if (out.clash) { const { a, b } = out.clash; return [h('h3', `${a.title} and ${b.title} ${a.g === b.g ? 'are the same course' : 'clash'}`), h('p', 'Which one stays?'), h('div.row', [[a, b], [b, a]].map(([o, other]) => h('button.btn', { type: 'button', onClick: () => { keeps(half.get(other.crn) ?? other.crn, false); results.focus({ preventScroll: true }); } }, a.g === b.g ? `The section with ${who(o)}` : shortTitle(o.title))))]; }
    const { lead, then } = leadOf(out, { D, state: state(), c: { ...first.choices, ...wishes(), ...extra }, held: keep.map(of), own: now.map(of), full });
    return [h('h3', not.size ? 'Nothing fits without the classes you left out.' : lead), then.map((t) => h('p', t)), fixes(out.fixes)];
  }
  function paint(say) {
    paintWishes(); const r = made[at], f = results.contains(document.activeElement) && document.activeElement.dataset.f;
    if (!r) { mountIn(results, nothing()); if (say) announce(results.textContent); return; }
    const os = r.crns.map(of), store_ = { c: { ...schedOf(term, state()).c }, g: {}, list: [{ picks: r.crns }] }; for (const o of os) store_.g[o.crn] = o.g; assignTones(store_); const color = tones(os); for (const o of os) color.set(o.g, color.get(o.g) ?? inMap(store_.c, o.g));
    const sum = [n(r.units, 'unit'), ...workCount(os, true, r.papers).map((x) => x.join(' ')), r.free.length && `${andList(r.free.map((d) => DAYS_LONG[d]))} free`].filter(Boolean).join(', '), none = topicsOf(own.dom, { D, S }).filter((t) => !t.crns.some((x) => r.crns.includes(x))).map((t) => t.word);
    wk.set({ offerings: os, fill: innerWidth < 761 ? 300 : Math.max(260, Math.min(400, innerHeight - 440)) });
    const notes = [r.sure < r.units && `Only ${n(r.sure, 'unit')} if you do not get ${r.doubt}.`, needsCrim(r, { D, state: state() }) && 'Goes without Criminal Law, which you still need to graduate.', ...none.map((w) => { const m = r.missed?.find((x) => x.word === w && x.why && x.o); return m ? `No ${w} class fits. The nearest, ${nameOf(m.o)}, ${low(m.why)}.` : `No class here is in ${w}.`; }), ...r.notes.map((x) => x.text)].filter(Boolean);
    mountIn(results, h('header', h('h3', sum), h('div.sg-step', at > 0 && h('button.btn', { type: 'button', 'data-f': 'back', onClick: () => { at--; paint(true); } }, 'Previous'), h('button.btn', { type: 'button', 'data-f': 'next', disabled: done && at === made.length - 1, onClick: () => { if (at === made.length - 1) more(); if (at < made.length - 1) at++; paint(true); } }, done && at === made.length - 1 ? 'No more that differ' : 'Show another'))),
      wk.el, notes.length > 0 && h('ul.sg-notes', notes.map((t) => h('li', icon('warn'), h('span', t)))),
      h('ul.sg-picks', { role: 'list' }, os.filter((o) => lineOf(o, D) === o || !os.includes(lineOf(o, D))).map((o) => row(o, r, os, color))), r.meets.length > 0 && h('p.muted', meetsLine(r.meets)), useRow(r));
    if (f) (results.querySelector(`[data-f="${f}"]:not(:disabled)`) ?? results).focus({ preventScroll: true }); if (say) announce(`${sum}. ${os.map((o) => o.title).join(', ')}.`);
  }
  const intro = h('p.sg-intro', full ? 'Your schedule is already full, so these are other ways to build it. Tick the classes you want in every one.' : now.length ? 'We keep your classes and fill the rest of the term.' : 'Say what matters to you, or just look through the schedules.');
  more(); close = dialog(`Build a schedule for ${termLabel(term)}`, h('div.sg', h('div.sg-ask', intro, mineBox, dom.el, hours.el, year, notBox), results), { wide: true }); paint();
  results.closest('dialog').addEventListener('close', (e) => { if (e.target === e.currentTarget) { dom.close(); save(); } });
}
