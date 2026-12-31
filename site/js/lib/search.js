export function makeSearch(D) { const m = (s, q) => s.toLowerCase().includes(q.toLowerCase()); return {
  offerings: (term, q) => (q.trim() ? D.byTerm.get(term).filter((o) => m(o.title + ' ' + o.prof.join(' '), q)) : null),
  groups: (q) => (q.trim() ? D.groups.filter((g) => m(g.title, q)) : null), profs: (q) => (q.trim() ? D.profs.filter((p) => m(p.name, q)) : null) }; }
