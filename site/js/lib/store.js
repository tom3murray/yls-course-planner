// The student's own data. Lives only in this browser (localStorage). Every change goes through update().
import { nextTermCode } from './format.js';
import { assignTones } from './tones.js';
export const KEY = 'yls-planner.v1';
export const blank = () => { const plan = {}; return {
  v: 1,
  profile: { start: null, grad: null, joint: false },  // term codes; null until the student says. Optional: transfer: true, away: [termCode], credit: {units, crim, pr, exp, saw, sp, ccc, graded, asOf}
  interest: {},   // groupId -> 'must' | 'want' | 'maybe' | 'no'
  notes: {},      // groupId -> text
  sched: {},      // termCode -> { active: 0, list: [{ name: 'A', picks: [crn...], out?: [crn...] }, B, C], g: { crn: groupId }, c: { groupId: color }, done: 1 once the term is over and `plan` holds its record }
  bids: {},       // termCode -> { order, done, skip, status: { crn: 'in' | 'wait' | 'out' }, swap } (views/bid.js, lib/results.js)
  plan,           // termCode -> [{ g: groupId, crn?, u?: units, tag?: 'saw'|'sp'|'pr'|'exp', custom?: title }]. Always the ACTIVE plan
  plans: { active: 0, list: [{ name: 'My plan', plan }] }, // alternative plans. The active one's entries are in `plan`; use plansOf()
  prefs: {},      // free-form per-view preferences, keyed by view name
}; };
let mem = null, seen = null; const subs = new Set(), hist = []; // seen: the stored text this tab last read or wrote
const read = () => { try { return localStorage.getItem(KEY); } catch { return undefined; } }; // undefined: storage is off
const isObj = (x) => !!x && typeof x === 'object' && !Array.isArray(x);
const keep = (o, ok) => Object.fromEntries(Object.entries(isObj(o) ? o : {}).filter(([k, v]) => k !== '__proto__' && ok(v, k)));
const isTerm = (t) => /^\d{4}0[123]$/.test(t);
export const MAX_PLANS = 6;
const planName = (n) => (typeof n === 'string' ? n.trim().slice(0, 40) : '');
const freeName = (n, others) => { let out = n; for (let i = 2; others.some((x) => x.name === out); i++) out = `${n.slice(0, 36)} ${i}`; return out; }; // names stay unique, since undo finds a plan by its name
const planTerms = (p) => Object.fromEntries(Object.entries(keep(p, (v, k) => Array.isArray(v) && isTerm(k))).map(([t, l]) => [t, l.filter((e) => isObj(e) && (typeof e.g === 'string' || typeof e.custom === 'string'))]));
export const cleanCredit = (c) => { const o = {}; if (!isObj(c)) return o; for (const k of ['units', 'exp', 'graded']) if (Number(c[k]) > 0) o[k] = Math.min(83, Number(c[k])); for (const k of ['crim', 'pr', 'saw', 'sp', 'ccc']) if (c[k]) o[k] = true; if (isTerm(c.asOf)) o.asOf = c.asOf; return o; };
// Repairs whatever is in storage (old versions, half-written or hand-edited data) without throwing away what is still good.
export function migrate(s) {
  const b = blank(); if (!isObj(s)) return b;
  const p = isObj(s.profile) ? s.profile : {};
  b.profile = { ...p, start: isTerm(p.start) ? p.start : null, grad: isTerm(p.grad) ? p.grad : null, joint: !!p.joint };
  if (b.profile.start && b.profile.grad && b.profile.grad < b.profile.start) b.profile.grad = null;
  if (typeof p.transfer !== 'boolean') delete b.profile.transfer;
  if ('away' in p) b.profile.away = [...new Set(Array.isArray(p.away) ? p.away.filter(isTerm) : [])].sort();
  if ('credit' in p) b.profile.credit = cleanCredit(p.credit);
  b.interest = keep(s.interest, (v) => ['must', 'want', 'maybe', 'no'].includes(v));
  b.notes = keep(s.notes, (v) => typeof v === 'string');
  for (const [t, x] of Object.entries(keep(s.sched, (v, k) => isObj(v) && isTerm(k)))) {
    const list = (Array.isArray(x.list) ? x.list : []).filter(isObj).slice(0, 3).map((l, i) => ({ ...l, name: typeof l.name === 'string' && l.name ? l.name.slice(0, 40) : 'ABC'[i], picks: [...new Set((Array.isArray(l.picks) ? l.picks : []).map(String))].filter((c) => /^\d{4,6}$/.test(c)), ...(l.out && { out: (Array.isArray(l.out) ? l.out : []).map(String).filter((c) => /^\d{4,6}$/.test(c)) }) }));
    while (list.length < 3) list.push({ name: 'ABC'[list.length], picks: [] });
    b.sched[t] = { ...x, active: [0, 1, 2].includes(x.active) ? x.active : 0, list, ...(x.g && { g: keep(x.g, (v) => typeof v === 'string') }), ...(x.c && { c: keep(x.c, (v) => Number.isInteger(v) && v >= 0 && v < 8) }) };
  }
  b.bids = keep(s.bids, (v, k) => isObj(v) && isTerm(k));
  const list = []; for (const x of (Array.isArray(s.plans?.list) ? s.plans.list : []).filter(isObj).slice(0, MAX_PLANS)) list.push({ name: freeName(planName(x.name) || (list.length ? `Plan ${list.length + 1}` : 'My plan'), list), plan: planTerms(x.plan) });
  if (!list.length) list.push(b.plans.list[0]);
  const active = Number.isInteger(s.plans?.active) && list[s.plans.active] ? s.plans.active : 0;
  b.plan = isObj(s.plan) ? planTerms(s.plan) : list[active].plan ?? {}; list[active].plan = b.plan; b.plans = { active, list };
  b.prefs = keep(s.prefs, (v) => v != null); settle(b, true);
  return b;
}
/** A class marked "Not in" is never in `picks`: it waits in `out`, as does one on a waitlist whose place another class took. One whose mark is gone returns.
 *  old: data as saved, where the mark may be older than `out` and wins. After a change the schedule wins: whoever adds the class again has a seat after all. */
