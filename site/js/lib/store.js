// The student's own data, only in this browser. Every change goes through update().
import { clock, inMap, nextTermCode, seasonOf, termLabel } from './format.js';
import { bidsOver, termOver } from './dates.js';
import { assignTones } from './tones.js';
import { renumber } from './moved.js';
export const KEY = 'yls-planner.v1', AT = KEY + '.at'; // AT: the last change
// The shape: docs/ARCHITECTURE.md, "Saved data". v stays 1: only add optional fields, and keep every field that is not known here.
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
let mem = null, seen = null, base = null, newer = false, bad = null; const subs = new Set(), hist = []; // seen: the stored text last read or written. base: that state, as snap() gives it. newer: it is from a later version of the site. bad: it holds something that cannot be read here
const read = () => { try { return localStorage.getItem(KEY); } catch { return undefined; } }; // undefined: storage is off
const isObj = (x) => !!x && typeof x === 'object' && !Array.isArray(x);
const keep = (o, ok) => Object.fromEntries(Object.entries(isObj(o) ? o : {}).filter(([k, v]) => k !== '__proto__' && ok(v, k)));
const isTerm = (t) => /^\d{4}0[123]$/.test(t);
export const MAX_PLANS = 6;
export const planName = (n) => (typeof n === 'string' ? n.trim().slice(0, 40) : '');
export const freeName = (n, others, k = 'name') => { let out = n; for (let i = 2; others.some((x) => x[k] === out); i++) out = `${n.slice(0, 36)} ${i}`; return out; }; 
const planTerms = (p) => Object.fromEntries(Object.entries(keep(p, (v, k) => Array.isArray(v) && isTerm(k))).map(([t, l]) => [t, l.filter((e) => isObj(e) && (typeof e.g === 'string' || typeof e.custom === 'string')).map(({ prof, ...e }) => (typeof prof === 'string' ? { ...e, prof } : e))]));
const CREDIT = ['units', 'exp', 'graded', 'crim', 'pr', 'saw', 'sp', 'ccc', 'asOf'];
export const cleanCredit = (c) => { const o = {}; if (!isObj(c)) return o; for (const k of ['units', 'exp', 'graded']) if (Number(c[k]) > 0) o[k] = Math.min(83, Number(c[k])); for (const k of ['crim', 'pr', 'saw', 'sp', 'ccc']) if (c[k]) o[k] = true; if (isTerm(c.asOf)) o.asOf = c.asOf; return o; };
// Repairs whatever is in storage and keeps what is still good, and what it does not know.
export function migrate(s) {
  if (!isObj(s)) return blank(); const b = { ...blank(), ...keep(s, () => true) }; b.v = s.v > 1 ? s.v : 1;
  const p = isObj(s.profile) ? s.profile : {};
  b.profile = { ...p, start: isTerm(p.start) ? p.start : null, grad: isTerm(p.grad) ? p.grad : null, joint: !!p.joint };
  if (b.profile.start && b.profile.grad && b.profile.grad < b.profile.start) b.profile.grad = null;
  if (typeof p.transfer !== 'boolean') delete b.profile.transfer;
  if ('away' in p) b.profile.away = [...new Set(Array.isArray(p.away) ? p.away.filter(isTerm) : [])].sort();
  if ('credit' in p) b.profile.credit = { ...keep(p.credit, (_, k) => !CREDIT.includes(k)), ...cleanCredit(p.credit) };
  b.interest = keep(s.interest, (v) => !!v && typeof v === 'string');
  b.notes = keep(s.notes, (v) => typeof v === 'string');
  b.sched = {}; for (const [t, x] of Object.entries(keep(s.sched, (v, k) => isObj(v) && isTerm(k)))) {
    const list = (Array.isArray(x.list) ? x.list : []).filter(isObj).map((l, i) => ({ ...l, name: typeof l.name === 'string' && l.name ? l.name.slice(0, 40) : 'ABC'[i] ?? `Schedule ${i + 1}`, picks: [...new Set((Array.isArray(l.picks) ? l.picks : []).map(String))].filter((c) => /^\d{3,12}$/.test(c)), ...(l.out != null && { out: (Array.isArray(l.out) ? l.out : []).map(String).filter((c) => /^\d{3,12}$/.test(c)) }) }));
    while (list.length < 3) list.push({ name: 'ABC'[list.length], picks: [] });
    b.sched[t] = { ...x, active: Number.isInteger(x.active) && list[x.active] ? x.active : 0, list, ...(x.g && { g: keep(x.g, (v) => typeof v === 'string') }), ...(x.auto && { auto: (Array.isArray(x.auto) ? x.auto : []).map(String) }), ...(x.other && { other: keep(x.other, (v) => typeof v === 'string') }), ...(x.c && { c: keep(x.c, (v) => Number.isInteger(v) && v >= 0 && v < 8) }) };
  }
  b.bids = keep(s.bids, (v, k) => isObj(v) && isTerm(k));
  const list = []; for (const x of (Array.isArray(s.plans?.list) ? s.plans.list : []).filter(isObj)) { const name = freeName(planName(x.name) || (list.length ? `Plan ${list.length + 1}` : 'My plan'), list); const y = { ...x, id: freeName(planName(x.id) || name, list, 'id'), name, plan: planTerms(x.plan) }; for (const k of ['want', 'seen']) if (!isObj(y[k])) delete y[k]; list.push(y); } // id: undo finds a plan by it, also under a new name
  if (!list.length) list.push(blank().plans.list[0]);
  const active = Number.isInteger(s.plans?.active) && list[s.plans.active] ? s.plans.active : 0;
  b.plan = isObj(s.plan) ? planTerms(s.plan) : list[active].plan ?? {}; list[active].plan = b.plan; b.plans = { ...keep(s.plans, () => true), active, list };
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
/** When the student last changed something in this browser, as a number, or 0 when that is not known. It travels with a copy, so that two copies can say which is newer. */
export const changedAt = () => { try { return +localStorage.getItem(AT) || 0; } catch { return 0; } };
export const catalog = () => cat;
export function useCatalog(D) { cat = D; applyAliases(D); update('catalog', () => {}); }
/** The name of units that stand for classes not chosen yet, in a later term. Once the term is next, its real classes are chosen, so they count no more. */
export const UNDECIDED = 'Electives, not chosen yet';
const real = (l) => l.filter((e) => e.custom !== UNDECIDED);
/** Units from the other school of a joint degree, as one entry of a term there. */
export const JOINT = 'Credit from your other degree';
/** The entries of a term that has a schedule: its active picks, with what the plan knows about them, then the plan's own items. live: 1 has been on the schedule, so if its section is gone the student took it out. */
export function scheduled(s, t, D, plan = s.plan[t] ?? [], past, picks = picksOf(t, undefined, s)) {
  plan = real(plan); if (s.sched[t]?.done) return plan; // an older course list, on which a finished term is still next
  const left = plan.filter((e) => !(e.live && e.crn && !picks.includes(e.crn))), out = [];
  for (const crn of picks) {
    let g = D.offering.get(`${t}-${crn}`)?.g; if (!g && past) { g = s.sched[t].g?.[crn]; if (picks.some((c) => c !== crn && D.offering.get(`${t}-${c}`)?.g === g)) continue; } if (!g) continue;
    let i = left.findIndex((e) => e.g === g && e.crn === crn); if (i < 0) i = left.findIndex((e) => e.g === g && !picks.includes(e.crn));
    out.push({ ...(i < 0 ? {} : left.splice(i, 1)[0]), g, crn, live: 1 });
  }
  return [...out, ...left.filter((e) => !e.g || !out.some((x) => x.g === e.g || (e.crn && x.crn === e.crn)))]; // one number is one seat, also where the school gave it to another course
}
const FIRST = '202701'; // the first term this site planned: what a saved plan holds for an earlier one was entered as taken
/** Which schedule of a term was enrolled in: the one with the most classes marked In, else the one that is open, else the only one with classes. */
const enrolled = (s, t) => { const x = s.sched[t], m = s.bids[t]?.status ?? {}, got = (i) => x.list[i].picks.filter((c) => m[c] === 'in').length, best = x.list.reduce((a, _, i) => (got(i) > got(a) ? i : a), x.active), full = x.list.flatMap((l, i) => (l.picks.length ? [i] : [])); return x.list[best].picks.length || !full.length ? best : full[0]; };
/** Nothing says which: the open schedule is empty, and several others are not. Then all their classes are asked about. */
const unsure = (s, t) => { const x = s.sched[t]; return !x.list[x.active].picks.length && x.list.filter((l) => l.picks.length).length > 1; };
/** A term the site has moved on from, {took, ask}. took: its record, which is what the student entered, the assigned first term, and of the schedule the classes marked In (on whichever schedule). Without such a mark it is all of them, but only if the student changed the schedule after bidding closed (`sure`): before that it says what they wanted.
 *  ask: everything else that was planned, waitlisted, on the schedule on screen, put there by the site (`auto`), or chosen under a number that the school then gave to another course (`other`). It counts for nothing, and My plan asks about it. Once the term is settled (`done`), such entries carry `ask: 1`. A class that the catalog took down was canceled, so it is asked about too, under its name. What is typed in for a term that has begun settles it there and then (edit in lib/nextterm.js), so the time of the last change says nothing: it may have been a note. */
export function sorted(s, t, D, plan = s.plan[t] ?? []) {
  const x = s.sched[t], picks = picksOf(t, x && enrolled(s, t), s), yes = (l) => ({ took: l, ask: [] }); plan = real(plan); if (x?.done) return { took: plan.filter((e) => !e.ask), ask: plan.filter((e) => e.ask) };
  if (isAway(s, t)) return t < FIRST ? yes(plan) : { took: plan.filter((e) => e.custom !== JOINT), ask: plan.filter((e) => e.custom === JOINT) };
  if (!x && (t < FIRST || (t === s.profile.start && !isTransfer(s)))) return yes(plan);
  if (x && !plan.some((e) => e.live) && plan.some((e) => e.crn && !picks.includes(e.crn))) return yes(plan); // entered by hand
  const mark = s.bids[t]?.status ?? {}, got = x ? [...new Set(x.list.flatMap((l) => l.picks))].filter((c) => mark[c] === 'in') : [], first = t === s.profile.start && !isTransfer(s); // the school assigns the first term, so its courses count without a section
  const all = x ? scheduled(s, t, D, plan, true, [...new Set([...(got.length || !unsure(s, t) ? picks : x.list.flatMap((l) => l.picks)), ...got, ...(got.length ? x.list[x.active].picks : [])])]) : plan, sure = (c) => (got.length ? mark[c] === 'in' : (t < FIRST || (x?.sure && !unsure(s, t))) && mark[c] !== 'wait' && !x.auto?.includes(c)), out = { took: [], ask: [] }; for (const { live, ...e } of all) { const was = live && (x.other?.[e.crn] ?? x.g?.[e.crn]), old = was && !isSame(was, e.g, D) && (D.group.get(was)?.id ?? was); if (old) { const { crn, live: _, ...own } = plan.find((y) => y.crn === e.crn && isSame(y.g, old, D)) ?? {}; out.ask.push({ ...own, g: old }); } else out[first || (live && !canceled(e, t, D) && sure(e.crn)) ? 'took' : 'ask'].push(e); } return out;
}
/** A class of a plan that is not in the list of its term any more, while the term is. Without the list of a term of long ago nothing can be said. */
export const canceled = (e, t, D) => !!e.g && !!e.crn && D.byTerm?.get(t)?.length > 0 && !D.offering.has(`${t}-${e.crn}`);
export const tookIn = (s, t, D, plan) => sorted(s, t, D, plan).took;
/** A finished term that this page's older course list still has ahead. Its record belongs to newer pages, so update() lets nothing here change it. */
const ahead = (s, t) => !!cat && t >= cat.next && !!s.sched[t]?.done;
/** Writes the record of a term that is over into every version of the plan, and marks what it cannot know with `ask`. Also for a copy from elsewhere (lib/copied.js). */
export function finish(s, t, D) {
  if (s.sched[t]) delete s.sched[t].done;
  const back = (p, { from, crn, live, ...e }) => { if (!(from >= D.next)) return false; if (!p[from]?.some((x) => x.g === e.g)) (p[from] ??= []).push(e); return true; }; // still waitlisted after add/drop: to the later term it was planned for
  const plans = s.plans.list.map((p, i) => (i === s.plans.active ? s.plan : (p.plan ??= {}))), off = s.bids[t]?.status ?? {};
  const now = plans.map((p) => { const { took, ask } = sorted(s, t, D, p[t] ?? []); return [...took, ...ask.filter((e) => !(e.crn && off[e.crn] === 'wait' && back(p, e))).map((e) => ({ ...e, ask: 1 }))]; });
  const class_ = (l, e) => l.find((y) => !y.ask && y.g === e.g && y.crn === e.crn) ?? {}; for (const e of now[s.plans.active]) if (e.g && e.crn && !e.ask) { Object.assign(e, { ...now.reduce((m, l) => ({ ...m, ...class_(l, e) }), {}), ...e }); for (const l of now) Object.assign(class_(l, e), e); } // its classes are the same in every version, with the units and the paper of the one on screen
  plans.forEach((p, i) => { if (now[i].length) p[t] = now[i]; else delete p[t]; });
  if (s.sched[t]) s.sched[t].active = enrolled(s, t); (s.sched[t] ??= emptySched()).done = 1; if (!now.some((l) => l.length)) s.sched[t].none = 1; for (const p of s.plans.list) delete p.seen; // the one to look back at. seen: those were this term's classes
}
/** Was the record of a finished term emptied by a tab with the code of before January 2, 2027, which could still change it? The schedule tells what was there, so it is written again. */
const emptied = (s, t) => { const x = s.sched[t]; return !x.none && picksOf(t, undefined, s).length > 0 && !plansOf(s).list.some((p) => p.plan[t]?.length); };
/** The site has moved on: each such term is settled once, whether or not it had a schedule. next: where "over" ends. */
export function finishAll(s, D, next = D.next) {
  const plans = s.plans.list.map((p, i) => (i === s.plans.active ? s.plan : (p.plan ??= {})));
  for (const t of new Set([...Object.keys(s.sched), ...plans.flatMap(Object.keys)])) {
    const x = s.sched[t]; if (t >= next || (x?.done && !emptied(s, t)) || (!x && t < FIRST) || (s.profile.start && t < s.profile.start) || (isAway(s, t) && !plans.some((p) => p[t]?.some((e) => e.custom === JOINT)))) continue;
    finish(s, t, D);
  }
}
const isSame = (old, id, D) => { const now = D.group.get(old)?.id ?? old; return now === id || D.group.get(id)?.was === now; }, sameAs = (old, id) => isSame(old, id, cat); // under a new name, or one half of a course that was divided
/** A finished term that the student has just emptied in My plan stays empty. */
function cleared(was, s) { const some = (x, t) => x.plans.list.some((p) => p.plan?.[t]?.length); for (const [t, x] of Object.entries(s.sched)) if (x.done) { if (some(s, t)) delete x.none; else if (some(was, t)) x.none = 1; } }
function tend(s) {
  if (!cat) return;
  for (const [t, x] of Object.entries(s.sched)) {
    if (ahead(s, t)) continue; const g = {}; for (const c of new Set(x.list.flatMap((l) => [...l.picks, ...(l.out ?? [])]))) { const id = cat.offering.get(`${t}-${c}`)?.g, was = x.g?.[c]; if (id ?? was) g[c] = id ?? was; if (id && was && !x.done && !sameAs(was, id)) (x.other ??= {})[c] ??= was; } // which course a pick was, should its class leave the catalog
    for (const c of Object.keys(x.other ?? {})) if (!g[c] || x.done || sameAs(x.other[c], g[c])) delete x.other[c]; if (x.other && !Object.keys(x.other).length) delete x.other; // other: what the student chose, where the school has since given the number to another course. The Schedule tab asks (views/next.js)
    Object.keys(g).length ? (x.g = g) : delete x.g; if (x.auto && !(x.auto = x.auto.filter((c) => g[c])).length) delete x.auto; assignTones(x);
  }
  finishAll(s, cat);
}
// A course is in the plan once: on next semester's schedule it leaves its later term (`from`), and returns there when taken off it, unless that was done in My plan. A later copy added meanwhile is a repeat on purpose.
// The second term of a yearlong course that starts next semester comes and goes with it, whichever page does it. In My plan, bothTerms() in planops.js sees to that. Returns what to say about it.
/** Courses that change every time, or run over several terms, may be taken again for credit. */
export const AGAIN = /directed research|reading group|supervised|externship|^advanced .*(clinic|fieldwork|project)/i;
export const gidOf = (g) => cat.group.get(g)?.id ?? g;
const twoOf = (g) => { const y = cat.group.get(g)?.yl; return y && (y.from ?? seasonOf(cat.next)) === seasonOf(cat.next); };
const halfOf = (g, { u, ...e }) => { const all = cat.group.get(g).yl.u; return { ...e, g, ...(u && all && { u: all - u }) }; }; // the other term of a yearlong course
export const onNext = (s) => new Map(!cat || isAway(s, cat.next) || ahead(s, cat.next) ? [] : picksOf(cat.next, undefined, s).map((c) => cat.offering.get(`${cat.next}-${c}`)).filter((o) => o && (o.yl ? twoOf(o.g) : !AGAIN.test(o.title))).map((o) => [o.g, o.crn]));
export const laterOf = (s) => new Map(!cat ? [] : Object.keys(s.plan).filter((t) => t > cat.next).sort().reverse().flatMap((t) => s.plan[t].filter((e) => e.g).map((e) => [gidOf(e.g), t]))); // the first of several
export function once(s, was, later, what) {
  if (!cat || ahead(s, cat.next) || what === 'renamed courses') return; const t = cat.next, now = onNext(s), end = nextTermCode(t), mine = what === 'plan', stays = termsOf(s).includes(end) && !isAway(s, end); let also;
  for (const [g, crn] of now) {
    const two = twoOf(g); if (was.has(g) || (two ? mine : !later.has(g))) continue; let from = null, kept = {};
    for (const x of Object.keys(s.plan).filter((x) => x > t).sort()) s.plan[x] = s.plan[x].filter((e) => { if (gidOf(e.g) !== g) return true; if (!from) { from = x; kept = e; } return false; });
    if (two && stays) { const { crn: _, live, ...own } = kept; (s.plan[end] ??= []).push(halfOf(g, own)); also = `Its second term, ${termLabel(end)}, is in My plan.`; } if (!from || (two && from === end && cat.group.get(g).yl.from)) continue; const { crn: _, live, ...own } = kept, l = (s.plan[t] ??= []), e = l.find((x) => x.g && gidOf(x.g) === g && (!x.crn || x.crn === crn));
    e ? Object.assign(e, { ...own, ...e, from }) : l.push({ ...own, g, crn, live: 1, from });
  }
  for (const g of was.keys()) {
    if (twoOf(g) && !now.has(g) && !mine) for (const { plan: p } of s.plans.list) { if (p?.[nextTermCode(end)]?.some((e) => gidOf(e.g) === g)) continue; const l = p?.[end], x = l?.filter((e) => gidOf(e.g) !== g); if (x && x.length < l.length) { p[end] = x; if (p === s.plan) also = `Its second term, ${termLabel(end)}, left My plan too.`; } }
    const i = now.has(g) ? -1 : (s.plan[t] ?? []).findIndex((e) => e.from && e.g && gidOf(e.g) === g); if (i < 0) continue;
    const [{ from, crn, live, ...own }] = s.plan[t].splice(i, 1); if (!s.plan[t].length) delete s.plan[t];
    if (!mine && from > t && !laterOf(s).has(g)) { (s.plan[from] ??= []).push(own); if (twoOf(g)) { const e = nextTermCode(from); (s.plan[e] ??= []).push(halfOf(g, own)); also = `It is back in ${termLabel(from)} and ${termLabel(e)} of My plan.`; } }
  }
  return also;
}
// The registrar sometimes renames a course. Saved choices follow it to the new id. (data.js also maps old ids in D.group, so compare ids.)
/** An entry with the professor hoped for under the newest spelling. What a student typed in themselves stays as it is. */
const spelled = (e, named) => { const prof = e?.g && named(e.prof); return prof ? { ...e, prof } : e; };
/** The entries of one term. One that the term has already under the new id does not come twice, but two classes stay two. */
export const renamed = (l, to, named = () => null) => { l = l.map((e) => spelled(e, named)); const moved = new Set(), all = l.map((e) => { const g = e.g && to(e.g); if (!g || g === e.g) return e; const x = { ...e, g }; moved.add(x); return x; }); return all.filter((e) => !moved.has(e) || !all.some((x) => x.g === e.g && !moved.has(x) && (!x.crn || !e.crn || x.crn === e.crn))); };
/** The one way to do so, also for a copy from elsewhere (lib/copied.js). now(id): the id it has today. named(name): a professor's newest spelling. leave(t): a term that stays as it is. Returns whether anything changed. */
export function follow(s, now, leave = () => false, named = () => null) {
  let n = 0; const to = (g) => { const x = now(g); return x && x !== g ? (n++, x) : null; }, call = (x) => { const y = named(x); return y && y !== x ? (n++, y) : null; };
  for (const [t, x] of Object.entries(s.sched)) if (!leave(t)) for (const o of [x.g, x.other]) for (const c in o ?? {}) o[c] = to(o[c]) ?? o[c];
  const wants = [s.prefs, ...s.plans.list.map((p) => p.want)].filter(isObj); for (const w of wants) if (Array.isArray(w.room)) w.room = renamed(w.room.filter(isObj), to, call); // also of the versions that are not on screen
  for (const o of [s.interest, s.notes, s.prefs.blackletter, ...wants.flatMap((w) => [w.season, w.interest]), ...s.plans.list.map((p) => p.seen)].filter(isObj)) for (const old of Object.keys(o)) { const g = to(old); if (!g) continue; const has = inMap(o, g); o[g] = o === s.notes && has && has !== o[old] ? `${has}\n\n${o[old]}` : has ?? o[old]; delete o[old]; }
  for (const { plan: p } of plansOf(s).list) for (const [t, l] of Object.entries(p)) if (!leave(t)) p[t] = renamed(l, to, call);
  return n > 0;
}
export function applyAliases(D) {
  const m = new Map(); for (const g of D.groups) for (const a of g.aliases ?? []) if (D.group.get(a)?.id !== a) m.set(a, g.id);
  rewrite((s) => [renumber(s, D, undefined, (t) => ahead(s, t)), follow(s, (g) => m.get(g), (t) => ahead(s, t), (n) => D.named?.get(n))].some(Boolean));
}
/** A change of the site's own, where the catalog now has another name or number for what was chosen. go(s): makes it, and says whether there was anything. A copy that was up to date stays so. */
export function rewrite(go) {
  if (!go(structuredClone(get()))) return; const { was, now } = update('renamed courses', go); let copied; try { copied = was && localStorage.getItem('yls-planner.copied'); } catch {} if (copied) import('./copied.js').then((c) => c.sameCopy(was, now)).catch(() => {});
}
// Whether something in a saved state had to be left out because it has the wrong form.
const lost = (r, m) => { const kept = JSON.stringify(m); return (JSON.stringify(r).match(/"(?:[^"\\]|\\.)*"/g) ?? []).some((word) => !kept.includes(word)); };
// Reads stored text. null: nothing there, or nothing that can be read.
const load = (raw) => { let r = null, m = null; try { r = JSON.parse(raw); m = isObj(r) ? migrate(r) : null; } catch {} seen = raw; newer = r?.v > 1; bad = raw && (!m || lost(r, m)) ? raw : null; spoilt = m ? null : raw || null; return m; };
let spoilt = null;
/** The stored text when nothing in it could be read, so that the page does not look like a first visit without a word. */
export const unreadable = () => get() && spoilt;
export const get = () => { if (!mem) { const raw = read(); mem = (raw === undefined ? null : load(raw)) ?? blank(); base = snap(); } return mem; };
// The browser, or a program that cleans it, emptied the storage while this tab was open. What the tab still had is kept until it closes, and app.js offers it. It is not saved again unasked: the student may have meant it, on a computer that others use.
let gone = null;
const holds = (text) => { const has = ({ v, prefs, plans, ...s }) => JSON.stringify([s, plans.list.map(({ plan, want }) => [plan, want])]); return has(JSON.parse(text)) !== has(norm(blank())); };
export function bringBack() { // what the tab had, with what was added since
  if (!gone) return; const had = JSON.parse(gone), cur = JSON.parse(snap()), none = norm(blank()), one = (s) => s.plans.list[s.plans.active]; gone = null;
  for (const x of [cur, none]) Object.assign(one(x), { id: one(had).id, name: one(had).name });
  for (const [t, x] of Object.entries(cur.sched)) { x.list.forEach((l, i) => { l.name = had.sched[t]?.list[i]?.name ?? l.name; }); none.sched[t] = { active: x.active, list: x.list.map(({ name }) => ({ name, picks: [] })) }; }
  const s = takeBack(cur, none, had); replaceAll({ ...s, plan: one(s).plan });
}
// Another tab may have saved since (a sleeping tab gets no storage events). Start from its data, and add what this tab could not save yet.
const fresh = () => {
  get(); const raw = read(); if (raw === undefined || raw === seen) return false;
  const mine = snap(), was = base, m = load(raw); if (!m && raw) return false; // spoiled: what is on screen is better
  if (raw === null ? holds(mine) : gone) { gone = raw === null ? mine : null; setTimeout(tell, 0, gone ? 'store-gone' : 'store-ok'); }
  mem = m ?? blank(); base = snap(); if (mine !== was) mem = migrate(takeBack(JSON.parse(mine), JSON.parse(was), JSON.parse(base))); return true;
};
// The state with each plan stored once.
const norm = (s) => { const { plan, plans, ...rest } = s; return { ...rest, plans: plansOf(s) }; };
const dump = (s) => { const n = norm(s), a = n.plans.active; return JSON.stringify({ ...n, plan: s.plan, plans: { ...n.plans, list: n.plans.list.map((x, i) => (i === a ? { ...x, plan: null } : x)) } }); };
let failed = false; // while a change could not be saved, app.js keeps a warning on every page
const tell = (name) => { if (typeof dispatchEvent === 'function') dispatchEvent(new CustomEvent(name)); };
// Copies of stored text, the last two under each key: UNREAD, what could not be read, before it is written over. SITE, the state before the site itself recorded a term or followed a rename, should a later version get that wrong. No page shows them.
const UNREAD = KEY + '.unread', SITE = KEY + '.site';
const put = (k, text) => { try { localStorage.setItem(k, text); } catch { localStorage.removeItem(SITE); localStorage.setItem(k, text); } }; // full: the spare copy gives way
function stash(k, text, set) {
  let l; try { l = JSON.parse(localStorage.getItem(k)); } catch {} if (!Array.isArray(l)) l = []; if (l.at(-1)?.text === text) return;
  const one = { at: Date.now(), text }; try { set(k, JSON.stringify([...l.slice(-1), one])); } catch { set(k, JSON.stringify([one])); }
}
const locked = () => newer || mem.v > 1; // never write over what a later version of the site saved, nor in its name
const save = () => {
  fresh(); if (locked()) return tell('store-newer'); // fresh: another tab saved during this very change
  try { if (bad) { stash(UNREAD, bad, put); bad = null; } const text = dump(mem); put(KEY, text); seen = text; base = snap(); if (failed) { failed = false; tell('store-ok'); } } catch { failed = true; tell('store-full'); }
};
const commit = (what) => { if (!locked() && !/^(cat|ren|ch|ne|sh|su|term)/.test(what)) try { localStorage.setItem(AT, clock()); } catch {} save(); emit(what); };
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
/** The terms that a change touched and whose record the site has written since. Taking that change back would spoil the record. */
export const settledSince = (was, now, cur) => Object.keys(cur.sched).filter((t) => cur.sched[t].done && !now.sched[t]?.done && (!same(was.sched[t], now.sched[t]) || !same(was.bids[t], now.bids[t]) || !same(was.plans.list.map((p) => p.plan?.[t]), now.plans.list.map((p) => p.plan?.[t]))));
/** Takes back a change, given as the state before and after it (the text of snap()). */
export function putBack(before, after, what) {
  fresh(); const was = JSON.parse(before), now = JSON.parse(after);
  for (const t in now.sched) was.sched[t] ??= emptySched(); // a term's three schedules appear with its first pick; that is not a change to take back
  const cur = JSON.parse(snap()); if (what !== 'import') for (const t of settledSince(was, now, cur)) { if (ahead(cur, t)) return tell('store-newer'); for (const k of ['sched', 'bids']) now[k][t] === undefined ? delete was[k][t] : (was[k][t] = now[k][t]); for (const p of was.plans.list) { const x = now.plans.list.find((y) => y.id === p.id)?.plan; if (x) x[t] ? ((p.plan ??= {})[t] = x[t]) : delete p.plan?.[t]; } } // the rest of it is taken back
  const next = migrate(takeBack(was, now, cur)); if (newer || rewrites(cur, norm(next), now)) return tell('store-newer');
  mem = next; commit('undo ' + what);
}
function change(before, after, what) {
  let used = false;
  const back = () => { if (used) return; used = true; const i = hist.indexOf(back); if (i >= 0) hist.splice(i, 1); putBack(before, after, what); };
  back.was = before; back.now = after; hist.push(back); if (hist.length > 50) hist.shift(); return back;
}
/** Whether a change reaches the record of a finished term that is still ahead on this page. was, now: states as snap() has them. but: one whose records are this page's own doing. */
function rewrites(was, now, but) {
  const spoils = (t) => { const old = was.plans.list.map((p) => [p.id, p.plan?.[t] ?? []]); return now.plans.list.some((p) => { const l = old.find(([id]) => id === p.id)?.[1] ?? [], x = p.plan?.[t] ?? []; return !same(l, x) && (l.length > 0 || !old.some(([, y]) => same(x, y))); }); }; // a version without the record may take it from another
  return Object.keys(was.sched).some((t) => ahead(was, t) && !but?.sched[t]?.done && (!same(was.sched[t], now.sched[t]) || !same(was.bids[t], now.bids[t]) || spoils(t)));
}
/** sure: the student changed the schedule of the coming term when bidding for it was over, so it is the one they have, not the one they wanted. */
function chosen(what, was, s) { const t = cat?.next, l = (x) => JSON.stringify(x.sched[t]?.list.map((y) => y.picks) ?? []); if (/^(schedule|plan|units|bids)$/.test(what) && s.sched[t] && !s.sched[t].done && l(was) !== l(s) && bidsOver(t)) s.sched[t].sure = 1; }
const ended = (text) => Object.values(JSON.parse(text).sched).filter((x) => x.done).length;
// update('what', (s) => { mutate s }) returns undo.
export function update(what, fn) {
  const reread = fresh(), before = snap(); let also; try { const was = onNext(mem), later = laterOf(mem); fn(mem); settle(mem); sync(mem); cleared(JSON.parse(before), mem); chosen(what, JSON.parse(before), mem); tend(mem); also = once(mem, was, later, what); } catch (e) { mem = migrate(JSON.parse(before)); throw e; } const after = snap();
  if (before === after) { if (reread) emit('other tab'); return () => {}; }
  if (locked() || rewrites(JSON.parse(before), norm(mem))) { mem = migrate(JSON.parse(before)); if (reread) emit('other tab'); tell('store-newer'); return () => {}; }
  const back = change(before, after, what), old = seen; back.also = also; if (what === 'term seen') hist.pop(); /* the site's own note, not a step to take back */ commit(what);
  if (old && !failed && (what === 'renamed courses' || ended(after) > ended(before))) try { stash(SITE, old, (k, x) => localStorage.setItem(k, x)); } catch {}
  return back;
}
export const lastChange = () => hist.at(-1);
export const undo = () => { const b = hist.at(-1); b?.(); return !!b; };
export const replaceAll = (state) => { fresh(); const before = snap(); mem = migrate(JSON.parse(JSON.stringify(state))); tend(mem); const back = change(before, snap(), 'import'); commit('import'); return back; };

// `plan` is always the plan on screen, so views that only care about "the plan" need nothing else.
export const plansOf = (s = get()) => { const p = s.plans?.list?.length ? s.plans : { active: 0, list: [{ name: 'My plan' }] }; return { ...p, list: p.list.map((x, i) => ({ ...x, plan: i === p.active ? s.plan : x.plan ?? {} })) }; };
export const sync = (s) => { s.plans = plansOf(s); };
const emit = (what) => { for (const f of [...subs]) f(mem, what); };
export const subscribe = (fn) => { subs.add(fn); return () => subs.delete(fn); };
if (typeof addEventListener === 'function' && typeof document !== 'undefined') {
  const look = () => { if (mem && fresh()) emit('other tab'); };
  addEventListener('storage', (e) => { if (e.key !== KEY && e.key !== null) return; if (mem && e.newValue && read() === null) { const m = load(e.newValue); if (m) { mem = m; base = snap(); } } look(); }); // “Start over” in another tab empties the plan and then the storage: that was meant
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
/** A term at another law school, for units there (`kind: 'visit'`). Nothing else is taken in it, so no page offers it for a course. */
export const isVisit = (s, term) => !!s.plan[term]?.some((e) => e.kind === 'visit');
/** THE ONE ANSWER to "is there anything to choose for this term?". null when there is, else why not, in the parts of the line on the Schedule page (lib/needs.js). That page then offers neither classes nor a builder. Without a year nobody knows, so there is. */
export function idle(s, term) {
  const { start } = s.profile, end = termsOf(s).at(-1), L = termLabel(term), says = (t) => [{ before: '', text: 'My plan', href: '#/plan' }, { before: ` says ${t}.` }]; if (!start) return null;
  return start > term ? says(`you start in ${termLabel(start)}`) : start === term && !isTransfer(s) ? says(`${L} is your first term. YLS chooses your classes for it`) // as on My plan, which has no choice there either
    : end < term ? says(`you graduate${termOver(end) ? 'd' : ''} in ${termLabel(end)}`) : isAway(s, term) ? says(`you are away in ${L}`) : isVisit(s, term) ? says(`you are at another law school in ${L}`) : null;
}
