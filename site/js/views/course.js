// One course: when can I take it, and with whom? Its one record has a row for each school year, every class in it with all its facts, then our estimate for the two terms to come.
// Beside it is what one can do, under it what the course is about.
import { h, icon, mountIn, toast } from '../lib/dom.js';
import { andList, meets, units, chance, termLabel, nextTermCode, seasonOf, workWords, ENROLL, catalogURL } from '../lib/format.js';
import { backLink, printedBy } from '../components/back.js';
import { courseEvals } from '../components/evals.js';
import { historyGrid } from '../components/history.js';
import { rulesLine, usualLine } from '../components/coursepane.js';
import { planButton, planWords, sayEnrolled } from '../components/addplan.js';
import { bidsOf, wayShort } from '../lib/bids.js';
import { otherHalf, wholeOf } from '../lib/filters.js';
import { fullName, halfOf, yearUnits } from '../lib/planops.js';
import { notesOf, limitOf, toggle, wholeToggle, howIn } from '../components/offer.js';
import { loadOld } from '../lib/old.js';
import { loadDesc } from '../lib/data.js';
import { descNode, descText } from '../lib/desc.js';
import { loadEvals, evalsLoaded, evalFor } from '../lib/evals.js';
import { honorsWords } from '../lib/honors.js';
import { loadSizes, sizesLoaded, sizeOf, smallGroup } from '../lib/sizes.js';
import { profId } from '../lib/profhist.js';
import { OTHERS, sizeRange, whoIn } from '../lib/usual.js';
import { someYears, yearWords } from '../lib/regular.js';
import { setNote, togglePick, picksOf } from '../lib/store.js';

/** The courses that a divided one has become. */
const tracksOf = (g, D) => D.groups.filter((x) => x.was === g.id);
const courseLink = (g) => h('a', { href: '#/course/' + encodeURIComponent(g.id) }, g.title);
const list = (l) => l.map((x, i) => [i ? (i === l.length - 1 ? ' and ' : ', ') : '', x]);

const yearOf = (t) => +t.slice(0, 4) - (seasonOf(t) === 'spring' ? 1 : 0); // a school year, by the fall it starts in
/** What a past class was, in two short lines: when it met and for how many units, then exam or paper, how one enrolled, the cap on Honors and the seats. */
function classFacts(o, D) {
  const all = wholeOf(o, D), s = sizeOf(o), cap = s?.cap || o.cap, w = honorsWords(o, s), work = workWords(o), rating = evalsLoaded() && evalFor(o)?.rating, low = (x) => x[0].toLowerCase() + x.slice(1);
  const honors = { 'Credit/fail': 'credit/fail', 'None then': 'no limit on Honors then', None: 'no limit on Honors', 'Usually none': 'usually no limit on Honors', 'Not stated': 'limit on Honors not stated' }[w] ?? w.replace('40%', 'at most 40% get Honors');
  const second = [work === 'None' ? 'No exam or paper' : work, o.en === 'clinic' ? 'clinic' : ENROLL[o.en] && `${low(ENROLL[o.en])} enrollment`, honors, cap && `${cap} ${cap === 1 ? 'seat' : 'seats'}`, rating && `rated ${rating.toFixed(1)} of 5`].filter(Boolean);
  return h('div.course-facts', h('p', `${all.m.length ? meets(all.m) : 'No set time'}, ${units(all).replace('–', ' to ')}`), h('p', second.join(', ')));
}
/** What to expect of a course in a term after the catalog's last: {chance, who: 'Probably Dan Kahan', size: '16 to 34 enrolled', each, small: '15 to 18', some: 'Offered 3 of the last 4 springs'}. Each name has the size of that professor's own
 *  classes in that semester (lib/usual.js), because the size follows the professor more than the course. each: [{text, size}], where two are likely. small: the first-year small groups, which the size leaves out. */
export function laterWords(g, t, D) {
  const p = g.fc?.[seasonOf(t)] ?? 0, some = someYears(g, seasonOf(t), D); if (p < 0.25) return { chance: chance(p), who: '', size: '', some };
  const w = whoIn(g, seasonOf(t), D, t), l = w ? w.people : [], small = w?.kind === 'many' ? sizeRange(g.off.filter((o) => seasonOf(o.t) === seasonOf(t) && smallGroup(o, D)), D).replace(/ enrolled.*/, '') : '';
  return { chance: chance(p), some, small, each: l.length > 1 && l.every((x) => x.size) ? l.map(({ text, size }) => ({ text, size })) : null, size: l.length || w?.kind === 'many' ? w.size : '', who: w?.kind === 'many' ? 'Several professors' : l.length === 1 ? `${w.word} ${l[0].text}` : l.length ? l.map((x) => x.text).join(' or ') : 'Professor not clear yet' };
}
const soon = (ms) => new Promise((r) => setTimeout(r, ms));

