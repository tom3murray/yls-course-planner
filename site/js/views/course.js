// One course: description, history, who teaches it, our estimate for coming terms, and adding it to a plan.
import { h, mountIn, toast } from '../lib/dom.js';
import { meets, units, exam, ENROLL, chance, termLabel, nextTermCode, seasonOf, catalogURL, REQ } from '../lib/format.js';
import { interestPicker } from '../components/interest.js';
import { openOffering } from '../components/offer.js';
import { evalBadge } from '../components/evals.js';
import { loadEvals, evalsLoaded, evalForProfCourse } from '../lib/evals.js';
import { loadDesc } from '../lib/data.js';
import { descNode } from '../lib/desc.js';
import { honorsStatus } from '../lib/honors.js';
import { teachers, likelyTeacher } from '../lib/profhist.js';
import { isBlackLetter, setBlackLetter } from '../lib/blackletter.js';
import { setNote, update, termsOf } from '../lib/store.js';
import { courseIndex, comingTerms, termStrip } from './courses.js';

const bareUnits = (o) => units(o).replace(/ units?$/, '');
const link = (g) => h('a', { href: '#/course/' + encodeURIComponent(g.id) }, g.title);

export function mount(el, { D, store, params }) {
  const index = courseIndex(D), r = index.byId.get(params[0]);
  if (!r) { el.append(h('div.page.course', h('h1', 'Course not found'), h('p', 'This course is not in the recent catalog. It may have been renamed.'), h('p', h('a.btn', { href: '#/courses' }, 'Browse all courses')))); return; }
  const g = r.g, latest = r.latest, newestFirst = [...g.off].reverse();
  const profByName = new Map(D.profs.map((p) => [p.name, p]));
  const profLinks = (names) => names.length ? names.map((n, i) => [i ? ', ' : '', profByName.has(n) ? h('a', { href: '#/prof/' + encodeURIComponent(profByName.get(n).id) }, n) : n]) : 'Not posted';

  // ---- tags and the black letter call
  const facts = h('div.row.facts'), bl = h('div.row.bl');
  const paintBL = () => {
    const x = isBlackLetter(g, store.get());
    const had = bl.contains(document.activeElement);
    mountIn(bl,
      h('span.tag.guess', (x.v ? 'Black letter' : 'Not black letter') + (x.userSet ? ' (your call)' : ' (estimate)')),
      x.why && h('span.small.muted', x.why),
      h('button.btn.link', { type: 'button', onClick: () => setBlackLetter(store, g.id, !x.v) }, x.v ? 'Count it as not black letter' : 'Count it as black letter'),
      x.userSet && h('button.btn.link', { type: 'button', onClick: () => setBlackLetter(store, g.id, null) }, 'Use the estimate'));
    if (had) bl.querySelector('button')?.focus();
  };
  mountIn(facts,
    h('span.tag', units(latest)), h('span.tag', ENROLL[latest.en] ?? latest.en),
    latest.req.map((k) => REQ[k] && h('span.tag', REQ[k])),
    h('span.tag', { title: honorsStatus(latest).long }, honorsStatus(latest).short),
    r.listed && h('span.tag.ok', 'Listed ' + D.nextTerm.label));

  // ---- stated prerequisites and paired sections
  const pre = (g.pre ?? []).map((id) => D.group.get(id)).filter(Boolean);
  const paired = (latest.pair ?? []).map((c) => D.offering.get(latest.t + '-' + c)).filter(Boolean);
  const needs = [
    pre.length > 0 && h('p', h('strong', pre.length > 1 ? 'Prerequisites: ' : 'Prerequisite: '), pre.map((x, i) => [i ? ', ' : '', link(x)]), '.'),
    paired.length > 0 && h('p', h('strong', 'Taken together in the same term with: '), paired.map((o, i) => [i ? ', ' : '', o.g === g.id ? `section ${o.sec}, CRN ${o.crn}` : link(D.group.get(o.g) ?? { id: o.g, title: o.title })]), '.'),
  ];

  // ---- note
  let timer, typed = false; const note = h('textarea.input', { id: 'course-note', rows: 2, placeholder: 'Only you can see this. It stays in this browser.', onInput: () => { typed = true; clearTimeout(timer); timer = setTimeout(saveNote, 400); }, onChange: () => saveNote() });
  // Save only what was typed here, so an untouched box never overwrites a note written in another tab.
  function saveNote() { clearTimeout(timer); if (typed) { typed = false; setNote(g.id, note.value); } }
  note.value = store.get().notes[g.id] ?? '';

  // ---- description (newest term that has one)
  const desc = h('div.description', h('p.muted', 'Loading the description.'));
  (async () => {
    try {
      for (const o of newestFirst) {
        const html = (await loadDesc(o.t))[o.crn];
        if (html) return mountIn(desc, o !== latest && h('p.small.muted', `From the ${termLabel(o.t)} listing.`), descNode(html));
      }
      mountIn(desc, h('p.muted', 'The catalog has no description for this course.'));
    } catch { mountIn(desc, h('p.muted', 'The description did not load. Check your connection and reload.')); }
  })();

  // ---- history and professors (redrawn once evaluations load)
  const history = h('div.scroll'), compare = h('div');
  const cell = (label, ...kids) => h('td', { 'data-label': label }, h('span', ...kids));
  const recent = new Set([...new Set(newestFirst.map((o) => o.t))].slice(0, 4));
  let allTerms = false;
  function paintTables() {
    const ev = evalsLoaded();
    mountIn(history, h('table.stacked' + (allTerms ? '.all' : ''),
      h('thead', h('tr', ['Term', 'Professor', 'Units', 'Meets', 'Exam or paper', 'Enrollment', 'Honors limit', 'Seat cap', ev && 'Evaluation'].map((t) => t && h('th', { scope: 'col' }, t)))),
      h('tbody', newestFirst.map((o) => h('tr' + (recent.has(o.t) ? '' : '.older'),
        h('th', { scope: 'row' }, h('button.btn.link', { type: 'button', 'aria-label': `Details for ${termLabel(o.t)}, section ${o.sec}`, onClick: () => openOffering(o, { D, store }) }, termLabel(o.t)), g.off.filter((x) => x.t === o.t).length > 1 && h('span.small.muted', ' section ' + o.sec)),
        cell('Professor', profLinks(o.prof)), cell('Units', bareUnits(o)), cell('Meets', meets(o.m).split('; ').map((part, i) => [i ? '; ' : '', h('span.nowrap', part)])), cell('Exam or paper', exam(o)),
        cell('Enrollment', ENROLL[o.en] ?? o.en), cell('Honors limit', h('span', { title: honorsStatus(o).long }, honorsStatus(o).short)), cell('Seat cap', o.cap ? String(o.cap) : 'None posted'),
        ev && cell('Evaluation', evalBadge(o) ?? 'None'))))));
    if (newestFirst.some((o) => !recent.has(o.t))) history.append(h('button.btn.more-terms', { type: 'button', 'aria-expanded': String(allTerms), onClick: () => { allTerms = !allTerms; paintTables(); history.querySelector('.more-terms').focus(); } }, allTerms ? 'Show fewer terms' : 'Show all terms'));
    const list = teachers(g, D);
    const rating = (t) => evalForProfCourse(t.id, g.id);
    mountIn(compare, list.length ? h('div.scroll', h('table.stacked',
      h('thead', h('tr', ['Professor', 'Times taught', 'Fall', 'Spring', 'Last taught', ev && 'Average evaluation'].map((t) => t && h('th', { scope: 'col' }, t)))),
      h('tbody', list.map((t) => h('tr',
        h('th', { scope: 'row' }, h('a', { href: '#/prof/' + encodeURIComponent(t.id) }, t.name)),
        cell('Times taught', String(t.times)), cell('Fall', String(t.fall)), cell('Spring', String(t.spring)), cell('Last taught', t.last ? termLabel(t.last) : ''),
        ev && cell('Average evaluation', rating(t)?.rating != null ? `${Number(rating(t).rating).toFixed(1)} from ${rating(t).n} responses` : 'None')))))) :
      h('p', 'Recently taught by ', profLinks(r.profs), '.'));
  }

  // ---- estimate
  const estimate = comingTerms(D).map((t) => {
    const seen = index.codes.filter((c) => seasonOf(c) === t.season), hit = seen.filter((c) => r.terms.has(c));
    const who = likelyTeacher(g, t.season, D);
    return h('li', h('span.tag.guess', `${t.label} estimate: ${chance(g.fc[t.season]).toLowerCase()}`), ' ',
      hit.length ? `It was offered in ${hit.length} of the last ${seen.length} ${t.season} terms (${hit.map((c) => c.slice(0, 4)).join(', ')}).` : `It was not offered in any of the last ${seen.length} ${t.season} terms.`,
      who && h('span.muted', ` Likely professor (estimate): ${who.name}. ${who.why ?? ''}`));
  });

  // ---- add to plan
  const planBox = h('div.planbox');
  const planTerms = () => {
    let t = termsOf(store.get()).filter((c) => c >= D.next);
    if (!t.length) { t = [D.next]; while (t.length < 6) t.push(nextTermCode(t.at(-1))); }
    return t;
  };
  const terms = planTerms(), likely = comingTerms(D);
  let chosen = r.listed ? D.next : terms.find((c) => c > D.next && g.fc[seasonOf(c)] === Math.max(...likely.map((x) => g.fc[x.season]))) ?? terms[0];
  function paintPlan() {
    const s = store.get(), mine = Object.keys(s.plan).filter((c) => s.plan[c].some((e) => e.g === g.id)).sort();
    const had = planBox.contains(document.activeElement) ? document.activeElement.tagName : null;
    mountIn(planBox,
      h('div.row',
        h('select.input', { 'aria-label': 'Term to add this course to', onChange: (e) => { chosen = e.target.value; paintPlan(); } },
          planTerms().map((c) => h('option', { value: c, selected: c === chosen }, termLabel(c) + (c === D.next ? (r.listed ? ', listed' : ', not listed') : ', estimate')))),
        !mine.includes(chosen) && h('button.btn.primary', { type: 'button', onClick: add }, 'Add to plan')),
      chosen !== D.next && h('p.small.muted', `${termLabel(chosen)} has no listing yet, so this is a plan based on our estimate.`),
      chosen === D.next && !r.listed && h('p.small.muted', `This course is not listed for ${termLabel(chosen)}.`),
      mine.map((c) => h('p.row', `In your plan for ${termLabel(c)}.`, h('button.btn.link', { type: 'button', onClick: () => update('plan', (x) => { x.plan[c] = x.plan[c].filter((e) => e.g !== g.id); }) }, 'Remove'))));
    if (had) planBox.querySelector(had.toLowerCase() + ':not(:disabled)')?.focus();
  }
  function add() {
    const term = chosen, secs = g.off.filter((o) => o.t === term);
    const undo = update('plan', (s) => { (s.plan[term] ??= []).push({ g: g.id, ...(secs.length === 1 ? { crn: secs[0].crn } : {}), u: (secs[0] ?? latest).u }); });
    toast(`Added to ${termLabel(term)}.`, { label: 'Undo', onClick: undo });
  }

  // ---- related
  const names = new Set(r.profs);
  const sameProf = index.rows.filter((x) => x !== r && x.profs.some((p) => names.has(p))).sort((a, b) => b.n - a.n).slice(0, 8);
  const words = (t) => new Set(t.toLowerCase().split(/[^a-z]+/).filter((w) => w.length > 3 && !/^(and|the|law|seminar|clinic|advanced|fieldwork|introduction|with|from|policy|legal)$/.test(w)));
  const mineWords = words(g.title);
  const similar = index.rows.filter((x) => x !== r && !sameProf.includes(x))
    .map((x) => [x, [...words(x.g.title)].filter((w) => mineWords.has(w)).length]).filter(([, n]) => n).sort((a, b) => b[1] - a[1] || b[0].n - a[0].n).slice(0, 8).map(([x]) => x);
  const related = (title, list) => list.length > 0 && h('div', h('h3', title), h('ul', list.map((x) => h('li', link(x.g), h('span.muted.small', ' ' + x.pattern)))));

  el.append(h('div.page.course',
    h('p', h('a', { href: '#/courses' }, 'All courses')),
    h('h1', g.title),
    h('p.lede', h('strong', r.pattern), ' · ', profLinks(r.profs)),
    termStrip(index.codes, r.terms),
    facts, needs, bl,
    interestPicker(g.id, { store }),
    h('div.cols',
      h('section', h('h2', 'About'), desc, h('p', h('a', { href: catalogURL(latest), target: '_blank', rel: 'noopener' }, `Open the ${termLabel(latest.t)} listing on YLS:Courses`))),
      h('aside.stack',
        h('section.panel', h('h2', 'Add to your plan'), planBox),
        h('section.panel', h('h2', 'Coming terms'), r.listed && h('p', `It is listed for ${D.nextTerm.label}.`), h('ul.estimates', estimate), h('p.small.muted', 'Estimates come from past listings. They are not a promise that the course will run.')),
        h('section', h('label', { for: 'course-note' }, h('strong', 'Your note')), note))),
    h('section', h('h2', 'Every time it was offered'), history),
    h('section', h('h2', 'Who teaches it'), compare),
    (sameProf.length || similar.length) ? h('section', h('h2', 'Related courses'), h('div.related', related('Same professors', sameProf), related('Similar titles', similar))) : null));

  paintBL(); paintTables(); paintPlan();
  let alive = true; const off = store.subscribe(() => { paintBL(); paintPlan(); });
  // A note changed elsewhere shows up here unless you are in the middle of typing.
  const offNote = store.subscribe(() => { if (!typed) note.value = store.get().notes[g.id] ?? ''; });
  Promise.resolve(loadEvals()).then(() => { if (alive && evalsLoaded()) paintTables(); }).catch(() => {});
  return { unmount() { alive = false; off(); offNote(); saveNote(); } };
}
