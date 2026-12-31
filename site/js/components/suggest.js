// Dialogs for the automatic builders: one posted term (openScheduleBuilder) and all of law school (openPlanBuilder).
import { h, icon, toast, dialog, mountIn } from '../lib/dom.js';
import { DAYS, DAYS_LONG, REQ, time, meets, exam, termLabel, units as unitText } from '../lib/format.js';
import { buildSchedules, suggestPlan, DEFAULTS, PLAN_DEFAULTS } from '../lib/suggest.js';
import { makeSearch } from '../lib/search.js';
import { loadEvals } from '../lib/evals.js';
import { profId } from '../lib/profhist.js';
import { classChoices, unitsOf } from '../lib/planops.js';
import { termsOf, schedOf } from '../lib/store.js';
import { evalBadge } from './evals.js';
import { week } from './week.js';

const count = (k, one, many = one + 's') => `${k} ${k === 1 ? one : many}`;
const btn = (cls, text, onClick, props) => h('button.btn' + cls, { type: 'button', onClick, ...props }, text);
const span = (x) => (x.lo === x.hi ? count(x.lo, 'unit') : `${x.lo} to ${x.hi} units`);
let uid = 0;

const select = (label, value, opts, onPick) => { // opts: [value, text]; null is allowed as a value
  const id = 'sg' + ++uid, i = opts.findIndex(([v]) => v === value);
  const el = h('select.input', { id, onChange: () => onPick(opts[el.selectedIndex][0]) }, opts.map(([, t]) => h('option', t))); el.selectedIndex = Math.max(0, i);
  return h('div.sg-field', h('label.small', { for: id }, label), el);
};
const check = (label, on, onPick) => { const el = h('input', { type: 'checkbox', checked: on, onChange: () => onPick(el.checked) }); return h('label.sg-check', el, h('span', label)); };
const range = (a, b, step) => { const o = []; for (let x = a; x <= b; x += step) o.push(x); return o; };
const lines = (items, cls) => h('ul.sg-lines' + (cls ?? ''), items.map((t) => h('li', t)));

