// The student's own data, only in this browser. Every change goes through update().
import { nextTermCode, seasonOf, termLabel } from './format.js';
import { assignTones } from './tones.js';
export const KEY = 'yls-planner.v1', AT = KEY + '.at'; // AT: the last change
// The shape: docs/ARCHITECTURE.md, "Saved data".
export const blank = () => { const plan = {}; return {
  v: 1,
  profile: { start: null, grad: null, joint: false },
  interest: {},
  notes: {},
  sched: {},
  bids: {},
  plan,
  plans: { active: 0, list: [{ id: 'My plan', name: 'My plan', plan }] },
  prefs: {},
}; };
let mem = null, seen = null; const subs = new Set(), hist = []; // seen: the stored text last read or written
const read = () => { try { return localStorage.getItem(KEY); } catch { return undefined; } }; // undefined: storage is off
const isObj = (x) => !!x && typeof x === 'object' && !Array.isArray(x);
const keep = (o, ok) => Object.fromEntries(Object.entries(isObj(o) ? o : {}).filter(([k, v]) => k !== '__proto__' && ok(v, k)));
const isTerm = (t) => /^\d{4}0[123]$/.test(t);
export const MAX_PLANS = 6;
export const planName = (n) => (typeof n === 'string' ? n.trim().slice(0, 40) : '');
export const freeName = (n, others, k = 'name') => { let out = n; for (let i = 2; others.some((x) => x[k] === out); i++) out = `${n.slice(0, 36)} ${i}`; return out; }; 
const planTerms = (p) => Object.fromEntries(Object.entries(keep(p, (v, k) => Array.isArray(v) && isTerm(k))).map(([t, l]) => [t, l.filter((e) => isObj(e) && (typeof e.g === 'string' || typeof e.custom === 'string'))]));
export const cleanCredit = (c) => { const o = {}; if (!isObj(c)) return o; for (const k of ['units', 'exp', 'graded']) if (Number(c[k]) > 0) o[k] = Math.min(83, Number(c[k])); for (const k of ['crim', 'pr', 'saw', 'sp', 'ccc']) if (c[k]) o[k] = true; if (isTerm(c.asOf)) o.asOf = c.asOf; return o; };
// Repairs whatever is in storage and keeps what is still good.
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
  const list = []; for (const x of (Array.isArray(s.plans?.list) ? s.plans.list : []).filter(isObj).slice(0, MAX_PLANS)) { const name = freeName(planName(x.name) || (list.length ? `Plan ${list.length + 1}` : 'My plan'), list); list.push({ id: freeName(planName(x.id) || name, list, 'id'), name, plan: planTerms(x.plan), ...(isObj(x.want) && { want: x.want }), ...(isObj(x.seen) && { seen: x.seen }) }); } // id: undo finds a plan by it, also under a new name
  if (!list.length) list.push(b.plans.list[0]);
  const active = Number.isInteger(s.plans?.active) && list[s.plans.active] ? s.plans.active : 0;
  b.plan = isObj(s.plan) ? planTerms(s.plan) : list[active].plan ?? {}; list[active].plan = b.plan; b.plans = { active, list };
  b.prefs = keep(s.prefs, (v) => v != null); settle(b, true);
  return b;
}
/** A class marked "Not in", or waitlisted and replaced, waits in `out`, never in `picks`. One whose mark is gone returns. old: saved data, where the mark wins. After a change the schedule wins. */
function settle(s, old) {
  for (const [t, x] of Object.entries(s.sched)) {
    if (x.done) continue; const mark = isObj(s.bids[t]?.status) ? s.bids[t].status : {};
    for (const l of x.list) for (const c of [...l.picks]) if (mark[c] === 'out') { if (old) { l.picks = l.picks.filter((y) => y !== c); l.out = [...(l.out ?? []), c]; } else delete mark[c]; }
    for (const l of x.list) { if (!l.out) continue;
      const off = [...new Set(l.out)].filter((c) => !l.picks.includes(c)), stay = off.filter((c) => mark[c] === 'out' || mark[c] === 'wait');
      l.picks.push(...off.filter((c) => !stay.includes(c))); if (stay.length) l.out = stay; else delete l.out; }
  }
}
// ---- the catalog, once it has loaded. tend() keeps the saved data right when a term ends or a class disappears.
let cat = null;
export const catalog = () => cat;
export function useCatalog(D) { cat = D; applyAliases(D); update('catalog', () => {}); }
/** The name of units that stand for classes not chosen yet, in a later term. Once the term is next, its real classes are chosen, so they count no more. */
export const UNDECIDED = 'Electives, not chosen yet';
const real = (l) => l.filter((e) => e.custom !== UNDECIDED);
/** Units from the other school of a joint degree, as one entry of a term there. */
export const JOINT = 'Credit from your other degree';
/** The entries of a term that has a schedule: its active picks, with what the plan knows about them, then the plan's own items. live: 1 has been on the schedule, so if its section is gone the student took it out. */
export function scheduled(s, t, D, plan = s.plan[t] ?? [], past, picks = picksOf(t, undefined, s)) {
  plan = real(plan);
  const left = plan.filter((e) => !(e.live && e.crn && !picks.includes(e.crn))), out = [];
  for (const crn of picks) {
    let g = D.offering.get(`${t}-${crn}`)?.g; if (!g && past) g = s.sched[t].g?.[crn]; if (!g) continue;
    let i = left.findIndex((e) => e.g === g && e.crn === crn); if (i < 0) i = left.findIndex((e) => e.g === g && !picks.includes(e.crn));
    out.push({ ...(i < 0 ? {} : left.splice(i, 1)[0]), g, crn, live: 1 });
  }
  return [...out, ...left.filter((e) => !e.g || !out.some((x) => x.g === e.g))];
}
const FIRST = '202701'; // the first term this site planned: what a saved plan holds for an earlier one was entered as taken
/** Which schedule of a term was enrolled in: the one with the most classes marked In, else the one that is open. */
const enrolled = (s, t) => { const x = s.sched[t], m = s.bids[t]?.status ?? {}, got = (i) => x.list[i].picks.filter((c) => m[c] === 'in').length; return x.list.reduce((a, _, i) => (got(i) > got(a) ? i : a), x.active); };
/** A term the site has moved on from, {took, ask}. took: its record, which is what the student entered, the classes on the schedule (those marked In, on whichever schedule, once one is) and the assigned first term.
 *  ask: what was only planned or waitlisted. It counts for nothing, and My plan asks about it. Once the term is settled (`done`), such entries carry `ask: 1`. */
