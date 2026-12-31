// Dialogs for the automatic builders: one posted term (openScheduleBuilder) and all of law school (openPlanBuilder).
import { h, icon, toast, dialog, mountIn, announce } from '../lib/dom.js';
import { DAYS, DAYS_LONG, REQ, time, meets, termLabel, units as unitText } from '../lib/format.js';
import { buildSchedules, suggestPlan, needsNow, DEFAULTS, PLAN_DEFAULTS } from '../lib/suggest.js';
import { makeSearch } from '../lib/search.js';
import { loadEvals } from '../lib/evals.js';
import { profId } from '../lib/profhist.js';
import { classChoices, unitsOf } from '../lib/planops.js';
import { termsOf, schedOf, picksOf } from '../lib/store.js';
import { evalBadge } from './evals.js';
import { tone } from './week.js';

const count = (k, one, many = one + 's') => `${k} ${k === 1 ? one : many}`;
const btn = (cls, text, onClick, props) => h('button.btn' + cls, { type: 'button', onClick, ...props }, text);
let uid = 0;

const select = (label, value, opts, onPick) => { // opts: [value, text]; null is allowed as a value
  const id = 'sg' + ++uid, i = opts.findIndex(([v]) => v === value);
  const el = h('select.input', { id, onChange: () => onPick(opts[el.selectedIndex][0]) }, opts.map(([, t]) => h('option', t))); el.selectedIndex = Math.max(0, i);
  return h('div.sg-field', h('label.small', { for: id }, label), el);
};
const check = (label, on, onPick) => { const el = h('input', { type: 'checkbox', checked: on, onChange: () => onPick(el.checked) }); return h('label.sg-check', el, h('span', label)); };
const range = (a, b, step) => { const o = []; for (let x = a; x <= b; x += step) o.push(x); return o; };
const lines = (items, cls) => h('ul.sg-lines' + (cls ?? ''), items.map((t) => h('li', t)));

const joined = (a) => (a.length < 3 ? a.join(' and ') : `${a.slice(0, -1).join(', ')}, and ${a.at(-1)}`);
// A week small enough to compare at a glance. The list beneath it says the same in words.
function miniWeek(os) {
  const m = os.flatMap((o) => (o.m ?? []).filter((x) => x[0] < 6).map((x) => [x, o])), lo = Math.min(540, ...m.map(([x]) => x[1])), hi = Math.max(1080, ...m.map(([x]) => x[2])), y = (t) => ((t - lo) / (hi - lo)) * 100 + '%';
  return h('div.sg-week', { 'aria-hidden': 'true' }, [1, 2, 3, 4, 5].map((d) => h('div', h('span', DAYS[d]), h('div.sg-day', m.filter(([x]) => x[0] === d).map(([x, o]) => h('i.week-block.week-t' + tone(o.g), { title: o.title, style: { top: y(x[1]), height: `calc(${((x[2] - x[1]) / (hi - lo)) * 100}% - 1px)` } }))))));
}
const more = (label, open, ...kids) => h('details.sg-details', { open }, h('summary', label), h('div.sg-more', kids));

