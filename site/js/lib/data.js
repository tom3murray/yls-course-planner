// Loads and indexes site/data. See docs/ARCHITECTURE.md for record shapes.
export let D = null;
const j = async (f) => { const r = await fetch(new URL('../../data/' + f, import.meta.url)); if (!r.ok) throw new Error(f + ' ' + r.status); return r.json(); };
export function indexCore(core) {
  const d = { ...core, offering: new Map(), group: new Map(), prof: new Map(), byTerm: new Map(), term: new Map() };
  for (const t of core.terms) { d.term.set(t.code, t); d.byTerm.set(t.code, []); }
  for (const o of core.offerings) { d.offering.set(o.id, o); d.byTerm.get(o.t).push(o); }
  for (const g of core.groups) { d.group.set(g.id, g); g.off = g.offered.map((id) => d.offering.get(id)); }
  for (const p of core.profs) { d.prof.set(p.id, p); p.off = p.offered.map((id) => d.offering.get(id)); }
  d.nextTerm = d.term.get(core.next);
  return d;
}
export async function loadCore() { return (D = indexCore(await j('core.json'))); }
const descs = new Map();
export const loadDesc = (term) => { if (!descs.has(term)) descs.set(term, j(`desc-${term}.json`).catch((e) => { descs.delete(term); throw e; })); return descs.get(term); };
export const loadJSON = j;
