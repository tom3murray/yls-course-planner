// The student's own data. Lives only in this browser (localStorage). Every change goes through update().
import { nextTermCode } from './format.js';
export const KEY = 'yls-planner.v1';
export const blank = () => ({
  v: 1,
  profile: { start: null, grad: null, joint: false },  // term codes; null until the student says
  interest: {},   // groupId -> 'must' | 'want' | 'maybe' | 'no'
  notes: {},      // groupId -> text
  sched: {},      // termCode -> { active: 0, list: [{ name: 'A', picks: [crn...] }, B, C] }
  bids: {},       // termCode -> { crn: rank or category data } (owned by views/bid.js)
  plan: {},       // termCode -> [{ g: groupId, crn?, u?: units, tag?: 'saw'|'sp'|'pr'|'exp', custom?: title }]
  prefs: {},      // free-form per-view preferences, keyed by view name
});
let mem = null; const subs = new Set(); const hist = [];
const read = () => { try { return localStorage.getItem(KEY); } catch { return null; } };
const isObj = (x) => !!x && typeof x === 'object' && !Array.isArray(x);
const keep = (o, ok) => Object.fromEntries(Object.entries(isObj(o) ? o : {}).filter(([k, v]) => k !== '__proto__' && ok(v, k)));
const isTerm = (t) => /^\d{4}0[123]$/.test(t);
// Repairs whatever is in storage (old versions, half-written or hand-edited data) without throwing away what is still good.
export function migrate(s) {
  const b = blank(); if (!isObj(s)) return b;
  const p = isObj(s.profile) ? s.profile : {};
  b.profile = { ...p, start: isTerm(p.start) ? p.start : null, grad: isTerm(p.grad) ? p.grad : null, joint: !!p.joint };
  if (b.profile.start && b.profile.grad && b.profile.grad < b.profile.start) b.profile.grad = null;
  b.interest = keep(s.interest, (v) => ['must', 'want', 'maybe', 'no'].includes(v));
  b.notes = keep(s.notes, (v) => typeof v === 'string');
  for (const [t, x] of Object.entries(keep(s.sched, (v, k) => isObj(v) && isTerm(k)))) {
    const list = (Array.isArray(x.list) ? x.list : []).filter(isObj).slice(0, 3).map((l, i) => ({ ...l, name: typeof l.name === 'string' && l.name ? l.name.slice(0, 40) : 'ABC'[i], picks: [...new Set((Array.isArray(l.picks) ? l.picks : []).map(String))].filter((c) => /^\d{4,6}$/.test(c)) }));
    while (list.length < 3) list.push({ name: 'ABC'[list.length], picks: [] });
    b.sched[t] = { ...x, active: [0, 1, 2].includes(x.active) ? x.active : 0, list };
  }
  b.bids = keep(s.bids, (v, k) => isObj(v) && isTerm(k));
  for (const [t, l] of Object.entries(keep(s.plan, (v, k) => Array.isArray(v) && isTerm(k)))) b.plan[t] = l.filter((e) => isObj(e) && (typeof e.g === 'string' || typeof e.custom === 'string'));
  b.prefs = keep(s.prefs, (v) => v != null);
  return b;
}
// The registrar sometimes renames a course. Saved picks follow it to the new id.
export function applyAliases(D) {
  const m = new Map(); for (const g of D.groups) for (const a of g.aliases ?? []) if (!D.group.has(a)) m.set(a, g.id);
  if (!m.size) return; const s = get();
  if (![...Object.keys(s.interest), ...Object.keys(s.notes), ...Object.values(s.plan).flat().map((e) => e.g)].some((g) => m.has(g))) return;
  update('renamed courses', (st) => {
    for (const k of ['interest', 'notes']) for (const [old, now] of m) if (old in st[k]) { st[k][now] ??= st[k][old]; delete st[k][old]; }
    for (const l of Object.values(st.plan)) for (const e of l) if (m.has(e.g)) e.g = m.get(e.g);
  });
}
export const get = () => { if (!mem) { let s = null; try { s = JSON.parse(read()); } catch {} mem = migrate(s); } return mem; };
// update('what changed', (s) => { mutate s }). Returns an undo function. Views re-render through subscribe().
export function update(what, fn) {
  const before = JSON.stringify(get()); fn(mem); const after = JSON.stringify(mem);
  if (before === after) return () => {};
  hist.push(before); if (hist.length > 50) hist.shift();
  try { localStorage.setItem(KEY, after); } catch { dispatchEvent(new CustomEvent('store-full')); }
  emit(what); return () => restore(before, 'undo ' + what);
}
const restore = (json, what) => { mem = migrate(JSON.parse(json)); try { localStorage.setItem(KEY, JSON.stringify(mem)); } catch {} emit(what); };
export const undo = () => { const b = hist.pop(); if (b) restore(b, 'undo'); return !!b; };
export const replaceAll = (state) => { const before = JSON.stringify(get()); restore(JSON.stringify(state), 'import'); return () => restore(before, 'undo import'); };
const emit = (what) => { for (const f of [...subs]) f(mem, what); };
export const subscribe = (fn) => { subs.add(fn); return () => subs.delete(fn); };
if (typeof addEventListener === 'function' && typeof document !== 'undefined') addEventListener('storage', (e) => { if (e.key === KEY) { mem = null; emit('other tab'); } });
// ---- shared selectors and actions
export const schedOf = (term, s = get()) => s.sched[term] ?? { active: 0, list: ['A', 'B', 'C'].map((name) => ({ name, picks: [] })) };
export const picksOf = (term, i, s = get()) => { const x = schedOf(term, s); return x.list[i ?? x.active]?.picks ?? []; };
export const togglePick = (term, crn, i) => update('schedule', (s) => { const x = (s.sched[term] ??= schedOf(term, s)); const l = x.list[i ?? x.active].picks; const k = l.indexOf(crn); k < 0 ? l.push(crn) : l.splice(k, 1); });
export const setActive = (term, i) => update('schedule', (s) => { (s.sched[term] ??= schedOf(term, s)).active = i; });
export const setInterest = (g, v) => update('interest', (s) => { v ? (s.interest[g] = v) : delete s.interest[g]; });
export const setNote = (g, t) => update('note', (s) => { t.trim() ? (s.notes[g] = t) : delete s.notes[g]; });
export const termsOf = (s = get()) => { const { start, grad } = s.profile; if (!start) return []; const out = [start]; while (out.length < 12 && out.at(-1) !== grad && (grad || out.length < 6)) out.push(nextTermCode(out.at(-1))); return out; };
