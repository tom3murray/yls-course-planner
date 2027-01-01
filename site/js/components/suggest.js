// The schedule builder's dialog (openScheduleBuilder), and the small week it shares with Compare.
import { explain } from './term.js';
import { h, icon, toast, dialog, mountIn, announce } from '../lib/dom.js';
import { DAYS, DAYS_LONG, lastName, meets, termLabel, time, yaleDay, units as unitText } from '../lib/format.js';
import { markOf, buildSchedules, openWith, isFull, groupsOf, askWords, clock, leadOf, UNITS, LARGE, SMALL } from '../lib/suggest.js';
import { makeSearch } from '../lib/search.js';
import { wayOf } from '../lib/catches.js';
import { interests } from '../lib/interests.js';
import { phaseFor } from '../lib/bids.js';
import { loadDesc } from '../lib/data.js';
import { halvesWith } from '../lib/relations.js';
import { lineOf, wholeOf, LATEST } from '../lib/filters.js';
import { regularWords } from '../lib/regular.js';
import { lastSize, sizesLoaded, sizeWords } from '../lib/sizes.js';
import { saveDates } from './dates.js';
import { classChoices } from '../lib/planops.js';
import { loadEvals } from '../lib/evals.js';
import { withUnits } from '../lib/schedule.js';
import { workCount } from '../lib/exams.js';
import { schedOf, schedLabel, picksOf, freeName } from '../lib/store.js';
import { openOffering, nameOf, wantSizes, examLine } from './offer.js';
import { tones, shortTitle } from './week.js';
import { assignTones } from '../lib/tones.js';

const n = (k, one) => `${k} ${one}${k === 1 ? '' : 's'}`, joined = (a) => (a.length < 3 ? a.join(' and ') : `${a.slice(0, -1).join(', ')}, and ${a.at(-1)}`);
let uid = 0;

// A week small enough to compare at a glance. The list beneath it says the same in words.
export function miniWeek(os, { times, free, color = tones(os) } = {}) { // times: say when each class starts. free: say which days have no class
  const m = os.flatMap((o) => (o.m ?? []).filter((x) => x[0] < 6).map((x) => [x, o])), lo = Math.min(540, ...m.map(([x]) => x[1])), hi = Math.max(1080, ...m.map(([x]) => x[2])), y = (t) => ((t - lo) / (hi - lo)) * 100 + '%';
  return h('div.sg-week', { 'aria-hidden': 'true' }, [1, 2, 3, 4, 5].map((d) => h('div', h('span', DAYS[d]), h('div.sg-day', free && !m.some(([x]) => x[0] === d) && h('b', 'Free'), m.filter(([x]) => x[0] === d).map(([x, o], i, l) => { const hit = l.filter(([z]) => z[1] < x[2] && x[1] < z[2]), k = hit.findIndex(([z]) => z === x), side = hit.length > 1 ? { left: `${(k / hit.length) * 100}%`, width: `${100 / hit.length}%` } : {}; return h('i.week-block.week-t' + color.get(o.g), { title: o.title, style: { ...side, top: y(x[1]), height: `calc(${((x[2] - x[1]) / (hi - lo)) * 100}% - 1px)` } }, times && hit.length < 2 && x[2] - x[1] > 60 && time(x[1]).slice(0, -3)); })))));
}

