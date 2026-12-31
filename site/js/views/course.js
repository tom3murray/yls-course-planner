// One course: should I take it, with whom, and when? What it is about, beside the next chances to take it and who teaches
// it; then every past class side by side.
import { h, icon, mountIn, toast, dialog } from '../lib/dom.js';
import { meets, units, chance, lastName, termLabel, nextTermCode, seasonOf, workWords, ENROLL, catalogURL } from '../lib/format.js';
import { backLink } from '../components/back.js';
import { historyTable, pastTable } from '../components/history.js';
import { planButton, planWords } from '../components/addplan.js';
import { notesOf, limitOf, askUnits } from '../components/offer.js';
import { loadPast, pastLoaded } from '../lib/past.js';
import { loadDesc } from '../lib/data.js';
import { descNode } from '../lib/desc.js';
import { loadEvals } from '../lib/evals.js';
import { loadSizes, lastSize, sizeWords } from '../lib/sizes.js';
import { likelyTeacher, profId } from '../lib/profhist.js';
import { byProfessor, enrollmentRange } from '../lib/usual.js';
import { yearsTable } from '../components/years.js';
import { missingPair } from '../lib/relations.js';
import { setNote, togglePick, picksOf } from '../lib/store.js';

const courseLink = (g) => h('a', { href: '#/course/' + encodeURIComponent(g.id) }, g.title);
const list = (l) => l.map((x, i) => [i ? (i === l.length - 1 ? ' and ' : ', ') : '', x]);

/** "Offered every fall." Facts from the listings only. */
export function patternText(g, D) {
  const codes = D.terms.map((t) => t.code).sort().slice(-8), on = codes.filter((c) => g.off.some((o) => o.t === c)), n = on.length;
  if (!n) return 'Not offered in recent years.';
  if (n === codes.length) return 'Offered every term.';
  if (n === 1 && on[0] === D.next) return `Offered in ${termLabel(on[0])}, for the first time in ${codes.length} terms.`;
  if (n === 1) return `Offered once in the last ${codes.length} terms, in ${termLabel(on[0])}.`;
  for (const s of ['fall', 'spring']) {
    const all = codes.filter((c) => seasonOf(c) === s), mine = on.filter((c) => seasonOf(c) === s);
    if (mine.length === n && n === all.length && n > 2) return `Offered every ${s}.`;
    if (mine.length === n && n > 2) return `Offered in ${n} of the last ${all.length} ${s} terms.`;
  }
  return n === 2 ? `Offered twice in the last ${codes.length} terms, in ${termLabel(on[0])} and ${termLabel(on[1])}.` : `Offered in ${n} of the last ${codes.length} terms.`;
}
/** How many people share the curve: "Usually 34 to 121 enrolled", or per professor when that is what decides it: "116 to 123 enrolled with Carter, 16 to 34 with Kahan". '' without data. */
export function sizeText(g, D) {
  const usual = enrollmentRange(g, D), l = byProfessor(g, D).filter((x) => x.lo), by = [...l].sort((a, b) => a.lo - b.lo), last = g.off.filter((o) => o.t < D.next).at(-1)?.t;
  // Only when one professor's classes are clearly bigger than another's, there are few of them, and none is long gone.
  if (l.length === 2 || l.length === 3) if (by.every((x, i) => !i || x.lo > by[i - 1].hi) && by.at(-1).lo >= by[0].hi * 1.5 && l.every((x) => x.prof.length < 3 && x.terms.some((t) => +t >= +last - 200)))
    return l.map((x, i) => `${x.lo === x.hi ? x.lo : `${x.lo} to ${x.hi}`}${i ? '' : ' enrolled'} with ${x.prof.map(lastName).join(' and ')}`).join(', ') + '.';
  return usual && (/enrolled/.test(usual) ? usual : usual + ' enrolled') + '.';
}
const codesOf = (D) => [...(pastLoaded()?.terms ?? []), ...D.terms.map((t) => t.code)];
const whoTeaches = (table) => table && h('section.course-profs', h('h2', 'Who has taught it'), table);
const soon = (ms) => new Promise((r) => setTimeout(r, ms));

