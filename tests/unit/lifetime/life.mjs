// One student's years with the site, lived through its own functions. After every step the saved data is compared with the step before: whatever the step was not about must be as it was.
// A life is a list of steps {k, s}: what is done and the seed of its choices. Each step has a seed of its own, so a shorter list of the same steps does nearly the same, and shrink() finds the few that matter.
import { advance, nextCode, postedOn, revise, rng } from './world.mjs';
import { clock, newBrowser, saved, useBrowser } from './tabs.mjs';

const WAIT = 'Electives, not chosen yet', str = JSON.stringify, clone = (x) => (x === undefined ? x : JSON.parse(str(x)));
const sortKeys = (x) => (Array.isArray(x) ? x.map(sortKeys) : x && typeof x === 'object' ? Object.fromEntries(Object.keys(x).sort().map((k) => [k, sortKeys(x[k])])) : x);
/** The saved data as a flat list: path -> value. What the site tidies by itself (live, from, colors, empty lists) is left out. Ids are today's, so a renamed course is the same course. */
export function look(tab, D, s = clone(JSON.parse(tab.S.snap()))) {
  const { P, N } = tab, m = new Map(), id = (g) => P.canonical(g, D), put = (k, v) => m.set(k, str(sortKeys(v)));
  s.plan = s.plans.list[s.plans.active].plan ?? {};
  for (const [g, v] of Object.entries(s.notes)) put(`note|${id(g)}|`, v); for (const [g, v] of Object.entries(s.interest)) if (v === 'no') put(`no|${id(g)}|`, v);
  for (const [k, v] of Object.entries(s.profile)) if (v && !(Array.isArray(v) && !v.length)) put(`profile|${k}`, v);
  for (const [t, x] of Object.entries(s.sched)) { if (!x.list.some((l) => l.picks.length || l.out?.length)) continue; put(`sched|${t}|active`, x.active); x.list.forEach((l, i) => { if (l.picks.length || l.out?.length || l.name.length > 1) put(`sched|${t}|${i}`, { name: l.name, picks: [...l.picks].sort(), out: [...(l.out ?? [])].sort(), paper: l.paper ?? [] }); }); }
  for (const [t, b] of Object.entries(s.bids)) for (const [c, v] of Object.entries(b.status ?? {})) put(`mark|${t}|${c}`, v);
  const entries = (ver, t, l) => { const n = {}; for (const { live, from, crn, g, moved, start, ...e } of l) { const k = g ? id(g) : 'own:' + e.custom, i = (n[k] = (n[k] ?? 0) + 1); if (live && g && crn) delete e.prof; /* a professor hoped for means nothing once the class has its own */ put(`plan|${ver}|${t}|${k}${i > 1 ? '#' + i : ''}`, { ...e, ...(crn && { crn }) }); } };
  s.plans.list.forEach((p, i) => { const on = i === s.plans.active; put(`version|${p.id}`, p.name);
    for (const t of new Set([...Object.keys(p.plan ?? {}), ...(on ? [D.next] : [])])) if (on || t !== D.next) entries(p.id, t, on && t === D.next ? N.entriesOf(s, t, D) : p.plan[t]);
    const w = on ? { interest: s.interest, room: s.prefs.room, season: s.prefs.season } : p.want ?? {}, x = { ...s, plan: p.plan ?? {}, interest: w.interest ?? {}, prefs: { room: w.room, season: w.season } };
    if (on) P.roomOf(x, D).forEach((e) => put(`want|${p.id}|${e.g ? id(e.g) : 'own:' + e.custom}`, { ...e, g: undefined })); else { for (const g of Object.keys(w.interest ?? {})) if (w.interest[g] !== 'no') put(`want|${p.id}|${id(g)}`, 1); for (const e of w.room ?? []) if (!e.g) put(`want|${p.id}|own:${e.custom}`, 1); }
    if (!on && w.dates) put(`dates|${p.id}`, w.dates); });
  put('active', s.plans.list[s.plans.active].id); return m;
}
const changes = (a, b) => [...new Set([...a.keys(), ...b.keys()])].filter((k) => a.get(k) !== b.get(k));

// ---- what a student does. Each gets the life x and a source of chance r, and returns { may: which paths it may change, undo, courses }, or null when there is nothing to do it to.
const real = (x, far) => { const l = x.D.byTerm.get(x.D.next).filter((o) => !o.req?.includes('first') && x.D.group.has(o.g)), near = new Set(pool(x).map((g) => g.id)), m = l.filter((o) => near.has(o.g)); return far || m.length < 8 ? l : m; };
/** A student cares about some fifty courses, not all: what happens to one of them happens to something the student has saved. */
const pool = (x) => { const l = [...new Set(x.pool.map((g) => x.tab.P.canonical(g, x.D)))].map((g) => x.D.group.get(g)).filter(Boolean); return l.length ? l : x.D.groups; };
const kin = (x, g) => { const { P } = x.tab, D = x.D, a = P.canonical(g, D); return [a, P.halfOf(a, D)?.id, ...(D.group.get(a)?.off ?? []).filter((o) => o.t === D.next).flatMap((o) => (o.pair ?? []).map((c) => D.offering.get(`${o.t}-${c}`)?.g))].filter(Boolean); };
const about = (x, gs) => { const l = [...new Set(gs.flatMap((g) => kin(x, g)))]; return (k) => l.some((g) => k.split('|').some((p) => p === g || p.startsWith(g + '#'))); }, any = (...f) => (k) => f.some((y) => y(k)), at = (p) => (k) => k.startsWith(p);
const all = (x) => x.tab.S.get(), onIt = (x) => x.tab.S.picksOf(x.D.next).map((c) => x.D.offering.get(`${x.D.next}-${c}`)).filter(Boolean);
/** The courses on the open schedule, with those that the list has lost. */
const onOpen = (x) => x.tab.S.picksOf(x.D.next).map((c) => x.D.offering.get(`${x.D.next}-${c}`)?.g ?? all(x).sched[x.D.next]?.g?.[c]).filter(Boolean);
const verNow = (x) => { const p = x.tab.S.plansOf(); return p.list[p.active].id; };
const schedule = (x, gs) => { const t = x.D.next, yl = gs.some((g) => x.D.group.get(g)?.yl), ab = about(x, gs); return any(at(`sched|${t}|`), (k) => ab(k) && (k.startsWith(`plan|${verNow(x)}|`) || (yl && k.startsWith('plan|'))) && k.split('|')[2] >= t, (k) => k.startsWith('want|') && ab(k)); };
const later = (x) => { const { S, P } = x.tab; return S.termsOf().filter((t) => t > x.D.next && P.isHere(S.get(), t)); };
const act = (x, fn) => x.tab.S.update('plan', x.tab.P.together(x.D, fn, x.tab.N.edit));
const dropIn = (x, term, entry) => (s) => { const { P, N } = x.tab, D = x.D; // as in views/plan.js
  if (term === 'room') return P.editRoom(s, D, (l) => { const { crn, live, ...e } = entry, i = e.g ? l.findIndex((y) => y.g === e.g) : -1; if (i >= 0) return; P.putIn(l, e, e.season ?? (e.g ? P.seasonFor(e.g, D) : 'either')); });
  const { g, ...own } = (entry.g && P.leaveRoom(s, entry.g, D)) || {}; N.edit(s, term, D, (l) => { const y = entry.g && l.find((z) => z.g === entry.g); if (!y) l.push({ ...own, ...entry }); else if (D.group.get(y.g)?.yl) y.start = 1; }); };
