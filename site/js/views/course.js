// One course: what is this class really like? Every past offering side by side, then the description and what comes next.
import { h, icon, mountIn, toast, dialog } from '../lib/dom.js';
import { meets, units, chance, termLabel, nextTermCode, seasonOf, catalogURL } from '../lib/format.js';
import { backLink } from '../components/back.js';
import { historyTable } from '../components/history.js';
import { loadDesc } from '../lib/data.js';
import { descNode } from '../lib/desc.js';
import { loadEvals } from '../lib/evals.js';
import { loadSizes, sizeOf } from '../lib/sizes.js';
import { teachers, likelyTeacher } from '../lib/profhist.js';
import { missingPair } from '../lib/relations.js';
import { edit } from '../lib/nextterm.js';
import { setNote, update, termsOf, togglePick, picksOf } from '../lib/store.js';

// "A, B and C." with each comma kept on the line of its name.
const andNodes = (l) => l.map((x, i) => [i ? (i === l.length - 1 ? ' and ' : ' ') : '', h('span.course-name', x, i === l.length - 1 ? '.' : i < l.length - 2 && ',')]);
const courseLink = (g) => h('a', { href: '#/course/' + encodeURIComponent(g.id) }, g.title);

/** "Offered every fall." Facts from the listings only. */
export function patternText(g, D) {
  const codes = D.terms.map((t) => t.code).sort().slice(-8), on = codes.filter((c) => g.off.some((o) => o.t === c)), n = on.length;
  if (!n) return 'Not offered in recent years.';
  if (n === codes.length) return 'Offered every term.';
  if (n === 1) return `Offered once, in ${termLabel(on[0])}.`;
  for (const s of ['fall', 'spring']) {
    const all = codes.filter((c) => seasonOf(c) === s), mine = on.filter((c) => seasonOf(c) === s);
    if (mine.length === n && n === all.length && n > 2) return `Offered every ${s}.`;
    if (mine.length === n && n > 2) return `Offered in ${n} of the last ${all.length} ${s} terms.`;
  }
  return n === 2 ? `Offered twice, in ${termLabel(on[0])} and ${termLabel(on[1])}.` : `Offered in ${n} of the last ${codes.length} terms.`;
}
/** Who usually teaches it: {list, usual}. null when no one stands out. */
export function usualTeachers(g, D) {
  const list = teachers(g, D), terms = new Set(g.off.filter((o) => o.prof.length).map((o) => o.t)).size;
  const top = list.filter((t) => t.times === list[0].times);
  if (!top.length || top.length > 4 || (terms > 1 && top[0].times * 2 < terms) || (terms > 1 && top[0].times === 1)) return null;
  // Several people at the top count only when they teach it as a team, not in sections of their own.
  if (top.length > 1 && !g.off.some((o) => top.every((t) => o.prof.includes(t.name)))) return null;
  return { list: top, usual: list.length > top.length || top[0].times < terms };
}
const lastName = (n) => n.replace(/,?\s+(Jr\.?|Sr\.?|I{2,3}|IV)$/, '').split(' ').at(-1);
/** "Carter 121 to 123 (2 terms), Kahan 21 to 34 (2 terms)": how many people shared the curve with each professor.
 *  Next term's professors come first, then the most recent. Two people who teach together count as one. '' without data. */
export function usualEnrollment(g, D) {
  const last = new Map(); for (const n of new Set(g.off.flatMap((o) => o.prof))) last.set(lastName(n), (last.get(lastName(n)) ?? 0) + 1);
  const short = (n) => (last.get(lastName(n)) > 1 ? n : lastName(n)), by = new Map(), who = (o) => [...o.prof].sort().join('|');
  for (const o of [...g.off].sort((a, b) => b.t.localeCompare(a.t))) {
    const n = sizeOf(o, D)?.n; if (!n || !o.prof.length) continue;
    const x = by.get(who(o)) ?? { prof: o.prof, ns: [], terms: new Set() }; x.ns.push(n); x.terms.add(o.t); by.set(who(o), x);
  }
  const now = new Set(g.off.filter((o) => o.t === D.next).map(who)), all = [...by].sort((a, b) => now.has(b[0]) - now.has(a[0])).map(([, x]) => x);
  const say = (name, xs) => {
    const ns = xs.flatMap((x) => x.ns), lo = Math.min(...ns), hi = Math.max(...ns), k = new Set(xs.flatMap((x) => [...x.terms])).size;
    return `${name} ${lo === hi ? lo : `${lo} to ${hi}`} (${k} ${k === 1 ? 'term' : 'terms'})`;
  };
  // Nobody chooses a class by professor where three or more teach together, as in most clinics.
  if (all.some((x) => x.prof.length > 2)) return say('', all).trim();
  const top = all.length > 5 ? all.slice(0, 4) : all, rest = all.slice(top.length);
  return [...top.map((x) => say(x.prof.map(short).join(' and '), [x])), ...(rest.length ? [say('others', rest)] : [])].join(', ');
}
const soon = (ms) => new Promise((r) => setTimeout(r, ms));

