// Course evaluations a student loads into their own browser. They are never published, shared or sent anywhere.
// Scores: rating, value and work are on the evaluation site's 1-5 scale; rec is a percent 0-100; n is responses (0 if unknown).
import { D as coreD } from './data.js';

const DB = 'yls-evals', STORE = 'kv', KEY = 'data';
export const MAX_BYTES = 60 * 1024 * 1024;
let data = null, cache = null, loading = null, override = null, gen = 0;

export const useData = (d) => { override = d; cache = null; }; // tests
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
export const evalsInfo = () => (data ? { loadedAt: data.loadedAt, exportedAt: data.exportedAt, source: data.source, saved: data.saved, total: data.rows.length, ...match() } : null);

// ---- validation
const num = (v, lo, hi) => {
  if (typeof v !== 'number' && typeof v !== 'string') return null;
  const s = String(v).trim(); if (!/^\d+(\.\d+)?\s*(%|\/\s*5)?$/.test(s)) return null;
  const n = parseFloat(s); return n >= lo && n <= hi ? n : null;
};
const percent = (v) => { const n = num(v, 0, 100); return n == null ? null : Math.round((String(v).includes('%') || n > 1 ? n : n * 100) * 10) / 10; };
const str = (v) => (typeof v === 'string' ? v.slice(0, 300) : '');
function row(r) {
  const crn = String(r.crn ?? '').trim(), term = String(r.term ?? '').trim();
  if (!/^\d{1,7}$/.test(crn) || !/^20\d\d0[1-3]$/.test(term)) return null;
  const o = { crn, term, rating: num(r.rating, 1, 5), rec: percent(r.rec), value: num(r.value, 1, 5), work: num(r.work, 1, 5), n: Math.round(num(r.n, 0, 5000) ?? 0), title: str(r.title), instr: str(r.instr) };
  return o.rating ?? o.rec ?? o.value ?? o.work ? o : null;
}
const bad = (msg) => Object.assign(new Error(msg), { friendly: true });
const AGAIN = 'Save the list of classes on Yale’s site again, and choose that file.';

// Turns a parsed export file into clean rows. Keeps numbers, course title and instructors only; anything else (comments, enrollment) is dropped.
export function fromExport(json) {
  if (json?.catalog) throw bad('This is the course catalog export, not the evaluations export. ' + AGAIN);
  if (!json || typeof json !== 'object' || !Array.isArray(json.index)) throw bad('This file does not look like an evaluations export. ' + AGAIN);
  const by = new Map();
  for (const r of json.index) if (r && typeof r === 'object') by.set(r.crn + '_' + r.termCode, { crn: r.crn, term: r.termCode, title: r.title, instr: r.instructors, value: r.classTime, rating: r.profRating, rec: r.pctRecommend });
  const details = json.details && typeof json.details === 'object' ? json.details : {};
  for (const [k, d] of Object.entries(details)) {
    const r = by.get(k); if (!r || !d || typeof d !== 'object') continue;
    r.n = d.responses; r.work = d.questions?.Q2;
  }
  return finish([...by.values()], str(json.exportedAt));
}
export function finish(raw, exportedAt = '') {
  const rows = raw.map(row).filter(Boolean);
  if (!rows.length) throw bad('No evaluation scores were found in this file. ' + AGAIN);
  return { rows, exportedAt };
}

// The list of classes on Yale's evaluations site, saved as a web page. Reads the columns that the list had when tools/evals-export.js was written:
// title, instructors, semester, (one more), class time, professor rating, percent recommending; and a link that holds the class number and term.
// The page is parsed without running or loading anything in it. Comments and every other text are left alone.
export function fromPage(html, parse = (t) => new DOMParser().parseFromString(t, 'text/html')) {
  const raw = [...parse(html).querySelectorAll('tr')].flatMap((tr) => {
    const m = /[?&]crn=(\d+).*?[?&]termCode=(\d+)/i.exec(tr.querySelector('a[href*="crn=" i]')?.getAttribute('href') ?? ''), td = [...tr.children].map((c) => c.textContent.trim());
    return m && td.length >= 7 ? [{ crn: m[1], term: m[2], title: td[0], instr: td[1], value: td[4], rating: td[5], rec: td[6] }] : [];
  });
  if (!raw.length) throw bad('This page has no list of classes that we can read. On Yale’s site, search first. Then save the page that lists the classes, and where your browser asks for a format, choose “Webpage, Complete”.');
  return finish(raw);
}
/** Safari's .webarchive holds the page as plain text between other data, and the parser finds the table in it. One file of any kind, or several saved pages. Pages add to what was loaded before; any other file takes the place of what is there. */
export async function importFiles(files) {
  const texts = []; for (const f of files) { if (/\.mht(ml)?$/i.test(f.name ?? '')) throw bad('This browser saved the page as a single file, which we cannot read. Save it again and choose the format “Webpage, Complete”.'); if (f.size > MAX_BYTES) throw bad('That file is too large to be a page from the evaluations site.'); texts.push(/\.(html?|webarchive)$/i.test(f.name ?? '') || f.type === 'text/html' ? await f.text() : null); }
  if (texts.every((t) => t === null)) { if (files.length > 1) throw bad('Choose one file at a time.'); return importFile(files[0]); }
  if (texts.includes(null)) throw bad('Choose only the saved pages, or only the other file.');
  await loadEvals(); const rows = new Map((data?.rows ?? []).map((r) => [r.term + r.crn, r]));
  for (const t of texts) for (const r of fromPage(t).rows) { const was = rows.get(r.term + r.crn); rows.set(r.term + r.crn, { ...r, work: r.work ?? was?.work ?? null, n: r.n || was?.n || 0 }); } // a page does not say these two
  await setEvals({ rows: [...rows.values()], exportedAt: data?.exportedAt, source: data?.source || 'saved pages' }); return evalsInfo();
}

// file: a File or Blob with a name. Resolves to evalsInfo(); rejects with a message fit to show a student.
export async function importFile(file) {
  if (!file || !file.size) throw bad('That file is empty. ' + AGAIN);
  if (file.size > MAX_BYTES) throw bad('That file is too large to be an evaluations export or the planner spreadsheet.');
  const head = new Uint8Array(await file.slice(0, 2).arrayBuffer());
  let parsed, source;
  try {
    if (head[0] === 0x50 && head[1] === 0x4b) {
      const { readPlanner } = await import('./evals-xlsx.js');
      parsed = finish(await readPlanner(await file.arrayBuffer())); source = 'planner spreadsheet';
    } else {
      let json;
      try { json = JSON.parse((await file.text()).replace(/^\uFEFF/, '')); } catch { throw bad('This file could not be read. Choose a page you saved from Yale’s evaluations site, as an .html file.'); }
      parsed = fromExport(json); source = 'export file';
    }
  } catch (e) {
    if (e.friendly) throw e;
    console.warn(e); throw bad('This file could not be read. It may be damaged or incomplete. ' + AGAIN);
  }
  await setEvals({ ...parsed, source });
  return evalsInfo();
}
export async function setEvals({ rows, exportedAt = '', source = '' }) {
  gen++; data = { v: 1, loadedAt: new Date().toISOString(), exportedAt, source, rows, saved: true }; cache = null;
  try { await idb('readwrite', (o) => o.put(data, KEY)); } catch { data.saved = false; }
  announce();
}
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
