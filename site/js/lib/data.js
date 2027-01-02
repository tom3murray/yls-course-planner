// Loads and indexes site/data. See docs/ARCHITECTURE.md for record shapes.
import { stillListing, useDates } from './dates.js';
import { coveredTerms, makeRecord } from './record.js';
import { useClass } from './degree.js';
import { clock, setClock } from './format.js';
export let D = null;
// Without a worker in between, an answer comes from the server this moment. The worker may give one that it kept (askTime() is for that).
const straight = () => { try { return !globalThis.navigator?.serviceWorker?.controller; } catch { return true; } }; // a browser that refuses all storage may refuse even the question
const j = async (f, how) => { const r = await fetch(new URL('../../data/' + f, import.meta.url), how); if (!r.ok) throw new Error(f + ' ' + r.status); setClock(Date.parse(r.headers?.get('date')), straight()); return r.json(); };
/** Asks the server itself what time it is. -> was the day wrong until now? */
export const askTime = () => fetch(new URL('../../data/next.json', import.meta.url), { method: 'HEAD', cache: 'no-store' }).then((r) => r.ok && setClock(Date.parse(r.headers.get('date')), true), () => false);
const DAY = 864e5, plural = (n, w) => `${n} ${w}${n === 1 ? '' : 's'} ago`;
/** "3 hours ago". */
export function ago(iso, now = clock()) {
  const m = Math.max(0, Math.floor((now - Date.parse(iso)) / 60000));
  if (m >= 14 * 1440) return `on ${longDate(iso)}`; // nobody counts in hundreds of days
  return m < 2 ? 'just now' : m < 60 ? plural(m, 'minute') : m < 48 * 60 ? plural(Math.floor(m / 60), 'hour') : plural(Math.floor(m / 1440), 'day');
}
const longDate = (iso) => new Date(iso).toLocaleDateString('en-US', { timeZone: 'America/New_York', month: 'long', day: 'numeric', year: 'numeric' });
/** How current the listings are, for any view. Within a day nothing needs saying. After that `text` names the last good day, and after a week `old` and `examsOld` are true: components/age.js then says so on top of the page. */
export function freshnessOf({ checkedAt: at, examsCheckedAt: examsAt = at, kept, unsaid, left }, now = clock()) {
  const days = (iso) => { const d = (now - Date.parse(iso)) / DAY; return Number.isNaN(d) ? Infinity : d; }, known = days(at) < Infinity, old = days(at) >= 7, on = known ? longDate(at) : '';
  const facts = [kept && `Since ${longDate(kept.at)} we could not read: ${kept.what.join(', ')}.`, unsaid?.length && `Not known for this term: ${unsaid.join(', ')}.`, left > 0 && `${left === 1 ? 'One class' : `${left} classes`} of this term could not be read and ${left === 1 ? 'is' : 'are'} missing here.`].filter(Boolean).join(' ') || null; // what the reader could not read, or reads no more (scripts/facts.mjs)
  return { at, examsAt, kept: facts, on, examsOn: days(examsAt) < Infinity ? longDate(examsAt) : '', old, month: days(at) >= 30, examsOld: !old && days(examsAt) >= 7, examsSince: kept?.what.includes('exam dates') ? kept.at.slice(0, 10) : days(examsAt) >= 7 ? examsAt?.slice(0, 10) : undefined, text: !known ? 'Course list check time not known' : days(at) < 1 ? `Course list checked ${ago(at, now)}` : `Course list last checked on ${on}` };
}
export function indexCore(core) {
  useDates({ ...core, rules: core.rules && { more: undefined, ...core.rules } }); useClass(null); // until the class of the student is known
  const d = { ...core, offering: new Map(), group: new Map(), prof: new Map(), byTerm: new Map(), term: new Map() };
  for (const t of core.terms) { d.term.set(t.code, t); d.byTerm.set(t.code, []); }
  for (const o of core.offerings) { o.id ??= `${o.t}-${o.crn}`; d.offering.set(o.id, o); d.byTerm.get(o.t).push(o); }
  for (const o of core.offerings) for (const n of o.was ?? []) if (!d.offering.has(`${o.t}-${n}`)) d.offering.set(`${o.t}-${n}`, o); // a class that got a new number is found by the old one
  // `id` and the `offered` lists repeat what the offerings already say, so core.json may leave them out to save bytes.
  const listed = (field) => {
    const m = new Map();
    for (const o of core.offerings) for (const k of [o[field]].flat()) { if (!m.has(k)) m.set(k, []); m.get(k).push(o.id); }
    for (const ids of m.values()) ids.sort();
    return m;
  };
  let byGroup, byProf;
  for (const g of core.groups) { d.group.set(g.id, g); g.offered ??= (byGroup ??= listed('g')).get(g.id) ?? []; g.off = g.offered.map((id) => d.offering.get(id)); }
  for (const p of core.profs) { d.prof.set(p.id, p); p.offered ??= (byProf ??= listed('prof')).get(p.name) ?? []; p.off = p.offered.map((id) => d.offering.get(id)); }
  d.named = new Map(); for (const p of core.profs) for (const [n, id] of Object.entries(p.was ?? {})) { d.named.set(n, p.name); if (!d.prof.has(id)) d.prof.set(id, p); } // a professor under an earlier spelling
  for (const g of core.groups) for (const a of g.aliases ?? []) if (!d.group.has(a)) d.group.set(a, g); // old links keep working
  d.nextTerm = d.term.get(core.next);
  d.posting ??= []; // terms the school has started to post: [{code, label, count}]. Not in `terms`, and not to plan on yet.
  d.covered = coveredTerms(d).filter((t) => t !== d.next || !stillListing(t)); for (const g of core.groups) g.record = makeRecord(g, d); // when each course ran, counted once. A term that is still being listed shows no absence yet
  Object.defineProperty(d, 'freshness', { get: () => freshnessOf(d) });
  return d;
}
/** Only the coming term, a sixth of the download: enough for the Schedule tab to open. loadAll() adds the earlier terms to the same D. */
export async function loadNext() { if (!D) { const d = indexCore(await j('next.json')); D ??= d; } return D; }
let all = null;
/** A file that a module keeps for the whole visit belongs to the list it was read with. fn reads it anew and returns what puts it in place; nothing is put in place before everything is here. */
const keepers = new Set(); export const onNewList = (fn) => { keepers.add(fn); };
/** Every term. again: read the list anew, into a new D, and with it every file that is kept (onNewList), so that the page is as one that was opened now. */
export function loadAll(again) {
  if (all && !again) return all;
  const mine = Promise.all([j('core.json'), ...(again ? [...keepers].map((f) => f()) : [])]).then(([core, ...place]) => { if (all !== mine) return all ?? D; for (const put of place) put?.(); const d = indexCore(core); return (D = D && !again ? Object.assign(D, d) : d); }) // a newer request was made meanwhile: its list is the one to show
    .catch((e) => { if (all === mine) all = null; throw e; });
  return (all = mine);
}
const descs = new Map(), got = new Map();
/** The descriptions of a term that are here already, {crn: html}, or undefined. */
export const descNow = (term) => got.get(term);
// Mostly read ahead of need, and large: it lets everything else pass.
export const loadDesc = (term) => { if (!descs.has(term)) descs.set(term, j(`desc-${term}.json`, { priority: 'low' }).then((m) => { got.set(term, m); return m; }).catch((e) => { descs.delete(term); throw e; })); return descs.get(term); };
onNewList(async () => { const l = await Promise.all([...got.keys()].map(async (t) => [t, await j(`desc-${t}.json`)])); return () => { descs.clear(); got.clear(); for (const [t, m] of l) { got.set(t, m); descs.set(t, Promise.resolve(m)); } }; });
export const loadJSON = (f) => j(f);
