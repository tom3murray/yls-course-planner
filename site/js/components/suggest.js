// The schedule builder's dialog for one posted term (openScheduleBuilder), and the small week it shares with Compare.
import { h, icon, toast, dialog, mountIn, announce } from '../lib/dom.js';
import { DAYS, DAYS_LONG, time, meets, termLabel, units as unitText } from '../lib/format.js';
import { buildSchedules, needsNow, DEFAULTS } from '../lib/suggest.js';
import { makeSearch } from '../lib/search.js';
import { loadEvals, evalsLoaded } from '../lib/evals.js';
import { withUnits } from '../lib/schedule.js';
import { schedOf, schedLabel, picksOf } from '../lib/store.js';
import { tones } from './week.js';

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

const joined = (a) => (a.length < 3 ? a.join(' and ') : `${a.slice(0, -1).join(', ')}, and ${a.at(-1)}`);
// A week small enough to compare at a glance. The list beneath it says the same in words.
export function miniWeek(os) {
  const color = tones(os, false), m = os.flatMap((o) => (o.m ?? []).filter((x) => x[0] < 6).map((x) => [x, o])), lo = Math.min(540, ...m.map(([x]) => x[1])), hi = Math.max(1080, ...m.map(([x]) => x[2])), y = (t) => ((t - lo) / (hi - lo)) * 100 + '%';
  return h('div.sg-week', { 'aria-hidden': 'true' }, [1, 2, 3, 4, 5].map((d) => h('div', h('span', DAYS[d]), h('div.sg-day', m.filter(([x]) => x[0] === d).map(([x, o]) => h('i.week-block.week-t' + color.get(o.g), { title: o.title, style: { top: y(x[1]), height: `calc(${((x[2] - x[1]) / (hi - lo)) * 100}% - 1px)` } }))))));
}

