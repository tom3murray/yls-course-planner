// Share links, device transfer and backup validation. Payload: '1' + base64url(deflate-raw(JSON)), or '0' + base64url(JSON).
// Share links carry a schedule, or a plan with what the degree checklist needs (transfer, joint degree, terms away, earlier credit). A plan also carries the list "Want to take", in order, with the semester of each course. Notes, bids and evaluations are never read here.
// Links and files are kept for years. Every kind that was ever made must open for ever (tests/unit/oldlinks.test.mjs), so a field is only ever added, at the end and optional. What an older page could not read gets a new first digit, letter or FORMAT, and is then called newer, never damaged.
import { cleanCredit, migrate } from './store.js';

// All of these are far above anything real. They only stop a file or a link that was made to fill the memory or the storage, or to keep the browser busy.
const MAX_TEXT = 2e7, MAX_LINK_TEXT = 1e6, MAX_SHARE = 60000, MAX_BACKUP = 150000, MAX_CLASSES = 200, MAX_ROWS = 100, MAX_TERMS = 40, MAX_ROOM = 300, MAX_LISTS = 60; // LINK_TEXT: a link unpacked. ROWS: of one term. ROOM: "Want to take". LISTS: schedules of a term, versions of the plan
const isObj = (x) => !!x && typeof x === 'object' && !Array.isArray(x);
const moment = (x) => Number.isFinite(x) && x > 1.7e12 && x < 4.1e12; // when a copy was last changed. A link or file from before January 2027 does not say. Never compared with this device's clock, which may be the one that is wrong
const term = (x) => typeof x === 'string' && /^20\d\d0[1-3]$/.test(x);
const crn = (x) => typeof x === 'string' && /^\d{3,12}$/.test(x);
const gid = (x) => typeof x === 'string' && /^[\w.&-]{1,160}$/.test(x) && !BAD.has(x);
const str = (x, n) => (typeof x === 'string' ? x.slice(0, n) : '');
const BAD = new Set(['__proto__', 'constructor', 'prototype', 'toString', 'valueOf']); // the last two: a page would stop on reading such a value as text
const KINDS = ['class', 'research', 'reading', 'group', 'student', 'outside', 'field', 'language', 'visit'];
const TAGS = ['saw', 'sp', 'pr', 'exp'];

function entry(e, own) { // own: the student's own backup, kept whole. Else for someone else: what they are to see and nothing more
  if (!isObj(e)) return null; if (own) return mine(e); if (e.ask) return null; // `ask`: planned for a term that has begun, and not said to be taken. In a link it stands apart (asked), because an older page would show it as taken
  const out = {};
  if (gid(e.g)) out.g = e.g;
  if (crn(e.crn)) out.crn = e.crn;
  if (Number.isFinite(e.u) && e.u > 0 && e.u <= 99) out.u = e.u;
  if (TAGS.includes(e.tag)) out.tag = e.tag;
  if (['g', 'cf'].includes(e.gr)) out.gr = e.gr;
  if (KINDS.includes(e.kind)) out.kind = e.kind;
  if (str(e.custom, 120).trim()) out.custom = str(e.custom, 120);
  if (str(e.prof, 80).trim()) out.prof = str(e.prof, 80);
  return out.g || out.custom ? out : null;
}
const KNOWN = { g: (x) => x === null || (typeof x === 'string' && !BAD.has(x)), crn, u: (x) => x === null || (Number.isFinite(x) && x >= 0 && x <= 99), custom: (x) => typeof x === 'string', prof: (x) => typeof x === 'string', tag: (x) => /^\w{1,20}$/.test(x), gr: (x) => /^\w{1,20}$/.test(x), kind: (x) => /^\w{1,20}$/.test(x) };
/** An entry of the student's own copy: whole, also with fields and words of a later version. Only a known field of the wrong type goes. */
const mine = (e) => { const out = Object.fromEntries(Object.entries(e).filter(([k, v]) => !Object.hasOwn(KNOWN, k) || ((typeof v !== 'object' || v === null) && KNOWN[k](v)))); return out.g || (out.custom ?? '').trim() ? out : null; };
const want = (e) => { const x = entry(e); return x && ['fall', 'spring', 'either'].includes(e.season) ? { ...x, season: e.season } : x; }; // a course without a year
export function cleanPlan(plan, own) {
  const out = {};
  for (const [t, list] of Object.entries(isObj(plan) ? plan : {}).filter(([t]) => term(t)).slice(-MAX_TERMS)) {
    if (!Array.isArray(list)) continue;
    const l = list.slice(0, MAX_ROWS).map((e) => entry(e, own)).filter(Boolean);
    if (l.length || own) out[t] = l;
  }
  return out;
}

