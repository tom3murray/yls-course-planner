// One offering as a list row (offeringRow), as a table of classes (classTable) and as a full dialog (openOffering).
import { h, icon, toast, dialog, mountIn, announce } from '../lib/dom.js';
import { meets, units, time, date, DAYS, termLabel, catalogURL, ENROLL, REQ } from '../lib/format.js';
import { loadDesc } from '../lib/data.js';
import { descNode } from '../lib/desc.js';
import { honorsWords } from '../lib/honors.js';
import { loadSizes, sizeOf, lastSize } from '../lib/sizes.js';
import { clashesWith } from '../lib/schedule.js';
import { missingPre, missingPair, repeatOf } from '../lib/relations.js';

const slugs = new WeakMap(); // D -> Map(name -> prof id)
const slugOf = (D, name) => { let m = slugs.get(D); if (!m) slugs.set(D, (m = new Map(D.profs.map((p) => [p.name, p.id])))); return m.get(name); };
export function profLinks(o, D) {
  if (!o.prof.length) return ['Professor not posted'];
  return o.prof.flatMap((n, i) => { const id = slugOf(D, n); return [i ? ', ' : null, id ? h('a', { href: '#/prof/' + encodeURIComponent(id) }, n) : n]; });
}
const picksIn = (o, D, store) => store.picksOf(o.t).map((c) => D.offering.get(o.t + '-' + c)).filter(Boolean);
const schedName = (store, t) => { const s = store.schedOf(t); return s.list[s.active]?.name ?? 'A'; };
const andList = (l) => (l.length < 3 ? l.join(' and ') : l.slice(0, -1).join(', ') + ' and ' + l.at(-1));
const lastName = (p) => p.replace(/,?\s+(Jr\.?|Sr\.?|I{2,3}|IV)$/, '').split(' ').at(-1);

// The course title, plus professor and first meeting when the term has more than one section of it.
export function nameOf(o, D) {
  const many = D.byTerm.get(o.t).filter((x) => x.g === o.g).length > 1; if (!many) return o.title;
  return `${o.title} (${[o.prof.length ? o.prof.map(lastName).join(' and ') : `section ${o.sec}`, o.m[0] && `${DAYS[o.m[0][0]]} ${time(o.m[0][1])}`].filter(Boolean).join(', ')})`;
}
// Exam or paper, in as few words as possible. '' when the catalog does not say.
export function workOf(o) {
  const e = o.ev ?? ''; if (!e || /not applicable/i.test(e)) return '';
  if (/exam and paper/i.test(e)) return 'Exam and paper'; if (/paper option/i.test(e)) return 'Exam or paper'; if (/response/i.test(e)) return 'Short papers';
  return /exam/i.test(e) ? 'Exam' : /paper/i.test(e) ? 'Paper' : e;
}
// The Honors limit where nothing else on the line names it. '' when the catalog does not say.
export function limitOf(o) { const w = honorsWords(o); return w === 'Not stated' ? '' : w === 'Credit/fail' ? w : `Honors limit: ${w.replace(/^[A-Z]/, (c) => c.toLowerCase())}`; }

// ---- actual enrollment of the last time a class ran (lib/sizes.js). Until it arrives, and for a new class, we show seats.
let asked = false;
function wantSizes() { if (asked || typeof window === 'undefined') return; asked = true; addEventListener('sizes-changed', refreshAll); loadSizes(); }
const seats = (o) => (o.cap ? `${o.cap} seat${o.cap === 1 ? '' : 's'}` : '');
export function sizeText(o, D, word = ' enrolled') { // "73 enrolled in Fall 2025 with Romano"
  const s = lastSize(o, D); if (!s) return seats(o);
  return `${s.n}${s.cap && s.n > s.cap ? ` enrolled, ${s.cap} seats` : word} in ${termLabel(s.term)}${s.sameProf || !s.prof.length ? '' : ` with ${andList(s.prof.map(lastName))}`}`;
}
// ---- how to get into a clinic or project. The catalog gives these no enrollment type, but the description often says.
let texts = null, fetching = false;
function wantTexts(D) {
  if (fetching || typeof window === 'undefined' || navigator.connection?.saveData) return; fetching = true;
  const get = () => loadDesc(D.next).then((m) => { texts = m; refreshAll(); }).catch(() => { fetching = false; });
  window.requestIdleCallback ? requestIdleCallback(get, { timeout: 4000 }) : setTimeout(get, 1500);
}
export function howIn(html) {
  const t = String(html ?? '').replace(/<[^>]+>|&nbsp;/g, ' ').replace(/\s+/g, ' '), perm = /permission of (the )?instructors?\b(?! (is|are) not)/i.test(t), app = /\b(submit|upload|provide)\b[^.]{0,140}\b(statement|paragraph|resume|résumé|CV)\b/i.test(t);
  return perm ? `Needs the instructor’s permission${app ? ' and an application' : ''}` : app ? 'Needs an application' : 'See YLS:Courses for how to enroll';
}
const factsLine = (o, D) => [workOf(o), limitOf(o), sizeText(o, D), o.en === 'clinic' && o.t === D.next && howIn(texts?.[o.crn])].filter(Boolean).map((t) => t + '.').join(' ');

