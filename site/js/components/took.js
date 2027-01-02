// "What did you take": every class that was really offered in a finished term. One click, or Enter after a few letters,
// records it with its professor and units. Loaded when first opened from views/plan.js.
import { h, icon, mountIn, announce } from '../lib/dom.js';
import { termLabel } from '../lib/format.js';
import * as P from '../lib/planops.js';
import * as N from '../lib/nextterm.js';
import { loadSizes, sizeOf, sized } from '../lib/sizes.js';

const btn = (cls, text, onClick, props) => h('button.btn' + cls, { type: 'button', onClick, ...props }, text);
const count = (n, one) => `${n} ${n === 1 ? one : one + 's'}`;

/** What stands on top of the list: {top, heading}. The classes most students of that year take come first: Criminal Law for a first-year spring, then by how many enrolled.
 *  Without the class sizes of that term nobody knows which were large or common (most have 150 seats), so only Criminal Law leads, and the list has no headings. pool: the classes of the term. */
export function usual(term, { D, state, pool }) {
  const { start } = state.profile, firstTerm = term === start && !P.isTransfer(state), spring1 = !firstTerm && !!start && P.addTerms(start, 1) === term && !P.isTransfer(state), known = sized(term);
  const seen = new Set(), had = P.takenMap(state, D), size = (o) => sizeOf(o, D)?.n ?? 0, crim = (o) => +(spring1 && /^criminal law and administration/i.test(o.title));
  const top = pool.filter((o) => (known ? size(o) >= 25 : crim(o)) && !P.NARROW.test(o.title) && (firstTerm || !P.requiredOf(start).some((r) => r.startsWith(o.g))) && !(had.has(o.g) && had.get(o.g) < term) && o.req.includes('first') === firstTerm).sort((a, b) => crim(b) - crim(a) || size(b) - size(a)).filter((o) => crim(o) || (!seen.has(o.g) && seen.add(o.g))).slice(0, 12);
  return { top, heading: !known || !top.length ? '' : spring1 ? 'Common in the first-year spring' : 'Largest classes that term' };
}

