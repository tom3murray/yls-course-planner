// "All of law school": every term from start to graduation, with the student's courses in each.
// Next semester's column shows the active schedule itself (lib/nextterm.js), so there is nothing to copy back and forth.
import { h, icon, toast, dialog, mountIn, announce } from '../lib/dom.js';
import { termLabel, seasonOf, meets, chance } from '../lib/format.js';
import * as P from '../lib/planops.js';
import * as N from '../lib/nextterm.js';
import { makeSearch } from '../lib/search.js';
import { teachers, likelyTeacher } from '../lib/profhist.js';
import { missingPre, missingPair, repeatOf } from '../lib/relations.js';
import { isBlackLetter, setBlackLetter } from '../lib/blackletter.js';
import { audit } from '../lib/requirements.js';
import { reqsPanel } from '../components/reqs.js';
import { openPlanBuilder } from '../components/suggest.js';
import { shareButton } from '../components/share.js';
import { evalBadge } from '../components/evals.js';
import { openDates, saveDates, classCards } from '../components/dates.js';

const btn = (cls, text, onClick, props) => h('button.btn' + cls, { type: 'button', onClick, ...props }, text);
const count = (n, one, many = one + 's') => `${n} ${n === 1 ? one : many}`;
const COUNTS = { saw: 'Supervised Analytic Writing (SAW)', sp: 'Substantial Paper', pr: 'Professional responsibility', exp: 'Experiential units' };
const COUNTS_SHORT = { saw: 'Counts as SAW', sp: 'Counts as Substantial Paper', pr: 'Counts as professional responsibility', exp: 'Counts as experiential' };