const listOf = (x, t) => (t === 'room' ? x.tab.P.roomOf(all(x), x.D) : x.tab.N.entriesOf(all(x), t, x.D));
const editIn = (x, s, t, fn) => (t === 'room' ? x.tab.P.editRoom(s, x.D, fn) : x.tab.N.edit(s, t, x.D, fn));
const own = (x) => `Own work ${++x.count}`;
const mine = (x, gs) => { const ab = about(x, gs), v = verNow(x), t = x.D.next, yl = gs.some((g) => x.D.group.get(g)?.yl); return (k) => (ab(k) && (k.startsWith(`plan|${v}|`) || k.startsWith(`want|${v}|`) || (yl && k.startsWith('plan|'))) && !(k.startsWith('plan|') && k.split('|')[2] < t)) || k.startsWith(`sched|${t}|`); };
const placed = (x) => ['room', x.D.next, ...later(x)].flatMap((t) => listOf(x, t).map((e, i) => ({ t, e, i }))).filter((y) => y.e.custom !== WAIT && y.e.custom !== x.tab.P.JOINT); // credit from the other school has a place of its own
const cap = (x) => Object.keys(all(x).sched[x.D.next]?.list ?? {}).length;

export const DO = {
  pick(x, r) { const o = r.one(real(x)); if (onIt(x).length > 6 || onIt(x).some((y) => y.g === o.g)) return null; const { S } = x.tab, both = (o.pair ?? []).filter((c) => x.D.offering.has(`${o.t}-${c}`)).slice(0, 1), t = x.D.next, may = any(schedule(x, [o.g]), (k) => [o.crn, ...both].some((c) => k === `mark|${t}|${c}`));
    const undo = both.length && r.yes(0.8) ? S.update('schedule', (s) => { const y = (s.sched[t] ??= S.schedOf(t, s)), l = y.list[y.active]; l.picks = [...new Set([...l.picks, o.crn, ...both])]; }) : S.togglePick(t, o.crn); return { undo, may, must: () => S.picksOf(t).includes(o.crn) }; },
  pickPlanned(x, r) { const { S, P } = x.tab, l = [...new Set([...later(x), 'room'].flatMap((t) => listOf(x, t)).filter((e) => e.g).map((e) => e.g))].flatMap((g) => P.sections(g, x.D.next, x.D)).filter((o) => !onIt(x).some((y) => y.g === o.g)); if (!l.length) return null; const o = r.one(l), may = schedule(x, [o.g]); return { undo: S.togglePick(x.D.next, o.crn), may: any(may, (k) => k === `mark|${o.t}|${o.crn}`) }; },
  unpick(x, r) { const o = r.one(onIt(x)); if (!o) return null; const may = any(schedule(x, [o.g]), (k) => k === `mark|${o.t}|${o.crn}`); return { undo: x.tab.S.togglePick(o.t, o.crn), may }; },
  schedCopy(x, r) { const { S } = x.tab, t = x.D.next, y = S.schedOf(t), i = [0, 1, 2].find((k) => !S.shownScheds(t).includes(k)); if (i == null || !onIt(x).length) return null; const empty = r.yes(0.3), may = schedule(x, onOpen(x));
    return { may, undo: S.update('schedule', (s) => { const z = s.sched[t], l = z.list[z.active], { name } = z.list[i]; l.open = true; z.list[i] = { ...(empty ? { picks: [] } : clone(l)), name, open: true }; z.active = i; }) }; },
  schedSwitch(x, r) { const { S } = x.tab, t = x.D.next, l = S.shownScheds(t).filter((i) => i !== S.schedOf(t).active); if (!l.length) return null; const i = r.one(l), gs = [...S.picksOf(t), ...S.picksOf(t, i)].map((c) => x.D.offering.get(`${t}-${c}`)?.g).filter(Boolean); return { may: any(schedule(x, gs), at(`plan|${verNow(x)}|${t}|own:`)), undo: S.setActive(t, i) }; },
  schedName(x) { const { S } = x.tab, t = x.D.next; if (!onIt(x).length) return null; const name = `Week ${++x.count}`; return { may: at(`sched|${t}|`), undo: S.update('schedule', (s) => { const y = s.sched[t]; y.list[y.active].name = name; }) }; },
  schedClear(x) { const { S, R } = x.tab, t = x.D.next, l = onIt(x); if (!l.length) return null; return { may: any(schedule(x, l.map((o) => o.g)), at(`mark|${t}|`)), undo: S.update('schedule', (s) => R.cleared(s, t, s.sched[t].active)) }; },
  result(x, r) { const { S, R } = x.tab, o = r.one(onIt(x)); if (!o) return null; const v = r.one(['in', 'in', 'wait', 'out']); return { may: any(schedule(x, [o.g, ...R.halvesOf(o, all(x), x.D).map((y) => y.g)]), at(`mark|${o.t}|`)), undo: S.update('schedule', (s) => R.setResult(s, x.D, o, v)) }; },
  resultBack(x, r) { const { S, R } = x.tab, t = x.D.next, c = r.one(Object.keys(all(x).bids[t]?.status ?? {})), o = x.D.offering.get(`${t}-${c}`); if (!o) return null; const v = r.one([null, 'in', 'wait']); return { may: any(schedule(x, [o.g, ...R.halvesOf(o, all(x), x.D).map((y) => y.g)]), at(`mark|${t}|`)), undo: S.update('schedule', (s) => (r.yes(0.3) ? R.forget(s, x.D, o) : R.setResult(s, x.D, o, v))) }; },
  replace(x, r) { const { S, R } = x.tab, o = r.one(onIt(x)), n = r.one(real(x).filter((y) => !y.pair)); if (!o || onIt(x).some((y) => y.g === n.g)) return null; return { may: any(schedule(x, [o.g, n.g, ...R.halvesOf(o, all(x), x.D).map((y) => y.g)]), at(`mark|${o.t}|`)), undo: S.update('schedule', (s) => R.replace(s, x.D, o, [n])) }; },
  units(x, r) { const { S, P, N } = x.tab, t = x.D.next, o = r.one(onIt(x).filter((y) => y.u2)); if (!o) return null; const u = r.int(o.u, o.u2), may = mine(x, [o.g]); return { may, undo: S.update('units', P.bothTerms(x.D, (s) => N.edit(s, t, x.D, (l) => { const e = l.find((y) => y.crn === o.crn); if (e) e.u = u; }), N.edit)) }; },
  note(x, r) { const { S } = x.tab, g = r.one(pool(x)).id; return { may: (k) => k === `note|${g}|`, undo: S.setNote(g, r.yes(0.1) ? '' : `Note ${++x.count}`) }; },
  want(x, r) { const g = r.one(pool(x)).id, may = any(mine(x, [g]), (k) => k === `no|${g}|`); return { may, undo: x.tab.P.addToWant(g, r.one([undefined, 'fall', 'spring', 'either'])) }; },
  plan(x, r) { const t = r.one(later(x)), g = r.one(pool(x).filter((y) => !y.off.at(-1)?.req?.includes('first')))?.id; if (!t || !g) return null; const { P } = x.tab; if (r.yes(0.6) && P.whereInPlan(g)) return null; const may = any(mine(x, [g]), (k) => k.startsWith(`plan|${verNow(x)}|`) && k.endsWith(`own:${WAIT}`)); return { may, undo: act(x, dropIn(x, t, P.makeEntry(g, t, x.D))) }; },
  move(x, r) { const y = r.one(placed(x)); if (!y) return null; const to = r.one(['room', ...later(x)].filter((t) => t !== y.t)); if (!to) return null; const { P } = x.tab, { crn, live, again, from, season, ...rest } = y.e, k = y.e.g ?? 'own:' + y.e.custom, v = verNow(x);
    const may = any(y.e.g ? mine(x, [y.e.g]) : (p) => p.endsWith('|' + k) && p.includes(`|${v}|`), at(`sched|${x.D.next}|`), (p) => y.e.g && p === `no|${y.e.g}|`, (p) => p.endsWith('own:' + WAIT)); return { may, undo: act(x, (s) => { editIn(x, s, y.t, (l) => { l.splice(y.i, 1); }); dropIn(x, to, y.e.g && to !== 'room' ? { ...rest, ...P.makeEntry(y.e.g, to, x.D) } : rest)(s); }) }; },
  remove(x, r) { const y = r.one(placed(x)); if (!y) return null; const { P } = x.tab, k = 'own:' + y.e.custom, v = verNow(x), may = y.e.g ? mine(x, [y.e.g]) : (p) => (p.endsWith('|' + k) && p.includes(`|${v}|`)) || p.startsWith(`sched|${x.D.next}|`);
    return { may, undo: act(x, (s) => { if (y.e.g) P.leaveRoom(s, y.e.g, x.D); if (y.t !== 'room' || !y.e.g) editIn(x, s, y.t, (l) => { l.splice(y.i, 1); }); }) }; },
  own(x, r) { const t = r.one(['room', x.D.next, ...later(x)]), e = { g: null, custom: own(x), kind: r.one(['research', 'student', 'outside', 'reading']), u: r.int(1, 4), ...(r.yes(0.3) && { tag: r.one(['saw', 'sp']), prof: 'Dan Kahan' }) }, v = verNow(x); return { may: any((k) => k.endsWith(`own:${e.custom}`), (k) => t === x.D.next && k.startsWith(`sched|${t}|`), (k) => k.endsWith('own:' + WAIT)), undo: act(x, dropIn(x, t, e)), must: () => saved().includes(e.custom) }; },
  detail(x, r) { const y = r.one(placed(x).filter((z) => z.t === 'room' || z.t >= x.D.next)); if (!y) return null; const k = r.one(['tag', 'prof', 'u', 'gr']), v = { tag: r.one(['saw', 'sp']), prof: r.one(x.D.profs).name, u: r.int(1, 4), gr: 'cf' }[k], name = 'own:' + y.e.custom; const may = y.e.g ? mine(x, [y.e.g]) : (p) => p.endsWith('|' + name) || p.startsWith(`sched|${x.D.next}|`);
    if (k === 'gr' && (y.e.g || !['research', 'reading'].includes(y.e.kind))) return null; return { may, undo: x.tab.S.update('plan', x.tab.P.bothTerms(x.D, (s) => editIn(x, s, y.t, (l) => { l[y.i][k] = v; }), x.tab.N.edit)) }; },
  electives(x, r) { const t = r.one(later(x)); if (!t) return null; const v = verNow(x), u = r.int(3, 9); return { may: (k) => k === `plan|${v}|${t}|own:${WAIT}`, undo: x.tab.S.update('plan', (s) => x.tab.N.edit(s, t, x.D, (l) => { const i = l.findIndex((e) => e.custom === WAIT); i >= 0 ? (l[i].u = u) : l.push({ g: null, custom: WAIT, kind: 'class', u }); })) }; },
  version(x, r) { const undo = x.tab.V.addPlan(r.yes(0.5) ? `Idea ${++x.count}` : undefined); return undo && { undo, may: () => true, same: 'rest', added: 1 }; },
  versionGo(x, r) { const p = x.tab.S.plansOf(), i = r.one(p.list.map((_, k) => k).filter((k) => k !== p.active)); if (i == null) return null; return { undo: x.tab.V.setActivePlan(i), may: () => true, same: 'switch', to: p.list[i].id, from: p.list[p.active].id }; },
  versionThere(x, r) { const p = x.tab.S.plansOf(), i = r.one(p.list.map((_, k) => k).filter((k) => k !== p.active)); if (i == null) return null; const had = look(x.tab, x.D), on = about(x, onIt(x).map((o) => o.g)); x.tab.V.setActivePlan(i); x.tab.V.setActivePlan(p.active); return { may: (k) => (k.startsWith('plan|') && k.split('|')[2] === x.D.next) || k.split('|')[1] === p.list[i].id && (/^(want|dates)\|/.test(k) || ((on(k) || !had.has(k)) && k.split('|')[2] > x.D.next)) }; }, // a look at another version and back. A class planned for next semester that is not on its schedule leaves: no version pours into the one schedule
  versionName(x) { const p = x.tab.S.plansOf(), id = p.list[p.active].id; return { may: (k) => k === `version|${id}`, undo: x.tab.V.renamePlan(p.active, `Name ${++x.count}`) }; },
  versionDrop(x, r) { const p = x.tab.S.plansOf(); if (p.list.length < 2) return null; const i = r.one(p.list.map((_, k) => k)), id = p.list[i].id; return { undo: x.tab.V.removePlan(i), may: () => true, same: i === p.active ? 'switch' : 'rest', gone: id }; },
  dates(x, r) { const { S, T, P } = x.tab, p = all(x).profile, ts = S.termsOf(), ahead = ts.filter((t) => t > x.D.next && t !== p.grad), away = p.away ?? [], kind = r.one(['away', 'back', 'grad', 'joint']); let q = { start: p.start, grad: p.grad ?? ts.at(-1), joint: p.joint, transfer: P.isTransfer(all(x)), away: [...away], credit: p.credit }; if (!p.start) return null;
    if (kind === 'away') { const t = r.one(ahead.filter((y) => !away.includes(y))); if (!t) return null; q.away = [...away, t].sort(); q.grad = nextCode(q.grad); } else if (kind === 'back') { const t = r.one(away.filter((y) => y > x.D.next)); if (!t) return null; q.away = away.filter((y) => y !== t); } else if (kind === 'grad') { if (q.grad < x.D.next) return null; q.grad = nextCode(q.grad); } else { q.joint = !q.joint; }
    const v = verNow(x), off = q.away.filter((t) => !away.includes(t)), year = off.flatMap((t) => listOf(x, t)).some((e) => x.D.group.get(e.g)?.yl), moving = off.flatMap((t) => listOf(x, t)).map((e) => e.g ?? 'own:' + e.custom); return { undo: T.saveDates({ D: x.D, store: S }, q), may: any(at('profile|'), at('dates|'), at(`want|${v}|`), (k) => (q.joint !== p.joint || kind === 'back') && k.endsWith(P.JOINT), // credit from the other school goes with its term
      (k) => year && (k.startsWith(`sched|${x.D.next}|`) || (k.startsWith('plan|') && k.split('|')[2] >= x.D.next && moving.some((g) => x.D.group.has(g) && kin(x, g).some((y) => k.endsWith('|' + y))))), // next semester is one schedule: a yearlong clinic that leaves it takes its second term along in every version
      (k) => k.startsWith(`plan|${v}|`) && off.includes(k.split('|')[2]), (k) => moving.some((m) => k.endsWith('|' + m)) && k.startsWith(`plan|${v}|`) && k.split('|')[2] >= x.D.next, (k) => moving.some((g) => x.D.group.has(g) && kin(x, g).some((y) => k.endsWith('|' + y))) && k.startsWith(`plan|${v}|`)) }; },
  /* the schedule of a finished term follows what was taken */ took(x, r) { const { S, N } = x.tab, t = r.one(S.termsOf().filter((y) => y < x.D.next && !S.isAway(all(x), y))); if (!t) return null; const o = r.one((x.D.byTerm.get(t) ?? []).filter((y) => x.D.group.has(y.g))), l = listOf(x, t), e = r.yes(0.25) && l.length ? r.one(l) : null; if (!o) return null; x.edited = t; const k = e ? e.g ? x.tab.P.canonical(e.g, x.D) : 'own:' + e.custom : o.g;
    return { may: (p) => p.startsWith(`sched|${t}|`) || (p.startsWith('plan|') && p.split('|')[2] === t) || (p.startsWith('want|') && p.endsWith('|' + k)), only: t, undo: S.update('plan', (s) => N.edit(s, t, x.D, (m) => { const i = m.findIndex((y) => (e ? (e.g ? y.g === e.g : y.custom === e.custom) : y.g === o.g)); if (e) m.splice(i, 1); else i >= 0 ? (m[i].crn = o.crn) : m.push({ g: o.g, crn: o.crn }); })) }; },
  tookDetail(x, r) { const { S, N } = x.tab, l = S.termsOf().filter((y) => y < x.D.next).flatMap((t) => listOf(x, t).map((e, i) => ({ t, e, i }))); if (!l.length) return null; const y = r.one(l), k = y.e.g ? x.tab.P.canonical(y.e.g, x.D) : 'own:' + y.e.custom, [f, v] = r.one([['u', r.int(1, 4)], ['tag', 'saw'], ['gr', 'cf']]);
    return { may: (p) => p.startsWith(`sched|${y.t}|`) || (p.startsWith(`plan|`) && p.split('|')[2] === y.t && p.split('|')[3].startsWith(k)), only: y.t, undo: S.update('plan', (s) => N.edit(s, y.t, x.D, (m) => { m[y.i][f] = v; })) }; },
  tookOwn(x, r) { const { S, N } = x.tab, t = r.one(S.termsOf().filter((y) => y < x.D.next && !S.isAway(all(x), y))); if (!t) return null; const e = { g: null, custom: own(x), kind: 'student', u: 1 }; return { may: (p) => p.startsWith(`sched|${t}|`) || (p.split('|')[2] === t && p.endsWith(e.custom)), only: t, undo: S.update('plan', (s) => N.edit(s, t, x.D, (m) => { m.push(e); })), must: () => S.plansOf().list.every((p) => p.plan[t]?.some((y) => y.custom === e.custom)) }; },
  there(x, r) { const { S, P } = x.tab, t = r.one((all(x).profile.away ?? [])); if (!t || !all(x).profile.joint) return null; const u = r.int(1, 9); return { only: t, may: (p) => p === `plan|${verNow(x)}|${t}|own:${P.JOINT}`, undo: act(x, (s) => { const l = (s.plan[t] ?? []).filter((e) => e.custom !== P.JOINT); l.push({ g: null, custom: P.JOINT, kind: 'outside', u }); s.plan[t] = l; }) }; },
  visit(x, r) { const { S, T, P } = x.tab, p = all(x).profile, t = r.one(later(x)); if (!p.start || !t || p.joint) return null; const v = verNow(x), moving = listOf(x, t), gs = moving.filter((e) => e.g).map((e) => e.g); return { undo: T.saveDates({ D: x.D, store: S }, { start: p.start, grad: p.grad, joint: p.joint, transfer: P.isTransfer(all(x)), away: p.away ?? [], credit: p.credit, visits: [...S.termsOf().filter((y) => P.isVisit(all(x), y)), t] }), may: any(at('profile|'), at('dates|'), at(`want|${v}|`), at(`plan|${v}|${t}|`), (k) => gs.length > 0 && about(x, gs)(k) && k.split('|')[2] >= x.D.next, (k) => gs.some((g) => x.D.group.get(g)?.yl) && k.startsWith(`sched|${x.D.next}|`) /* a yearlong clinic leaves both of its terms */) }; },
  builder(x, r) { const { S } = x.tab, t = x.D.next, y = S.schedOf(t), l = r.some(real(x).filter((o) => !o.pair && !all(x).bids[t]?.status?.[o.crn]), 4).filter((o, i, a) => a.findIndex((z) => z.g === o.g) === i), to = r.int(0, 2); return { may: any(schedule(x, [...l.map((o) => o.g), ...y.list.flatMap((z) => z.picks).map((c) => x.D.offering.get(`${t}-${c}`)?.g).filter(Boolean)]), at(`plan|${verNow(x)}|${t}|own:`)), undo: S.update('schedule', (s) => { const z = (s.sched[t] ??= S.schedOf(t, s)), m = z.list[to]; m.picks = l.map((o) => o.crn); delete m.out; delete m.paper; m.paper = [l[0].crn]; z.active = to; }) }; },
  otherWeek(x, r) { const { S } = x.tab, t = x.D.next, o = r.one(real(x)), i = r.int(0, 2); if (S.picksOf(t, i).some((c) => x.D.offering.get(`${t}-${c}`)?.g === o.g)) return null; return { may: schedule(x, [o.g, ...onIt(x).map((y) => y.g)]), undo: S.togglePick(t, o.crn, i) }; },
  openPlan(x) { const { S, P, N } = x.tab, D = x.D, { start } = all(x).profile, v = verNow(x), had = all(x).plan[start]; // what views/plan.js does when My plan opens
    const boards = (s) => [s.plan, ...s.plans.list.map((y) => y.plan)].filter((p) => P.wrongFirst(start, p?.[start])); if (start && !P.isTransfer(all(x)) && ((start !== D.next && !had) || boards(all(x)).length)) S.update('plan', (s) => { s.plan[start] ??= P.prefill(D, start, s.plan); for (const p of boards(s)) p[start] = P.prefill(D, start, p); });
    S.update('next semester', (s) => N.settle(s, D)); return { may: any((k) => !had && k.startsWith(`plan|${v}|${start}|`), (k) => k.startsWith(`sched|${D.next}|`), (k) => k.startsWith(`plan|${v}|${D.next}|`), (k) => { const [a, , t, g] = k.split('|'); return a === 'plan' && t > D.next && !!D.group.get(g)?.yl; }), same: 'next' }; },
  reload(x) { x.tab.reload(); return { may: () => false }; },
  async link(x) { const { S, H } = x.tab, d = await H.decodeShare(await H.encodeShare({ kind: 'backup', state: S.get(), at: clock.now })); return moved(x, d?.state, 'link'); },
  file(x) { const { S, H } = x.tab, d = H.readBackup(H.makeBackup(S.get(), new Date(), clock.now)); return moved(x, d?.state, 'backup file'); },
  async friend(x, r) { const { S, P, N, V, H } = x.tab, D = x.D, next = D.next, ts = [next, nextCode(next), nextCode(nextCode(next))], plan = Object.fromEntries(ts.map((t) => [t, r.some(t === next ? real(x) : D.groups.filter((g) => !g.yl), 4).map((o) => P.makeEntry(o.g ?? o.id, t, D))])); plan[ts[1]].push({ custom: `Theirs ${++x.count}`, u: 2, kind: 'outside' });
    const data = await H.decodeShare(await H.encodeShare({ kind: 'plan', start: ts[0], grad: null, plan, name: `Friend ${++x.count}` })); if (!data) return { broken: 'the link of a classmate cannot be read' };
    if (r.yes(0.5)) { const undo = V.addPlan(data.name, (s, setWant) => { for (const t of Object.keys(s.plan)) if (t > next) delete s.plan[t]; for (const t of ts) if (t > next) s.plan[t] = clone(data.plan[t]); setWant(); }); return undo && { undo, may: () => true, same: 'rest', added: 1 }; }
    const has = (l, e) => l.some((m) => (e.g ? m.g === e.g : m.custom === e.custom)), had = look(x.tab, D); return { undo: S.update('plan', (s) => { const w = P.whereIn(s, D); for (const t of ts) if (t > next) N.edit(s, t, D, (l) => { for (const e of data.plan[t]) if (!has(l, e) && !w(e.g)?.term) l.push({ ...e }); }); }), may: (k) => !had.has(k) || k.endsWith('own:' + WAIT) || k.startsWith('want|') }; }, // it only adds
};
/** A tab that was left open when the last list was the newest: the student does something there, and comes back. */
// loose: a term that ended without a schedule has no record yet that could be broken
DO.stale = async (x, r) => { if (!x.old || !x.n) return null; const now = x.tab, D = x.D, t = x.world[x.n - 1][1].next; if (!all(x).sched[t]?.done) (x.loose ??= new Set()).add(t); x.tab = x.old; x.D = x.world[x.n - 1][1]; x.old.show(x.D); const k = r.one(['pick', 'unpick', 'result', 'plan', 'move', 'remove', 'own', 'detail', 'units', 'openPlan', 'want', 'note', 'schedSwitch', 'versionThere', 'replace', 'electives']); let did; try { did = await DO[k](x, r); } finally { x.tab = now; x.D = D; } now.S.update('look', () => {}); if (!did) return null; x.steps = {};
  return { what: k, may: (p) => !p.startsWith('note|') || k === 'note' }; };
