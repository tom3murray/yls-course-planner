// Course evaluations that a student loaded into their own browser while this site had an import, until January 2027. They still show, and can be deleted. They are never published, shared or sent anywhere.
// Scores: rating, value and work are on the evaluation site's 1-5 scale; rec is a percent 0-100; n is responses (0 if unknown).
import { D as coreD } from './data.js';

const DB = 'yls-evals', STORE = 'kv', KEY = 'data';
let data = null, cache = null, loading = null, override = null, gen = 0;

export const useData = (d, rows) => { override = d; cache = null; if (rows) data = { v: 1, rows }; }; // tests
const announce = () => { if (typeof window !== 'undefined') window.dispatchEvent(new CustomEvent('evals-changed')); };

// ---- storage (IndexedDB; memory only if the browser refuses)
function idb(mode, fn) {
  return new Promise((res, rej) => {
    if (typeof indexedDB === 'undefined') return rej(new Error('no storage'));
    const open = indexedDB.open(DB, 1);
    open.onupgradeneeded = () => open.result.createObjectStore(STORE);
    open.onerror = () => rej(open.error);
    open.onsuccess = () => {
      const db = open.result, tx = db.transaction(STORE, mode), r = fn(tx.objectStore(STORE));
      tx.oncomplete = () => { db.close(); res(r.result); };
      tx.onerror = tx.onabort = () => { db.close(); rej(tx.error); };
    };
  });
}
export function loadEvals() {
  return (loading ??= (async () => {
    const at = gen;
    try {
      const s = await idb('readonly', (o) => o.get(KEY));
      if (at === gen && s?.v === 1 && Array.isArray(s.rows)) { data = s; cache = null; announce(); }
    } catch {}
    return !!data;
  })());
}
export const evalsLoaded = () => !!data;
export const evalsInfo = () => (data ? { total: data.rows.length, ...match() } : null);

// ---- what is stored: {rows: [{crn, term, rating, rec, value, work, n, title, instr}]}. Nothing adds to it any more.
export async function removeEvals() {
  gen++; data = null; cache = null;
  try { await idb('readwrite', (o) => o.delete(KEY)); } catch {}
  announce();
}

// ---- matching to the catalog
const norm = (s) => s.toLowerCase().normalize('NFD').replace(/[^a-z0-9]+/g, ' ').trim();
function index() {
  const D = override ?? coreD;
  if (!data || !D) return null;
  if (cache?.D === D && cache.data === data) return cache;
  const c = { D, data, byId: new Map(), byProf: new Map(), byPair: new Map(), profId: new Map(), matched: 0, older: 0 };
  for (const p of D.profs) c.profId.set(p.name, p.id);
  const add = (map, k, r) => { const l = map.get(k); l ? l.push(r) : map.set(k, [r]); };
  const titles = new Map(); for (const g of D.group.values()) titles.set(norm(g.title), g);
  for (const r of data.rows) {
    const o = D.offering.get(r.term + '-' + r.crn);
    let g, names;
    if (o) { c.byId.set(o.id, r); c.matched++; g = D.group.get(o.g); names = o.prof; }
    else {
      // Terms older than the catalog: same course title and a professor known to teach it.
      g = titles.get(norm(r.title)); if (!g) continue;
      const who = ' ' + norm(r.instr) + ' ';
      names = [...new Set(g.off.flatMap((x) => x.prof))].filter((n) => who.includes(' ' + norm(n).split(' ').at(-1) + ' '));
      if (!names.length) continue;
      c.older++;
    }
    for (const name of names) { const p = c.profId.get(name); if (!p) continue; add(c.byProf, p, r); if (g) add(c.byPair, p + '|' + g.id, r); }
  }
  return (cache = c);
}
const match = () => { const c = index(); return { matched: c?.matched ?? 0, older: c?.older ?? 0 }; };

// Response-weighted average; a row with an unknown response count weighs 1.
export function average(rows) {
  if (!rows?.length) return null;
  const mean = (k) => { let s = 0, w = 0; for (const r of rows) if (r[k] != null) { const x = r.n || 1; s += r[k] * x; w += x; } return w ? s / w : null; };
  return { rating: mean('rating'), rec: mean('rec'), work: mean('work'), value: mean('value'), n: rows.reduce((a, r) => a + r.n, 0), terms: new Set(rows.map((r) => r.term)).size };
}
export const evalFor = (o) => { const r = o && index()?.byId.get(o.id); return r ? { rating: r.rating, rec: r.rec, work: r.work, value: r.value, n: r.n } : null; };
export const evalForProfCourse = (profId, gid) => average(index()?.byPair.get(profId + '|' + gid));
export const evalForProf = (profId) => average(index()?.byProf.get(profId));
export const profIdOf = (name) => index()?.profId.get(name) ?? null;