function settle(s, old) {
  for (const [t, x] of Object.entries(s.sched)) {
    if (x.done) continue; const mark = isObj(s.bids[t]?.status) ? s.bids[t].status : {};
    for (const l of x.list) for (const c of [...l.picks]) if (mark[c] === 'out') { if (old) { l.picks = l.picks.filter((y) => y !== c); l.out = [...(l.out ?? []), c]; } else delete mark[c]; }
    for (const l of x.list) { if (!l.out) continue;
      const off = [...new Set(l.out)].filter((c) => !l.picks.includes(c)), stay = off.filter((c) => mark[c] === 'out' || mark[c] === 'wait');
      l.picks.push(...off.filter((c) => !stay.includes(c))); if (stay.length) l.out = stay; else delete l.out; }
  }
}
// ---- the catalog, once it has loaded. Every change goes through tend(), so the saved data stays right when a term ends or a class disappears.
let cat = null;
export const catalog = () => cat;
export function useCatalog(D) { cat = D; applyAliases(D); update('catalog', () => {}); }
/** The entries of a term that has a schedule: its active picks first, with what the plan knows about them, then the plan's own items.
 *  An entry with live: 1 has been on the schedule, so when its section is not there now, the student took it out. */
export function scheduled(s, t, D, plan = s.plan[t] ?? [], past) {
  const picks = picksOf(t, undefined, s), left = plan.filter((e) => !(e.live && e.crn && !picks.includes(e.crn))), out = [];
  for (const crn of picks) {
    let g = D.offering.get(`${t}-${crn}`)?.g; if (!g && past) g = s.sched[t].g?.[crn]; if (!g) continue;
    let i = left.findIndex((e) => e.g === g && e.crn === crn); if (i < 0) i = left.findIndex((e) => e.g === g && !picks.includes(e.crn));
    out.push({ ...(i < 0 ? {} : left.splice(i, 1)[0]), g, crn, live: 1 });
  }
  return [...out, ...left.filter((e) => !e.g || !out.some((x) => x.g === e.g))];
}
/** What the student took in a finished term: the final schedule and their own items, or the record they made later. */
export function tookIn(s, t, D, plan = s.plan[t] ?? []) {
  const x = s.sched[t], picks = picksOf(t, undefined, s); if (!x || x.done || (!plan.some((e) => e.live) && plan.some((e) => e.crn && !picks.includes(e.crn)))) return plan;
  const all = scheduled(s, t, D, plan, true), first = t === s.profile.start && !isTransfer(s); // the school assigns the first term, so its courses count without a section
  return (all.some((e) => e.live) && !first ? all.filter((e) => e.live || !e.g) : all).map(({ live, ...e }) => e);
}
function tend(s) {
  if (!cat) return;
  for (const [t, x] of Object.entries(s.sched)) {
    const g = {}; for (const c of new Set(x.list.flatMap((l) => [...l.picks, ...(l.out ?? [])]))) { const id = cat.offering.get(`${t}-${c}`)?.g ?? x.g?.[c]; if (id) g[c] = id; } // which course a pick was, should its class leave the catalog
    Object.keys(g).length ? (x.g = g) : delete x.g; assignTones(x);
    if (t >= cat.next || x.done || isAway(s, t) || (s.profile.start && t < s.profile.start)) continue;
    const plans = s.plans.list.map((p, i) => (i === s.plans.active ? s.plan : (p.plan ??= {}))), now = plans.map((p) => tookIn(s, t, cat, p[t]));
    plans.forEach((p, i) => { if (now[i].length) p[t] = now[i]; else delete p[t]; }); x.done = 1;
  }
}
// A course is in the plan once. One that was planned for a later term and now stands on next semester's schedule has moved there, whichever page put it there.
// Its entry remembers the term it came from (`from`), and goes back when the class is taken off the schedule again. Removed in My plan, it is gone.
// A later copy that the student adds while the class is on the schedule is a repeat on purpose, and stays.
/** Courses that change every time, or run over several terms, may be taken again for credit. */
export const AGAIN = /directed research|reading group|supervised|externship|^advanced .*(clinic|fieldwork|project)|workshop/i;
const gidOf = (g) => cat.group.get(g)?.id ?? g;
const onNext = (s) => new Map(!cat || isAway(s, cat.next) ? [] : picksOf(cat.next, undefined, s).map((c) => cat.offering.get(`${cat.next}-${c}`)).filter((o) => o && !o.yl && !AGAIN.test(o.title)).map((o) => [o.g, o.crn]));
const laterOf = (s) => new Map(!cat ? [] : Object.keys(s.plan).filter((t) => t > cat.next).sort().reverse().flatMap((t) => s.plan[t].filter((e) => e.g).map((e) => [gidOf(e.g), t]))); // the first of several
function once(s, was, later, what) {
  if (!cat) return; const t = cat.next, now = onNext(s);
  for (const [g, crn] of now) {
    if (was.has(g) || !later.has(g)) continue; let from = null, kept = {};
    for (const x of Object.keys(s.plan).filter((x) => x > t).sort()) s.plan[x] = s.plan[x].filter((e) => { if (gidOf(e.g) !== g) return true; if (!from) { from = x; kept = e; } return false; });
    if (!from) continue; const { crn: _, live, ...own } = kept, l = (s.plan[t] ??= []), e = l.find((x) => x.g && gidOf(x.g) === g && (!x.crn || x.crn === crn));
    e ? Object.assign(e, { ...own, ...e, from }) : l.push({ ...own, g, crn, live: 1, from });
  }
  for (const g of was.keys()) {
    const i = now.has(g) ? -1 : (s.plan[t] ?? []).findIndex((e) => e.from && e.g && gidOf(e.g) === g); if (i < 0) continue;
    const [{ from, crn, live, ...own }] = s.plan[t].splice(i, 1); if (!s.plan[t].length) delete s.plan[t];
    if (what !== 'plan' && from > t && !laterOf(s).has(g)) (s.plan[from] ??= []).push(own);
  }
}
// Next semester is one schedule, whichever plan is on screen. Another plan's classes for it must not pour into that schedule.
function align(s) {
  const t = cat?.next, l = t && s.plan[t]; if (!l || !picksOf(t, undefined, s).length) return;
  for (const e of l) if (e.g) { const secs = cat.group.get(e.g)?.off.filter((o) => o.t === t) ?? [], crn = e.crn ?? (secs.length === 1 ? secs[0].crn : null); if (crn) { e.crn = crn; e.live = 1; } }
}
// The registrar sometimes renames a course. Saved choices follow it to the new id. (data.js also maps old ids in D.group, so compare ids.)
export function applyAliases(D) {
  const m = new Map(); for (const g of D.groups) for (const a of g.aliases ?? []) if (D.group.get(a)?.id !== a) m.set(a, g.id);
  if (!m.size) return; const s = get(), keyed = (x) => [x.interest, x.notes, x.prefs.blackletter].filter(isObj), boards = (x) => plansOf(x).list.map((p) => p.plan);
  if (![...keyed(s).flatMap(Object.keys), ...boards(s).flatMap((p) => Object.values(p).flat()).map((e) => e.g)].some((g) => m.has(g))) return;
  update('renamed courses', (st) => {
    for (const o of keyed(st)) for (const [old, now] of m) if (old in o) { o[now] ??= o[old]; delete o[old]; }
    for (const p of boards(st)) for (const [t, l] of Object.entries(p)) { for (const e of l) if (m.has(e.g)) { e.g = m.get(e.g); e.moved = 1; } p[t] = l.filter((e) => !e.moved || !l.some((x) => x !== e && x.g === e.g && !x.moved)); for (const e of l) delete e.moved; }
  });
}
const parse = (raw) => { try { return migrate(JSON.parse(raw)); } catch { return migrate(null); } };
export const get = () => { if (!mem) { const raw = read(); if (raw !== undefined) seen = raw; mem = parse(raw ?? null); } return mem; };
// Another tab may have saved since this one last looked (a sleeping tab gets no storage events). Its data is newer, so start from it.
const fresh = () => { get(); const raw = read(); if (raw === undefined || raw === seen) return false; seen = raw; mem = parse(raw); return true; };
// `norm` is the state with each plan stored once. Saving and comparing both use it.
const norm = (s) => { const { plan, plans, ...rest } = s, p = plansOf(s); return { ...rest, plans: { active: p.active, list: p.list } }; };
const dump = (s) => { const n = norm(s), a = n.plans.active; return JSON.stringify({ ...n, plan: s.plan, plans: { active: a, list: n.plans.list.map((x, i) => (i === a ? { ...x, plan: null } : x)) } }); };
let failed = false; // while a change could not be saved, app.js keeps a warning on every page
const tell = (name) => { if (typeof dispatchEvent === 'function') dispatchEvent(new CustomEvent(name)); };
const save = () => { const text = dump(mem); try { localStorage.setItem(KEY, text); seen = text; if (failed) { failed = false; tell('store-ok'); } } catch { failed = true; tell('store-full'); } };
const commit = (what) => { save(); emit(what); };
const snap = () => JSON.stringify(norm(mem));