const lookOf = (x, text) => look(x.tab, x.D, JSON.parse(text));
/** Undo on My plan, offered as long as the tab lives (lib/planundo.js), here after other changes and perhaps after a new list. */
DO.undoLater = (x) => { const { S, U } = x.tab, v = verNow(x), l = U.standing(x.steps?.[v] ?? [], JSON.parse(S.snap())); if (!l.length) return null; const u = l.at(-1), keys = new Set(changes(lookOf(x, u.was), lookOf(x, u.now))); x.steps[v] = l.slice(0, -1); S.putBack(u.was, u.now, 'plan'); return { may: (k) => keys.has(k), mine: true }; }; // mine: a record it touches was edited by hand
function moved(x, state, how) { const { S } = x.tab, was = look(x.tab, x.D), from = clone(JSON.parse(S.snap())); if (!state) return { broken: `a ${how} of this student cannot be read` }; useBrowser((x.browser = newBrowser())); const clean = S.migrate(clone(state)); S.replaceAll(clean); x.tab.reload(); return { may: () => false, device: true, text: str(from) }; }
/** The same step on both devices must lead to the same place. */
async function twins(x, did, r, bad) { const { S } = x.tab, there = S.snap(), home = x.browser, k = r.one(['unpick', 'schedSwitch', 'result', 'move', 'versionGo', 'units', 'openPlan']), s = r.int(1, 1e9), ends = [];
  for (const text of [did.text, there]) { useBrowser((x.browser = newBrowser())); S.replaceAll(JSON.parse(text)); await DO[k](x, rng(s)); ends.push(look(x.tab, x.D)); }
  for (const q of changes(...ends)) bad('after a move to another device the same step does something else', `${k}, ${q}: ${ends[0].get(q)} -> ${ends[1].get(q)}`); useBrowser((x.browser = home)); S.update('look', () => {}); }