export async function mount(el, { D, store, params }) {
  let g = D.group.get(params[0]); const back = backLink('#/courses', 'All courses');
  if (!g) {
    await loadOld(D, [params[0]]); const old = D.old?.get(params[0]);
    el.append(h('div.page.course', back, h('h1', old?.title ?? 'Course not found'), old ? h('p', `This site covers ${D.terms[0].label} on, and this course was last listed before that. `, h('a', { href: '#/courses' }, 'See the course list'), '.') : h('p', 'This course is not in the recent catalog. It may have been renamed.'))); return;
  }
  if (/fieldwork/i.test(g.title)) g = halfOf(g.id, D) ?? g; // a clinic has one page, its seminar with the fieldwork
  const next = D.next, nextName = termLabel(next), latest = g.off.at(-1), listed = g.off.filter((o) => o.t === next), ctx = { D, store, term: next };
  // Enrollment, the description, and evaluations saved in this browser. A short wait keeps the page from changing under the reader.
  const sized = loadSizes();
  await Promise.race([Promise.all([loadEvals(), sized, loadDesc(latest.t).catch(() => {})]), soon(300)]);

  // ---- short facts
  const pre = (g.pre ?? []).map((id) => D.group.get(id)).filter(Boolean), paired = (latest.pair ?? []).map((c) => D.offering.get(latest.t + '-' + c)).filter(Boolean), pairs = [...new Map(paired.map((o) => [o.g, o])).values()];
  const tracks = tracksOf(g, D), facts = [
    pre.length > 0 && h('p', `Prerequisite${pre.length > 1 ? 's' : ''}: `, pre.map((x, i) => [i ? (g.preAny ? ' or ' : ', ') : '', courseLink(x)])),
    !halfOf(g.id, D) && pairs.length > 0 && h('p', 'Taken together with: ', pairs.map((o, i) => [i ? ', ' : '', o.g === g.id ? 'its other section' : courseLink(D.group.get(o.g) ?? { id: o.g, title: o.title })])),
  ];
  const profLink = (n) => { const id = profId(n, D); return D.prof.has(id) ? h('a', { href: '#/prof/' + encodeURIComponent(id) }, n) : n; };
  const about = (o) => [units(wholeOf(o, D)).replace('–', ' to '), otherHalf(o, D) && 'seminar and fieldwork', workWords(o) !== 'None' && workWords(o).toLowerCase(), o.en === 'clinic' ? !otherHalf(o, D) && 'clinic' : ['open', 'limited'].includes(o.en) && `${ENROLL[o.en].toLowerCase()} enrollment`].filter(Boolean).join(', ');
  // What a class asks of a student beyond its own hours: a second term, or staying in it.
  const fixed = (o) => [g.yl && `${yearWords(g)}. ${yearUnits(g, D)}.`, rulesLine({ ...o, en: '' }, g, D)].filter(Boolean);
  let texts = null;

  // ---- next semester: each class with its own button
  const picks = () => picksOf(next).map((c) => D.offering.get(`${next}-${c}`)).filter(Boolean);
  const addToSchedule = (o) => { if (!picksOf(next).includes(o.crn)) toggle(o, { ...ctx, said: true }); };
  const isOn = (o) => picksOf(next).includes(o.crn) || (!!otherHalf(o, D) && picksOf(next).includes(otherHalf(o, D).crn));
  // How one gets in now (lib/bids.js): above each button, or once above them all where it is the same. A class that one must ask for waits for its description.
  const way = (o) => (bidsOf(store.get(), next).status[o.crn] === 'in' || (!texts && !['open', 'limited'].includes(o.en)) ? '' : wayShort(o, { D, html: texts?.[o.crn] }, 3)), ways = h('p.course-way');
  const sameWay = () => listed.length > 1 && new Set(listed.map(way)).size === 1;
  function section(o) { // where the page has several, one of them on the schedule leaves the others as they are
    const box = h('li'), names = o.prof.length > 4 ? [...o.prof.slice(0, 3).map(profLink), `${o.prof.length - 3} others`] : o.prof.map(profLink);
    box.paint = () => {
      const on = isOn(o), f = otherHalf(o, D), had = box.contains(document.activeElement), note = !on && notesOf(o, ctx).find((n) => n.k === 'clash'), any = listed.some(isOn);
      mountIn(box, h('p.course-who', o.prof.length ? list(names) : `Section ${o.sec}, professor not posted`), f ? [['Seminar', o], ['Fieldwork', f]].map(([k, x]) => h('p', `${k}: ${x.m.length ? meets(x.m) : 'no set time'}`)) : h('p', o.m.length ? meets(o.m) : 'No set time'), h('p.muted', [about(o), limitOf(o)].filter(Boolean).join('. ')), fixed(o).map((x) => h('p', x)), !sameWay() && way(o) && h('p', way(o)),
        note && h('p.course-note', note.text),
        on ? h('p.course-in', icon('check'), h('a', { href: '#/' }, 'On your schedule'), h('button.btn', { type: 'button', onClick: () => { if (f) return wholeToggle(o, ctx, false); const undo = togglePick(next, o.crn); toast('Removed from your schedule.', { label: 'Undo', onClick: undo }); } }, 'Remove'))
          : h('button.btn' + (any || listed.length > 1 || (g.yl?.from && g.yl.from !== seasonOf(next)) ? '' : '.primary'), { type: 'button', 'aria-label': `Add to schedule${listed.length > 1 ? `: section ${o.sec}, ${o.prof.join(', ')}` : ''}`, onClick: () => addToSchedule(o) }, 'Add to schedule'));
      if (had) box.querySelector('button')?.focus();
    };
    box.paint(); return box;
  }
  const secs = listed.map((o) => section(o));

  // ---- later: our estimate for the two terms after next semester
  const ahead = [nextTermCode(next), nextTermCode(nextTermCode(next))];
  const guess = (t) => {
    if (!t) return h('td'); const { chance, who, size, each, small, some } = laterWords(g, t, D), half = who && g.yl?.from && g.yl.from !== seasonOf(t), says = (name, n) => [name, ', ', h('b', sayEnrolled(n.replace(OTHERS, '')))]; // the classes of the others stand right below
    return h('td', h('strong', chance), each ? each.map((x, i) => [i > 0 && h('br'), h('span', i > 0 && 'or ', says(x.text, x.size))]) : who && h('span', size ? [says(who, size), small && `, or ${small} in a small group`] : [who, sizesLoaded() && !/^Professor/.test(who) && ', enrollment not known yet']), (half || some) && [who && h('br'), h('span', half ? `For students who start in ${g.yl.from}` : some)]);
  };
  // It stands on top of the record as one more school year, so that one reads down a column from what to expect to what was.
  const years = [...new Set(ahead.map(yearOf))], estimate = () => h('tbody.course-when', years.map((y) => h('tr', h('th', { scope: 'row' }, `${y}–${String(y + 1).slice(2)}`, h('small', 'Our estimate')), ['fall', 'spring'].map((s) => guess(ahead.find((t) => yearOf(t) === y && seasonOf(t) === s))))));
  const usual = !listed.length && h('p'), record = h('div.course-record'), drawWhen = () => {
    const key = record.contains(document.activeElement) && document.activeElement.getAttribute('href'), grid = historyGrid(g, D);
    for (const box of grid.querySelectorAll('.hg-class')) {
      const o = D.offering.get(box.dataset.id); if (o.t !== next) box.append(classFacts(o, D)); // next semester's stand beside the record, with the button
      o.prof.forEach((n, i) => { const x = box.querySelectorAll('.hg-who>*')[i], id = profId(n, D); if (x && D.prof.has(id)) x.replaceWith(h('a' + (o.prof.length > 2 ? '.is-team' : ''), { href: '#/prof/' + encodeURIComponent(id), 'aria-label': n }, x.textContent)); });
    }
    if (!tracks.length) grid.tHead.after(estimate()); mountIn(record, grid); more.hidden = !grid.querySelector('.course-facts'); if (key) [...record.querySelectorAll('a')].find((a) => a.getAttribute('href') === key)?.focus({ preventScroll: true });
    if (usual) usual.textContent = `${usualLine(g, D)} ${rulesLine(latest, g, D, texts && howIn(texts[latest.crn]))}`;
  };
  // A phone shows who and how many, and the rest of the facts when asked. A wider screen has room for all of it.
  const more = h('button.btn.link.course-all', { type: 'button', 'aria-expanded': 'false', onClick: () => { const on = record.classList.toggle('is-full'); more.setAttribute('aria-expanded', String(on)); more.textContent = on ? 'Hide times, units and seats' : 'Show times, units and seats'; } }, 'Show times, units and seats');
  const planBtn = planButton(g, ctx, listed.length ? '' : '.primary', 'Change my plan'), planSays = h('p.course-planned');
  const paint = () => { ways.textContent = sameWay() ? way(listed[0]) : ''; ways.hidden = !ways.textContent; for (const s of secs) s.paint(); planBtn.refresh(); if (!listed.length) planBtn.classList.toggle('primary', !planWords(g.id, ctx)); planSays.textContent = planWords(g.id, ctx).replace(/^On your .*? schedule(, )?/, '').replace(/^in/, 'In'); };

  const again = () => { drawWhen(); paint(); }; addEventListener('evals-changed', again);
  drawWhen(); sized.then(again); loadDesc(latest.t).then((m) => { texts = m; again(); }, () => { texts = {}; again(); });

  // ---- note
  let timer, typed = false; const note = h('textarea.input', { id: 'course-note', rows: 3, placeholder: 'Only you can see this. It stays in this browser.', onInput: () => { typed = true; clearTimeout(timer); timer = setTimeout(saveNote, 400); }, onChange: () => saveNote() });
  // Save only what was typed here, so an untouched box never overwrites a note written in another tab.
  function saveNote() { clearTimeout(timer); if (typed) { typed = false; setNote(g.id, note.value); } }
  note.value = store.get().notes[g.id] ?? '';

  // ---- description: of the newest term that has one, each under the names of the professors whose class it describes. Sections that share a text share it here. A very long one is folded.
  const desc = h('div.course-desc', h('p.muted', 'Loading the description.')), source = (o, whose) => h('p.no-print', h('a', { href: catalogURL(o), target: '_blank', rel: 'noopener', 'aria-label': whose && `Open in YLS:Courses: ${whose}` }, 'Open in YLS:Courses'));
  const fold = (text) => { // measured once it is on the page
    if (text.offsetHeight <= (matchMedia('(min-width:901px)').matches ? 420 : 260)) return;
    const all = h('button.btn.link', { type: 'button', onClick: () => { text.classList.remove('is-folded'); all.remove(); text.tabIndex = -1; text.focus({ preventScroll: true }); } }, 'Read all of it'); text.classList.add('is-folded'); text.after(all);
  };
  (async () => {
    try {
      for (const t of [...new Set(g.off.map((o) => o.t))].sort().reverse()) {
        const m = await loadDesc(t), by = new Map(), mine = t === next ? picksOf(next) : [];
        for (const o of g.off.filter((x) => x.t === t).sort((a, b) => mine.includes(b.crn) - mine.includes(a.crn))) { const html = m[o.crn] ?? m[otherHalf(o, D)?.crn], key = descText(html); if (key) by.get(key)?.off.push(o) ?? by.set(key, { html, off: [o] }); }
        if (!by.size) continue;
        const parts = [...by.values()].map(({ html, off }) => {
          const names = [...new Set(off.flatMap((o) => o.prof))], whose = `${names.length > 3 ? (off.length > 1 ? `${off.length} sections` : `${names[0]} and others`) : andList(names) || `Section ${off[0].sec}`}, ${termLabel(t)}`, text = descNode(html);
          return { text, el: h('div.course-text', h('h3', whose), text, source(off[0], whose)) };
        });
        mountIn(desc, parts.map((x) => x.el)); for (const x of parts) fold(x.text); return;
      }
      mountIn(desc, h('p.muted', 'The catalog has no description for this course.'), source(latest));
    } catch { mountIn(desc, h('p.muted', 'The description did not load. Check your connection, then reload.'), source(latest)); }
  })();

  el.append(h('div.page.course',
    back, h('h1', fullName(g, D)),
    tracks.length > 0 && h('p.course-now', 'Now offered as ', list(tracks.map(courseLink)), '.'),
    h('div.course-cols',
      h('section', record, more, courseEvals(g, D), h('div.course-lede', usual, facts)),
      h('div.course-side', h('section.panel', h('h2', nextName), ways, listed.length ? h('ul.course-secs', secs.slice(0, 3)) : h('p', 'Not listed'), secs.length > 3 && h('details.course-more', h('summary', `Show ${secs.length - 3} more`), h('ul.course-secs', secs.slice(3))),
        h('div.course-later', h('h2', 'Another semester'), planSays, planBtn)),
      h('section.course-about', h('h2', 'Description'), desc),
      h('section.course-mine', h('h2', h('label', { for: 'course-note' }, 'My note')), note))), printedBy(D)));

  paint();
  const off = store.subscribe(() => { paint(); if (!typed) note.value = store.get().notes[g.id] ?? ''; });
  return { unmount() { off(); removeEventListener('evals-changed', again); saveNote(); } };
}