const asked = (plan) => cleanPlan(Object.fromEntries(Object.entries(isObj(plan) ? plan : {}).map(([t, l]) => [t, Array.isArray(l) ? l.filter((e) => e?.ask).map(({ ask, ...e }) => e) : []])));

// What the checklist needs besides the courses. Nothing else of the profile is read. undefined when there is nothing to say.
const CREDIT = ['units', 'exp', 'graded', 'crim', 'pr', 'saw', 'sp', 'ccc', 'asOf'];
function facts(p) {
  const out = {}, c = Object.fromEntries(Object.entries(cleanCredit(p?.credit)).filter(([k]) => CREDIT.includes(k))), away = Array.isArray(p?.away) ? p.away.filter(term).slice(0, 20) : [];
  if (p?.transfer === true) out.transfer = true; if (p?.joint === true) out.joint = true; if (away.length) out.away = away; if (Object.keys(c).length) out.credit = c;
  return Object.keys(out).length ? out : undefined;
}
// compact array form <-> object form
const row = (e) => { const a = [e.g ?? 0, e.crn ?? 0, e.u ?? 0, e.tag ?? 0, e.custom ?? 0, e.kind ?? 0, e.prof ?? 0, e.gr ?? 0]; while (a.at(-1) === 0) a.pop(); return a; };
const unrow = (l) => (Array.isArray(l) ? l.map((e) => (Array.isArray(e) ? { g: e[0], crn: e[1], u: e[2], tag: e[3], custom: e[4], kind: e[5], prof: e[6], gr: e[7] } : null)) : null);
const by = (x) => str(x, 200).replace(/[\s\p{C}]+/gu, ' ').trim().slice(0, 40).trim(); // whose it is, if the sender said so. It stands in the link and nowhere else
// How many units the sender takes a class for, where the catalog gives a range: {crn: units}. A link without it is from before, or has nothing to say.
const chosen = (u, crns) => { const l = isObj(u) ? Object.entries(u).filter(([c, n]) => crns.includes(c) && Number.isFinite(n) && n > 0 && n <= 30) : []; return l.length ? Object.fromEntries(l) : undefined; };
const written = (l, crns) => (Array.isArray(l) ? crns.filter((c) => l.includes(c)) : []); // the classes the sender takes with the paper in place of the exam
const day = (x) => typeof x === 'string' && /^20\d\d-[01]\d-[0-3]\d$/.test(x) && !Number.isNaN(Date.parse(x)); // when the link was made. One from before January 2027 does not say
// Which course each class of a schedule is, so that the link can still name it once its semester has left the catalog, and never shows another class under the same number: {crn: group id}. A link without it is from before.
const named = (l, crns) => { const x = isObj(l) ? Object.entries(l).filter(([c, g]) => crns.includes(c) && gid(g)) : []; return x.length ? Object.fromEntries(x) : undefined; };
function pack(o) {
  if (o.kind === 'schedule') { const p = written(o.paper, o.crns), ids = named(o.ids, o.crns), a = ['s', o.term, o.crns, o.name ?? '', by(o.by), chosen(o.units, o.crns) ?? 0, p.length ? p : 0, day(o.on) ? o.on : 0, ids ? o.crns.map((c) => ids[c] ?? 0) : 0]; while (a.length > 4 && !a.at(-1)) a.pop(); return a; }
  if (o.kind === 'plan' && term(o.next)) { const a = pack({ ...o, next: 0 }); for (const x of ['', 0, 0, '', 0, 0].slice(a.length - 4)) a.push(x); return [...a, o.next]; } // the coming term when the link was made: what it has for an earlier one and does not ask about was taken
  const rows = (plan) => Object.fromEntries(Object.entries(plan).map(([t, l]) => [t, l.map(row)])), open = o.kind === 'plan' ? rows(asked(o.plan)) : {};
  if (Object.keys(open).length) { const a = pack({ ...o, plan: cleanPlan(o.plan) }); for (const x of ['', 0, 0, '', 0].slice(a.length - 4)) a.push(x); return [...a, open]; }
  if (o.kind === 'plan' && day(o.on)) { const a = pack({ ...o, on: '' }); for (const x of ['', 0, 0, ''].slice(a.length - 4)) a.push(x); return [...a, o.on]; }
  if (o.kind === 'plan' && by(o.by)) { const a = pack({ ...o, by: '' }); for (const x of ['', 0, 0].slice(a.length - 4)) a.push(x); return [...a, by(o.by)]; }
  if (o.kind === 'plan') return ['p', o.start ?? 0, o.grad ?? 0, rows(cleanPlan(o.plan)), ...(o.room?.length ? [o.name ?? '', facts(o.profile) ?? 0, o.room.map(want).filter(Boolean).map((e) => [...Object.assign(Array(7).fill(0), row({ ...e, gr: null })), e.season ?? 0, ...(e.gr ? [e.gr] : [])])] : facts(o.profile) ? [o.name ?? '', facts(o.profile)] : o.name ? [o.name] : [])];
  if (o.kind === 'backup') return ['b', o.state, FORMAT, ...(o.at ? [o.at] : [])];
  throw new Error('Unknown kind of link');
}
function unpack(a) {
  if (!Array.isArray(a)) return null;
  if (a[0] === 's') {
    if (!term(a[1]) || !Array.isArray(a[2]) || !a[2].length || a[2].length > MAX_CLASSES || !a[2].every(crn)) return null;
    const ids = Array.isArray(a[8]) && named(Object.fromEntries(a[2].map((c, i) => [c, a[8][i]])), a[2]);
    return { kind: 'schedule', term: a[1], crns: [...new Set(a[2])], name: str(a[3], 40), ...(by(a[4]) && { by: by(a[4]) }), ...(chosen(a[5], a[2]) && { units: chosen(a[5], a[2]) }), ...(written(a[6], a[2]).length && { paper: written(a[6], a[2]) }), ...(day(a[7]) && { on: a[7] }), ...(ids && { ids }) };
  }
  if (a[0] === 'p') {
    if (!isObj(a[3])) return null;
    const raw = Object.fromEntries(Object.entries(a[3]).map(([t, l]) => [t, unrow(l)]));
    const plan = cleanPlan(raw), open = isObj(a[9]) ? cleanPlan(Object.fromEntries(Object.entries(a[9]).map(([t, l]) => [t, unrow(l)]))) : {}; for (const t in open) plan[t] = [...(plan[t] ?? []), ...open[t].map((e) => ({ ...e, ask: 1 }))];
    const room = (Array.isArray(a[6]) ? a[6].slice(0, MAX_ROOM) : []).map((x) => Array.isArray(x) && want({ ...unrow([x])[0], season: x[7], gr: x[8] })).filter(Boolean);
    return Object.keys(plan).length || room.length ? { kind: 'plan', start: term(a[1]) ? a[1] : null, grad: term(a[2]) ? a[2] : null, plan, ...(str(a[4], 40) && { name: str(a[4], 40) }), ...(isObj(a[5]) && facts(a[5]) && { profile: facts(a[5]) }), ...(room.length && { room }), ...(by(a[7]) && { by: by(a[7]) }), ...(day(a[8]) && { on: a[8] }), ...(term(a[10]) && { next: a[10] }) } : null;
  }
  if (a[0] === 'b') { if (later(a[1], a[2])) return NEWER; const state = sanitizeState(a[1], !a[2]); return state && { kind: 'backup', state, ...(moment(a[3]) && { at: a[3] }) }; }
  return /^[a-z]$/.test(a[0]) ? NEWER : null;
}