export function openScheduleBuilder({ D, store, term = D.next }) {
  const saved = store.get().prefs.suggest ?? {}, offered = new Map(); for (const o of D.byTerm.get(term) ?? []) offered.has(o.g) ? offered.get(o.g).push(o) : offered.set(o.g, [o]);
  let c = { ...DEFAULTS, ...saved.c }; const own = { ...saved.roles?.[term] }; // own: changes made in this dialog, kept apart from interests
  const title = (g) => D.group.get(g)?.title ?? g, search = makeSearch(D), L = termLabel(term);
  const roles = () => { // group -> 'must' | 'want', in a stable order
    const m = new Map(); for (const [g, v] of Object.entries({ ...store.get().interest, ...own })) if ((v === 'must' || v === 'want') && offered.has(g)) m.set(g, v);
    return m;
  };
  const save = () => store.update('suggest settings', (s) => { s.prefs.suggest = { ...s.prefs.suggest, c, roles: { ...s.prefs.suggest?.roles, [term]: own } }; });
  const courses = h('div'), limits = h('div'), results = h('div.sg-results', { tabindex: '-1', 'aria-label': 'Suggested schedules' }), live = h('p.sg-live', { role: 'status' }), jump = btn('.primary', 'See schedules', () => { results.scrollIntoView({ block: 'start' }); results.focus({ preventScroll: true }); });
  let close, timer;

  const set = (patch, redraw) => { c = { ...c, ...patch }; if (redraw) drawLimits(); later(); };
  const setRole = (g, v, focus) => { own[g] = v; drawCourses(); if (focus) courses.querySelector(`[data-k="${CSS.escape(focus)}"]`)?.focus(); later(); };
  const later = () => { clearTimeout(timer); timer = setTimeout(run, 30); };

  // ---- courses to build from
  const list = h('ul.sg-courses'), hits = h('ul.sg-hits'), box = h('input.input', { type: 'search', id: 'sg-q', placeholder: 'Course or professor', autocomplete: 'off', onInput: () => drawHits(), onKeydown: (e) => { if (e.key === 'Enter') { e.preventDefault(); hits.querySelector('button')?.click(); } else if (e.key === 'Escape' && box.value) { e.preventDefault(); box.value = ''; drawHits(); } } });
  function drawHits() {
    const found = search.offerings(term, box.value), r = roles(), seen = new Set(), top = [];
    for (const o of found ?? []) if (!r.has(o.g) && !seen.has(o.g)) { seen.add(o.g); top.push(o); if (top.length === 6) break; }
    mountIn(hits, top.map((o) => h('li', h('button.sg-hit', { type: 'button', onClick: () => { box.value = ''; setRole(o.g, 'want'); drawHits(); box.focus(); } }, icon('plus'), h('span', h('strong', o.title), h('span.muted.small', offered.get(o.g).map((x) => x.prof.join(', ')).filter(Boolean).join('; ')))))),
      found && !top.length && h('li.muted.small', found.length ? 'Already in your list.' : `Nothing in ${L} matches. Try fewer letters.`));
  }
  function profChoice(g) { // only when there is a real choice of professor
    const names = [...new Set(offered.get(g).flatMap((o) => o.prof))]; if (offered.get(g).length < 2 || names.length < 2) return null;
    const ids = names.map((x) => profId(x, D)), now = ids.find((x) => c.prefer.includes(x)), not = ids.find((x) => c.avoid.includes(x));
    return select(`Professor for ${title(g)}`, now ? '+' + now : not ? '-' + not : '', [['', 'Any professor'], ...names.map((x, i) => ['+' + ids[i], `Prefer ${x}`]), ...names.map((x, i) => ['-' + ids[i], `Avoid ${x}`])], (v) => {
      const drop = (l) => l.filter((x) => !ids.includes(x)), prefer = drop(c.prefer), avoid = drop(c.avoid);
      if (v) (v[0] === '+' ? prefer : avoid).push(v.slice(1)); set({ prefer, avoid });
    });
  }
  function drawCourses() {
    const r = roles(), gone = Object.entries(store.get().interest).filter(([g, v]) => v === 'must' && !offered.has(g) && D.group.has(g)).map(([g]) => title(g));
    mountIn(list, [...r].map(([g, v]) => h('li', h('div.sg-name', h('strong', title(g))),
      h('div.sg-role', h('div.seg', { role: 'group', 'aria-label': `How much you want ${title(g)}` }, [['must', 'Must'], ['want', 'Want']].map(([k, t]) => h('button', { type: 'button', 'data-k': g + k, 'aria-pressed': String(v === k), onClick: () => setRole(g, k, g + k) }, t))),
        btn('.icon-btn', icon('x'), () => { const i = [...r.keys()].indexOf(g); setRole(g, 'skip'); (list.children[Math.min(i, list.children.length - 1)]?.querySelector('button') ?? box).focus(); }, { 'aria-label': `Leave out ${title(g)}` })), profChoice(g))));
    mountIn(note, !r.size && h('p.small.muted', `No courses yet. Search above, or let us suggest from everything in ${L}.`), gone.length > 0 && h('p.small.muted', `Not offered in ${L}, so not included: ${gone.join(', ')}.`));
  }
  const note = h('div');
  mountIn(courses, h('h3', 'Courses to include'), h('div.sg-field', h('label.small', { for: 'sg-q' }, `Add a course from ${L}`), box, hits), list, note);

  // ---- limits
  function drawLimits() {
    const wasOpen = limits.querySelector('details')?.open ?? (c.early != null || c.late != null || c.longest != null || c.exams != null || c.noPerm || c.exp || c.pr || c.ccc), none = [null, 'No limit'];
    mountIn(limits, h('h3', 'Your limits'),
      h('div.sg-pair', select('Fewest units', c.min, range(9, 16, 1).map((x) => [x, String(x)]), (min) => set({ min, max: Math.max(min, c.max) }, min > c.max)), select('Most units', c.max, range(10, 18, 1).map((x) => [x, String(x)]), (max) => set({ max, min: Math.min(max, c.min) }, max < c.min))),
      h('fieldset', h('legend.small', 'Keep these days free'), h('div.sg-days', [1, 2, 3, 4, 5].map((d) => h('button.btn', { type: 'button', 'aria-label': DAYS_LONG[d], 'aria-pressed': String(c.off.includes(d)), onClick: (e) => { const on = !c.off.includes(d); e.currentTarget.setAttribute('aria-pressed', String(on)); set({ off: on ? [...c.off, d].sort() : c.off.filter((x) => x !== d) }); } }, DAYS[d])))),
      h('div.sg-pair', select('Black-letter courses', c.black, [[null, 'Any number'], ...range(0, 4, 1).map((x) => [x, x ? `Aim for ${x}` : 'None'])], (black) => set({ black })), select('Small, usually no Honors cap', c.small, [[null, 'Any number'], ...range(1, 4, 1).map((x) => [x, `Aim for ${x}`])], (small) => set({ small }))),
      h('p.small.muted', 'A common tip is about two black-letter courses a year, with lighter classes beside them. It is advice, not a rule, and the black-letter label is our estimate.'),
      check('Suggest courses I have not marked when the term is short', c.fill, (fill) => set({ fill })),
      h('details', { open: wasOpen }, h('summary', 'More limits'), h('div.sg-more',
        h('div.sg-pair', select('Start no earlier than', c.early, [none, ...range(510, 720, 30).map((x) => [x, time(x)])], (early) => set({ early })), select('End no later than', c.late, [none, ...range(840, 1200, 60).map((x) => [x, time(x)])], (late) => set({ late }))),
        h('div.sg-pair', select('Longest day, first class to last', c.longest, [none, ...range(180, 600, 60).map((x) => [x, `${x / 60} hours`])], (longest) => set({ longest })), select('Most exams', c.exams, [none, ...range(0, 4, 1).map((x) => [x, x ? String(x) : 'No exams'])], (exams) => set({ exams }))),
        check('Avoid exams on the same or back-to-back days', c.spread, (spread) => set({ spread })), check('Skip courses that need permission or an application', c.noPerm, (noPerm) => set({ noPerm })),
        h('fieldset', h('legend.small', 'Must include a course that is'), ['exp', 'pr', 'ccc'].map((k) => check(REQ[k], c[k], (v) => set({ [k]: v })))))),
      btn('.link', 'Reset limits', () => { set({ ...DEFAULTS, prefer: c.prefer, avoid: c.avoid }, true); limits.querySelector('select').focus(); }));
  }

  // ---- results
  function use(r, i) {
    const name = schedOf(term, store.get()).list[i]?.name ?? 'ABC'[i]; save(); close();
    const undo = store.update('schedule', (s) => { const x = (s.sched[term] ??= schedOf(term, s)); x.list[i].picks = [...r.crns]; x.active = i; });
    toast(`Schedule ${name} for ${L} now has ${count(r.crns.length, 'course')}.`, { label: 'Undo', onClick: undo });
  }
  function card(r, k) {
    const os = r.crns.map((x) => D.offering.get(`${term}-${x}`)), w = week({ offerings: os, compact: true }), have = schedOf(term, store.get()).list, hid = 'sg' + ++uid;
    return h('li', h('article.sg-card', { 'aria-labelledby': hid }, h('header', h('h3', { id: hid }, r.label), h('p.sg-sum', `${span(r.units)}, ${count(os.length, 'course')}, ${count(r.days, 'class day')}, ${count(r.exams, 'exam')}`)),
      h('div.sg-cols', h('ul.sg-picks', os.map((o) => h('li', h('strong', o.title), h('span.small', `${o.prof.join(', ') || 'Professor not posted'}. ${unitText(o)}`), h('span.small.muted', meets(o.m)), (o.ex || o.ev) && h('span.small.muted', exam(o)), evalBadge(o)))), h('div.sg-week', w.el)),
      r.reasons.length > 0 && h('div', h('h4', 'Why this one'), lines(r.reasons)), r.tradeoffs.length > 0 && h('div', h('h4', 'Trade-offs'), lines(r.tradeoffs, '.sg-cons')),
      h('footer.row', have.slice(0, 3).map((x, i) => btn(i === 0 && k === 0 ? '.primary' : '', `Use as schedule ${x.name}`, () => use(r, i), { 'aria-describedby': hid })),
        have.some((x) => x.picks.length) && h('span.small.muted', `Replaces what is there now: ${have.slice(0, 3).filter((x) => x.picks.length).map((x) => `${x.name} has ${count(x.picks.length, 'course')}`).join(', ')}.`))));
  }
  function applyFix(f) {
    if (f.patch) set(f.patch, true); else setRole(f.drop ?? f.demote, f.drop ? 'skip' : 'want');
    results.focus({ preventScroll: true });
  }
  function run() {
    const r = roles(), pick = (v) => [...r].filter(([, x]) => x === v).map(([g]) => g);
    const out = buildSchedules({ D, term, state: store.get(), must: pick('must'), want: pick('want'), constraints: c });
    live.textContent = out.length ? `${count(out.length, 'schedule')} without a time clash` : 'No schedule fits yet';
    jump.textContent = out.length ? `See ${count(out.length, 'schedule')}` : 'See what is in the way';
    mountIn(results, live, out.length ? h('ol.sg-list', out.map(card)) : h('div.panel.stack', h('p', 'Here is what is in the way. Changing one of these may be enough.'), h('ul.sg-blocks', out.blocked.map((b) => h('li', h('span', b.text), b.fix && btn('', b.fix.label, () => applyFix(b.fix)))))),
      h('p.small.muted', 'Schedules come from the public course list. They do not reserve a seat, and enrollment limits still apply.'));
  }
  drawCourses(); drawLimits(); run();
  const body = h('div.sg', h('div.sg-setup', courses, limits, h('div.sg-jump', jump)), results);
  close = dialog(`Build a schedule for ${L}`, body, { wide: true });
  body.closest('dialog').addEventListener('close', () => { clearTimeout(timer); save(); });
  loadEvals().then((ok) => { if (ok && body.isConnected) { run(); } }).catch(() => {});
}

