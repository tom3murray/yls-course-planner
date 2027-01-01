// The schedule builder's dialog (openScheduleBuilder), and the small week it shares with Compare.
import { h, icon, toast, dialog, mountIn, announce } from '../lib/dom.js';
import { DAYS, DAYS_LONG, GRADE, lastName, meets, termLabel, time, yaleDay, units as unitText } from '../lib/format.js';
import { buildSchedules, openWith, groupsOf, askWords, clock, UNITS, LARGE, SMALL } from '../lib/suggest.js';
import { makeSearch } from '../lib/search.js';
import { phaseFor } from '../lib/bids.js';
import { lastSize, sizeWords } from '../lib/sizes.js';
import { saveDates } from './dates.js';
import { classChoices } from '../lib/planops.js';
import { loadEvals } from '../lib/evals.js';
import { withUnits } from '../lib/schedule.js';
import { schedOf, schedLabel, picksOf } from '../lib/store.js';
import { openOffering, wantSizes, sizeText, examLine } from './offer.js';
import { tones, shortTitle } from './week.js';
import { assignTones } from '../lib/tones.js';

const n = (k, one) => `${k} ${one}${k === 1 ? '' : 's'}`, joined = (a) => (a.length < 3 ? a.join(' and ') : `${a.slice(0, -1).join(', ')}, and ${a.at(-1)}`);
let uid = 0;

// A week small enough to compare at a glance. The list beneath it says the same in words.
export function miniWeek(os, { times, free, color = tones(os) } = {}) { // times: say when each class starts. free: say which days have no class
  const m = os.flatMap((o) => (o.m ?? []).filter((x) => x[0] < 6).map((x) => [x, o])), lo = Math.min(540, ...m.map(([x]) => x[1])), hi = Math.max(1080, ...m.map(([x]) => x[2])), y = (t) => ((t - lo) / (hi - lo)) * 100 + '%';
  return h('div.sg-week', { 'aria-hidden': 'true' }, [1, 2, 3, 4, 5].map((d) => h('div', h('span', DAYS[d]), h('div.sg-day', free && !m.some(([x]) => x[0] === d) && h('b', 'Free'), m.filter(([x]) => x[0] === d).map(([x, o], i, l) => { const hit = l.filter(([z]) => z[1] < x[2] && x[1] < z[2]), k = hit.findIndex(([z]) => z === x), side = hit.length > 1 ? { left: `${(k / hit.length) * 100}%`, width: `${100 / hit.length}%` } : {}; return h('i.week-block.week-t' + color.get(o.g), { title: o.title, style: { ...side, top: y(x[1]), height: `calc(${((x[2] - x[1]) / (hi - lo)) * 100}% - 1px)` } }, times && hit.length < 2 && x[2] - x[1] > 60 && time(x[1]).slice(0, -3)); })))));
}

