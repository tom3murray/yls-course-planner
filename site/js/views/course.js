// One course: when can I take it, and with whom? First its record, one row for each school year, then our estimate for the two terms to come, and beside that what one can do.
// Then every class it had with all its facts, and what it is about.
import { h, icon, mountIn, toast } from '../lib/dom.js';
import { meets, units, chance, termLabel, nextTermCode, seasonOf, workWords, ENROLL, catalogURL } from '../lib/format.js';
import { backLink } from '../components/back.js';
import { historyGrid } from '../components/history.js';
import { historyTable } from '../components/offered.js';
import { usualLine } from '../components/coursepane.js';
import { planButton, planWords } from '../components/addplan.js';
import { notesOf, limitOf, toggle } from '../components/offer.js';
import { loadOld } from '../lib/old.js';
import { loadDesc } from '../lib/data.js';
import { descNode } from '../lib/desc.js';
import { loadEvals } from '../lib/evals.js';
import { loadSizes, sizesLoaded } from '../lib/sizes.js';
import { profId } from '../lib/profhist.js';
import { whoIn } from '../lib/usual.js';
import { someYears } from '../lib/regular.js';
import { setNote, togglePick, picksOf } from '../lib/store.js';

/** The courses that a divided one has become. */
const tracksOf = (g, D) => D.groups.filter((x) => x.was === g.id);
const courseLink = (g) => h('a', { href: '#/course/' + encodeURIComponent(g.id) }, g.title);
const list = (l) => l.map((x, i) => [i ? (i === l.length - 1 ? ' and ' : ', ') : '', x]);

const yearOf = (t) => +t.slice(0, 4) - (seasonOf(t) === 'spring' ? 1 : 0); // a school year, by the fall it starts in
const soon = (ms) => new Promise((r) => setTimeout(r, ms));

