// Loads and indexes site/data. See docs/ARCHITECTURE.md for record shapes.
import { useDates } from './dates.js';
import { coveredTerms, makeRecord } from './record.js';
export let D = null;
const j = async (f, how) => { const r = await fetch(new URL('../../data/' + f, import.meta.url), how); if (!r.ok) throw new Error(f + ' ' + r.status); return r.json(); };
const HOUR = 3600e3, plural = (n, w) => `${n} ${w}${n === 1 ? '' : 's'} ago`;
/** "3 hours ago". */
export function ago(iso, now = Date.now()) {
  const m = Math.max(0, Math.floor((now - Date.parse(iso)) / 60000));
  return m < 2 ? 'just now' : m < 60 ? plural(m, 'minute') : m < 48 * 60 ? plural(Math.floor(m / 60), 'hour') : plural(Math.floor(m / 1440), 'day');
}
const longDate = (iso) => new Date(iso).toLocaleDateString('en-US', { timeZone: 'America/New_York', month: 'long', day: 'numeric', year: 'numeric' });
/** How current the listings are, for any view: {at, examsAt, stale, examsStale, text, note, examsNote}. `note` and `examsNote` are null when all is well. */
export function freshnessOf({ checkedAt: at, examsCheckedAt: examsAt = at, kept }, now = Date.now()) {
  const old = (iso) => !(now - Date.parse(iso) < 24 * HOUR), known = !Number.isNaN(Date.parse(at)), stale = old(at), examsStale = !stale && old(examsAt);
  return {
    at, examsAt, stale, examsStale, text: known ? `Course list checked ${ago(at, now)}` : 'Course list check time not known',
    note: stale ? `The course list could not be checked lately, so this site shows the last good copy${known ? `, from ${longDate(at)}` : ''}.` : kept ? `Last read on ${longDate(kept.at)}: ${kept.what.join(', ')}.` : null,
    examsNote: examsStale && !Number.isNaN(Date.parse(examsAt)) ? `Exam dates were last checked on ${longDate(examsAt)}.` : null,
  };
}
export function indexCore(core) {
  useDates(core);
  const d = { ...core, offering: new Map(), group: new Map(), prof: new Map(), byTerm: new Map(), term: new Map() };
  for (const t of core.terms) { d.term.set(t.code, t); d.byTerm.set(t.code, []); }
  for (const o of core.offerings) { o.id ??= `${o.t}-${o.crn}`; d.offering.set(o.id, o); d.byTerm.get(o.t).push(o); }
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
  for (const g of core.groups) for (const a of g.aliases ?? []) if (!d.group.has(a)) d.group.set(a, g); // old links keep working
  d.nextTerm = d.term.get(core.next);
  d.posting ??= []; // terms the school has started to post: [{code, label, count}]. Not in `terms`, and not to plan on yet.
  d.covered = coveredTerms(d); for (const g of core.groups) g.record = makeRecord(g, d); // when each course ran, counted once
  Object.defineProperty(d, 'freshness', { get: () => freshnessOf(d) });
  return d;
}
/** Only the coming term, a sixth of the download: enough for the Schedule tab to open. loadAll() adds the earlier terms to the same D. */
export async function loadNext() { if (!D) { const d = indexCore(await j('next.json')); D ??= d; } return D; }
let all = null;
/** Every term. again: read the list anew, into a new D. */
export function loadAll(again) {
  if (all && !again) return all;
  const mine = j('core.json').then((core) => { if (all !== mine) return all ?? D; const d = indexCore(core); return (D = D && !again ? Object.assign(D, d) : d); }) // a newer request was made meanwhile: its list is the one to show
    .catch((e) => { if (all === mine) all = null; throw e; });
  return (all = mine);
}
const descs = new Map(), got = new Map();
/** The descriptions of a term that are here already, {crn: html}, or undefined. */
export const descNow = (term) => got.get(term);
// Mostly read ahead of need, and large: it lets everything else pass.
export const loadDesc = (term) => { if (!descs.has(term)) descs.set(term, j(`desc-${term}.json`, { priority: 'low' }).then((m) => { got.set(term, m); return m; }).catch((e) => { descs.delete(term); throw e; })); return descs.get(term); };
export const loadJSON = (f) => j(f);
