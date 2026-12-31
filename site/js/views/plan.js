// "My terms": every term from start to graduation on one board, what the degree still needs, and saved courses without a term.
// Finished terms are records of what the student took. Next semester is a summary of the schedule page (lib/nextterm.js) and is edited there. Later terms are planned here.
import { h, icon, toast, dialog, mountIn, announce } from '../lib/dom.js';
import { termLabel, seasonOf, meets, chance } from '../lib/format.js';
import * as P from '../lib/planops.js';
import * as N from '../lib/nextterm.js';
import { teachers, likelyTeacher } from '../lib/profhist.js';
import { missingPre, repeatOf } from '../lib/relations.js';
import { audit } from '../lib/requirements.js';
import { reqsPanel } from '../components/reqs.js';
import { planTabs } from '../components/plantabs.js';

// Loaded when first needed, to keep the first visit light.
const dates = () => import('../components/dates.js'), openDates = (x) => dates().then((m) => m.openDates(x));
const btn = (cls, text, onClick, props) => h('button.btn' + cls, { type: 'button', onClick, ...props }, text);
const count = (n, one, many = one + 's') => `${n} ${n === 1 ? one : many}`;
const COUNTS = { saw: 'Supervised Analytic Writing (SAW)', sp: 'Substantial Paper', pr: 'Professional responsibility', exp: 'Experiential units' };
const COUNTS_SHORT = { saw: 'Counts as SAW', sp: 'Counts as Substantial Paper', pr: 'Counts as professional responsibility', exp: 'Counts as experiential' };