// Three schedules at once, built around what is already chosen. "Change what we use" holds the few things a student may want to set.
export function openScheduleBuilder({ D, store, term = D.next }) {
  const saved = store.get().prefs.suggest ?? {}, offered = new Map(); for (const o of D.byTerm.get(term) ?? []) offered.has(o.g) ? offered.get(o.g).push(o) : offered.set(o.g, [o]);
  // Only limits that have a control here are remembered, so nothing works in the background unseen.
  const base = { ...DEFAULTS, black: null }, KEEP = ['min', 'max', 'off', 'early', 'late', 'noPerm', 'plain'];
  let c = { ...base, ...Object.fromEntries(Object.entries(saved.c ?? {}).filter(([k]) => KEEP.includes(k))) }, close, showing = false; const own = Object.fromEntries(Object.entries(saved.roles?.[term] ?? {}).filter(([, v]) => v !== 'skip')); // own: courses added or left out here. What was left out is not remembered, because nothing shows it
  const L = termLabel(term), title = (g) => D.group.get(g)?.title ?? g, search = makeSearch(D);
  const now = picksOf(term, undefined, store.get()).map((crn) => D.offering.get(`${term}-${crn}`)).filter(Boolean), dropped = new Set(); // dropped: classes on the schedule that may be left out
  const kept = () => now.filter((o) => !dropped.has(o.g));
  const roles = () => { // group -> 'must' | 'want', in a stable order: courses added here, and courses marked in the long-term plan
    const m = new Map(), k = new Set(kept().map((o) => o.g)); for (const [g, v] of Object.entries({ ...(c.plain ? {} : store.get().interest), ...own })) if ((v === 'must' || v === 'want' || v === 'maybe') && offered.has(g) && !k.has(g)) m.set(g, v);
    return m;
  };
  const uses = () => { // what shapes the options without being on this screen
    const s = store.get(); return [Object.entries(s.interest ?? {}).some(([g, v]) => v && offered.has(g)) && 'your list “If there’s room”', Object.values(s.prefs?.profs ?? {}).some((v) => v === 'like' || v === 'avoid') && 'the professors you follow or avoid', evalsLoaded() && 'the evaluations you loaded', needsNow(s, D).length > 0 && 'what your degree still needs'].filter(Boolean);
  };
  const save = () => store.update('suggest settings', (s) => { s.prefs.suggest = { ...s.prefs.suggest, c: Object.fromEntries(KEEP.map((k) => [k, c[k]])), roles: { ...s.prefs.suggest?.roles, [term]: own } }; });
  const body = h('div.sg', { tabindex: '-1' }), set = (patch) => { c = { ...c, ...patch, shown: [] }; };

  // ---- what we use
  const list = h('ul.sg-courses'), hits = h('ul.sg-hits'), box = h('input.input', { type: 'search', id: 'sg-q', placeholder: 'Add another class', autocomplete: 'off', onInput: () => drawHits(), onKeydown: (e) => { if (e.key === 'Enter') { e.preventDefault(); hits.querySelector('button')?.click(); } else if (e.key === 'Escape' && box.value) { e.preventDefault(); box.value = ''; drawHits(); } } });
  function drawHits() {
    const found = search.offerings(term, box.value), seen = new Set([...kept().map((o) => o.g), ...roles().keys()]), top = [];
    for (const o of found ?? []) if (!seen.has(o.g)) { seen.add(o.g); top.push(o); if (top.length === 5) break; }
    mountIn(hits, top.map((o) => h('li', h('button.sg-hit', { type: 'button', onClick: () => { dropped.delete(o.g); own[o.g] = 'must'; box.value = ''; drawCourses(); drawHits(); box.focus(); announce(`${o.title} added.`); } }, icon('plus'), h('span', h('strong', o.title), h('span.muted.small', offered.get(o.g).map((x) => x.prof.join(', ')).filter(Boolean).join('; ')))))),
      found && !top.length && h('li.muted.small', found.length ? 'Already in the list.' : `Nothing in ${L} matches.`));
  }
  function drawCourses() {
    const all = [...kept().map((o) => o.g), ...roles().keys()];
    mountIn(list, [...new Set(all)].map((g, i) => h('li', h('span.sg-name', title(g)), btn('.icon-btn', icon('x'), () => { if (now.some((o) => o.g === g)) dropped.add(g); own[g] = 'skip'; drawCourses(); (list.children[Math.min(i, list.children.length - 1)]?.querySelector('button') ?? box).focus(); }, { 'aria-label': `Leave out ${title(g)}` }))));
  }
  function setup() {
    const used = [...body.querySelectorAll('select')].indexOf(document.activeElement); showing = false; drawCourses(); drawHits(); const none = [null, 'Any time'], hours = (a, b) => range(a, b, 60).map((x) => [x, time(x)]);
    mountIn(body, h('section', h('h3', 'Classes to include'), list, h('label.sr-only', { for: 'sg-q' }, 'Include another class'), box, hits),
      h('fieldset', h('legend', 'Keep these days free'), h('div.sg-days', [1, 2, 3, 4, 5].map((d) => h('button.btn', { type: 'button', 'aria-label': DAYS_LONG[d], 'aria-pressed': String(c.off.includes(d)), onClick: (e) => { const on = !c.off.includes(d); e.currentTarget.setAttribute('aria-pressed', String(on)); set({ off: on ? [...c.off, d].sort() : c.off.filter((x) => x !== d) }); } }, DAYS[d])))),
      h('div.sg-pair', select('Start no earlier than', c.early, [none, ...hours(540, 720)], (early) => set({ early })), select('End no later than', c.late, [none, ...hours(840, 1140)], (late) => set({ late }))),
      h('div.sg-pair', select('Fewest units', c.min, range(9, 16, 1).map((x) => [x, String(x)]), (min) => { set({ min, max: Math.max(min, c.max) }); setup(); }), select('Most units', c.max, range(10, 18, 1).map((x) => [x, String(x)]), (max) => { set({ max, min: Math.min(max, c.min) }); setup(); })),
      check('Skip classes that need permission or an application', c.noPerm, (noPerm) => set({ noPerm })),
      h('div.sg-foot.row', btn('.primary', 'Show schedules', () => results(true)))); if (used >= 0) body.querySelectorAll('select')[used].focus({ preventScroll: true });
  }

  // ---- the schedules
  function use(r) {
    save(); close(); let at, was;
    const undo = store.update('schedule', (s) => { // an empty schedule is used first, so nothing is lost
      const x = (s.sched[term] ??= schedOf(term, s)), empty = x.list.findIndex((l) => !l.picks.length), i = !x.list[x.active].picks.length ? x.active : empty < 0 ? x.active : empty;
      if (i !== x.active) was = x.active; x.list[i].picks = [...r.crns]; x.active = i; at = i;
    });
    toast(was == null ? 'Schedule saved' : `Saved as ${schedLabel(term, at)}. ${schedLabel(term, was)} is still there.`, { label: 'Undo', onClick: undo });
  }
  function card(r, i) {
    const os = r.crns.map((x) => D.offering.get(`${term}-${x}`)), hid = 'sg' + ++uid, color = tones(os, false), free = [1, 2, 3, 4, 5].filter((d) => !os.some((o) => o.m.some((m) => m[0] === d))).map((d) => DAYS_LONG[d]), chosen = store.get().plan[term];
    const stay = new Set(kept().map((o) => o.crn)), added = os.filter((o) => !stay.has(o.crn)), old = os.length - added.length;
    return h('li', h('article.sg-card', { 'aria-labelledby': hid }, h('h3', { id: hid }, `Option ${i + 1}`), h('p.sg-sum', h('strong', count(r.units, 'unit')), `, ${count(r.exams, 'exam')}`, h('span.muted', free.length ? `Free on ${joined(free)}` : 'Class every weekday')), miniWeek(os),
      old > 0 && added.length > 0 && h('p.small.muted', `Your ${old === 1 ? 'class' : `${old} classes`}, plus:`),
      h('ul.sg-picks', (added.length ? added : os).map((o) => h('li', h('i.classes-dot.week-t' + color.get(o.g)), h('div', h('strong', o.title), h('span.small.muted', `${o.prof.join(', ') || 'Professor not posted'}. ${unitText(o)}${o.u2 ? `, counted as ${withUnits([o], chosen)[0].u}` : ''}. ${meets(o.m)}`))))),
      r.tradeoffs.length > 0 && h('p.sg-con.small', r.tradeoffs[0]),
      btn('', 'Use this schedule', () => use(r), { 'aria-describedby': hid })));
  }
  function applyFix(f) {
    if (f.patch) set(f.patch); else { const g = f.drop ?? f.demote; if (f.drop && now.some((o) => o.g === g)) dropped.add(g); own[g] = f.drop ? 'skip' : 'want'; }
    results(true);
  }
  function results(focus) {
    showing = true; const r = roles(), pick = (v) => [...r].filter(([, x]) => x === v).map(([g]) => g), skip = Object.keys(own).filter((g) => own[g] === 'skip' && !r.has(g));
    const out = buildSchedules({ D, term, state: store.get(), must: pick('must'), want: pick('want'), keep: kept().map((o) => o.crn), skip, constraints: c }), k = kept().length, stay = new Set(kept().map((o) => o.crn)), adds = k ? out.filter((x) => x.crns.some((crn) => !stay.has(crn))) : out, three = adds.slice(0, 3), again = three.flatMap((x) => x.added);
    const load = withUnits(kept(), store.get().plan[term]).reduce((u, o) => u + o.u, 0), full = k > 0 && !adds.length && (out.length > 0 || load + 2 > c.max);
    const clash = adds.length > 0 && kept().some((o) => !adds[0].crns.includes(o.crn)), lead = full ? (load + 2 > c.max ? 'Your schedule is already full. Remove a class or raise the most units.' : 'No other class fits around yours within these limits.') : !out.length ? 'Nothing fits yet. Changing one of these may be enough.' : clash ? 'We kept the classes that fit together and added others around them.' : k ? `${k === 1 ? 'Your class stays' : `Your ${k} classes stay`}. We added classes that fit around ${k === 1 ? 'it' : 'them'}.` : r.size ? 'Built from the courses you marked, with no time clashes.' : 'Ideas to start from, with no time clashes. Swap anything you like.';
    const used = uses();
    mountIn(body, h('div.sg-top', h('p', { tabindex: '-1' }, lead), btn('', 'Change what we use', () => { setup(); body.focus(); body.closest('dialog').scrollTop = 0; })),
      !full && used.length > 0 && h('p.sg-note.small.muted', c.plain ? 'Not used: ' : 'Also used: ', joined(used), '. ', btn('.link', c.plain ? 'Use this too' : 'Do not use this', () => { set({ plain: !c.plain }); results(true); })),
      full ? null : adds.length ? h('ol.sg-list', three.map(card)) : h('ul.sg-blocks', out.blocked.map((b) => h('li', h('span', b.text), b.fix && btn('', b.fix.label, () => applyFix(b.fix))))),
      again.length > 0 && h('div', btn('', 'Show three others', () => { c = { ...c, shown: [...new Set([...c.shown, ...again])] }; results(true); })));
    if (focus) { body.closest('dialog').scrollTop = 0; body.querySelector('p').focus({ preventScroll: true }); }
  }
  results(false); close = dialog(`Schedules for ${L}`, body, { wide: true });
  body.closest('dialog').addEventListener('close', save);
  loadEvals().then((ok) => { if (ok && body.isConnected && showing) results(body.contains(document.activeElement)); }).catch(() => {});
}