export function sorted(s, t, D, plan = s.plan[t] ?? []) {
  const x = s.sched[t], picks = picksOf(t, x && enrolled(s, t), s), yes = (l) => ({ took: l, ask: [] }); plan = real(plan); if (x?.done) return { took: plan.filter((e) => !e.ask), ask: plan.filter((e) => e.ask) };
  if (isAway(s, t)) return t < FIRST ? yes(plan) : { took: plan.filter((e) => e.custom !== JOINT), ask: plan.filter((e) => e.custom === JOINT) };
  if (!x && (t < FIRST || (t === s.profile.start && !isTransfer(s)))) return yes(plan);
  if (x && !plan.some((e) => e.live) && plan.some((e) => e.crn && !picks.includes(e.crn))) return yes(plan); // entered by hand
  const mark = s.bids[t]?.status ?? {}, got = x ? [...new Set(x.list.flatMap((l) => l.picks))].filter((c) => mark[c] === 'in') : [], first = t === s.profile.start && !isTransfer(s); // the school assigns the first term, so its courses count without a section
  const all = x ? scheduled(s, t, D, plan, true, [...new Set([...picks, ...got])]) : plan, out = { took: [], ask: [] }; for (const { live, ...e } of all) out[first || (live && (got.length ? mark[e.crn] === 'in' : mark[e.crn] !== 'wait')) ? 'took' : 'ask'].push(e); return out;
}
export const tookIn = (s, t, D, plan) => sorted(s, t, D, plan).took;
function tend(s) {
  if (!cat) return;
  for (const [t, x] of Object.entries(s.sched)) {
    const g = {}; for (const c of new Set(x.list.flatMap((l) => [...l.picks, ...(l.out ?? [])]))) { const id = cat.offering.get(`${t}-${c}`)?.g ?? x.g?.[c]; if (id) g[c] = id; } // which course a pick was, should its class leave the catalog
    Object.keys(g).length ? (x.g = g) : delete x.g; assignTones(x);
  }
  // The site has moved on: each such term is settled once, whether or not it had a schedule.
  const plans = s.plans.list.map((p, i) => (i === s.plans.active ? s.plan : (p.plan ??= {})));
  for (const t of new Set([...Object.keys(s.sched), ...plans.flatMap(Object.keys)])) {
    const x = s.sched[t]; if (t >= cat.next || x?.done || (!x && t < FIRST) || (s.profile.start && t < s.profile.start) || (isAway(s, t) && !plans.some((p) => p[t]?.some((e) => e.custom === JOINT)))) continue;
    const now = plans.map((p) => { const { took, ask } = sorted(s, t, cat, p[t]); return [...took, ...ask.map((e) => ({ ...e, ask: 1 }))]; });
    plans.forEach((p, i) => { if (now[i].length) p[t] = now[i]; else delete p[t]; });
    if (x) x.active = enrolled(s, t); (s.sched[t] ??= emptySched()).done = 1; // the one to look back at
  }
}
// A course is in the plan once: on next semester's schedule it leaves its later term (`from`), and returns there when taken off it, unless that was done in My plan. A later copy added meanwhile is a repeat on purpose.
// The second term of a yearlong course that starts next semester comes and goes with it, whichever page does it. In My plan, bothTerms() in planops.js sees to that. Returns what to say about it.
/** Courses that change every time, or run over several terms, may be taken again for credit. */
export const AGAIN = /directed research|reading group|supervised|externship|^advanced .*(clinic|fieldwork|project)/i;
export const gidOf = (g) => cat.group.get(g)?.id ?? g;
const twoOf = (g) => { const y = cat.group.get(g)?.yl; return y && (y.from ?? seasonOf(cat.next)) === seasonOf(cat.next); };
const halfOf = (g, { u, ...e }) => { const all = cat.group.get(g).yl.u; return { ...e, g, ...(u && all && { u: all - u }) }; }; // the other term of a yearlong course
export const onNext = (s) => new Map(!cat || isAway(s, cat.next) ? [] : picksOf(cat.next, undefined, s).map((c) => cat.offering.get(`${cat.next}-${c}`)).filter((o) => o && (o.yl ? twoOf(o.g) : !AGAIN.test(o.title))).map((o) => [o.g, o.crn]));
export const laterOf = (s) => new Map(!cat ? [] : Object.keys(s.plan).filter((t) => t > cat.next).sort().reverse().flatMap((t) => s.plan[t].filter((e) => e.g).map((e) => [gidOf(e.g), t]))); // the first of several
export function once(s, was, later, what) {
  if (!cat) return; const t = cat.next, now = onNext(s), end = nextTermCode(t), mine = what === 'plan', stays = termsOf(s).includes(end) && !isAway(s, end); let also;
  for (const [g, crn] of now) {
    const two = twoOf(g); if (was.has(g) || (two ? mine : !later.has(g))) continue; let from = null, kept = {};
    for (const x of Object.keys(s.plan).filter((x) => x > t).sort()) s.plan[x] = s.plan[x].filter((e) => { if (gidOf(e.g) !== g) return true; if (!from) { from = x; kept = e; } return false; });
    if (two && stays) { const { crn: _, live, ...own } = kept; (s.plan[end] ??= []).push(halfOf(g, own)); also = `Its second term, ${termLabel(end)}, is in My plan.`; } if (!from || (two && from === end && cat.group.get(g).yl.from)) continue; const { crn: _, live, ...own } = kept, l = (s.plan[t] ??= []), e = l.find((x) => x.g && gidOf(x.g) === g && (!x.crn || x.crn === crn));
    e ? Object.assign(e, { ...own, ...e, from }) : l.push({ ...own, g, crn, live: 1, from });
  }
  for (const g of was.keys()) {
    if (twoOf(g) && !now.has(g) && !mine) for (const { plan: p } of s.plans.list) { const l = p?.[end], x = l?.filter((e) => gidOf(e.g) !== g); if (x && x.length < l.length) { p[end] = x; if (p === s.plan) also = `Its second term, ${termLabel(end)}, left My plan too.`; } }
    const i = now.has(g) ? -1 : (s.plan[t] ?? []).findIndex((e) => e.from && e.g && gidOf(e.g) === g); if (i < 0) continue;
    const [{ from, crn, live, ...own }] = s.plan[t].splice(i, 1); if (!s.plan[t].length) delete s.plan[t];
    if (!mine && from > t && !laterOf(s).has(g)) { (s.plan[from] ??= []).push(own); if (twoOf(g)) { const e = nextTermCode(from); (s.plan[e] ??= []).push(halfOf(g, own)); also = `It is back in ${termLabel(from)} and ${termLabel(e)} of My plan.`; } }
  }
  return also;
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
// Another tab may have saved since (a sleeping tab gets no storage events). Start from its data.
const fresh = () => { get(); const raw = read(); if (raw === undefined || raw === seen) return false; seen = raw; mem = parse(raw); return true; };
// The state with each plan stored once.
const norm = (s) => { const { plan, plans, ...rest } = s, p = plansOf(s); return { ...rest, plans: { active: p.active, list: p.list } }; };
const dump = (s) => { const n = norm(s), a = n.plans.active; return JSON.stringify({ ...n, plan: s.plan, plans: { active: a, list: n.plans.list.map((x, i) => (i === a ? { ...x, plan: null } : x)) } }); };
let failed = false; // while a change could not be saved, app.js keeps a warning on every page
const tell = (name) => { if (typeof dispatchEvent === 'function') dispatchEvent(new CustomEvent(name)); };
const save = () => { const text = dump(mem); try { localStorage.setItem(KEY, text); seen = text; if (failed) { failed = false; tell('store-ok'); } } catch { failed = true; tell('store-full'); } };
const commit = (what) => { if (!/^(cat|ren|ch|ne|sh|su)/.test(what)) try { localStorage.setItem(AT, Date.now()); } catch {} save(); emit(what); };
export const snap = () => JSON.stringify(norm(mem));

// ---- undo: takes back only what one change did. Anything edited later stays.
const emptySched = () => ({ active: 0, list: ['A', 'B', 'C'].map((name) => ({ name, picks: [] })) });
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const idOf = (e) => (isObj(e) ? e.g ?? (e.custom && 'own:' + e.custom) ?? null : JSON.stringify(e)), key = (e) => idOf(e) ?? e.id ?? e.name;
export function takeBack(was, now, cur) { // was -> now is the change; cur is what we have today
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
/** Takes back a change, given as the state before and after it (the text of snap()). */
export function putBack(before, after, what) {
  fresh(); const was = JSON.parse(before), now = JSON.parse(after);
  for (const t in now.sched) was.sched[t] ??= emptySched(); // a term's three schedules appear with its first pick; that is not a change to take back
  mem = migrate(takeBack(was, now, JSON.parse(snap()))); commit('undo ' + what);
}
function change(before, after, what) {
  let used = false;
  const back = () => { if (used) return; used = true; const i = hist.indexOf(back); if (i >= 0) hist.splice(i, 1); putBack(before, after, what); };
  back.was = before; back.now = after; hist.push(back); if (hist.length > 50) hist.shift(); return back;
}
// update('what', (s) => { mutate s }) returns undo.
export function update(what, fn) {
  const reread = fresh(), before = snap(); let also; try { const was = onNext(mem), later = laterOf(mem); fn(mem); settle(mem); sync(mem); tend(mem); also = once(mem, was, later, what); } catch (e) { mem = parse(before); throw e; } const after = snap();
  if (before === after) { if (reread) emit('other tab'); return () => {}; }
  const back = change(before, after, what); back.also = also; if (what === 'term seen') hist.pop(); /* the site's own note, not a step to take back */ commit(what); return back;
}
export const lastChange = () => hist.at(-1);
export const undo = () => { const b = hist.at(-1); b?.(); return !!b; };
export const replaceAll = (state) => { fresh(); const before = snap(); mem = migrate(JSON.parse(JSON.stringify(state))); tend(mem); const back = change(before, snap(), 'import'); commit('import'); return back; };

// `plan` is always the plan on screen, so views that only care about "the plan" need nothing else.
export const plansOf = (s = get()) => { const p = s.plans?.list?.length ? s.plans : { active: 0, list: [{ name: 'My plan' }] }; return { active: p.active, list: p.list.map((x, i) => ({ ...x, plan: i === p.active ? s.plan : x.plan ?? {} })) }; };
export const sync = (s) => { s.plans = plansOf(s); };
const emit = (what) => { for (const f of [...subs]) f(mem, what); };
export const subscribe = (fn) => { subs.add(fn); return () => subs.delete(fn); };
if (typeof addEventListener === 'function' && typeof document !== 'undefined') {
  const look = () => { if (mem && fresh()) emit('other tab'); };
  addEventListener('storage', (e) => { if (e.key === KEY || e.key === null) look(); });
  addEventListener('pageshow', look); document.addEventListener('visibilitychange', () => { if (!document.hidden) look(); });
}
// ---- shared selectors and actions
export const schedOf = (term, s = get()) => s.sched[term] ?? emptySched();
// A student sees only the schedules in use. One on its own needs no letter.
export const shownScheds = (term, s = get()) => { const x = schedOf(term, s); return x.list.flatMap((l, i) => (i === x.active || l.picks.length || l.out?.length || l.open || l.name !== 'ABC'[i] ? [i] : [])); };
export const schedLabel = (term, i, s = get()) => { const x = schedOf(term, s), n = x.list[i ?? x.active].name; return shownScheds(term, s).length < 2 ? 'my schedule' : n.length === 1 ? `Schedule ${n}` : n; };
export const picksOf = (term, i, s = get()) => { const x = schedOf(term, s); return x.list[i ?? x.active]?.picks ?? []; };
/** Returns Undo. Its `from`: the later term the course was planned for, if it moved here from one. */
export const togglePick = (term, crn, i) => { const undo = update('schedule', (s) => { const x = (s.sched[term] ??= schedOf(term, s)); const l = x.list[i ?? x.active].picks; const k = l.indexOf(crn); if (k < 0) return l.push(crn); l.splice(k, 1); const m = s.bids[term]?.status; if (m?.[crn] === 'in' && !x.list.some((y) => y.picks.includes(crn))) delete m[crn]; });
  undo.from = get().plan[term]?.find((e) => e.crn === crn)?.from; return undo; };
export const setActive = (term, i) => update('schedule', (s) => { (s.sched[term] ??= schedOf(term, s)).active = i; });
export const setNote = (g, t) => update('note', (s) => { t.trim() ? (s.notes[g] = t) : delete s.notes[g]; });
// At most 20 terms: a joint degree with terms away. Without a graduation term: four terms for a transfer, six for others, and terms away on top.
export const isTransfer = (s = get()) => (typeof s.profile.transfer === 'boolean' ? s.profile.transfer : !!s.prefs?.plan?.transfer);
export const isAway = (s, term) => !!s.profile.away?.includes(term);
export const termsOf = (s = get()) => {
  const { start, grad } = s.profile; if (!start) return []; const out = [start], want = isTransfer(s) ? 4 : 6, here = () => out.filter((t) => !isAway(s, t)).length;
  while (out.length < 20 && out.at(-1) !== grad && (grad || here() < want)) out.push(nextTermCode(out.at(-1))); return out;
};