export async function mount(el, { D, store, params }) {
  const g = D.group.get(params[0]), back = backLink('#/courses', 'All courses');
  if (!g) {
    await loadOld(D, [params[0]]); const old = D.old?.get(params[0]);
    el.append(h('div.page.course', back, h('h1', old?.title ?? 'Course not found'), old ? h('p', `This site covers ${D.terms[0].label} on, and this course was last listed before that. `, h('a', { href: '#/courses' }, 'See the course list'), '.') : h('p', 'This course is not in the recent catalog. It may have been renamed.'))); return;
  }
  const next = D.next, nextName = termLabel(next), latest = g.off.at(-1), listed = g.off.filter((o) => o.t === next), ctx = { D, store, term: next };
  // Enrollment, the description, and evaluations saved in this browser. A short wait keeps the page from changing under the reader.
  const sized = loadSizes();
  await Promise.race([Promise.all([loadEvals(), sized, loadDesc(latest.t).catch(() => {})]), soon(300)]);

  // ---- short facts
  const pre = (g.pre ?? []).map((id) => D.group.get(id)).filter(Boolean), paired = (latest.pair ?? []).map((c) => D.offering.get(latest.t + '-' + c)).filter(Boolean), pairs = [...new Map(paired.map((o) => [o.g, o])).values()];
  const tracks = tracksOf(g, D), facts = [
    pre.length > 0 && h('p', `Prerequisite${pre.length > 1 ? 's' : ''}: `, pre.map((x, i) => [i ? (g.preAny ? ' or ' : ', ') : '', courseLink(x)])),
    pairs.length > 0 && h('p', 'Taken together with: ', pairs.map((o, i) => [i ? ', ' : '', o.g === g.id ? 'its other section' : courseLink(D.group.get(o.g) ?? { id: o.g, title: o.title })])),
  ];
  const profLink = (n) => { const id = profId(n, D); return D.prof.has(id) ? h('a', { href: '#/prof/' + encodeURIComponent(id) }, n) : n; };
  const about = (o) => [units(o), workWords(o) !== 'None' && workWords(o).toLowerCase(), o.en === 'clinic' ? 'clinic' : ENROLL[o.en] && `${ENROLL[o.en].toLowerCase()} enrollment`].filter(Boolean).join(', ');

  // ---- next semester: each class with its own button
  const picks = () => picksOf(next).map((c) => D.offering.get(`${next}-${c}`)).filter(Boolean);
  const addToSchedule = (o) => { if (!picksOf(next).includes(o.crn)) toggle(o, { ...ctx, said: true }); };
  function section(o) { // where the page has several, one of them on the schedule leaves the others as they are
    const box = h('li'), names = o.prof.length > 4 ? [...o.prof.slice(0, 3).map(profLink), `${o.prof.length - 3} others`] : o.prof.map(profLink);
    box.paint = () => {
      const on = picksOf(next).includes(o.crn), had = box.contains(document.activeElement), note = !on && notesOf(o, ctx).find((n) => /overlap/i.test(n.text)), any = listed.some((x) => picksOf(next).includes(x.crn));
      mountIn(box, h('p.course-who', o.prof.length ? list(names) : `Section ${o.sec}, professor not posted`), h('p', o.m.length ? meets(o.m) : 'No set time'), h('p.muted', [about(o), limitOf(o)].filter(Boolean).join('. ')),
        note && h('p.course-note', note.text),
        on ? h('p.course-in', icon('check'), h('a', { href: '#/' }, 'On your schedule'), h('button.btn', { type: 'button', onClick: () => { const undo = togglePick(next, o.crn); toast('Removed from your schedule.', { label: 'Undo', onClick: undo }); } }, 'Remove'))
          : h('button.btn' + (any || listed.length > 1 ? '' : '.primary'), { type: 'button', 'aria-label': `Add to schedule${listed.length > 1 ? `: section ${o.sec}, ${o.prof.join(', ')}` : ''}`, onClick: () => addToSchedule(o) }, 'Add to schedule'));
      if (had) box.querySelector('button')?.focus();
    };
    box.paint(); return box;
  }
  const secs = listed.map((o) => section(o));

  // ---- later: our estimate for the two terms after next semester
  const ahead = [nextTermCode(next), nextTermCode(nextTermCode(next))], fc = (t) => g.fc?.[seasonOf(t)] ?? 0;
  // Each name with the size of that professor's own classes in that semester (lib/usual.js), because the size follows the professor more than the course.
  const guess = (t) => {
    if (!t) return h('td');
    const p = fc(t), w = p >= 0.25 && whoIn(g, seasonOf(t), D, t), l = w ? w.people : [], big = (n) => [', ', h('b', n || (sizesLoaded() ? 'enrollment not known yet' : ''))];
    const who = p < 0.25 ? '' : w && w.kind === 'many' ? ['Several professors', big(w.size)] : l.length === 1 ? [`${w.word} ${l[0].text}`, big(w.size)] : l.length ? [l.map((x) => x.text).join(' or '), big(w.size)] : 'Professor not clear yet', some = someYears(g, seasonOf(t), D);
    return h('td', h('strong', chance(p)), who && h('span', who), some && [who && h('br'), h('span', some)]);
  };
  // It follows the record as one more school year, so that one reads down a column from what was to what to expect.
  const years = [...new Set(ahead.map(yearOf))], estimate = () => h('tbody.course-when', years.map((y) => h('tr', h('th', { scope: 'row' }, `${y}–${String(y + 1).slice(2)}`, h('small', 'Our estimate')), ['fall', 'spring'].map((s) => guess(ahead.find((t) => yearOf(t) === y && seasonOf(t) === s))))));
  const usual = !listed.length && h('p'), record = h('div'), drawWhen = () => { mountIn(record, historyGrid(g, D)); if (!tracks.length) record.querySelector('table').append(estimate()); if (usual) usual.textContent = usualLine(g, D); };
  const planBtn = planButton(g, ctx, listed.length ? '' : '.primary', 'Change my plan'), planSays = h('p.course-planned');
  const paint = () => { for (const s of secs) s.paint(); planBtn.refresh(); if (!listed.length) planBtn.classList.toggle('primary', !planWords(g.id, ctx)); planSays.textContent = planWords(g.id, ctx).replace(/^On your .*? schedule(, )?/, '').replace(/^in/, 'In'); };

  drawWhen(); sized.then(() => { drawWhen(); paint(); });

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
        mountIn(desc, o.t !== latest.t && h('p.small.muted', `From ${termLabel(o.t)}.`), text); if (text.offsetHeight > 260) { text.classList.add('is-folded'); text.after(more); } return;
      }
      mountIn(desc, h('p.muted', 'The catalog has no description for this course.'));
    } catch { mountIn(desc, h('p.muted', 'The description did not load. Check your connection, then reload.')); }
  })();

  el.append(h('div.page.course',
    back, h('h1', g.title),
    tracks.length > 0 && h('p.course-now', 'Now offered as ', list(tracks.map(courseLink)), '.'),
    h('div.course-cols',
      h('section', record, h('div.course-lede', usual, facts)),
      h('section.panel', h('h2', nextName), listed.length ? h('ul.course-secs', secs.slice(0, 3)) : h('p', 'Not listed'), secs.length > 3 && h('details.course-more', h('summary', `Show ${secs.length - 3} more`), h('ul.course-secs', secs.slice(3))),
        h('div.course-later', h('h2', 'Another semester'), planSays, planBtn))),
    h('section', h('h2', 'Every time it was offered'), historyTable(g.id, { D })),
    h('section.course-about', h('h2', 'Description'), desc, h('p.no-print', h('a', { href: catalogURL(latest), target: '_blank', rel: 'noopener' }, 'Open on YLS:Courses'))),
    h('section.course-mine', h('h2', h('label', { for: 'course-note' }, 'Your note')), note)));

  paint();
  const off = store.subscribe(() => { paint(); if (!typed) note.value = store.get().notes[g.id] ?? ''; });
  return { unmount() { off(); saveNote(); } };
}
