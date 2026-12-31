// One offering as a list row (offeringRow) and as a full dialog (openOffering). Used by every view that lists courses.
import { h, icon, toast, dialog, mountIn, announce } from '../lib/dom.js';
import { meets, units, exam, time, DAYS, termLabel, catalogURL, ENROLL, REQ, GRADE } from '../lib/format.js';
import { loadDesc } from '../lib/data.js';
import { descNode } from '../lib/desc.js';
import { honorsStatus } from '../lib/honors.js';
import { isBlackLetter } from '../lib/blackletter.js';
import { clashesWith } from '../lib/schedule.js';
import { evalsLoaded } from '../lib/evals.js';
import { evalBadge } from './evals.js';
import { interestPicker } from './interest.js';
import { missingPre, missingPair, repeatOf } from '../lib/relations.js';
import { isAway } from '../lib/planops.js';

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
const FILLS = [['pr', 'professional responsibility'], ['exp', 'experiential'], ['ccc', 'cross-cultural'], ['crim', 'criminal law']];
const fillsOf = (o) => { const t = FILLS.filter(([k]) => o.req?.includes(k)).map(([, l]) => l).join(', '); return t && t[0].toUpperCase() + t.slice(1); };
const honorsTag = (o) => { const hs = honorsStatus(o); return hs.k !== 'unknown' && h('span.tag' + (hs.k === 'cap' ? '' : '.ok'), { title: hs.long }, hs.short); };
// Rows show at most three tags: what the work is, whether Honors are capped, and the requirement it fills.
const rowTags = (o) => { const w = workOf(o), f = fillsOf(o); return [w && h('span.tag', w), honorsTag(o), f && h('span.tag', f)]; };
function allTags(o, { D, store }) {
  const g = D.group.get(o.g), bl = g && isBlackLetter(g, store.get());
  return [o.ev && !/^not applicable$/i.test(o.ev) && h('span.tag', workOf(o)), honorsTag(o), ...(o.req ?? []).filter((r) => REQ[r]).map((r) => h('span.tag', REQ[r])),
    bl?.v && h('span.tag.guess', { title: (bl.userSet ? 'You marked this as black letter.' : 'Our estimate, not a YLS category. ' + (bl.why ?? '')).trim() }, bl.userSet ? 'Black letter (yours)' : 'Black letter (estimate)'), evalBadge(o)];
}
export const preText = (o, l, D) => `Usually needs ${(D.group.get(o.g)?.preAny ? l.map((g) => g.title).join(' or ') : andList(l.map((g) => g.title)))} first`;
const pairText = (l) => (l.length === 1 ? l[0].title : `one of its ${l.length} matching sections`);
// Adds the other half of a clinic. When several sections would do, the student chooses one.
export function addPair(o, pair, { D, store }) {
  const add = (x) => { if (!store.picksOf(x.t).includes(x.crn)) store.togglePick(x.t, x.crn); announce(`Added ${x.title}.`); };
  if (pair.length === 1) return add(pair[0]);
  dialog('Choose the matching section', (close) => h('div.stack', h('p', `${o.title} is taken together with one of these.`),
    h('ul.offer-pairs', pair.map((x) => h('li', h('div.grow', h('strong', x.title), h('p.muted.small', `${x.prof.join(', ') || 'Professor not posted'}. ${meets(x.m)} · ${units(x)}`)),
      h('button.btn', { type: 'button', 'aria-label': `Add ${nameOf(x, D)}`, onClick: () => { close(); add(x); } }, icon('plus'), 'Add'))))));
}
function notesOf(o, { D, store }) {
  if (o.t !== D.next) return [];
  const s = store.get(), mine = picksIn(o, D, store).filter((x) => x.id !== o.id), c = clashesWith(o, mine), twin = mine.find((x) => x.g === o.g), was = repeatOf(o, s, D), pre = was ? [] : missingPre(o, s, D);
  return [
    was && { k: 'taken', warn: true, text: `Taken in ${termLabel(was)}` },
    c.length > 0 && { k: 'clash', warn: true, text: `Clashes with ${andList(c.map((x) => x.title))}` },
    twin && { k: 'twin', warn: true, text: 'You already picked another section of this course' },
    pre.length > 0 && { k: 'pre', text: preText(o, pre, D) },
    o.req.includes('nodrop') && { k: 'nodrop', text: 'No-drop policy' },
  ].filter(Boolean);
}
const noteNodes = (notes) => notes.map((n) => h('p.offer-note' + (n.warn ? '.is-warn' : ''), n.warn && icon('warn'), h('span', n.text)));
// Is the coming term one the student will actually be enrolled for? -> null or a sentence.
export function notEnrolled({ D, store }) {
  const s = store.get(), { start, grad } = s.profile, t = D.next, l = termLabel(t);
  if (start && start > t) return `You start in ${termLabel(start)}, after this term. You can look around, but courses you add for ${l} will not count toward your degree.`;
  if (grad && grad < t) return `Your graduation term is ${termLabel(grad)}, before this term. Courses you add for ${l} will not count toward your degree.`;
  if (isAway(s, t)) return `You marked ${l} as a term away. Courses you add here will not count toward your degree.`;
  return null;
}