export const preText = (o, l, D) => `Usually needs ${(D.group.get(o.g)?.preAny ? l.map((g) => g.title).join(' or ') : andList(l.map((g) => g.title)))} first`;
const pairText = (l) => (l.length === 1 ? l[0].title : `one of its ${l.length} matching sections`);
// Adds the other half of a clinic. When several sections would do, the student chooses one.
export function addPair(o, pair, { D, store }) {
  const add = (x) => { if (!store.picksOf(x.t).includes(x.crn)) store.togglePick(x.t, x.crn); announce(`Added ${x.title}.`); };
  if (pair.length === 1) return add(pair[0]);
  dialog('Choose the matching section', (close) => h('div.stack', h('p', `${o.title} is taken together with one of these.`),
    h('ul.offer-pairs', pair.map((x) => h('li', h('div.grow', h('strong', x.title), h('p.muted.small', `${x.prof.join(', ') || 'Professor not posted'}. ${meets(x.m)}. ${units(x)}`)),
      h('button.btn', { type: 'button', 'aria-label': `Add ${nameOf(x, D)}`, onClick: () => { close(); add(x); } }, 'Add'))))));
}
function notesOf(o, { D, store }, all) { // all: also what matters only once a student looks closely
  if (o.t !== D.next) return [];
  const s = store.get(), mine = picksIn(o, D, store).filter((x) => x.id !== o.id), c = clashesWith(o, mine), twin = mine.some((x) => x.g === o.g), was = repeatOf(o, s, D), pre = was || !all ? [] : missingPre(o, s, D);
  return [
    twin && { k: 'twin', text: 'Another section is on your schedule' },
    !twin && c.length > 0 && { k: 'clash', text: `Clashes with ${andList(c.map((x) => x.title))}` },
    was && { k: 'taken', text: `You took this in ${termLabel(was)}` },
    pre.length > 0 && { k: 'pre', soft: true, text: preText(o, pre, D) },
    all && o.req.includes('nodrop') && { k: 'nodrop', soft: true, text: 'You cannot drop this class once you enroll' },
  ].filter(Boolean);
}

// Rows keep themselves current: one store subscription refreshes every row still in memory.
const live = new Set(); let subscribed = false;
const refreshAll = () => { for (const r of live) { const el = r.deref(); el ? el.refresh() : live.delete(r); } };
function track(el, { D, store }) { live.add(new WeakRef(el)); wantSizes(); wantTexts(D); if (!subscribed) { subscribed = true; store.subscribe((_, what) => { if (what !== 'filters' && what !== 'note') refreshAll(); }); } }

function toggle(o, ctx) {
  const { D, store, onChange } = ctx, had = store.picksOf(o.t).includes(o.crn), name = schedName(store, o.t), before = had ? [] : notesOf(o, ctx, true);
  const pair = had ? [] : missingPair(o, [...picksIn(o, D, store), o], D);
  const undo = store.togglePick(o.t, o.crn);
  if (had) toast(`${o.title} removed`, { label: 'Undo', onClick: undo });
  else {
    const said = [`Added ${o.title} to schedule ${name}.`, ...before.map((n) => n.text + '.'), pair.length > 0 && `It is taken together with ${pairText(pair)}.`].filter(Boolean).join(' ');
    // A toast speaks for itself, so it is used only when there is something to decide. Clashes show on the week.
    if (pair.length) toast(`${o.title} is taken together with ${pairText(pair)}.`, { label: pair.length === 1 ? 'Add both' : 'Choose', onClick: () => addPair(o, pair, ctx) });
    else announce(said);
  }
  onChange?.(o, !had);
}
function paintAdd(btn, o, store, name, long) {
  const on = store.picksOf(o.t).includes(o.crn), n = schedName(store, o.t);
  btn.setAttribute('aria-label', on ? `Remove ${name} from schedule ${n}` : `Add ${name} to schedule ${n}`);
  btn.classList.toggle('is-on', on); if (long) btn.classList.toggle('primary', !on);
  btn.textContent = (on ? 'Remove' : 'Add') + (long ? ` ${on ? 'from' : 'to'} schedule ${n}` : '');
}

