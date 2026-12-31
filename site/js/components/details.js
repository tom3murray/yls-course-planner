// Everything about one offering, in a dialog. Opened through openOffering in offer.js.
import { h, dialog, mountIn } from '../lib/dom.js';
import { meets, units, termLabel, catalogURL, ENROLL, REQ, workWords } from '../lib/format.js';
import { loadDesc } from '../lib/data.js';
import { descNode } from '../lib/desc.js';
import { honorsWords, honorsStatus } from '../lib/honors.js';
import { sizeOf, lastSize, sizeWords } from '../lib/sizes.js';
import { missingPair } from '../lib/relations.js';
import { profLinks, picksIn, nameOf, wantSizes, sizeText, howIn, pairWord, notesOf, toggle, paintAdd, unitPick, examWhen } from './offer.js';

// What else to know about an exam, in plain words. The catalog's own labels ("Scheduled EBB Blocked") explain nothing.
const examHow = (o) => [/self/i.test(o.ex?.d ?? o.exu ?? '') && 'You choose the day', /remote/i.test(o.ex?.d ?? '') && 'Taken remotely', /oral/i.test(o.ex?.d ?? o.exu ?? '') && 'Oral exam'].filter(Boolean).join('. ');

export function openOffering(o, ctx) {
  const { D, store } = ctx, g = D.group.get(o.g), next = o.t === D.next; let unsub = () => {}, timer, evals = null, posted; wantSizes();
  return dialog(o.title, (close) => {
    const desc = h('div.offer-desc', h('p.muted', 'Loading the description…'));
    const load = () => loadDesc(o.t).then((m) => {
      if (next) { posted = m[o.crn]; paint(); }
      if (!m[o.crn]) return mountIn(desc, h('p.muted', 'No description is posted.'));
      const text = h('div.offer-clip', descNode(m[o.crn])), all = h('button.btn.link', { type: 'button', onClick: () => { text.classList.remove('offer-clip'); if (all === document.activeElement) { text.tabIndex = -1; text.focus({ preventScroll: true }); } all.remove(); } }, 'Read the full description');
      mountIn(desc, text, all); requestAnimationFrame(() => { if (text.scrollHeight < text.clientHeight + 40) all.click(); }); // a long one must not push the note out of reach
    })
      .catch(() => mountIn(desc, h('p', 'The description did not load. ', h('button.btn.link', { type: 'button', onClick: () => { desc.tabIndex = -1; desc.focus({ preventScroll: true }); load(); } }, 'Try again'))));
    const add = next && h('button.btn.offer-main', { type: 'button', onClick: () => { save(); close(); toggle(o, { ...ctx, said: true }); } }), notes = h('ul.offer-notes'), facts = h('dl.offer-facts');
    const fact = (k, ...v) => h('div', h('dt', k), h('dd', ...v)), more = (q, a) => h('details.offer-why', h('summary', q), a);
    const why = { // made once, so that one the student opened stays open
      open: more('What “Open” means', 'Anyone can ask for a seat, though the number of seats may be limited. These fill after permission classes and clinics.'),
      limited: more('What “Limited” means', 'Seats usually go to the students who ranked the class highest when they bid.'),
      permission: more('What “Permission” means', 'The instructor chooses who gets in, and may ask for extra materials.'),
      honors: more('What the limit means', 'When it applies, at most 40% of the class can get Honors, so a bigger class means more Honors grades.'),
    };
    const paint = () => {
      if (add) paintAdd(add, o, store, nameOf(o, D), true);
      const pair = next ? missingPair(o, [...picksIn(o, D, store), o], D) : [], size = sizeOf(o, D), last = next && lastSize(o, D), limit = honorsWords(o, size), badge = evals?.evalBadge(o), counts = (o.req ?? []).filter((r) => REQ[r] && !['nodrop', 'first', 'rg', 'remote'].includes(r)).map((r) => REQ[r]);
      const list = [...notesOf(o, ctx, true), ...(pair.length ? [{ soft: true, text: `Taken together with its ${pairWord(pair)}${pair.length === 1 ? `, ${pair[0].title}` : ''}` }] : [])];
      const used = facts.contains(document.activeElement) ? document.activeElement : null; // drawn again below, it keeps the focus
      notes.hidden = !list.length; mountIn(notes, list.map((n) => h('li' + (n.soft || n.k !== 'clash' ? '' : '.is-warn'), n.text + '.')));
      mountIn(facts, fact('Professor', profLinks(o, D)), fact('Meets', meets(o.m), next && o.m.length > 0 && picksIn(o, D, store).includes(o) && h('a.offer-why', { href: `#/next/at-${o.crn}` }, 'Find another class at this time')), size?.n != null ? fact('Enrolled', `${size.n} in ${termLabel(o.t)}`) : last && fact('Enrolled', sizeText(o, D, ''), last.newer && h('span.offer-why', `Most recently ${sizeWords(last.newer, '')}`)),
        fact('Seats', size?.cap ? String(size.cap) : 'Not stated'), fact('Units', next && o.u2 && store.picksOf(o.t).includes(o.crn) ? unitPick(o, ctx) : units(o)), fact('Exam or paper', workWords(o), (o.ex || o.exu) && h('span.offer-why', [examWhen(o), examHow(o)].filter(Boolean).join('. '))),
        fact('Enrollment type', [o.en === 'clinic' ? (next ? howIn(posted) : ENROLL.clinic) : ENROLL[o.en] ?? o.en, o.wl && 'waitlist open', o.hid && 'not shown in bidding'].filter(Boolean).join(', '), why[o.en]),
        fact('Honors limit', limit, limit === 'Usually none' && h('span.offer-why', honorsStatus(o, size).long), /^(40|U)/.test(limit) && why.honors), counts.length > 0 && fact('Counts toward', counts.join(', ')), badge && fact('Evaluations', badge));
      if (used) (used.isConnected ? used : [...facts.querySelectorAll(used.localName)].find((e) => e.textContent === used.textContent))?.focus({ preventScroll: true });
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