// Rows keep themselves current: one store subscription refreshes every row still in memory.
const live = new Set(); let subscribed = false;
const refreshAll = () => { for (const r of live) { const el = r.deref(); el ? el.refresh() : live.delete(r); } };
function track(el, store) { live.add(new WeakRef(el)); if (!subscribed) { subscribed = true; store.subscribe((_, what) => { if (what !== 'filters' && what !== 'note') refreshAll(); }); } }

function toggle(o, ctx) {
  const { D, store, onChange } = ctx, had = store.picksOf(o.t).includes(o.crn), name = schedName(store, o.t), before = had ? [] : notesOf(o, ctx);
  const pair = had ? [] : missingPair(o, [...picksIn(o, D, store), o], D);
  const undo = store.togglePick(o.t, o.crn);
  if (had) toast(`${o.title} removed from schedule ${name}`, { label: 'Undo', onClick: undo });
  else {
    const has = (k) => before.find((n) => n.k === k)?.text, clash = has('clash'), away = notEnrolled(ctx);
    const said = [`Added ${o.title}.`, has('taken') && `You took it in ${has('taken').slice(9)}.`, clash && `It clashes ${clash.slice(8)}.`, has('twin') && `${has('twin')}.`, has('pre') && `It usually needs ${has('pre').slice(14)}.`, away && 'It will not count toward your degree.', pair.length > 0 && `It is taken together with ${pairText(pair)}.`].filter(Boolean).join(' ');
    // A toast speaks for itself, so it is used only when there is something to decide.
    if (pair.length) toast(said, { label: pair.length === 1 ? 'Add both' : 'Choose', onClick: () => addPair(o, pair, ctx) });
    else if (has('taken') || has('pre') || away) toast(said, { label: 'Undo', onClick: undo }); else announce(said);
  }
  onChange?.(o, !had);
}
function paintAdd(btn, o, store, name) {
  const on = store.picksOf(o.t).includes(o.crn), n = schedName(store, o.t);
  btn.setAttribute('aria-pressed', on); btn.setAttribute('aria-label', on ? `Added: remove ${name} from schedule ${n}` : `Add ${name} to schedule ${n}`);
  mountIn(btn, icon(on ? 'check' : 'plus'), on ? 'Added' : 'Add');
}

export function offeringRow(o, ctx) {
  const { D, store } = ctx, next = o.t === D.next, secs = D.byTerm.get(o.t).filter((x) => x.g === o.g).map((x) => x.sec), multi = secs.length > 1 && new Set(secs).size === secs.length, name = nameOf(o, D);
  const btn = next && h('button.btn.offer-add', { type: 'button', onClick: () => toggle(o, ctx) });
  const tags = h('div.offer-tags', rowTags(o)), notes = h('div.offer-notes'), rating = h('span.offer-eval');
  const el = h('article.offer', { 'data-id': o.id },
    h('div.offer-main',
      h('h3', h('button.offer-title', { type: 'button', onClick: () => openOffering(o, ctx) }, o.title), multi && h('span.offer-sec', ` Section ${o.sec}`)),
      h('p.offer-prof', profLinks(o, D), rating),
      h('p.offer-when', `${next ? '' : termLabel(o.t) + ' · '}${meets(o.m)} · ${units(o)}`),
      notes, tags),
    h('div.offer-side', btn, interestPicker(o.g, { store, compact: true, title: name })));
  let was;
  el.refresh = () => {
    const list = notesOf(o, ctx), on = store.picksOf(o.t).includes(o.crn);
    const now = [on, schedName(store, o.t), ...list.map((n) => n.text), evalsLoaded()].join('|'); if (now === was) return; was = now;
    if (btn) paintAdd(btn, o, store, name);
    el.classList.toggle('is-in', on); mountIn(notes, noteNodes(list)); mountIn(rating, evalBadge(o));
  };
  el.refresh(); track(el, store); return el;
}