export function offeringRow(o, ctx) {
  const { D, store } = ctx, next = o.t === D.next, name = nameOf(o, D);
  const btn = next && h('button.btn.offer-add', { type: 'button', onClick: () => toggle(o, ctx) });
  const facts = h('p.offer-facts-line'), notes = h('p.offer-note');
  const el = h('article.offer', { 'data-id': o.id, onClick: (e) => { if (!e.target.closest('a,button') && !String(getSelection())) openOffering(o, ctx); } },
    h('h3', h('button.offer-title', { type: 'button', onClick: () => openOffering(o, ctx) }, o.title)), btn,
    h('p.offer-prof', profLinks(o, D)),
    h('p.offer-when', `${next ? '' : termLabel(o.t) + '. '}${meets(o.m)}. ${units(o)}`),
    facts, notes);
  let was;
  el.refresh = () => {
    const list = notesOf(o, ctx), on = store.picksOf(o.t).includes(o.crn), line = factsLine(o, D);
    const now = [on, schedName(store, o.t), ...list.map((n) => n.text), line].join('|'); if (now === was) return; was = now;
    if (btn) paintAdd(btn, o, store, name);
    el.classList.toggle('is-in', on); el.classList.toggle('is-out', !on && list.length > 0);
    facts.textContent = line; notes.textContent = list[0]?.text ?? '';
  };
  el.refresh(); track(el, ctx); return el;
}

// The classes on a schedule, in one table. On a phone each class becomes a small card (css/views/next.css).
export function classTable(list, { D, store, tones, onRemove, label = 'My classes' }) {
  wantSizes(); const td = (name, ...v) => h('td', { role: 'cell', 'data-label': name }, ...v), dash = () => h('span.muted', 'Not stated');
  const head = ['Class', 'Professor', 'Meets', 'Units', 'Exam or paper', 'Honors limit', 'Enrolled'];
  return h('table.classes', { role: 'table', 'aria-label': label },
    h('thead', { role: 'rowgroup' }, h('tr', { role: 'row' }, head.map((x) => h('th', { role: 'columnheader', scope: 'col' }, x)), onRemove && h('td', { role: 'cell' }))),
    h('tbody', { role: 'rowgroup' }, list.map((o) => { const l = honorsWords(o);
      return h('tr', { role: 'row' },
        h('th', { role: 'rowheader', scope: 'row' }, tones && h('i.classes-dot.week-t' + tones.get(o.g)), h('button.offer-title', { type: 'button', 'data-f': 'o' + o.crn, onClick: () => openOffering(o, { D, store }) }, o.title)),
        td('Professor', o.prof.join(', ') || 'Not posted'), td('Meets', o.m.length ? meets(o.m).split('; ').map((x) => { const [, d, t] = /^(.*?) (\d.*)$/.exec(x); return h('span.classes-when', h('span', d), ' ', h('span', t)); }) : 'No set time'), td('Units', o.u2 ? `${o.u} to ${o.u2}` : String(o.u)), td('Exam or paper', workOf(o) || dash()), td('Honors limit', l === 'Not stated' ? dash() : l),
        td('Enrolled', sizeText(o, D, '') || dash()),
        onRemove && h('td.classes-x', { role: 'cell' }, h('button.btn.icon-btn', { type: 'button', 'data-f': 'rm' + o.crn, 'aria-label': 'Remove ' + nameOf(o, D), onClick: () => onRemove(o) }, icon('x'))));
    })));
}
// Exams in the order they happen. Exams with no date yet come last and say so.
export function examList(list) {
  const dated = list.filter((o) => o.ex).sort((a, b) => a.ex.s.localeCompare(b.ex.s) || (a.ex.at ?? 1e4) - (b.ex.at ?? 1e4)), undated = list.filter((o) => !o.ex && (o.exu || /^Exam/.test(o.ev ?? '')));
  if (!dated.length && !undated.length) return null;
  return h('ul.exams', [...dated, ...undated].map((o) => h('li', h('span' + (o.ex ? '' : '.muted'), examWhen(o)), h('span', o.title, o.ex?.e && h('span.muted', ', you choose the day')))));
}
const SHORT = { month: 'short', day: 'numeric' };
const examWhen = ({ ex: e }) => (!e ? 'Date not posted yet' : e.e ? `${date(e.s, SHORT)} to ${date(e.e, SHORT)}` : `${date(e.s)}${e.at >= 360 ? `, ${time(e.at)}` : ''}`);

// What else to know about an exam, in plain words. The catalog's own labels ("Scheduled EBB Blocked") explain nothing.
const examHow = (o) => [/self/i.test(o.ex?.d ?? o.exu ?? '') && 'You choose the day', /remote/i.test(o.ex?.d ?? '') && 'Taken remotely', /oral/i.test(o.ex?.d ?? o.exu ?? '') && 'Oral exam'].filter(Boolean).join('. ');

