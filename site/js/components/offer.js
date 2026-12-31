// One offering as a list row (offeringRow) and as a full dialog (openOffering). Used by every view that lists courses.
import { h, icon, toast, dialog, mountIn } from '../lib/dom.js';
import { meets, units, exam, termLabel, catalogURL, ENROLL, REQ, GRADE } from '../lib/format.js';
import { loadDesc } from '../lib/data.js';
import { descNode } from '../lib/desc.js';
import { honorsStatus } from '../lib/honors.js';
import { isBlackLetter } from '../lib/blackletter.js';
import { clashesWith } from '../lib/schedule.js';
import { evalsLoaded } from '../lib/evals.js';
import { evalBadge } from './evals.js';
import { interestPicker } from './interest.js';

const slugs = new WeakMap(); // D -> Map(name -> prof id)
const slugOf = (D, name) => { let m = slugs.get(D); if (!m) slugs.set(D, (m = new Map(D.profs.map((p) => [p.name, p.id])))); return m.get(name); };
export function profLinks(o, D) {
  if (!o.prof.length) return ['Professor not posted'];
  return o.prof.flatMap((n, i) => { const id = slugOf(D, n); return [i ? ', ' : null, id ? h('a', { href: '#/prof/' + encodeURIComponent(id) }, n) : n]; });
}
const picksIn = (o, D, store) => store.picksOf(o.t).map((c) => D.offering.get(o.t + '-' + c)).filter(Boolean);
const schedName = (store, t) => { const s = store.schedOf(t); return s.list[s.active]?.name ?? 'A'; };
const names = (l) => l.map((x) => x.title).join(' and ');

function tagsOf(o, { D, store }) {
  const hs = honorsStatus(o), g = D.group.get(o.g), bl = g && isBlackLetter(g, store.get());
  return [
    o.ev && !/^not applicable$/i.test(o.ev) && h('span.tag', o.ev),
    hs.k !== 'unknown' && h('span.tag' + (hs.k === 'cap' ? '' : '.ok'), { title: hs.long }, hs.short),
    ...(o.req ?? []).filter((r) => REQ[r]).map((r) => h('span.tag', REQ[r])),
    bl?.v && h('span.tag.guess', { title: (bl.userSet ? 'You marked this as black letter.' : 'Our estimate, not a YLS category. ' + (bl.why ?? '')).trim() }, bl.userSet ? 'Black letter (yours)' : 'Black letter (estimate)'),
    evalBadge(o),
  ];
}

// Rows keep themselves current: one store subscription refreshes every row still in memory.
const live = new Set(); let subscribed = false;
const refreshAll = () => { for (const r of live) { const el = r.deref(); el ? el.refresh() : live.delete(r); } };
function track(el, store) { live.add(new WeakRef(el)); if (!subscribed) { subscribed = true; store.subscribe((_, what) => { if (what !== 'filters' && what !== 'note') refreshAll(); }); } }

function toggle(o, { D, store, onChange }) {
  const had = store.picksOf(o.t).includes(o.crn), name = schedName(store, o.t);
  const undo = store.togglePick(o.t, o.crn);
  if (had) toast(`${o.title} removed from schedule ${name}`, { label: 'Undo', onClick: undo });
  onChange?.(o, !had);
}
function paintAdd(btn, o, store) {
  const on = store.picksOf(o.t).includes(o.crn), n = schedName(store, o.t);
  btn.setAttribute('aria-pressed', on); btn.setAttribute('aria-label', on ? `Added: remove ${o.title} from schedule ${n}` : `Add ${o.title} to schedule ${n}`);
  mountIn(btn, icon(on ? 'check' : 'plus'), on ? 'Added' : 'Add');
}
function clashText(o, { D, store }) {
  if (o.t !== D.next) return '';
  const mine = picksIn(o, D, store).filter((x) => x.id !== o.id), c = clashesWith(o, mine), twin = mine.find((x) => x.g === o.g);
  return [c.length && `Clashes with ${names(c)}`, twin && 'You already picked another section of this course'].filter(Boolean).join('. ');
}

export function offeringRow(o, ctx) {
  const { D, store } = ctx, next = o.t === D.next, multi = D.byTerm.get(o.t).filter((x) => x.g === o.g).length > 1;
  const btn = next && h('button.btn.offer-add', { type: 'button', onClick: () => toggle(o, ctx) });
  const tags = h('div.offer-tags'), clash = h('p.offer-clash', { hidden: true }), pick = h('div.offer-interest', interestPicker(o.g, { store }));
  const el = h('article.offer', { 'data-id': o.id },
    h('div.offer-main',
      h('h3', h('button.offer-title', { type: 'button', onClick: () => openOffering(o, ctx) }, o.title), multi && h('span.offer-sec', ` Section ${o.sec}`)),
      h('p.offer-prof', profLinks(o, D)),
      h('p.offer-when', h('span', !next && termLabel(o.t) + ' · ', meets(o.m)), h('span', units(o)), h('span', ENROLL[o.en] ?? o.en)),
      clash, tags),
    h('div.offer-side', btn, pick));
  let was;
  el.refresh = () => {
    const s = store.get(), text = clashText(o, ctx), on = store.picksOf(o.t).includes(o.crn);
    const now = [on, schedName(store, o.t), text, evalsLoaded(), s.prefs.blackletter?.[o.g]].join('|'); if (now === was) return; was = now;
    if (btn) paintAdd(btn, o, store);
    el.classList.toggle('is-in', on); clash.hidden = !text; mountIn(clash, text && icon('warn'), text && h('span', text)); mountIn(tags, tagsOf(o, ctx));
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
    const add = next && h('button.btn.primary', { type: 'button', onClick: () => toggle(o, ctx) }), clash = h('p.offer-clash'), tags = h('div.offer-tags');
    const paint = () => { if (add) paintAdd(add, o, store); const t = clashText(o, ctx); clash.hidden = !t; mountIn(clash, t && icon('warn'), t && h('span', t)); mountIn(tags, tagsOf(o, ctx)); };
    paint(); unsub = store.subscribe((_, w) => { if (w !== 'note') paint(); });
    const save = () => { clearTimeout(timer); if (note.value.trim() !== (store.get().notes[o.g] ?? '').trim()) store.setNote(o.g, note.value); };
    const note = h('textarea.input', { id: 'offer-note', rows: 3, value: store.get().notes[o.g] ?? '', onInput: () => { clearTimeout(timer); timer = setTimeout(save, 500); }, onBlur: save });
    const past = [...(g?.off ?? [])].reverse(), terms = [...new Set(past.map((x) => x.t))];
    const body = h('div.offer-full',
      h('p.offer-prof', profLinks(o, D)), tags, clash,
      h('div.row', add, g && interestPicker(o.g, { store })),
      h('dl.offer-facts',
        fact('Term', termLabel(o.t)), fact('Meets', meets(o.m)), fact('Units', units(o)), fact('Enrollment', [ENROLL[o.en] ?? o.en, o.wl && 'Waitlist open', o.hid && 'Not shown in bidding'].filter(Boolean).join('. ')),
        o.cap && fact('Seats', o.cap), fact('Grading', GRADE[o.gm] ?? 'Not posted'), fact('Honors limit', hs.long),
        fact('Work', o.ev || 'Exam or paper not posted'), o.ex && fact('Exam', exam(o)), fact('Course number', `LAW ${o.num}, section ${o.sec}, CRN ${o.crn}`)),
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