// ---- undo: takes back only what one change did. Anything edited later stays.
const emptySched = () => ({ active: 0, list: ['A', 'B', 'C'].map((name) => ({ name, picks: [] })) });
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const idOf = (e) => (isObj(e) ? e.g ?? (e.custom && 'own:' + e.custom) ?? null : JSON.stringify(e)), key = (e) => idOf(e) ?? e.name;
function takeBack(was, now, cur) { // was -> now is the change; cur is what we have today
  if (same(was, now)) return cur; if (same(cur, now)) return was;
  const some = was ?? now;
  if (Array.isArray(some) && [was ?? [], now ?? [], cur ?? []].every(Array.isArray)) {
    const a = was ?? [], b = now ?? [], c = [...(cur ?? [])];
    if (a.length === b.length && b.length === c.length && [...a, ...b, ...c].every((e) => idOf(e) == null)) return c.map((x, i) => takeBack(a[i], b[i], x));
    const nth = (l, i) => key(l[i]) + '#' + l.slice(0, i).filter((e) => key(e) === key(l[i])).length, by = (l) => new Map(l.map((e, i) => [nth(l, i), e])), A = by(a), B = by(b);
    const out = []; c.forEach((x, i) => { const k = nth(c, i); if (!B.has(k)) out.push(x); else if (A.has(k)) out.push(takeBack(A.get(k), B.get(k), x)); });
    const have = by(out); a.forEach((x, i) => { const k = nth(a, i); if (!B.has(k) && !have.has(k)) out.splice(Math.min(i, out.length), 0, x); });
    return out.length || was ? out : undefined;
  }
  if (isObj(some) && [was ?? {}, now ?? {}, cur ?? {}].every(isObj)) {
    const a = was ?? {}, b = now ?? {}, out = { ...cur };
    for (const k of new Set([...Object.keys(a), ...Object.keys(b)])) { const v = takeBack(a[k], b[k], out[k]); if (v === undefined) delete out[k]; else out[k] = v; }
    return was || Object.keys(out).length ? out : undefined;
  }
  return cur; // changed again since: the later edit wins
}
function change(before, after, what) {
  let used = false;
  const back = () => { if (used) return; used = true; const i = hist.indexOf(back); if (i >= 0) hist.splice(i, 1); fresh(); const was = JSON.parse(before), now = JSON.parse(after);
    for (const t in now.sched) was.sched[t] ??= emptySched(); // a term's three schedules appear with its first pick; that is not a change to take back
    mem = migrate(takeBack(was, now, JSON.parse(snap()))); commit('undo ' + what); };
  hist.push(back); if (hist.length > 50) hist.shift(); return back;
}
// update('what changed', (s) => { mutate s }). Returns an undo function. Views re-render through subscribe().
export function update(what, fn) {
  const reread = fresh(), before = snap(); try { const was = onNext(mem), later = laterOf(mem); fn(mem); settle(mem); sync(mem); tend(mem); once(mem, was, later, what); } catch (e) { mem = parse(before); throw e; } const after = snap();
  if (before === after) { if (reread) emit('other tab'); return () => {}; }
  const back = change(before, after, what); commit(what); return back;
}
export const undo = () => { const b = hist.at(-1); b?.(); return !!b; };
export const replaceAll = (state) => { fresh(); const before = snap(); mem = migrate(JSON.parse(JSON.stringify(state))); tend(mem); const back = change(before, snap(), 'import'); commit('import'); return back; };