const ANY = UNITS.at(-1).join(), day = (o) => examLine(o).replace(/, \d+:\d\d [AP]M/, '').replace(/^Exam [A-Z][a-z]{2}, (\w+) /, 'Exam\u00a0$1\u00a0'); // without the weekday and the hour
// A few wishes, none of them needed, and up to three schedules that follow every change at once.
export function openScheduleBuilder({ D, store }) {
  const term = D.next, S = makeSearch(D), saved = store.get().prefs.suggest ?? {}, now = picksOf(term, undefined, store.get()).filter((x) => D.offering.has(`${term}-${x}`)), of = (crn) => D.offering.get(`${term}-${crn}`);
  const closed = ['review', 'results', 'adddrop', 'done'].includes(phaseFor(term, yaleDay()).id), look = { D, store, look: true };
  // The year is kept where My plan keeps it, so nobody is asked twice. An older version kept it here.
  const years = classChoices(term), isYear = (start) => store.get().profile.start === start, setYear = (start) => { const y = years.find((x) => x.start === start); if (y && !isYear(start)) saveDates({ D, store }, { start, grad: y.grad }); };
  if (!store.get().profile.start && saved.year) setYear(saved.year); const asks = !store.get().profile.start;
  // Only what the student chose is remembered, and nothing else is ever changed. An older version saved its settings in `c`.
  const own = { ...(saved.own ?? (saved.c?.off?.length ? { off: saved.c.off } : {})) };
  let { keep, choices: c, fresh } = openWith({ D, state: store.get(), keep: now, own, closed }), seen = [], close, asked = false; const swap = new Map(), real = (x) => swap.get(x) ?? x; // swap: another section the student took instead, so that two classes can stay
  const save = () => { if (asked) store.update('suggest settings', (s) => { const { year, ...rest } = s.prefs.suggest ?? {}; s.prefs.suggest = { ...rest, own }; }); };

  // ---- what the student is interested in: the words of the search on Courses, and the descriptions where titles do not say it
  const texts = new Map();
  function topics() {
    const all = (own.about ?? '').split(/[,;]/).flatMap((w) => { const t = w.trim(); return S.offerings(term, t)?.length || !/ (and|or) /.test(t) ? [t] : t.split(/ (?:and|or) /); }).map((w) => w.trim()).filter((w) => w.length > 1);
    return [...new Set(all)].slice(0, 5).map((word) => {
      const crns = S.offerings(term, word).slice(0, 15).map((o) => o.crn);
      if (S.wantsDesc(word, term) && !texts.has(word)) { texts.set(word, null); S.searchDesc([term], word).then((l) => l.slice(0, 15).map((o) => o.crn), () => []).then((l) => { texts.set(word, l); if (body.isConnected) paint(true); }); }
      return { word, crns: [...new Set([...crns, ...(texts.get(word) ?? [])])], wait: texts.get(word) === null };
    });
  }

  // ---- the wishes
  const syncs = [], change = (patch) => { c = { ...c, ...patch }; Object.assign(own, patch); asked = true; again(); };
  const ask = (label, opts, isOn, onPick) => { // opts: [value, text, spoken text?]
    const bs = opts.map(([v, text, spoken]) => h('button', { type: 'button', 'aria-label': spoken, onClick: () => onPick(v) }, text)); syncs.push(() => bs.forEach((b, i) => b.setAttribute('aria-pressed', String(isOn(opts[i][0])))));
    return h('div.sg-q', { role: 'group', 'aria-label': label }, h('span', { 'aria-hidden': 'true' }, label), h('div.seg' + (/^(Units|Size)/.test(label) ? '.is-four' : ''), bs));
  };
  const skipBox = h('input', { type: 'checkbox', onChange: () => change({ noPerm: skipBox.checked }) }); syncs.push(() => { skipBox.checked = c.noPerm; });
  let typing; const about = h('input.input', { id: 'sg-about', type: 'search', autocomplete: 'off', maxlength: 120, placeholder: 'Tax, climate, a professor', value: own.about ?? '', onInput: () => { clearTimeout(typing); typing = setTimeout(() => { if (about.value.trim() !== (own.about ?? '')) change({ about: about.value.trim() }); }, 350); } });
  const more = h('details.sg-more', { open: [own.units && own.units.join() !== ANY, own.exams != null, own.size, own.noPerm === false].some(Boolean) }, h('summary', 'Units, exams, class size'), h('div',
    ask('Units', UNITS.map((u) => [u, u.join() === ANY ? 'Any' : `${u[0]} to ${u[1]}`, `${u.join() === ANY ? 'Any, ' : ''}${u[0]} to ${u[1]} units`]), (u) => u.join() === c.units.join(), (units) => change({ units })),
    ask('Most exams', [[0, '0'], [1, '1'], [2, '2'], [3, '3'], [null, 'Any']], (v) => v === c.exams, (exams) => change({ exams })),
    ask('Size of graded classes', [[null, 'Any'], ['large', `${LARGE} or more`], ['small', `${SMALL} or fewer`], ['both', 'One of each']], (v) => v === c.size, (size) => change({ size })),
    h('label.sg-check', skipBox, h('span', closed ? 'Only classes open to everyone' : 'Skip classes that need permission or an application'))));
  const questions = h('div.sg-ask',
    asks && ask('What year of law school are you in now?', years.map((y) => [y.start, y.label]), isYear, (v) => { setYear(v); again(); }),
    now.length > 0 && ask('Keep from my schedule', now.map((x) => { const { title } = of(x), s = shortTitle(title); return [x, s, s === title ? null : `${s}, ${title}`]; }), (v) => keep.includes(v), (v) => { keep = now.filter((x) => (x === v) !== keep.includes(x)); swap.clear(); fresh = false; again(); }),
    ask('No class before', [[null, 'Any'], [540, '9 AM'], [600, '10 AM'], [720, 'Noon']], (v) => v === c.from, (from) => change({ from })),
    ask('Days without class', [1, 2, 3, 4, 5].map((d) => [d, DAYS[d], DAYS_LONG[d]]), (d) => c.off.includes(d), (d) => change({ off: c.off.includes(d) ? c.off.filter((x) => x !== d) : [...c.off, d].sort() })),
    h('div.sg-q', h('label', { for: 'sg-about' }, 'Interested in ', h('span.muted', '(optional)')), about), more);

  // ---- the schedules
  const results = h('div.sg-out'), back = h('button.btn.sg-back', { type: 'button', hidden: true, onClick: () => { questions.scrollIntoView({ block: 'start' }); questions.querySelector('button,input').focus({ preventScroll: true }); } }, 'Change wishes'), body = h('div.sg', questions, h('div.sg-right', results, back));
  const place = () => { const x = schedOf(term, store.get()), empty = !x.list[x.active].picks.length ? x.active : x.list.findIndex((l) => !l.picks.length); return { x, at: empty < 0 ? x.active : empty, full: empty < 0 }; }; // an empty schedule is used first, so nothing is lost
  function use(r) {
    save(); close(); const { at, x, full } = place(), was = x.active;
    const undo = store.update('schedule', (s) => { const y = (s.sched[term] ??= schedOf(term, s)); y.list[at].picks = [...r.crns]; y.active = at; });
    toast(full ? `${schedLabel(term, at)} replaced.` : at === was ? 'Schedule saved' : `Saved as ${schedLabel(term, at)}.`, { label: 'Undo', onClick: undo });
  }
  const title = (o) => h('button.offer-title', { type: 'button', 'data-f': 'o' + o.crn, onClick: () => openOffering(o, look) }, o.title), who = (o) => o.prof.map(lastName).join(', ') || 'Professor not posted';
  const hours = (o) => meets(o.m).replace(/ AM(?=–)/g, ''); // 10:10–12:00 PM: short enough for one line, and there is only one way to read it
  const colorsOf = (rs) => { const x = { c: { ...schedOf(term, store.get()).c }, g: {}, list: rs.map((r) => ({ picks: r.crns })) }; for (const r of rs) for (const crn of r.crns) x.g[crn] = of(crn).g; assignTones(x); return x.c; }; // a course has one color in all of them
  const pair = (left, right) => h('div', h('span', left), ' ', right && h('span', right));
  const fact = (n, text) => h('div', h('strong', String(n)), ` ${text}`);
  function card(r, i, rs) {
    const os = r.crns.map(of), hid = 'sg' + ++uid, all = colorsOf(rs), color = new Map(os.map((o) => [o.g, all[o.g]])), chosen = store.get().plan[term], { full, at } = place(), mine = keep.map(real);
    return h('li', h('article.sg-card', { 'aria-labelledby': hid }, h('div', h('h3', { id: hid }, r.label),
      h('div.sg-sum', fact(r.units, r.units === 1 ? 'unit' : 'units'), fact(r.exams || 'No', r.exams === 1 ? 'exam' : 'exams'), r.sizes && fact(r.sizes[0] === r.sizes[1] ? r.sizes[0] : r.sizes.join(' to '), 'students per class')),
      r.line && h('p.sg-line', r.line)), miniWeek(os, { times: true, free: true, color }),
      h('p.sr-only', r.free.length ? `${joined(r.free.map((d) => DAYS_LONG[d]))} free` : 'Class every weekday'),
      // Every class has its facts in the same places: units, exam or paper and grading on the right, the rest on the left.
      h('div.sg-what', h('ul.sg-picks', { role: 'list' }, os.map((o) => { const s = lastSize(o, D), own = mine.includes(o.crn); return h('li', h('i.classes-dot.week-t' + color.get(o.g)), h('div', pair([title(o), ' ', h('span', who(o))], unitText(o).replace('–', ' to ')), pair(o.m.length ? hours(o).split('; ').map((t) => h('span', t)) : 'No set time', day(o)),
        own && now.includes(o.crn) ? pair('On your schedule') : pair(s ? sizeWords({ ...s, was: '', newer: null }) : sizeText(o, D) || 'Class size not known', GRADE[o.gm]?.replace(' only', '') ?? 'Grading not stated'),
        o.u2 && pair(`Counted as ${n(withUnits([o], chosen)[0].u, 'unit')}`), own && !now.includes(o.crn) && pair(`Another section than on your schedule${o.en === 'permission' ? '. Needs permission' : ''}`))); })),
      r.notes.length > 0 && h('ul.sg-notes.small', r.notes.map((x) => h('li' + (x.exam ? '.is-exam' : ''), icon('warn'), h('span', x.text))))),
      h('div.sg-use', h('button.btn', { type: 'button', 'data-f': 'use' + i, 'aria-describedby': hid, onClick: () => use(r) }, full ? `Replace ${schedLabel(term, at)} with this` : 'Use this schedule'))));
  }
  const says = () => joined([c.units.join() !== ANY && `${c.units[0]} to ${c.units[1]} units`, c.exams === 0 ? 'no exams' : c.exams != null && `at most ${n(c.exams, 'exam')}`, c.from && `no class before ${clock(c.from)}`, c.off.length > 0 && `no class on ${joined(c.off.map((d) => DAYS_LONG[d]))}`, c.size && (c.size === 'both' ? 'a large and a small graded class' : `${c.size} graded classes`)].filter(Boolean));
  const toLead = () => results.querySelector('p').focus({ preventScroll: true });
  function fix(f) { if (f.drop) { keep = keep.filter((x) => !f.drop.includes(real(x))); fresh = false; } seen = []; f.patch ? change(f.patch) : paint(true); toLead(); }
  const fixes = (l) => l.length > 0 && h('div.row', l.map((f) => h('button.btn', { type: 'button', onClick: () => fix(f) }, f.label)));
  function again() { seen = []; paint(true); }
  function choose({ a, b, twin, both }) { // two kept classes at the same time: the student decides, we never do
    const key = (o) => now.find((x) => real(x) === o.crn), without = (o) => { keep = keep.filter((x) => x !== key(o)); again(); toLead(); }, nick = (o) => (twin ? `the section with ${who(o)}` : shortTitle(o.title));
    return [h('p', { tabindex: '-1' }, h('strong', twin ? `You keep two sections of ${a.title}. Which one stays?` : `${a.title} and ${b.title} meet at the same time. Which one stays?`)),
      h('div.sg-pick', [[a, b], [b, a]].map(([o, other]) => h('div', h('button.btn', { type: 'button', onClick: () => without(other) }, `Keep ${nick(o)}`), h('p.small.muted', `${who(o)}. ${meets(o.m) || 'No set time'}`))),
        both.map(({ from, to, ask }) => h('div', h('button.btn', { type: 'button', onClick: () => { swap.set(key(from), to.crn); again(); toLead(); } }, `Keep both, with ${shortTitle(to.title)} taught by ${who(to)}`), h('p.small.muted', `${meets(to.m) || 'No set time'}${ask ? `. This section ${askWords(to)}` : ''}`))))];
  }
  function paint(speak) {
    for (const f of syncs) f(); const at = results.contains(document.activeElement) && document.activeElement.dataset.f, list = topics(), lists = schedOf(term, store.get()).list.map((l) => l.picks).filter((l) => l.length);
    const gone = groupsOf(now, D).filter((g) => !groupsOf(keep, D).includes(g)), out = buildSchedules({ D, state: store.get(), choices: c, keep: keep.map(real), skip: gone, shown: [...new Set(seen.flatMap((r) => r.chosen))], never: [...lists, ...seen.map((r) => r.crns)], topics: list, fixes: !seen.length });
    if (out.clash) { mountIn(results, choose(out.clash)); if (speak) announce(results.querySelector('p').textContent); return; }
    const wish = says(), held = keep.map((x) => of(real(x))), load = withUnits(held, store.get().plan[term]).reduce((k, o) => k + o.u, 0), crim = out.who.needs.some((x) => x.key === 'crim') && !out.crim && !held.some((o) => o.req.includes('crim'));
    const lead = out.length ? `${out.length === 1 ? 'One schedule' : `${out.length} different schedules`}${wish && ` with ${wish}`}.` : seen.length ? 'These were all the schedules that differ clearly.' : `Nothing fits ${keep.length ? `around ${keep.length === 1 ? 'the class' : 'the classes'} you keep` : ''}${wish && `${keep.length ? ' ' : ''}with ${wish}`}.`.replace('fits .', 'fits.');
    const then = out.length ? [fresh ? `Your schedule is full, so these are other ways to build it.${now.length ? ' To keep a class, press its name.' : ''}` : load >= 12 && `Your classes already make ${load} units. To build without one, press its name.`, crim && `Each has Criminal Law, which you need to graduate${out.who.second ? ' and most students take in their second term' : ''}.`, asks && !store.get().profile.start && 'Say your year, and they also cover what your degree needs.']
      : [out.kept.map((x) => `${x.title} ${x.why}.`).join(' '), out.fixes.length > 0 && `${out.fixes.length > 1 ? 'Any one of these changes is' : 'This change is'} enough:`];
    const first = seen.length > 0 && h('button.btn', { type: 'button', 'data-f': 'first', onClick: () => { again(); toLead(); } }, 'Back to the first ones');
    mountIn(results, h('p', { tabindex: '-1' }, h('strong', lead), then.filter(Boolean).map((t) => ' ' + t)),
      out.crim && h('div.sg-warn', h('p', icon('warn'), h('span', `${out.length > 1 ? 'None of these has' : 'This one does not have'} Criminal Law, which you need to graduate${out.who.second ? ' and most students take in their second term' : ''}: ${out.crim.why.replace(/^(?!you )/, 'it ')}.${out.asks.filter(({ o }) => o.req.includes('crim')).slice(0, 1).map(({ o, why }) => ` The section with ${who(o)} fits, but ${why}.`).join('')}`)), fixes(out.crim.fixes)),
      out.missed.map((m, i) => (m.o ? h('p', `None has “${m.word}”. `, title(m.o), ` ${m.why}.`) : !list.find((t) => t.word === m.word)?.wait && h('p', `No class in ${termLabel(term)} matches “${m.word}”.`))),
      out.who.unknown && h('p.small.muted', 'My plan has no classes for some of your earlier terms, so we may count something you already did as still needed. ', h('a', { href: '#/plan', onClick: () => close() }, 'Add them in My plan')),
      out.length ? h('ol.sg-list', out.map((r, i) => card(r, i, out))) : fixes(out.fixes),
      out.out.length > 0 && out.length > 0 && h('p.small.muted', `Not in any of these: ${out.out.slice(0, 5).map((x) => `${x.title} (${x.why})`).join('; ')}.`),
      out.asks.length > 0 && h('div.sg-asks', h('p', 'These would fit too, but are not open to everyone:'), h('ul', { role: 'list' }, out.asks.map(({ o, why }) => h('li', title(o), h('span.small.muted', `${who(o)}. ${meets(o.m) || 'No set time'}. ${why[0].toUpperCase() + why.slice(1)}`)))), h('button.btn.link', { type: 'button', onClick: () => { more.open = true; change({ noPerm: false }); toLead(); } }, 'Use them in schedules')),
      (out.length === 3 || first) && h('div.row', out.length === 3 && h('button.btn', { type: 'button', 'data-f': 'others', onClick: () => { seen = [...seen, ...out]; paint(true); toLead(); results.scrollIntoView({ block: 'start' }); } }, 'Show others'), first));
    if (at) results.querySelector(`[data-f="${at}"]`)?.focus({ preventScroll: true }); if (speak) announce(results.querySelector('p').textContent);
  }
  import('../lib/bids.js').then((m) => body.prepend(h('p.sg-stage', m.stageLine(term)))).catch(() => {});
  paint(); close = dialog(`Build a schedule for ${termLabel(term)}`, body, { wide: true });
  const watch = new IntersectionObserver(([e]) => { back.hidden = e.isIntersecting || e.boundingClientRect.top > 0; }); watch.observe(questions); // the way back to the wishes, where they are out of sight
  const sized = () => body.isConnected && paint(); wantSizes(); addEventListener('sizes-changed', sized); loadEvals().then((ok) => ok && sized()).catch(() => {});
  body.closest('dialog').addEventListener('close', (e) => { if (e.target !== e.currentTarget) return; clearTimeout(typing); watch.disconnect(); removeEventListener('sizes-changed', sized); save(); });
}
