// Undo on My plan: the button beside its title. It offers the last change made on this page for as long as the site stays open, also after
// a visit to another page and after a reload, and whether or not a message offered it. Each version of the plan has its own.
// A change that something else has since built on or overtaken is no longer offered, because taking it back would do something else.
import { undoSteps } from './dom.js';
import { SILENT, lastChange, plansOf, putBack, settledSince, snap, subscribe, takeBack } from './store.js';
import { termLabel } from './format.js';
import { entriesOf } from './nextterm.js';
import * as P from './planops.js';

export const KEY = 'yls-planner.undo', KEEP = 8;
// The same text for the same state, whatever the order of its keys. What is empty counts as absent.
const canon = (x) => JSON.stringify(x, (k, v) => (Array.isArray(v) ? (v.length ? v : undefined) : v && typeof v === 'object' ? Object.fromEntries(Object.entries(v).filter(([, y]) => !(Array.isArray(y) && !y.length) && !(y && typeof y === 'object' && !Object.keys(y).length)).sort(([a], [b]) => (a < b ? -1 : 1))) : v));
/** The state without one change, or null when that cannot be done cleanly any more. step: {was, now}, two texts of snap(). */
export function without(step, cur) {
  const was = JSON.parse(step.was), now = JSON.parse(step.now); if (settledSince(was, now, cur).length) return null;
  const out = takeBack(was, now, cur); // taken back and done again, it must lead to where we are
  return canon(out) !== canon(cur) && canon(takeBack(now, was, out)) === canon(cur) ? out : null;
}
/** The steps that can still be taken back one after the other, the newest last. */
export function standing(steps, cur) { const out = []; for (const x of [...steps].reverse()) { const y = without(x, cur); if (y) { out.unshift(x); cur = y; } } return out; }

/** A change in words: "Added Evidence to Fall 2027". was, now: texts of snap(). */
export function wordsFor(was, now, D) {
  const spots = (text) => { const x = JSON.parse(text), s = { ...x, plan: x.plans.list[x.plans.active].plan }, m = new Map(), put = (e, at) => m.set(P.clinicName(P.titleOf(e, D)), { at, e: JSON.stringify(e) });
    for (const e of P.roomOf(s, D)) put(e, P.ROOM); for (const t of new Set([D.next, ...Object.keys(s.plan)])) for (const e of entriesOf(s, t, D)) put(e, termLabel(t)); return m; };
  const a = spots(was), b = spots(now), more = [...b.keys()].filter((k) => !a.has(k)), less = [...a.keys()].filter((k) => !b.has(k)), moved = [...b.keys()].filter((k) => a.has(k) && a.get(k).at !== b.get(k).at), edited = [...b.keys()].filter((k) => a.has(k) && !moved.includes(k) && a.get(k).e !== b.get(k).e);
  const one = (l, f) => (l.length === 1 ? f(l[0]) : `${f('').split(' ')[0]} ${l.length} courses`), at = (m, k) => m.get(k)?.at;
  return less.length && more.length ? 'Your last change' : more.length ? one(more, (k) => `Added ${k} to ${at(b, k)}`) : less.length ? one(less, (k) => `Removed ${k} from ${at(a, k)}`) : moved.length ? one(moved, (k) => `Moved ${k} to ${at(b, k)}`) : edited.length ? one(edited, (k) => `Changed ${k}`) : 'Your last change';
}

const read = () => { try { const x = JSON.parse(sessionStorage.getItem(KEY)); return x && typeof x === 'object' ? x : {}; } catch { return {}; } };
/** A change made on another page, which My plan then offers to take back. undo: what update() returned. */
export function noteUndo(what, { was, now } = {}) { if (was && now) try { const x = read(), p = plansOf(), id = p.list[p.active].id; x[id] = [...(x[id] ?? []), { what, was, now }].slice(-KEEP); sessionStorage.setItem(KEY, JSON.stringify(x)); } catch { /* no room: the message offers it */ } }
/** While My plan is open. Returns what ends it. */
export function keepUndo(D) {
  const kept = read(), idNow = () => { const p = plansOf(); return p.list[p.active].id; }, here = () => /^#\/plan\b/.test(location.hash);
  let id = idNow(), before = [];
  const step = (x, back) => { const f = () => { undoSteps(undoSteps().filter((y) => y !== f)); back ? back() : putBack(x.was, x.now, 'plan'); undoSteps(undoSteps()); }; return Object.assign(f, { what: x.what, of: [x], quiet: back ?? true }); };
  const load = () => undoSteps(standing(kept[id] ?? [], JSON.parse(snap())).map((x) => step(x)));
  const save = () => {
    if (!here()) return; const l = undoSteps(), top = l.at(-1);
    if (top && !top.quiet && l.some((x) => top.of.includes(x.quiet))) return undoSteps(l.filter((x) => !top.of.includes(x.quiet))); // a message now speaks for it
    before = kept[id] ?? []; kept[id] = l.map((x) => ({ what: x.what, was: x.of[0]?.was, now: x.of.at(-1)?.now })).filter((x) => x.was && x.now).slice(-KEEP);
    try { sessionStorage.setItem(KEY, JSON.stringify(kept)); } catch { try { sessionStorage.removeItem(KEY); } catch {} } // no room: it lasts until the page is left
  };
  const heard = (_, what) => {
    if (!here()) return;
    if (what === 'other tab') kept[id] = before; // dom.js has just dropped them all
    if (idNow() !== id || what === 'other tab') { id = idNow(); return void load(); }
    if (SILENT.includes(what)) return void undoSteps(undoSteps());
    if (/^undo/.test(what)) return void queueMicrotask(() => { // what was taken back some other way, such as in a window, is not offered again
      const l = undoSteps(), at = (x) => ({ x, was: x.of[0]?.was, now: x.of.at(-1)?.now }), ok = here() && l.every((x) => at(x).was) ? standing(l.map(at), JSON.parse(snap())).map((y) => y.x) : l; if (ok.length < l.length) undoSteps(ok); });
    const back = lastChange(); if (!back) return;
    queueMicrotask(() => { if (here() && lastChange() === back && !undoSteps().some((x) => x.of.includes(back))) undoSteps([...undoSteps().slice(-19), step({ what: wordsFor(back.was, back.now, D), was: back.was, now: back.now }, back)]); }); // no message offered to take it back
  };
  addEventListener('undo-noted', save); const off = subscribe(heard); load();
  return () => { off(); removeEventListener('undo-noted', save); };
}