export function openTook(term, { D, store, search, open, list, who, say, sayHits, missing, addFirst, firstText, openCustom, secText, dates, after, note, reopen }) {
  const sectionSelect = (term, g, crn, onPick, props) => h('select.input.plan-sec', { ...props, onChange: (ev) => onPick(ev.target.value) }, h('option', { value: '' }, term < D.next ? 'Choose your professor' : 'Choose a section'), P.sections(g, term, D).map((s) => h('option', { value: s.crn, selected: s.crn === crn }, secText(s))));
  const now = P.isRunning(term, D), firstTerm = term === store.get().profile.start && !P.isTransfer(store.get());
  const name = termLabel(term), pool = [...D.byTerm.get(term)].filter((o) => D.group.has(o.g)).sort((a, b) => a.title.localeCompare(b.title) || (a.prof[0] ?? '').localeCompare(b.prof[0] ?? '')), hadNone = !list(term).length;
  const mine = h('ul.plan-mine'), ul = h('ul.plan-pick'), more = h('div'), total = h('strong', { role: 'status' }), req = h('div'), totals = h('span', ' or ', btn('.link', 'enter unit totals only', () => { close(); dates(); })), instead = h('p.muted.small.plan-instead', btn('.link', 'Paste a list or transcript', pasteIt), totals); let shown = 40, hits = pool, close, common = 0;
  let { top, heading } = usual(term, { D, state: store.get(), pool });
  loadSizes().then(() => { ({ top, heading } = usual(term, { D, state: store.get(), pool })); if (ul.isConnected && !q.value.trim()) draw(); });
  async function pasteIt() {
    const { openPaste } = await import('./paste.js'), past = store.termsOf().filter((t) => t < D.next && D.term.has(t) && !P.isAway(store.get(), t)); close();
    openPaste({ term, terms: past, D, store, search, open, secText, back: reopen });
  }
  const at = (o) => list(term).findIndex((e) => e.g === o.g && P.offeringOf(e, term, D)?.crn === o.crn), edit = (fn) => { store.update('plan', (s) => N.edit(s, term, D, fn)); draw(); };
  const drop = (is) => edit((l) => { const i = l.findIndex(is); if (i >= 0) l.splice(i, 1); }); // by what it is: another tab may have changed the list
  const q = h('input.input', { type: 'search', placeholder: matchMedia('(pointer:coarse)').matches ? 'Search by class or professor' : 'Type a class or professor, then Enter', 'aria-label': `Search classes offered in ${name}`, autocomplete: 'off', autofocus: true, onInput: () => { shown = 40; draw(); sayHits(q, hits.length); }, onKeydown: (e) => { if (e.key !== 'Enter') return; e.preventDefault(); const o = q.value.trim() && hits[0]; if (!o) return; if (at(o) < 0) return add(o, true); q.value = ''; shown = 40; draw(); announce(`${o.title} is already on the list.`); },
    onClick: () => { if (used) q.select(); used = false; } }); let used = false; // used: what stands in the box has found its class, so typing starts the next one
  function add(o, typing) { used = !typing; // another section of a class already listed takes its place. typing: Enter in the search, which is then ready for the next class. After a press the rows stay where they are
    const box = ul.closest('dialog'), was = ul.offsetTop; if (typing) { q.value = ''; shown = 40; } edit((l) => { const e = l.find((x) => x.g === o.g); e ? (e.crn = o.crn) : l.push({ g: o.g, crn: o.crn }); }); announce(`Added ${o.title}.`);
    if (!typing) box.scrollTop += ul.offsetTop - was; // the list above grew: the next button stays under the finger
    (typing ? q : [...ul.querySelectorAll('li:not(.plan-sep)')][hits.indexOf(o)]?.querySelector('button') ?? q).focus({ preventScroll: true }); // on a phone a tap must not open the keyboard
  }
  const twin = (o) => P.sections(o.g, term, D).filter((x) => x.prof.join() === o.prof.join()).length > 1 && !/(Group|Section) \w+$/.test(o.title) && `Section ${o.sec}`;
  function row(o) {
    const on = at(o) >= 0;
    return h('li', h('div.grow', h('strong', o.title), h('span.muted.small', [o.prof.join(', ') || 'Professor not posted', twin(o), P.rangeText(o.u, o.u2 ?? o.u)].filter(Boolean).join(' · '))),
      btn(on ? '.plan-added' : '', on ? [icon('check'), 'Added'] : 'Add', () => { if (!on) add(o); }, { 'aria-disabled': on ? 'true' : null, 'aria-label': `${on ? 'Added' : 'Add'} ${o.title}, ${o.prof.join(', ')}` }));
  }
  function taken(e, i) {
    const t = P.titleOf(e, D), u = P.unitsOf(e, term, D), many = e.g && P.sections(e.g, term, D).length > 1, o = P.offeringOf(e, term, D), same = (x) => !!x && x.g === e.g && x.custom === e.custom, save = (fn, k) => { edit((l) => { const x = same(l[i]) ? l[i] : l.find(same); if (x) fn(x); }); (mine.children[i]?.querySelector(k) ?? q).focus(); };
    return h('li', h('div.grow', h('strong', t), many ? sectionSelect(term, e.g, e.crn, (crn) => save((x) => { crn ? (x.crn = crn) : delete x.crn; }, '.plan-sec'), { 'aria-label': 'Your professor for ' + t }) : h('span.muted.small', o ? o.prof.join(', ') : who(e, term))),
      e.g && u.lo !== u.hi ? h('select.input.plan-units', { 'aria-label': `Units for ${t}`, onChange: (ev) => save((x) => { ev.target.value ? (x.u = +ev.target.value) : delete x.u; }, '.plan-units') }, h('option', { value: '' }, 'Units?'), Array.from({ length: Math.floor(u.hi - u.lo) + 1 }, (_, k) => u.lo + k).map((n) => h('option', { value: String(n), selected: e.u === n }, count(n, 'unit')))) : h('span.small', P.rangeText(u.v)),
      btn('.icon-btn', icon('x'), () => { drop(same); (mine.querySelectorAll('.icon-btn')[Math.min(i, list(term).length - 1)] ?? q).focus(); }, { 'aria-label': `Remove ${t}` }), P.partners(e, term, D, list(term)).map((o) => btn('.link.plan-pair-add', [icon('plus'), `Add ${o.title}, ${P.rangeText(o.u, o.u2 ?? o.u)}`], () => add(o))));
  }
  function draw() {
    const l = list(term), text = q.value.trim(); hits = text ? (search.offerings(term, text) ?? []).filter((o) => D.group.has(o.g)) : [...top, ...pool.filter((o) => !top.includes(o))]; common = text || !heading ? 0 : top.length;
    mountIn(mine, l.length ? l.map(taken) : h('li.muted', 'Nothing yet. Add your classes from the list.')); say(total, P.rangeText(P.totalUnits(l, term, D), P.maxUnits(l, term, D)));
    mountIn(req, missing(term).length > 0 && btn('', firstText(term), () => { addFirst(term); draw(); q.focus(); })); totals.hidden = !hadNone || firstTerm || l.length > 0;
    ul.replaceChildren(...hits.slice(0, shown).map(row)); if (text) ul.children[0]?.classList.add('is-enter'); // what Enter adds
    if (common) { ul.children[common]?.before(h('li.plan-sep', h('h3', 'All other classes'))); ul.prepend(h('li.plan-sep', h('h3', heading))); } if (!hits.length) ul.append(h('li.plan-none', `No class in ${name} matches. Try fewer letters.`));
    mountIn(more, hits.length > shown && btn('', `Show all ${hits.length} classes`, () => { const was = ul.children.length; shown = hits.length; draw(); (ul.children[was]?.querySelector('button') ?? q).focus(); }), btn('.link', 'Add research, a journal or other work', () => { close(); openCustom(term); }));
  }
  draw();
  close = open(now ? `What are you taking in ${name}?` : `What did you take in ${name}?`, h('div.plan-took', note && h('p.plan-took-note', note), h('section.plan-record', { 'aria-label': `Your ${name} classes` }, h('header', h('h3', 'Your classes'), total), req, mine), h('section.stack', { 'aria-label': `All ${name} classes` }, q, instead, ul, more), h('div.plan-pickfoot', h('span.grow'), btn(after ? '' : '.primary', 'Done', () => close()), after && btn('.primary', `Next term: ${termLabel(after.term)}`, () => { close(); after.go(); }))), { wide: true });
}