// Two steps in one dialog: what we will use, then three schedules to choose from.
export function openScheduleBuilder({ D, store, term = D.next }) {
  const saved = store.get().prefs.suggest ?? {}, offered = new Map(); for (const o of D.byTerm.get(term) ?? []) offered.has(o.g) ? offered.get(o.g).push(o) : offered.set(o.g, [o]);
  let c = { ...DEFAULTS, ...saved.c, shown: [] }, keepOn = true, step = 1, close; const own = { ...saved.roles?.[term] }; // own: changes made in this dialog, kept apart from interests
  const L = termLabel(term), title = (g) => D.group.get(g)?.title ?? g, search = makeSearch(D);
  const now = picksOf(term, undefined, store.get()).map((crn) => D.offering.get(`${term}-${crn}`)).filter(Boolean), dropped = new Set(); // dropped: kept courses that a fix let go
  const kept = () => (keepOn ? now.filter((o) => !dropped.has(o.g)) : []);
  const roles = () => { // group -> 'must' | 'want', in a stable order
    const m = new Map(), k = new Set(kept().map((o) => o.g)); for (const [g, v] of Object.entries({ ...store.get().interest, ...own })) if ((v === 'must' || v === 'want') && offered.has(g) && !k.has(g)) m.set(g, v);
    return m;
  };
  const save = () => store.update('suggest settings', (s) => { const { shown, ...keep } = c; s.prefs.suggest = { ...s.prefs.suggest, c: keep, roles: { ...s.prefs.suggest?.roles, [term]: own } }; });
  const body = h('div.sg', { tabindex: '-1' }), set = (patch) => { c = { ...c, ...patch, shown: [] }; };
  const setRole = (g, v, focus) => { own[g] = v; drawCourses(); if (focus) list.querySelector(`[data-k="${CSS.escape(focus)}"]`)?.focus(); };

  // ---- step 1: courses
  const list = h('ul.sg-courses'), note = h('div'), needs = h('div'), hits = h('ul.sg-hits'), box = h('input.input', { type: 'search', id: 'sg-q', placeholder: 'Course or professor', autocomplete: 'off', onInput: () => drawHits(), onKeydown: (e) => { if (e.key === 'Enter') { e.preventDefault(); hits.querySelector('button')?.click(); } else if (e.key === 'Escape' && box.value) { e.preventDefault(); box.value = ''; drawHits(); } } });
  function drawHits() {
    const found = search.offerings(term, box.value), r = roles(), seen = new Set(kept().map((o) => o.g)), top = [];
    for (const o of found ?? []) if (!r.has(o.g) && !seen.has(o.g)) { seen.add(o.g); top.push(o); if (top.length === 6) break; }
    mountIn(hits, top.map((o) => h('li', h('button.sg-hit', { type: 'button', onClick: () => { box.value = ''; setRole(o.g, 'want'); drawHits(); box.focus(); announce(`${o.title} added.`); } }, icon('plus'), h('span', h('strong', o.title), h('span.muted.small', offered.get(o.g).map((x) => x.prof.join(', ')).filter(Boolean).join('; ')))))),
      found && !top.length && h('li.muted.small', found.length ? 'Already in your list.' : `Nothing in ${L} matches. Try fewer letters.`));
  }
  function profChoice(g) { // only when there is a real choice of professor
    const names = [...new Set(offered.get(g).flatMap((o) => o.prof))]; if (offered.get(g).length < 2 || names.length < 2) return null;
    const ids = names.map((x) => profId(x, D)), yes = ids.find((x) => c.prefer.includes(x)), not = ids.find((x) => c.avoid.includes(x));
    return select(`Professor for ${title(g)}`, yes ? '+' + yes : not ? '-' + not : '', [['', 'Any professor'], ...names.map((x, i) => ['+' + ids[i], `Prefer ${x}`]), ...names.map((x, i) => ['-' + ids[i], `Avoid ${x}`])], (v) => {
      const drop = (l) => l.filter((x) => !ids.includes(x)), prefer = drop(c.prefer), avoid = drop(c.avoid);
      if (v) (v[0] === '+' ? prefer : avoid).push(v.slice(1)); set({ prefer, avoid });
    });
  }
  function drawCourses() {
    const r = roles(), gone = Object.entries(store.get().interest).filter(([g, v]) => v === 'must' && !offered.has(g) && D.group.has(g)).map(([g]) => title(g));
    mountIn(list, [...r].map(([g, v]) => h('li', h('div.sg-name', h('strong', title(g))),
      h('div.sg-role', h('div.seg', { role: 'group', 'aria-label': `How much you want ${title(g)}` }, [['must', 'Must'], ['want', 'Want']].map(([k, t]) => h('button', { type: 'button', 'data-k': g + k, 'aria-pressed': String(v === k), onClick: () => setRole(g, k, g + k) }, t))),
        btn('.icon-btn', icon('x'), () => { const i = [...r.keys()].indexOf(g); setRole(g, 'skip'); (list.children[Math.min(i, list.children.length - 1)]?.querySelector('button') ?? box).focus(); }, { 'aria-label': `Leave out ${title(g)}` })))));
    mountIn(note, !r.size && h('p.small.muted.sg-none', kept().length ? 'No other courses marked. We will suggest some to fill the term.' : `You have not marked any courses in ${L}. We will suggest some.`), gone.length > 0 && h('p.small.muted', `Not offered in ${L}: ${joined(gone)}.`));
    const n = needsNow(store.get(), D).map((x) => x.title).filter(Boolean);
    mountIn(needs, n.length > 0 && h('p.sg-needs', h('strong', 'Still needed for your degree: '), `${joined(n)}. We try to fit these in first.`));
  }
  function limits() {
    const none = [null, 'No limit'], profs = [...roles().keys()].map(profChoice).filter(Boolean), used = c.early != null || c.late != null || c.longest != null || c.exams != null || c.off.length || c.noPerm || c.exp || c.pr || c.ccc || c.small != null || c.min !== 12 || c.max !== 16;
    const el = more('More limits', false,
      h('div.sg-pair', select('Fewest units', c.min, range(9, 16, 1).map((x) => [x, String(x)]), (min) => { const fix = min > c.max; set({ min, max: Math.max(min, c.max) }); if (fix) redraw(); }), select('Most units', c.max, range(10, 18, 1).map((x) => [x, String(x)]), (max) => { const fix = max < c.min; set({ max, min: Math.min(max, c.min) }); if (fix) redraw(); })),
      h('fieldset', h('legend.small', 'Keep these days free'), h('div.sg-days', [1, 2, 3, 4, 5].map((d) => h('button.btn', { type: 'button', 'aria-label': DAYS_LONG[d], 'aria-pressed': String(c.off.includes(d)), onClick: (e) => { const on = !c.off.includes(d); e.currentTarget.setAttribute('aria-pressed', String(on)); set({ off: on ? [...c.off, d].sort() : c.off.filter((x) => x !== d) }); } }, DAYS[d])))),
      h('div.sg-pair', select('Start no earlier than', c.early, [none, ...range(510, 720, 30).map((x) => [x, time(x)])], (early) => set({ early })), select('End no later than', c.late, [none, ...range(840, 1200, 60).map((x) => [x, time(x)])], (late) => set({ late }))),
      h('div.sg-pair', select('Most exams', c.exams, [none, ...range(0, 4, 1).map((x) => [x, x ? String(x) : 'No exams'])], (exams) => set({ exams })), select('Longest day, first class to last', c.longest, [none, ...range(180, 600, 60).map((x) => [x, `${x / 60} hours`])], (longest) => set({ longest }))),
      h('div.sg-pair', select('Black letter (estimate)', c.black, [[null, 'Any number'], ...range(0, 4, 1).map((x) => [x, x ? `Aim for ${x}` : 'None'])], (black) => set({ black })), select('Usually no Honors cap', c.small, [[null, 'Any number'], ...range(1, 4, 1).map((x) => [x, `Aim for ${x}`])], (small) => set({ small }))),
      profs,
      h('fieldset', h('legend.small', 'Must include a course that is'), ['exp', 'pr', 'ccc'].map((k) => check(REQ[k], c[k], (v) => set({ [k]: v })))),
      check('Suggest courses I have not marked when the term is short', c.fill, (fill) => set({ fill })), check('Avoid exams on the same or back-to-back days', c.spread, (spread) => set({ spread })), check('Skip courses that need permission or an application', c.noPerm, (noPerm) => set({ noPerm })),
      btn('.link', 'Reset limits', () => { set({ ...DEFAULTS, prefer: c.prefer, avoid: c.avoid }); redraw(); }));
    if (used) el.querySelector('summary').append(h('span.muted.small', ' in use'));
    const redraw = () => { const x = limits(); x.open = true; el.replaceWith(x); x.querySelector('summary').focus(); };
    return el;
  }
  function setup() {
    step = 1; drawCourses(); drawHits();
    const names = kept().length || now.length ? joined(now.map((o) => o.title)) : '';
    mountIn(body, now.length > 0 && h('div.sg-keep', check(now.length === 1 ? 'Keep this course' : `Keep these ${now.length} courses`, keepOn, (on) => { keepOn = on; dropped.clear(); drawCourses(); }), h('p.small.muted', names)),
      needs, h('h3', now.length ? 'Other courses to include' : 'Courses to include'), note, list,
      h('div.sg-field', h('label.small', { for: 'sg-q' }, 'Add a course'), box, hits), limits(),
      h('div.sg-foot.row', btn('.primary', 'Show schedules', () => results(true))));
  }

  // ---- step 2: schedules
  function use(r) {
    save(); close(); let name, was;
    const undo = store.update('schedule', (s) => { // an empty schedule is used first, so nothing is lost
      const x = (s.sched[term] ??= schedOf(term, s)), empty = x.list.findIndex((l) => !l.picks.length), i = !x.list[x.active].picks.length ? x.active : empty < 0 ? x.active : empty;
      if (i !== x.active) was = x.list[x.active].name; x.list[i].picks = [...r.crns]; x.active = i; name = x.list[i].name;
    });
    toast(`Saved as schedule ${name}.${was ? ` Schedule ${was} is still there.` : ''}`, { label: 'Undo', onClick: undo });
  }
  function card(r) {
    const os = r.crns.map((x) => D.offering.get(`${term}-${x}`)), hid = 'sg' + ++uid, first = r.tradeoffs.slice(0, 2), rest = r.tradeoffs.slice(2);
    return h('li', h('article.sg-card', { 'aria-labelledby': hid }, h('h3', { id: hid }, r.label), miniWeek(os),
      h('ul.sg-picks', os.map((o) => h('li', h('strong', o.title), h('span.small.muted', `${o.prof.join(', ') || 'Professor not posted'}. ${unitText(o)}. ${meets(o.m)}`), h('span.small.sg-why', r.why[o.crn]), evalBadge(o)))),
      first.length > 0 && lines(first, '.sg-cons'),
      more('More about this schedule', false, lines([...r.reasons, ...rest])),
      btn('.primary', 'Use this schedule', () => use(r), { 'aria-describedby': hid })));
  }
  function applyFix(f) {
    if (f.patch) set(f.patch); else { const g = f.drop ?? f.demote; if (f.drop && now.some((o) => o.g === g)) dropped.add(g); own[g] = f.drop ? 'skip' : 'want'; }
    results(true);
  }
  function results(focus) {
    step = 2; const r = roles(), pick = (v) => [...r].filter(([, x]) => x === v).map(([g]) => g), skip = Object.keys(own).filter((g) => own[g] === 'skip' && !r.has(g));
    const out = buildSchedules({ D, term, state: store.get(), must: pick('must'), want: pick('want'), keep: kept().map((o) => o.crn), skip, constraints: c }), three = out.slice(0, 3);
    const head = out.length ? `${count(three.length, 'schedule')} without a time clash` : 'Nothing fits yet', again = three.flatMap((x) => x.added);
    mountIn(body, h('div.sg-top.row', h('h3', { tabindex: '-1' }, head), btn('', 'Change my choices', () => { setup(); body.focus(); body.closest('dialog').scrollTop = 0; })),
      out.length ? h('ol.sg-list', three.map(card)) : h('div.stack', h('p', 'Here is what is in the way. Changing one of these may be enough.'), h('ul.sg-blocks', out.blocked.map((b) => h('li', h('span', b.text), b.fix && btn('', b.fix.label, () => applyFix(b.fix)))))),
      again.length > 0 && btn('', 'Show other suggestions', () => { c = { ...c, shown: [...new Set([...c.shown, ...again])] }; results(true); }),
      h('p.small.muted', 'These use the public course list. They do not reserve a seat.'));
    if (focus) { body.closest('dialog').scrollTop = 0; body.querySelector('h3').focus({ preventScroll: true }); }
  }
  setup(); close = dialog(`Build a schedule for ${L}`, body, { wide: true });
  body.closest('dialog').addEventListener('close', save);
  loadEvals().then((ok) => { if (ok && body.isConnected && step === 2) results(false); }).catch(() => {});
}

