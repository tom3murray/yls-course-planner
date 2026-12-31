// Home. A first visit asks one question and offers two actions. After that: the next step, the schedule, the degree, what changed.
import { h, mountIn, dialog, icon, toast } from '../lib/dom.js';
import { date, nextTermCode, seasonOf, termLabel } from '../lib/format.js';

const MD = { month: 'short', day: 'numeric' };
const plural = (n, one, many = one + 's') => `${n} ${n === 1 ? one : many}`;
export const gradFor = (start, years = 3) => { let t = start; for (let i = 1; i < years * 2; i++) t = nextTermCode(t); return t; };
// The academic year (by its fall) that the newest listed term belongs to.
const fallYear = (t) => +t.slice(0, 4) - (seasonOf(t) === 'spring' ? 1 : 0);
// 1 for a 1L and so on, or 0 when no label fits. Terms away do not count, and a transfer student arrives as a 2L.
export function classYear(start, term, { away = [], transfer = false } = {}) {
  if (!start || term < start || away.includes(term)) return 0;
  let n = 0; for (let t = start; t <= term; t = nextTermCode(t)) if (!away.includes(t)) n++;
  const y = Math.ceil(n / 2) + (transfer ? 1 : 0); return y <= 3 ? y : 0;
}

export function mount(el, { D, store }) {
  const page = h('div.page.home'); el.append(page);
  let alive = true, parts = null, drawing = 0;
  // Loaded only for students who have something to summarize, and each on its own, so one failure cannot blank the page.
  const FILES = { sched: 'lib/schedule.js', reqs: 'lib/requirements.js', bids: 'lib/bids.js', ops: 'lib/planops.js', news: 'lib/changes.js', week: 'components/week.js', offer: 'components/offer.js', changes: 'components/changes.js' };
  const loadParts = () => (parts ??= Promise.all(Object.entries(FILES).map(([k, f]) => import('../' + f).catch((e) => { console.error(e); return {}; }).then((m) => [k, m]))).then(Object.fromEntries));

  let refocus = false;
  async function draw(focus) {
    const my = ++drawing, s = store.get(); refocus ||= !!focus; // a second change can arrive before the first is drawn
    if (!inUse(s)) mountIn(page, ...welcome());
    else {
      if (!page.firstChild) mountIn(page, h('div.skel', { 'aria-hidden': 'true' }, [0, 1, 2, 3].map(() => h('i'))));
      const p = await loadParts(), news = await recent(s, p); if (!alive || my !== drawing) return;
      if (document.activeElement?.matches('.home h1')) refocus = true;
      mountIn(page, ...dashboard(s, p, news));
    }
    if (refocus) { refocus = false; const t = page.querySelector('h1'); t.tabIndex = -1; t.focus({ preventScroll: true }); scrollTo(0, 0); }
  }

  const picked = (s) => Object.values(s.sched).some((x) => x?.list?.some((l) => l.picks?.length));
  const inUse = (s) => s.profile.start || Object.keys(s.interest).length || Object.values(s.plan).some((x) => x?.length) || picked(s);
  const recent = async (s, p) => { // catalog changes that touch this student, and the names of chosen classes that are gone
    try { const all = await p.news.loadChanges(); return { all, mine: s.prefs.changes?.seen ? await p.news.changesFor(s, D) : [] }; } catch (e) { console.warn(e); return { all: [], mine: [] }; }
  };
  const setProfile = (v) => store.update('profile', (s) => { Object.assign(s.profile, v); });

  function startQuestion() {
    const y = fallYear(D.next), later = seasonOf(D.next) === 'spring', next = D.nextTerm.label;
    const choice = (start, text) => h('button.btn', { type: 'button', onClick: () => setProfile({ start, grad: gradFor(start), joint: false }) }, h('strong', termLabel(start)), h('span', text));
    return h('section.home-ask', h('h2', 'When did you start at YLS?'),
      h('div.home-years', [0, 1, 2].map((i) => choice(`${y - i}03`, `${i + 1}L in ${next}`)), later && choice(`${y + 1}03`, 'Not started yet')),
      h('button.btn.link', { type: 'button', onClick: editDates }, 'Transfer, joint degree, or another timeline'));
  }

  // The full dialog is shared with the plan page. The short one below stands in if it cannot load.
  async function editDates() {
    let open; try { ({ openDates: open } = await import('../components/dates.js')); } catch (e) { console.warn(e); }
    open ? open({ D, store }) : timeline();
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
    dialog('Your time at YLS', (close) => h('form.stack', { onSubmit: (e) => { e.preventDefault(); close(); setProfile({ start: from.value, grad: to.value, joint: both.checked }); toast('Your dates are saved.'); } },
      h('label.stack.home-field', 'First term at YLS', from), h('label.stack.home-field', 'Last term before you graduate', to),
      h('label.home-check', both, 'I am in a joint degree program'),
      h('p.muted.small', 'If you transferred, choose your first term at YLS.'),
      h('div.row', h('button.btn.primary', { type: 'submit' }, 'Save'), h('button.btn', { type: 'button', onClick: close }, 'Cancel'))));
  }

  function checked() {
    const f = D.freshness, bad = f.note || f.examsNote;
    return h('p.small.home-checked' + (bad ? '.old' : ''), bad && icon('warn'), h('span', bad ? `${bad} Recent changes may be missing, so confirm on YLS:Courses.` : `${f.text}.`));
  }

  function welcome() {
    return [h('h1', 'Plan your courses at Yale Law School'),
      h('p.home-lead', `Build your ${D.nextTerm.label} schedule and map out every term to graduation.`),
      startQuestion(),
      h('p.muted', 'Just looking? ', h('a', { href: '#/courses' }, 'Browse the courses'), '.'),
      h('p.muted.small', 'Unofficial and run by students. There is no account. What you choose is saved only in this browser.'), checked()];
  }

  const safe = (fn) => { try { return fn(); } catch (e) { console.error(e); return null; } };

  // Where the student is: before their first choice of courses, away, finished, or choosing now.
  function standing(s, p) {
    const { start, grad, away = [] } = s.profile, transfer = !!p.ops.isTransfer?.(s), off = p.ops.isAway?.(s, D.next) ?? away.includes(D.next);
    if (!start) return { k: 'now' };
    const yr = classYear(start, D.next, { away, transfer }), next = D.nextTerm.label;
    if (grad && grad < D.next) return { k: 'done', text: `Your plan ended in ${termLabel(grad)}.` };
    if (start > D.next || (start === D.next && !transfer)) return { k: 'later', text: `You start in ${termLabel(start)}` };
    if (off) return { k: 'away', text: `Away in ${next}` };
    return { k: 'now', text: yr ? `${yr}L in ${next}` : `Started ${termLabel(start)}` };
  }

  function dashboard(s, p, news) {
    const { start, grad } = s.profile, at = standing(s, p);
    const ahead = Object.entries(s.plan).some(([t, x]) => t >= D.next && t !== start && x?.length);
    const fresh = start && !picked(s) && !ahead && !Object.keys(s.interest).length;
    const head = h('header.home-head', h('h1', 'Your course plan'),
      start && h('p.muted', `${at.text}${grad && at.k !== 'done' ? `, graduating ${termLabel(grad)}` : ''}${at.k === 'done' ? '' : '.'} `, h('button.btn.link', { type: 'button', onClick: editDates }, 'Change dates')));
    if (fresh || at.k === 'done') return [head, ...begin(s, p, at)];
    const now = at.k === 'now';
    return [head, start ? safe(() => nextStep(s, p, news, at)) : startQuestion(),
      h('div.home-cols', h('div', now && safe(() => schedule(s, p, news))), h('div', safe(() => degree(s, p, now)), now && safe(() => keyDates(p)))), banner(p)].filter(Boolean);
  }

  // Right after the first question: two ways to begin, the likelier one first.
  function begin(s, p, at) {
    if (at.k === 'done') return [h('section.home-step', h('div', h('p.home-what', 'Are you still planning courses?'), h('p.muted', 'Set your last term to plan the ones you have left.')), h('button.btn.primary', { type: 'button', onClick: editDates }, 'Change dates'))];
    const next = D.nextTerm.label, now = at.k === 'now';
    const card = (title, text, extra, href, label, first) => h('section', h('h2', title), h('p', text), extra, h('a.btn' + (first ? '.primary' : ''), { href }, label));
    const need = now ? safe(() => p.reqs.gaps?.(s, D)) ?? [] : [];
    const term = card(next, 'Pick your classes and see clashes, units and exam dates as you go.', need.length > 0 && h('div.home-need', h('p', `Worth covering in ${next}:`), h('ul', need.slice(0, 3).map((x) => h('li', x.title)))), '#/next', `Plan ${next}`, true);
    const all = card('All of law school', now ? 'Lay out every term to graduation. See which courses tend to come back and what your degree still needs.'
      : at.k === 'later' ? `Your first-term courses are set for you, so your choices begin in ${termLabel(nextTermCode(s.profile.start))}. Lay out the terms after that and see which courses tend to come back.`
        : 'Lay out the terms you have left and see what your degree still needs.', null, '#/plan', 'Plan all of law school', !now);
    const look = card('Courses', 'Search every course, read who has taught it and how often it is offered, and mark the ones you want.', null, '#/courses', 'Browse courses', false);
    return [h('div.home-jobs', now ? [term, all] : [all, look]), checked()];
  }

  // The one most useful thing to do now, worked out from what is saved.
  function nextStep(s, p, news, at) {
    const next = D.nextTerm.label, { list, gone } = chosen(s, news), now = at.k === 'now';
    const say = (title, text, href, label) => h('section.home-step', h('div', h('h2', 'Your next step'), h('p.home-what', title), text && h('p.muted', text)), h('a.btn.primary', { href }, label));
    const and = (l) => l.length < 2 ? l.join('') : l.length === 2 ? l.join(' and ') : `${l[0]} and ${l.length - 1} others`;
    if (now) {
      if (gone.length) return say(`Replace ${and(gone)}`, `${gone.length === 1 ? 'It is' : 'They are'} no longer in the ${next} catalog.`, '#/next', 'Open your schedule');
      const [clash] = p.sched.conflicts?.(list) ?? [];
      if (clash) return say('Fix a time clash', `${clash[0].title} and ${clash[1].title} meet at the same time.`, '#/next', 'Fix it');
      if (news.mine.length) { const e = news.mine[0]; return say(`Check what changed in ${e.title}`, `${termLabel(e.t)}: ${p.news.describe(e)}`, '#/changes', 'See what changed'); }
      if (!list.length) return Object.values(s.interest).some((v) => v !== 'no') || s.plan[D.next]?.length
        ? say(`Build your ${next} schedule`, 'Start from the courses you marked and see which ones fit together.', '#/next', `Plan ${next}`)
        : say(`Choose courses for ${next}`, 'Pick your classes and see clashes as you go.', '#/next', `Plan ${next}`);
      const u = p.sched.totals?.(list);
      if (u && u.hi < (p.ops.LOW ?? 12)) return say(`Finish your ${next} schedule`, `You have ${plural(u.hi, 'unit')}. Most students need at least ${p.ops.LOW ?? 12} in a term.`, '#/next', 'Add classes');
    }
    const terms = store.termsOf(s).filter((t) => !(p.ops.isAway?.(s, t)));
    const both = { ...s, plan: { ...s.plan, [D.next]: [...(s.plan[D.next] ?? []), ...list.map((o) => ({ g: o.g, crn: o.crn }))] } };
    const must = terms.length ? (p.ops.shelf?.(both, terms, D) ?? []).filter((x) => x.v === 'must').map((x) => D.group.get(x.g).title) : [];
    if (must.length) return say(`Find a term for ${and(must)}`, `You marked ${must.length === 1 ? 'it' : 'them'} as a must, but ${must.length === 1 ? 'it is' : 'they are'} not in your plan yet.`, '#/plan', 'Place in your plan');
    const last = s.profile.grad && s.profile.grad <= D.next;
    if (!last && !Object.entries(s.plan).some(([t, x]) => t > D.next && x?.length)) return say('Sketch your later terms', 'Place the courses that tend to come back, and see what your degree still needs.', '#/plan', 'Plan all of law school');
    const open = now ? (p.reqs.audit?.(s, D)?.items ?? []).find((x) => x.status === 'short' && x.need_key) : null;
    if (open) return say(`Cover this requirement: ${open.title}`, open.text, '#/next/' + open.need_key, 'Find courses');
    if (!now) return say('Look over your plan', 'Every must-take course has a term.', '#/plan', 'Open your plan');
    const phase = p.bids.phaseFor?.(D.next)?.id;
    if (phase === 'before' || phase === 'bidding') return say(`Get ready to bid for ${next}`, 'Your schedule has no time clashes. Put your choices in order before bidding closes.', '#/bid', 'Prepare your bids');
    return say(`Your ${next} schedule is in good shape`, 'It has enough units and no time clashes. Keep an eye on waitlists and the add/drop dates.', '#/bid', 'See dates and next steps');
  }

  function chosen(s, news) {
    const crns = store.picksOf(D.next, undefined, s), list = crns.map((c) => D.offering.get(`${D.next}-${c}`)).filter(Boolean);
    const name = (c) => news.all.find((e) => e.t === D.next && String(e.crn) === c)?.title ?? D.group.get(s.plan[D.next]?.find((e) => e.crn === c)?.g)?.title ?? `class number ${c}`;
    return { crns, list, gone: crns.filter((c) => !D.offering.has(`${D.next}-${c}`)).map(name) };
  }

  let bannerSlot = null; // kept between redraws so it does not flicker
  function banner(p) {
    if (!bannerSlot) { bannerSlot = h('div.home-banner'); Promise.resolve().then(() => p.changes.changeBanner?.({ D, store })).then((n) => n && bannerSlot.append(n)).catch((e) => console.error(e)); }
    return bannerSlot;
  }

  function schedule(s, p, news) {
    const sc = store.schedOf(D.next, s), { crns, list, gone } = chosen(s, news);
    const head = h('div.home-sec', h('h2', D.nextTerm.label), h('a', { href: '#/next' }, list.length ? 'Edit schedule' : 'Build a schedule'));
    if (!crns.length) return h('section', head, h('p.muted', `No classes chosen yet. ${D.nextTerm.label} lists ${plural(new Set((D.byTerm.get(D.next) ?? []).map((o) => o.g)).size, 'course')}.`), checked());
    const t = p.sched.totals?.(list), bad = p.sched.conflicts?.(list) ?? [], ex = (p.sched.examIssues?.(list) ?? []).filter((x) => x.k === 'overlap');
    const name = sc.list[sc.active]?.name, noTime = list.filter((o) => !o.m?.length);
    const rest = gone.length || !s.profile.start ? bad : bad.slice(1); // the first clash is already the next step above
    return h('section', head,
      h('p.home-facts', h('strong', t ? (t.lo === t.hi ? plural(t.lo, 'unit') : `${t.lo}–${t.hi} units`) : ''), ` in ${plural(list.length, 'class', 'classes')}${name ? `, schedule ${name}` : ''}`),
      (bad.length || ex.length || gone.length) ? (rest.length || ex.length || gone.length) > 0 && h('ul.home-warn', rest.map(([a, b]) => h('li', icon('warn'), `${a.title} and ${b.title} meet at the same time.`)), ex.map((x) => h('li', icon('warn'), x.text)),
        gone.map((t) => h('li', icon('warn'), `${t} is no longer in the ${D.nextTerm.label} catalog.`))) : h('p.home-fine', icon('check'), 'No class times clash.'),
      safe(() => p.week.week?.({ offerings: list, compact: true, onPick: (o) => p.offer.openOffering?.(o, { D, store }) })?.el),
      noTime.length > 0 && h('p.small.muted', `No set meeting time: ${noTime.map((o) => o.title).join(', ')}.`), checked());
  }

  function degree(s, p, now) {
    const items = (p.reqs.audit?.(s, D)?.items ?? []).filter((x) => x.status !== 'info'); if (!items.length) return null;
    const met = items.filter((x) => x.status === 'done' || x.status === 'ontrack').length, open = items.filter((x) => x.status === 'short' || x.status === 'over');
    open.sort((a, b) => (b.status === 'over') - (a.status === 'over') || !!b.need_key - !!a.need_key);
    const left = (x) => { const n = (x.have ?? 0) + (x.planned ?? 0); return x.status === 'over' ? 'Over the limit' : x.need > 2 ? `${n} of ${x.need}` : 'Not planned yet'; };
    return h('section', h('div.home-sec', h('h2', 'Degree progress'), h('a', { href: '#/plan' }, 'See details')),
      h('p', open.length ? `${plural(met, 'requirement is', 'requirements are')} done or planned. ${open.length} to go.` : 'Every requirement is done or planned.'),
      open.length > 0 && h('ul.home-reqs', open.slice(0, 5).map((x) => h('li', h('span', x.title), h('span.muted.small', left(x)), now && x.need_key && h('a.small', { href: '#/next/' + x.need_key, 'aria-label': `Find courses for ${x.title}` }, 'Find courses')))),
      open.length > 5 && h('p.small.muted', `And ${open.length - 5} more.`),
      h('p.small.muted', 'The registrar and your Degree Audit have the final word.'));
  }

  function keyDates(p) {
    const K = p.bids.datesFor?.(D.next) ?? p.bids.KEY_DATES?.filter?.((x) => !x.term || x.term === D.next); if (!K) return null;
    const now = new Date(), today = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
    const list = K.map((x) => ({ on: x.start, end: x.end, text: x.label, approx: x.approx }))
      .filter((x) => /^\d{4}-\d\d-\d\d/.test(x.on ?? '') && x.text && (x.end ?? x.on).slice(0, 10) >= today).sort((a, b) => a.on.localeCompare(b.on)).slice(0, 3);
    if (!list.length) return null;
    return h('section', h('div.home-sec', h('h2', 'Key dates'), h('a', { href: '#/bid' }, 'Bidding')),
      h('ul.home-dates', list.map((x) => h('li', h('span', x.end && x.end.slice(0, 10) !== x.on.slice(0, 10) ? `${date(x.on, MD)} to ${date(x.end, MD)}` : date(x.on)), h('span', x.text, x.approx && [' ', h('span.tag.guess', 'Estimate')])))),
      h('p.small.muted', 'Confirm dates with the registrar.'));
  }

  draw();
  const off = store.subscribe((_, what) => draw(what === 'profile'));
  return { unmount() { alive = false; off(); } };
}
