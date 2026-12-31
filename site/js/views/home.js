// Home. A first visit asks when the student started; after that it is a summary of their own plan.
import { h, mountIn, dialog, icon, toast } from '../lib/dom.js';
import { date, nextTermCode, seasonOf, termLabel } from '../lib/format.js';

const HOUR = 36e5, MD = { month: 'short', day: 'numeric' };
const plural = (n, one, many = one + 's') => `${n} ${n === 1 ? one : many}`;
export const gradFor = (start, years = 3) => { let t = start; for (let i = 1; i < years * 2; i++) t = nextTermCode(t); return t; };
// The academic year (by its fall) that the newest listed term belongs to.
const fallYear = (t) => +t.slice(0, 4) - (seasonOf(t) === 'spring' ? 1 : 0);
export const classYear = (start, term) => fallYear(term) - fallYear(start) + 1;

export function mount(el, { D, store }) {
  const page = h('div.page.home'); el.append(page);
  let alive = true, parts = null, drawing = 0;
  // Loaded only for students who have something to summarize, and each on its own, so one failure cannot blank the page.
  const loadParts = () => (parts ??= Promise.all(['../lib/schedule.js', '../lib/requirements.js', '../lib/bids.js', '../components/week.js', '../components/offer.js', '../components/changes.js']
    .map((f) => import(f).catch((e) => { console.error(e); return {}; })))
    .then(([sched, reqs, bids, week, offer, changes]) => ({ sched, reqs, bids, week, offer, changes })));

  let refocus = false;
  async function draw(focus) {
    const my = ++drawing, s = store.get(); refocus ||= !!focus; // a second change can arrive before the first is drawn
    const used = s.profile.start || Object.keys(s.interest).length || Object.values(s.plan).some((x) => x?.length) || Object.values(s.sched).some((x) => x?.list?.some((l) => l.picks?.length));
    if (!used) mountIn(page, ...welcome());
    else { const p = await loadParts(); if (!alive || my !== drawing) return; if (document.activeElement?.matches('.home h1')) refocus = true; mountIn(page, ...dashboard(s, p)); }
    if (refocus) { refocus = false; const t = page.querySelector('h1'); t.tabIndex = -1; t.focus({ preventScroll: true }); scrollTo(0, 0); }
  }

  const setProfile = (v) => store.update('profile', (s) => { Object.assign(s.profile, v); });

  function startQuestion(title) {
    const y = fallYear(D.next);
    return h('section.home-ask', h('h2', title),
      h('div.home-years', [0, 1, 2].map((i) => { const start = `${y - i}03`;
        return h('button.btn', { type: 'button', onClick: () => setProfile({ start, grad: gradFor(start), joint: false }) }, h('strong', termLabel(start)), h('span', `${i + 1}L in ${D.nextTerm.label}`)); }),
      h('button.btn.link', { type: 'button', onClick: timeline }, 'Joint degree, transfer or other timeline')),
      h('p.muted.small', 'This sets up your terms through graduation. You can change it at any time.'));
  }

  function timeline() {
    const { start, grad, joint } = store.get().profile, y = fallYear(D.next);
    const starts = []; for (let t = `${y - 5}03`; t <= `${y + 1}03`; t = nextTermCode(t)) starts.push(t);
    if (start && !starts.includes(start)) starts.unshift(start);
    const from = h('select.input', { id: 'home-start' }, starts.map((t) => h('option', { value: t }, termLabel(t))));
    const to = h('select.input', { id: 'home-grad' }), both = h('input', { type: 'checkbox', checked: !!joint });
    const fill = (want) => { const ts = [from.value]; while (ts.length < 12) ts.push(nextTermCode(ts.at(-1))); to.replaceChildren(...ts.map((t) => h('option', { value: t }, termLabel(t)))); to.value = ts.includes(want) ? want : gradFor(from.value, both.checked ? 4 : 3); };
    from.value = start ?? `${y}03`; fill(grad);
    from.addEventListener('change', () => fill()); both.addEventListener('change', () => fill());
    dialog('Your time at YLS', (close) => h('form.stack', { onSubmit: (e) => { e.preventDefault(); close(); setProfile({ start: from.value, grad: to.value, joint: both.checked }); toast('Your terms are saved.'); } },
      h('label.stack.home-field', 'First term at YLS', from), h('label.stack.home-field', 'Last term before you graduate', to),
      h('label.home-check', both, 'I am in a joint degree program'),
      h('p.muted.small', 'If you transferred, choose your first term at YLS.'),
      h('div.row', h('button.btn.primary', { type: 'submit' }, 'Save'), h('button.btn', { type: 'button', onClick: close }, 'Cancel'))));
  }

  function checked() {
    if (!D.checkedAt) return null;
    const at = new Date(D.checkedAt), old = Date.now() - at > 36 * HOUR;
    const when = at.toLocaleString('en-US', { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' });
    return h('p.small.home-checked' + (old ? '.old' : ''), old && icon('warn'), old ? `The catalog was last read ${when}. Recent changes may be missing, so confirm on YLS:Courses.` : `Catalog last checked ${when}.`);
  }

  const steps = (s) => [
    ['Mark the courses you want', 'Search the catalog and mark each one must, want or maybe.', '#/courses', 'Browse courses', Object.values(s.interest).some((v) => v !== 'no')],
    [`Build ${D.nextTerm.label}`, 'Choose sections that fit together. Clashes show as you go.', '#/next', `Plan ${D.nextTerm.label}`, store.picksOf(D.next).length > 0],
    ['Sketch your other terms', 'Place the courses that tend to come back, and see what your degree still needs.', '#/plan', 'Plan all of law school', Object.entries(s.plan).some(([t, x]) => t !== D.next && x?.length)],
  ];
  const stepList = (s, left) => h('ol.home-steps', steps(s).filter((x) => !left || !x[4]).map(([t, why, href, go, done]) => h('li' + (done ? '.done' : ''),
    h('span.home-mark', done ? icon('check', 'Done') : null), h('div', h('h3', t), !done && h('p', why)), h('a', { href }, go))));

  function welcome() {
    const list = D.byTerm.get(D.next) ?? [], next = D.nextTerm.label;
    return [h('h1', 'Plan your courses at Yale Law School'),
      h('p.home-lead', 'An unofficial planner built by students. No account needed: your picks stay in this browser.'),
      startQuestion('When did you start?'),
      h('div.home-jobs',
        h('section', h('h2', 'Next semester'), h('p', `${next} lists ${plural(new Set(list.map((o) => o.g)).size, 'course')} in ${plural(list.length, 'section')}. Pick sections, see clashes and exam dates, and compare up to three schedules.`), checked(), h('a.btn', { href: '#/next' }, `Plan ${next}`)),
        h('section', h('h2', 'All of law school'), h('p', `Lay out every term through graduation, using ${D.terms.length} terms of past listings to see which courses come back and who has taught them.`), h('p.small.muted', 'Future terms are estimates until the catalog lists them.'), h('a.btn', { href: '#/plan' }, 'Plan all of law school'))),
      h('section', h('h2', 'A good order to work in'), stepList(store.get()))];
  }

  const safe = (fn) => { try { return fn(); } catch (e) { console.error(e); return null; } };

  function dashboard(s, p) {
    const { start, grad } = s.profile, yr = start ? classYear(start, D.next) : 0, todo = steps(s).some((x) => !x[4]);
    return [h('header.home-head', h('h1', 'Your course plan'),
      start && h('p.muted', `${yr >= 1 && yr <= 3 && !s.profile.joint ? `${yr}L, started` : 'Started'} ${termLabel(start)}${grad ? `, graduating ${termLabel(grad)}` : ''}. `, h('button.btn.link', { type: 'button', onClick: timeline }, 'Change'))),
      !start && startQuestion('When did you start?'), banner(p),
      todo && h('section.home-todo', h('h2', 'What to do next'), stepList(s, true)),
      h('div.home-cols', h('div', safe(() => schedule(s, p))), h('div', safe(() => degree(s, p)), safe(() => unplaced(s)), safe(() => dates(p))))].filter(Boolean);
  }

  let bannerSlot = null; // kept between redraws so it does not flicker
  function banner(p) {
    if (!bannerSlot) { bannerSlot = h('div.home-banner'); Promise.resolve().then(() => p.changes.changeBanner?.({ D, store })).then((n) => n && bannerSlot.append(n)).catch((e) => console.error(e)); }
    return bannerSlot;
  }

  function schedule(s, p) {
    const sc = store.schedOf(D.next, s), crns = store.picksOf(D.next, undefined, s);
    const list = crns.map((c) => D.offering.get(`${D.next}-${c}`)).filter(Boolean), gone = crns.length - list.length;
    const head = h('div.home-sec', h('h2', D.nextTerm.label), h('a', { href: '#/next' }, list.length ? 'Edit schedule' : 'Build a schedule'));
    if (!crns.length) return h('section', head, h('p.muted', `No classes chosen yet. ${D.nextTerm.label} lists ${plural((D.byTerm.get(D.next) ?? []).length, 'section')}.`), checked());
    const t = p.sched.totals?.(list), bad = p.sched.conflicts?.(list) ?? [], ex = (p.sched.examIssues?.(list) ?? []).filter((x) => x.k === 'overlap');
    const name = sc.list[sc.active]?.name, noTime = list.filter((o) => !o.m?.length);
    return h('section', head,
      h('p.home-facts', h('strong', t ? (t.lo === t.hi ? plural(t.lo, 'unit') : `${t.lo}–${t.hi} units`) : ''), ` in ${plural(list.length, 'class', 'classes')}${name ? `, schedule ${name}` : ''}`),
      (bad.length || ex.length || gone) ? h('ul.home-warn', bad.map(([a, b]) => h('li', icon('warn'), `${a.title} and ${b.title} meet at the same time.`)), ex.map((x) => h('li', icon('warn'), x.text)),
        gone > 0 && h('li', icon('warn'), `${plural(gone, 'class', 'classes')} you chose ${gone === 1 ? 'is' : 'are'} no longer in the catalog.`)) : h('p.home-fine', icon('check'), 'No class times clash.'),
      safe(() => p.week.week?.({ offerings: list, compact: true, onPick: (o) => p.offer.openOffering?.(o, { D, store }) })?.el),
      noTime.length > 0 && h('p.small.muted', `No set meeting time: ${noTime.map((o) => o.title).join(', ')}.`), checked());
  }

  const STATUS = { done: ['Done', 'ok'], ontrack: ['Planned', ''], short: ['Not yet planned', ''], over: ['Over the limit', 'warn'] };
  function degree(s, p) {
    const items = (p.reqs.audit?.(s, D)?.items ?? []).filter((x) => STATUS[x.status]);
    if (!items.length) return null;
    const ok = (x) => x.status === 'done' || x.status === 'ontrack', met = items.filter(ok), open = items.filter((x) => !ok(x));
    const label = (x) => { const n = (x.have ?? 0) + (x.planned ?? 0); return x.status === 'short' && x.need > 2 && n > 0 ? `${n} of ${x.need}` : STATUS[x.status][0]; };
    return h('section', h('div.home-sec', h('h2', 'Degree progress'), h('a', { href: '#/plan' }, 'See details')),
      h('p.muted', `${met.length} of ${items.length} requirements done or planned.`),
      open.length > 0 && h('ul.home-reqs', open.map((x) => h('li', h('span', x.title), h('span.tag' + (STATUS[x.status][1] && '.' + STATUS[x.status][1]), label(x))))),
      met.length > 0 && open.length > 0 && h('p.home-fine', icon('check'), h('span', `Done or planned: ${met.map((x) => x.title).join(', ')}.`)),
      h('p.small.muted', 'The registrar and your Degree Audit have the final word.'));
  }

  function unplaced(s) {
    const placed = new Set(Object.values(s.plan).flat().map((e) => e?.g).filter(Boolean));
    for (const t of Object.keys(s.sched)) for (const c of store.picksOf(t, undefined, s)) { const o = D.offering.get(`${t}-${c}`); if (o) placed.add(o.g); }
    const left = (v) => Object.keys(s.interest).filter((g) => s.interest[g] === v && !placed.has(g) && D.group.has(g)), must = left('must'), want = left('want');
    if (!must.length && !want.length) return null;
    const all = [...must.map((g) => [g, 'Must']), ...want.map((g) => [g, 'Want'])];
    return h('section', h('div.home-sec', h('h2', 'Not placed yet'), h('a', { href: '#/plan' }, 'Place them')),
      h('p.muted', [must.length && plural(must.length, 'must-take course'), want.length && plural(want.length, 'wanted course')].filter(Boolean).join(' and ') + ' without a term.'),
      h('ul.home-list', all.slice(0, 6).map(([g, k]) => h('li', h('a', { href: '#/course/' + encodeURIComponent(g) }, D.group.get(g).title), h('span.muted.small', k)))),
      all.length > 6 && h('p.small.muted', `And ${all.length - 6} more.`));
  }

  function dates(p) {
    const K = p.bids.datesFor?.(D.next) ?? p.bids.KEY_DATES?.filter?.((x) => !x.term || x.term === D.next); if (!K) return null;
    const now = new Date(), today = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
    const list = K.map((x) => ({ on: x.start, end: x.end, text: x.label, approx: x.approx }))
      .filter((x) => /^\d{4}-\d\d-\d\d/.test(x.on ?? '') && x.text && (x.end ?? x.on).slice(0, 10) >= today).sort((a, b) => a.on.localeCompare(b.on)).slice(0, 5);
    if (!list.length) return null;
    return h('section', h('div.home-sec', h('h2', 'Key dates'), h('a', { href: '#/bid' }, 'Bidding')),
      h('ul.home-dates', list.map((x) => h('li', h('span', x.end && x.end.slice(0, 10) !== x.on.slice(0, 10) ? `${date(x.on, MD)} to ${date(x.end, MD)}` : date(x.on)), h('span', x.text, x.approx && [' ', h('span.tag.guess', 'Estimate')])))),
      h('p.small.muted', 'Confirm dates with the registrar.'));
  }

  draw();
  const off = store.subscribe((_, what) => draw(what === 'profile'));
  return { unmount() { alive = false; off(); } };
}