// ---- alternative plans. `plan` is always the active one, so views that only care about "the plan" need nothing else.
export const plansOf = (s = get()) => { const p = s.plans?.list?.length ? s.plans : { active: 0, list: [{ name: 'My plan' }] }; return { active: p.active, list: p.list.map((x, i) => ({ ...x, plan: i === p.active ? s.plan : x.plan ?? {} })) }; };
const sync = (s) => { s.plans = plansOf(s); };
export const addPlan = (name, copy = true) => update('plans', (s) => { // copy: start from the plan on screen. The new plan becomes active.
  sync(s); const l = s.plans.list; if (l.length >= MAX_PLANS) return;
  l.push({ name: freeName(planName(name) || `Plan ${l.length + 1}`, l), plan: copy ? structuredClone(s.plan) : {} }); s.plans.active = l.length - 1; s.plan = l.at(-1).plan;
});
export const setActivePlan = (i) => update('plans', (s) => { sync(s); if (!s.plans.list[i]) return; s.plans.active = i; s.plan = s.plans.list[i].plan; align(s); });
export const renamePlan = (i, name) => update('plans', (s) => { sync(s); const l = s.plans.list; if (l[i] && planName(name)) l[i].name = freeName(planName(name), l.filter((_, k) => k !== i)); });
export const removePlan = (i) => update('plans', (s) => { // the last plan cannot be removed
  sync(s); const p = s.plans; if (!p.list[i] || p.list.length < 2) return; const gone = p.active === i; p.list.splice(i, 1); if (p.active > i || p.active >= p.list.length) p.active--; s.plan = p.list[p.active].plan; if (gone) align(s);
});
const emit = (what) => { for (const f of [...subs]) f(mem, what); };
export const subscribe = (fn) => { subs.add(fn); return () => subs.delete(fn); };
if (typeof addEventListener === 'function' && typeof document !== 'undefined') {
  const look = () => { if (mem && fresh()) emit('other tab'); };
  addEventListener('storage', (e) => { if (e.key === KEY || e.key === null) look(); });
  addEventListener('pageshow', look); document.addEventListener('visibilitychange', () => { if (!document.hidden) look(); });
}
// ---- shared selectors and actions
export const schedOf = (term, s = get()) => s.sched[term] ?? emptySched();
// Every term has room for three schedules, but a student sees only those in use. One on its own needs no letter.
export const shownScheds = (term, s = get()) => { const x = schedOf(term, s); return x.list.flatMap((l, i) => (i === x.active || l.picks.length || l.out?.length || l.open || l.name !== 'ABC'[i] ? [i] : [])); };
export const schedLabel = (term, i, s = get()) => { const x = schedOf(term, s), n = x.list[i ?? x.active].name; return shownScheds(term, s).length < 2 ? 'my schedule' : n.length === 1 ? `Schedule ${n}` : n; };
export const picksOf = (term, i, s = get()) => { const x = schedOf(term, s); return x.list[i ?? x.active]?.picks ?? []; };
/** Returns Undo. Its `from`: the later term the course was planned for, if it moved here from one. */
export const togglePick = (term, crn, i) => { const undo = update('schedule', (s) => { const x = (s.sched[term] ??= schedOf(term, s)); const l = x.list[i ?? x.active].picks; const k = l.indexOf(crn); if (k < 0) return l.push(crn); l.splice(k, 1); const m = s.bids[term]?.status; if (m?.[crn] === 'in' && !x.list.some((y) => y.picks.includes(crn))) delete m[crn]; });
  undo.from = get().plan[term]?.find((e) => e.crn === crn)?.from; return undo; };
export const setActive = (term, i) => update('schedule', (s) => { (s.sched[term] ??= schedOf(term, s)).active = i; });
export const setInterest = (g, v) => update('interest', (s) => { v ? (s.interest[g] = v) : delete s.interest[g]; });
export const setNote = (g, t) => update('note', (s) => { t.trim() ? (s.notes[g] = t) : delete s.notes[g]; });
// Transfers start in their second year, so without a graduation term we assume four terms here, not six. Terms away come on top.
export const isTransfer = (s = get()) => (typeof s.profile.transfer === 'boolean' ? s.profile.transfer : !!s.prefs?.plan?.transfer);
export const isAway = (s, term) => !!s.profile.away?.includes(term);
export const termsOf = (s = get()) => {
  const { start, grad } = s.profile; if (!start) return []; const out = [start], want = isTransfer(s) ? 4 : 6, here = () => out.filter((t) => !isAway(s, t)).length;
  while (out.length < 12 && out.at(-1) !== grad && (grad || here() < want)) out.push(nextTermCode(out.at(-1))); return out;
};