// Also two steps: what we will use, then the terms with everything we would add.
export function openPlanBuilder({ D, store }) {
  const saved = store.get().prefs.suggest ?? {}, aim = store.get().prefs.plan?.blYear; let o = { ...PLAN_DEFAULTS, ...saved.plan, touchNext: false, ...(aim !== undefined ? { black: aim || null } : {}) }, skip = new Set(), result, close;
  const body = h('div.sg', { tabindex: '-1' }), save = () => store.update('suggest settings', (s) => { const { touchNext, ...plan } = o; s.prefs.suggest = { ...s.prefs.suggest, plan }; });
  const chosen = () => { const plan = {}; for (const [t, l] of Object.entries(result.plan)) { const keep = l.filter((e, i) => !skip.has(`${t}|${i}`)); if (keep.length) plan[t] = keep; } return plan; };
  const top = () => { const x = body.closest('dialog'); if (x) x.scrollTop = 0; };
  function add() {
    const plan = chosen(), n = Object.values(plan).flat().length; save(); close();
    const undo = store.update('plan', (s) => { for (const [t, l] of Object.entries(plan)) (s.plan[t] ??= []).push(...structuredClone(l)); });
    toast(`Added ${count(n, 'item')} to your plan.`, { label: 'Undo', onClick: undo });
  }
  function pickYear() {
    mountIn(body, h('p', 'Which class are you in? This tells us which terms to fill.'), h('div.row', classChoices(D.next).map((x) => btn('', `${x.label}, started ${termLabel(x.start)}`, () => { store.update('profile', (s) => { s.profile.start = x.start; s.profile.grad = x.grad; }); setup(); body.focus(); }))));
  }
  function setup() {
    const s = store.get(), placed = new Set(Object.values(s.plan).flat().map((e) => e.g)), marks = (v) => Object.entries(s.interest).filter(([g, x]) => x === v && D.group.has(g) && !placed.has(g)).map(([g]) => D.group.get(g).title), must = marks('must'), want = marks('want'), needs = needsNow(s, D).map((x) => x.title).filter(Boolean);
    const some = (l) => (l.length > 5 ? `${l.slice(0, 5).join(', ')}, and ${l.length - 5} more` : joined(l)), item = (k, v) => h('li', h('strong', k + ': '), v);
    mountIn(body, h('p', 'We keep everything already in your plan and suggest the rest. You review it before anything is added.'),
      h('ul.sg-uses', must.length > 0 && item('Must', some(must)), want.length > 0 && item('Want', some(want)), needs.length > 0 && item('Still needed for your degree', joined(needs)), !must.length && !want.length && h('li.muted', 'You have not marked any courses Must or Want. That is fine. We leave open slots for you to fill later.')),
      more('More limits', false, h('div.sg-pair', select('Fewest units a term', o.min, range(12, 16, 1).map((x) => [x, String(x)]), (min) => { o = { ...o, min }; }), select('Black letter a year (estimate)', o.black, [[null, 'Do not balance'], ...range(1, 4, 1).map((x) => [x, `About ${x}`])], (black) => { o = { ...o, black }; })), check('Fill the remaining units with suggestions and open slots', o.fill, (fill) => { o = { ...o, fill }; })),
      h('div.sg-foot.row', btn('.primary', 'Show a plan', () => { skip = new Set(); draw(); })));
  }
  function draw() {
    result = suggestPlan({ D, state: store.get(), options: o }); const back = btn('', 'Change my choices', () => { setup(); body.focus(); top(); });
    if (result.problem) { mountIn(body, h('p', { tabindex: '-1' }, result.problem), h('div.row', back)); body.querySelector('p').focus(); return; }
    const go = btn('.primary', '', add), label = () => { const n = Object.values(chosen()).flat().length; go.textContent = n ? `Add ${count(n, 'item')} to my plan` : 'Nothing to add'; go.disabled = !n; };
    const state = store.get(), short = (t) => /^.*?[.](?= |$)/.exec(t)?.[0] ?? t, used = new Set();
    const rowsOf = (t) => { // open slots of a term share one row
      const rows = []; (result.plan[t] ?? []).forEach((e, i) => { const r = result.reasons.find((x) => x.t === t && !used.has(x) && (e.g ? x.g === e.g : x.title === e.custom)); if (r) used.add(r); const slot = /^Open slot/.test(e.custom ?? ''), u = unitsOf(e, t, D).v, was = slot && rows.find((x) => x.slot); if (was) { was.ids.push(`${t}|${i}`); was.u += u; } else rows.push({ slot, ids: [`${t}|${i}`], u, title: slot ? 'Open slot, choose later' : r?.title ?? e.custom, text: slot ? 'Small classes, which usually have no Honors cap, work well here.' : short(r?.text ?? '') }); });
      return rows;
    };
    mountIn(body, h('h3', { tabindex: '-1' }, 'Suggested plan'), result.notes.map((t) => h('p.sg-note', t)),
      result.kept && h('p', btn('.link', `Suggest courses for ${termLabel(result.kept)} too`, () => { o = { ...o, touchNext: true }; skip = new Set(); draw(); })),
      result.terms.map(({ t, units, listed }) => {
        const mine = (state.plan[t] ?? []).length, rows = rowsOf(t), total = h('span.small.muted'), sum = () => { const off = rows.reduce((k, r) => k + (skip.has(r.ids[0]) ? r.u : 0), 0); total.textContent = `${count(units - off, 'unit')}${mine ? `, including ${count(mine, 'course')} you already placed` : ''}`; };
        sum();
        return h('section.sg-term', h('header.row', h('h3', termLabel(t)), !listed && h('span.tag.guess', 'Estimate, not posted yet'), total),
          rows.length ? h('ul', rows.map((r) => h('li', h('label.sg-row', h('input', { type: 'checkbox', checked: !skip.has(r.ids[0]), onChange: (ev) => { for (const id of r.ids) ev.currentTarget.checked ? skip.delete(id) : skip.add(id); sum(); label(); } }), h('span', h('strong', r.title), h('span.small.muted', ` ${count(r.u, 'unit')} `), r.slot && h('span.tag.guess', 'Suggested'), h('span.small.sg-why', r.text)))))) : h('p.small.muted', 'Nothing to add. This term already has enough.'));
      }),
      result.unplaced.length > 0 && h('section.sg-term', h('h3', 'Could not place'), lines(result.unplaced.map((x) => `${x.title}: ${x.text}`))),
      result.left.length > 0 && h('section.sg-term', more(`Still open for the degree (${result.left.length})`, false, lines(result.left.map((x) => `${x.title}: ${x.text}`)))),
      h('p.small.muted', 'Future terms are guesses based on past terms. Confirm requirements with the registrar and Degree Audit.'),
      h('div.sg-foot.row', go, back));
    label(); top(); body.querySelector('h3').focus({ preventScroll: true });
  }
  if (termsOf(store.get()).length) setup(); else pickYear();
  close = dialog('Suggest a plan', body, { wide: true });
}
