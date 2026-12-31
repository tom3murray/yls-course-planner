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
export function migrate(s) { const b = blank(); if (!s || typeof s !== 'object') return b; for (const k in b) if (s[k] == null || typeof s[k] !== typeof b[k]) s[k] = b[k]; s.profile = { ...b.profile, ...s.profile }; s.v = 1; return s; }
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
