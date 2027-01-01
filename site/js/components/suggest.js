// The schedule builder's dialog (openScheduleBuilder), and the small week it shares with Compare.
import { h, icon, toast, dialog, mountIn, announce } from '../lib/dom.js';
import { DAYS, DAYS_LONG, GRADE, lastName, meets, termLabel, units as unitText } from '../lib/format.js';
import { buildSchedules, openWith, groupsOf, UNITS, LARGE, SMALL } from '../lib/suggest.js';
import { classChoices } from '../lib/planops.js';
import { loadEvals } from '../lib/evals.js';
import { withUnits } from '../lib/schedule.js';
import { schedOf, schedLabel, picksOf } from '../lib/store.js';
import { openOffering, wantSizes, sizeText, workOf, hasExam, examWhen } from './offer.js';
import { tones, shortTitle } from './week.js';

const n = (k, one) => `${k} ${one}${k === 1 ? '' : 's'}`, joined = (a) => (a.length < 3 ? a.join(' and ') : `${a.slice(0, -1).join(', ')}, and ${a.at(-1)}`);
let uid = 0;

// A week small enough to compare at a glance. The list beneath it says the same in words.
export function miniWeek(os) {
  const color = tones(os, false), m = os.flatMap((o) => (o.m ?? []).filter((x) => x[0] < 6).map((x) => [x, o])), lo = Math.min(540, ...m.map(([x]) => x[1])), hi = Math.max(1080, ...m.map(([x]) => x[2])), y = (t) => ((t - lo) / (hi - lo)) * 100 + '%';
  return h('div.sg-week', { 'aria-hidden': 'true' }, [1, 2, 3, 4, 5].map((d) => h('div', h('span', DAYS[d]), h('div.sg-day', m.filter(([x]) => x[0] === d).map(([x, o], i, l) => { const hit = l.filter(([z]) => z[1] < x[2] && x[1] < z[2]), k = hit.findIndex(([z]) => z === x), side = hit.length > 1 ? { left: `${(k / hit.length) * 100}%`, width: `${100 / hit.length}%` } : {}; return h('i.week-block.week-t' + color.get(o.g), { title: o.title, style: { ...side, top: y(x[1]), height: `calc(${((x[2] - x[1]) / (hi - lo)) * 100}% - 1px)` } }); })))));
}