const b64 = (bytes) => { let s = ''; for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode(...bytes.subarray(i, i + 0x8000)); return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, ''); };
const unb64 = (s) => Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0));
async function pipe(bytes, stream, limit) {
  const reader = new Blob([bytes]).stream().pipeThrough(stream).getReader();
  const parts = []; let n = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    if ((n += value.length) > limit) { reader.cancel().catch(() => {}); throw new Error('too large'); }
    parts.push(value);
  }
  return new Uint8Array(await new Blob(parts).arrayBuffer());
}
export async function encodeShare(obj) {
  const bytes = new TextEncoder().encode(JSON.stringify(pack(obj)));
  try {
    const small = await pipe(bytes, new CompressionStream('deflate-raw'), MAX_TEXT);
    if (small.length < bytes.length) return '1' + b64(small);
  } catch { /* no CompressionStream: send it uncompressed */ }
  return '0' + b64(bytes);
}
// Made by a later version of this site, in a way that this one cannot read. Nobody is to be told that it is damaged.
const NEWER = { kind: 'newer' }, later = (state, format) => state?.v > 1 || format > FORMAT;
/** A browser that cannot unpack, or not this kind, does it in plain JavaScript. */
const unzip = async (bytes) => { try { return await pipe(bytes, new DecompressionStream('deflate-raw'), MAX_LINK_TEXT); } catch { return (await import('./inflate.js')).inflate(bytes, MAX_LINK_TEXT); } };
// -> object, {kind: 'newer'}, or null for anything damaged, oversized or unrecognised.
export async function decodeShare(s) { // a "_" or "-" that stood around the link looks like a part of it
  let x = await decodeOne(s); for (let i = 0; i < 2 && !x && /[-_][^\w-]*$/.test(s); i++) x = await decodeOne(s = s.replace(/[-_][^\w-]*$/, '')); return x;
}
async function decodeOne(s) {
  try {
    s = typeof s === 'string' && s.replace(/(%3E|[^\w-])+$/i, ''); // what a mail program or a sentence put behind the link
    if (!s || s.length > MAX_BACKUP || !/^\d[\w-]+$/.test(s)) return null;
    if (s[0] > '1') return NEWER;
    let bytes = unb64(s.slice(1));
    if (s[0] === '1') bytes = await unzip(bytes);
    const a = JSON.parse(new TextDecoder().decode(bytes));
    if (a?.[0] !== 'b' && s.length > MAX_SHARE) return null;
    return unpack(a);
  } catch { return null; }
}