// ---- a life
export const OFTEN = { pick: 9, pickPlanned: 4, unpick: 4, schedCopy: 2, schedSwitch: 2, schedName: 0.5, schedClear: 0.5, result: 4, resultBack: 2, replace: 2, units: 3, note: 3, want: 5, plan: 8, move: 5, remove: 2, own: 3, detail: 4, electives: 1.5, version: 1, versionGo: 3, versionThere: 1, versionName: 0.5, versionDrop: 0.4, dates: 1, took: 1.5, stale: 0, undoLater: 2, tookDetail: 1, tookOwn: 0.5, there: 0.7, visit: 0.3, builder: 0.7, otherWeek: 0.7, openPlan: 4, reload: 2, link: 0.7, file: 0.7, friend: 0.5 };
/** seed -> the steps of ten years. The first three years are busy, then the student is a graduate who seldom looks. */
export function lifeOf(seed, { years = 10, per = 14, often = OFTEN } = {}) {
  const r = rng(seed * 7919), steps = [], names = Object.keys(often), sum = names.reduce((n, k) => n + often[k], 0), away = r.int(0, 3), pickOne = () => { let n = r() * sum; return names.find((k) => (n -= often[k]) < 0); };
  steps.push({ k: 'begin', s: r.int(1, 1e9) });
  for (let t = 0; t < years * 2; t++) { const active = t < 7, n = active ? (t === away + 1 && seed % 3 === 0 ? 0 : per) : t % 5 === 0 ? 4 : 0; for (let i = 0; i < n; i++) { steps.push({ k: pickOne(), s: r.int(1, 1e9) }); if (i === 5 && r.yes(0.5)) steps.push({ k: 'revise', s: r.int(1, 1e9) }); } steps.push({ k: 'term', s: 0 }); }
  return steps;
}
/** The catalogs of one world: [[core, the same term revised], ...]. */
export function worldOf(core, seed, terms, tab, opt) { const r = rng(seed * 104729), out = []; let c = core; for (let i = 0; i <= terms; i++) { const later_ = revise(c, r); out.push([tab.index(clone(c)), tab.index(clone(later_))]); c = advance(later_, r, opt); } return Object.assign(out, { seed }); }