const ANY = UNITS.at(-1).join(), day = (o) => examLine(o).replace(/ \w+ \d+ to \w+ \d+(, you choose the day)(, or a paper)?/, (_, x, either) => (either ? ' or paper' : x)).replace(/, \d+:\d\d [AP]M/, '').replace(/^Exam [A-Z][a-z]{2}, (\w+) /, 'Exam\u00a0$1\u00a0'); // without the weekday and the hour
// A few wishes, none of them needed, and up to three schedules that follow every change at once.
export function openScheduleBuilder({ D, store }) {
  const term = D.next, S = makeSearch(D), saved = store.get().prefs.suggest ?? {}, now = picksOf(term, undefined, store.get()).filter((x) => D.offering.has(`${term}-${x}`)), of = (crn) => D.offering.get(`${term}-${crn}`);
  const closed = ['review', 'results', 'adddrop', 'done'].includes(phaseFor(term, yaleDay()).id), look = { D, store, look: true };
  // The year is kept where My plan keeps it, so nobody is asked twice. An older version kept it here.
  const years = classChoices(term), isYear = (start) => store.get().profile.start === start, setYear = (start) => { const y = years.find((x) => x.start === start); if (y && !isYear(start)) saveDates({ D, store }, { start, grad: y.grad }); };
  if (!store.get().profile.start && saved.year) setYear(saved.year); const asks = !store.get().profile.start;
  // Only what the student chose is remembered, and nothing else is ever changed. An older version saved its settings in `c`.
  const own = { ...(saved.own ?? (saved.c?.off?.length ? { off: saved.c.off } : {})) };
  const chose = { ...saved.kept }, isIn = (x) => markOf(of(x), store.get()) === 'in'; // chose: crn -> whether the student wants it in every backup. One they are in always stays
  let { keep, choices: c, fresh, beyond } = openWith({ D, state: store.get(), keep: now, own, kept: chose, closed }), seen = [], use = [], out = [], desc = null, close, asked = false, shown = 0; const swap = new Map(), real = (x) => swap.get(x) ?? x; // swap: another section the student took instead, so that two classes can stay
  const save = () => { if (asked) store.update('suggest settings', (s) => { const { year, ...rest } = s.prefs.suggest ?? {}; s.prefs.suggest = { ...rest, own, ...(Object.keys(chose).length && { kept: chose }) }; }); };

  const nicks = new Map(); for (const o of D.byTerm.get(term)) { const k = shortTitle(o.title); nicks.set(k, (nicks.get(k) ?? new Set()).add(lineOf(o, D).g)); }
  const nickOf = (o) => { const w = wholeOf(lineOf(o, D), D), k = shortTitle(w.title), rest = w.title.split(': ').slice(1).join(': '); return nicks.get(k)?.size > 1 && rest ? `${k}: ${rest}` : k; }; // two courses are never one name
  const half = new Map(); for (const x of now) if (!half.has(x)) for (const o of halvesWith(of(x), now.map(of))) half.set(o.crn, x); // a clinic and its fieldwork are kept or let go together
  // ---- what the student is interested in: the words of the search on Courses, and the descriptions where titles do not say it
  const read = interests({ D, S, onRead: () => { if (body.isConnected) paint(true); } });

  const later = (word) => { const g = S.groups(word)?.slice(0, 6).find((g) => !g.off.some((o) => o.t === term || o.en === 'clinic') && /^Offered every/.test(regularWords(g, D))); return g ? `${g.title} was offered ${regularWords(g, D).slice(8)}.` : ''; }; // the class to wait for

  // ---- the wishes
  const alone = () => isFull(now.map(of), store.get()) && now.filter((x) => !half.has(x) && !isIn(x)).length < 2; // one class in doubt: there is nothing to choose
  const syncs = [], change = (patch) => { c = { ...c, ...patch }; Object.assign(own, patch); asked = true; beyond = false; if ('about' in patch) use = []; again(); };
  const ask = (label, opts, isOn, onPick) => { // opts: [value, text, spoken text?]
    const bs = opts.map(([v, text, spoken]) => h('button', { type: 'button', 'aria-label': spoken, onClick: () => onPick(v) }, text)); syncs.push(() => bs.forEach((b, i) => b.setAttribute('aria-pressed', String(isOn(opts[i][0])))));
    return h('div.sg-q', { role: 'group', 'aria-label': label }, h('span', { 'aria-hidden': 'true' }, label), h('div.seg' + (/^(Units|Size)/.test(label) ? '.is-four' : ''), bs));
  };
  const hour = (label, key, l) => { const sel = h('select.input', { id: 'sg-' + key, onChange: () => change({ [key]: +sel.value || null }) }, h('option', { value: '' }, 'Any'), [...new Set([...l, c[key] ?? l[0]])].sort((a, b) => a - b).map((m) => h('option', { value: m }, m === 720 ? 'Noon' : clock(m)))); syncs.push(() => { sel.value = c[key] ?? ''; }); return h('div.sg-q', h('label', { for: 'sg-' + key }, label), sel); };
  const tick = (key, text) => { const box = h('input', { type: 'checkbox', onChange: () => change({ [key]: box.checked }) }); syncs.push(() => { box.checked = c[key]; }); return h('label.sg-check', box, h('span', text)); };
  let typing; const about = h('input.input', { id: 'sg-about', type: 'search', autocomplete: 'off', maxlength: 120, placeholder: 'Tax, climate, a professor', value: own.about ?? '', onInput: () => { clearTimeout(typing); typing = setTimeout(() => { if (about.value.trim() !== (own.about ?? '')) change({ about: about.value.trim() }); }, 350); } });
  const more = h('details.sg-more', { open: [own.units && own.units.join() !== ANY, own.exams != null, own.papers, own.size, own.noPerm === false].some(Boolean) }, h('summary', 'Papers, exams, units, class size'), h('div', tick('papers', 'More papers than exams'),
    ask('Units', UNITS.map((u) => [u, u.join() === ANY ? 'Any' : `${u[0]} to ${u[1]}`, `${u.join() === ANY ? 'Any, ' : ''}${u[0]} to ${u[1]} units`]), (u) => u.join() === c.units.join(), (units) => change({ units })),
    ask('Most exams', [[0, '0'], [1, '1'], [2, '2'], [3, '3'], [null, 'Any']], (v) => v === c.exams, (exams) => change({ exams })),
    ask('Size of graded classes', [[null, 'Any'], ['large', `${LARGE} or more`], ['small', `${SMALL} or fewer`], ['both', 'One of each']], (v) => v === c.size, (size) => change({ size })),
    tick('noPerm', closed ? 'Only classes open to everyone' : 'Skip classes that need the professor’s permission or an application')));
  const questions = h('div.sg-ask',
    asks && ask('What year of law school are you in now?', years.map((y) => [y.start, y.label]), isYear, (v) => { setYear(v); again(); }),
    !alone() && now.some((x) => !isIn(x)) && ask('Keep in every schedule', now.filter((x) => !half.has(x) && !isIn(x)).map((x) => { const { title } = of(x), s = nickOf(of(x)); return [x, s, s === title ? null : `${s}, ${title}`]; }), (v) => keep.includes(v), (v) => { keep = now.filter((x) => (x === v || half.get(x) === v) !== keep.includes(x)); if (isFull(now.map(of), store.get())) { for (const x of now) if (x === v || half.get(x) === v) chose[x] = keep.includes(x); asked = true; } swap.clear(); fresh = false; again(); }),
    h('div.sg-q', h('label', { for: 'sg-about' }, 'Interested in ', h('span.muted', '(optional)')), about),
    h('div.sg-hours', hour('No class before', 'from', [540, 600, 720]), hour('No class after', 'until', LATEST)),
    ask('Days without class', [1, 2, 3, 4, 5].map((d) => [d, DAYS[d], DAYS_LONG[d]]), (d) => c.off.includes(d), (d) => change({ off: c.off.includes(d) ? c.off.filter((x) => x !== d) : [...c.off, d].sort() })), more);

  // ---- the schedules
  const results = h('div.sg-out'), back = h('button.btn.sg-back', { type: 'button', hidden: true, onClick: () => { questions.scrollIntoView({ block: 'start' }); questions.querySelector('button,input').focus({ preventScroll: true }); } }, 'Change my answers'), body = h('div.sg', questions, h('div.sg-right', results, back));
  const backup = () => (isFull(now.map(of), store.get()) ? now.filter((x) => !keep.includes(x)) : []), made = new Map(); // made: backups saved in this visit
  const label = (i) => schedLabel(term, i, { sched: { [term]: { ...schedOf(term, store.get()), list: schedOf(term, store.get()).list.map((l) => ({ ...l, open: true })) } } }); // also names one that is still empty
  const called = (r) => { const list = schedOf(term, store.get()).list, { at } = place(), name = r.name && r.name.length <= 32 ? r.name : 'ABC'[at]; return backup().length ? freeName(name, list.filter((_, i) => i !== at)) : list[at].name; }, said = (name) => (name.length === 1 ? `Schedule ${name}` : `“${name}”`);
  // A class is asked for by name: it goes beside all the classes the student has, whenever that fits.
  const withThese = (l) => { use = l; if (keep.length < now.length && !swap.size && buildSchedules({ D, state: store.get(), choices: c, keep: now, use, fixes: false }).length) { keep = [...now]; fresh = false; } };
  const place = () => { // an empty schedule is used first, so nothing is lost. A backup never takes the place of the schedule in use
    const x = schedOf(term, store.get()), empty = !x.list[x.active].picks.length ? x.active : x.list.findIndex((l) => !l.picks.length); return { x, at: empty >= 0 ? empty : !backup().length ? x.active : x.active === 2 ? 1 : 2, full: empty < 0 };
  };
  function use_(r) {
    save(); const { at, x, full } = place(), was = x.active, plan = backup().length > 0, name = called(r); if (!plan) close();
    const undo = store.update('schedule', (s) => { const y = (s.sched[term] ??= schedOf(term, s)); y.list[at].picks = [...r.crns]; delete y.list[at].out; delete y.list[at].paper; if (r.papers.length) y.list[at].paper = [...r.papers]; if (plan) y.list[at].name = name; else y.active = at; });
    if (plan) { for (const [k, i] of made) if (i === at) made.delete(k); made.set(r.crns.join(), at); paint(); if (full) toast(`${said(x.list[at].name)} replaced.`, { label: 'Undo', onClick: () => { undo(); made.delete(r.crns.join()); paint(); } }); return; } // the schedule in use stays, and more than one backup can be saved
    toast(full ? `${schedLabel(term, at)} replaced.` : at === was ? 'Schedule saved' : `Saved as ${schedLabel(term, at)}.`, { label: 'Undo', onClick: undo });
  }
  const title = (o) => h('button.offer-title', { type: 'button', 'data-f': 'o' + o.crn, onClick: () => openOffering(of(o.crn), look) }, (lineOf(o, D) === o ? wholeOf(o, D) : o).title), who = (o) => o.prof.map(lastName).join(', ') || 'Professor not posted';
  const hours = (o) => meets(o.m).replace(/ AM(?=–)/g, ''); // 10:10–12:00 PM: short enough for one line, and there is only one way to read it
  // How many took it last time. The seats of this term only where they can keep someone out: 150 stands beside most open classes, which never had so many.
  const sizeLines = (o) => { const s = lastSize(o, D), few = o.cap && o.cap <= (s?.n ?? SMALL * 4); return [s ? sizeWords({ ...s, was: '', newer: null }) : sizesLoaded() && 'No past enrollment', few && `${n(o.cap, 'seat')} in ${termLabel(term)}`].filter(Boolean); };
  const colorsOf = (rs) => { const x = { c: { ...schedOf(term, store.get()).c }, g: {}, list: rs.map((r) => ({ picks: r.crns })) }; for (const r of rs) for (const crn of r.crns) x.g[crn] = of(crn).g; assignTones(x); return x.c; }; // a course has one color in all of them
  const pair = (left, right) => h('div', h('span', left), ' ', right && h('span', right));
  const fact = (n, text) => h('div', h('strong', String(n)), ` ${text}`);
  function card(r, i, rs) {
    const os = r.crns.map(of), hid = 'sg' + ++uid, all = colorsOf(rs), color = new Map(os.map((o) => [o.g, all[o.g]])), chosen = store.get().plan[term], { full, at, x } = place(), mine = [...now, ...keep.map(real)], saved = made.get(r.crns.join()), plan = backup().length > 0;
    return h('li' + (i === shown ? '.is-on' : ''), h('article.sg-card', { 'aria-labelledby': hid }, h('div', h('h3', { id: hid }, explain(r.label)),
      h('div.sg-sum', fact(r.units, (r.units === 1 ? 'unit' : 'units') + (r.waiting ? `, ${r.waiting === r.units ? 'all' : r.waiting} waitlisted` : '')), workCount(os, c.papers).map((x) => fact(...x))),
      (r.pick || r.line) && h('p.sg-line', r.pick && h('strong', r.pick), ' ', explain(r.line))), miniWeek(os, { times: true, free: true, color }),
      h('p.sr-only', r.free.length ? `${joined(r.free.map((d) => DAYS_LONG[d]))} free` : 'Class every weekday'),
      // A class says who, when, exam or paper, and how many took it. Its name opens the rest. A clinic is one class.
      h('div.sg-what', h('ul.sg-picks', { role: 'list' }, os.filter((o) => lineOf(o, D) === o || !os.includes(lineOf(o, D))).map((x) => { const o = os.some((y) => y !== x && lineOf(y, D) === x) ? wholeOf(x, D) : x, own = mine.includes(o.crn), mark = now.includes(o.crn) && markOf(o, store.get()), lost = D.byTerm.get(term).some((x) => x.g === o.g && markOf(x, store.get()) === 'out'), twin = !now.includes(o.crn) && (own || lost || now.some((x) => of(x).g === o.g)); return h('li', h('i.classes-dot.week-t' + color.get(o.g)), h('div', h('div', h('span', title(o), ' ', h('span', who(o)))),
        pair(o.m.length ? hours(o).split('; ').map((t) => h('span', t)) : 'No set time', r.papers.includes(o.crn) ? 'Paper' : day(o)), pair(sizeLines(o).map((t) => h('span', t)), now.includes(o.crn) ? (mark === 'in' ? 'You are in' : mark === 'wait' ? 'Waitlisted' : 'Your class') : o.gm === 3 && 'Credit/fail'),
        o.u2 && pair(`Counted as ${n(withUnits(o.half ? [x, o.half] : [x], chosen).reduce((k, y) => k + y.u, 0), 'unit')}`), twin && pair(`Another section than ${lost ? 'the one you did not get' : 'on your schedule'}${((w) => (w ? `. ${w.text}` : ''))(wayOf(o, { D }))}`))); })),
      r.notes.length > 0 && h('ul.sg-notes.small', r.notes.map((x) => h('li' + (x.exam ? '.is-exam' : ''), icon('warn'), h('span', x.text))))),
      h('div.sg-use', saved != null ? h('p.sg-saved', { tabindex: '-1', 'data-f': 'use' + i }, icon('check'), `Saved as ${said(x.list[saved].name)}`) : h('button.btn', { type: 'button', 'data-f': 'use' + i, 'aria-describedby': hid, onClick: () => use_(r) }, full ? `Replace ${plan ? said(x.list[at].name) : label(at)} with this` : at === x.active ? 'Use this schedule' : plan ? `Save as ${said(called(r))}` : `Use as ${label(at)}`))));
  }
  // On a phone the schedules stand side by side as small weeks, and the one that is pressed stands under them.
  const tabs = (rs) => rs.length > 1 && h('div.sg-tabs', { role: 'group', 'aria-label': 'Schedule to show' }, rs.map((r, i) => { const os = r.crns.map(of), all = colorsOf(rs);
    return h('button', { type: 'button', 'data-f': 't' + i, 'aria-pressed': String(i === shown), onClick: (e) => { shown = i; [...e.currentTarget.parentNode.children].forEach((b, k) => b.setAttribute('aria-pressed', String(k === i))); [...results.querySelector('.sg-list').children].forEach((l, k) => l.classList.toggle('is-on', k === i)); } },
      h('strong', r.label), miniWeek(os, { color: new Map(os.map((o) => [o.g, all[o.g]])) }), h('span', [n(r.units, 'unit') + (r.waiting ? `, ${r.waiting === r.units ? 'all' : r.waiting} waitlisted` : ''), ...workCount(os, c.papers).map((x) => x.join(' '))].map((t) => h('span', t)))); }));
  const toLead = () => results.querySelector('p').focus({ preventScroll: true });
  function fix(f) { if (f.drop) { keep = keep.filter((x) => !f.drop.includes(real(x))); fresh = false; } seen = []; made.clear(); f.patch ? change(f.patch) : paint(true); toLead(); }
  const fixes = (l, more) => (l.length > 0 || more) && h('div.row', l.map((f) => h('button.btn', { type: 'button', onClick: () => fix(f) }, f.label)), more);
  function again() { seen = []; made.clear(); paint(true); }
  function choose({ a, b, twin, both }) { // two kept classes at the same time: the student decides, we never do
    const key = (o) => now.find((x) => real(x) === o.crn), without = (o) => { keep = keep.filter((x) => x !== key(o)); again(); toLead(); }, nick = (o) => (twin ? `the section with ${who(o)}` : nickOf(o));
    return [h('p', { tabindex: '-1' }, h('strong', twin ? `You keep two sections of ${a.title}. Which one stays?` : `${a.title} and ${b.title} meet at the same time. Which one stays?`)),
      h('div.sg-pick', [[a, b], [b, a]].map(([o, other]) => h('div', h('button.btn', { type: 'button', onClick: () => without(other) }, `Keep ${nick(o)}`), h('p.small.muted', `${who(o)}. ${meets(o.m) || 'No set time'}`))),
        both.map(({ from, to, ask }) => h('div', h('button.btn', { type: 'button', onClick: () => { swap.set(key(from), to.crn); again(); toLead(); } }, `Keep both, with ${nickOf(to)} taught by ${who(to)}`), h('p.small.muted', `${meets(to.m) || 'No set time'}${ask ? `. ${wayOf(to, { D })?.text ?? 'Limited seats'}` : ''}`))))];
  }
  const quoted = (l) => l.map((m) => `“${m.word}”`), cap = (t) => t[0].toUpperCase() + t.slice(1), low = (t) => t[0].toLowerCase() + t.slice(1), inline = (o, text) => h('button.offer-title', { type: 'button', 'data-f': 'o' + o.crn, onClick: () => openOffering(o, look) }, text);
  const builder = (l) => h('button.btn.link', { type: 'button', 'data-f': 'ask', onClick: () => { withThese(l.map((o) => o.crn)); again(); toLead(); results.scrollIntoView({ block: 'start' }); } }, l.length > 1 ? 'Build schedules with these' : 'Build schedules with it');
  function whys(topics) { // what keeps each class out: one line for a reason, with every class it is true of
    const by = new Map(), all = new Map(topics.flatMap((t) => t.left).map((y) => [y.o, y])); for (const { o, why } of all.values()) { const l = by.get(why) ?? by.set(why, []).get(why); l.push(o); }
    const name = (o) => { const t = nameOf(wholeOf(o, D), D); return [...all.keys()].some((x) => x !== o && nameOf(wholeOf(x, D), D) === t && all.get(x).why !== all.get(o).why) ? `${t} (${who(o)})` : t; };
    return all.size > 0 && h('ul.sg-whys', { role: 'list' }, [...by].map(([why, l]) => h('li', h('span.muted', `${cap(why.replace(/^is /, ''))}: `), [...new Map(l.map((o) => [name(o), o]))].map(([t, o], i) => [i > 0 && '; ', inline(o, t)]), why === 'would fit too' && [' ', builder(l.slice(0, 3))])));
  }
  /** The first class an interest stands for, when it runs this term and My plan has it later. We never move it by ourselves, and say so. */
  const waits = (list) => list.flatMap((t) => { const first = t.crns[0], y = [...out.missed, ...(out.more ?? [])].find((x) => x.word === t.word)?.left?.find((x) => x.o.crn === first && /^is in your plan/.test(x.why)); return y ? [y] : []; });
  function missedBox(list) { // the interests no schedule has: what is possible, and why the rest is not
    const l = out.missed.filter((m) => m.o), asked = l.some((m) => m.asked), left = whys(l); if (!l.length || use.length) return null;
    const only = l.every((m) => [m.o, ...m.left.map((y) => y.o)].every((o) => list.find((t) => t.word === m.word)?.told.includes(o.crn))), word = quoted(l).join(' or '), kin = l[0].akin; // only: no title is about it. kin: how many have a class that Courses lists as related
    const top = `${only ? `No class title matches ${word}, so these schedules go without it.` : `None has ${word}${kin && l.every((m) => m.akin === kin) ? `, but ${kin === out.length ? (kin > 1 ? 'each has' : 'it has') : kin > 1 ? `${kin} have` : 'one has'} a related class` : ''}.`}${l.map((m) => later(m.word)).filter(Boolean).map((t) => ` ${t}`).join('')}`;
    return h('div.sg-missed', asked ? asksBox(top, list, only) : h('p', top), left && (asked ? h('details.sg-more', { open: matchMedia('(min-width:761px)').matches }, h('summary', 'Why not the others'), left) : left));
  }
  function asksBox(top, list = read(own.about), only) { // classes that are not open to everyone, where each would fit, and schedules with them at a press
    if (!out.asks.length || use.length) return null; const open = out.asks.some(({ o }) => o.en === 'open'), many = out.asks.length > 1;
    const how = (o, why, where) => [cap(wayOf(o, { D })?.text ?? why), where].filter(Boolean).join('. '); // the words every page uses
    const mention = (o) => { const t = list.filter((x) => x.told.includes(o.crn)); return !only && t.length && !list.some((x) => x.crns.includes(o.crn) && !t.includes(x)) ? ` Its description mentions ${joined(quoted(t))}.` : ''; }; // why it stands here, when its title does not say
    const catches = open ? (many ? 'each with a catch' : 'with a catch') : 'but not open to everyone';
    return h('div.sg-asks', h('p', top ? `${top} ${only ? `${many ? 'These mention' : 'This mentions'} it in the description, ${catches}:` : `${many ? 'These are' : 'This is'} possible, ${catches}:`}` : 'Not in these, because not open to everyone:'), h('ul', { role: 'list' }, out.asks.map(({ o, why, where }) => h('li', title(o), h('span.small.muted', `${who(o)}. ${meets(o.m) || 'No set time'}. ${how(o, why, where)}.${mention(o)}`)))),
      builder(out.asks.map((y) => y.o)));
  }
  function rest(list) { // what else there is, in one place: classes one has to ask for, then the others on the interest. Open only when a class of the student's own list is among them
    const asks = !out.missed.some((m) => m.asked) && asksBox(), others = out.more?.length > 0 && whys(out.more); if (!asks && !others) return null;
    const met = list.filter((t) => !t.work && !out.missed.some((m) => m.word === t.word)), mine = out.asks.some(({ o }) => !list.some((t) => t.crns.includes(o.crn)));
    return mine && asks ? [asks, others && h('details.sg-more', h('summary', `Other classes on ${joined(quoted(out.more))}`), others)] : h('details.sg-more', h('summary', met.length ? `Other classes on ${joined(quoted(met))}` : 'Other classes'), asks, others);
  }
  function paint(speak) { // after a save nothing is built anew: the cards stay where they are
    const kept = !speak && made.size > 0 && out.length > 0;
    for (const f of syncs) f(); const at = results.contains(document.activeElement) && document.activeElement.dataset.f, list = read(own.about), lists = schedOf(term, store.get()).list.map((l) => l.picks).filter((l) => l.length);
    const gone = groupsOf(now, D).filter((g) => !groupsOf(keep, D).includes(g)), plan = backup();
    if (!kept) { if (speak) shown = 0; out = buildSchedules({ D, state: store.get(), choices: c, keep: keep.map(real), skip: plan.length ? [] : gone, shown: [...new Set(seen.flatMap((r) => r.chosen))], never: [...lists, ...seen.map((r) => r.crns)], topics: list, fixes: !seen.length && !use.length, seen, backup: use.length ? [] : plan, use, nick: nickOf }); shown = Math.min(shown, Math.max(0, out.length - 1)); }
    if (!desc && (out.asks.length || out.some((r) => r.crns.some((x) => of(x).en !== 'open')))) loadDesc(term).then((d) => { desc = d; if (body.isConnected) paint(); }).catch(() => {}); // the way into a clinic stands in its description
    if (out.clash) { mountIn(results, choose(out.clash)); if (speak) announce(results.querySelector('p').textContent); return; }
    const held = keep.map((x) => of(real(x))), { lead, then } = leadOf(out, { D, state: store.get(), c, held, use: use.length > 0, fresh, full: isFull(now.map(of), store.get()), own: now.map(of), others: seen.length > 0, beyond, alone: alone(), nick: plan.length ? nickOf : undefined });
    if (out.length && !plan.length && asks && !store.get().profile.start) then.push('Say your year, and they also cover what your degree needs.');
    const box = body.closest('dialog'); if (box) { box.querySelector('h2').textContent = titleFor(plan.length); box.setAttribute('aria-label', titleFor(plan.length)); }
    const first = (seen.length > 0 || use.length > 0) && h('button.btn', { type: 'button', 'data-f': 'first', onClick: () => { use = []; again(); toLead(); } }, 'Back to the first ones');
    mountIn(results, h('p', { tabindex: '-1' }, h('strong', lead), then.map((t) => ' ' + t)),
      out.crim && h('div.sg-warn', h('p', icon('warn'), h('span', `${out.length > 1 ? 'None of these has' : 'This one does not have'} Criminal Law, which you need to graduate: ${out.crim.why.replace(/^(?!you )/, 'it ')}.${out.other ? ` The section with ${who(out.other.o)} fits: ${low(wayOf(out.other.o, { D })?.text ?? out.other.why)}.` : ''}`)), fixes(out.crim.fixes, !use.length && out.other && h('button.btn', { type: 'button', onClick: () => { withThese([out.other.o.crn]); again(); toLead(); } }, `Build with ${who(out.other.o)}’s section`))),
      (out.unused ?? []).map(({ o, why }) => h('p', title(o), ` is not in any: it ${why}.`)),
      !use.length && out.length > 0 && [...new Map(waits(list).map((y) => [y.o, y])).values()].map(({ o, why }) => h('p', title(o), ` also runs in ${termLabel(term)}, but ${why}. `, h('button.btn.link', { type: 'button', 'data-f': 'w' + o.crn, onClick: () => { withThese([o.crn]); again(); toLead(); } }, 'Build schedules with it'))),
      out.missed.map((m) => !m.o && !list.find((t) => t.word === m.word)?.wait && h('p', /\b(\w+days?|mornings?|afternoons?|evenings?|early|late|small|large|big|units?|credits?)\b/i.test(m.word) ? `“${m.word}” is not read here. Choose it with the other answers.` : `No class in ${termLabel(term)} matches “${m.word}”, so these schedules go without it. ${later(m.word)}`)), missedBox(list),
      out.who.unknown && h('p.small.muted', 'My plan has no classes for some of your earlier terms, so we may count something you already did as still needed. ', h('a', { href: '#/plan', onClick: () => close() }, 'Add them in My plan')),
      out.length ? [tabs(out), h('ol.sg-list', out.map((r, i) => card(r, i, out)))] : fixes(out.fixes),
      out.out.length > 0 && out.length > 0 && h('p.small.muted', `Not in any of these: ${out.out.slice(0, 5).map((x) => `${x.title} (${x.why})`).join('; ')}.`),
      !use.length && rest(list),
      (out.length === 3 || first) && h('div.row', out.length === 3 && h('button.btn', { type: 'button', 'data-f': 'others', onClick: () => { seen = [...seen, ...out]; made.clear(); paint(true); toLead(); results.scrollIntoView({ block: 'start' }); } }, 'Show others'), first));
    if (at) results.querySelector(`[data-f="${at}"]`)?.focus({ preventScroll: true }); if (speak) announce(results.querySelector('p').textContent);
  }
  import('../lib/bids.js').then((m) => { body.prepend(h('p.sg-stage', m.stageLine(term))); if (backup().length && matchMedia('(max-width:760px)').matches) results.scrollIntoView({ block: 'start' }); }).catch(() => {}); // who asks for backups on a phone sees them first
  const titleFor = (plans) => `${plans ? 'Backups' : 'Build a schedule'} for ${termLabel(term)}`;
  paint(); close = dialog(titleFor(backup().length), body, { wide: true });
  const watch = new IntersectionObserver(([e]) => { back.hidden = e.isIntersecting || e.boundingClientRect.top > 0; }, { rootMargin: '-100px 0px 0px' }); watch.observe(questions); // the way back to the wishes, where they are out of sight
  const sized = () => body.isConnected && paint(); wantSizes(); addEventListener('sizes-changed', sized); loadEvals().then((ok) => ok && sized()).catch(() => {});
  body.closest('dialog').addEventListener('close', (e) => { if (e.target !== e.currentTarget) return; clearTimeout(typing); watch.disconnect(); removeEventListener('sizes-changed', sized); save(); });
}
