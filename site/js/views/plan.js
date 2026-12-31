// "All of law school": every term from start to graduation, with the student's courses in each.
import { h, icon, toast, dialog, mountIn } from '../lib/dom.js';
import { termLabel, seasonOf, meets, chance } from '../lib/format.js';
import * as P from '../lib/planops.js';
import { makeSearch } from '../lib/search.js';
import { teachers, likelyTeacher } from '../lib/profhist.js';
import { isBlackLetter, setBlackLetter } from '../lib/blackletter.js';
import { audit } from '../lib/requirements.js';
import { reqsPanel } from '../components/reqs.js';
import { openPlanBuilder } from '../components/suggest.js';
import { shareButton } from '../components/share.js';
import { evalBadge } from '../components/evals.js';

const btn = (cls, text, onClick, props) => h('button.btn' + cls, { type: 'button', onClick, ...props }, text);
const count = (n, one, many = one + 's') => `${n} ${n === 1 ? one : many}`;
const span = (v, max) => (max > v ? `${v}–${max} units` : count(v, 'unit')), unitText = (u) => span(u.v, u.max);

export function mount(el, { D, store }) {
  const page = h('div.page.plan'); el.append(page);
  const search = makeSearch(D);
  let active = null, drag = null, dlg = null, reqs = null;
  const S = () => store.get(), terms = () => store.termsOf();
  const act = (msg, fn) => { const undo = store.update('plan', fn); toast(msg, { label: 'Undo', onClick: undo }); return undo; };
  // Dialog that gives focus back to the same control even though the board was drawn again.
  const open = (title, body, opt) => {
    const key = document.activeElement?.dataset?.f; dlg = dialog(title, body, opt);
    const d = [...document.querySelectorAll('dialog')].at(-1); d.classList.add('plan-dlg'); d.addEventListener('close', () => { dlg = null; focusKey(key); }); return dlg;
  };
  const focusKey = (k) => { if (!k) return; const all = [...page.querySelectorAll('[data-f]')]; (all.find((x) => x.dataset.f === k) ?? all.find((x) => x.dataset.f === k.split('|')[0] + '|add'))?.focus({ preventScroll: true }); };

  // ---- start and graduation
  function setDates(p, msg) {
    act(msg, (s) => {
      const old = s.profile.start, was = s.plan[old];
      if (old && old !== p.start && was?.length === P.REQUIRED.length && was.every((e) => P.REQUIRED.includes(e.g) && !e.crn)) delete s.plan[old];
      const { transfer, ...dates } = p; s.profile = { ...s.profile, ...dates }; (s.prefs.plan ??= {}).transfer = transfer; if (!transfer && !s.plan[p.start]) s.plan[p.start] = P.prefill(D);
    });
  }
  function datesForm(onSave) {
    const pr = S().profile, c = P.classChoices(D.next), starts = Array.from({ length: 6 }, (_, i) => +c[0].start.slice(0, 4) + 1 - i + '03');
    const start = h('select.input', starts.map((t) => h('option', { value: t, selected: t === (pr.start ?? c[0].start) }, termLabel(t))));
    const joint = h('input', { type: 'checkbox', checked: !!pr.joint }), transfer = h('input', { type: 'checkbox', checked: P.isTransfer(S()) }), grad = h('select.input');
    const fill = (want) => { const len = transfer.checked ? 3 : joint.checked ? 7 : 5, pick = want ?? P.addTerms(start.value, len); grad.replaceChildren(...Array.from({ length: 11 }, (_, i) => P.addTerms(start.value, i + 1)).map((t) => h('option', { value: t, selected: t === pick }, termLabel(t)))); };
    fill(pr.grad); for (const x of [start, joint, transfer]) x.addEventListener('change', () => fill());
    const aim = h('select.input', [0, 1, 2, 3, 4, 5, 6].map((n) => h('option', { value: String(n), selected: n === blAim() }, n ? String(n) : 'No target')));
    return h('form.stack', { onSubmit: (e) => { e.preventDefault(); onSave({ start: start.value, grad: grad.value, joint: joint.checked, transfer: transfer.checked }, +aim.value); } },
      h('label', 'First term at YLS', start), h('label.plan-check', joint, 'I am in a joint degree program'), h('label.plan-check', transfer, 'I transferred in, so I start as a 2L'), h('label', 'Last term before graduation', grad),
      pr.start && h('label', 'Black-letter courses to aim for each year', aim, h('span.muted.small', 'Two a year is common advice, not a rule.')),
      h('button.btn.primary', { type: 'submit' }, pr.start ? 'Save' : 'Build my board'));
  }
  const blAim = () => S().prefs.plan?.blYear ?? P.BL_PER_YEAR;
  const openDates = () => { const close = open('Your dates', datesForm((p, aim) => { close(); setDates(p, 'Dates saved.'); if (aim !== blAim()) store.update('plan', (s) => { (s.prefs.plan ??= {}).blYear = aim; }); })); };
  function setup() {
    const c = P.classChoices(D.next);
    mountIn(page, h('h1', 'All of law school'), h('section.plan-ask', h('h2', 'When did you start at YLS?'),
      h('div.plan-years', c.map((x) => h('button.btn', { type: 'button', onClick: () => { active = null; setDates({ start: x.start, grad: x.grad, joint: false, transfer: false }, `Your board runs from ${termLabel(x.start)} to ${termLabel(x.grad)}.`); } }, h('strong', x.label), h('span.muted.small', x.text)))),
      h('details', h('summary', 'Joint degree, transfer or a different graduation term'), datesForm((p) => setDates(p, 'Your board is ready.'))),
      h('p.muted.small', 'We add the required first-term courses for you. Everything stays in your browser, and you can change it later.')));
  }

  // ---- cards
  const bl = (e) => e.g && D.group.has(e.g) && isBlackLetter(D.group.get(e.g), S());
  const update = (term, i, msg, fn) => act(msg, (s) => fn(s.plan[term][i]));
  function moveTo(from, i, to) { const e = S().plan[from][i], dup = e.g && S().plan[to]?.some((x) => x.g === e.g); act(dup ? `${termLabel(to)} already had ${P.titleOf(e, D)}, so this copy was removed.` : `Moved ${P.titleOf(e, D)} to ${termLabel(to)}.`, (s) => P.move(s, from, i, to, D)); }
  function termChoices(g, cur, pick) { // one button per term, with what we know about the course there
    return h('ul.plan-terms', terms().filter((t) => t !== cur).map((t) => {
      const st = g && P.status({ g }, t, terms(), D), u = P.totalUnits(S().plan[t], t, D);
      return h('li', h('button.btn', { type: 'button', onClick: () => pick(t) }, h('span.grow', h('strong', termLabel(t)), h('span.muted.small', ` ${count(u, 'unit')} now`)), st?.text && h('span.tag' + (st.k === 'estimate' ? '.guess' : st.ok ? '.ok' : '.warn'), st.text)));
    }));
  }
  const openMove = (term, i) => { const e = S().plan[term][i]; const close = open('Move ' + P.titleOf(e, D), termChoices(e.g, term, (t) => { close(); moveTo(term, i, t); })); };
  function secLabel(o) { const part = o.title.includes(':') ? o.title.split(':').pop().trim() : 'Section ' + o.sec; return [part, o.prof.join(', ') || 'Professor not posted', o.m?.length && meets(o.m)].filter(Boolean).join(' · '); }
  function openOptions(term, i) {
    const e = S().plan[term][i], g = D.group.get(e.g), o = g && (P.offeringOf(e, term, D) ?? g.off.at(-1)), u = P.unitsOf(e, term, D), b = bl(e), name = 'tag' + i;
    const title = !e.g && h('input.input', { value: e.custom ?? '', required: true, maxlength: 120 });
    const units = u.lo !== u.hi && h('select.input', Array.from({ length: Math.round((u.hi - u.lo) * 2) + 1 }, (_, k) => u.lo + k / 2).filter((n) => !e.g || Number.isInteger(n)).map((n) => h('option', { value: String(n), selected: n === u.v }, count(n, 'unit'))));
    const note = { exp: o && !o.req.includes('exp') && 'The catalog does not list this course as experiential.', pr: o && !o.req.includes('pr') && 'The catalog does not list this course for professional responsibility.', sp: 'Needs the instructor to agree.', saw: 'Needs a faculty supervisor and approval.' };
    const radio = (v, text, sub) => h('label.plan-check', h('input', { type: 'radio', name, value: v, checked: (e.tag ?? '') === v }), h('span', text, sub && h('span.muted.small', ' ' + sub)));
    const tags = h('fieldset', h('legend', 'Count this course toward'), radio('', 'Nothing chosen'), Object.entries(P.TAGS).map(([k, t]) => radio(k, t, note[k])), h('p.muted.small', 'One course can count toward only one of these.'));
    const black = b && h('select.input', [['auto', `Use our estimate${b.userSet ? '' : b.v ? ' (black letter)' : ' (not black letter)'}`], ['yes', 'Black letter'], ['no', 'Not black letter']].map(([v, t]) => h('option', { value: v, selected: v === (b.userSet ? (b.v ? 'yes' : 'no') : 'auto') }, t)));
    const close = open('Options', h('form.stack', { onSubmit: (ev) => {
      ev.preventDefault(); const v = tags.querySelector(':checked')?.value; close();
      const before = JSON.parse(JSON.stringify(S()));
      store.update('plan', (s) => { const x = s.plan[term][i]; if (title) x.custom = title.value.trim() || x.custom; if (units) x.u = +units.value; v ? (x.tag = v) : delete x.tag; });
      if (black && black.value !== (b.userSet ? (b.v ? 'yes' : 'no') : 'auto')) setBlackLetter(store, e.g, { auto: null, yes: true, no: false }[black.value]);
      toast('Options saved.', { label: 'Undo', onClick: () => store.replaceAll(before) });
    } }, h('p', h('strong', P.titleOf(e, D))), title && h('label', 'Title', title), units && h('label', 'Units', units), tags, black && h('label', 'Black letter', black, h('span.muted.small', 'This is a judgment call. ' + (b.why || ''))), h('button.btn.primary', { type: 'submit' }, 'Save')));
  }
  function card(e, i, term, placed) {
    const st = P.status(e, term, terms(), D), title = P.titleOf(e, D), g = D.group.get(e.g), o = g && P.offeringOf(e, term, D), u = P.unitsOf(e, term, D), b = bl(e), secs = g ? P.sections(e.g, term, D) : [];
    const guess = st.k === 'estimate' && likelyTeacher(g, seasonOf(term), D), twin = (placed.get(e.g) ?? []).filter((t) => t !== term), k = (x) => ({ 'data-f': `${term}|${i}|${x}`, 'aria-label': `${x === 'move' ? 'Move' : x === 'opt' ? 'Options for' : 'Remove'} ${title}` });
    const who = o ? o.prof.join(', ') : guess ? `Likely ${guess.name}, estimate` : !e.g ? P.KINDS[e.kind] ?? 'Added by you' : '';
    return h('li.plan-card', { draggable: 'true', onDragstart: (ev) => { drag = { term, i }; ev.dataTransfer.effectAllowed = 'move'; ev.dataTransfer.setData('text/plain', title); ev.currentTarget.classList.add('dragging'); }, onDragend: (ev) => { drag = null; ev.currentTarget.classList.remove('dragging'); } },
      h('div.plan-title', g ? h('a', { href: '#/course/' + encodeURIComponent(e.g), draggable: 'false' }, title) : h('strong', title)),
      h('div.muted.small', unitText(u), who && [' · ', guess ? h('span', { title: guess.why }, who) : who]),
      h('div.plan-tags', st.k === 'listed' && term !== D.next ? null : st.text && h('span.tag' + (st.k === 'estimate' ? '.guess' : st.ok ? '.ok' : '.warn'), st.text),
        b?.v && h('span.tag' + (b.userSet ? '' : '.guess'), { title: b.why || null }, b.userSet ? 'Black letter' : 'Black letter, estimate'), e.tag && h('span.tag', 'Counts for ' + P.TAG_SHORT[e.tag]), o && evalBadge(o)),
      secs.length > 1 && h('select.input.plan-sec', { 'aria-label': 'Section of ' + title, 'data-f': `${term}|${i}|sec`, onChange: (ev) => { const v = ev.target.value; update(term, i, 'Section saved.', (x) => { v ? (x.crn = v) : delete x.crn; }); } },
        h('option', { value: '' }, `Choose from ${secs.length} sections`), secs.map((s) => h('option', { value: s.crn, selected: s.crn === e.crn }, secLabel(s)))),
      st.warn && h('div.plan-warn', icon('warn'), h('span', st.warn)),
      st.warn && st.to && btn('.plan-fix', 'Move to ' + termLabel(st.to), () => moveTo(term, i, st.to), { 'data-f': `${term}|${i}|fix` }),
      twin.length > 0 && h('div.muted.small', 'Also placed in ' + twin.map(termLabel).join(', ') + '.'),
      h('div.plan-acts.no-print', btn('.link', 'Move', () => openMove(term, i), k('move')), btn('.link', 'Options', () => openOptions(term, i), k('opt')), h('span.grow'),
        btn('.link.icon-btn', icon('x'), () => act(`Removed ${title}.`, (s) => P.remove(s, term, i)), k('del'))));
  }

  // ---- adding
  function openPicker(term) {
    const listed = D.term.has(term), season = seasonOf(term), note = h('div.plan-note', { role: 'status' }), list = h('ul.plan-pick'), more = h('div'), on = new Set(); let shown = 30;
    const FILTERS = [['bl', 'Black letter', (g) => isBlackLetter(g, S()).v], ['exp', 'Experiential', (g) => last(g).req.includes('exp')], ['pr', 'Professional responsibility', (g) => last(g).req.includes('pr')], ['small', '15 seats or fewer', (g) => last(g).cap > 0 && last(g).cap <= 15], ['paper', 'Paper', (g) => /paper/i.test(last(g).ev ?? '')]];
    const last = (g) => P.sections(g.id, term, D)[0] ?? g.off.at(-1);
    const q = h('input.input', { type: 'search', placeholder: 'Course, topic or shorthand', 'aria-label': 'Search courses', autofocus: true, onInput: () => { shown = 30; draw(); } });
    const chips = h('div.row', FILTERS.map(([k, t]) => btn('', t, (ev) => { on.has(k) ? on.delete(k) : on.add(k); ev.currentTarget.setAttribute('aria-pressed', String(on.has(k))); shown = 30; draw(); }, { 'aria-pressed': 'false' })));
    function row({ g, p, placed }) {
      const secs = P.sections(g.id, term, D), here = placed?.includes(term), like = { must: 'Must take', want: 'Want', maybe: 'Maybe', no: 'Marked no' }[S().interest[g.id]], b = isBlackLetter(g, S()), lt = !listed && likelyTeacher(g, season, D);
      const past = teachers(g, D).filter((t) => t.name !== lt?.name).slice(0, 3).map((t) => t.name);
      const who = secs.length ? [...new Set(secs.flatMap((s) => s.prof))].join('; ') : [lt && `Likely ${lt.name}, estimate`, past.length && `${lt ? 'Also taught' : 'Taught'} by ${past.join(', ')}`].filter(Boolean).join('. ');
      return h('li', h('div.grow', h('strong', g.title), h('div.muted.small', [unitText(P.unitsOf({ g: g.id }, term, D)), who].filter(Boolean).join(' · ')),
        h('div.plan-tags', listed ? h('span.tag' + (p ? '.ok' : '.warn'), p ? (secs.length > 1 ? `${secs.length} sections listed` : 'Listed') : 'Not listed') : h('span.tag.guess', `${chance(p)} in ${season}, estimate`), like && h('span.tag', like), b.v && h('span.tag' + (b.userSet ? '' : '.guess'), b.userSet ? 'Black letter' : 'Black letter, estimate'), last(g).req.includes('exp') && h('span.tag', 'Experiential'), last(g).req.includes('pr') && h('span.tag', 'Professional responsibility'), placed && !here && h('span.tag', 'Placed in ' + placed.map(termLabel).join(', ')))),
        btn(here ? '' : '.primary', here ? 'Added' : 'Add', () => { const undo = store.update('plan', (s) => P.add(s, term, P.makeEntry(g.id, term, D))); done(`Added ${g.title}.`, undo); }, { disabled: here, 'aria-label': `${here ? 'Added' : 'Add'} ${g.title}` }));
    }
    function done(msg, undo) { mountIn(note, `${msg} ${termLabel(term)} now has ${count(P.totalUnits(S().plan[term], term, D), 'unit')}. `, btn('.link', 'Undo', () => { undo(); mountIn(note, 'Undone.'); draw(); })); draw(); }
    function draw() {
      const text = q.value.trim(), hits = text ? search.groups(text) : null; let r = P.rankFor(term, S(), D, hits ?? undefined);
      for (const [k, , f] of FILTERS) if (on.has(k)) r = r.filter((x) => f(x.g));
      list.replaceChildren(...r.slice(0, shown).map(row)); if (!r.length) list.append(h('li.muted', 'No course matches. Try fewer words or remove a filter.'));
      mountIn(more, r.length > shown && btn('', `Show more (${r.length - shown} left)`, () => { shown += 60; draw(); }));
    }
    draw();
    open('Add to ' + termLabel(term), h('div.stack', h('p.muted.small', listed ? `These come from the ${termLabel(term)} course listing.` : `The ${termLabel(term)} list is not out yet. The chances below are our estimates from past terms.`), q, chips, note, list, more), { wide: true });
  }
  function openCustom(term) {
    const title = h('input.input', { required: true, maxlength: 120 }), kind = h('select.input', Object.entries(P.KINDS).map(([k, t]) => h('option', { value: k }, t))), u = h('input.input', { type: 'number', min: 0, max: 16, step: 0.5, value: '3' });
    const close = open('Add something else to ' + termLabel(term), h('form.stack', { onSubmit: (e) => { e.preventDefault(); if (!title.value.trim()) return; close(); act(`Added ${title.value.trim()}.`, (s) => P.add(s, term, { g: null, custom: title.value.trim(), u: +u.value || 0, kind: kind.value })); } },
      h('label', 'What is it?', kind), h('label', 'Title', title), h('label', 'Law School units', u), h('p.muted.small', 'Ask the registrar how many units count toward your degree.'), h('button.btn.primary', { type: 'submit' }, 'Add')));
  }

  // ---- term columns
  function sync(term) { // ties this column to the active schedule on the Next semester page
    const picks = store.picksOf(term), list = S().plan[term] ?? [], d = P.syncDiff(list, picks, term, D); if (!picks.length && !list.some((e) => e.g)) return null;
    const x = store.schedOf(term), name = `schedule ${x.list[x.active]?.name ?? 'A'}`, use = () => act(`Copied ${name} into this plan.`, (s) => { s.plan[term] = P.planFromSchedule(s.plan[term], store.picksOf(term, undefined, s), term, D); });
    const send = () => act(`Copied this plan into ${name}.`, (s) => { const sc = (s.sched[term] ??= store.schedOf(term, s)); sc.list[sc.active].picks = P.scheduleFromPlan(s.plan[term], term, D); });
    if (d.same) return h('div.plan-sync.small', icon('link'), h('span', `Matches ${name}. `, h('a', { href: '#/next' }, 'Open Next semester')));
    const names = (l) => l.join(', '), open1 = new Set(d.unchosen.map((e) => e.g)), sched = d.onlySched.map((c) => D.offering.get(term + '-' + c)).filter((o) => !open1.has(o.g)), extra = d.onlyPlan.filter((e) => !d.unchosen.includes(e)), can = P.scheduleFromPlan(list, term, D);
    return h('div.plan-sync.differs.small', h('div', h('strong', picks.length && list.length ? `This differs from ${name} on Next semester.` : picks.length ? `Your ${name} on Next semester has ${count(picks.length, 'course')}.` : 'Your Next semester schedule is empty.')),
      list.length > 0 && sched.length > 0 && h('div', 'Only in the schedule: ' + names(sched.map((o) => o.title)) + '.'),
      picks.length > 0 && extra.length > 0 && h('div', 'Only here: ' + names(extra.map((e) => P.titleOf(e, D))) + '.'),
      d.unchosen.length > 0 && h('div', 'Section not chosen, or course not listed: ' + names(d.unchosen.map((e) => P.titleOf(e, D))) + '.'),
      h('div.row.no-print', picks.length > 0 && btn('', list.length ? 'Use the schedule' : 'Import the schedule', use, { 'data-f': term + '|use' }), can.length > 0 && btn('', 'Use this plan', send, { 'data-f': term + '|send' })));
  }
  function column(term, placed, rows) {
    const list = S().plan[term] ?? [], ph = P.phase(term, D), u = P.totalUnits(list, term, D), most = P.maxUnits(list, term, D), first = term === S().profile.start && !P.isTransfer(S()), black = list.filter((e) => bl(e)?.v).length, a = rows.get(term), warns = !list.length ? [] : a ? a.warnings.map((w) => w.text ?? w) : P.termWarnings(list, term, S(), D);
    const drop = (ev) => { ev.preventDefault(); ev.currentTarget.classList.remove('over'); const x = drag; drag = null; if (!x) return; if (x.g) act(`Added ${D.group.get(x.g).title} to ${termLabel(term)}.`, (s) => P.add(s, term, P.makeEntry(x.g, term, D))); else if (x.term !== term) moveTo(x.term, x.i, term); };
    return h('section.plan-term.' + ph, { 'data-term': term, 'data-on': term === active, 'aria-label': termLabel(term), onDragover: (ev) => { if (drag) { ev.preventDefault(); ev.currentTarget.classList.add('over'); } }, onDragleave: (ev) => { if (!ev.currentTarget.contains(ev.relatedTarget)) ev.currentTarget.classList.remove('over'); }, onDrop: drop },
      h('header', h('h3', termLabel(term)), h('span.tag', { taken: 'Taken', next: 'Next semester', future: 'Planned' }[ph])),
      ph === 'next' && sync(term),
      list.length ? h('ul.plan-cards', list.map((e, i) => card(e, i, term, placed))) : h('p.muted.small.plan-none', ph === 'taken' ? 'Add what you took so your requirements add up.' : 'Nothing planned yet.'),
      h('div.row.no-print', btn('', [icon('plus'), 'Add a course'], () => openPicker(term), { 'data-f': term + '|add', 'aria-label': 'Add a course to ' + termLabel(term) }), btn('.link', 'Something else', () => openCustom(term), { 'data-f': term + '|other', 'aria-label': 'Add something else to ' + termLabel(term) })),
      h('footer', h('div.plan-units', h('strong', span(u, most)), h('span.muted.small', first ? '17 is standard this term' : `${P.LOW} to ${P.HIGH} is usual`), h('span.grow'), h('span.small', `${black} black letter`)),
        h('div.plan-meter', { 'aria-hidden': 'true' }, h('i' + (u > (first ? 17 : P.HIGH) ? '.over' : u >= P.LOW ? '.good' : ''), { style: { width: Math.min(100, (u / 20) * 100) + '%' } })), warns.map((w) => h('div.plan-warn', icon('warn'), h('span', w)))));
  }
  function shelfPanel(ts) {
    const items = P.shelf(S(), ts, D);
    return h('section.plan-shelf.panel.no-print', h('h2', 'Not placed yet'), items.length ? h('ul', items.map(({ g, v, best }) => { const t = D.group.get(g).title, put = (to) => act(`Added ${t} to ${termLabel(to)}.`, (s) => P.add(s, to, P.makeEntry(g, to, D)));
      return h('li', { draggable: 'true', onDragstart: (ev) => { drag = { g }; ev.dataTransfer.effectAllowed = 'move'; ev.dataTransfer.setData('text/plain', t); }, onDragend: () => { drag = null; } }, h('a', { href: '#/course/' + encodeURIComponent(g), draggable: 'false' }, t),
        h('div.small.muted', v === 'must' ? 'Must take. ' : 'Want to take. ', best ? `Best term: ${termLabel(best.t)} (${best.listed ? 'listed' : chance(best.p).toLowerCase() + ', estimate'})${best.over ? ', though it puts you over 16 units' : ''}.` : 'We see no likely term before you graduate.'),
        h('div.row', best && btn('', 'Add to ' + termLabel(best.t), () => put(best.t), { 'data-f': `shelf|${g}|best` }), btn('.link', 'Choose a term', () => { const close = open('Place ' + t, termChoices(g, null, (to) => { close(); put(to); })); }, { 'data-f': `shelf|${g}|pick`, 'aria-label': 'Choose a term for ' + t }))); }))
      : h('p.muted.small', 'Courses you mark "must take" or "want" wait here until you place them. ', h('a', { href: '#/courses' }, 'Browse courses')));
  }

  function render() {
    const st = S(); if (!st.profile.start) return setup();
    const ts = terms(), key = document.activeElement?.dataset?.f, years = P.yearsOf(ts, P.isTransfer(st)), placed = P.placedIn(st, ts); if (!ts.includes(active)) active = ts.includes(D.next) ? D.next : ts[0];
    let rows = new Map(); try { rows = new Map(audit(st, D).terms.map((t) => [t.code, t])); } catch (e) { console.error(e); }
    reqs ? reqs.refresh() : (reqs = reqsPanel({ D, store }));
    const lost = Object.entries(st.plan).filter(([t]) => !ts.includes(t)).reduce((n, [, l]) => n + l.length, 0), sum = (f) => ts.filter(f).reduce((n, t) => n + P.totalUnits(st.plan[t], t, D), 0), curYear = years.find((y) => y.terms.includes(active));
    const pick = (t, k) => { active = t; render(); focusKey(k); }, aim = blAim();
    mountIn(page, h('header.plan-head', h('div.grow', h('h1', 'All of law school'), h('p.muted', `${termLabel(ts[0])} to ${termLabel(ts.at(-1))}. ${count(sum((t) => t < D.next), 'unit')} taken, ${sum((t) => t >= D.next)} planned. `, btn('.link.no-print', 'Change dates', openDates, { 'data-f': 'top|dates' }))),
      h('div.row.no-print', btn('.primary', 'Suggest a plan', () => openPlanBuilder({ D, store }), { 'data-f': 'top|suggest' }), shareButton({ D, store, kind: 'plan' }), btn('', 'Print', () => window.print(), { 'data-f': 'top|print' }))),
      lost > 0 && h('p.plan-warn', icon('warn'), h('span', `${count(lost, 'course is', 'courses are')} saved in terms outside these dates. Change your dates to see them.`)),
      h('nav.plan-tabs.no-print', { 'aria-label': 'Choose a term' }, h('div.seg', years.map((y) => btn('', y.label, () => pick(y.terms.includes(D.next) ? D.next : y.terms[0], 'tab|' + y.label), { 'aria-pressed': String(y === curYear), 'data-f': 'tab|' + y.label }))), h('div.seg', curYear.terms.map((t) => btn('', termLabel(t), () => pick(t, 'tab|' + t), { 'aria-pressed': String(t === active), 'data-f': 'tab|' + t })))),
      h('div.plan-layout', h('div.plan-board', years.map((y) => { const n = y.terms.flatMap((t) => st.plan[t] ?? []).filter((e) => bl(e)?.v && !P.REQUIRED.includes(e.g)).length;
        return h('section.plan-year', { 'data-on': y === curYear, 'aria-label': y.label }, h('div.plan-yhead', h('h2', y.label), h('span.muted.small', { title: 'Two a year is common advice, not a rule. Required first-term courses are not counted here.' }, aim ? `Black letter by choice: ${n}, aiming for ${aim}` : `Black letter by choice: ${n}`)), h('div.plan-cols', y.terms.map((t) => column(t, placed, rows)))); })),
        h('aside.plan-side', shelfPanel(ts), reqs.el)));
    if (!document.querySelector('dialog[open]')) focusKey(key);
  }
  // A board that has never been filled in starts with the required first term.
  { const { start } = S().profile; if (start && !P.isTransfer(S()) && !S().plan[start]) store.update('plan', (s) => { s.plan[start] = P.prefill(D); }); }
  render(); const off = store.subscribe(render);
  return { unmount() { off(); reqs?.unmount?.(); dlg?.(); } };
}
