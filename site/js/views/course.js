// One course: when can I take it, and with whom? Its one record has a row for each school year, every class in it with all its facts, then our estimate for the two terms to come.
// Beside it is what one can do, under it what the course is about.
import { h, icon, mountIn, toast } from '../lib/dom.js';
import { andList, meets, units, chance, termLabel, nextTermCode, seasonOf, workWords, ENROLL, catalogURL } from '../lib/format.js';
import { backLink } from '../components/back.js';
import { courseEvals } from '../components/evals.js';
import { historyGrid } from '../components/history.js';
import { countsLine } from '../components/reqs.js';
import { honorsTerm } from '../components/term.js';
import { enrollWords, rulesLine, seatsOf, usualOf } from '../components/coursepane.js';
import { planButton, planWords, sayEnrolled } from '../components/addplan.js';
import { bidsOf, wayShort } from '../lib/bids.js';
import { otherHalf, wholeOf } from '../lib/filters.js';
import { fullName, halfOf, yearUnits } from '../lib/planops.js';
import { clinicRule } from '../lib/requirements.js';
import { limitOf, paintAdd, swapFor, toggle, wholeToggle, howIn } from '../components/offer.js';
import { bothSay } from '../components/details.js';
import { entryKind, notesOf } from '../lib/catches.js';
import { loadOld } from '../lib/old.js';
import { earlier, pastList } from '../components/earlier.js';
import { loadDesc } from '../lib/data.js';
import { textsOf, timeLine } from '../lib/clinics.js';
import { descNode, descText } from '../lib/desc.js';
import { loadEvals, evalsLoaded, evalFor } from '../lib/evals.js';
import { honorsWords, noLimit } from '../lib/honors.js';
import { gradeChoice } from '../lib/grading.js';
import { loadSizes, sizesLoaded, sizesNote, sizesOld, sizeOf, smallGroup } from '../lib/sizes.js';
import { profId } from '../lib/profhist.js';
import { OTHERS, sizeRange, whoIn } from '../lib/usual.js';
import { offYear, someYears, yearWords } from '../lib/regular.js';
import { setNote, togglePick, picksOf } from '../lib/store.js';

/** The courses that a divided one has become. */
const tracksOf = (g, D) => D.groups.filter((x) => x.was === g.id);
const courseLink = (g) => h('a', { href: '#/course/' + encodeURIComponent(g.id) }, g.title);
const list = (l) => l.map((x, i) => [i ? (i === l.length - 1 ? ' and ' : ', ') : '', x]);

const yearOf = (t) => +t.slice(0, 4) - (seasonOf(t) === 'spring' ? 1 : 0); // a school year, by the fall it starts in
/** What a past class says of Honors, beside what the course says (usualOf): nothing where the two are the same. */
export function honorsFact(o, D, usual) {
  const size = sizeOf(o, D), w = honorsWords(o, size), limited = /^(Probably )?at most 40%.*Honors$/i.test(usual.honors);
  return w === 'Credit/fail' ? usual.honors !== w && 'credit/fail' : usual.mixed ? `graded${w === '40%' ? ', at most 40% get Honors' : ''}` : w === '40%' ? !limited && 'at most 40% get Honors' : /^(None|Usually none)$/.test(w) && !noLimit(usual.honors) && `${w === 'None' || size?.n != null ? '' : 'usually '}no limit on Honors`;
}
/** What a past class was: when it met, always, and then only what was not as usual (usualOf in components/coursepane.js), which the page says once under the record: units, exam or paper, how one enrolled, seats, the limit on Honors.
 *  The limit began in Fall 2025, so an older class says nothing of it. */
function classFacts(o, D, usual) {
  const all = wholeOf(o, D), u = units(all).replace('–', ' to '), seats = seatsOf(o, D), rating = evalsLoaded() && evalFor(o)?.rating;
  const honors = honorsFact(o, D, usual);
  const other = [!usual.units?.startsWith(u) && u, workWords(o) !== usual.work && (workWords(o) === 'None' ? 'no exam or paper listed' : workWords(o).toLowerCase()), entryKind(o) !== usual.en && (enrollWords(entryKind(o)) || 'clinic'), honors, seats && seats !== usual.seats && `${seats} ${seats === 1 ? 'seat' : 'seats'}`, rating && `rated ${rating.toFixed(1)} of 5`].filter(Boolean).join(', ');
  return h('div.course-facts', h('p', all.m.length ? meets(all.m).split('; ').map((x, i) => [i > 0 && '; ', x.split(/ (?=\d)/).map((y, k) => [k > 0 && ' ', h('span', y)])]) : 'No set time'), other && h('p', other[0].toUpperCase() + other.slice(1)));
}
/** What to expect of a course in a term after the catalog's last: {chance, who: 'Probably Dan Kahan', size: '16 to 34 enrolled', each, small: '15 to 18', some: 'Offered 3 of the last 4 springs'}. Each name has the size of that professor's own
 *  classes in that semester (lib/usual.js), because the size follows the professor more than the course. each: [{text, size}], where two are likely. small: the first-year small groups, which the size leaves out. */