/** A course that only the printed bulletins list. It cannot be planned, so the page says when it was listed, where to read about it, and what its professors teach now. */
function gonePage(el, back, g, D) {
  const terms = [...new Set(g.off.map((o) => o.t))].sort(), last = g.off.filter((o) => o.t === terms.at(-1)), lately = [...new Set([...g.off].reverse().flatMap((o) => o.prof))].slice(0, 4), year = +last[0].t.slice(0, 4) - (last[0].t.endsWith('01') ? 1 : 0);
  const profs = lately.map((n) => D.profs.find((p) => p.name === n)).filter(Boolean).map((p) => [p, [...new Set(p.off.filter((o) => o.t === D.next).map((o) => o.g))].map((id) => D.group.get(id)).filter((x) => x && x.title)]).filter(([, l]) => l.length);
  const once = g.off.length === 1 && last[0], names = once && once.prof.map((n) => { const id = profId(n, D); return D.prof.has(id) ? h('a', { href: '#/prof/' + encodeURIComponent(id) }, n) : n; });
  const facts = once && [['Units', once.u && units(once).replace(/ units?$/, '')], ['Exam or paper', once.ev && workWords(once)], ['Enrollment type', once.en && ENROLL[once.en]]].filter((x) => x[1]);
  el.append(h('div.page.course', back, h('h1', g.title),
    h('div.course-lede', h('p', h('strong', 
terms.length === 1 ? `Listed once, in ${termLabel(terms[0])}` : `Not listed since ${termLabel(terms.at(-1))}.`), terms.length > 1 && ` Listed in ${terms.length} terms, the first in ${termLabel(terms[0])}`, names?.length > 0 && [' with ', list(names)], '.'),
      facts?.length > 0 && h('dl.course-once', facts.map(([k, v]) => h('div', h('dt', k), h('dd', v)))),
      h('p.muted', `The bulletin does not say how many people enrolled. Enrollment is known since ${D.terms[0].label}.`),
      h('p', h('a', { href: last[0].href, target: '_blank', rel: 'noopener' }, `${last[0].t < '201803' ? 'Read its description' : 'See it'} in the ${year}–${year + 1} bulletin (PDF)`)),
      profs.map(([p, l]) => h('p', `In ${termLabel(D.next)}, `, h('a', { href: '#/prof/' + p.id }, p.name), ' teaches ', list(l.slice(0, 3).map(courseLink)), '.'))),
    whoTeaches(yearsTable(byProfessor({ ...g, off: [] }, D, g.off), { D, codes: codesOf(D) })),
    !once && h('section', h('h2', 'Every time it was listed'), pastTable(g.off, { D, title: g.title, open: true }))));
}