export function openOffering(o, ctx) {
  const { D, store } = ctx, g = D.group.get(o.g), next = o.t === D.next; let unsub = () => {}, timer, evals = null; wantSizes();
  return dialog(o.title, (close) => {
    const desc = h('div.offer-desc', h('p.muted', 'Loading the description…'));
    const load = () => loadDesc(o.t).then((m) => {
      if (next) { texts = m; paint(); }
      if (!m[o.crn]) return mountIn(desc, h('p.muted', 'No description is posted.'));
      const text = h('div.offer-clip', descNode(m[o.crn])), all = h('button.btn.link', { type: 'button', onClick: () => { text.classList.remove('offer-clip'); all.remove(); } }, 'Read the full description');
      mountIn(desc, text, all); requestAnimationFrame(() => { if (text.scrollHeight < text.clientHeight + 40) all.click(); }); // a long one must not push the note out of reach
    })
      .catch(() => mountIn(desc, h('p', 'The description did not load. ', h('button.btn.link', { type: 'button', onClick: load }, 'Try again'))));
    const add = next && h('button.btn.offer-main', { type: 'button', onClick: () => toggle(o, ctx) }), notes = h('ul.offer-notes'), facts = h('dl.offer-facts');
    const fact = (k, ...v) => h('div', h('dt', k), h('dd', ...v));
    const paint = () => {
      if (add) paintAdd(add, o, store, nameOf(o, D), true);
      const pair = next ? missingPair(o, [...picksIn(o, D, store), o], D) : [], size = sizeOf(o, D), last = next && lastSize(o, D), limit = honorsWords(o, size), badge = evals?.evalBadge(o), counts = (o.req ?? []).filter((r) => REQ[r] && !['nodrop', 'first', 'rg', 'remote'].includes(r)).map((r) => REQ[r]);
      const list = [...notesOf(o, ctx, true), ...(pair.length ? [{ soft: true, text: `Taken together with ${pairText(pair)}` }] : [])];
      notes.hidden = !list.length; mountIn(notes, list.map((n) => h('li' + (n.soft ? '' : '.is-warn'), n.text + '.')));
      mountIn(facts, fact('Professor', profLinks(o, D)), fact('Meets', meets(o.m)), size?.n != null ? fact('Enrolled', `${size.n} in ${termLabel(o.t)}`) : last && fact('Enrolled', sizeText(o, D, '')),
        fact('Seats', size?.cap ? String(size.cap) : 'Not stated'), fact('Units', units(o)), fact('Exam or paper', workOf(o) || (o.ex || o.exu ? 'Exam' : 'Not stated'), (o.ex || o.exu) && h('span.offer-why', [examWhen(o), examHow(o)].filter(Boolean).join('. '))),
        fact('Enrollment type', [o.en === 'clinic' ? (next ? howIn(texts?.[o.crn]) : ENROLL.clinic) : ENROLL[o.en] ?? o.en, o.wl && 'waitlist open', o.hid && 'not shown in bidding'].filter(Boolean).join(', ')),
        fact('Honors limit', limit, limit === 'Usually none' && h('span.offer-why', 'The professor decides.')), counts.length > 0 && fact('Counts toward', counts.join(', ')), badge && fact('Evaluations', badge));
    };
    import('./evals.js').then((m) => { evals = m; paint(); }).catch(() => {});
    paint(); load(); unsub = store.subscribe((_, w) => { if (w !== 'note') paint(); }); addEventListener('sizes-changed', paint);
    const save = () => { clearTimeout(timer); if (note.value.trim() !== (store.get().notes[o.g] ?? '').trim()) store.setNote(o.g, note.value); };
    const note = h('textarea.input', { id: 'offer-note', rows: 2, value: store.get().notes[o.g] ?? '', onInput: () => { clearTimeout(timer); timer = setTimeout(save, 500); }, onBlur: save });
    const past = h('section', { hidden: true });
    if (g) import('./history.js').then((m) => { const t = m.historyTable(o.g, { D, current: o }); if (t) { mountIn(past, h('h3', 'Every time it was offered'), t); past.hidden = false; } }).catch(() => {});
    const body = h('div.offer-full', notes, facts, past, h('section', h('h3', 'Description'), desc),
      h('section', h('h3', h('label', { for: 'offer-note' }, 'My note')), note, h('p.muted.small', 'Only you can see this. It stays in this browser.')),
      h('div.offer-foot', add, h('a.btn.link', { href: catalogURL(o), target: '_blank', rel: 'noopener' }, 'Open in YLS:Courses'), g && h('a.btn.link', { href: '#/course/' + encodeURIComponent(o.g) }, 'Course page')));
    body.addEventListener('click', (e) => { if (e.target.closest('a[href^="#"]')) { save(); close(); } });
    queueMicrotask(() => body.closest('dialog')?.addEventListener('close', () => { save(); unsub(); removeEventListener('sizes-changed', paint); }));
    return body;
  }, { wide: true });
}