// Anything that is plain JSON, whatever version wrote it: no prototype keys, no endless depth, and nothing else left out.
function plain(x, depth = 0) {
  if (x === null || typeof x === 'boolean' || typeof x === 'string') return x;
  if (typeof x === 'number') return Number.isFinite(x) ? x : null;
  if (depth > 30 || typeof x !== 'object') return null;
  if (Array.isArray(x)) return x.map((v) => plain(v, depth + 1));
  return Object.fromEntries(Object.entries(x).filter(([k]) => !BAD.has(k)).map(([k, v]) => [k, plain(v, depth + 1)]));
}
// Turns untrusted JSON into a safe state object, or null if it is not planner data at all. What is saved here is repaired the same way (migrate in store.js). A file from elsewhere is also checked where the pages take a type for granted.
export function sanitizeState(s, old) { // old: made before backups kept `live`
  if (!isObj(s) || s.v !== 1) return null;
  if (Array.isArray(s.plans?.list) && s.plans.list.length > MAX_LISTS) return null; // nobody has: made to keep the browser busy
  const x = plain(s), crns = (l) => (Array.isArray(l) ? l.filter(crn).slice(0, MAX_ROWS) : undefined), set = (o, k, v) => { if (k in o) v === undefined ? delete o[k] : (o[k] = v); };
  for (const k of ['interest', 'notes']) for (const g of Object.keys(isObj(x[k]) ? x[k] : {})) if (!g.trim()) delete x[k][g];
  for (const t of Object.values(isObj(x.sched) ? x.sched : {})) for (const l of Array.isArray(t?.list) ? (t.list = t.list.slice(0, MAX_LISTS)) : []) if (isObj(l)) { if (Array.isArray(l.picks)) l.picks = l.picks.slice(0, MAX_ROWS); set(l, 'out', crns(l.out)); set(l, 'paper', crns(l.paper)); set(l, 'backup', isObj(l.backup) ? Object.fromEntries(Object.entries(l.backup).filter(([a, b]) => crn(a) && crn(b))) : undefined); }
  for (const b of Object.values(isObj(x.bids) ? x.bids : {})) if (isObj(b)) for (const k of ['order', 'done', 'skip', 'status', 'swap']) set(b, k, isObj(b[k]) ? b[k] : undefined);
  if (isObj(x.profile)) set(x.profile, 'solo', isObj(x.profile.solo) && term(x.profile.solo.grad) ? { ...x.profile.solo, away: (Array.isArray(x.profile.solo.away) ? x.profile.solo.away : []).filter(term), ...(x.profile.solo.visits && { visits: [x.profile.solo.visits].flat().filter(term) }) } : undefined);
  for (const w of [x.prefs, ...(Array.isArray(x.plans?.list) ? x.plans.list.map((p) => p?.want) : [])]) if (Array.isArray(w?.room)) w.room = w.room.slice(0, MAX_ROOM);
  if (isObj(x.plan)) x.plan = cleanPlan(x.plan, true); if (Array.isArray(x.plans?.list)) for (const p of x.plans.list) if (isObj(p?.plan)) p.plan = cleanPlan(p.plan, true);
  const out = migrate(x);
  // The last term with a schedule was next semester then. A section in its plan had been on the schedule, so it counts only if it still is.
  const next = old && Object.keys(out.sched).filter((t) => out.sched[t].list.some((l) => l.picks.length)).sort().at(-1);
  if (next) for (const p of out.plans.list) for (const e of p.plan[next] ?? []) if (e.crn) e.live = 1;
  return out;
}
/** A term a student here can have anything in. Nobody plans more than ten years ahead. next: the coming one. */
export const inReach = (t, next) => t >= '200001' && t <= `${+next.slice(0, 4) + 10}03`;
export const BACKUP_APP = 'yls-course-planner', FORMAT = 2;
export const makeBackup = (state, now = new Date(), at = 0) => JSON.stringify({ app: BACKUP_APP, format: FORMAT, saved: now.toISOString(), ...(at && { changed: at }), state }, null, 1);
/** -> {state, saved, at?}, {newer: true}, or null for what is no backup of this site. */
export function readBackup(text) {
  try {
    if (typeof text !== 'string' || text.length > MAX_TEXT) return null;
    const j = JSON.parse(text);
    if (j?.app !== BACKUP_APP) return null;
    if (later(j.state, j.format)) return { newer: true };
    const state = sanitizeState(j.state, !j.format);
    return state && { saved: str(j.saved, 30), state, ...(moment(j.changed) && { at: j.changed }) };
  } catch { return null; }
}