export async function mount(el, { D, store, params }) {
  const g = D.group.get(params[0]), old = loadPast(D), back = backLink('#/courses', 'All courses');
  const gone = !g && (await old)?.group.get(params[0]); if (gone) return void gonePage(el, back, gone, D);
  if (!g) { el.append(h('div.page.course', back, h('h1', 'Course not found'), h('p', 'This course is not in the recent catalog. It may have been renamed.'))); return; }
  const next = D.next, nextName = termLabel(next), latest = g.off.at(-1), listed = g.off.filter((o) => o.t === next), ctx = { D, store, term: next };
  // Enrollment, earlier years, and evaluations saved in this browser. A short wait keeps the page from changing under the reader.
  let past; const before = h('div'), since = h('span');
  const sized = loadSizes(), olds = old.then((P) => { const off = past = P?.group.get(g.id)?.off, t = pastTable(off, { D, title: g.title }); if (t) { before.append(t); since.textContent = ` First listed in ${termLabel(off.map((o) => o.t).sort()[0])}.`; } });
  await Promise.race([Promise.all([loadEvals(), sized, olds]), soon(300)]);

  // ---- short facts
  const pre = (g.pre ?? []).map((id) => D.group.get(id)).filter(Boolean), paired = (latest.pair ?? []).map((c) => D.offering.get(latest.t + '-' + c)).filter(Boolean), pairs = [...new Map(paired.map((o) => [o.g, o])).values()];
  const facts = [
    pre.length > 0 && h('p', `Prerequisite${pre.length > 1 ? 's' : ''}: `, pre.map((x, i) => [i ? (g.preAny ? ' or ' : ', ') : '', courseLink(x)])),
    pairs.length > 0 && h('p', 'Taken together with: ', pairs.map((o, i) => [i ? ', ' : '', o.g === g.id ? 'its other section' : courseLink(D.group.get(o.g) ?? { id: o.g, title: o.title })])),
  ];
  const profLink = (n) => { const id = profId(n, D); return D.prof.has(id) ? h('a', { href: '#/prof/' + encodeURIComponent(id) }, n) : n; };
  const about = (o) => [units(o), workWords(o) !== 'None' && workWords(o).toLowerCase(), o.en === 'clinic' ? 'clinic' : ENROLL[o.en] && `${ENROLL[o.en].toLowerCase()} enrollment`].filter(Boolean).join(', ');

  // ---- next semester: each class with its own button
  const picks = () => picksOf(next).map((c) => D.offering.get(`${next}-${c}`)).filter(Boolean);
  function addToSchedule(o) {
    if (picksOf(next).includes(o.crn)) return;
    const undo = togglePick(next, o.crn), pair = missingPair(o, picks(), D);
    if (!pair.length && o.u2) return askUnits(o, ctx);
    if (!pair.length) return toast(`Added to your ${nextName} schedule.`, { label: 'Undo', onClick: undo });
    toast(`Added. It is taken together with ${pair.length === 1 ? pair[0].title : 'one more section'}.`, pair.length === 1 ? { label: 'Add both', onClick: () => addToSchedule(pair[0]) } : { label: 'Choose', onClick: () => dialog('Choose the matching section', (close) => h('ul.course-secs', pair.map((x) => section(x, close)))) });
  }
  function section(o, close) { // where the page has several, one of them on the schedule leaves the others as they are
    const last = lastSize(o, D), box = h('li'), names = o.prof.length > 4 ? [...o.prof.slice(0, 3).map(profLink), `${o.prof.length - 3} others`] : o.prof.map(profLink);
    box.paint = () => {
      const on = picksOf(next).includes(o.crn), had = box.contains(document.activeElement), note = !on && notesOf(o, ctx).find((n) => /overlap/i.test(n.text)), any = listed.some((x) => picksOf(next).includes(x.crn));
      mountIn(box, h('p.course-who', o.prof.length ? list(names) : `Section ${o.sec}, professor not posted`), h('p', o.m.length ? meets(o.m) : 'No set time'), h('p.muted', [about(o), limitOf(o)].filter(Boolean).join('. ')),
        (last || o.cap) && h('p', last ? h('strong', sizeWords(last)) : 'Enrollment not known yet', o.cap && !(last && /seats/.test(sizeWords(last))) && h('span.muted', `, ${o.cap} seats${last ? ' this time' : ''}`)), note && h('p.course-note', note.text),
        on ? h('p.course-in', icon('check'), h('a', { href: '#/' }, 'On your schedule'), h('button.btn.link', { type: 'button', onClick: () => { const undo = togglePick(next, o.crn); toast('Removed from your schedule.', { label: 'Undo', onClick: undo }); } }, 'Remove'))
          : h('button.btn' + (any || close || listed.length > 1 ? '' : '.primary'), { type: 'button', 'aria-label': `Add to schedule${listed.length > 1 || close ? `: section ${o.sec}, ${o.prof.join(', ')}` : ''}`, onClick: () => { close?.(); addToSchedule(o); } }, 'Add to schedule'));
      if (had) box.querySelector('button')?.focus();
    };
    box.paint(); return box;
  }
  const secs = listed.map((o) => section(o));

  // ---- later: our estimate for the two terms after next semester
  const ahead = [nextTermCode(next), nextTermCode(nextTermCode(next))], fc = (t) => g.fc?.[seasonOf(t)] ?? 0;
  const guess = (t) => { const p = fc(t), who = p >= 0.25 && likelyTeacher(g, seasonOf(t), D); return h('li', h('span', termLabel(t)), h('span', h('strong', chance(p)), who && [h('br'), `Probably ${who.name}`])); };
  const planBtn = planButton(g, ctx, listed.length ? '' : '.primary', 'Change my plan'), planSays = h('p.course-planned');
  const paint = () => { for (const s of secs) s.paint(); planBtn.refresh(); if (!listed.length) planBtn.classList.toggle('primary', !planWords(g.id, ctx)); planSays.textContent = planWords(g.id, ctx).replace(/^On your .*? schedule(, )?/, '').replace(/^in/, 'In'); };

  // ---- with whom
  const profs = h('div'), drawProfs = () => { if (!profs.contains(document.activeElement)) mountIn(profs, whoTeaches(yearsTable(byProfessor(g, D, past), { D, codes: codesOf(D) }))); };
  const size = h('p'), drawSize = () => mountIn(size, sizeText(g, D).split(/(\d+(?: to \d+)?)(?= enrolled| with)/).map((x, i) => (i % 2 ? h('strong', x) : x)));
  drawProfs(); drawSize(); sized.then(() => { drawProfs(); drawSize(); paint(); }); olds.then(drawProfs);

  // ---- note
  let timer, typed = false; const note = h('textarea.input', { id: 'course-note', rows: 3, placeholder: 'Only you can see this.', onInput: () => { typed = true; clearTimeout(timer); timer = setTimeout(saveNote, 400); }, onChange: () => saveNote() });
  // Save only what was typed here, so an untouched box never overwrites a note written in another tab.
  function saveNote() { clearTimeout(timer); if (typed) { typed = false; setNote(g.id, note.value); } }
  note.value = store.get().notes[g.id] ?? '';

  // ---- description (newest term that has one). A very long one is folded.
  const desc = h('div.course-desc', h('p.muted', 'Loading the description.'));
  (async () => {
    try {
      for (const o of [...g.off].reverse()) {
        const html = (await loadDesc(o.t))[o.crn]; if (!html) continue;
        const text = descNode(html), more = h('button.btn.link', { type: 'button', onClick: () => { text.classList.remove('is-folded'); more.remove(); text.tabIndex = -1; text.focus({ preventScroll: true }); } }, 'Read all of it');
        mountIn(desc, o.t !== latest.t && h('p.small.muted', `From ${termLabel(o.t)}.`), text); if (text.offsetHeight > 620) { text.classList.add('is-folded'); text.after(more); } return;
      }
      mountIn(desc, h('p.muted', 'The catalog has no description for this course.'));
    } catch { mountIn(desc, h('p.muted', 'The description did not load. Check your connection, then reload.')); }
  })();

  el.append(h('div.page.course',
    back, h('h1', g.title),
    h('div.course-lede', h('p', h('strong', patternText(g, D)), since), size, facts),
    h('div.course-cols',
      h('div.course-side',
        listed.length > 0 && h('section', h('h2', nextName), h('ul.course-secs', secs.slice(0, 3)), secs.length > 3 && h('details.course-more', h('summary', `Show ${secs.length - 3} more`), h('ul.course-secs', secs.slice(3)))),
        h('section', h('h2', listed.length ? `After ${nextName}` : 'When you could take it'), h('ul.course-when', !listed.length && h('li', h('span', nextName), h('span', 'Not offered')), ahead.map(guess)), h('p.small.muted', 'Our estimate from past terms.'), planSays, planBtn)),
      h('section', h('h2', 'Description'), desc, h('p.no-print', h('a', { href: catalogURL(latest), target: '_blank', rel: 'noopener' }, 'Open on YLS:Courses')), profs)),
    h('section', h('h2', 'Every time it was offered'), historyTable(g.id, { D }), before),
    h('section.course-mine', h('h2', h('label', { for: 'course-note' }, 'Your note')), note)));

  paint();
  const off = store.subscribe(() => { paint(); if (!typed) note.value = store.get().notes[g.id] ?? ''; });
  return { unmount() { off(); saveNote(); } };
}