export function mount(el, { D, store }) {
  const page = h('div.page.plan'); el.append(page);
  let search = null; const loadSearch = async () => (search ??= (await import('../lib/search.js')).makeSearch(D)); setTimeout(() => loadSearch().catch(() => {}), 300);
  let drag = null, closeDlg = null, reqs = null; const opened = new Set(); // finished terms opened on a phone
  const S = () => store.get(), terms = () => store.termsOf(), list = (t) => N.entriesOf(S(), t, D), whole = () => N.whole(S(), terms(), D);
  const live = { ...store, get: whole }; // for parts that read state.plan: next semester filled in from the schedule
  const act = (msg, fn) => { const undo = store.update('plan', fn); if (msg) toast(msg, { label: 'Undo', onClick: undo }); return undo; };
  const open = (title, body, opt) => { closeDlg = dialog(title, body, opt); [...document.querySelectorAll('dialog')].at(-1).classList.add('plan-dlg'); return closeDlg; };
  const focusKey = (k) => { const x = k && [...page.querySelectorAll('[data-f]')].find((e) => e.dataset.f === k); x?.focus({ preventScroll: true }); if (x) x.scrollIntoView({ block: 'nearest' }); return !!x; };
  const free = () => terms().filter((t) => !P.isAway(S(), t)), firstTerm = (t) => t === S().profile.start && !P.isTransfer(S()); // the school assigns the first term
  const later = () => free().filter((t) => t > D.next && !firstTerm(t)), targets = (from) => (from < D.next ? free().filter((t) => t < D.next) : later()).filter((t) => t !== from);
  const NEXT = termLabel(D.next), schedName = () => { const x = store.schedOf(D.next), n = x.list[x.active].name; return n.length === 1 ? `schedule ${n}` : n; }, toSchedule = (text, props) => h('a', { href: '#/', ...props }, text);

  // ---- changes to the board
  const dropIn = (term, entry) => (s) => N.edit(s, term, D, (l) => { if (!entry.g || !l.some((x) => x.g === entry.g)) l.push(entry); });
  const addTo = (term, g) => act(`Added ${D.group.get(g).title} to ${termLabel(term)}.`, dropIn(term, P.makeEntry(g, term, D)));
  const change = (term, i, fn) => store.update('plan', (s) => N.edit(s, term, D, (l) => fn(l[i])));
  function moveTo(from, i, to) {
    const e = list(from)[i]; if (!e) return; const t = P.titleOf(e, D), dup = e.g && list(to).some((x) => x.g === e.g);
    act(dup ? `${termLabel(to)} already had ${t}, so this copy was removed.` : `Moved ${t} to ${termLabel(to)}.`, (s) => {
      N.edit(s, from, D, (l) => { l.splice(i, 1); }); const { crn, live: _, ...rest } = e; dropIn(to, e.g ? { ...rest, ...P.makeEntry(e.g, to, D) } : rest)(s);
    });
    const at = e.g ? list(to).findIndex((x) => x.g === e.g) : list(to).length - 1; focusKey(`${to}|${at}`);
  }
  function removeAt(term, i) {
    act(`Removed ${P.titleOf(list(term)[i], D)}.`, (s) => N.edit(s, term, D, (l) => { l.splice(i, 1); }));
    focusKey(`${term}|${i}`) || focusKey(`${term}|${i - 1}`) || focusKey(`${term}|add`) || page.querySelector('h1').focus();
  }

  // ---- first visit: one question
  async function setup() {
    mountIn(page, planTabs('terms')); const { classCards, saveDates } = await dates(); if (S().profile.start) return;
    mountIn(page, planTabs('terms'), h('section.plan-ask', h('h2', 'Which class are you in?'),
      h('div.plan-years', classCards(D).map((x) => h('button.btn', { type: 'button', onClick: () => { saveDates({ D, store }, { start: x.start, grad: x.grad }); announce(`Your plan runs from ${termLabel(x.start)} to ${termLabel(x.grad)}.`); page.querySelector('h1').focus(); } }, h('strong', x.label), h('span.muted.small', x.text)))),
      h('p', btn('.link', 'I transferred, or I am in a joint degree', () => openDates({ D, store })))));
  }

  // ---- what to say about a course: only what the student can act on, most pressing first. [{text, long, to}]
  function notes(e, term, all) {
    if (!e.g || firstTerm(term)) return [];
    if (term === D.next) return e.crn ? [] : [{ text: 'Choose a section', long: `This course is not on your ${NEXT} schedule until you choose a section there.` }];
    const st = P.status(e, term, terms(), D), as = { ...P.listingOf(e, term, D), t: term }, out = [];
    if (st.k === 'gone') return [{ text: 'No longer in the catalog', long: st.warn }];
    const rep = repeatOf(as, all, D); if (rep) out.push({ text: `Repeats ${termLabel(rep)}`, long: `You already have this course in ${termLabel(rep)}. Most courses count only once.` });
    if (term < D.next) return out;
    if (st.warn) out.push({ text: /usually been offered in (\w+)/.test(st.warn) ? `Usually offered in ${RegExp.$1}` : `May not be offered in ${seasonOf(term)}`, long: st.warn, to: st.to > D.next && !P.isAway(S(), st.to) ? st.to : null });
    const pre = missingPre(as, all, D).map((g) => g.title); if (pre.length) out.push({ text: `Needs ${pre[0]} first`, long: `The catalog asks for ${pre.join(' and ')} in an earlier term.` });
    return out;
  }
  function who(e, term) { // professor, or our estimate of one
    if (!e.g) return P.KINDS[e.kind] ?? '';
    const o = P.offeringOf(e, term, D), secs = P.sections(e.g, term, D); if (o) return o.prof.join(', ');
    if (e.prof) return `Hoping for ${e.prof}`;
    const guess = term > D.next && !firstTerm(term) && secs.length < 2 && D.group.has(e.g) && likelyTeacher(D.group.get(e.g), seasonOf(term), D);
    return guess ? h('span.plan-guess', { title: guess.why }, `Likely ${guess.name} (estimate)`) : '';
  }
  const part = (o) => (o.title.includes(':') ? o.title.split(':').pop().trim() : '');
  const secText = (o) => [o.prof.join(', ') || `Section ${o.sec}, professor not posted`, part(o), o.m?.length && meets(o.m)].filter(Boolean).join(' · ');
  const sectionSelect = (term, g, crn, onPick, props) => h('select.input.plan-sec', { ...props, onChange: (ev) => onPick(ev.target.value) }, h('option', { value: '' }, term < D.next ? 'Choose your professor' : 'Choose a section'), P.sections(g, term, D).map((s) => h('option', { value: s.crn, selected: s.crn === crn }, secText(s))));

  function card(e, i, term, all) {
    const flag = notes(e, term, all)[0], prof = who(e, term), u = P.unitsOf(e, term, D), edit = () => openCard(term, i), moves = term > D.next && !firstTerm(term);
    return h('li', h('div.plan-card', { role: 'button', tabindex: '0', 'aria-haspopup': 'dialog', 'data-f': `${term}|${i}`, onClick: edit, onKeydown: (ev) => { if (ev.key === 'Enter' || ev.key === ' ') { ev.preventDefault(); edit(); } },
      ...(moves && { draggable: 'true', onDragstart: (ev) => { drag = { term, i }; ev.dataTransfer.effectAllowed = 'move'; ev.dataTransfer.setData('text/plain', P.titleOf(e, D)); ev.currentTarget.classList.add('dragging'); }, onDragend: (ev) => { drag = null; ev.currentTarget.classList.remove('dragging'); } }) },
    h('span.plan-line', h('strong', P.titleOf(e, D)), ' ', h('span.plan-u', { 'aria-label': P.rangeText(u.v, u.max) }, P.rangeText(u.v, u.max).split(' ')[0])),
    (prof || e.tag) && h('span.plan-sub', prof, e.tag && `${prof ? '. ' : ''}${COUNTS_SHORT[e.tag]}`), flag && h('span.plan-flag', flag.text)));
  }

  // ---- the one place to edit a course
  let evalBadge = () => null; // the student's own evaluations, if any, loaded with the first card
  function openCard(term, i) {
    const first = list(term)[i]; if (!first) return; const title = P.titleOf(first, D), g = D.group.get(first.g), body = h('div.stack.plan-edit'); let close, moving = false, undos = [];
    const now = () => list(term)[i], save = (fn) => { undos.push(change(term, i, fn)); draw(); };
    const place = () => (close(), 0);
    function draw() {
      const e = now(); if (!e || e.g !== first.g) return close?.(); if (moving) return mountIn(body, h('h3', 'Move to'), termChoices(e.g, targets(term), (t) => { place(); moveTo(term, i, t); }), btn('', 'Back', () => { moving = false; draw(); body.querySelector('[data-k=move]')?.focus(); }));
      const secs = g ? P.sections(first.g, term, D) : [], o = P.offeringOf(e, term, D), last = P.listingOf(e, term, D), u = P.unitsOf(e, term, D), ns = notes(e, term, whole()), next = term === D.next, key = document.activeElement?.dataset?.k;
      const guess = g && !secs.length && term > D.next && likelyTeacher(g, seasonOf(term), D), past = g ? teachers(g, D) : [], others = past.filter((x) => x.name !== guess?.name).slice(0, 4).map((x) => x.name);
      const why = { exp: last && !last.req.includes('exp') && 'The catalog does not list this course as experiential.', pr: last && !last.req.includes('pr') && 'The catalog does not list this course for professional responsibility.', sp: 'Ask the instructor to agree before you rely on this.', saw: 'You need a faculty supervisor and approval.' }[e.tag];
      mountIn(body,
        ns.map((n) => h('div.plan-note', h('p', n.long), n.to && btn('', `Move to ${termLabel(n.to)}`, () => { place(); moveTo(term, i, n.to); }))),
        g && secs.length > 1 && !next && h('fieldset.plan-secs', h('legend', 'Professor and section'), secs.map((s) => h('label', h('input', { type: 'radio', name: 'plan-sec', 'data-k': 's' + s.crn, checked: s.crn === e.crn, onChange: () => save((x) => { x.crn = s.crn; }) }), h('span', h('strong', s.prof.join(', ') || `Section ${s.sec}, professor not posted`), h('span.muted.small', [part(s), meets(s.m)].filter(Boolean).join(' · ')), evalBadge(s))))),
        g && o && (next || secs.length === 1) && h('p', h('strong', o.prof.join(', ') || 'Professor not posted'), h('br'), h('span.muted', meets(o.m)), evalBadge(o) && [' ', evalBadge(o)]),
        g && !secs.length && term > D.next && h('div', !ns.length && h('p', `${chance(P.chanceIn(first.g, term, D))} to be offered in ${seasonOf(term)} (estimate).`), guess && h('p', `Likely professor: ${guess.name} (estimate). ${guess.why}.`), others.length > 0 && h('p.muted.small', `${guess ? 'Also taught' : 'Taught'} by ${others.join(', ')}.`),
          past.length > 0 && h('label', 'Professor you hope for', h('select.input', { 'data-k': 'prof', onChange: (ev) => { const v = ev.target.value; save((x) => { v ? (x.prof = v) : delete x.prof; }); } }, h('option', { value: '' }, 'No preference'), past.map((x) => h('option', { value: x.name, selected: e.prof === x.name }, `${x.name} (taught ${x.times === 1 ? 'once' : x.times + ' terms'}, last ${termLabel(x.last)})`)), e.prof && !past.some((x) => x.name === e.prof) && h('option', { value: e.prof, selected: true }, e.prof)))),
        !e.g && h('label', 'Title', h('input.input', { value: e.custom ?? '', maxlength: 120, 'data-k': 'title', onChange: (ev) => { const v = ev.target.value.trim(); if (v) save((x) => { x.custom = v; }); } })),
        h('div.plan-pair',
          !e.g ? h('label', 'Units', h('input.input', { type: 'number', min: 0, max: 16, step: 0.5, value: String(u.v), 'data-k': 'u', onChange: (ev) => save((x) => { x.u = Math.min(16, Math.max(0, +ev.target.value || 0)); }) }))
            : u.lo !== u.hi && h('label', 'Units', h('select.input', { 'data-k': 'u', onChange: (ev) => save((x) => { ev.target.value ? (x.u = +ev.target.value) : delete x.u; }) }, h('option', { value: '' }, `Not decided (${P.rangeText(u.lo, u.hi)})`), Array.from({ length: Math.floor(u.hi - u.lo) + 1 }, (_, k) => u.lo + k).map((n) => h('option', { value: String(n), selected: e.u === n }, count(n, 'unit'))))),
          h('label', 'Counts for', h('select.input', { 'data-k': 'tag', onChange: (ev) => { const v = ev.target.value; save((x) => { v ? (x.tag = v) : delete x.tag; }); } }, h('option', { value: '' }, 'What the catalog says'), Object.entries(COUNTS).map(([k, t]) => h('option', { value: k, selected: e.tag === k }, t))))),
        why && h('p.muted.small', why),
        g && h('p', h('a', { href: '#/course/' + encodeURIComponent(first.g) }, 'Past classes and professors')),
        h('div.plan-edit-foot', (!e.g || !next) && targets(term).length > 0 && btn('', 'Move to another term', () => { moving = true; draw(); body.querySelector('button')?.focus(); }, { 'data-k': 'move' }),
          next && e.g && toSchedule(`Change ${schedName()}`), !(next && e.crn) && btn('', 'Remove', () => { undos = []; place(); removeAt(term, i); }), h('span.grow'), btn('.primary', 'Done', () => close())));
      if (key) body.querySelector(`[data-k="${CSS.escape(key)}"]`)?.focus();
    }
    draw(); close = open(title, h('div', h('p.muted', termLabel(term)), body));
    import('../components/evals.js').then((m) => { if (evalBadge !== m.evalBadge) { evalBadge = m.evalBadge; if (body.isConnected) draw(); } }).catch(() => {});
    body.closest('dialog').addEventListener('close', () => { if (undos.length) toast(`Saved your changes to ${title}.`, { label: 'Undo', onClick: () => { for (const u of undos.reverse()) u(); } }); });
  }
  function termChoices(g, from, pick) { // one button per term, with our estimate for the course there
    return h('ul.plan-terms', from.map((t) => {
      const st = g && P.status({ g }, t, terms(), D);
      return h('li', h('button.btn', { type: 'button', onClick: () => pick(t) }, h('strong', termLabel(t)), h('span.muted.small', count(P.totalUnits(list(t), t, D), 'unit') + ' now'), t > D.next && st?.text && h('span.plan-st', st.text)));
    }));
  }

  // ---- adding
  const unitsNow = (term) => { const u = N.entriesOf(S(), term, D); return `${termLabel(term)} has ${P.rangeText(P.totalUnits(u, term, D), P.maxUnits(u, term, D))}.`; };
  const pickFoot = (total, close) => h('div.plan-pickfoot', total, h('span.grow'), btn('.primary', 'Done', () => close()));
  const noMatch = (term, close) => h('li.plan-none', h('p', 'No course matches. Try fewer letters.'), btn('', 'Add something not listed', () => { close(); openCustom(term); }));
  async function openPicker(term) {
    await loadSearch();
    if (term < D.next && D.term.has(term)) return openTook(term);
    const season = seasonOf(term), soon = term > D.next, ul = h('ul.plan-pick'), more = h('div'), total = h('strong', { role: 'status' }); let shown = 30, close;
    const q = h('input.input', { type: 'search', placeholder: 'Search courses, such as crim pro or fed courts', 'aria-label': 'Search courses', autofocus: true, onInput: () => { shown = 30; draw(); } });
    const refresh = () => { total.textContent = unitsNow(term); };
    function row({ g, p, placed }) {
      const li = h('li'), who = soon && likelyTeacher(g, season, D), u = P.unitsOf({ g: g.id }, term, D), off = placed?.filter((t) => t !== term) ?? [];
      const paint = () => {
        const mine = list(term).some((e) => e.g === g.id);
        mountIn(li, h('div.grow', h('strong', g.title), ' ', off.length ? h('span.tag', 'In ' + off.map(termLabel).join(', ')) : P.isSaved(S(), g.id) && h('span.tag', 'Saved'),
          h('span.muted.small', [P.rangeText(u.lo, u.hi), soon && `${chance(p).toLowerCase()} in ${season}`, who && `likely ${who.name}`].filter(Boolean).join(', '))),
        btn(mine ? '.plan-added' : '', mine ? [icon('check'), 'Added'] : 'Add', () => {
          if (mine) return; const undo = store.update('plan', dropIn(term, P.makeEntry(g.id, term, D))); paint(); refresh(); li.querySelector('.plan-added')?.focus();
          toast(`Added ${g.title} to ${termLabel(term)}.`, { label: 'Undo', onClick: () => { undo(); paint(); refresh(); } });
        }, { 'aria-disabled': mine ? 'true' : null, 'aria-label': `${mine ? 'Added' : 'Add'} ${g.title}` }));
      };
      paint(); return li;
    }
    function draw() {
      const text = q.value.trim(), r = P.rankFor(term, whole(), D, (text && search.groups(text)) || undefined);
      ul.replaceChildren(...r.slice(0, shown).map(row)); if (!r.length) ul.append(noMatch(term, () => close()));
      mountIn(more, r.length > shown && btn('', 'Show more', () => { shown += 60; draw(); })); refresh();
    }
    draw();
    close = open('Add to ' + termLabel(term), h('div.stack', q, soon && h('p.muted.small', `The ${termLabel(term)} course list is not out yet, so chances and professors are our estimates from past terms.`), ul, more, pickFoot(total, () => close())), { wide: true });
  }
  // A finished term: every class that was really offered then. One click, or Enter after a few letters, records it with its professor and units.
  const missing = (term) => (firstTerm(term) ? P.REQUIRED.filter((g) => D.group.has(g) && !list(term).some((e) => e.g === g)) : []);
  const addFirst = (term) => store.update('plan', (s) => N.edit(s, term, D, (l) => l.unshift(...missing(term).map((g) => P.makeEntry(g, term, D)))));
  const firstText = (term) => { const n = missing(term).length; return n === P.REQUIRED.length ? 'Add the five required classes' : `Add the ${n === 1 ? 'required class' : `${n} required classes`} not listed yet`; };
  function openTook(term) {
    const name = termLabel(term), pool = [...D.byTerm.get(term)].filter((o) => D.group.has(o.g)).sort((a, b) => a.title.localeCompare(b.title) || (a.prof[0] ?? '').localeCompare(b.prof[0] ?? '')), hadNone = !list(term).length;
    const mine = h('ul.plan-mine'), ul = h('ul.plan-pick'), more = h('div'), total = h('strong', { role: 'status' }), req = h('div'), instead = h('p.muted.small.plan-instead', 'Rather not list classes? ', btn('.link', 'Enter your unit totals instead', () => { close(); openDates({ D, store }); })); let shown = 40, hits = pool, close;
    const at = (o) => list(term).findIndex((e) => e.g === o.g && P.offeringOf(e, term, D)?.crn === o.crn), edit = (fn) => { store.update('plan', (s) => N.edit(s, term, D, fn)); draw(); };
    const drop = (i) => edit((l) => { l.splice(i, 1); });
    const q = h('input.input', { type: 'search', placeholder: 'Search by class or professor', 'aria-label': `Search classes offered in ${name}`, autocomplete: 'off', autofocus: true, onInput: () => { shown = 40; draw(); }, onKeydown: (e) => { if (e.key !== 'Enter') return; e.preventDefault(); const o = q.value.trim() && hits[0]; if (o && at(o) < 0) add(o); } });
    function add(o) { // another section of a class already listed takes its place
      const typing = document.activeElement === q || !matchMedia('(pointer:coarse)').matches;
      q.value = ''; shown = 40; edit((l) => { const e = l.find((x) => x.g === o.g); e ? (e.crn = o.crn) : l.push({ g: o.g, crn: o.crn }); }); announce(`Added ${o.title}.`);
      (typing ? q : ul.children[hits.indexOf(o)]?.querySelector('button') ?? q).focus({ preventScroll: true }); // on a phone a tap must not open the keyboard
    }
    const twin = (o) => P.sections(o.g, term, D).filter((x) => x.prof.join() === o.prof.join()).length > 1 && !/(Group|Section) \w+$/.test(o.title) && `Section ${o.sec}`;
    function row(o) {
      const on = at(o) >= 0;
      return h('li', h('div.grow', h('strong', o.title), h('span.muted.small', [o.prof.join(', ') || 'Professor not posted', twin(o), P.rangeText(o.u, o.u2 ?? o.u)].filter(Boolean).join(' · '))),
        btn(on ? '.plan-added' : '', on ? [icon('check'), 'Added'] : 'Add', () => { if (!on) add(o); }, { 'aria-disabled': on ? 'true' : null, 'aria-label': `${on ? 'Added' : 'Add'} ${o.title}, ${o.prof.join(', ')}` }));
    }
    function taken(e, i) {
      const t = P.titleOf(e, D), u = P.unitsOf(e, term, D), many = e.g && P.sections(e.g, term, D).length > 1, o = P.offeringOf(e, term, D), save = (fn, k) => { edit((l) => fn(l[i])); mine.children[i]?.querySelector(k)?.focus(); };
      return h('li', h('div.grow', h('strong', t), many ? sectionSelect(term, e.g, e.crn, (crn) => save((x) => { crn ? (x.crn = crn) : delete x.crn; }, '.plan-sec'), { 'aria-label': 'Your professor for ' + t }) : h('span.muted.small', o ? o.prof.join(', ') : who(e, term))),
        e.g && u.lo !== u.hi ? h('select.input.plan-units', { 'aria-label': `Units for ${t}`, onChange: (ev) => save((x) => { ev.target.value ? (x.u = +ev.target.value) : delete x.u; }, '.plan-units') }, h('option', { value: '' }, 'Units?'), Array.from({ length: Math.floor(u.hi - u.lo) + 1 }, (_, k) => u.lo + k).map((n) => h('option', { value: String(n), selected: e.u === n }, count(n, 'unit')))) : h('span.small', P.rangeText(u.v)),
        btn('.icon-btn', icon('x'), () => { drop(i); (mine.querySelectorAll('.icon-btn')[Math.min(i, list(term).length - 1)] ?? q).focus(); }, { 'aria-label': `Remove ${t}` }));
    }
    function draw() {
      const l = list(term), text = q.value.trim(); hits = text ? (search.offerings(term, text) ?? []).filter((o) => D.group.has(o.g)) : pool;
      mountIn(mine, l.length ? l.map(taken) : h('li.muted', 'Nothing yet. Add your classes from the list.')); total.textContent = P.rangeText(P.totalUnits(l, term, D), P.maxUnits(l, term, D));
      mountIn(req, missing(term).length > 0 && btn('', firstText(term), () => { addFirst(term); draw(); q.focus(); })); instead.hidden = !hadNone || l.length > 0 || firstTerm(term);
      ul.replaceChildren(...hits.slice(0, shown).map(row)); if (!hits.length) ul.append(h('li.plan-none', `No class in ${name} matches. Try fewer letters.`));
      mountIn(more, hits.length > shown && btn('', `Show all ${hits.length} classes`, () => { shown = hits.length; draw(); }), btn('.link', 'Add something not listed, such as a journal', () => { close(); openCustom(term); }));
    }
    draw();
    close = open(`What did you take in ${name}?`, h('div.plan-took', h('section.plan-record', { 'aria-label': `Your ${name} classes` }, h('header', h('h3', 'Your classes'), total), req, mine), h('section.stack', { 'aria-label': `All ${name} classes` }, q, instead, ul, more), h('div.plan-pickfoot', h('span.grow'), btn('.primary', 'Done', () => close()))), { wide: true });
  }
  function openCustom(term) {
    const title = h('input.input', { required: true, maxlength: 120 }), kind = h('select.input', Object.entries(P.KINDS).map(([k, t]) => h('option', { value: k }, t))), u = h('input.input', { type: 'number', min: 0, max: 16, step: 0.5, value: '3' });
    const all = free(), at = term ?? all.find((t) => t >= D.next) ?? all.at(-1), when = h('select.input', all.map((t) => h('option', { value: t, selected: t === at }, termLabel(t))));
    const close = open('Add something not listed', h('form.stack', { onSubmit: (e) => { e.preventDefault(); const t = title.value.trim(), to = when.value; if (!t) return; close(); act(`Added ${t} to ${termLabel(to)}.`, dropIn(to, { g: null, custom: t, u: +u.value || 0, kind: kind.value })); } },
      h('label', 'What is it?', kind), h('label', 'Title', title), h('div.plan-pair', h('label', 'Term', when), h('label', 'Law School units', u)), h('p.muted.small', 'The registrar can tell you how many units count toward your degree.'), h('div', h('button.btn.primary', { type: 'submit' }, 'Add'))));
  }

  // ---- terms
  function column(term, all, warns, todo) { // todo: the earliest finished term with nothing in it
    const l = all.plan[term] ?? [], ph = P.phase(term, D), name = termLabel(term), first = firstTerm(term), lo = P.totalUnits(l, term, D), hi = P.maxUnits(l, term, D), head = (...x) => h('header', h('h3', name), x);
    if (P.isAway(S(), term)) return h('section.plan-term.away', { 'aria-label': name }, head(h('span.plan-sum', 'At your other school')));
    const over = ph === 'future' && !first && lo > P.HIGH && `${lo} units is over the 16-unit maximum.`, low = ph === 'taken' && !first && l.length > 0 && hi < P.LOW;
    const msgs = ph === 'next' ? [] : [over, ...warns.map((w) => w.text ?? w).filter((w) => !/1[26]-unit (minimum|maximum)|No courses entered|already have|listed twice/.test(w) && !(ph === 'taken' && /second term needs/.test(w)))].filter(Boolean); // each course says so itself when it repeats
    const takes = (x) => x && ph === 'future' && !first && x.term !== term;
    const drop = (ev) => { ev.preventDefault(); ev.currentTarget.classList.remove('over'); const x = drag; drag = null; if (takes(x)) x.g ? addTo(term, x.g) : moveTo(x.term, x.i, term); };
    const props = (label) => ({ 'data-f': term + '|add', 'aria-label': `${label} ${name}` });
    return h('section.plan-term.' + ph, { 'data-term': term, 'data-open': ph !== 'taken' || opened.has(term), 'aria-label': name, onDragover: (ev) => { if (takes(drag)) { ev.preventDefault(); ev.currentTarget.classList.add('over'); } }, onDragleave: (ev) => { if (!ev.currentTarget.contains(ev.relatedTarget)) ev.currentTarget.classList.remove('over'); }, onDrop: drop },
      head(h('span.plan-sum', l.length > 0 && [ph === 'next' && `${schedName()[0].toUpperCase()}${schedName().slice(1)}, `, P.rangeText(lo, hi)])),
      ph === 'taken' && l.length > 0 && btn('.link.plan-peek.no-print', opened.has(term) ? 'Hide courses' : `Show ${count(l.length, 'course')}`, () => { opened.has(term) ? opened.delete(term) : opened.add(term); render(); }, { 'data-f': term + '|peek', 'aria-expanded': String(opened.has(term)) }),
      l.length > 0 && h('ul.plan-cards', l.map((e, i) => card(e, i, term, all))),
      low && h('p.muted.small.plan-low', 'Under 12 units. Is anything missing?'),
      ph === 'next' ? toSchedule(l.length ? `Change ${schedName()}` : `Make your ${NEXT} schedule`, { class: 'plan-go no-print', 'data-f': term + '|add' })
        : ph === 'taken' ? [first && !l.length && btn('.plan-took-btn.no-print', firstText(term), () => { addFirst(term); }, { 'data-f': term + '|first' }), btn('.plan-took-btn.no-print' + (term === todo ? '.primary' : ''), [icon('plus'), 'Add what I took'], () => openPicker(term), props('Add what I took in'))]
          : !first && btn('.link.plan-add.no-print', [icon('plus'), 'Add a course'], () => openPicker(term), props('Add a course to')),
      msgs.length > 0 && h('footer', msgs.map((w) => h('p', icon('warn'), h('span', w)))));
  }

  // ---- saved courses that are in no term yet
  function saved(all) {
    const items = P.shelf(all, free(), D), top = h('h2', 'Saved courses');
    if (!items.length) return Object.keys(S().interest).some((g) => P.isSaved(S(), g)) ? null : h('section.plan-rated.no-print', top, h('p.muted', 'Save courses in ', h('a', { href: '#/courses' }, 'Course ideas'), ', and they wait here until you give them a term.'));
    const when = (g) => { const { fall = 0, spring = 0 } = D.group.get(g).fc ?? {}, a = fall >= 0.25, b = spring >= 0.25; return a && b ? 'Fall or spring' : a ? 'Fall' : b ? 'Spring' : 'Rarely offered'; };
    return h('section.plan-rated.no-print', top, h('p.muted.small', 'These have no term yet. When they are offered is our estimate.'), h('ul', items.map((g) => {
      const t = D.group.get(g).title, choose = () => { const close = open('Add ' + t, later().length ? termChoices(g, later(), (x) => { close(); addTo(x, g); focusKey(`${x}|${list(x).findIndex((e) => e.g === g)}`); }) : h('p', `You have no terms after ${NEXT}. Add it on the `, toSchedule(`${NEXT} schedule`), '.')); };
      return h('li', { draggable: 'true', onDragstart: (ev) => { drag = { g }; ev.dataTransfer.effectAllowed = 'move'; ev.dataTransfer.setData('text/plain', t); }, onDragend: () => { drag = null; } }, h('span', h('a', { href: '#/course/' + encodeURIComponent(g) }, t), h('span.muted.small', when(g))), btn('', 'Add', choose, { 'data-f': `rated|${g}`, 'aria-label': `Add ${t} to a term` }));
    })));
  }

  // ---- alternative plans
  function openNewPlan() {
    const n = store.plansOf().list.length, name = h('input.input', { value: `Plan ${n + 1}`, maxlength: 40 }), keep = h('input', { type: 'radio', name: 'plan-from', checked: true });
    const close = open('Try another plan', h('form.stack', { onSubmit: (e) => {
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
        h('tr', h('th', { scope: 'row' }, 'Total'), sums.map(([u]) => h('td', count(u, 'unit')))), h('tr', h('th', { scope: 'row' }, 'Still to plan'), sums.map(([, l]) => h('td', l.length ? h('ul', l.map((x) => h('li', x))) : 'Nothing')))))), { wide: true });
  }
  function menu() {
    const p = store.plansOf(), many = p.list.length > 1, box = h('details.plan-menu.no-print', { onToggle: () => { if (box.open) document.addEventListener('pointerdown', off); else document.removeEventListener('pointerdown', off); }, onKeydown: (e) => { if (e.key === 'Escape' && box.open) { box.open = false; box.firstChild.focus(); } } });
    const off = (e) => { if (!box.isConnected || !box.contains(e.target)) { box.open = false; document.removeEventListener('pointerdown', off); } };
    const it = (text, fn) => h('button', { type: 'button', onClick: () => { box.open = false; box.firstChild.focus(); fn(); } }, text), name = p.list[p.active].name;
    mountIn(box, h('summary.btn', { 'data-f': 'top|more' }, 'More', icon('down')), h('div', it('Add something not listed', () => openCustom()), it('Share this plan', async () => (await import('../components/share.js')).shareButton({ D, store: live, kind: 'plan' }).click()), it('Change my class or dates', () => openDates({ D, store })), it('Try another plan', openNewPlan), many && [it('Compare plans', openCompare), it(`Rename ${name}`, openRename), it(`Delete ${name}`, () => { const undo = store.removePlan(p.active); toast(`Deleted ${name}.`, { label: 'Undo', onClick: undo }); })], it('Print', () => window.print())));
    return box;
  }

  function render() {
    const st = S(); if (!st.profile.start) { reqs = null; return setup(); }
    const ts = terms(), key = document.activeElement?.dataset?.f, all = whole(), years = P.yearsOf(ts, P.isTransfer(st)), plans = store.plansOf();
    let rows = new Map(); try { rows = new Map(audit(st, D).terms.map((t) => [t.code, t.warnings])); } catch (e) { console.error(e); }
    reqs ? reqs.refresh() : (reqs = reqsPanel({ D, store }));
    const todo = ts.find((t) => t < D.next && !P.isAway(st, t) && !(all.plan[t] ?? []).length);
    const lost = Object.entries(st.plan).filter(([t, l]) => !ts.includes(t) && l.length).reduce((n, [, l]) => n + l.length, 0);
    mountIn(page, planTabs('terms',
      plans.list.length > 1 && h('select.input.plan-switch', { 'aria-label': 'Plan on screen', 'data-f': 'top|plan', onChange: (e) => { store.setActivePlan(+e.target.value); announce(`Showing ${store.plansOf().list[+e.target.value]?.name}.`); } }, plans.list.map((x, i) => h('option', { value: String(i), selected: i === plans.active }, x.name))),
      menu()),
    lost > 0 && h('p.plan-lost', `${count(lost, 'course is', 'courses are')} saved in terms outside your dates. `, btn('.link', 'Change my dates', () => openDates({ D, store }), { 'data-f': 'top|lost' })),
    h('div.plan-board', { style: { '--n': String(Math.min(4, years.length)) } }, years.map((y) => h('section.plan-year', { 'aria-label': y.label }, h('h2', y.label), y.terms.map((t) => column(t, all, rows.get(t) ?? [], todo))))),
    h('div.plan-below', reqs.el, saved(all)));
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
  return { unmount() { off(); closeDlg?.(); }, refresh: render };
}