export async function live({ tab, world, steps, trace, stale, undoShare = 0.3 }) {
  const x = { tab, n: 0, rev: 0, count: 0, browser: newBrowser(), D: world[0][0], pool: rng(world.seed ?? 1).some(world[0][0].groups.filter((g) => !g.off.at(-1)?.req?.includes('first')), 50).map((g) => g.id), world, old: stale }, faults = [], undos = []; useBrowser(x.browser); clock.now = Date.parse('2027-01-01T17:00:00Z'); tab.D = null; tab.reload(); tab.S.replaceAll(tab.S.blank()); tab.show(x.D);
  const own_ = new Map(); let past = new Map(); // past: the finished terms, as the student left them
  const bad = (step, i, rule, what) => faults.push({ rule, what, i, k: step.k, term: x.D.next });
  for (const [i, step] of steps.entries()) {
    const r = rng(step.s), { S } = tab, before = clone(JSON.parse(S.snap())); let did, was = look(tab, x.D);
    try {
      if (step.k === 'begin') { begin(x, r); past = finished(x); continue; }
      if (step.k === 'term' || step.k === 'revise') {
        if (step.k === 'term') { x.n++; x.rev = 0; } else x.rev = 1; if (!world[x.n]) break; x.D = world[x.n][x.rev]; clock.now = postedOn(x.D.next) + 864e5 * (step.k === 'term' ? 2 : 20); undos.length = 0; continue; // the list is read when the student comes back, which may be terms later
      }
      if (tab.D !== x.D) { const old = tab.D; tab.show(x.D); rolled(x, old, before, (rule, what) => bad({ k: 'term' }, i, rule, what)); past = finished(x); check(x, step, i, bad); was = look(tab, x.D); }
      did = await DO[step.k](x, r);
    } catch (e) { bad(step, i, 'a step throws', `${e.message} ${e.stack.split('\n')[1]?.trim().replace(/\?tab=\d+/, '')}`); continue; }
    if (!did) continue; if (trace) trace(step, x); if (did.broken) { bad(step, i, did.broken, ''); continue; }
    const now = look(tab, x.D), diff = changes(was, now);
    if (did.device) { undos.length = 0; x.steps = {}; await twins(x, did, rng(step.s + 1), (rule, what) => bad(step, i, rule, what)); }
    compare(x, did, was, now, diff, (rule, what) => bad(step, i, rule, what));
    if (did.must && !did.must()) bad(step, i, 'what was added is not there', '');
    const done = finished(x); for (const k of changes(past, done)) if (onlyPlanned(x, k) || did.added || did.gone || did.to || (step.k === 'dates' && k.endsWith(tab.P.JOINT))) continue; else if (did.only ? k.split('|')[2] !== did.only : step.k !== 'openPlan' && !did.mine) bad(step, i, 'a finished term changed by itself', `${k}: ${past.get(k)} -> ${done.get(k)}`); past = done;
    check(x, step, i, bad);
    const kept = ((x.steps ??= {})[verNow(x)] ??= []); if (did.undo?.was && !did.same) kept.push({ was: did.undo.was, now: did.undo.now }); if (kept.length > 8) kept.shift();
    if (did.undo) {
      if (r.yes(undoShare)) { did.undo(); kept.pop(); const l = changes(was, look(tab, x.D)); for (const k of l.filter((y) => !compare.filled(was, look(tab, x.D))(y))) bad(step, i, 'undo does not give back what was', `${k}: ${was.get(k)} -> ${look(tab, x.D).get(k)}`); past = finished(x); undos.length = 0; }
      else { undos.push({ was, undo: did.undo }); if (undos.length > 2 && r.yes(0.15)) { const n = r.int(2, Math.min(5, undos.length)); let u; for (let q = 0; q < n; q++) { u = undos.pop(); u.undo(); kept.pop(); } const l = changes(u.was, look(tab, x.D)); for (const k of l) bad(step, i, 'several undos do not give back what was', `${n} steps, ${k}: ${u.was.get(k)} -> ${look(tab, x.D).get(k)}`); past = finished(x); undos.length = 0; } }
    } else undos.length = 0;
  }
  return { faults, size: saved().length, x };
}
const finished = (x) => { const m = look(x.tab, x.D); for (const k of [...m.keys()]) { const [a, , t] = k.split('|'); if (a !== 'plan' || t >= x.D.next) m.delete(k); } return m; };
function begin(x, r) {
  const { S, T, P } = x.tab, D = x.D, kind = r.one(['1L', '1L', '2L', 'transfer', 'joint', 'unsaid']), c = P.classChoices(D.next); x.kind = kind; if (kind === 'unsaid') return;
  const i = kind === '1L' ? 0 : 1, start = kind === 'transfer' ? P.addTerms(c[1].start, 2) : c[i].start; T.saveDates({ D, store: S }, { start, grad: kind === 'joint' ? P.addTerms(c[i].grad, 2) : c[i].grad, joint: kind === 'joint', transfer: kind === 'transfer', away: kind === 'joint' ? [P.addTerms(start, 3), P.addTerms(start, 4)] : [], ...(kind === 'transfer' && { credit: { units: 27 } }) });
  S.update('old mark', (s) => { s.interest[r.one(D.groups).id] = 'no'; });
}
/** A course of a past term that never was on a schedule: whether it was taken is another question, asked elsewhere. */
const onlyPlanned = (x, k) => { const t = k.split('|')[2], y = x.tab.S.get().sched[t]; return k.startsWith('plan|') && t < x.D.next && (x.loose?.has(t) || !y?.done || ((!k.includes('|own:') || k.endsWith(WAIT)) && !y?.list[y.active].picks.length)); };
function compare(x, did, was, now, diff, bad) {
  const say = (k) => `${k}: ${was.get(k)} -> ${now.get(k)}`;
  const filled = compare.filled(was, now, x.D); // the only section of a planned course is filled in, and the professor hoped for gives way to its own
  if (did.same === 'next') for (const k of diff.filter((y) => y.startsWith('plan|') && y.split('|')[2] === x.D.next && was.has(y))) if (!filled(k)) bad('opening My plan changes next semester', say(k));
  if (did.same) { // versions of the plan: what one of them holds stays with it
    for (const k of diff) { const [a, v, t] = k.split('|'); if (v === did.gone || a === 'active' || a === 'want' || a === 'dates' || a === 'profile') continue; if (a === 'version' && ((!was.has(k) && did.added) || (did.gone && now.get(k) === '"My plan"'))) continue; if (a === 'plan' && !was.has(k) && did.added && !was.has(`version|${v}`)) continue;
      if (a === 'plan' && t === x.D.next) continue; if (did.same === 'next' && a !== 'note' && a !== 'mark' && a !== 'version') continue;
      if (onlyPlanned(x, k)) continue;
      if (a === 'plan' && did.same === 'switch' && v === did.to && t > x.D.next && !was.has(k)) continue; // a class taken off the schedule meanwhile is back where it was planned
      if (a === 'plan' && did.same === 'switch' && t > x.D.next) { const on = about(x, onIt(x).map((o) => o.g)); if (on(k)) continue; } bad('working with versions changes something else', say(k)); }
  }
  const named = (k) => k.startsWith('plan|') && k.split('|')[2] === x.D.next && filled(k);
  for (const k of diff) if (!did.may(k) && !named(k) && !onlyPlanned(x, k)) bad(did.device ? 'a move to another device changes something' : 'a step changes something else', say(k));
}
compare.filled = (was, now, D) => (k) => { const a = was.get(k) && JSON.parse(was.get(k)), b = now.get(k) && JSON.parse(now.get(k)); const fixed = b?.crn && !D?.offering.get(`${k.split('|')[2]}-${b.crn}`)?.u2; if (fixed && a) delete a.u; return a && b && (!a.crn || (fixed && a.crn === b.crn)) && b.crn && str(sortKeys({ ...a, prof: 0, crn: 0 })) === str(sortKeys({ ...b, prof: 0, crn: 0 })); };
/** When a term is over, its final schedule is the record: each class with a seat, with the units and the paper noted for it, and the student's own work. */
function rolled(x, old, before, bad) {
  const { tab, D } = x, was = look(tab, old, clone(before)), base = look(tab, D, clone(before)), now = look(tab, D), t = old.next, ended = D.next > t, { S, P } = tab;
  for (const k of changes(base, now)) { const [a, , u, g] = k.split('|'); if (ended && k === `sched|${t}|active`) continue; /* the schedule that was enrolled in is the one to look back at */ if (ended && a === 'plan' && !base.get(k) && before.plans.list.some((p) => (p.plan?.[t] ?? []).some((e) => e.from === u && e.g === g))) continue; /* its seat never came, so it is back where it was planned */ if (a === 'plan' && u <= D.next && (ended ? u >= t || !before.sched[u]?.done : false)) continue; if (a === 'plan' && u < D.next && !before.sched[u]?.done) continue; bad(ended ? 'a new term changes something else' : 'a new list changes something else', `${k}: ${base.get(k)} -> ${now.get(k)}`); }
  for (const g of Object.keys(before.notes)) if (!Object.values(S.get().notes).includes(before.notes[g])) bad('a note is gone after a new list', `${g}: ${before.notes[g]}`);
  if (!ended) return; const s = clone(before), away = S.isAway(s, t); if (away) return;
  const active = s.plans.list[s.plans.active], x_ = s.sched[t], mark = s.bids[t]?.status ?? {}, lists = (x_?.list ?? []).map((l) => l.picks), in_ = [...new Set(lists.flat())].filter((c) => mark[c] === 'in'), full = lists.filter((l) => l.length), picks = in_.length ? in_ : [...new Set(lists.flat())], most = (l) => l.filter((c) => mark[c] === 'in').length, mine = lists.reduce((a, l) => (most(l) > most(a) ? l : a), lists[x_?.active] ?? []); /* marked In counts on the schedule that was enrolled in. Everything else is asked about, from every schedule */ if (!x_ || x_.done) return;
  for (const p of S.plansOf().list) { const rec = (p.plan[t] ?? []).filter((e) => !e.ask), has = (g) => rec.some((e) => e.g && P.canonical(e.g, D) === P.canonical(g, D));
    for (const c of picks) { const g = old.offering.get(`${t}-${c}`)?.g ?? x_.g?.[c]; const open = (p.plan[t] ?? []).some((e) => e.ask && e.g && P.canonical(e.g, D) === P.canonical(g, D)), proof = mark[c] === 'in' && mine.includes(c); if (g && mark[c] !== 'wait' && !proof && !has(g) && !open) bad('a class without proof is neither in the record nor asked about', `${t} ${g} in ${p.name}`); if (g && mark[c] !== 'wait' && proof && !has(g) && !(!D.offering.has(`${t}-${c}`) && p.plan[t]?.some((e) => e.ask && e.crn === c)) /* canceled, so it is asked about */) bad('a class with a seat is not in the record', `${t} ${g} in ${p.name}`); }
    for (const e of rec) if (e.g && picks.length && t !== s.profile.start) { const ok = picks.some((c) => { const g = old.offering.get(`${t}-${c}`)?.g ?? x_.g?.[c]; return g && P.canonical(g, D) === P.canonical(e.g, D); }); if (!ok) bad('a class that was not on the schedule is in the record', `${t} ${e.g} in ${p.name}`); } }
  const mineNow = (S.plansOf().list.find((p) => p.id === active.id).plan[t] ?? []); s.plan = active.plan ?? {};
  for (const e of tab.N.entriesOf(s, t, old)) { if (e.custom === WAIT || (e.g && !e.live) || (e.crn && mark[e.crn] === 'wait')) continue; const y = mineNow.find((z) => (e.g ? z.g && P.canonical(z.g, D) === P.canonical(e.g, D) : z.custom === e.custom)); if (!y) { bad('own work of a term is gone when it ends', `${t} ${e.g ?? e.custom}`); continue; } for (const k of ['u', 'tag', 'gr', 'prof', 'kind']) if (e[k] !== y[k] && !(k === 'prof' && e.g && e.crn) && !(e.g && e[k] === undefined && s.plans.list.some((p) => p.plan?.[t]?.some((z) => z.crn === e.crn && z[k] === y[k]))) && !(k === 'u' && e.crn && !old.offering.get(`${t}-${e.crn}`)?.u2)) bad('a detail is gone when the term ends', `${t} ${e.g ?? e.custom} ${k}: ${e[k]} -> ${y[k]}`); }
  for (const p of S.plansOf().list) for (const e of mineNow) { if (!e.g || e.ask || !picks.length) continue; const y = (p.plan[t] ?? []).find((z) => !z.ask &&  (e.g ? z.g === e.g : z.custom === e.custom)); if (!y) bad('versions disagree about a finished term', `${t} ${e.g ?? e.custom} is missing in ${p.name}`); else for (const k of ['u', 'tag', 'gr', 'crn']) if (e[k] !== y[k]) bad('versions disagree about a finished term', `${t} ${e.g ?? e.custom} ${k}: ${e[k]} in ${active.name}, ${y[k]} in ${p.name}`); }
}
/** True after every step. */
function check(x, step, i, bad) {
  const { S, P } = x.tab, s = S.get(), D = x.D, text = S.snap(); x.seenVersions = new Set(S.plansOf().list.map((p) => p.id));
  const again = S.migrate(JSON.parse(text)), t2 = str(sortKeys({ ...clone(again), plan: 0, plans: clone(S.plansOf(again)) })), t1 = str(sortKeys({ ...clone(s), plan: 0, plans: clone(S.plansOf(s)) })); if (t1 !== t2) bad(step, i, 'reading the saved data again changes it', firstDiff(t1, t2));
  if (saved().length > 1e6) bad(step, i, 'the saved data grows large', String(saved().length));
  for (const p of S.plansOf().list) for (const [t, l] of Object.entries(p.plan)) { const seen = new Set(); for (const e of l) { if (!e.g) continue; const g = P.canonical(e.g, D); if (seen.has(g) && !(e.crn && l.filter((y) => y.g && P.canonical(y.g, D) === g).every((y, j, m) => y.crn && m.findIndex((z) => z.crn === y.crn) === j)) && !x.twice?.has(t + g)) { bad(step, i, 'a course stands twice in one term', `${t} ${g} in ${p.name}`); (x.twice ??= new Set()).add(t + g); } seen.add(g); } }
  if (new Set(S.plansOf().list.map((p) => p.id)).size < S.plansOf().list.length) bad(step, i, 'two versions have one id', '');
}
const firstDiff = (a, b) => { let i = 0; while (a[i] === b[i]) i++; return `${a.slice(Math.max(0, i - 60), i + 60)}  =>  ${b.slice(Math.max(0, i - 60), i + 60)}`; };
/** The fewest steps that still break this rule. */
export async function shrink(run, steps, rule) {
  const breaks = async (l) => (await run(l)).faults.some((f) => f.rule === rule); let l = steps, n = 2;
  while (l.length > 1) { const size = Math.ceil(l.length / n); let cut = false; for (let i = 0; i < l.length; i += size) { const less = [...l.slice(0, i), ...l.slice(i + size)]; if (await breaks(less)) { l = less; n = Math.max(2, n - 1); cut = true; break; } } if (!cut) { if (size === 1) break; n = Math.min(l.length, n * 2); } }
  return l;
}