export async function mount(el, { D, store, params }) {
  const g = D.group.get(params[0]);
  const back = backLink('#/', 'Next semester');
  if (!g) { el.append(h('div.page.course', back, h('h1', 'Course not found'), h('p', 'This course is not in the recent catalog. It may have been renamed.'))); return; }
  // Enrollment, and evaluations saved in this browser. A short wait keeps the page from changing under the reader.
  const usual = h('p', { hidden: true }), sized = loadSizes().then(() => { const text = usualEnrollment(g, D); usual.textContent = `Usual enrollment: ${text}`; usual.hidden = !text; });
  await Promise.race([Promise.all([loadEvals(), sized]), soon(300)]);

  const next = D.next, nextName = termLabel(next), latest = g.off.at(-1);
  const newestFirst = [...g.off].reverse(), listed = g.off.filter((o) => o.t === next);
  const profLink = (t) => h('a', { href: '#/prof/' + encodeURIComponent(t.id) }, t.name);
  const who = usualTeachers(g, D);

  // ---- short facts
  const pre = (g.pre ?? []).map((id) => D.group.get(id)).filter(Boolean);
  const paired = (latest.pair ?? []).map((c) => D.offering.get(latest.t + '-' + c)).filter(Boolean);
  const pairs = [...new Map(paired.map((o) => [o.g, o])).values()];
  const facts = [
    pre.length > 0 && h('p', `Prerequisite${pre.length > 1 ? 's' : ''}: `, pre.map((x, i) => [i ? (g.preAny ? ' or ' : ', ') : '', courseLink(x)])),
    pairs.length > 0 && h('p', 'Taken together with: ', pairs.map((o, i) => [i ? ', ' : '', o.g === g.id ? 'its other section' : courseLink(D.group.get(o.g) ?? { id: o.g, title: o.title })])),
  ];

  // ---- next semester
  const picks = () => picksOf(next).map((c) => D.offering.get(`${next}-${c}`)).filter(Boolean);
  function addToSchedule(o) {
    if (picksOf(next).includes(o.crn)) return;
    const undo = togglePick(next, o.crn), pair = missingPair(o, picks(), D);
    if (!pair.length) return toast(`Added to your ${nextName} schedule.`, { label: 'Undo', onClick: undo });
    toast(`Added. It is taken together with ${pair.length === 1 ? pair[0].title : 'one more section'}.`, pair.length === 1 ? { label: 'Add both', onClick: () => addToSchedule(pair[0]) } : { label: 'Choose', onClick: () => choose(pair, 'Choose the matching section') });
  }
  function choose(list, title) {
    dialog(title, (close) => h('ul.course-secs', list.map((o) => h('li',
      h('div', h('strong', o.prof.join(', ') || `Section ${o.sec}`), h('p.small.muted', `${meets(o.m)}, ${units(o)}`)),
      h('button.btn', { type: 'button', 'aria-label': `Add section ${o.sec}, ${o.prof.join(', ')}`, onClick: () => { close(); addToSchedule(o); } }, 'Add')))));
  }
  // ---- long-term plan
  const ahead = [nextTermCode(next), nextTermCode(nextTermCode(next))], fc = (t) => g.fc?.[seasonOf(t)] ?? 0;
  const planTerms = () => {
    const mine = termsOf(store.get()).filter((c) => c > next); if (mine.length) return mine;
    const out = [ahead[0]]; while (out.length < 5) out.push(nextTermCode(out.at(-1))); return out;
  };
  const planned = (s = store.get()) => Object.keys(s.plan).filter((t) => t > next && s.plan[t].some((e) => e.g === g.id)).sort();
  function addToPlan() {
    const terms = planTerms(), t = terms.reduce((a, b) => (fc(b) > fc(a) ? b : a));
    const undo = update('plan', (s) => edit(s, t, D, (l) => { if (!l.some((e) => e.g === g.id)) l.push({ g: g.id }); }));
    toast(`Added to ${termLabel(t)} in your long-term plan.`, { label: 'Undo', onClick: undo });
  }
  const drop = (s, t) => edit(s, t, D, (l) => { l.splice(0, l.length, ...l.filter((e) => e.g !== g.id)); });
  function movePlan(from, to) {
    update('plan', (s) => { const was = s.plan[from].find((e) => e.g === g.id); drop(s, from); edit(s, to, D, (l) => { if (!l.some((e) => e.g === g.id)) l.push({ ...was }); }); });
  }

  const act = h('div.course-act'), plan = h('div.course-plan');
  const planBox = (primary) => {
    const l = planned();
    return l.length ? l.map((t) => h('p.course-in', h('span', 'Planned for'),
      h('select.input', { 'aria-label': 'Planned term', onChange: (e) => movePlan(t, e.target.value) }, [...new Set([t, ...planTerms()])].sort().map((c) => h('option', { value: c, selected: c === t }, termLabel(c)))),
      h('button.btn.link', { type: 'button', onClick: () => { const undo = update('plan', (s) => drop(s, t)); toast('Removed from your long-term plan.', { label: 'Undo', onClick: undo }); } }, 'Remove')))
      : h('button.btn' + (primary ? '.primary' : ''), { type: 'button', onClick: addToPlan }, 'Add to long-term plan');
  };
  function paint() {
    for (const box of [act, plan]) {
      const had = box.contains(document.activeElement);
      if (box === plan) { if (listed.length) mountIn(plan, planBox(false)); }
      else if (!listed.length) mountIn(act, planBox(true));
      else {
        const mine = listed.filter((o) => picksOf(next).includes(o.crn));
        mountIn(act, mine.length ? mine.map((o) => h('p.course-in', icon('check'), h('span', h('a', { href: '#/' }, `In your ${nextName} schedule`), listed.length > 1 && `, ${o.prof.join(', ') || 'section ' + o.sec}`),
          h('button.btn.link', { type: 'button', onClick: () => { const undo = togglePick(next, o.crn); toast('Removed from your schedule.', { label: 'Undo', onClick: undo }); } }, 'Remove')))
          : h('button.btn.primary', { type: 'button', onClick: () => (listed.length > 1 ? choose(listed, 'Choose a section') : addToSchedule(listed[0])) }, `Add to ${nextName} schedule`));
      }
      if (had && !box.contains(document.activeElement)) box.querySelector('button,select')?.focus();
    }
  }

  // ---- estimate
  const best = fc(ahead[1]) > fc(ahead[0]) ? ahead[1] : ahead[0], other = ahead.find((t) => t !== best), guess = likelyTeacher(g, seasonOf(best), D);
  const estimate = [h('p', h('strong', `${termLabel(best)}: ${chance(fc(best)).toLowerCase()}.`), ` ${termLabel(other)}: ${chance(fc(other)).toLowerCase()}.`, guess && fc(best) >= 0.25 ? ` Likely professor: ${guess.name}.` : ''),
    h('p.small.muted', 'Our estimate from past terms, not a listing.')];

  // ---- note
  let timer, typed = false; const note = h('textarea.input', { id: 'course-note', rows: 3, placeholder: 'Only you can see this.', onInput: () => { typed = true; clearTimeout(timer); timer = setTimeout(saveNote, 400); }, onChange: () => saveNote() });
  // Save only what was typed here, so an untouched box never overwrites a note written in another tab.
  function saveNote() { clearTimeout(timer); if (typed) { typed = false; setNote(g.id, note.value); } }
  note.value = store.get().notes[g.id] ?? '';

  // ---- description (newest term that has one)
  const desc = h('div.course-desc', h('p.muted', 'Loading the description.'));
  (async () => {
    try {
      for (const o of newestFirst) {
        const html = (await loadDesc(o.t))[o.crn];
        if (html) return mountIn(desc, o.t !== latest.t && h('p.small.muted', `From ${termLabel(o.t)}.`), descNode(html));
      }
      mountIn(desc, h('p.muted', 'The catalog has no description for this course.'));
    } catch { mountIn(desc, h('p.muted', 'The description did not load. Check your connection, then reload.')); }
  })();

  el.append(h('div.page.course',
    back,
    h('h1', g.title),
    h('div.course-lede', h('p', patternText(g, D), who && [who.usual ? ' Usually taught by ' : ' Taught by ', andNodes(who.list.map(profLink))]), facts, usual),
    act,
    h('section', h('h2', 'Every time it was offered'), historyTable(g.id, { D })),
    h('div.course-cols',
      h('section', h('h2', 'Description'), desc, h('p', h('a', { href: catalogURL(latest), target: '_blank', rel: 'noopener' }, 'Open on YLS:Courses'))),
      h('div',
        h('section', h('h2', listed.length ? 'After ' + nextName : 'Next chance to take it'), estimate, plan),
        h('section', h('h2', h('label', { for: 'course-note' }, 'Your note')), note)))));

  paint();
  const off = store.subscribe(() => { paint(); if (!typed) note.value = store.get().notes[g.id] ?? ''; });
  return { unmount() { off(); saveNote(); } };
}