export function laterWords(g, t, D) {
  const p = g.fc?.[seasonOf(t)] ?? 0, some = someYears(g, seasonOf(t), D); if (p < 0.25) return { chance: chance(p), who: '', size: '', some };
  const w = whoIn(g, seasonOf(t), D, t), l = w ? w.people : [], small = w?.kind === 'many' ? sizeRange(g.off.filter((o) => seasonOf(o.t) === seasonOf(t) && smallGroup(o, D)), D).replace(/ enrolled.*/, '') : '';
  return { chance: offYear(g, t, D) ? 'May skip this year' : chance(p), some, small, grade: gradeChoice(g.id, D, { term: t }), each: l.length > 1 && l.every((x) => x.size) ? l.map(({ text, size }) => ({ text, size })) : null, size: l.length || w?.kind === 'many' ? w.size : '', who: w?.kind === 'many' ? 'Several professors' : l.length === 1 ? `${w.word} ${l[0].text}` : l.length ? l.map((x) => x.text).join(' or ') : 'Professor not clear yet' };
}
const soon = (ms) => new Promise((r) => setTimeout(r, ms));

export async function mount(el, { D, store, params }) {
  let g = D.group.get(params[0]); const back = backLink('#/courses', 'All courses');
  if (!g) {
    await loadOld(D, [params[0]]); const old = D.old?.get(params[0]);
    el.append(h('div.page.course', back, h('h1', old?.title ?? 'Course not found'), old ? h('p', `This site covers ${D.terms[0].label} on, and this course was last listed before that. `, h('a', { href: '#/courses' }, 'See the course list'), '.', D.past?.off.some((o) => o.g === params[0]) && pastList(D.past.off.filter((o) => o.g === params[0]))) : h('p', 'This course is not in the recent catalog. It may have been renamed.'))); return;
  }
  if (/fieldwork/i.test(g.title)) g = halfOf(g.id, D) ?? g; // a clinic has one page, its seminar with the fieldwork
  const next = D.next, nextName = termLabel(next), latest = g.off.at(-1), listed = g.off.filter((o) => o.t === next), ctx = { D, store, term: next };
  // Enrollment, the description, and evaluations saved in this browser. A short wait keeps the page from changing under the reader.
  const sized = loadSizes();
  await Promise.race([Promise.all([loadEvals(), sized, loadDesc(latest.t).catch(() => {})]), soon(300)]);

  // ---- short facts
  const [pre, rec] = [g.pre, g.rec].map((l) => (l ?? []).map((id) => D.group.get(id)).filter(Boolean)), paired = (latest.pair ?? []).map((c) => D.offering.get(latest.t + '-' + c)).filter(Boolean), pairs = [...new Map(paired.map((o) => [o.g, o])).values()];
  const tracks = tracksOf(g, D), facts = [
    pre.length > 0 && h('p', `Prerequisite${pre.length > 1 ? 's' : ''}: `, pre.map((x, i) => [i ? (g.preAny ? ' or ' : ', ') : '', courseLink(x)]), g.near && ', before or in the same term'),
    g.know && h('p', `Prerequisite: ${g.know}`), rec.length > 0 && h('p', g.recWith ? 'Advised in the same term, not required: ' : 'Advised first, not required: ', rec.map((x, i) => [i ? ', ' : '', courseLink(x)])),
    !halfOf(g.id, D) && pairs.length > 0 && h('p', 'Taken together with: ', pairs.map((o, i) => [i ? ', ' : '', o.g === g.id ? 'its other section' : courseLink(D.group.get(o.g) ?? { id: o.g, title: o.title })])),
  ];
  const profLink = (n) => { const id = profId(n, D); return D.prof.has(id) ? h('a', { href: '#/prof/' + encodeURIComponent(id) }, n) : n; };
  const about = (o) => [units(wholeOf(o, D)).replace('–', ' to '), otherHalf(o, D) && 'seminar and fieldwork', workWords(o) !== 'None' && workWords(o).toLowerCase(), o.gm !== 3 && gradeChoice(g.id, D, { term: o.t, crn: o.crn }), o.en === 'clinic' ? !otherHalf(o, D) && 'clinic' : ['open', 'limited'].includes(o.en) && ENROLL[o.en].toLowerCase()].filter(Boolean).join(', ');
  // What a class asks of a student beyond its own hours: a second term, or staying in it.
  const fixed = (o) => [g.yl && `${yearWords(g)}. ${yearUnits(g, D)}.`, rulesLine({ ...o, en: '' }, g, D), bothSay(o) && `${bothSay(o)}.`].filter(Boolean);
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
      const on = isOn(o), f = otherHalf(o, D), had = box.contains(document.activeElement), notes = on ? [] : notesOf(o, ctx), swap = !on && swapFor(o, ctx), any = listed.some(isOn);
      mountIn(box, h('p.course-who', o.prof.length ? list(names) : `Section ${o.sec}, professor not posted`), f ? [['Seminar', o], ['Fieldwork', f]].map(([k, x]) => h('p', `${k}: ${x.m.length ? meets(x.m) : 'no set time'}`)) : h('p', o.m.length ? meets(o.m) : 'No set time'), h('p.muted', [about(o), limitOf(o, D)].filter(Boolean).join('. ')), fixed(o).map((x) => h('p', x)), !sameWay() && way(o) && h('p', way(o)),
        notes.filter((n) => n.k !== 'twin').map((n) => h('p' + (n.soft ? '' : '.course-note'), n.text)), // the button names the section it replaces
        on ? h('p.course-in', icon('check'), h('a', { href: '#/' }, 'On your schedule'), h('button.btn', { type: 'button', onClick: () => { if (f) return wholeToggle(o, ctx, false); const undo = togglePick(next, o.crn); toast('Removed from your schedule.', { label: 'Undo', onClick: undo }); } }, 'Remove'))
          : h('button.btn' + (any || listed.length > 1 || (g.yl?.from && g.yl.from !== seasonOf(next)) ? '' : '.primary'), { type: 'button', 'aria-label': `Add to schedule${listed.length > 1 ? `: section ${o.sec}, ${o.prof.join(', ')}` : ''}`, onClick: () => addToSchedule(o) }, 'Add to schedule'));
      if (swap) paintAdd(box.querySelector('button'), o, store, `section ${o.sec}, ${o.prof.join(', ')}`, true, swap), box.querySelector('button').classList.remove('primary');
      if (had) box.querySelector('button')?.focus();
    };
    box.paint(); return box;
  }
  const secs = listed.map((o) => section(o));

  // ---- later: our estimate for the two terms after next semester
  const ahead = [nextTermCode(next), nextTermCode(nextTermCode(next))];
  const guess = (t) => {
    if (!t) return h('td'); const { chance, who, size, each, small, some, grade } = laterWords(g, t, D), half = who && g.yl?.from && g.yl.from !== seasonOf(t), says = (name, n) => [name, ', ', h('b', sayEnrolled(n.replace(OTHERS, '')))]; // the classes of the others stand right below
    return h('td', h('strong', chance), each ? each.map((x, i) => [i > 0 && h('br'), h('span', i > 0 && 'or ', says(x.text, x.size))]) : who && h('span', size ? [says(who, size), small && `, or ${small} in a small group`] : [who, sizesLoaded() && !sizesOld(D) && !/^Professor/.test(who) && ', enrollment not known yet']), grade && h('span', `, ${grade}`), (half || some) && [who && h('br'), h('span', half ? `For students who start in ${g.yl.from}` : some)]);
  };
  // It stands on top of the record as one more school year, so that one reads down a column from what to expect to what was.
  const years = [...new Set(ahead.map(yearOf))], estimate = () => h('tbody.course-when', years.map((y) => h('tr', h('th', { scope: 'row' }, `${y}–${String(y + 1).slice(2)}`, h('small', 'Our estimate')), ['fall', 'spring'].map((s) => guess(ahead.find((t) => yearOf(t) === y && seasonOf(t) === s))))));
  const usual = h('p'), record = h('div.course-record'), drawWhen = () => {
    const key = record.contains(document.activeElement) && document.activeElement.getAttribute('href'), grid = historyGrid(g, D), most = usualOf(g, D, true);
    for (const box of grid.querySelectorAll('.hg-class')) {
      const o = D.offering.get(box.dataset.id); if (o.t !== next) box.append(classFacts(o, D, most)); // next semester's stand beside the record, with the button
      o.prof.forEach((n, i) => { const x = box.querySelectorAll('.hg-who>*')[i], id = profId(n, D); if (x && D.prof.has(id)) x.replaceWith(h('a' + (o.prof.length > 2 ? '.is-team' : ''), { href: '#/prof/' + encodeURIComponent(id), 'aria-label': n }, x.textContent)); });
    }
    if (!tracks.length) grid.tHead.after(estimate()); mountIn(record, grid); if (key) [...record.querySelectorAll('a')].find((a) => a.getAttribute('href') === key)?.focus({ preventScroll: true });
    mountIn(usual, honorsTerm([most.text, countsLine(g, D), !listed.length && rulesLine(latest, g, D, texts && howIn(texts[latest.crn])), texts && timeLine(textsOf(latest, texts, D))].filter(Boolean).join(' '))); // the rules of a listed class stand with its button
  };
  const planBtn = planButton(g, ctx, listed.length ? '' : '.primary', 'Change my plan'), planSays = h('p.course-planned');
  const paint = () => { ways.textContent = sameWay() ? way(listed[0]) : ''; ways.hidden = !ways.textContent; for (const s of secs) s.paint(); planBtn.refresh(); if (!listed.length) planBtn.classList.toggle('primary', !planWords(g.id, ctx)); planSays.textContent = planWords(g.id, ctx).replace(/^On your .*? schedule(, )?/, '').replace(/^in/, 'In') || (listed.length ? '' : clinicRule([g.id, halfOf(g.id, D)?.id].filter(Boolean), null, store.get(), D).replace(/.$/, '$&.')); };

  const again = () => { drawWhen(); paint(); }; addEventListener('evals-changed', again);
  drawWhen(); sized.then(again); loadDesc(latest.t).then((m) => { texts = m; again(); }, () => { texts = {}; again(); });

  // ---- note
  let timer, typed = false; const note = h('textarea.input', { id: 'course-note', rows: 3, placeholder: 'Only you can see this. It stays in this browser.', onInput: () => { typed = true; clearTimeout(timer); timer = setTimeout(saveNote, 400); }, onChange: () => saveNote() });
  // Save only what was typed here, so an untouched box never overwrites a note written in another tab.
  function saveNote() { clearTimeout(timer); if (typed) { typed = false; setNote(g.id, note.value); } }
  note.value = store.get().notes[g.id] ?? '';

  // ---- description: of the newest term that has one, each under the names of the professors whose class it describes. Sections that share a text share it here. A very long one is folded.
  const first = matchMedia('(max-width:900px)').matches; // on a phone it stands right under the record, a few lines of it, before the buttons. On a computer it is in sight beside the record
  const desc = h('div.course-desc', h('p.muted', 'Loading the description.')), source = (o, whose) => h('p.no-print', h('a', { href: catalogURL(o), target: '_blank', rel: 'noopener', 'aria-label': whose && `Open in YLS:Courses: ${whose}` }, 'Open in YLS:Courses'));
  const fold = (text, most = 420) => { // measured once it is on the page
    if (text.offsetHeight <= most) return;
    const all = h('button.btn.link', { type: 'button', onClick: () => { open(); text.tabIndex = -1; text.focus({ preventScroll: true }); } }, 'Read all of it'), open = () => { text.classList.remove('is-folded'); all.remove(); }; text.classList.add('is-folded'); text.after(all); text.addEventListener('focusin', open, { once: true }); // a link in the hidden part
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
        mountIn(desc, parts.map((x) => x.el)); if (first) fold(desc, 190); else for (const x of parts) fold(x.text); return;
      }
      mountIn(desc, h('p.muted', 'The catalog has no description for this course.'), source(latest));
    } catch { mountIn(desc, h('p.muted', 'The description did not load. Check your connection, then reload.'), source(latest)); }
  })();

  const what = h('section.course-about' + (first ? '.is-first' : ''), h('h2', 'Description'), desc);
  el.append(h('div.page.course',
    back, h('h1', fullName(g, D)),
    tracks.length > 0 && h('p.course-now', 'Now offered as ', list(tracks.map(courseLink)), '.'),
    h('div.course-cols',
      h('section', record, earlier(g, D), sizesNote(D) && h('p.muted.small', sizesNote(D)), h('div.course-lede', usual, facts), courseEvals(g, D)), first && what,
      h('div.course-side', h('section.panel', h('h2', nextName), ways, listed.length ? h('ul.course-secs', secs.slice(0, 3)) : h('p', 'Not offered'), secs.length > 3 && h('details.course-more', h('summary', `Show ${secs.length - 3} more`), h('ul.course-secs', secs.slice(3))),
        h('div.course-later', h('h2', 'Another semester'), planSays, planBtn)),
      !first && what,
      h('section.course-mine', h('h2', h('label', { for: 'course-note' }, 'My note')), note)))));

  paint();
  const off = store.subscribe(() => { paint(); if (!typed) note.value = store.get().notes[g.id] ?? ''; });
  return { unmount() { off(); removeEventListener('evals-changed', again); saveNote(); } };
}