const fact = (k, ...v) => [h('dt', k), h('dd', ...v)];
export function openOffering(o, ctx) {
  const { D, store } = ctx, g = D.group.get(o.g), hs = honorsStatus(o), next = o.t === D.next; let unsub = () => {}, timer;
  const close = dialog(o.title, (close) => {
    const desc = h('div.offer-desc', h('p.muted', 'Loading the description…'));
    const load = () => loadDesc(o.t).then((m) => mountIn(desc, m[o.crn] ? descNode(m[o.crn]) : h('p.muted', 'No description is posted.')))
      .catch(() => mountIn(desc, h('p', 'The description did not load. ', h('button.btn.link', { type: 'button', onClick: load }, 'Try again'))));
    load();
    const add = next && h('button.btn.primary', { type: 'button', onClick: () => toggle(o, ctx) }), notes = h('div.offer-notes'), tags = h('div.offer-tags');
    const paint = () => { if (add) paintAdd(add, o, store, nameOf(o, D)); const pair = next ? missingPair(o, [...picksIn(o, D, store), o], D) : [];
      mountIn(notes, noteNodes([...notesOf(o, ctx), ...(pair.length ? [{ text: `Taken together with ${pairText(pair)}` }] : [])])); mountIn(tags, allTags(o, ctx)); };
    paint(); unsub = store.subscribe((_, w) => { if (w !== 'note') paint(); });
    const save = () => { clearTimeout(timer); if (note.value.trim() !== (store.get().notes[o.g] ?? '').trim()) store.setNote(o.g, note.value); };
    const note = h('textarea.input', { id: 'offer-note', rows: 3, value: store.get().notes[o.g] ?? '', onInput: () => { clearTimeout(timer); timer = setTimeout(save, 500); }, onBlur: save });
    const past = [...(g?.off ?? [])].reverse(), terms = [...new Set(past.map((x) => x.t))];
    const body = h('div.offer-full',
      h('p.offer-prof', profLinks(o, D)), tags, notes,
      h('div.row', add, g && interestPicker(o.g, { store })),
      h('dl.offer-facts',
        fact('Term', termLabel(o.t)), fact('Meets', meets(o.m)), fact('Units', units(o)), fact('Enrollment', [ENROLL[o.en] ?? o.en, o.wl && 'Waitlist open', o.hid && 'Not shown in bidding'].filter(Boolean).join('. ')),
        o.cap && fact('Seats', o.cap), fact('Grading', GRADE[o.gm] ?? 'Not posted'), fact('Honors limit', hs.long),
        fact('Work', o.ev || 'Exam or paper not posted'), (o.ex || o.exu) && fact('Exam', exam(o)), fact('Course number', `LAW ${o.num}, section ${o.sec}, CRN ${o.crn}`)),
      h('h3', 'Description'), desc,
      h('h3', 'When it was listed and who taught it'),
      terms.length > 1 ? h('ul.offer-hist', terms.map((t) => h('li', h('span', termLabel(t)), h('span', past.filter((x) => x.t === t).flatMap((x, i) => [i ? '; ' : null, ...profLinks(x, D)]))))) : h('p.muted', `This is its only listing since ${D.terms.map((t) => t.code).sort().map(termLabel)[0]}.`),
      h('h3', h('label', { for: 'offer-note' }, 'My note')), note, h('p.muted.small', 'Notes stay in this browser and follow the course from term to term.'),
      h('div.row', h('a.btn', { href: catalogURL(o), target: '_blank', rel: 'noopener' }, icon('link'), 'Open in YLS:Courses'), g && h('a.btn', { href: '#/course/' + encodeURIComponent(o.g) }, 'Full course history')));
    body.addEventListener('click', (e) => { if (e.target.closest('a[href^="#"]')) { save(); close(); } });
    queueMicrotask(() => body.closest('dialog')?.addEventListener('close', () => { save(); unsub(); }));
    return body;
  }, { wide: true });
  return close;
}