// A few questions with an answer already given, and up to three schedules that follow every change at once.
export function openScheduleBuilder({ D, store }) {
  const term = D.next, saved = store.get().prefs.suggest ?? {}, now = picksOf(term, undefined, store.get()).filter((x) => D.offering.has(`${term}-${x}`)), of = (crn) => D.offering.get(`${term}-${crn}`);
  // Only what the student chose is remembered, so that a good first answer can change with their plan. An older version saved its settings in `c`.
  const own = { ...(saved.own ?? (saved.c?.off?.length ? { off: saved.c.off } : {})) }, asks = !store.get().profile.start, years = classChoices(term); let year = asks ? saved.year ?? null : null;
  const state = () => { const s = store.get(), y = years.find((x) => x.start === year); return y ? { ...s, profile: { ...s.profile, start: y.start, grad: y.grad } } : s; };
  let { keep, choices: c, fresh } = openWith({ D, state: state(), keep: now, own }), shown = [], close, asked = false;
  const save = () => { if (asked) store.update('suggest settings', (s) => { s.prefs.suggest = { ...s.prefs.suggest, own, ...(year && { year }) }; }); };

  // ---- the questions
  const syncs = [], change = (patch) => { c = { ...c, ...patch }; Object.assign(own, patch); asked = true; again(); };
  const ask = (label, opts, isOn, onPick) => { // opts: [value, text, spoken text?]
    const bs = opts.map(([v, text, spoken]) => h('button', { type: 'button', 'aria-label': spoken, onClick: () => onPick(v) }, text)); syncs.push(() => bs.forEach((b, i) => b.setAttribute('aria-pressed', String(isOn(opts[i][0])))));
    return h('div.sg-q', { role: 'group', 'aria-label': label }, h('span', { 'aria-hidden': 'true' }, label), h('div.seg', bs));
  };
  const skipBox = h('input', { type: 'checkbox', onChange: () => change({ noPerm: skipBox.checked }) }); syncs.push(() => { skipBox.checked = c.noPerm; });
  const reopen = () => { ({ choices: c } = openWith({ D, state: state(), keep, own })); };
  const questions = h('div.sg-ask',
    asks && ask('What year of law school are you in now?', years.map((y) => [y.start, y.label]), (v) => v === year, (v) => { year = v; asked = true; reopen(); again(); }),
    now.length > 0 && ask('Keep from my schedule', now.map((x) => { const { title } = of(x), s = shortTitle(title); return [x, s, s === title ? null : `${s}, ${title}`]; }), (v) => keep.includes(v), (v) => { keep = now.filter((x) => (x === v) !== keep.includes(x)); fresh = false; again(); }),
    ask('Units', UNITS.map((u) => [u, u.join() === '12,16' ? 'Any' : `${u[0]} to ${u[1]}`, `${u.join() === '12,16' ? 'Any, ' : ''}${u[0]} to ${u[1]} units`]), (u) => u.join() === c.units.join(), (units) => change({ units })),
    ask('Most exams', [[0, '0'], [1, '1'], [2, '2'], [3, '3'], [null, 'Any']], (v) => v === c.exams, (exams) => change({ exams })),
    ask('Days without class', [1, 2, 3, 4, 5].map((d) => [d, DAYS[d], DAYS_LONG[d]]), (d) => c.off.includes(d), (d) => change({ off: c.off.includes(d) ? c.off.filter((x) => x !== d) : [...c.off, d].sort() })),
    ask('Size of graded classes', [[null, 'Any'], ['large', `${LARGE} or more`], ['small', `${SMALL} or fewer`], ['both', 'One of each']], (v) => v === c.size, (size) => change({ size })),
    h('label.sg-check', skipBox, h('span', 'Skip classes that need permission or an application')));

  // ---- the schedules
  const results = h('div.sg-out'), body = h('div.sg', questions, results);
  function use(r) {
    save(); close(); let at, was;
    const undo = store.update('schedule', (s) => { // an empty schedule is used first, so nothing is lost
      const x = (s.sched[term] ??= schedOf(term, s)), empty = x.list.findIndex((l) => !l.picks.length), i = !x.list[x.active].picks.length ? x.active : empty < 0 ? x.active : empty;
      if (i !== x.active) was = x.active; x.list[i].picks = [...r.crns]; x.active = i; at = i;
    });
    toast(was == null ? 'Schedule saved' : `Saved as ${schedLabel(term, at)}.`, { label: 'Undo', onClick: undo });
  }
  function card(r) {
    const os = r.crns.map(of), hid = 'sg' + ++uid, color = tones(os, false), chosen = store.get().plan[term];
    return h('li', h('article.sg-card', { 'aria-labelledby': hid }, h('h3', { id: hid }, r.label),
      h('p.sg-sum', h('strong', n(r.units, 'unit')), `, ${r.exams ? n(r.exams, 'exam') : 'no exams'}`, h('span.muted', r.free.length ? `No class on ${joined(r.free.map((d) => DAYS_LONG[d]))}` : 'Class every weekday')), miniWeek(os),
      r.degree && h('p.sg-degree', r.degree.split(/(?<=\.) /).map((t) => h('span', t, ' '))), r.why.length > 0 && h('p.small.muted', r.why.join(' ')), r.notes.length > 0 && h('ul.sg-notes.small', r.notes.map((x) => h('li' + (x.exam ? '.is-exam' : ''), icon('warn'), h('span', x.text)))),
      h('ul.sg-picks', os.map((o) => h('li', h('i.classes-dot.week-t' + color.get(o.g)), h('div', h('button.offer-title', { type: 'button', onClick: () => openOffering(o, { D, store }) }, o.title), keep.includes(o.crn) && h('span.small.muted', 'On your schedule'),
        h('span.small.muted', `${o.prof.map(lastName).join(', ') || 'Professor not posted'}. ${unitText(o)}${o.u2 ? `, counted as ${withUnits([o], chosen)[0].u}` : ''}. ${meets(o.m) || 'No set time'}`),
        h('span.small.muted', [`${GRADE[o.gm] ?? 'Grading not stated'}, ${sizeText(o, D) || 'class size not known'}`, hasExam(o) ? `${/paper/i.test(o.ev ?? '') ? workOf(o) : 'Exam'}: ${examWhen(o)}` : workOf(o)].filter(Boolean).join('. ')))))),
      h('button.btn', { type: 'button', 'aria-describedby': hid, onClick: () => use(r) }, 'Use this schedule')));
  }
  const says = () => joined([`${c.units[0]} to ${c.units[1]} units`, c.exams === 0 ? 'no exams' : c.exams != null && `at most ${n(c.exams, 'exam')}`, c.off.length > 0 && `no class on ${joined(c.off.map((d) => DAYS_LONG[d]))}`, c.size && (c.size === 'both' ? 'a large and a small graded class' : `${c.size} graded classes`)].filter(Boolean));
  function fix(f) { if (f.drop) { keep = keep.filter((x) => !f.drop.includes(x)); fresh = false; } shown = []; f.patch ? change(f.patch) : paint(true); results.querySelector('p').focus({ preventScroll: true }); }
  function again() { shown = []; paint(true); }
  function paint(speak) {
    for (const f of syncs) f(); const gone = groupsOf(now, D).filter((g) => !groupsOf(keep, D).includes(g)), out = buildSchedules({ D, state: state(), choices: c, keep, skip: gone, shown }), { who } = out;
    const lead = out.length ? `${out.length === 1 ? 'One schedule' : `${out.length} different schedules`} with ${says()}.` : `Nothing fits ${keep.length ? `around ${keep.length === 1 ? 'the class' : 'the classes'} you keep ` : ''}with ${says()}.${out.fixes.length ? ` ${out.fixes.length > 1 ? 'Any one of these changes is' : 'This change is'} enough:` : ''}`;
    mountIn(results, h('p', { tabindex: '-1' }, h('strong', lead), fresh && ` Little or nothing fits around your current classes, so ${keep.length ? 'we kept only what you need' : 'these are alternatives'}. Press a class above to keep it.`),
      who.unknown && h('p.small.muted', 'My plan has no classes for some of your earlier terms, so we may count something you already did as still needed. ', h('a', { href: '#/plan', onClick: () => close() }, 'Add them in My plan')),
      out.length ? h('ol.sg-list', out.map(card)) : out.fixes.length > 0 && h('div.row', out.fixes.map((f) => h('button.btn', { type: 'button', onClick: () => fix(f) }, f.label))),
      out.length > 0 && out.out.length > 0 && h('p.small.muted', `Not in any of these: ${out.out.slice(0, 5).map((x) => `${x.title} (${x.why})`).join('; ')}.`),
      out.length === 3 && h('div', h('button.btn', { type: 'button', onClick: () => { shown = [...new Set([...shown, ...out.flatMap((r) => r.chosen)])]; paint(true); results.querySelector('p').focus({ preventScroll: true }); results.scrollIntoView({ block: 'start' }); } }, 'Show others')));
    if (speak) announce(lead);
  }
  import('../lib/bids.js').then((m) => body.prepend(h('p.sg-stage', m.stageLine(term)))).catch(() => {});
  paint(); close = dialog(`Build a schedule for ${termLabel(term)}`, body, { wide: true });
  const more = () => body.isConnected && paint(); wantSizes(); addEventListener('sizes-changed', more); loadEvals().then((ok) => ok && more()).catch(() => {});
  body.closest('dialog').addEventListener('close', (e) => { if (e.target !== e.currentTarget) return; removeEventListener('sizes-changed', more); save(); });
}
