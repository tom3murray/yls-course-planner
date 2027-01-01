// What the school assigned in the first term, for each fall: the classes that the catalog of that fall tags "First Term". Nothing about them is typed in.
const unitsOf = (l) => l.reduce((n, x) => n + x.u, 0), is = (re) => (x) => re.test(x.title), crim = is(/^criminal law/i), torts = is(/^torts/i);
/** offerings: those of core.json. need: (term) => the units of the first term, from data/degree-rules.json.
 *  -> {fall: {set: [course], either?: [Criminal Law, Torts], u?: the units of that one, later: 'torts' | 'crim' | 'either'}}. set: everyone took these. either: each student took one of the two, and only the student knows which. later: which of the two is still to come.
 *  A fall whose tagged classes do not make up the units of a first term is left out, because then we do not know which of them a student took. */
export function firstTerms(offerings, need) {
  const falls = new Map(), out = {}; for (const o of offerings) if (o.t.endsWith('03') && o.req.includes('first')) { if (!falls.has(o.t)) falls.set(o.t, new Map()); falls.get(o.t).set(o.g, { g: o.g, title: o.title, u: o.u2 ? NaN : o.u }); }
  for (const [t, m] of [...falls].sort()) {
    const all = [...m.values()].sort((a, b) => b.u - a.u || (a.g < b.g ? -1 : 1)), c = all.find(crim), x = all.find(torts), ids = (l) => l.map((y) => y.g);
    if (unitsOf(all) === need(t)) out[t] = { set: ids(all), later: c && !x ? 'torts' : 'crim' };
    else if (c && x && c.u === x.u && unitsOf(all) - c.u === need(t)) out[t] = { set: ids(all.filter((y) => y !== c && y !== x)), either: [c.g, x.g], u: c.u, later: 'either' };
  }
  return out;
}
