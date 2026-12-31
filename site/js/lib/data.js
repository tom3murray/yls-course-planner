// Loads and indexes site/data. See docs/ARCHITECTURE.md for record shapes.
export let D = null;
const j = async (f) => { const r = await fetch(new URL('../../data/' + f, import.meta.url)); if (!r.ok) throw new Error(f + ' ' + r.status); return r.json(); };
export function indexCore(core) {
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
  return d;
}
export async function loadCore() { return (D = indexCore(await j('core.json'))); }
const descs = new Map();
export const loadDesc = (term) => { if (!descs.has(term)) descs.set(term, j(`desc-${term}.json`).catch((e) => { descs.delete(term); throw e; })); return descs.get(term); };
export const loadJSON = j;