export function mount(el, { D, store }) {
  const page = h('div.page.plan'); el.append(page);
  const search = makeSearch(D);
  let drag = null, closeDlg = null, reqs = null; const opened = new Set(); // finished terms opened on a phone
  const S = () => store.get(), terms = () => store.termsOf(), list = (t) => N.entriesOf(S(), t, D), whole = () => N.whole(S(), terms(), D);
  const live = { ...store, get: whole }; // for parts that read state.plan: next semester filled in from the schedule
  const act = (msg, fn) => { const undo = store.update('plan', fn); if (msg) toast(msg, { label: 'Undo', onClick: undo }); return undo; };
  const open = (title, body, opt) => { closeDlg = dialog(title, body, opt); [...document.querySelectorAll('dialog')].at(-1).classList.add('plan-dlg'); return closeDlg; };
  const focusKey = (k) => { const x = k && [...page.querySelectorAll('[data-f]')].find((e) => e.dataset.f === k); x?.focus({ preventScroll: true }); if (x) x.scrollIntoView({ block: 'nearest' }); return !!x; };
  const bl = (e) => (e.g && D.group.has(e.g) ? isBlackLetter(D.group.get(e.g), S()) : null);
  const free = () => terms().filter((t) => !P.isAway(S(), t));

  // ---- changes to the board
  const dropIn = (term, entry) => (s) => N.edit(s, term, D, (l) => { if (!entry.g || !l.some((x) => x.g === entry.g)) l.push(entry); });
  const addTo = (term, g) => act(`Added ${D.group.get(g).title} to ${termLabel(term)}.`, dropIn(term, P.makeEntry(g, term, D)));
  const change = (term, i, fn) => store.update('plan', (s) => N.edit(s, term, D, (l) => fn(l[i])));
  function moveTo(from, i, to) {
    const e = list(from)[i]; if (!e) return; const t = P.titleOf(e, D), dup = e.g && list(to).some((x) => x.g === e.g);
    act(dup ? `${termLabel(to)} already had ${t}, so this copy was removed.` : `Moved ${t} to ${termLabel(to)}.${from < D.next ? ` You had it in ${termLabel(from)}, which is already finished.` : ''}`, (s) => {
      N.edit(s, from, D, (l) => { l.splice(i, 1); }); const { crn, live: _, ...rest } = e; dropIn(to, e.g ? { ...rest, ...P.makeEntry(e.g, to, D) } : rest)(s);
    });
    const at = e.g ? list(to).findIndex((x) => x.g === e.g) : list(to).length - 1; focusKey(`${to}|${at}`);
  }
  function removeAt(term, i) {
    act(`Removed ${P.titleOf(list(term)[i], D)}.`, (s) => N.edit(s, term, D, (l) => { l.splice(i, 1); }));
    focusKey(`${term}|${i}`) || focusKey(`${term}|${i - 1}`) || focusKey(`${term}|add`);
  }

  // ---- first visit
  function setup() {
    mountIn(page, h('h1', 'All of law school'), h('section.plan-ask', h('p', 'See all your terms on one page, place the courses you want, and check them against the degree requirements.'), h('h2', 'Which class are you in?'),
      h('div.plan-years', classCards(D).map((x) => h('button.btn', { type: 'button', onClick: () => { const undo = saveDates({ D, store }, { start: x.start, grad: x.grad }); toast(`Your plan runs from ${termLabel(x.start)} to ${termLabel(x.grad)}.`, { label: 'Undo', onClick: undo }); } }, h('strong', x.label), h('span.muted.small', x.text)))),
      h('p', btn('.link', 'Joint degree, transfer or different dates', () => openDates({ D, store }))),
      h('p.muted.small', 'Everything stays in this browser. You can change it later.')));
  }

  // ---- what to say about a course: only what the student should know. [{text, long, kind, to}]
  function notes(e, term, all) {
    if (!e.g) return []; const out = [], o = P.listingOf(e, term, D), st = P.status(e, term, terms(), D), past = term < D.next, secs = P.sections(e.g, term, D);
    if (st.k === 'gone') return [{ text: 'No longer in the catalog', long: st.warn, warn: 1 }];
    if (st.warn) out.push({ text: st.k === 'notlisted' ? 'Not listed this term' : /usually been offered in (\w+)/.test(st.warn) ? `Usually offered in ${RegExp.$1}` : `May not be offered in ${seasonOf(term)}`, long: st.warn, warn: 1, to: st.to && !P.isAway(S(), st.to) ? st.to : null });
    if (term === D.next && secs.length > 1 && !secs.some((s) => s.crn === e.crn)) out.push({ text: 'Choose a section', long: `This course has ${secs.length} sections. Choose one to put it on your schedule.`, warn: 1 });
    const as = o && { ...o, t: term }, rep = as && repeatOf(as, all, D);
    if (rep) out.push({ text: `Repeats ${termLabel(rep)}`, long: `You already have this course in ${termLabel(rep)}. Most courses count only once.`, warn: 1 });
    if (as && !past) {
      const pre = missingPre(as, all, D).map((g) => g.title); if (pre.length) out.push({ text: `Needs ${pre[0]} first`, long: `The catalog asks for ${pre.join(' and ')} in an earlier term.`, warn: 1 });
      const pair = term === D.next && e.crn ? missingPair(o, all.plan[term].map((x) => x.crn).filter(Boolean), D) : []; if (pair.length) out.push({ text: `Goes with ${pair[0].title}`, long: `This must be taken together with ${pair.map((x) => x.title).join(' or ')} in the same term.`, warn: 1 });
      if (term === D.next && o.req.includes('nodrop')) out.push({ text: 'No-drop policy', long: 'You cannot drop this course once you are enrolled. Check the catalog for its deadline.' });
    }
    if (e.tag) out.push({ text: COUNTS_SHORT[e.tag] ?? P.TAG_SHORT[e.tag] });
    return out;
  }
  function who(e, term) { // professor, or our estimate of one
    if (!e.g) return P.KINDS[e.kind] ?? 'Added by you';
    const o = P.offeringOf(e, term, D), secs = P.sections(e.g, term, D); if (o) return o.prof.join(', ');
    if (secs.length > 1) return e.prof ? `Hoping for ${e.prof}` : '';
    if (e.prof) return `Hoping for ${e.prof}`;
    const guess = term > D.next && D.group.has(e.g) && likelyTeacher(D.group.get(e.g), seasonOf(term), D);
    return guess ? h('span.plan-guess', { title: guess.why }, `Likely ${guess.name} (estimate)`) : '';
  }
  const part = (o) => (o.title.includes(':') ? o.title.split(':').pop().trim() : '');
  const secText = (o) => [o.prof.join(', ') || `Section ${o.sec}, professor not posted`, part(o), o.m?.length && meets(o.m)].filter(Boolean).join(' · ');
  const sectionSelect = (term, g, crn, onPick, props) => h('select.input.plan-sec', { ...props, onChange: (ev) => onPick(ev.target.value) }, h('option', { value: '' }, term < D.next ? 'Choose your professor' : 'Choose a section'), P.sections(g, term, D).map((s) => h('option', { value: s.crn, selected: s.crn === crn }, secText(s))));
  const setSection = (term, g, crn) => store.update('plan', (s) => N.edit(s, term, D, (l) => { const x = l.find((y) => y.g === g); if (!x) return; if (crn) x.crn = crn; else delete x.crn; }));

  function card(e, i, term, all) {
    const ns = notes(e, term, all), prof = who(e, term), edit = () => openCard(term, i);
    return h('li', h('div.plan-card' + (ns.some((n) => n.warn) ? '.warn' : ''), { role: 'button', tabindex: '0', 'aria-haspopup': 'dialog', 'data-f': `${term}|${i}`, draggable: 'true', onClick: edit, onKeydown: (ev) => { if (ev.key === 'Enter' || ev.key === ' ') { ev.preventDefault(); edit(); } },
      onDragstart: (ev) => { drag = { term, i }; ev.dataTransfer.effectAllowed = 'move'; ev.dataTransfer.setData('text/plain', P.titleOf(e, D)); ev.currentTarget.classList.add('dragging'); page.classList.add('dragging'); }, onDragend: (ev) => { drag = null; ev.currentTarget.classList.remove('dragging'); page.classList.remove('dragging'); } },
    h('span.plan-line', h('strong', P.titleOf(e, D)), ' ', h('span.plan-u', { 'aria-label': P.rangeText(P.unitsOf(e, term, D).v, P.unitsOf(e, term, D).max) }, P.rangeText(P.unitsOf(e, term, D).v, P.unitsOf(e, term, D).max).split(' ')[0])),
    (prof || ns.length > 0) && h('span.plan-sub', prof && h('span', prof), ns.map((n) => h(n.warn ? 'span.plan-flag' : 'span', n.text)))));
  }

  // ---- the one place to edit a course
  function openCard(term, i) {
    const first = list(term)[i]; if (!first) return; const title = P.titleOf(first, D), g = D.group.get(first.g), body = h('div.stack.plan-edit'); let close, moving = false, undos = [];
    const now = () => list(term)[i], save = (fn) => { undos.push(change(term, i, fn)); draw(); };
    const place = () => (close(), 0);
    function draw() {
      const e = now(); if (!e || e.g !== first.g) return close?.(); if (moving) return mountIn(body, h('h3', 'Move to'), termChoices(e.g, term, (t) => { place(); moveTo(term, i, t); }), btn('', 'Back', () => { moving = false; draw(); body.querySelector('[data-k=move]')?.focus(); }));
      const secs = g ? P.sections(first.g, term, D) : [], o = P.offeringOf(e, term, D), last = P.listingOf(e, term, D), u = P.unitsOf(e, term, D), b = bl(e), ns = notes(e, term, whole()).filter((n) => n.long), key = document.activeElement?.dataset?.k;
      const guess = g && !secs.length && term > D.next && likelyTeacher(g, seasonOf(term), D), past = g ? teachers(g, D) : [], others = past.filter((x) => x.name !== guess?.name).slice(0, 4).map((x) => x.name);
      const why = { exp: last && !last.req.includes('exp') && 'The catalog does not list this course as experiential.', pr: last && !last.req.includes('pr') && 'The catalog does not list this course for professional responsibility.', sp: 'Ask the instructor to agree before you rely on this.', saw: 'You need a faculty supervisor and approval.' }[e.tag];
      mountIn(body,
        ns.map((n) => h('div.plan-note', { 'data-warn': n.warn ? '' : null }, h('p', n.long), n.to && btn('', `Move to ${termLabel(n.to)}`, () => { place(); moveTo(term, i, n.to); }))),
        g && secs.length > 1 && h('fieldset.plan-secs', h('legend', 'Professor and section'), secs.map((s) => h('label', h('input', { type: 'radio', name: 'plan-sec', 'data-k': 's' + s.crn, checked: s.crn === e.crn, onChange: () => save((x) => { x.crn = s.crn; }) }), h('span', h('strong', s.prof.join(', ') || `Section ${s.sec}, professor not posted`), h('span.muted.small', [part(s), meets(s.m)].filter(Boolean).join(' · ')), evalBadge(s))))),
        g && secs.length === 1 && h('p', h('strong', o.prof.join(', ') || 'Professor not posted'), h('br'), h('span.muted', meets(o.m)), evalBadge(o) && [' ', evalBadge(o)]),
        g && !secs.length && term > D.next && h('div', h('p', `The ${termLabel(term)} course list is not out yet. `, h('span.tag.guess', P.status(e, term, terms(), D).text ?? '')), guess && h('p', `Likely professor: ${guess.name} (estimate). ${guess.why}.`), others.length > 0 && h('p.muted.small', `${guess ? 'Also taught' : 'Taught'} by ${others.join(', ')}.`),
          past.length > 0 && h('label', 'Professor you hope for', h('select.input', { 'data-k': 'prof', onChange: (ev) => { const v = ev.target.value; save((x) => { v ? (x.prof = v) : delete x.prof; }); } }, h('option', { value: '' }, 'No preference'), past.map((x) => h('option', { value: x.name, selected: e.prof === x.name }, `${x.name} (taught ${x.times === 1 ? 'once' : x.times + ' terms'}, last ${termLabel(x.last)})`)), e.prof && !past.some((x) => x.name === e.prof) && h('option', { value: e.prof, selected: true }, e.prof)))),
        !e.g && h('label', 'Title', h('input.input', { value: e.custom ?? '', maxlength: 120, 'data-k': 'title', onChange: (ev) => { const v = ev.target.value.trim(); if (v) save((x) => { x.custom = v; }); } })),
        h('div.plan-pair',
          !e.g ? h('label', 'Units', h('input.input', { type: 'number', min: 0, max: 16, step: 0.5, value: String(u.v), 'data-k': 'u', onChange: (ev) => save((x) => { x.u = Math.min(16, Math.max(0, +ev.target.value || 0)); }) }))
            : u.lo !== u.hi && h('label', 'Units', h('select.input', { 'data-k': 'u', onChange: (ev) => save((x) => { ev.target.value ? (x.u = +ev.target.value) : delete x.u; }) }, h('option', { value: '' }, `Not decided (${P.rangeText(u.lo, u.hi)})`), Array.from({ length: Math.floor(u.hi - u.lo) + 1 }, (_, k) => u.lo + k).map((n) => h('option', { value: String(n), selected: e.u === n }, count(n, 'unit'))))),
          h('label', 'Counts for', h('select.input', { 'data-k': 'tag', onChange: (ev) => { const v = ev.target.value; save((x) => { v ? (x.tag = v) : delete x.tag; }); } }, h('option', { value: '' }, 'What the catalog says'), Object.entries(COUNTS).map(([k, t]) => h('option', { value: k, selected: e.tag === k }, t)))),
          b && h('label', 'Black letter', h('select.input', { 'data-k': 'bl', onChange: (ev) => { const v = { auto: null, yes: true, no: false }[ev.target.value], was = S().prefs.blackletter?.[e.g]; setBlackLetter(store, e.g, v); undos.push(() => setBlackLetter(store, e.g, was ?? null)); draw(); } }, [['auto', b.userSet ? 'Use our estimate' : `${b.v ? 'Yes' : 'No'} (estimate)`], ['yes', 'Yes'], ['no', 'No']].map(([v, t]) => h('option', { value: v, selected: v === (b.userSet ? (b.v ? 'yes' : 'no') : 'auto') }, t))))),
        why && h('p.muted.small', why),
        g && h('p', h('a', { href: '#/course/' + encodeURIComponent(first.g) }, 'Course page and past professors')),
        h('div.plan-edit-foot', btn('', 'Move to another term', () => { moving = true; draw(); body.querySelector('button')?.focus(); }, { 'data-k': 'move' }), btn('', 'Remove', () => { undos = []; place(); removeAt(term, i); }), h('span.grow'), btn('.primary', 'Done', () => close())));
      if (key) body.querySelector(`[data-k="${CSS.escape(key)}"]`)?.focus();
    }
    draw(); close = open(title, h('div', h('p.muted', termLabel(term)), body));
    body.closest('dialog').addEventListener('close', () => { if (undos.length) toast(`Saved your changes to ${title}.`, { label: 'Undo', onClick: () => { for (const u of undos.reverse()) u(); } }); });
  }
  function termChoices(g, cur, pick) { // one button per term, with what we know about the course there
    return h('ul.plan-terms', free().filter((t) => t !== cur).map((t) => {
      const st = g && P.status({ g }, t, terms(), D), u = P.totalUnits(list(t), t, D);
      return h('li', h('button.btn', { type: 'button', onClick: () => pick(t) }, h('strong', termLabel(t)), h('span.muted.small', t < D.next ? 'Finished' : `${count(u, 'unit')} now`), st?.text && h('span.plan-st' + (st.k === 'estimate' ? '.guess' : st.ok ? '.ok' : '.warn'), st.text)));
    }));
  }

  // ---- adding
  const unitsNow = (term) => { const u = N.entriesOf(S(), term, D); return `${termLabel(term)} has ${P.rangeText(P.totalUnits(u, term, D), P.maxUnits(u, term, D))}.`; };
  const pickFoot = (term, total, close) => h('div.plan-pickfoot', total, h('span.grow'), btn('.link', 'Add something not listed', () => { close(); openCustom(term); }), btn('.primary', 'Done', () => close()));
  function openPicker(term) {
    if (term < D.next && D.term.has(term)) return openTook(term);
    const listed = D.term.has(term), season = seasonOf(term), ul = h('ul.plan-pick'), more = h('div'), total = h('strong', { role: 'status' }), on = new Set(); let shown = 30, close;
    const last = (g) => P.sections(g.id, term, D)[0] ?? g.off.at(-1);
    const FILTERS = [['bl', 'Black letter (estimate)', (g) => isBlackLetter(g, S()).v], ['exp', 'Experiential', (g) => last(g).req.includes('exp')], ['pr', 'Professional responsibility', (g) => last(g).req.includes('pr')], ['small', '15 seats or fewer', (g) => last(g).cap > 0 && last(g).cap <= 15], ['paper', 'Paper', (g) => /paper/i.test(last(g).ev ?? '')]];
    const q = h('input.input', { type: 'search', placeholder: 'Course, topic or shorthand', 'aria-label': 'Search courses', autofocus: true, onInput: () => { shown = 30; draw(); } });
    const chips = h('div.row.plan-chips', FILTERS.map(([k, t]) => btn('', t, (ev) => { on.has(k) ? on.delete(k) : on.add(k); ev.currentTarget.setAttribute('aria-pressed', String(on.has(k))); shown = 30; draw(); }, { 'aria-pressed': 'false' })));
    const refresh = () => { total.textContent = unitsNow(term); };
    function row({ g, p, placed }) {
      const li = h('li'), secs = P.sections(g.id, term, D), like = { must: 'Must', want: 'Want', maybe: 'Maybe', no: 'Not for me' }[S().interest[g.id]], lt = !listed && likelyTeacher(g, season, D);
      const names = secs.length ? [...new Set(secs.flatMap((s) => s.prof))].join('; ') : lt ? `Likely ${lt.name} (estimate)` : '', off = placed?.filter((t) => t !== term) ?? [];
      const paint = () => {
        const mine = list(term).find((e) => e.g === g.id);
        mountIn(li, h('div.grow', h('strong', g.title), h('span.muted.small', [P.rangeText(P.unitsOf({ g: g.id }, term, D).lo, P.unitsOf({ g: g.id }, term, D).hi), names].filter(Boolean).join(' · ')),
          h('div.plan-tags', listed ? !p && h('span.tag.warn', 'Not listed this term') : h('span.tag.guess', `${chance(p)} in ${season}, estimate`), like && h('span.tag', like), off.length > 0 && h('span.tag', 'Already in ' + off.map(termLabel).join(', '))),
          mine && secs.length > 1 && sectionSelect(term, g.id, mine.crn, (crn) => { setSection(term, g.id, crn); refresh(); }, { 'aria-label': 'Section of ' + g.title })),
        btn(mine ? '.plan-added' : '', mine ? [icon('check'), 'Added'] : 'Add', () => {
          if (mine) return; const undo = store.update('plan', dropIn(term, P.makeEntry(g.id, term, D))); paint(); refresh(); li.querySelector('.plan-added')?.focus();
          toast(`Added ${g.title} to ${termLabel(term)}.`, { label: 'Undo', onClick: () => { undo(); paint(); refresh(); } });
        }, { 'aria-disabled': mine ? 'true' : null, 'aria-label': `${mine ? 'Added' : 'Add'} ${g.title}` }));
      };
      paint(); return li;
    }
    function draw() {
      const text = q.value.trim(), hits = text ? search.groups(text) : null; let r = P.rankFor(term, whole(), D, hits ?? undefined);
      for (const [k, , f] of FILTERS) if (on.has(k)) r = r.filter((x) => f(x.g));
      ul.replaceChildren(...r.slice(0, shown).map(row)); if (!r.length) ul.append(h('li.muted', 'No course matches. Try fewer words or turn off a filter.'));
      mountIn(more, r.length > shown && btn('', `Show more (${r.length - shown} left)`, () => { shown += 60; draw(); })); refresh();
    }
    draw();
    close = open('Add to ' + termLabel(term), h('div.stack', !listed && h('p.muted.small', `The ${termLabel(term)} list is not out yet, so chances and professors are our estimates from past terms.`), q, chips, ul, more, pickFoot(term, total, () => close())), { wide: true });
  }
  function openTook(term) { // a finished term: a checklist of what was really offered
    const firstTerm = term === S().profile.start && !P.isTransfer(S()), pool = [...new Map((D.byTerm.get(term) ?? []).map((o) => [o.g, D.group.get(o.g)])).values()].filter((g) => g && !(firstTerm && P.REQUIRED.includes(g.id))).sort((a, b) => a.title.localeCompare(b.title));
    const had = new Set(list(term).map((e) => e.g)), ul = h('ul.plan-took'), more = h('div'), total = h('strong', { role: 'status' }); let shown = 40, close;
    const refresh = () => { total.textContent = unitsNow(term); };
    const q = h('input.input', { type: 'search', placeholder: 'Course or professor', 'aria-label': 'Search courses', autofocus: !firstTerm, onInput: () => { shown = 40; draw(); } });
    function row(g) {
      const secs = P.sections(g.id, term, D), slot = h('div'), names = [...new Set(secs.flatMap((s) => s.prof))].join('; ');
      const pick = () => { const mine = list(term).find((e) => e.g === g.id); mountIn(slot, mine && secs.length > 1 && sectionSelect(term, g.id, mine.crn, (crn) => setSection(term, g.id, crn), { 'aria-label': 'Your professor for ' + g.title })); };
      pick();
      return h('li', h('label', h('input', { type: 'checkbox', checked: list(term).some((e) => e.g === g.id), onChange: (ev) => { const on = ev.currentTarget.checked; store.update('plan', (s) => N.edit(s, term, D, (l) => { const i = l.findIndex((e) => e.g === g.id); if (on && i < 0) l.push(P.makeEntry(g.id, term, D)); else if (!on && i >= 0) l.splice(i, 1); })); pick(); refresh(); } }), h('span', h('strong', g.title), h('span.muted.small', [P.rangeText(P.unitsOf({ g: g.id }, term, D).lo, P.unitsOf({ g: g.id }, term, D).hi), names].filter(Boolean).join(' · ')))), slot);
    }
    function draw() {
      const text = q.value.trim(); let r = pool;
      if (text) { const ok = new Set(pool.map((g) => g.id)); r = [...new Set((search.offerings(term, text) ?? []).map((o) => o.g))].filter((g) => ok.has(g)).map((g) => D.group.get(g)); }
      else r = [...pool.filter((g) => had.has(g.id)), ...pool.filter((g) => !had.has(g.id))];
      ul.replaceChildren(...r.slice(0, shown).map(row)); if (!r.length) ul.append(h('li.muted', `Nothing in ${termLabel(term)} matches. Try fewer letters.`));
      mountIn(more, r.length > shown && btn('', `Show all ${r.length} courses`, () => { shown = r.length; draw(); }));
    }
    const req = firstTerm && P.REQUIRED.filter((g) => D.group.has(g)), fix = firstTerm && req.some((g) => !had.has(g));
    if (fix) store.update('plan', (s) => N.edit(s, term, D, (l) => { for (const g of [...req].reverse()) if (!l.some((e) => e.g === g)) l.unshift(P.makeEntry(g, term, D)); }));
    draw(); refresh();
    close = open(firstTerm ? 'Your first term' : `What did you take in ${termLabel(term)}?`, h('div.stack',
      firstTerm && h('section.plan-firsts', h('p.muted.small', 'Everyone takes these five courses. Choosing your professors is optional.'), req.map((g) => h('label', h('span', D.group.get(g).title), sectionSelect(term, g, list(term).find((e) => e.g === g)?.crn, (crn) => setSection(term, g, crn))))),
      firstTerm ? h('details', h('summary', 'I took something else too'), h('div.stack', q, ul, more)) : [q, ul, more], pickFoot(term, total, () => close())), { wide: true });
  }
  function openCustom(term) {
    const title = h('input.input', { required: true, maxlength: 120 }), kind = h('select.input', Object.entries(P.KINDS).map(([k, t]) => h('option', { value: k }, t))), u = h('input.input', { type: 'number', min: 0, max: 16, step: 0.5, value: '3' });
    const close = open('Add something not listed', h('form.stack', { onSubmit: (e) => { e.preventDefault(); const t = title.value.trim(); if (!t) return; close(); act(`Added ${t} to ${termLabel(term)}.`, dropIn(term, { g: null, custom: t, u: +u.value || 0, kind: kind.value })); } },
      h('p.muted', termLabel(term)), h('label', 'What is it?', kind), h('label', 'Title', title), h('label', 'Law School units', u, h('span.muted.small', 'The registrar can tell you how many units count toward your degree.')), h('div', h('button.btn.primary', { type: 'submit' }, 'Add'))));
  }

  // ---- terms
  function column(term, all, warns) {
    const st = S(), l = all.plan[term] ?? [], ph = P.phase(term, D), away = P.isAway(st, term), lo = P.totalUnits(l, term, D), hi = P.maxUnits(l, term, D), first = term === st.profile.start && !P.isTransfer(st), sc = store.schedOf(term), name = termLabel(term);
    if (away) return h('section.plan-term.away', { 'aria-label': name }, h('header', h('h3', name), h('span.muted.small', 'At your other school')));
    const msgs = !l.length ? [] : [!first && hi < P.LOW && `${ph === 'taken' ? 'Under 12 units. Is anything missing?' : `Add ${count(P.LOW - hi, 'unit')} to reach the 12-unit minimum.`}`, !first && lo > P.HIGH && `${lo} units is over the 16-unit maximum.`, ...warns.map((w) => w.text ?? w).filter((w) => !/1[26]-unit (minimum|maximum)/.test(w))].filter(Boolean);
    const drop = (ev) => { ev.preventDefault(); ev.currentTarget.classList.remove('over'); page.classList.remove('dragging'); const x = drag; drag = null; if (!x) return; if (x.g) addTo(term, x.g); else if (x.term !== term) moveTo(x.term, x.i, term); };
    return h('section.plan-term.' + ph, { 'data-term': term, 'data-open': ph !== 'taken' || opened.has(term), 'aria-label': name, onDragover: (ev) => { if (drag) { ev.preventDefault(); ev.currentTarget.classList.add('over'); } }, onDragleave: (ev) => { if (!ev.currentTarget.contains(ev.relatedTarget)) ev.currentTarget.classList.remove('over'); }, onDrop: drop },
      h('header', h('h3', name), h('span.plan-state', ph === 'taken' ? 'Taken' : ph === 'future' ? 'Planned' : h('a', { href: '#/next', title: `Shows your schedule ${sc.list[sc.active].name}`, 'aria-label': `Next semester, open schedule ${sc.list[sc.active].name}` }, sc.list[sc.active].name.length === 1 ? `Schedule ${sc.list[sc.active].name}` : sc.list[sc.active].name)), h('span.plan-sum', l.length ? P.rangeText(lo, hi) : '')),
      ph === 'taken' && l.length > 0 && btn('.link.plan-peek.no-print', opened.has(term) ? 'Hide courses' : `Show ${count(l.length, 'course')}`, () => { opened.has(term) ? opened.delete(term) : opened.add(term); render(); }, { 'data-f': term + '|peek', 'aria-expanded': String(opened.has(term)) }),
      l.length > 0 && h('ul.plan-cards', l.map((e, i) => card(e, i, term, all))),
      btn('.link.plan-add.no-print', [icon('plus'), ph === 'taken' ? (l.length ? 'Edit what I took' : 'Add what I took') : 'Add a course'], () => openPicker(term), { 'data-f': term + '|add', 'aria-label': ph === 'taken' ? `Add what I took in ${name}` : 'Add a course to ' + name }),
      msgs.length > 0 && h('footer', msgs.map((w) => h('p', icon('warn'), h('span', w)))));
  }

  // ---- courses the student wants and has not placed
  function shelfPanel(all) {
    const ts = free(), items = P.shelf(all, ts, D); if (!items.length) return h('p.muted.small.plan-hint.no-print', 'Rate courses Must or Want on the ', h('a', { href: '#/courses' }, 'Courses'), ' page and they wait here until you place them.');
    const bins = { Spring: [], Fall: [], 'Spring or fall': [], 'Not sure': [] };
    for (const { g } of items) { const { fall = 0, spring = 0 } = D.group.get(g).fc ?? {}; bins[spring >= 0.25 ? (fall >= 0.25 ? 'Spring or fall' : 'Spring') : fall >= 0.25 ? 'Fall' : 'Not sure'].push(g); }
    const room = (g) => ts.filter((t) => t >= D.next && !(t === S().profile.start && !P.isTransfer(S()))).map((t, i) => ({ t, p: P.chanceIn(g, t, D) - i * 0.04, ok: P.chanceIn(g, t, D) >= 0.25 && P.totalUnits(all.plan[t], t, D) + P.unitsOf({ g }, t, D).v <= P.HIGH })).filter((x) => x.ok).sort((a, b) => b.p - a.p)[0]?.t;
    return h('section.plan-shelf.no-print', h('h2', 'Not placed yet'), h('p.muted.small', 'Courses you rated Must or Want, by when they are usually offered (estimate).'), h('div.plan-bins', Object.entries(bins).filter(([, l]) => l.length).map(([name, l]) => h('section', h('h3', name), h('ul', l.map((g) => {
      const t = D.group.get(g).title, to = room(g), choose = () => { const close = open('Place ' + t, termChoices(g, null, (x) => { close(); addTo(x, g); focusKey(`${x}|${list(x).findIndex((e) => e.g === g)}`); })); };
      return h('li', { draggable: 'true', onDragstart: (ev) => { drag = { g }; ev.dataTransfer.effectAllowed = 'move'; ev.dataTransfer.setData('text/plain', t); }, onDragend: () => { drag = null; } }, h('strong', t),
        h('div.row', to ? btn('', `Add to ${termLabel(to)}`, () => { addTo(to, g); focusKey(`${to}|${list(to).findIndex((e) => e.g === g)}`); }, { 'data-f': `shelf|${g}`, 'aria-label': `Add ${t} to ${termLabel(to)}` }) : name !== 'Not sure' && h('span.muted.small', 'Its likely terms are full.'), btn('.link', to ? 'Other term' : 'Choose a term', choose, { 'aria-label': 'Choose a term for ' + t })));
    }))))));
  }

  // ---- alternative plans
  function openNewPlan() {
    const n = store.plansOf().list.length, name = h('input.input', { value: `Plan ${n + 1}`, maxlength: 40 }), keep = h('input', { type: 'radio', name: 'plan-from', checked: true });
    const close = open('Compare another plan', h('form.stack', { onSubmit: (e) => {
      e.preventDefault(); const copy = keep.checked; close(); const undo = store.addPlan(name.value, true), undo2 = !copy && store.update('plan', (s) => { for (const t of Object.keys(s.plan)) if (t > D.next) delete s.plan[t]; });
      toast(`You are now editing ${store.plansOf().list.at(-1).name}. Your other plan is unchanged.`, { label: 'Undo', onClick: () => { undo2 && undo2(); undo(); } });
    } }, h('p', 'Try a different path without losing the one you have. Finished terms and next semester are the same in every plan.'), h('label', 'Name', name),
    h('fieldset.plan-secs', h('legend', 'Start with'), h('label', keep, h('span', 'A copy of this plan')), h('label', h('input', { type: 'radio', name: 'plan-from' }), h('span', 'Empty later terms'))), h('div', h('button.btn.primary', { type: 'submit' }, 'Create plan'))));
  }
  function openRename() {
    const p = store.plansOf(), name = h('input.input', { value: p.list[p.active].name, maxlength: 40, required: true });
    const close = open('Rename this plan', h('form.stack', { onSubmit: (e) => { e.preventDefault(); close(); store.renamePlan(p.active, name.value); } }, h('label', 'Name', name), h('div', h('button.btn.primary', { type: 'submit' }, 'Save'))));
  }
  function openCompare() {
    const p = store.plansOf(), ts = terms(), sets = p.list.map((x) => N.whole({ ...S(), plan: x.plan }, ts, D)), at = sets.map((s) => P.placedIn(s, ts)), idOf = (e) => e.g ?? 'own:' + e.custom;
    const sums = sets.map((s) => { try { const { items } = audit(s, D), u = items.find((i) => i.id === 'units'); return [u.have + u.planned, items.filter((i) => i.status === 'short' && i.id !== 'units').map((i) => i.title)]; } catch { return [0, []]; } });
    const cell = (t, k) => { const l = sets[k].plan[t] ?? []; return h('td', { 'data-label': p.list[k].name }, l.length ? h('ul', l.map((e) => {
      const lack = sets.some((s, j) => j !== k && !(s.plan[t] ?? []).some((x) => idOf(x) === idOf(e))), else_ = lack && e.g && at.map((m, j) => j !== k && m.get(e.g)?.find((x) => x !== t)).find(Boolean);
      return h('li' + (lack ? '.diff' : ''), P.titleOf(e, D), lack && h('span.small', else_ ? `${termLabel(else_)} in another plan` : 'Not in every plan'));
    })) : h('span.muted', 'Empty'), h('span.muted.small', l.length ? count(P.totalUnits(l, t, D), 'unit') : '')); };
    open('Compare plans', h('div.scroll', { tabindex: '0', role: 'region', 'aria-label': 'Plans side by side' }, h('table.plan-compare', h('thead', h('tr', h('th', 'Term'), p.list.map((x, i) => h('th', x.name, i === p.active && ' (open now)')))),
      h('tbody', ts.map((t) => h('tr', h('th', { scope: 'row' }, termLabel(t)), p.list.map((_, k) => cell(t, k)))),
        h('tr', h('th', { scope: 'row' }, 'Total'), sums.map(([u]) => h('td', count(u, 'unit')))), h('tr', h('th', { scope: 'row' }, 'Still needed'), sums.map(([, l]) => h('td', l.length ? h('ul', l.map((x) => h('li', x))) : 'Nothing')))))), { wide: true });
  }
  function openAim() {
    const now = S().prefs.plan?.blYear ?? P.BL_PER_YEAR, aim = h('select.input', [0, 1, 2, 3, 4, 5, 6].map((n) => h('option', { value: String(n), selected: n === now }, n ? String(n) : 'No target')));
    const close = open('Black letter target', h('form.stack', { onSubmit: (e) => { e.preventDefault(); close(); store.update('plan', (s) => { (s.prefs.plan ??= {}).blYear = +aim.value; }); } }, h('label', 'Black letter courses to aim for each year', aim), h('p.muted.small', 'Two a year is common advice, not a rule. Which courses are black letter is our estimate, and you can change it on any course.'), h('div', h('button.btn.primary', { type: 'submit' }, 'Save'))));
  }
  function menu() {
    const p = store.plansOf(), many = p.list.length > 1, box = h('details.plan-menu', { onToggle: () => { if (box.open) document.addEventListener('pointerdown', off); else document.removeEventListener('pointerdown', off); }, onKeydown: (e) => { if (e.key === 'Escape' && box.open) { box.open = false; box.firstChild.focus(); } } });
    const off = (e) => { if (!box.isConnected || !box.contains(e.target)) { box.open = false; document.removeEventListener('pointerdown', off); } };
    const it = (text, fn) => h('button', { type: 'button', onClick: () => { box.open = false; box.firstChild.focus(); fn(); } }, text), name = p.list[p.active].name;
    mountIn(box, h('summary.btn', { 'data-f': 'top|more' }, 'More', icon('down')), h('div', it('Change dates', () => openDates({ D, store })), it('Compare another plan', openNewPlan), many && [it(`Rename ${name}`, openRename), it(`Delete ${name}`, () => { const undo = store.removePlan(p.active); toast(`Deleted ${name}.`, { label: 'Undo', onClick: undo }); })], it('Black letter target', openAim), it('Print', () => window.print())));
    return box;
  }

  function render() {
    const st = S(); if (!st.profile.start) { reqs?.unmount?.(); reqs = null; return setup(); }
    const ts = terms(), key = document.activeElement?.dataset?.f, all = whole(), years = P.yearsOf(ts, P.isTransfer(st)), plans = store.plansOf(), aim = st.prefs.plan?.blYear ?? P.BL_PER_YEAR;
    let rows = new Map(), items = []; try { const a = audit(st, D); items = a.items; rows = new Map(a.terms.map((t) => [t.code, t.warnings])); } catch (e) { console.error(e); }
    reqs ? reqs.refresh() : (reqs = reqsPanel({ D, store }));
    const u = items.find((i) => i.id === 'units') ?? { have: 0, planned: 0 }, need = items.filter((i) => i.status === 'short' && i.id !== 'units').length;
    const lost = Object.entries(st.plan).filter(([t, l]) => !ts.includes(t) && l.length).reduce((n, [, l]) => n + l.length, 0);
    const blank = ts.filter((t) => t < D.next && t !== st.profile.start && !P.isAway(st, t) && !all.plan[t].length), credit = Object.keys(st.profile.credit ?? {}).some((k) => k !== 'asOf');
    mountIn(page, h('header.plan-head', h('div.grow', h('h1', 'All of law school'), h('p.muted', `${termLabel(ts[0])} to ${termLabel(ts.at(-1))}. ${count(u.have, 'unit')} taken, ${u.planned} planned.`)),
      plans.list.length > 1 && h('div.plan-switch.no-print', h('label', h('span.sr-only', 'Plan on screen'), h('select.input', { 'data-f': 'top|plan', onChange: (e) => { store.setActivePlan(+e.target.value); announce(`Showing ${store.plansOf().list[+e.target.value]?.name}.`); } }, plans.list.map((x, i) => h('option', { value: String(i), selected: i === plans.active }, x.name)))), btn('.link', 'Compare', openCompare, { 'data-f': 'top|compare' })),
      h('div.row.no-print', btn('.primary', 'Suggest a plan', () => openPlanBuilder({ D, store: live }), { 'data-f': 'top|suggest' }), shareButton({ D, store: live, kind: 'plan' }), menu())),
      items.length > 0 && h('p.plan-sumline.no-print', need ? `${count(need, 'requirement still needs', 'requirements still need')} a course or a paper. ` : 'Every requirement is covered in this plan. ', btn('.link', 'See requirements', () => { reqs.el.tabIndex = -1; reqs.el.focus({ preventScroll: true }); reqs.el.scrollIntoView(); }, { 'data-f': 'top|reqs' })),
      lost > 0 && h('p.plan-nudge', `${count(lost, 'course is', 'courses are')} saved in terms outside these dates. `, btn('.link', 'Change dates', () => openDates({ D, store }), { 'data-f': 'top|lost' })),
      blank.length > 0 && !credit && h('p.plan-nudge.no-print', `Add what you took in ${blank.length > 1 ? 'your finished terms' : termLabel(blank[0])} so your requirements add up, or `, btn('.link', 'enter your totals instead', () => openDates({ D, store }), { 'data-f': 'top|totals' })),
      h('div.plan-layout', h('div.plan-main', h('div.plan-board', { style: { '--n': String(Math.min(4, years.length)) } }, years.map((y) => {
        const n = y.terms.flatMap((t) => all.plan[t] ?? []).filter((e) => bl(e)?.v && !P.REQUIRED.includes(e.g)).length;
        return h('section.plan-year', { 'aria-label': y.label }, h('div.plan-yhead', h('h2', y.label), n > 0 && h('span.muted.small', { title: 'Required first-term courses are not counted here.' }, `${n}${n < aim ? ` of ${aim}` : ''} black letter (estimate)`)), y.terms.map((t) => column(t, all, rows.get(t) ?? [])));
      })), shelfPanel(all)), h('aside.plan-side', reqs.el)));
    if (key && !document.querySelector('dialog[open]')) focusKeyQuiet(key);
  }
  const focusKeyQuiet = (k) => [...page.querySelectorAll('[data-f]')].find((e) => e.dataset.f === k)?.focus({ preventScroll: true });
  function tidy() { // bring next semester and its schedule together; true when something changed (which draws the page)
    const s = S(), before = JSON.stringify([s.plan[D.next], s.sched[D.next]]), copy = structuredClone({ plan: { [D.next]: s.plan[D.next] }, sched: s.sched, profile: s.profile }); if (!copy.plan[D.next]) delete copy.plan[D.next];
    N.settle(copy, D); if (JSON.stringify([copy.plan[D.next], copy.sched[D.next]]) === before) return false;
    store.update('next semester', (x) => N.settle(x, D)); return true;
  }
  { const { start } = S().profile; if (start && !P.isTransfer(S()) && start !== D.next && !S().plan[start]) store.update('plan', (s) => { s.plan[start] = P.prefill(D); }); }
  tidy(); render(); const off = store.subscribe(() => { if (!tidy()) render(); });
  return { unmount() { off(); reqs?.unmount?.(); closeDlg?.(); }, refresh: render };
}