export function openPlanBuilder({ D, store }) {
  const saved = store.get().prefs.suggest ?? {}; let o = { ...PLAN_DEFAULTS, ...saved.plan }, skip = new Set(), result, close;
  const out = h('div.sg-plan', { tabindex: '-1' }), controls = h('div.sg-controls'), key = (r) => `${r.t}|${r.g ?? r.title}`;
  const save = () => store.update('suggest settings', (s) => { s.prefs.suggest = { ...s.prefs.suggest, plan: o }; });
  const set = (patch) => { o = { ...o, ...patch }; skip = new Set(); draw(); };
  const chosen = () => { const plan = {}; for (const [t, l] of Object.entries(result.plan)) { const keep = l.filter((e, i) => !skip.has(`${t}|${i}`)); if (keep.length) plan[t] = keep; } return plan; };
  function add() {
    const plan = chosen(), n = Object.values(plan).flat().length; save(); close();
    const undo = store.update('plan', (s) => { for (const [t, l] of Object.entries(plan)) (s.plan[t] ??= []).push(...structuredClone(l)); });
    toast(`Added ${count(n, 'item')} to your plan.`, { label: 'Undo', onClick: undo });
  }
  const go = btn('.primary', '', add);
  const label = () => { const n = Object.values(chosen()).flat().length; go.textContent = n ? `Add ${count(n, 'item')} to my plan` : 'Nothing to add'; go.disabled = !n; };
  function pickYear() {
    mountIn(controls); mountIn(foot);
    mountIn(out, h('p', 'Which class are you in? We use this to know which terms to fill.'), h('div.row', classChoices(D.next).map((x) => btn('', `${x.label} (${x.text.toLowerCase().replace(/fall|spring/, (y) => y[0].toUpperCase() + y.slice(1))})`, () => { store.update('profile', (s) => { s.profile.start = x.start; s.profile.grad = x.grad; }); drawControls(); draw(); out.focus(); }))));
  }
  function drawControls() {
    mountIn(controls, select('Fewest units a term', o.min, range(12, 16, 1).map((x) => [x, String(x)]), (min) => set({ min })), select('Black-letter courses a year', o.black, [[null, 'Do not balance'], ...range(1, 4, 1).map((x) => [x, `About ${x}`])], (black) => set({ black })),
      check('Fill the remaining units with suggestions and open slots', o.fill, (fill) => set({ fill })));
  }
  function draw() {
    result = suggestPlan({ D, state: store.get(), options: o });
    if (result.problem) { mountIn(foot); return mountIn(out, h('p', result.problem)); }
    const at = new Map(); // entry -> its index, so that a row can be switched off
    for (const [t, l] of Object.entries(result.plan)) l.forEach((e, i) => { const r = result.reasons.find((x) => x.t === t && !at.has(x) && x.g === e.g && (e.g || x.title === e.custom)); if (r) at.set(r, { e, id: `${t}|${i}` }); });
    const state = store.get();
    mountIn(out, result.notes.map((t) => h('p.small.muted', t)),
      result.terms.map(({ t, units, listed }) => {
        const mine = (state.plan[t] ?? []).length, rows = result.reasons.filter((r) => r.t === t), total = h('span.small.muted'), sum = () => { const off = rows.reduce((k, r) => { const x = at.get(r); return k + (x && skip.has(x.id) ? unitsOf(x.e, t, D).v : 0); }, 0); total.textContent = `${count(units - off, 'unit')}${mine ? `, including ${count(mine, 'course')} you already placed` : ''}`; };
        sum();
        return h('section.sg-term', h('header.row', h('h3', termLabel(t)), h('span.tag' + (listed ? '.ok' : '.guess'), listed ? 'From the course list' : 'Estimate, not posted yet'), total),
          rows.length ? h('ul', rows.map((r) => { const x = at.get(r); return h('li', h('label.sg-row', h('input', { type: 'checkbox', checked: !skip.has(x.id), onChange: (ev) => { ev.currentTarget.checked ? skip.delete(x.id) : skip.add(x.id); sum(); label(); } }), h('span', h('strong', r.title), h('span.small.muted', ` ${count(unitsOf(x.e, t, D).v, 'unit')}`), h('span.small.sg-why', r.text)))); })) : h('p.small.muted', 'Nothing to add. This term already has enough.'));
      }),
      result.unplaced.length > 0 && h('section.sg-term', h('h3', 'Could not place'), lines(result.unplaced.map((x) => `${x.title}: ${x.text}`))),
      result.left.length > 0 && h('section.sg-term', h('h3', 'Still open for the degree'), lines(result.left.map((x) => `${x.title}: ${x.text}`))),
      h('p.small.muted', 'Future terms are guesses based on past terms. Confirm requirements with the registrar and Degree Audit.'));
    mountIn(foot, go, btn('', 'Cancel', () => close())); label();
  }
  const foot = h('div.sg-foot.row');
  const body = h('div.stack', h('p', 'This keeps everything you have already placed and adds the rest. Untick anything you do not want.'), controls, out, foot);
  if (termsOf(store.get()).length) { drawControls(); draw(); } else pickYear();
  close = dialog('Suggest a plan', body, { wide: true });
}
